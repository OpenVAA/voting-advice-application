-- Admin audit log: one row per administrator action on a contestant
--
-- Append-only. A row is written only through private.audit_record and private.audit_record_as, in the transaction of the action it records; no API role holds INSERT, UPDATE or DELETE, and no policy admits any of them. A row names the actor, the entity, the action and the names of the columns the action changed, and never a value of a personal field: not a name, an address, a link nor an identifier.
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
      'nominations.write'
    )
  ),
  -- The names of the columns or fields the action changed, never their values.
  fields text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- An entity's history, newest first. It leads with project_id, so it also serves the project's foreign key.
CREATE INDEX idx_admin_audit_log_entity ON public.admin_audit_log (project_id, entity_type, entity_id, created_at DESC);

CREATE INDEX idx_admin_audit_log_actor ON public.admin_audit_log (actor_id);

REVOKE ALL ON TABLE public.admin_audit_log
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
SELECT
  ON TABLE public.admin_audit_log TO authenticated;

--------------------------------------------------------------------------------
-- audit_record: write one audit row for the signed-in caller
--
-- The actor is `auth.uid()`, never an argument, so a caller cannot record an action as somebody else. Refused with SQLSTATE 42501 when there is no signed-in user, and when the caller does not hold `project.edit_entities` on p_project_id, so a caller can record only in a project they administer. A NULL p_fields is written as an empty array. The action CHECK refuses an unknown action with 23514.
--
-- SECURITY DEFINER because no API role may insert into public.admin_audit_log. The admin RPCs that run with their caller's rights call it, so `authenticated` holds EXECUTE; PostgREST does not serve the private schema.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.audit_record (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_action text,
  p_fields text[]
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'audit_record: there is no signed-in user'
      USING ERRCODE = '42501';
  END IF;

  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'audit_record: the caller does not administer the project'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.admin_audit_log (project_id, actor_id, entity_type, entity_id, action, fields)
  VALUES (p_project_id, v_actor, p_entity_type, p_entity_id, p_action, COALESCE(p_fields, '{}'));
END;
$$;

--------------------------------------------------------------------------------
-- audit_record_as: write one audit row for a named actor
--
-- For the SECURITY DEFINER functions the service role calls, which act for an administrator the Edge Function has already authorized and so have no `auth.uid()` of their own. It checks nothing about the actor beyond its presence: a NULL p_actor is refused with SQLSTATE 22023. No API role and not the service role may execute it; only definer functions owned by the schema owner call it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.audit_record_as (
  p_actor uuid,
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_action text,
  p_fields text[]
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_actor IS NULL THEN
    RAISE EXCEPTION 'audit_record_as: the actor is required'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.admin_audit_log (project_id, actor_id, entity_type, entity_id, action, fields)
  VALUES (p_project_id, p_actor, p_entity_type, p_entity_id, p_action, COALESCE(p_fields, '{}'));
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.audit_record (uuid, public.entity_type, uuid, text, text[]),
private.audit_record_as (uuid, uuid, public.entity_type, uuid, text, text[])
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION private.audit_record (uuid, public.entity_type, uuid, text, text[]) TO authenticated;
