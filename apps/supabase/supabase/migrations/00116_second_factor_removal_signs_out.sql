--------------------------------------------------------------------------------
-- The removal of a contestant's second factor signs the account out
--
-- WHAT IT CHANGES. admin_remove_editor_second_factor also deletes the account's sessions, so a lost device does not stay signed in. An access token already issued lasts until it expires.
--------------------------------------------------------------------------------
--------------------------------------------------------------------------------
-- admin_remove_editor_second_factor: remove the second factor of an editor account that lost it
--
-- Deletes every factor of p_user_id, verified or not, so that the account signs in with its password or a mailed link alone; where the project requires a factor, the account sets a new one up at its next sign-in. The account is signed out everywhere, so a lost device does not stay signed in; an access token already issued lasts until it expires. The account's owner is told by a notice (private.account_notice_enqueue), and the audit row `editor.second_factor_remove` names the entity, never the account.
--
-- Refused with SQLSTATE 22023 for an entity type other than candidate and organization, with 42501 when the entity names no row, when the caller does not hold `project.manage_editors` on its project, which a project's editor does not, and for a privileged account (private.admin_account_privileged), whose factor guards more than this project's contestants, and with P0002 when the user is no editor of the entity or has no factor.
--
-- SECURITY DEFINER because no API role may write auth.mfa_factors or auth.sessions; the in-body user_can check is the authority gate.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_remove_editor_second_factor (
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_user_id uuid
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_project uuid;
  v_deleted integer;
BEGIN
  IF p_entity_type IS NULL OR p_entity_type NOT IN ('candidate', 'organization') THEN
    RAISE EXCEPTION 'admin_remove_editor_second_factor: the entity type must be candidate or organization'
      USING ERRCODE = '22023';
  END IF;

  v_project := private.entity_project_id(p_entity_type, p_entity_id);

  IF v_project IS NULL OR NOT COALESCE(public.user_can('project', v_project, 'project.manage_editors'), false) THEN
    RAISE EXCEPTION 'admin_remove_editor_second_factor: the caller does not manage the accounts of the entity''s project'
      USING ERRCODE = '42501';
  END IF;

  IF NOT private.admin_entity_editor_held(v_project, p_entity_type, p_entity_id, p_user_id) THEN
    RAISE EXCEPTION 'admin_remove_editor_second_factor: the user is no editor of the entity'
      USING ERRCODE = 'P0002';
  END IF;

  IF private.admin_account_privileged(v_project, p_user_id) THEN
    RAISE EXCEPTION 'admin_remove_editor_second_factor: the account holds more than contestant editing in the project'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM auth.mfa_factors f
  WHERE f.user_id = p_user_id;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  IF v_deleted = 0 THEN
    RAISE EXCEPTION 'admin_remove_editor_second_factor: the account has no second factor'
      USING ERRCODE = 'P0002';
  END IF;

  DELETE FROM auth.sessions s
  WHERE s.user_id = p_user_id;

  PERFORM private.account_notice_enqueue(p_user_id, 'mfa_factor_unenrolled');
  PERFORM private.audit_record(v_project, p_entity_type, p_entity_id, 'editor.second_factor_remove', '{}');
END;
$$;
