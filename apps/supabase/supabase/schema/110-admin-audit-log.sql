-- Admin audit log: one row per administrator action on a contestant
--
-- Append-only. A row is written only through private.audit_record, private.audit_record_as and private.audit_acting_write, in the transaction of the action it records; no API role holds INSERT, UPDATE or DELETE, and no policy admits any of them. A row names the actor, the entity, the action and the names of the columns the action changed, and never a value of a personal field: not a name, an address, a link nor an identifier.
--
-- The three helpers are defined in 507-admin-contestant-rpcs.sql, after 301-auth-functions.sql, whose blanket EXECUTE grant on the private schema reaches only the functions defined before it and must not reach them.
--
-- No automatic retention: the rows of a project go with the project. The row-level security, which lets a holder of `project.edit_entities` on the row's project read it, is in 302-rls.sql, because its policy calls user_can (301-auth-functions.sql).
CREATE TABLE public.admin_audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  -- The administrator who acted; set to null when the account is deleted, so the history stays.
  actor_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  entity_type public.entity_type NOT NULL,
  -- No foreign key: the history of an entity outlives a detach and the entity itself.
  entity_id uuid NOT NULL,
  action text NOT NULL CONSTRAINT admin_audit_log_action_check CHECK (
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
      'editor.detach',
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
      'name.reject',
      'name.approve'
    )
  ),
  -- The names of the columns or fields the action changed, never their values.
  fields text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- An entity's history, newest first. It leads with project_id, so it also serves the project's foreign key.
CREATE INDEX idx_admin_audit_log_entity ON public.admin_audit_log (
  project_id,
  entity_type,
  entity_id,
  created_at DESC
);

CREATE INDEX idx_admin_audit_log_actor ON public.admin_audit_log (actor_id);

REVOKE ALL ON TABLE public.admin_audit_log
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
SELECT
  ON TABLE public.admin_audit_log TO authenticated;
