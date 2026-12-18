--------------------------------------------------------------------------------
-- An administrator's link is recorded once it exists, by the Edge Function, not when it is asked for
--
-- WHAT IT CHANGES. public.admin_link_request no longer writes the audit row `link.send` or `link.copy` and takes no acting administrator: it answers which mail the link earns and takes the link slots, and the `contestant-admin` Edge Function records the action through admin_audit_record once the link was minted and, for a send, mailed. Because its signature changes, the seven-argument function is dropped and the six-argument one created, so no overload is left; EXECUTE is revoked from PUBLIC, anon and authenticated and granted to service_role.
--
-- WHAT IT LEAVES. Every table, policy and trigger, and every other function.
--------------------------------------------------------------------------------

DROP FUNCTION public.admin_link_request (uuid, public.entity_type, uuid, uuid, uuid, uuid, text);

--------------------------------------------------------------------------------
-- admin_link_request: which mail an administrator's link for an account or an invitation earns
--
-- Arguments: the project, the entity type and id, exactly one of an editor account and an invitation of the entity, and the kind of request, `send` (the link is mailed) or `copy` (the link is shown to the administrator). Anything else raises 22023.
--
-- For an account: `not-found` unless the user holds the editor grant on the entity (private.admin_entity_editor_held); `privileged` for a privileged account; `no-address` when its address is blank, a placeholder or unconfirmed; otherwise a `recovery` mail to its address.
--
-- For an invitation: `not-found` unless it is an unclaimed, unexpired editor invitation of a candidate or an organization of the project; `no-address` for a code invitation; `privileged` when the invitation's address is privileged (private.admin_address_privileged), or when an account already holds the address and that account is privileged, because a sign-in link for the address signs into that account and claims what is open for it; otherwise a `sign-in` mail to the invitation's address. An existing account that is not privileged is admitted: its link gives no more than the recovery link of the account path.
--
-- A request that passes takes the address's two link slots through private.email_link_slots_take, the slots the contestant's own sign-in and recovery requests take, and is refused `throttled` when either is taken. No slot is taken for a refused request.
--
-- Returns `{ "email", "mail" }` with the address trimmed and lower-cased and `mail` `recovery` or `sign-in`, or `{ "refused": <reason> }`. Writes the throttle rows and no audit row: the Edge Function records `link.send` or `link.copy` through admin_audit_record once the link was minted and, for a send, mailed, so the history never names a link that never existed.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_link_request (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_user_id uuid,
  p_invitation_id uuid,
  p_kind text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text;
  v_confirmed_at timestamptz;
  v_invitation_email text;
  v_mail text;
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('send', 'copy') THEN
    RAISE EXCEPTION 'admin_link_request: the kind must be send or copy'
      USING ERRCODE = '22023';
  END IF;

  IF num_nonnulls(p_user_id, p_invitation_id) <> 1 THEN
    RAISE EXCEPTION 'admin_link_request: name exactly one of an account and an invitation'
      USING ERRCODE = '22023';
  END IF;

  IF p_user_id IS NOT NULL THEN
    IF NOT private.admin_entity_editor_held(p_project_id, p_entity_type, p_entity_id, p_user_id) THEN
      RETURN jsonb_build_object('refused', 'not-found');
    END IF;

    IF private.admin_account_privileged(p_project_id, p_user_id) THEN
      RETURN jsonb_build_object('refused', 'privileged');
    END IF;

    SELECT NULLIF(lower(btrim(u.email)), ''), u.email_confirmed_at INTO v_email, v_confirmed_at
    FROM auth.users u
    WHERE u.id = p_user_id;

    IF v_email IS NULL OR v_confirmed_at IS NULL OR private.is_placeholder_email(v_email) THEN
      RETURN jsonb_build_object('refused', 'no-address');
    END IF;

    v_mail := 'recovery';
  ELSE
    IF NOT private.admin_entity_in_project(p_project_id, p_entity_type, p_entity_id) THEN
      RETURN jsonb_build_object('refused', 'not-found');
    END IF;

    SELECT i.email INTO v_invitation_email
    FROM public.invitations i
    WHERE i.id = p_invitation_id
      AND i.project_id = p_project_id
      AND i.scope = 'entity'
      AND i.target_type = p_entity_type
      AND i.target_id = p_entity_id
      AND i.role = 'editor'
      AND private.invitation_is_open(i);

    IF NOT FOUND THEN
      RETURN jsonb_build_object('refused', 'not-found');
    END IF;

    v_email := NULLIF(lower(btrim(v_invitation_email)), '');

    IF v_email IS NULL THEN
      RETURN jsonb_build_object('refused', 'no-address');
    END IF;

    IF private.admin_address_privileged(p_project_id, v_email)
       OR EXISTS (
         SELECT 1
         FROM auth.users u
         WHERE lower(u.email) = v_email
           AND private.admin_account_privileged(p_project_id, u.id)
       ) THEN
      RETURN jsonb_build_object('refused', 'privileged');
    END IF;

    v_mail := 'sign-in';
  END IF;

  IF NOT private.email_link_slots_take(p_project_id, v_email) THEN
    RETURN jsonb_build_object('refused', 'throttled');
  END IF;

  RETURN jsonb_build_object('email', v_email, 'mail', v_mail);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_link_request (
  uuid,
  public.entity_type,
  uuid,
  uuid,
  uuid,
  text
)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.admin_link_request (
  uuid,
  public.entity_type,
  uuid,
  uuid,
  uuid,
  text
) TO service_role;
