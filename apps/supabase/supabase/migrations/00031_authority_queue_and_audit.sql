--------------------------------------------------------------------------------
-- Authority, queue and audit
--
-- WHAT IT ADDS. public.admin_audit_log takes rows without an entity: project_id, entity_type and entity_id become nullable, and three columns are appended, account_id (the account an account's row or a project's creation belongs to), subject_user_id (whose grant was claimed, revoked or assigned) and details (a JSON object built from named columns, never an address). admin_audit_log_action_check keeps its 24 contestant actions and binds them to rows with an entity; admin_audit_log_scope_action_check admits twelve access, project, host and settings actions on rows without one; admin_audit_log_shape_check keeps the entity pair together, gives an entity row a project and requires details to be an object. Three indexes serve the two new foreign keys and a project's log without entities. The service role loses INSERT, UPDATE, DELETE and TRUNCATE on the table and keeps SELECT. The read policy admin_select_admin_audit_log takes four arms: an entity row with `project.edit_entities` on its project, a project row without an entity with `project.manage_editors` on it, an account's row with `account.manage_admins` on it, and a row with neither by a global admin. private.audit_append writes one row without an entity; it checks nothing about its caller, and no API role executes it.
--
-- WHAT IT LEAVES. public.grant_role_permissions, public.user_can, the invitation policies, public.admin_pending_tasks, the 24 contestant actions and the three writers of entity rows, private.audit_record, private.audit_record_as and private.audit_acting_write.
--------------------------------------------------------------------------------
ALTER TABLE public.admin_audit_log
ALTER COLUMN project_id
DROP NOT NULL;

ALTER TABLE public.admin_audit_log
ALTER COLUMN entity_type
DROP NOT NULL;

ALTER TABLE public.admin_audit_log
ALTER COLUMN entity_id
DROP NOT NULL;

ALTER TABLE public.admin_audit_log
ADD COLUMN account_id uuid REFERENCES public.accounts (id) ON DELETE CASCADE;

ALTER TABLE public.admin_audit_log
ADD COLUMN subject_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL;

ALTER TABLE public.admin_audit_log
ADD COLUMN details jsonb NOT NULL DEFAULT '{}';

ALTER TABLE public.admin_audit_log
DROP CONSTRAINT admin_audit_log_action_check;

ALTER TABLE public.admin_audit_log
ADD CONSTRAINT admin_audit_log_action_check CHECK (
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
  OR entity_id IS NULL
);

ALTER TABLE public.admin_audit_log
ADD CONSTRAINT admin_audit_log_scope_action_check CHECK (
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
    'domain.delete',
    'settings.write',
    'customization.write'
  )
);

ALTER TABLE public.admin_audit_log
ADD CONSTRAINT admin_audit_log_shape_check CHECK (
  (entity_type IS NULL) = (entity_id IS NULL)
  AND (
    entity_id IS NULL
    OR project_id IS NOT NULL
  )
  AND jsonb_typeof(details) = 'object'
);

CREATE INDEX idx_admin_audit_log_account ON public.admin_audit_log (account_id);

CREATE INDEX idx_admin_audit_log_subject ON public.admin_audit_log (subject_user_id);

CREATE INDEX idx_admin_audit_log_project_scope ON public.admin_audit_log (project_id, created_at DESC)
WHERE
  entity_id IS NULL;

REVOKE INSERT,
UPDATE,
DELETE,
TRUNCATE ON TABLE public.admin_audit_log
FROM
  service_role;

DROP POLICY "admin_select_admin_audit_log" ON public.admin_audit_log;

CREATE POLICY "admin_select_admin_audit_log" ON public.admin_audit_log FOR
SELECT
  TO authenticated USING (
    (
      entity_id IS NOT NULL
      AND (
        SELECT
          user_can ('project', project_id, 'project.edit_entities')
      )
    )
    OR (
      entity_id IS NULL
      AND project_id IS NOT NULL
      AND (
        SELECT
          user_can ('project', project_id, 'project.manage_editors')
      )
    )
    OR (
      project_id IS NULL
      AND account_id IS NOT NULL
      AND (
        SELECT
          user_can ('account', account_id, 'account.manage_admins')
      )
    )
    OR (
      project_id IS NULL
      AND account_id IS NULL
      AND (
        SELECT
          user_can ('global', NULL::uuid, 'account.manage_admins')
      )
    )
  );

CREATE OR REPLACE FUNCTION private.audit_append (
  p_actor uuid,
  p_project_id uuid,
  p_account_id uuid,
  p_action text,
  p_fields text[],
  p_details jsonb,
  p_subject_user_id uuid
) RETURNS void LANGUAGE sql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
  INSERT INTO public.admin_audit_log (project_id, actor_id, action, fields, account_id, subject_user_id, details)
  VALUES (
    p_project_id,
    p_actor,
    p_action,
    coalesce(p_fields, '{}'::text[]),
    p_account_id,
    p_subject_user_id,
    coalesce(p_details, '{}'::jsonb)
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.audit_append (uuid, uuid, uuid, text, text[], jsonb, uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;
