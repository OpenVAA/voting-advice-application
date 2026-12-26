--------------------------------------------------------------------------------
-- More limits of an account: archived projects, stored files and daily mail
--
-- WHAT IT ADDS.
-- - Three limits of private.account_limits, all NULL, which is none: `max_archived_projects`, held by the trigger on public.projects (OV111), `max_storage_bytes`, held by a restrictive policy on storage.objects that asks storage_has_room, and `max_daily_mails`, held by mail_allowance_take.
-- - mail_allowance, which tells which of the two mail limits a project meets first, and admin_project_news, the newest projects and first openings to voters.
--
-- WHAT IT CHANGES.
-- - set_account_limits and set_up_account take the new limits, and admin_accounts answers them with what is used.
-- - One stored file may be 20 MiB, the largest the apps' own inputs take, instead of 500 MiB. A larger file already stored stays.
--
-- WHAT IT LEAVES. Every existing limit, project, file and mail.
--------------------------------------------------------------------------------
ALTER TABLE private.account_limits
ADD COLUMN max_archived_projects integer CONSTRAINT account_limits_max_archived_projects_check CHECK (max_archived_projects >= 0),
ADD COLUMN max_storage_bytes bigint CONSTRAINT account_limits_max_storage_bytes_check CHECK (max_storage_bytes >= 0),
ADD COLUMN max_daily_mails integer CONSTRAINT account_limits_max_daily_mails_check CHECK (max_daily_mails >= 0);

UPDATE storage.buckets
SET
  file_size_limit = 20971520
WHERE
  id IN ('public-assets', 'private-assets');

DROP FUNCTION public.set_account_limits (uuid, integer, text[]);

DROP FUNCTION public.set_up_account (
  text,
  text,
  text,
  text,
  text,
  text[],
  text,
  integer,
  text[]
);

CREATE OR REPLACE FUNCTION public.enforce_project_account_rules () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_arrives boolean := TG_OP = 'INSERT';
  v_status_changes boolean := TG_OP = 'INSERT';
  v_features_change boolean := TG_OP = 'INSERT';
  v_unarchived boolean := false;
  v_limits private.account_limits%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    v_arrives := NEW.account_id IS DISTINCT FROM OLD.account_id;
    v_status_changes := v_arrives OR NEW.status IS DISTINCT FROM OLD.status;
    v_features_change := v_arrives OR NEW.features IS DISTINCT FROM OLD.features;
    v_unarchived := OLD.status = 'archived' AND NEW.status <> 'archived';
  END IF;

  IF NOT (v_status_changes OR v_features_change) THEN
    RETURN NEW;
  END IF;

  PERFORM private.lock_account(NEW.account_id);

  IF TG_OP = 'UPDATE' AND NEW.status = 'active' AND OLD.status <> 'active' THEN
    DELETE FROM private.suspensions s WHERE s.project_id = NEW.id AND s.reason = 'manual';
  END IF;

  IF v_status_changes AND NEW.status <> 'archived' THEN
    IF cardinality(private.suspension_reasons(NEW.account_id, NEW.id)) > 0 THEN
      NEW.status := 'suspended';
    ELSIF TG_OP = 'UPDATE' AND v_arrives AND OLD.status = 'suspended' THEN
      NEW.status := 'active';
    END IF;
  END IF;

  SELECT * INTO v_limits FROM private.account_limits l WHERE l.account_id = NEW.account_id;

  IF (v_arrives OR v_unarchived)
    AND NEW.status <> 'archived'
    AND (
      SELECT count(*) FROM public.projects p
      WHERE p.account_id = NEW.account_id AND p.status <> 'archived' AND p.id <> NEW.id
    ) >= v_limits.max_projects
  THEN
    RAISE EXCEPTION 'projects: the account already holds as many projects as it may'
      USING ERRCODE = 'OV108';
  END IF;

  IF v_status_changes
    AND NEW.status = 'archived'
    AND (
      SELECT count(*) FROM public.projects p
      WHERE p.account_id = NEW.account_id AND p.status = 'archived' AND p.id <> NEW.id
    ) >= v_limits.max_archived_projects
  THEN
    RAISE EXCEPTION 'projects: the account already holds as many archived projects as it may'
      USING ERRCODE = 'OV111';
  END IF;

  IF v_features_change AND NOT (NEW.features <@ v_limits.allowed_features) THEN
    RAISE EXCEPTION 'projects: the account may not use every one of these features'
      USING ERRCODE = 'OV109';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.account_stored_bytes (p_account_id uuid) RETURNS bigint LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(sum((o.metadata ->> 'size')::bigint), 0)::bigint
  FROM public.projects p
  JOIN storage.objects o
    ON o.bucket_id IN ('public-assets', 'private-assets')
    AND o.name COLLATE "C" >= p.id::text || '/'
    AND o.name COLLATE "C" < p.id::text || '0'
  WHERE p.account_id = p_account_id;
