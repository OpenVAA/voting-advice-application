-- Account functions: the calls with which whoever operates the deployment sets up, limits and suspends accounts, and the lists of accounts and of projects
--
-- Functions:
-- - private.require_operator() - refuse a caller who does not operate the deployment
-- - private.effective_project_features() - the feature keywords a project may use now
-- - set_account_limits() - set what an account may hold
-- - private.require_account() - lock an account, or refuse one that does not exist
-- - private.change_suspension() - add or lift one reason, for the four functions below
-- - suspend_account(), resume_account() - add or lift one reason an account is suspended
-- - suspend_project(), resume_project() - add or lift one reason a project is suspended
-- - create_account() - create an account with its limits
-- - set_up_account() - create an account with its first project and the first admins' invitations, once per key
-- - add_project_subdomain() - give a project one more host under the tenant zone
-- - subdomain_availability() - whether a project of an account could take a label under the tenant zone
-- - private.actor_scope(), record_actor_scope(), private.shown_actor_email() - for whom a user acts, its record on each audit row, and whose address a list keeps from a caller who may not know them
-- - admin_accounts() - one page of the accounts the caller manages
-- - admin_project_news() - the newest projects and first openings to voters the caller may manage
-- - admin_projects() - one page of the projects the caller administers, with their hosts, features and suspension reasons
-- - admin_project_history() - one page of what was done to a project, its people, hosts and settings, and by whom
--
-- The operator is a global admin or the service role, so a trusted service can make the same calls with nobody signed in.
--
-- Depends on:
-- - 109-deployment-settings.sql (tenant_zone, default_features)
-- - 306-project-domains.sql (public.project_domains, private.subdomain_label_refusal)
-- - 307-audit-triggers.sql (private.audit_append)
-- - 308-account-limits.sql (private.account_limits, private.suspensions, private.lock_account, private.suspension_reasons)
-- - 114-entitlements.sql (private.feature_allowed, private.voter_app_protected)
-- - 506-invitation-rpcs.sql (create_invitations)
-- - 509-admin-nomination-review-rpcs.sql (private.pending_tasks_page)
-- - 400-storage.sql (private.account_stored_bytes)
-- - 521-admin-mailing-rpcs.sql (private.account_daily_mails)
-- - 510-tenancy-rpcs.sql (private.project_create, private.require_project_permission, private.require_account_permission)
-- - 526-account-people-rpcs.sql (private.account_invitation_create, read when set_up_account is called)
--------------------------------------------------------------------------------
-- private.require_operator: refuse, with 42501, a caller who is neither the service role nor a global admin
--
-- The role is read from the `role` setting, which the API sets from the verified key or token and which a definer function's own rights do not change.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.require_operator (p_function text) RETURNS void LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
BEGIN
  IF current_setting('role', true) IS DISTINCT FROM 'service_role'
    AND public.user_can('global', NULL, 'account.edit_settings') IS NOT TRUE
  THEN
    RAISE EXCEPTION '%: the caller does not operate the deployment', p_function
      USING ERRCODE = '42501';
  END IF;
END;
$$;

--------------------------------------------------------------------------------
-- private.effective_project_features: the feature keywords a project may use now
--
-- Its own list, or the deployment's `default_features` when it has none, without the keywords it may not use (private.feature_allowed). NULL for a project that does not exist.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.effective_project_features (p_project_id uuid) RETURNS text[] LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT ARRAY(
    SELECT f.keyword
    FROM unnest(COALESCE(p.features, (SELECT s.default_features FROM private.deployment_settings s))) WITH ORDINALITY AS f (keyword, position)
    WHERE private.feature_allowed(p.id, f.keyword)
    ORDER BY f.position
  )
  FROM public.projects p
  WHERE p.id = p_project_id;
$$;

