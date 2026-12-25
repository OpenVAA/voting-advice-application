--------------------------------------------------------------------------------
-- An account's own admins are invited, listed and removed
--
-- WHAT IT ADDS.
-- - private.account_invitations, the open promises of an account's admin grant, and admin_account_people, invite_account_admin, withdraw_account_invitation and revoke_account_admin, for whoever holds `account.manage_admins` on the account.
--
-- WHAT IT CHANGES.
-- - A sign-in claims an invitation to administer an account with the others, and a recovery asked for its address earns a sign-in mail.
-- - An address invited to administer an account is privileged for the contestant tools, and a sign-in account it belongs to is not removed as left over.
--
-- WHAT IT LEAVES. Every existing invitation, grant and policy.
--------------------------------------------------------------------------------
CREATE TABLE private.account_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts (id) ON DELETE CASCADE,
  -- The invited address, trimmed and lower-cased, as public.invitations holds one.
  email text NOT NULL CONSTRAINT account_invitations_email_check CHECK (
    email = lower(btrim(email))
    AND email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  ),
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT account_invitations_account_email_key UNIQUE (account_id, email)
);

-- The lookup by address alone, which the claim, the recovery mail and the address checks make.
CREATE INDEX idx_account_invitations_email ON private.account_invitations (email);

CREATE INDEX idx_account_invitations_created_by ON private.account_invitations (created_by);

ALTER TABLE private.account_invitations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.account_invitations
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION public.recovery_link_request (p_project_id uuid, p_email text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text := NULLIF(lower(btrim(p_email)), '');
  v_mail text;
BEGIN
  IF p_project_id IS NULL OR v_email IS NULL THEN
    RETURN NULL;
  END IF;

  IF private.email_holds_grant_in_project(p_project_id, v_email) THEN
    v_mail := 'recovery';
  ELSIF private.email_holds_allowed_invitation(p_project_id, v_email)
     OR EXISTS (
       SELECT 1
       FROM private.account_invitations i
       WHERE i.account_id = private.project_account_id(p_project_id) AND i.email = v_email
     ) THEN
    v_mail := 'sign-in';
  ELSE
    RETURN NULL;
  END IF;

  IF NOT private.email_link_slots_take(p_project_id, v_email) THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object('email', v_email, 'mail', v_mail);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_recovery_link_request (p_email text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text := NULLIF(lower(btrim(p_email)), '');
  v_mail text;
BEGIN
  IF v_email IS NULL THEN
    RETURN NULL;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id IN (SELECT private.account_ids_with_email(v_email))
      AND u.email_confirmed_at IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.grants g
        WHERE g.user_id = u.id
          AND (
            (g.scope IN ('global', 'account') AND g.role = 'admin')
            OR (
              g.scope = 'project'
              AND g.role IN ('admin', 'editor')
              AND EXISTS (
                SELECT 1
                FROM public.projects p
                WHERE p.id = g.target_id
                  AND p.status <> 'archived'
              )
            )
          )
      )
  ) THEN
    v_mail := 'recovery';
  ELSIF EXISTS (
    SELECT 1
    FROM public.invitations i
    JOIN public.projects p ON p.id = i.project_id
    WHERE i.scope = 'project'
      AND i.email = v_email
      AND p.status <> 'archived'
      AND private.invitation_is_open(i)
  ) OR EXISTS (SELECT 1 FROM private.account_invitations i WHERE i.email = v_email) THEN
    v_mail := 'sign-in';
  ELSE
    RETURN NULL;
  END IF;

  IF NOT private.email_link_slots_take(NULL::uuid, v_email) THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object('email', v_email, 'mail', v_mail);
END;
$$;

CREATE OR REPLACE FUNCTION private.claim_open_invitations (p_project_id uuid, p_project_scope_only boolean) RETURNS jsonb LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_email text;
  v_row public.invitations%ROWTYPE;
  v_account_row private.account_invitations%ROWTYPE;
  v_spec jsonb;
  v_grant_id uuid;
  v_constraint text;
  v_skip_reason text;
  v_claimed jsonb := '[]'::jsonb;
  v_skipped jsonb := '[]'::jsonb;