$$;

CREATE OR REPLACE FUNCTION public.storage_has_room (p_project text, p_bytes bigint) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE((
    SELECT u.stored < l.max_storage_bytes AND u.stored + GREATEST(COALESCE(p_bytes, 0), 0) <= l.max_storage_bytes
    FROM public.projects p
    JOIN private.account_limits l ON l.account_id = p.account_id
    CROSS JOIN LATERAL (SELECT private.account_stored_bytes(l.account_id) AS stored) u
    WHERE p.id::text = lower(p_project) AND l.max_storage_bytes IS NOT NULL
  ), true);
$$;

CREATE OR REPLACE FUNCTION private.account_daily_mails (p_account_id uuid) RETURNS bigint LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(sum(t.mails), 0)::bigint
  FROM public.projects p
  JOIN private.mail_allowance_takes t ON t.project_id = p.id
  WHERE p.account_id = p_account_id AND t.taken_at > now() - interval '24 hours';
$$;

CREATE OR REPLACE FUNCTION public.mail_allowance (p_project_id uuid, p_limit integer) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object('left', greatest(a.remaining, 0), 'limit', a.allowed, 'shared', a.shared)
  FROM (
    SELECT
      false AS shared,
      p_limit AS allowed,
      p_limit - COALESCE((
        SELECT sum(t.mails)
        FROM private.mail_allowance_takes t
        WHERE t.project_id = p_project_id AND t.taken_at > now() - interval '24 hours'
      ), 0) AS remaining
    UNION ALL
    SELECT true, l.max_daily_mails, l.max_daily_mails - private.account_daily_mails(l.account_id)
    FROM public.projects p
    JOIN private.account_limits l ON l.account_id = p.account_id
    WHERE p.id = p_project_id AND l.max_daily_mails IS NOT NULL
  ) a
  ORDER BY a.remaining, a.shared
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.mail_allowance_left (p_project_id uuid, p_limit integer) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT (public.mail_allowance(p_project_id, p_limit) ->> 'left')::integer;
$$;

