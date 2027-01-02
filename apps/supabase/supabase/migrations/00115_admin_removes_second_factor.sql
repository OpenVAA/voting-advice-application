--------------------------------------------------------------------------------
-- An administrator removes a contestant's lost second factor
--
-- WHAT IT ADDS. admin_remove_editor_second_factor: a holder of `project.manage_editors` removes the second factor of an editor account of a candidate or an organization of the project, unless the account holds more than contestant editing there. The account's owner is told by a notice, and the audit log gets the row `editor.second_factor_remove`.
--
-- WHAT IT CHANGES. The CHECK admin_audit_log_action_check admits `editor.second_factor_remove`. admin_contestant_account answers `second_factor` for each account: whether it has a verified second factor.
--
-- WHAT IT LEAVES. An account's own removal of its factor, and what a project asks of its contestants, are as they were.
--------------------------------------------------------------------------------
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
);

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

  PERFORM private.account_notice_enqueue(p_user_id, 'mfa_factor_unenrolled');
  PERFORM private.audit_record(v_project, p_entity_type, p_entity_id, 'editor.second_factor_remove', '{}');
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_remove_editor_second_factor (public.entity_type, uuid, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_remove_editor_second_factor (public.entity_type, uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_contestant_account (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_mask jsonb,
  p_history_limit integer,
  p_actor uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_history_limit integer := least(greatest(COALESCE(p_history_limit, 10), 1), 50);
  v_result jsonb;
BEGIN
  IF NOT private.admin_entity_in_project(p_project_id, p_entity_type, p_entity_id) THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
    'accounts', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'user_id', u.id,
          'email', private.shown_email(u.email),
          'email_confirmed', (u.email_confirmed_at IS NOT NULL AND NOT private.is_placeholder_email(u.email)),
          'password_set', private.user_password_set(u.id),
          'second_factor', EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = u.id AND f.status = 'verified'),
          'sign_in_method', CASE
            WHEN COALESCE(u.raw_app_meta_data ? 'identity_provider', false) OR m.user_id IS NOT NULL THEN 'identity-provider'
            ELSE 'email'
          END,
          'last_sign_in_at', u.last_sign_in_at,
          'preferred_locale', u.raw_user_meta_data ->> 'preferred_locale',
          'masked_identifier', NULLIF(private.mask_identity_value(m.match_value, p_mask), ''),
          'privileged', private.admin_account_privileged(p_project_id, u.id)
        )
        ORDER BY g.created_at, u.id
      )
      FROM public.grants g
      JOIN auth.users u ON u.id = g.user_id
      LEFT JOIN private.identity_match_values m ON m.user_id = u.id
      WHERE g.scope = 'entity'
        AND g.target_type = p_entity_type
        AND g.target_id = p_entity_id
        AND g.role = 'editor'
    ), '[]'::jsonb),
    'invitations', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', i.id,
          'kind', CASE WHEN i.email IS NOT NULL THEN 'email' ELSE 'code' END,
          'email', i.email,
          'state', CASE
            WHEN i.claimed_at IS NOT NULL THEN 'claimed'
            WHEN NOT private.invitation_is_open(i) THEN 'expired'
            WHEN NOT private.invitation_mode_allowed(i) THEN 'suspended'
            ELSE 'open'
          END,
          'created_at', i.created_at,
          'expires_at', i.expires_at
        )
        ORDER BY i.created_at DESC, i.id
      )
      FROM public.invitations i
      WHERE i.project_id = p_project_id
        AND i.scope = 'entity'
        AND i.target_type = p_entity_type
        AND i.target_id = p_entity_id
        AND i.role = 'editor'
    ), '[]'::jsonb),
    'history', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'action', h.action,
          'fields', to_jsonb(h.fields),
          'details', h.details,
          'created_at', h.created_at,
          'actor_email', h.actor_email,
          'program_name', h.program_name
        )
        ORDER BY h.created_at DESC, h.id DESC
      )
      FROM (
        SELECT
          l.id,
          l.action,
          l.fields,
          l.details,
          l.created_at,
          private.shown_actor_email(l.actor_id, l.actor_scope, private.project_account_id(p_project_id), p_actor) AS actor_email,
          l.program_name
        FROM public.admin_audit_log l
        WHERE l.project_id = p_project_id
          AND l.entity_type = p_entity_type
          AND l.entity_id = p_entity_id
        ORDER BY l.created_at DESC, l.id DESC
        LIMIT v_history_limit
      ) h
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;