BEGIN
  IF v_uid IS NOT NULL THEN
    SELECT lower(btrim(u.email)) INTO v_email
    FROM auth.users u
    WHERE u.id = v_uid
      AND u.email_confirmed_at IS NOT NULL
      AND u.raw_app_meta_data ->> 'identity_provider' IS NULL
      AND NULLIF(btrim(u.email), '') IS NOT NULL;
  END IF;

  IF v_email IS NULL OR (p_project_id IS NULL AND p_project_scope_only IS NOT TRUE) THEN
    RETURN jsonb_build_object('claimed', v_claimed, 'skipped', v_skipped);
  END IF;

  FOR v_row IN
    SELECT i.*
    FROM public.invitations i
    WHERE (
        i.project_id = p_project_id
        OR (
          p_project_id IS NULL
          AND EXISTS (
            SELECT 1
            FROM public.projects p
            WHERE p.id = i.project_id
              AND p.status <> 'archived'
          )
        )
      )
      AND (i.scope = 'project' OR p_project_scope_only IS NOT TRUE)
      AND private.invitation_is_open(i)
      AND (i.email = v_email OR (i.code_hash IS NOT NULL AND i.pending_email = v_email))
      AND private.invitation_mode_allowed(i)
    ORDER BY i.created_at, i.id
    FOR UPDATE
  LOOP
    v_spec := jsonb_build_object(
      'scope', v_row.scope,
      'target_type', v_row.target_type,
      'target_id', v_row.target_id,
      'role', v_row.role
    );
    v_skip_reason := NULL;
    v_grant_id := NULL;

    IF v_row.scope = 'entity'
       AND private.entity_project_id(v_row.target_type, v_row.target_id) IS DISTINCT FROM v_row.project_id THEN
      v_skip_reason := 'target_not_in_project';
    ELSE
      BEGIN
        INSERT INTO public.grants (user_id, scope, target_type, target_id, role)
        VALUES (v_uid, v_row.scope, v_row.target_type, v_row.target_id, v_row.role)
        ON CONFLICT ON CONSTRAINT grants_user_scope_target_role_key DO NOTHING
        RETURNING id INTO v_grant_id;
      EXCEPTION
        WHEN unique_violation THEN
          GET STACKED DIAGNOSTICS v_constraint = CONSTRAINT_NAME;
          IF v_constraint = 'idx_grants_one_candidate_editor' THEN
            v_skip_reason := 'candidate_has_editor';
          ELSE
            RAISE;
          END IF;
      END;
    END IF;

    IF v_skip_reason IS NOT NULL THEN
      v_skipped := v_skipped || jsonb_build_array(v_spec || jsonb_build_object('reason', v_skip_reason));
    ELSE
      UPDATE public.invitations i
      SET claimed_by = v_uid, claimed_at = now(), pending_email = NULL, pending_email_at = NULL
      WHERE i.id = v_row.id;
      IF v_grant_id IS NOT NULL THEN
        PERFORM private.audit_append(
          v_uid,
          v_row.project_id,
          NULL,
          'grant.claim',
          '{}',
          v_spec || jsonb_build_object('invitation_id', v_row.id, 'grant_id', v_grant_id),
          v_uid
        );
      END IF;
      v_claimed := v_claimed || jsonb_build_array(v_spec);
    END IF;
  END LOOP;

  FOR v_account_row IN
    DELETE FROM private.account_invitations i
    WHERE i.email = v_email
      AND (p_project_id IS NULL OR i.account_id = private.project_account_id(p_project_id))
    RETURNING i.*
  LOOP
    v_spec := jsonb_build_object('scope', 'account', 'target_type', NULL, 'target_id', v_account_row.account_id, 'role', 'admin');
    v_grant_id := NULL;

    INSERT INTO public.grants (user_id, scope, target_id, role)
    VALUES (v_uid, 'account', v_account_row.account_id, 'admin')
    ON CONFLICT ON CONSTRAINT grants_user_scope_target_role_key DO NOTHING
    RETURNING id INTO v_grant_id;

    IF v_grant_id IS NOT NULL THEN
      PERFORM private.audit_append(
        v_uid,
        NULL,
        v_account_row.account_id,
        'grant.claim',
        '{}',
        v_spec || jsonb_build_object('invitation_id', v_account_row.id, 'grant_id', v_grant_id),
        v_uid
      );
    END IF;
    v_claimed := v_claimed || jsonb_build_array(v_spec);
  END LOOP;

  RETURN jsonb_build_object('claimed', v_claimed, 'skipped', v_skipped);
