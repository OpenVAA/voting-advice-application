--------------------------------------------------------------------------------
-- Who administers an account
--
-- - private.require_account_admin_manager() - refuse a caller who may not appoint the account's admins
-- - admin_account_people() - the account's admins and its open invitations
-- - private.account_invitation_create() - write such a promise and its audit row
-- - invite_account_admin() - promise the account's admin grant to an address
-- - withdraw_account_invitation() - take such a promise back
-- - revoke_account_admin() - take an admin grant on the account away
--
-- All four public functions ask for `account.manage_admins` on the account, which its own admins and a global admin hold, and act for a signed-in caller alone. An account the caller holds nothing on is refused with 42501 whether or not it exists.
--
-- Depends on:
-- - 300-auth-tables.sql (public.grants), 301-auth-functions.sql (public.user_can)
-- - 307-audit-triggers.sql (private.audit_append), 310-account-invitations.sql
-- - 507-admin-contestant-rpcs.sql (private.is_placeholder_email, private.shown_email)
-- - 524-account-rpcs.sql (private.require_account)
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.require_account_admin_manager (p_function text, p_account_id uuid) RETURNS void LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
BEGIN
  IF public.user_can('account', p_account_id, 'account.manage_admins') IS NOT TRUE THEN
    RAISE EXCEPTION '%: the caller may not manage the admins of the account', p_function
      USING ERRCODE = '42501';
  END IF;
END;
$$;

--------------------------------------------------------------------------------
-- admin_account_people: the admins of an account and the invitations to become one
--
-- Answers `{ admins, invitations }`, each oldest first. An admin has the `grant_id`, the `email`, NULL for an address no mail reaches, `created_at` and `is_caller`. An invitation has its `id`, `email` and `created_at`. Global admins, who reach every account, are not listed.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_account_people (p_account_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_account_admin_manager('admin_account_people', p_account_id);

  RETURN jsonb_build_object(
    'admins', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'grant_id', g.id,
          'email', private.shown_email(u.email),
          'created_at', g.created_at,
          'is_caller', g.user_id = (SELECT auth.uid())
        )
        ORDER BY g.created_at, g.id
      )
      FROM public.grants g
      JOIN auth.users u ON u.id = g.user_id
      WHERE g.scope = 'account' AND g.target_id = p_account_id AND g.role = 'admin'
    ), '[]'::jsonb),
    'invitations', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object('id', i.id, 'email', i.email, 'created_at', i.created_at)
        ORDER BY i.created_at, i.id
      )
      FROM private.account_invitations i
      WHERE i.account_id = p_account_id
    ), '[]'::jsonb)
  );
END;
$$;

--------------------------------------------------------------------------------
-- private.account_invitation_create: promise an account's admin grant to an address, for a caller already checked, and answer the invitation's id
--
-- The address is stored trimmed and lower-cased, and one no invitation can go to is 22023. An address already invited to the account, or whose user already administers it, is 23505. Recorded as `invitation.insert` on the account, without the address. `p_function` names the caller in the messages.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.account_invitation_create (p_function text, p_account_id uuid, p_email text) RETURNS uuid LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_email text := lower(btrim(p_email));
  v_id uuid;
BEGIN
  IF v_email IS NULL
     OR v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
     OR private.is_placeholder_email(v_email) THEN
    RAISE EXCEPTION '%: the address is not one an invitation can be sent to', p_function
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.grants g
    JOIN auth.users u ON u.id = g.user_id
    WHERE g.scope = 'account' AND g.target_id = p_account_id AND g.role = 'admin' AND lower(btrim(u.email)) = v_email
  ) THEN
    RAISE EXCEPTION '%: the address administers the account already', p_function
      USING ERRCODE = '23505';
  END IF;

  INSERT INTO private.account_invitations (account_id, email, created_by)
  VALUES (p_account_id, v_email, (SELECT auth.uid()))
  RETURNING id INTO v_id;

  PERFORM private.audit_append(
    (SELECT auth.uid()),
    NULL,
    p_account_id,
    'invitation.insert',
    '{}',
    jsonb_build_object('invitation_id', v_id, 'scope', 'account', 'role', 'admin', 'target_id', p_account_id),
    NULL
  );

  RETURN v_id;