CREATE OR REPLACE FUNCTION public.mail_allowance_take (
  p_project_id uuid,
  p_mails integer,
  p_limit integer,
  p_mailing_id uuid DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('mail_allowance:' || private.project_account_id(p_project_id)::text, 0));
  DELETE FROM private.mail_allowance_takes t
  WHERE t.project_id = p_project_id AND t.taken_at <= now() - interval '24 hours';
  IF p_mails > public.mail_allowance_left(p_project_id, p_limit) THEN
    RETURN false;
  END IF;
  INSERT INTO private.mail_allowance_takes (project_id, mailing_id, mails)
  VALUES (p_project_id, p_mailing_id, p_mails);
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_account_limits (
  p_account_id uuid,
  p_max_projects integer,
  p_allowed_features text[],
  p_max_archived_projects integer,
  p_max_storage_bytes bigint,
  p_max_daily_mails integer
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  c_limits CONSTANT text[] := ARRAY['max_projects', 'max_archived_projects', 'max_storage_bytes', 'max_daily_mails', 'allowed_features'];
  v_old jsonb;
  v_new jsonb;
BEGIN
  PERFORM private.require_operator('set_account_limits');
  PERFORM private.require_account('set_account_limits', p_account_id);

  SELECT jsonb_object_agg(k.name, to_jsonb(l) -> k.name) INTO v_old
  FROM unnest(c_limits) AS k (name)
  LEFT JOIN private.account_limits l ON l.account_id = p_account_id;

  INSERT INTO private.account_limits AS l (
    account_id, max_projects, max_archived_projects, max_storage_bytes, max_daily_mails, allowed_features
  )
  VALUES (
    p_account_id, p_max_projects, p_max_archived_projects, p_max_storage_bytes, p_max_daily_mails, p_allowed_features
  )
  ON CONFLICT (account_id) DO UPDATE
  SET
    max_projects = EXCLUDED.max_projects,
    max_archived_projects = EXCLUDED.max_archived_projects,
    max_storage_bytes = EXCLUDED.max_storage_bytes,
    max_daily_mails = EXCLUDED.max_daily_mails,
    allowed_features = EXCLUDED.allowed_features,
    updated_at = now()
  RETURNING (SELECT jsonb_object_agg(k.name, to_jsonb(l) -> k.name) FROM unnest(c_limits) AS k (name)) INTO v_new;

  IF v_old <> v_new THEN
    PERFORM private.audit_append(
      (SELECT auth.uid()),
      NULL,
      p_account_id,
      'account.limits',
      c_limits,
      jsonb_build_object('from', v_old, 'to', v_new),
      NULL
    );
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_up_account (
  p_key text,
  p_account_name text,
  p_project_name text,
  p_default_locale text,
  p_admin_email text,
  p_locales text[] DEFAULT NULL,
  p_subdomain text DEFAULT NULL,
  p_max_projects integer DEFAULT NULL,
  p_allowed_features text[] DEFAULT NULL,
  p_max_archived_projects integer DEFAULT NULL,
  p_max_storage_bytes bigint DEFAULT NULL,
  p_max_daily_mails integer DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text := lower(btrim(p_admin_email));
  v_hash bytea := sha256(convert_to(jsonb_build_array(
    btrim(p_account_name), p_project_name, p_default_locale, v_email, p_locales, p_subdomain, p_max_projects, p_allowed_features
  )::text || CASE
    -- A key used before these limits existed still answers its repeat.
    WHEN num_nonnulls(p_max_archived_projects, p_max_storage_bytes, p_max_daily_mails) > 0
      THEN jsonb_build_array(p_max_archived_projects, p_max_storage_bytes, p_max_daily_mails)::text
    ELSE ''
  END, 'UTF8'));
  v_set_up private.account_set_ups%ROWTYPE;
  v_created boolean;
BEGIN
  PERFORM private.require_operator('set_up_account');

  IF NULLIF(btrim(p_key), '') IS NULL OR NULLIF(btrim(p_account_name), '') IS NULL OR NULLIF(v_email, '') IS NULL THEN
    RAISE EXCEPTION 'set_up_account: p_key, p_account_name and p_admin_email must each be stated'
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

    v_set_up.invitation_id := (
      public.create_invitations(
        v_set_up.project_id,
        jsonb_build_array(jsonb_build_object('scope', 'project', 'role', 'admin', 'email', v_email)),
        false
      ) -> 0 ->> 'id'
    )::uuid;

    UPDATE private.account_set_ups s
    SET account_id = v_set_up.account_id, project_id = v_set_up.project_id, invitation_id = v_set_up.invitation_id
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
    'created', v_created
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_accounts (
  p_search text DEFAULT NULL,
  p_offset integer DEFAULT 0,
  p_limit integer DEFAULT 50,
  p_account_id uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  WITH managed AS (
    SELECT a.id, a.name, a.created_at
    FROM public.accounts a
    WHERE public.user_can('account', a.id, 'account.manage_projects')
  ),
  listed AS (
    SELECT * FROM managed m
    WHERE (p_account_id IS NULL OR m.id = p_account_id)
      AND (NULLIF(btrim(p_search), '') IS NULL OR strpos(lower(m.name), lower(btrim(p_search))) > 0)
  ),
  page AS (
    SELECT * FROM listed ORDER BY name, id
    OFFSET GREATEST(COALESCE(p_offset, 0), 0)
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100)
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM listed),
    'rows', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'name', p.name,
          'created_at', p.created_at,
          'max_projects', l.max_projects,
          'max_archived_projects', l.max_archived_projects,
          'max_storage_bytes', l.max_storage_bytes,
          'max_daily_mails', l.max_daily_mails,
          'allowed_features', l.allowed_features,
          'stored_bytes', private.account_stored_bytes(p.id),
          'daily_mails', private.account_daily_mails(p.id),
          'suspensions', private.suspension_reasons(p.id, NULL),
          'projects', (
            SELECT jsonb_build_object(
              'active', count(*) FILTER (WHERE r.status = 'active'),
              'suspended', count(*) FILTER (WHERE r.status = 'suspended'),
              'archived', count(*) FILTER (WHERE r.status = 'archived')
            )
            FROM public.projects r
            WHERE r.account_id = p.id
          )
        )
        ORDER BY p.name, p.id
      )
      FROM page p
      LEFT JOIN private.account_limits l ON l.account_id = p.id
    ), '[]'::jsonb),
    'may_operate', public.user_can('global', NULL, 'account.edit_settings') IS TRUE,
    'tenant_zone', (SELECT s.tenant_zone FROM private.deployment_settings s WHERE EXISTS (SELECT 1 FROM managed))
  );
