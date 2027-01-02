--------------------------------------------------------------------------------
-- An administrator of any project a contestant edits in may remove the contestant's lost second factor
--
-- WHAT IT ADDS. private.admin_account_beyond_contestants, and `second_factor_removable` on each account of admin_contestant_account.
--
-- WHAT IT CHANGES. admin_remove_editor_second_factor no longer refuses an account that also edits candidates or organizations of another project.
--------------------------------------------------------------------------------
--------------------------------------------------------------------------------
-- admin_account_beyond_contestants: does an account hold, or wait for, more than contestant editing in any project?
--
-- True when the user holds any row of public.grants other than an entity-scope `editor` grant on a candidate or an organization, of whichever project, or when an open invitation (private.invitation_is_open) to the account's address, as its `email` or as a code row's pending address, promises anything else, or the address is invited to administer an account. private.admin_account_privileged counts contestant editing in another project as more, and this does not: a contestant of two projects who lost the second factor is locked out of both, so an administrator of either may remove it. False for a null user.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admin_account_beyond_contestants (p_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.grants g
    WHERE g.user_id = p_user_id
      AND NOT (g.scope = 'entity' AND g.role = 'editor' AND g.target_type IN ('candidate', 'organization'))
  )
  OR EXISTS (
    SELECT 1
    FROM auth.users u
    JOIN public.invitations i ON lower(btrim(u.email)) IN (i.email, i.pending_email)
    WHERE u.id = p_user_id
      AND private.invitation_is_open(i)
      AND NOT (i.scope = 'entity' AND i.role = 'editor' AND i.target_type IN ('candidate', 'organization'))
  )
  OR EXISTS (
    SELECT 1
    FROM auth.users u
    JOIN private.account_invitations i ON i.email = lower(btrim(u.email))
    WHERE u.id = p_user_id
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.admin_account_beyond_contestants (uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- admin_remove_editor_second_factor: remove the second factor of an editor account that lost it
--
-- Deletes every factor of p_user_id, verified or not, so that the account signs in with its password or a mailed link alone, in every project it edits in; where a project requires a factor, the account sets a new one up at its next sign-in. The account is signed out everywhere, so a lost device does not stay signed in; an access token already issued lasts until it expires. The account's owner is told by a notice (private.user_notice_enqueue), and the audit row `editor.second_factor_remove` names the entity, never the account.
--
-- Refused with SQLSTATE 22023 for an entity type other than candidate and organization, with 42501 when the entity names no row, when the caller does not hold `project.manage_editors` on its project, which a project's editor does not, and for an account that holds or waits for more than contestant editing (private.admin_account_beyond_contestants), whose factor guards an administrator's rights, and with P0002 when the user is no editor of the entity or has no factor.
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

  IF private.admin_account_beyond_contestants(p_user_id) THEN
    RAISE EXCEPTION 'admin_remove_editor_second_factor: the account holds more than contestant editing'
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

  PERFORM private.user_notice_enqueue(p_user_id, 'mfa_factor_unenrolled');
  PERFORM private.audit_record(v_project, p_entity_type, p_entity_id, 'editor.second_factor_remove', '{}');
END;
$$;

--------------------------------------------------------------------------------
-- admin_contestant_account: the support summary of one candidate or organization
--
-- Arguments: the project, the entity type and id, the identifier mask spec, the number of history rows, clamped to 1..50, and the administrator who reads it.
--
-- Returns null when the entity is not a candidate or an organization of p_project_id, and otherwise `{ "accounts", "invitations", "history" }`:
-- - `accounts`: every editor account of the entity in grant order, each with `user_id`, `email` (null for a placeholder address), `email_confirmed` (false for a placeholder address), `password_set` (private.user_password_set), `second_factor_enrolled` (whether the account has a verified second factor), `second_factor_removable` (whether an administrator of the project may remove it, private.admin_account_beyond_contestants), `sign_in_method` (`identity-provider` for an account an identity provider made, else `email`), `last_sign_in_at`, `preferred_locale`, `masked_identifier` (null when there is none) and `privileged` (private.admin_account_privileged).
-- - `invitations`: the entity's editor invitations, newest first, each with `id`, `kind` (`email` or `code`), `email` (null for a code), `state` (`claimed`, `expired`, `suspended` or `open`), `created_at` and `expires_at`. An open invitation (private.invitation_is_open) is `suspended` while it is not honoured (private.invitation_mode_allowed): the project does not allow its way of registering for its entity type, or the Contestant App is closed. It is honoured again, and `open`, once both allow it.
-- - `history`: the entity's newest audit rows, each with `action`, `fields`, `details`, `created_at`, `actor_email`, the acting administrator's address as private.shown_actor_email (524-account-rpcs.sql) shows it, null when the user is gone, the address is a placeholder or p_actor may not be shown it, and `program_name`, the connected program that acted for them, null when they acted themselves.
--
-- It writes nothing.
--------------------------------------------------------------------------------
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
          'second_factor_enrolled', private.user_has_second_factor(u.id),
          'second_factor_removable', private.user_has_second_factor(u.id) AND NOT private.admin_account_beyond_contestants(u.id),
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