REVOKE
EXECUTE ON FUNCTION private.require_operator (text),
private.effective_project_features (uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- set_account_limits: set what an account may hold
--
-- Replaces every limit. `p_limits` holds each limit by its key (private.account_limits lists those the database holds an account to), and a key left out is no limit; NULL `p_allowed_features` is every feature. The caller must operate the deployment, else 42501. P0002 for an account that does not exist, 22023 for a NULL account or NULL limits and 23514 for a value that is no whole number from 0, a null one included, or a malformed keyword. Recorded as one `account.limits` row, which names the limits that changed and holds the old and the new ones, when they differ.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_account_limits (
  p_account_id uuid,
  p_limits jsonb,
  p_allowed_features text[]
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  c_none CONSTANT jsonb := '{"max_projects": null, "max_archived_projects": null, "max_storage_bytes": null, "max_daily_mails": null, "allowed_features": null}'::jsonb;
  v_old jsonb;
  v_new jsonb;
BEGIN
  PERFORM private.require_operator('set_account_limits');
  PERFORM private.require_account('set_account_limits', p_account_id);

  IF p_limits IS NULL THEN
    RAISE EXCEPTION 'set_account_limits: p_limits must be stated'
      USING ERRCODE = '22023';
  END IF;

  v_old := c_none || COALESCE((
    SELECT l.limits || jsonb_build_object('allowed_features', l.allowed_features)
    FROM private.account_limits l
    WHERE l.account_id = p_account_id
  ), '{}');

  INSERT INTO private.account_limits AS l (account_id, limits, allowed_features)
  VALUES (p_account_id, p_limits, p_allowed_features)
  ON CONFLICT (account_id) DO UPDATE
  SET
    limits = EXCLUDED.limits,
    allowed_features = EXCLUDED.allowed_features,
    updated_at = now();

  v_new := c_none || p_limits || jsonb_build_object('allowed_features', p_allowed_features);

  IF v_old <> v_new THEN
    PERFORM private.audit_append(
      (SELECT auth.uid()),
      NULL,
      p_account_id,
      'account.limits',
      ARRAY(
        SELECT k.name FROM jsonb_object_keys(v_old || v_new) AS k (name)
        WHERE v_old -> k.name IS DISTINCT FROM v_new -> k.name
        ORDER BY k.name
      ),
      jsonb_build_object('from', v_old, 'to', v_new),
      NULL
    );
  END IF;
END;
$$;

--------------------------------------------------------------------------------
-- private.require_account: lock an account, or refuse one that is not stated (22023) or does not exist (P0002)
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.require_account (p_function text, p_account_id uuid) RETURNS void LANGUAGE plpgsql VOLATILE
SET
  search_path = '' AS $$
BEGIN
  IF p_account_id IS NULL THEN
    RAISE EXCEPTION '%: p_account_id must be stated', p_function
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.lock_account(p_account_id);

  IF NOT EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = p_account_id) THEN
    RAISE EXCEPTION '%: the account does not exist', p_function
      USING ERRCODE = 'P0002';
  END IF;
END;
$$;

--------------------------------------------------------------------------------
-- private.change_suspension: add or lift one reason on an account or on a project, and bring the status of every project it touches in line
--
-- Adding a reason that is there, and lifting one that is not, change nothing. A project leaves `suspended` only when no reason of its own or of its account is left; an archived one stays archived. `manual` is refused with 22023: public.set_project_status alone writes it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.change_suspension (
  p_function text,
  p_account_id uuid,
  p_project_id uuid,
  p_reason text,
  p_suspend boolean
) RETURNS void LANGUAGE plpgsql VOLATILE
SET
  search_path = '' AS $$
DECLARE
  v_account_id uuid := COALESCE(p_account_id, private.project_account_id(p_project_id));
BEGIN
  IF num_nonnulls(p_account_id, p_project_id) <> 1 OR p_reason IS NULL OR p_reason = 'manual' THEN
    RAISE EXCEPTION '%: the target and a reason other than "manual" must each be stated', p_function
      USING ERRCODE = '22023';
  END IF;

  IF v_account_id IS NULL THEN
    RAISE EXCEPTION '%: the project does not exist', p_function
      USING ERRCODE = 'P0002';
  END IF;

  PERFORM private.require_account(p_function, v_account_id);

  IF p_suspend THEN
    INSERT INTO private.suspensions (account_id, project_id, reason)
    VALUES (p_account_id, p_project_id, p_reason)
    ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM private.suspensions s
    WHERE s.reason = p_reason AND (s.account_id = p_account_id OR s.project_id = p_project_id);
  END IF;

  UPDATE public.projects p
  SET status = CASE WHEN p_suspend THEN 'suspended' ELSE 'active' END::public.project_status
  WHERE p.account_id = v_account_id
    AND (p_project_id IS NULL OR p.id = p_project_id)
    AND p.status = CASE WHEN p_suspend THEN 'active' ELSE 'suspended' END::public.project_status
    AND (p_suspend OR cardinality(private.suspension_reasons(p.account_id, p.id)) = 0);
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.require_account (text, uuid),
private.change_suspension (text, uuid, uuid, text, boolean)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- suspend_account, resume_account, suspend_project, resume_project: add or lift one reason an account or a project is suspended
--
-- A reason is a keyword of the operator's own, such as the name of the process that suspends, so each process lifts only what it added. The caller must operate the deployment, else 42501; private.change_suspension states the rest.
--
-- With `p_spare_protected`, which is refused with 22023 when it is NULL, suspend_account refuses with OV114, and changes nothing, while the voter app of any project of the account that is not archived is protected for an election (private.voter_app_protected).
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.suspend_account (
  p_account_id uuid,
  p_reason text,
  p_spare_protected boolean DEFAULT false
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_operator('suspend_account');

  IF p_spare_protected IS NULL THEN
    RAISE EXCEPTION 'suspend_account: p_spare_protected must be stated'
      USING ERRCODE = '22023';
  END IF;

  -- Locked before the check, so that no project comes into the account between the two.
  PERFORM private.require_account('suspend_account', p_account_id);

  IF p_spare_protected AND EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.account_id = p_account_id AND p.status <> 'archived' AND private.voter_app_protected(p.id)
  ) THEN
    RAISE EXCEPTION 'suspend_account: a project of the account is protected for an election'
      USING ERRCODE = 'OV114';
  END IF;

  PERFORM private.change_suspension('suspend_account', p_account_id, NULL, p_reason, true);
END;
$$;

CREATE OR REPLACE FUNCTION public.resume_account (p_account_id uuid, p_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_operator('resume_account');
  PERFORM private.change_suspension('resume_account', p_account_id, NULL, p_reason, false);
END;
$$;

CREATE OR REPLACE FUNCTION public.suspend_project (p_project_id uuid, p_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_operator('suspend_project');
  PERFORM private.change_suspension('suspend_project', NULL, p_project_id, p_reason, true);
END;
$$;

CREATE OR REPLACE FUNCTION public.resume_project (p_project_id uuid, p_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_operator('resume_project');
  PERFORM private.change_suspension('resume_project', NULL, p_project_id, p_reason, false);
END;
$$;

--------------------------------------------------------------------------------
-- create_account: create an account with its limits, and answer its id
--
-- One transaction, so an account is never left without the limits asked for. The caller must operate the deployment, else 42501; a blank name is 22023, and the refusals of public.set_account_limits, which states the limits, pass through.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_account (
  p_name text,
  p_limits jsonb DEFAULT '{}',
  p_allowed_features text[] DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_account_id uuid;
BEGIN
  PERFORM private.require_operator('create_account');

  IF NULLIF(btrim(p_name), '') IS NULL THEN
    RAISE EXCEPTION 'create_account: p_name must be stated'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.accounts (name) VALUES (btrim(p_name)) RETURNING id INTO v_account_id;
  PERFORM public.set_account_limits(v_account_id, p_limits, p_allowed_features);

  RETURN v_account_id;
END;
$$;

--------------------------------------------------------------------------------
-- private.account_set_ups: the set-ups public.set_up_account has made, one per key
--
-- The ids have no foreign key, so a key stays used after its account is deleted and a late repeat of the call creates nothing. `request_hash` tells a repeat from another request made with the same key, and holds no address.
--------------------------------------------------------------------------------
CREATE TABLE private.account_set_ups (
  key text PRIMARY KEY CONSTRAINT account_set_ups_key_check CHECK (length(btrim(key)) BETWEEN 1 AND 200),
  request_hash bytea NOT NULL,
  account_id uuid,
  project_id uuid,
  invitation_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  account_invitation_id uuid
);

ALTER TABLE private.account_set_ups ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.account_set_ups
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- set_up_account: create an account with its limits, its first project and the invitations of the project's and the account's first admins, once per key
--
-- One transaction: any refusal leaves nothing behind, the key included. A repeat of the call with the same key and the same arguments creates nothing and answers the first call's ids with `created` false; the same key with other arguments is refused with OV110. Of two concurrent calls with one key, the second waits and then answers as a repeat.
--
-- `p_limits` and `p_allowed_features` are as in public.set_account_limits. `p_admin_email` is invited to administer the project and `p_account_admin_email` the account with all its projects; at least one is stated.
--
-- Answers `{ account_id, project_id, invitation_id, account_invitation_id, created }`, NULL for an invitation not asked for. The project starts closed to voters, and nothing is mailed. The caller must operate the deployment, else 42501; a blank name, no address and an address no invitation can go to are 22023, and the refusals of a new project (public.create_project, OV108 and OV109) pass through.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_up_account (
  p_key text,
  p_account_name text,
  p_project_name text,
  p_default_locale text,
  p_admin_email text DEFAULT NULL,
  p_locales text[] DEFAULT NULL,
  p_subdomain text DEFAULT NULL,
  p_limits jsonb DEFAULT '{}',
  p_allowed_features text[] DEFAULT NULL,
  p_account_admin_email text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text := NULLIF(lower(btrim(p_admin_email)), '');
  v_account_email text := NULLIF(lower(btrim(p_account_admin_email)), '');
  -- The keys hashed one by one have fixed places, and what was added after a key could first be used is hashed only when stated, so a repeat of any earlier call finds its hash.
  v_hash bytea := sha256(convert_to(jsonb_build_array(
    btrim(p_account_name), p_project_name, p_default_locale, v_email, p_locales, p_subdomain, p_limits -> 'max_projects', p_allowed_features
  )::text || CASE
    WHEN p_limits ?| ARRAY['max_archived_projects', 'max_storage_bytes', 'max_daily_mails']
      THEN jsonb_build_array(p_limits -> 'max_archived_projects', p_limits -> 'max_storage_bytes', p_limits -> 'max_daily_mails')::text
    ELSE ''
  END || COALESCE(
    NULLIF(p_limits - ARRAY['max_projects', 'max_archived_projects', 'max_storage_bytes', 'max_daily_mails'], '{}')::text, ''
  ) || COALESCE(to_jsonb(v_account_email)::text, ''), 'UTF8'));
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

    IF p_limits IS DISTINCT FROM '{}' OR p_allowed_features IS NOT NULL THEN
      PERFORM public.set_account_limits(v_set_up.account_id, p_limits, p_allowed_features);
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

--------------------------------------------------------------------------------
-- add_project_subdomain: give a project one more host under the tenant zone, and answer it
--
-- The caller must hold `account.manage_projects` on the project's account, else 42501. The label meets the rules of public.validate_project_domain: OV101 for no DNS label, OV102 for a reserved one, OV103 without a tenant zone; a host already taken is 23505. The project's first host becomes its primary one.
--
-- SECURITY DEFINER because it reads the tenant zone, which no API role reads.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.add_project_subdomain (p_project_id uuid, p_subdomain text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_host text;
BEGIN
  IF p_project_id IS NULL OR p_subdomain IS NULL THEN
    RAISE EXCEPTION 'add_project_subdomain: every argument must be stated'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.require_project_permission('add_project_subdomain', p_project_id, 'account.manage_projects', true);

  INSERT INTO public.project_domains (host, project_id, kind)
  VALUES (
    (SELECT concat_ws('.', p_subdomain, s.tenant_zone) FROM private.deployment_settings s),
    p_project_id,
    'subdomain'
  )
  RETURNING host INTO v_host;

  RETURN v_host;
END;
$$;

--------------------------------------------------------------------------------
-- subdomain_availability: whether a project of an account could take a label under the tenant zone
--
-- Answers `available`, `host-taken`, `reserved-label`, `invalid-label` or `no-tenant-zone`, the last on a deployment without a tenant zone. It holds nothing: create_project and add_project_subdomain decide when they write. The caller must hold `account.manage_projects` on the account, else 42501.
--
-- SECURITY DEFINER because it reads every project's hosts and the deployment settings.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.subdomain_availability (p_account_id uuid, p_subdomain text) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_zone text;
  v_refusal text;
BEGIN
  PERFORM private.require_account_permission('subdomain_availability', p_account_id, 'account.manage_projects');

  SELECT s.tenant_zone INTO v_zone FROM private.deployment_settings s;
  v_refusal := private.subdomain_label_refusal(p_subdomain);

  RETURN CASE
    WHEN v_zone IS NULL THEN 'no-tenant-zone'
    WHEN v_refusal = 'OV101' THEN 'invalid-label'
    WHEN v_refusal = 'OV102' THEN 'reserved-label'
    WHEN EXISTS (SELECT 1 FROM public.project_domains d WHERE d.host = p_subdomain || '.' || v_zone) THEN 'host-taken'
    ELSE 'available'
  END;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.subdomain_availability (uuid, text)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.subdomain_availability (uuid, text) TO authenticated;

--------------------------------------------------------------------------------
-- admin_accounts: one page of the accounts the caller manages, by name
--
-- An account is listed when the caller holds `account.manage_projects` on it, so a global admin reads every one and an account admin their own; anyone else reads an empty page. `p_search` narrows by name and `p_account_id` to one account.
--
-- Answers `{ total, rows, may_operate, tenant_zone }`. `may_operate` is whether the caller is a global admin, who alone creates accounts and sets their limits and suspensions. `tenant_zone` is the zone a project's subdomains lie under, NULL when the deployment has none and for a caller who manages no account. Each row has the account's `id`, `name` and `created_at`, its limits (`limits`, by key, and each of `max_projects`, `max_archived_projects`, `max_storage_bytes`, `max_daily_mails` and `allowed_features`, NULL for none), the bytes its projects' files take now (`stored_bytes`), the mails they sent to many in the last 24 hours (`daily_mails`), the reasons it is suspended (`suspensions`) and how many projects it holds in each status (`projects`).
--------------------------------------------------------------------------------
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
          'limits', COALESCE(l.limits, '{}'),
          'max_projects', l.limits -> 'max_projects',
          'max_archived_projects', l.limits -> 'max_archived_projects',
          'max_storage_bytes', l.limits -> 'max_storage_bytes',
          'max_daily_mails', l.limits -> 'max_daily_mails',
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

--------------------------------------------------------------------------------
-- private.actor_scope: whether a user acts for the whole deployment or for an account now, rather than for one project
--
-- `deployment` for a global admin, `account` for an admin of p_account_id, NULL for anyone else.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.actor_scope (p_user_id uuid, p_account_id uuid) RETURNS text LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT CASE min(g.scope)
    WHEN 'global' THEN 'deployment'
    WHEN 'account' THEN 'account'
  END
  FROM public.grants g
  WHERE g.user_id = p_user_id
    AND g.role = 'admin'
    AND (g.scope = 'global' OR (g.scope = 'account' AND g.target_id = p_account_id));
$$;

--------------------------------------------------------------------------------
-- record_actor_scope: write on a new audit row for whom its actor acts
--
-- Kept on the row, so that whose address a list shows does not change when the actor's grant ends or the project moves to another account.
--
-- SECURITY DEFINER because no API role executes private.actor_scope.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_actor_scope () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  NEW.actor_scope := COALESCE(
    private.actor_scope(NEW.actor_id, COALESCE(NEW.account_id, private.project_account_id(NEW.project_id))),
    'project'
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER record_actor_scope
BEFORE INSERT ON public.admin_audit_log FOR EACH ROW WHEN (NEW.actor_id IS NOT NULL)
EXECUTE FUNCTION public.record_actor_scope ();

--------------------------------------------------------------------------------
-- private.shown_actor_email: the address of a user who acted in a scope, as private.shown_email shows it to a viewer, for a list of what was done to a project of an account
--
-- An address of the scope `project` is shown to whoever reads the list, one of `account` to the account's admins and global admins, and one of `deployment` or of no known scope to global admins alone. NULL for everyone else.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.shown_actor_email (
  p_user_id uuid,
  p_scope text,
  p_account_id uuid,
  p_viewer uuid
) RETURNS text LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT private.shown_email(u.email)
  FROM auth.users u
  WHERE u.id = p_user_id
    AND CASE p_scope
      WHEN 'project' THEN true
      WHEN 'account' THEN private.actor_scope(p_viewer, p_account_id) IS NOT NULL
      ELSE private.actor_scope(p_viewer, p_account_id) = 'deployment'
    END;
$$;

REVOKE
EXECUTE ON FUNCTION private.actor_scope (uuid, uuid),
public.record_actor_scope (),
private.shown_actor_email (uuid, text, uuid, uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- admin_project_news: the newest projects and first openings to voters, newest first
--
-- One row when a project was created and one when it was first opened, read from public.admin_audit_log, of the projects on whose account the caller holds `account.manage_projects`; anyone else reads an empty page. A project created before the log held such rows has none.
--
-- Answers `{ total, rows }`; each row has its `kind` (`created` or `opened`), `created_at`, the address and the scope of who did it (`actor_email` and `actor_scope`, as in admin_project_history) and the project's `project_id`, `name`, `status`, `account_id` and `account_name`.
--
-- SECURITY DEFINER because no API role reads auth.users.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_project_news (
  p_offset integer DEFAULT 0,
  p_limit integer DEFAULT 20
) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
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
        l.actor_id,
        l.actor_scope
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
          'actor_email', private.shown_actor_email(p.actor_id, p.actor_scope, p.account_id, (SELECT auth.uid())),
          'actor_scope', NULLIF(p.actor_scope, 'project'),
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

--------------------------------------------------------------------------------
-- admin_projects: one page of the projects the caller administers, by name
--
-- A project is listed when the caller holds `project.edit_project_settings` on it, so its own admins, its account's admins and a global admin read it and an editor does not. `p_account_id`, `p_status` and `p_project_id` narrow the list, and `p_search` finds a part of the project's name, its account's name or one of its hosts.
--
-- Answers `{ total, rows }`; each row has the project's `id`, `name`, `status`, `open_for_voters`, `default_locale` and `created_at`, its `account_id` and `account_name`, whether the caller holds `account.manage_projects` on that account (`may_manage`), the reasons it is suspended (`suspensions`), its account's included only where `may_manage` is true, the keywords it may use now (`features`), the number of its pending tasks, as admin_pending_tasks counts them (`pending_tasks`), and its `hosts`, the primary first, each `{ host, is_primary, verified }`.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_projects (
  p_account_id uuid DEFAULT NULL,
  p_status public.project_status DEFAULT NULL,
  p_search text DEFAULT NULL,
  p_offset integer DEFAULT 0,
  p_limit integer DEFAULT 50,
  p_project_id uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  WITH listed AS (
    SELECT p.*, a.name AS account_name
    FROM public.projects p
    JOIN public.accounts a ON a.id = p.account_id
    CROSS JOIN LATERAL (SELECT NULLIF(lower(btrim(p_search)), '') AS text) q
    WHERE public.user_can('project', p.id, 'project.edit_project_settings')
      AND (p_project_id IS NULL OR p.id = p_project_id)
      AND (p_account_id IS NULL OR p.account_id = p_account_id)
      AND (p_status IS NULL OR p.status = p_status)
      AND (
        q.text IS NULL
        OR strpos(lower(p.name), q.text) > 0
        OR strpos(lower(a.name), q.text) > 0
        OR EXISTS (SELECT 1 FROM public.project_domains d WHERE d.project_id = p.id AND strpos(d.host, q.text) > 0)
      )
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
          'status', p.status,
          'open_for_voters', p.open_for_voters,
          'default_locale', p.default_locale,
          'created_at', p.created_at,
          'account_id', p.account_id,
          'account_name', p.account_name,
          'may_manage', public.user_can('account', p.account_id, 'account.manage_projects') IS TRUE,
          'suspensions', private.suspension_reasons(
            CASE WHEN public.user_can('account', p.account_id, 'account.manage_projects') THEN p.account_id END,
            p.id
          ),
          'features', private.effective_project_features(p.id),
          'pending_tasks', private.pending_tasks_page(ARRAY[p.id], NULL, NULL, NULL, 0, 1) -> 'total',
          'hosts', (
            SELECT COALESCE(
              jsonb_agg(
                jsonb_build_object('host', d.host, 'is_primary', d.is_primary, 'verified', d.verified_at IS NOT NULL)
                ORDER BY d.is_primary DESC, d.host
              ),
              '[]'::jsonb
            )
            FROM public.project_domains d
            WHERE d.project_id = p.id
          )
        )
        ORDER BY p.name, p.id
      )
      FROM page p
    ), '[]'::jsonb)
  );
$$;

--------------------------------------------------------------------------------
-- admin_project_history: one page of what was done to a project, its people, hosts and settings, newest first
--
-- Reads the project's rows of public.admin_audit_log that name no entity, for a caller who holds `project.manage_editors` on the project, as the log's read policy asks; anyone else is refused with 42501, and P0002 says to a global admin alone that the project does not exist.
--
-- Answers `{ total, rows }`; each row has the entry's `id`, `action`, `fields`, `details` and `created_at`, and the addresses of who acted (`actor_email`) and of whom it concerned (`subject_email`), each NULL when there is no such user, the user is gone, the address is a placeholder or the caller may not be shown it (private.shown_actor_email). `actor_scope` is `deployment` when a global admin acted, `account` when an admin of the project's account at the time did, else NULL. `program_name` is the connected program that acted for the actor, NULL when they acted themselves.
--
-- SECURITY DEFINER because no API role reads auth.users.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_project_history (
  p_project_id uuid,
  p_offset integer DEFAULT 0,
  p_limit integer DEFAULT 50
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_account_id uuid := private.project_account_id(p_project_id);
BEGIN
  PERFORM private.require_project_permission('admin_project_history', p_project_id, 'project.manage_editors');

  RETURN (
    WITH page AS (
      SELECT l.*
      FROM public.admin_audit_log l
      WHERE l.project_id = p_project_id AND l.entity_id IS NULL
      ORDER BY l.created_at DESC, l.id DESC
      OFFSET GREATEST(COALESCE(p_offset, 0), 0)
      LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100)
    )
    SELECT jsonb_build_object(
      'total', (
        SELECT count(*) FROM public.admin_audit_log l
        WHERE l.project_id = p_project_id AND l.entity_id IS NULL
      ),
      'rows', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', p.id,
            'action', p.action,
            'fields', p.fields,
            'details', p.details,
            'created_at', p.created_at,
            'actor_email', private.shown_actor_email(p.actor_id, p.actor_scope, v_account_id, (SELECT auth.uid())),
            'actor_scope', NULLIF(p.actor_scope, 'project'),
            'program_name', p.program_name,
            'subject_email', private.shown_actor_email(
              p.subject_user_id,
              COALESCE(private.actor_scope(p.subject_user_id, v_account_id), 'project'),
              v_account_id,
              (SELECT auth.uid())
            )
          )
          ORDER BY p.created_at DESC, p.id DESC
        )
        FROM page p
      ), '[]'::jsonb)
    )
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.set_account_limits (uuid, jsonb, text[]),
public.create_account (text, jsonb, text[]),
public.suspend_account (uuid, text, boolean),
public.resume_account (uuid, text),
public.suspend_project (uuid, text),
public.resume_project (uuid, text),
public.set_up_account (
  text,
  text,
  text,
  text,
  text,
  text[],
  text,
  jsonb,
  text[],
  text
),
public.add_project_subdomain (uuid, text),
public.admin_accounts (text, integer, integer, uuid),
public.admin_project_news (integer, integer),
public.admin_projects (
  uuid,
  public.project_status,
  text,
  integer,
  integer,
  uuid
),
public.admin_project_history (uuid, integer, integer)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.set_account_limits (uuid, jsonb, text[]),
public.create_account (text, jsonb, text[]),
public.suspend_account (uuid, text, boolean),
public.resume_account (uuid, text),
public.suspend_project (uuid, text),
public.resume_project (uuid, text),
public.set_up_account (
  text,
  text,
  text,
  text,
  text,
  text[],
  text,
  jsonb,
  text[],
  text
) TO authenticated,
service_role;

GRANT
EXECUTE ON FUNCTION public.add_project_subdomain (uuid, text),
public.admin_accounts (text, integer, integer, uuid),
public.admin_project_news (integer, integer),
public.admin_projects (
  uuid,
  public.project_status,
  text,
  integer,
  integer,
  uuid
),
public.admin_project_history (uuid, integer, integer) TO authenticated;
