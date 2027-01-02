-- Admin audit log: one row per administrator action on an entity, and per action on an account or on a project, its people, its hosts and its settings
--
-- Append-only. A row names the actor, the action and the names of what the action changed, and never a value of a personal field: not a name, an address, a link nor an identifier, in `fields` or in `details`.
--
-- An entity row records an administrator's action on a candidate, an organization, a faction or an alliance. It is written only through private.audit_record, private.audit_record_as and private.audit_acting_write, in the transaction of the action it records; `fields` holds the names of the columns the action changed. `details` is empty but for `link.send` and `link.copy`, whose `link` is the kind of link, `recovery` or `sign-in`. The three helpers are defined in 507-admin-contestant-rpcs.sql, after 301-auth-functions.sql, whose blanket EXECUTE grant on the private schema reaches only the functions defined before it and must not reach them.
--
-- A row without an entity records an action on an account, its limits and its suspensions, on a project's people, on the project, on its hosts, on its settings, on an admin's opt-in to its support notifications, a support ticket's resolution or deletion, a comparison of an official nomination list with the project, or a change by a connected program. It is written only through private.audit_append in 307-audit-triggers.sql, by the `record_audit` triggers and by the functions that make the change. On a settings or customization row, `fields` holds the changed top-level keys, which are the writer's own key names. A row with no project is an account's, when it names one, or else the deployment's.
--
-- `program_client_id` and `program_name` name the program that acted for the actor, and are added in 115-connected-programs.sql, whose functions are their defaults.
--
-- The rows of a project go with the project, and those of an account with the account; a deployment that sets `retention_audit_log_days` (109-deployment-settings.sql) also removes a row that many days after it was written. The row-level security, which lets each row be read by whoever may manage what it records, is in 302-rls.sql, because its policy calls user_can (301-auth-functions.sql).
CREATE TABLE public.admin_audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id uuid REFERENCES public.projects (id) ON DELETE CASCADE,
  -- The user who acted, null when the service role or the owner wrote; set to null when the account is deleted, so the history stays.
  actor_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  entity_type public.entity_type,
  -- No foreign key: the history of an entity outlives a detach and the entity itself.
  entity_id uuid,
  action text NOT NULL,
  -- The names of what the action changed, never their values.
  fields text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  -- The account an account's row belongs to, on a project's creation the project's account, on the project's row and on the account's own row that outlives the project, and on a project's deletion the account the project belonged to.
  account_id uuid REFERENCES public.accounts (id) ON DELETE CASCADE,
  -- The user the row concerns: whose grant was claimed, revoked or assigned, or who opted in to or out of the support notifications; set to null when the account is deleted, so the history stays.
  subject_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  -- What the action concerned, built from named columns and never holding an address.
  details jsonb NOT NULL DEFAULT '{}',
  -- For whom the actor acted when the row was written: `deployment` for a global admin, `account` for an admin of the account of the project or the row, else `project`. NULL when it is not known or nobody signed in acted. Set by the trigger record_actor_scope (524-account-rpcs.sql).
  actor_scope text,
  -- An entity row takes only the contestant actions.
  CONSTRAINT admin_audit_log_action_check CHECK (
    action IN (
      'entity.update',
      'entity.confirm',
      'entity.unconfirm',
      'entity.image',
      'address.change',
      'link.send',
      'link.copy',
      'invitation.reissue',
      'invitation.address',
      'invitation.create',
      'invitation.announce',
      'mail.send',
      'editor.detach',
      'editor.second_factor_remove',
      'identifier.reveal',
      'answers.write',
      'nominations.write',
      'profile.write',
      'nomination.confirm',
      'nomination.unconfirm',
      'nomination.symbol',
      'nomination.parent',
      'nomination.merge',
      'nomination.delete',
      'entity.create',
      'entity.delete',
      'name.reject',
      'name.approve'
    )
    OR entity_id IS NULL
  ),
  -- A row without an entity takes only the access, project, host, settings and support ticket actions.
  CONSTRAINT admin_audit_log_scope_action_check CHECK (
    entity_id IS NOT NULL
    OR action IN (
      'grant.claim',
      'grant.revoke',
      'grant.assign',
      'invitation.insert',
      'invitation.delete',
      'project.create',
      'project.status',
      'domain.insert',
      'domain.primary',
      'domain.verify',
      'domain.unverify',
      'domain.delete',
      'settings.write',
      'customization.write',
      'project.features',
      'contact.opt_in',
      'project.locales',
      'project.open',
      'project.delete',
      'support.update',
      'support.delete',
      'nominations.compare',
      'account.create',
      'account.rename',
      'account.limits',
      'suspension.add',
      'suspension.lift',
      'template.publish',
      'template.withdraw',
      'project.plan',
      'project.extras',
      'program.change'
    )
  ),
  -- The entity pair is both set or both unset, an entity row has a project, and details is a JSON object.
  CONSTRAINT admin_audit_log_shape_check CHECK (
    (entity_type IS NULL) = (entity_id IS NULL)
    AND (
      entity_id IS NULL
      OR project_id IS NOT NULL
    )
    AND jsonb_typeof(details) = 'object'
  ),
  CONSTRAINT admin_audit_log_actor_scope_check CHECK (
    actor_scope IN ('deployment', 'account', 'project')
  )
);

-- An entity's history, newest first. It leads with project_id, so it also serves the project's foreign key.
CREATE INDEX idx_admin_audit_log_entity ON public.admin_audit_log (
  project_id,
  entity_type,
  entity_id,
  created_at DESC
);

CREATE INDEX idx_admin_audit_log_actor ON public.admin_audit_log (actor_id);

CREATE INDEX idx_admin_audit_log_account ON public.admin_audit_log (account_id);

CREATE INDEX idx_admin_audit_log_subject ON public.admin_audit_log (subject_user_id);

-- A project's log of its people, hosts and settings, newest first.
CREATE INDEX idx_admin_audit_log_project_scope ON public.admin_audit_log (project_id, created_at DESC)
WHERE
  entity_id IS NULL;

REVOKE ALL ON TABLE public.admin_audit_log
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
SELECT
  ON TABLE public.admin_audit_log TO authenticated;

-- Rows are written only by the owner's functions. The service role, which bypasses row-level security, reads the table and does not write it; a cascade from projects, accounts or auth.users runs with the owner's rights.
REVOKE INSERT,
UPDATE,
DELETE,
TRUNCATE ON TABLE public.admin_audit_log
FROM
  service_role;