$$;

CREATE OR REPLACE FUNCTION public.admin_project_news (p_offset integer DEFAULT 0, p_limit integer DEFAULT 20) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  WITH news AS (
    SELECT n.*, p.id AS project_id, p.name, p.status, p.account_id, a.name AS account_name
    FROM public.accounts a
    JOIN public.projects p ON p.account_id = a.id
    CROSS JOIN LATERAL (
      SELECT DISTINCT ON (l.action)
        l.id,
        CASE l.action WHEN 'project.create' THEN 'created' ELSE 'opened' END AS kind,
        l.created_at,
        l.actor_id
      FROM public.admin_audit_log l
      WHERE l.project_id = p.id
        AND l.entity_id IS NULL
        AND (l.action = 'project.create' OR (l.action = 'project.open' AND l.details -> 'to' = 'true'::jsonb))
      ORDER BY l.action, l.created_at, l.id
    ) n
    WHERE public.user_can('account', a.id, 'account.manage_projects')
  ),
  page AS (
    SELECT * FROM news ORDER BY created_at DESC, id DESC
    OFFSET GREATEST(COALESCE(p_offset, 0), 0)
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100)
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM news),
    'rows', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'kind', p.kind,
          'created_at', p.created_at,
          'actor_email', (SELECT private.shown_email(u.email) FROM auth.users u WHERE u.id = p.actor_id),
          'project_id', p.project_id,
          'name', p.name,
          'status', p.status,
          'account_id', p.account_id,
          'account_name', p.account_name
        )
        ORDER BY p.created_at DESC, p.id DESC
      )
      FROM page p
    ), '[]'::jsonb)
  );
$$;

CREATE POLICY "account_storage_limit" ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
WITH
  CHECK (
    bucket_id NOT IN ('public-assets', 'private-assets')
    OR (
      SELECT
        storage_has_room (
          (storage.foldername (storage.objects.name)) [1],
          COALESCE(
            storage.objects.metadata ->> 'contentLength',
            storage.objects.metadata ->> 'size'
          )::bigint
        )
    )
  );

REVOKE
EXECUTE ON FUNCTION private.account_stored_bytes (uuid),
private.account_daily_mails (uuid),
public.storage_has_room (text, bigint),
public.mail_allowance (uuid, integer),
public.set_account_limits (uuid, integer, text[], integer, bigint, integer),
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
  integer
),
public.admin_project_news (integer, integer)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION public.set_account_limits (uuid, integer, text[], integer, bigint, integer),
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
  integer
) TO authenticated,
service_role;

GRANT
EXECUTE ON FUNCTION public.storage_has_room (text, bigint) TO authenticated,
service_role;

GRANT
EXECUTE ON FUNCTION public.admin_project_news (integer, integer) TO authenticated;

GRANT
EXECUTE ON FUNCTION public.mail_allowance (uuid, integer) TO service_role;
