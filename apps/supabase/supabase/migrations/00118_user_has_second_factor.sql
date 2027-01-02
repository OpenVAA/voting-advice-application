--------------------------------------------------------------------------------
-- One predicate says whether an account has a verified second factor
--
-- WHAT IT ADDS. private.user_has_second_factor, which second_factor_required, contestant_second_factor_owed, get_caller_second_factor and admin_contestant_account ask.
--
-- WHAT IT CHANGES. admin_contestant_account names the fact `second_factor_enrolled` in place of `second_factor`.
--------------------------------------------------------------------------------
--------------------------------------------------------------------------------
-- user_has_second_factor: does an account have a verified second factor?
--
-- SECURITY DEFINER because it reads auth.mfa_factors, which no API role reads. It takes any account's id, so no API role may execute it: only definer functions call it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.user_has_second_factor (p_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = p_user_id AND f.status = 'verified');
$$;

REVOKE
EXECUTE ON FUNCTION private.user_has_second_factor (uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- second_factor_required: must the caller give a second factor to act as an administrator?
--
-- True for an account with a verified factor and for a caller of whom the deployment requires one (private.deployment_requires_second_factor), whether or not the session gave it.
--
-- SECURITY DEFINER because private.user_has_second_factor is executable by its owner alone. It answers about the caller alone, so it keeps the EXECUTE the blanket `private` grant below gives the API roles.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.second_factor_required () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT private.user_has_second_factor((SELECT auth.uid()))
    OR private.deployment_requires_second_factor();
$$;

--------------------------------------------------------------------------------
-- contestant_second_factor_owed: does the caller's session lack a second factor this project asks of its contestants?
--
-- False for a caller who gave one (private.caller_gave_second_factor) and for no caller. Otherwise true under `required`, true under `optional` for an account with a verified factor, and false under `off` (private.contestant_second_factor).
--
-- While it is true, user_can counts none of the caller's entity grants in the project and private.caller_entity_ids names none of the caller's entities there. The deployment's rule for administrators (private.second_factor_owed) is apart from it and binds the other grants.
--
-- SECURITY DEFINER because private.user_has_second_factor is executable by its owner alone. It answers about the caller alone, so it keeps the EXECUTE the blanket `private` grant below gives the API roles.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.contestant_second_factor_owed (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN (SELECT auth.uid()) IS NULL OR private.caller_gave_second_factor() THEN false
    ELSE
      CASE private.contestant_second_factor(p_project_id)
        WHEN 'required' THEN true
        WHEN 'optional' THEN private.user_has_second_factor((SELECT auth.uid()))
        ELSE false
      END
  END;
$$;

--------------------------------------------------------------------------------
-- get_caller_second_factor: what the apps ask the caller's second factor by
--
-- Returns one jsonb object. Three keys are always there: `enrolled`, whether the caller's account has a verified factor; `owed`, as private.second_factor_owed answers it; and `required`, as private.deployment_requires_second_factor answers it, so that the Admin App does not offer to turn the factor off where the deployment would ask for a new one at once. With a project, a fourth, `contestant`, holds `mode`, as private.contestant_second_factor answers it for the project, and `owed`, as private.contestant_second_factor_owed does, for the Contestant App's gate.
--
-- SECURITY DEFINER because private.user_has_second_factor is executable by its owner alone. `authenticated` alone holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_caller_second_factor (p_project_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object(
    'enrolled', private.user_has_second_factor((SELECT auth.uid())),
    'owed', private.second_factor_owed(),
    'required', private.deployment_requires_second_factor()
  ) || CASE
    WHEN p_project_id IS NULL THEN '{}'::jsonb
    ELSE jsonb_build_object(
      'contestant', jsonb_build_object(
        'mode', private.contestant_second_factor(p_project_id),
        'owed', private.contestant_second_factor_owed(p_project_id)
      )
    )
  END;
$$;

--------------------------------------------------------------------------------
-- admin_contestant_account: the support summary of one candidate or organization
--
-- Arguments: the project, the entity type and id, the identifier mask spec, the number of history rows, clamped to 1..50, and the administrator who reads it.
--
-- Returns null when the entity is not a candidate or an organization of p_project_id, and otherwise `{ "accounts", "invitations", "history" }`:
-- - `accounts`: every editor account of the entity in grant order, each with `user_id`, `email` (null for a placeholder address), `email_confirmed` (false for a placeholder address), `password_set` (private.user_password_set), `second_factor_enrolled` (whether the account has a verified second factor), `sign_in_method` (`identity-provider` for an account an identity provider made, else `email`), `last_sign_in_at`, `preferred_locale`, `masked_identifier` (null when there is none) and `privileged` (private.admin_account_privileged).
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