END;
$$;

CREATE OR REPLACE FUNCTION private.admin_address_privileged (p_project_id uuid, p_email text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.invitations i
    WHERE (
        i.email = NULLIF(lower(btrim(p_email)), '')
        OR i.pending_email = NULLIF(lower(btrim(p_email)), '')
      )
      AND private.invitation_is_open(i)
      AND NOT (
        i.project_id = p_project_id
        AND i.scope = 'entity'
        AND i.role = 'editor'
        AND i.target_type IN ('candidate', 'organization')
      )
  )
  OR EXISTS (SELECT 1 FROM private.account_invitations i WHERE i.email = lower(btrim(p_email)));
$$;

CREATE OR REPLACE FUNCTION private.remove_left_over_accounts () RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_count integer;
BEGIN
  -- A grant being written to one of these accounts holds a key lock on it: wait for it, so that the statements below see the grant.
  PERFORM 1
  FROM auth.users u
  JOIN private.account_removals r ON r.user_id = u.id
  WHERE r.noted_at <= now() - interval '30 days'
  ORDER BY u.id
  FOR UPDATE OF u;

  DELETE FROM private.account_removals r
  WHERE EXISTS (SELECT 1 FROM public.grants g WHERE g.user_id = r.user_id);

  DELETE FROM auth.users u
  USING private.account_removals r
  WHERE r.user_id = u.id
    AND r.noted_at <= now() - interval '30 days'
    AND NOT EXISTS (
      SELECT 1
      FROM public.invitations i
      WHERE i.claimed_at IS NULL
        AND (i.expires_at IS NULL OR i.expires_at > now())
        AND lower(u.email) IN (i.email, i.pending_email)
    )
    AND NOT EXISTS (SELECT 1 FROM private.account_invitations i WHERE i.email = lower(u.email));
  GET DIAGNOSTICS v_count = ROW_COUNT;

  RETURN v_count;
END;
$$;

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
-- invite_account_admin: promise an account's admin grant to an address, and answer the invitation's id
--
-- Nothing is mailed. The address is stored trimmed and lower-cased, and one no invitation can go to is 22023. An address already invited to the account, or whose user already administers it, is 23505. Recorded as `invitation.insert` on the account, without the address.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.invite_account_admin (p_account_id uuid, p_email text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text := lower(btrim(p_email));
  v_id uuid;
BEGIN
  PERFORM private.require_account_admin_manager('invite_account_admin', p_account_id);
  PERFORM private.require_account('invite_account_admin', p_account_id);

  IF v_email IS NULL
     OR v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
     OR private.is_placeholder_email(v_email) THEN
    RAISE EXCEPTION 'invite_account_admin: the address is not one an invitation can be sent to'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.grants g
    JOIN auth.users u ON u.id = g.user_id
    WHERE g.scope = 'account' AND g.target_id = p_account_id AND g.role = 'admin' AND lower(btrim(u.email)) = v_email
  ) THEN
    RAISE EXCEPTION 'invite_account_admin: the address administers the account already'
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
EXECUTE ON FUNCTION private.require_account_admin_manager (text, uuid)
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