END;
$$;

--------------------------------------------------------------------------------
-- invite_account_admin: invite an address to administer an account, and answer the invitation's id
--
-- Nothing is mailed; admin_invitation_mail_request (529-admin-invitation-mail.sql) lets the invitation be mailed. The refusals of the address are those of private.account_invitation_create.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.invite_account_admin (p_account_id uuid, p_email text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_account_admin_manager('invite_account_admin', p_account_id);
  PERFORM private.require_account('invite_account_admin', p_account_id);

  RETURN private.account_invitation_create('invite_account_admin', p_account_id, p_email);
END;
$$;

--------------------------------------------------------------------------------
-- withdraw_account_invitation: delete an open invitation to administer an account
--
-- P0002 when the account has no such invitation, as after it was claimed. Recorded as `invitation.delete` on the account.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.withdraw_account_invitation (p_account_id uuid, p_invitation_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_account_admin_manager('withdraw_account_invitation', p_account_id);
  PERFORM private.require_account('withdraw_account_invitation', p_account_id);

  DELETE FROM private.account_invitations i WHERE i.id = p_invitation_id AND i.account_id = p_account_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'withdraw_account_invitation: the account has no such invitation'
      USING ERRCODE = 'P0002';
  END IF;

  PERFORM private.audit_append(
    (SELECT auth.uid()),
    NULL,
    p_account_id,
    'invitation.delete',
    '{}',
    jsonb_build_object('invitation_id', p_invitation_id, 'scope', 'account', 'role', 'admin', 'target_id', p_account_id),
    NULL
  );
END;
$$;

--------------------------------------------------------------------------------
-- revoke_account_admin: take an admin grant on an account away
--
-- The holder keeps every other grant, one on a project of the account included. A caller cannot remove the grant that lets them, OV106 as in admin_revoke_grant, so an account's own admins can never leave it without one; a global admin can. P0002 when the account has no such grant. Recorded as `grant.revoke` on the account.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.revoke_account_admin (p_account_id uuid, p_grant_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_user_id uuid;
BEGIN
  PERFORM private.require_account_admin_manager('revoke_account_admin', p_account_id);
  PERFORM private.require_account('revoke_account_admin', p_account_id);

  DELETE FROM public.grants g
  WHERE g.id = p_grant_id AND g.scope = 'account' AND g.target_id = p_account_id AND g.role = 'admin'
  RETURNING g.user_id INTO v_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'revoke_account_admin: the account has no such admin'
      USING ERRCODE = 'P0002';
  END IF;

  -- Asked again after the delete and under the account's lock, so of two admins who remove each other at once the second is refused.
  IF public.user_can('account', p_account_id, 'account.manage_admins') IS NOT TRUE THEN
    RAISE EXCEPTION 'revoke_account_admin: the grant is what authorises the caller to revoke it'
      USING ERRCODE = 'OV106';
  END IF;

  PERFORM private.audit_append(
    (SELECT auth.uid()),
    NULL,
    p_account_id,
    'grant.revoke',
    '{}',
    jsonb_build_object('scope', 'account', 'role', 'admin', 'target_id', p_account_id),
    v_user_id
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.require_account_admin_manager (text, uuid),
private.account_invitation_create (text, uuid, text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

REVOKE
EXECUTE ON FUNCTION public.admin_account_people (uuid),
public.invite_account_admin (uuid, text),
public.withdraw_account_invitation (uuid, uuid),
public.revoke_account_admin (uuid, uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.admin_account_people (uuid),
public.invite_account_admin (uuid, text),
public.withdraw_account_invitation (uuid, uuid),
public.revoke_account_admin (uuid, uuid) TO authenticated;
