--------------------------------------------------------------------------------
-- Forward migration: set_up_account also invites an admin of the account.
--
-- WHAT IT CHANGES.
-- - set_up_account takes `p_account_admin_email`, invited to administer the account with all its projects, and answers `account_invitation_id`. `p_admin_email`, the project's admin, may now be left out when the account's is stated.
-- - invite_account_admin writes through private.account_invitation_create, which set_up_account shares. Its behaviour stays.
--
-- WHAT IT LEAVES. Every set-up already made: its key still answers a repeat of the same call.
--------------------------------------------------------------------------------
ALTER TABLE private.account_set_ups
ADD COLUMN account_invitation_id uuid;

DROP FUNCTION public.set_up_account (
  text,
  text,
  text,
  text,
  text,
  text[],
  text,
  integer,
  text[],
  integer,
  bigint,
  integer
);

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

CREATE OR REPLACE FUNCTION public.invite_account_admin (p_account_id uuid, p_email text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_account_admin_manager('invite_account_admin', p_account_id);
  PERFORM private.require_account('invite_account_admin', p_account_id);

  RETURN private.account_invitation_create('invite_account_admin', p_account_id, p_email);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_up_account (
  p_key text,
  p_account_name text,
  p_project_name text,
  p_default_locale text,
  p_admin_email text DEFAULT NULL,
  p_locales text[] DEFAULT NULL,
  p_subdomain text DEFAULT NULL,
  p_max_projects integer DEFAULT NULL,
  p_allowed_features text[] DEFAULT NULL,
  p_max_archived_projects integer DEFAULT NULL,
  p_max_storage_bytes bigint DEFAULT NULL,
  p_max_daily_mails integer DEFAULT NULL,
  p_account_admin_email text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text := NULLIF(lower(btrim(p_admin_email)), '');
  v_account_email text := NULLIF(lower(btrim(p_account_admin_email)), '');
  v_hash bytea := sha256(convert_to(jsonb_build_array(
    btrim(p_account_name), p_project_name, p_default_locale, v_email, p_locales, p_subdomain, p_max_projects, p_allowed_features
  )::text || CASE
    -- An argument added later is hashed only when stated, so a key used before it still answers its repeat.
    WHEN num_nonnulls(p_max_archived_projects, p_max_storage_bytes, p_max_daily_mails) > 0
      THEN jsonb_build_array(p_max_archived_projects, p_max_storage_bytes, p_max_daily_mails)::text
    ELSE ''
  END || COALESCE(to_jsonb(v_account_email)::text, ''), 'UTF8'));
  v_set_up private.account_set_ups%ROWTYPE;
  v_created boolean;
BEGIN
  PERFORM private.require_operator('set_up_account');

  IF NULLIF(btrim(p_key), '') IS NULL OR NULLIF(btrim(p_account_name), '') IS NULL OR COALESCE(v_email, v_account_email) IS NULL THEN
    RAISE EXCEPTION 'set_up_account: p_key, p_account_name and one admin''s address must be stated'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO private.account_set_ups (key, request_hash) VALUES (p_key, v_hash) ON CONFLICT (key) DO NOTHING;
  v_created := FOUND;

  IF v_created THEN
    INSERT INTO public.accounts (name) VALUES (btrim(p_account_name)) RETURNING id INTO v_set_up.account_id;

    IF num_nonnulls(p_max_projects, p_allowed_features, p_max_archived_projects, p_max_storage_bytes, p_max_daily_mails) > 0 THEN
      PERFORM public.set_account_limits(
        v_set_up.account_id, p_max_projects, p_allowed_features, p_max_archived_projects, p_max_storage_bytes, p_max_daily_mails
      );
    END IF;

    v_set_up.project_id := private.project_create(
      gen_random_uuid(), v_set_up.account_id, p_project_name, p_default_locale, p_locales, false, p_subdomain
    );

    IF v_email IS NOT NULL THEN
      v_set_up.invitation_id := (
        public.create_invitations(
          v_set_up.project_id,
          jsonb_build_array(jsonb_build_object('scope', 'project', 'role', 'admin', 'email', v_email)),
          false
        ) -> 0 ->> 'id'
      )::uuid;
    END IF;

    IF v_account_email IS NOT NULL THEN
      v_set_up.account_invitation_id := private.account_invitation_create(
        'set_up_account', v_set_up.account_id, v_account_email
      );
    END IF;

    UPDATE private.account_set_ups s
    SET account_id = v_set_up.account_id, project_id = v_set_up.project_id,
        invitation_id = v_set_up.invitation_id, account_invitation_id = v_set_up.account_invitation_id
    WHERE s.key = p_key;
  ELSE
    SELECT * INTO v_set_up FROM private.account_set_ups s WHERE s.key = p_key;

    IF v_set_up.request_hash IS DISTINCT FROM v_hash THEN
      RAISE EXCEPTION 'set_up_account: the key was used for another request'
        USING ERRCODE = 'OV110';
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'account_id', v_set_up.account_id,
    'project_id', v_set_up.project_id,
    'invitation_id', v_set_up.invitation_id,
    'account_invitation_id', v_set_up.account_invitation_id,
    'created', v_created
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.account_invitation_create (text, uuid, text),
public.set_up_account (
  text,
  text,
  text,
  text,
  text,
  text[],
  text,
  integer,
  text[],
  integer,
  bigint,
  integer,
  text
)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION public.set_up_account (
  text,
  text,
  text,
  text,
  text,
  text[],
  text,
  integer,
  text[],
  integer,
  bigint,
  integer,
  text
) TO authenticated,
service_role;
