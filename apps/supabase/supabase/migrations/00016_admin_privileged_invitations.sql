--------------------------------------------------------------------------------
-- An address that an open invitation promises more than contestant editing is privileged for the admin contestant functions
--
-- WHAT IT ADDS. private.admin_address_privileged(uuid, text), a SECURITY DEFINER function: true when an open invitation of any project is addressed to the address, as its `email` or as a code row's pending address, and promises anything other than an entity-scope `editor` grant on a candidate or an organization of the project. EXECUTE on it is revoked from PUBLIC, anon, authenticated and service_role; the definer functions below call it as its owner.
--
-- WHAT IT CHANGES. private.admin_account_privileged is also true when the account's address is privileged, so admin_contestant_account reports such an account as privileged and admin_identifier_reveal, admin_link_request and admin_address_change_check refuse it. public.admin_link_request refuses as `privileged` a link for an invitation whose address is privileged. public.admin_address_change_check refuses as `privileged` a new address that is privileged. Every signature is unchanged, so each function is replaced in place and keeps its privileges.
--
-- WHAT IT LEAVES. Every table, policy and trigger, claim_invitations, and every other function.
--------------------------------------------------------------------------------

--------------------------------------------------------------------------------
-- admin_address_privileged: is an address promised more than contestant editing in a project?
--
-- True when an open invitation (private.invitation_is_open) of any project is addressed to p_email, as its `email` or as a code row's pending address, and promises anything other than an entity-scope `editor` grant on a candidate or an organization of p_project_id: a project-scope invitation, an invitation of another project, or an editor invitation on a faction or an alliance. The address is compared trimmed and lower-cased. False for a null or blank address.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admin_address_privileged (p_project_id uuid, p_email text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.invitations i
    WHERE NULLIF(lower(btrim(p_email)), '') IN (i.email, i.pending_email)
      AND private.invitation_is_open(i)
      AND NOT (
        i.project_id = p_project_id
        AND i.scope = 'entity'
        AND i.role = 'editor'
        AND i.target_type IN ('candidate', 'organization')
      )
  );
$$;

--------------------------------------------------------------------------------
-- admin_account_privileged: does an account hold, or wait for, more than contestant editing in a project?
--
-- True when the user holds any row of public.grants other than an entity-scope `editor` grant on a candidate or an organization of p_project_id: a project, account or global grant, an `admin` entity grant, an editor grant on a faction or an alliance, or an editor grant on another project's entity. True also when the account's address is privileged (private.admin_address_privileged), because the account would claim those invitations. False for a user with no grant and no such invitation, and for a null user.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admin_account_privileged (p_project_id uuid, p_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.grants g
    WHERE g.user_id = p_user_id
      AND NOT (
        g.scope = 'entity'
        AND g.role = 'editor'
        AND (
          (g.target_type = 'candidate'
            AND EXISTS (SELECT 1 FROM public.candidates c WHERE c.id = g.target_id AND c.project_id = p_project_id))
          OR (g.target_type = 'organization'
            AND EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = g.target_id AND o.project_id = p_project_id))
        )
      )
  )
  OR EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id = p_user_id
      AND private.admin_address_privileged(p_project_id, u.email)
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.admin_address_privileged (uuid, text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- admin_link_request: which mail an administrator's link for an account or an invitation earns
--
-- Arguments: the project, the entity type and id, exactly one of an editor account and an invitation of the entity, the acting administrator and the kind of request, `send` (the link is mailed) or `copy` (the link is shown to the administrator). Anything else raises 22023.
--
-- For an account: `not-found` unless the user holds the editor grant on the entity (private.admin_entity_editor_held); `privileged` for a privileged account; `no-address` when its address is blank, a placeholder or unconfirmed; otherwise a `recovery` mail to its address.
--
-- For an invitation: `not-found` unless it is an unclaimed, unexpired editor invitation of a candidate or an organization of the project; `no-address` for a code invitation; `privileged` when the invitation's address is privileged (private.admin_address_privileged), or when an account already holds the address and that account is privileged, because a sign-in link for the address signs into that account and claims what is open for it; otherwise a `sign-in` mail to the invitation's address. An existing account that is not privileged is admitted: its link gives no more than the recovery link of the account path.
--
-- A request that passes takes the address's two link slots through private.email_link_slots_take, the slots the contestant's own sign-in and recovery requests take, and is refused `throttled` when either is taken. No slot is taken for a refused request.
--
-- Returns `{ "email", "mail" }` with the address trimmed and lower-cased and `mail` `recovery` or `sign-in`, or `{ "refused": <reason> }`. Writes the throttle rows and the audit row `link.send` or `link.copy`, which holds neither the address nor the link.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_link_request (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_user_id uuid,
  p_invitation_id uuid,
  p_actor uuid,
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

  PERFORM private.audit_record_as(p_actor, p_project_id, p_entity_type, p_entity_id, 'link.' || p_kind, '{}'::text[]);

  RETURN jsonb_build_object('email', v_email, 'mail', v_mail);
END;
$$;

--------------------------------------------------------------------------------
-- admin_address_change_check: may an editor account's address change to a new one?
--
-- Arguments: the project, the entity type and id, the account and the new address. A blank new address raises 22023.
--
-- Returns `{ "refused": "not-found" }` unless the user holds the editor grant on the entity (private.admin_entity_editor_held), `{ "refused": "privileged" }` for a privileged account, `{ "refused": "placeholder" }` for an address on the placeholder domain, `{ "refused": "taken" }` when another account holds the address, `{ "refused": "privileged" }` when the new address is privileged (private.admin_address_privileged), because the address is set confirmed and the account would claim what is open for it, and otherwise `{ "old_email": <the current address, null for a placeholder>, "preferred_locale": <the account's stored locale> }`, for the notices the Edge Function sends after it changes the address through the auth API.
--
-- It writes nothing; the Edge Function records the change through admin_audit_record.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_address_change_check (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_user_id uuid,
  p_new_email text
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_new text := NULLIF(lower(btrim(p_new_email)), '');
  v_old text;
  v_locale text;
BEGIN
  IF v_new IS NULL THEN
    RAISE EXCEPTION 'admin_address_change_check: the new address is required'
      USING ERRCODE = '22023';
  END IF;

  IF NOT private.admin_entity_editor_held(p_project_id, p_entity_type, p_entity_id, p_user_id) THEN
    RETURN jsonb_build_object('refused', 'not-found');
  END IF;

  IF private.admin_account_privileged(p_project_id, p_user_id) THEN
    RETURN jsonb_build_object('refused', 'privileged');
  END IF;

  IF private.is_placeholder_email(v_new) THEN
    RETURN jsonb_build_object('refused', 'placeholder');
  END IF;

  IF EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE lower(u.email) = v_new
      AND u.id <> p_user_id
  ) THEN
    RETURN jsonb_build_object('refused', 'taken');
  END IF;

  IF private.admin_address_privileged(p_project_id, v_new) THEN
    RETURN jsonb_build_object('refused', 'privileged');
  END IF;

  SELECT
    CASE WHEN private.is_placeholder_email(u.email) THEN NULL ELSE NULLIF(btrim(u.email), '') END,
    u.raw_user_meta_data ->> 'preferred_locale'
  INTO v_old, v_locale
  FROM auth.users u
  WHERE u.id = p_user_id;

  RETURN jsonb_build_object('old_email', v_old, 'preferred_locale', v_locale);
END;
$$;
