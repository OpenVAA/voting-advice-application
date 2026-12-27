--------------------------------------------------------------------------------
-- What an account may hold, why it is suspended, and the calls that set accounts up
--
-- WHAT IT ADDS.
-- - private.account_limits and private.suspensions, which no API role reads, and private.account_set_ups, the keys public.set_up_account has served.
-- - Triggers on public.projects that hold a written project to its account's limits (OV108, OV109) and keep it `suspended` while any reason is left, and triggers that audit accounts and suspensions.
-- - public.set_account_limits, suspend_account, resume_account, suspend_project, resume_project and set_up_account, for a global admin and the service role.
-- - public.add_project_subdomain, admin_accounts, admin_projects and admin_project_history, for a signed-in administrator, each limited to what the caller may manage.
--
-- WHAT IT CHANGES.
-- - public.set_project_status and set_project_features lock the project's account before the project.
-- - public.project_features leaves out the keywords the account's limits do.
-- - admin_audit_log_scope_action_check also admits the five actions of accounts and suspensions.
-- - A project already suspended gets the reason `manual`.
--
-- WHAT IT LEAVES. An account without a row in the new tables is unlimited and not suspended, so every other write of a project has the outcome it had. Every policy, grant and other function.
--------------------------------------------------------------------------------
ALTER TABLE public.admin_audit_log
DROP CONSTRAINT admin_audit_log_scope_action_check;

ALTER TABLE public.admin_audit_log
ADD CONSTRAINT admin_audit_log_scope_action_check CHECK (
  entity_id IS NOT NULL
  OR action IN (
    'grant.claim',
    'grant.revoke',
    'grant.assign',
    'invitation.insert',
    'invitation.delete',
    'project.create',
    'project.status',
    'domain.insert',
    'domain.primary',
    'domain.verify',
    'domain.unverify',
    'domain.delete',
    'settings.write',
    'customization.write',
    'project.features',
    'contact.opt_in',
    'project.locales',
    'project.open',
    'project.delete',
    'support.update',
    'support.delete',
    'nominations.compare',
    'account.create',
    'account.rename',
    'account.limits',
    'suspension.add',
    'suspension.lift'
  )
);

CREATE TABLE private.account_limits (
  account_id uuid PRIMARY KEY REFERENCES public.accounts (id) ON DELETE CASCADE,
  -- How many projects that are not archived the account may hold. NULL for no limit.
  max_projects integer CONSTRAINT account_limits_max_projects_check CHECK (max_projects >= 0),
  -- The feature keywords the account's projects may use. NULL for every one.
  allowed_features text[] CONSTRAINT account_limits_allowed_features_check CHECK (
    allowed_features IS NULL
    OR private.feature_keywords_valid (allowed_features)
  ),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- One reason an account, and with it every project it holds, or one project is suspended. The account or project stays suspended while any reason is left. `manual` is the reason a status change made through public.set_project_status records, and only a project has it.
CREATE TABLE private.suspensions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid REFERENCES public.accounts (id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects (id) ON DELETE CASCADE,
  reason text NOT NULL CONSTRAINT suspensions_reason_check CHECK (reason ~ '^[a-z][a-z0-9_-]{0,31}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT suspensions_target_check CHECK (num_nonnulls (account_id, project_id) = 1),
  CONSTRAINT suspensions_manual_check CHECK (
    reason <> 'manual'
    OR project_id IS NOT NULL
  ),
  CONSTRAINT suspensions_account_key UNIQUE (account_id, reason),
  CONSTRAINT suspensions_project_key UNIQUE (project_id, reason)
);

ALTER TABLE private.account_limits ENABLE ROW LEVEL SECURITY;

ALTER TABLE private.suspensions ENABLE ROW LEVEL SECURITY;

-- A project already suspended was suspended by hand.
INSERT INTO
  private.suspensions (project_id, reason)
SELECT
  id,
  'manual'
FROM
  public.projects
WHERE
  status = 'suspended';

REVOKE ALL ON TABLE private.account_limits,
private.suspensions
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- private.lock_account: make this transaction wait for, and then exclude, every other that counts or changes the account's projects, limits or suspensions
--
-- Two project creations of one account would otherwise each count the projects without the other's. A function that also locks a project's row takes this lock first.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.lock_account (p_account_id uuid) RETURNS void LANGUAGE sql VOLATILE
SET
  search_path = '' AS $$
  SELECT 1 FROM public.accounts a WHERE a.id = p_account_id FOR NO KEY UPDATE;
$$;

--------------------------------------------------------------------------------
-- private.suspension_reasons: the reasons that suspend a project, its account's included
--
-- Takes the account beside the project, because the triggers ask about a row that is not written yet.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.suspension_reasons (p_account_id uuid, p_project_id uuid) RETURNS text[] LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(array_agg(DISTINCT s.reason ORDER BY s.reason), '{}')
  FROM private.suspensions s
  WHERE s.account_id = p_account_id OR s.project_id = p_project_id;
$$;

REVOKE
EXECUTE ON FUNCTION private.lock_account (uuid),
private.suspension_reasons (uuid, uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- enforce_project_account_rules: hold a written project to its account's limits and to the suspensions
--
-- Status. Writing `active` lifts the project's own `manual` reason and no other; while another reason is left the project is stored `suspended`, a new project of a suspended account included. A project that moves to another account keeps only the reasons that still apply to it.
--
-- Limits. A project that is created, unarchived or moved into an account that already holds `max_projects` other projects that are not archived is refused with OV108. A written feature list with a keyword outside `allowed_features` is refused with OV109. Lowering a limit touches no project: those past it stay as they are, and private.effective_project_features drops a keyword no longer allowed.
--
-- SECURITY DEFINER because no API role reads the two tables, and the caller may not read every project of the account.
--------------------------------------------------------------------------------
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

  IF v_features_change AND NOT (NEW.features <@ v_limits.allowed_features) THEN
    RAISE EXCEPTION 'projects: the account may not use every one of these features'
      USING ERRCODE = 'OV109';
  END IF;

  RETURN NEW;
END;
$$;

--------------------------------------------------------------------------------
-- record_manual_suspension: give a project stored as suspended without a reason the `manual` one
--
-- Reached by a write of `suspended` to the table itself or by public.set_project_status; the functions that suspend for another reason write that reason first.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_manual_suspension () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF NEW.status = 'suspended' AND cardinality(private.suspension_reasons(NEW.account_id, NEW.id)) = 0 THEN
    INSERT INTO private.suspensions (project_id, reason) VALUES (NEW.id, 'manual');
  END IF;

  RETURN NULL;
END;
$$;

--------------------------------------------------------------------------------
-- record_suspension_audit: record a suspension reason added or lifted
--
-- One `suspension.add` row after an INSERT and one `suspension.lift` row after a DELETE, of the project or of the account, with the reason in `details`. The cascade of a deleted account or project writes none.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_suspension_audit () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_row private.suspensions%ROWTYPE;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_row := OLD;
  ELSE
    v_row := NEW;
  END IF;

  IF EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = v_row.account_id)
    OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = v_row.project_id)
  THEN
    PERFORM private.audit_append(
      (SELECT auth.uid()),
      v_row.project_id,
      v_row.account_id,
      CASE TG_OP WHEN 'DELETE' THEN 'suspension.lift' ELSE 'suspension.add' END,
      '{}',
      jsonb_build_object('reason', v_row.reason),
      NULL
    );
  END IF;

  RETURN NULL;
END;
$$;

--------------------------------------------------------------------------------
-- record_account_audit: record an account's creation and each change of its name
--
-- One `account.create` row after an INSERT, and one `account.rename` row with the old and the new name in `details` after an UPDATE that changed the name.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_account_audit () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM private.audit_append((SELECT auth.uid()), NULL, NEW.id, 'account.create', '{}', '{}', NULL);
  ELSIF OLD.name IS DISTINCT FROM NEW.name THEN
    PERFORM private.audit_append(
      (SELECT auth.uid()),
      NULL,
      NEW.id,
      'account.rename',
      ARRAY['name'],
      jsonb_build_object('from', OLD.name, 'to', NEW.name),
      NULL
    );
  END IF;

  RETURN NULL;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.enforce_project_account_rules (),
public.record_manual_suspension (),
public.record_suspension_audit (),
public.record_account_audit ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE TRIGGER enforce_account_rules
BEFORE INSERT OR UPDATE OF account_id,
status,
features ON public.projects FOR EACH ROW
EXECUTE FUNCTION public.enforce_project_account_rules ();

CREATE TRIGGER record_manual_suspension
AFTER INSERT OR UPDATE OF status ON public.projects FOR EACH ROW
EXECUTE FUNCTION public.record_manual_suspension ();

CREATE TRIGGER record_audit
AFTER INSERT OR DELETE ON private.suspensions FOR EACH ROW
EXECUTE FUNCTION public.record_suspension_audit ();

CREATE TRIGGER record_audit
AFTER INSERT OR UPDATE OF name ON public.accounts FOR EACH ROW
EXECUTE FUNCTION public.record_account_audit ();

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
-- Its own list, or the deployment's `default_features` when it has none, without the keywords its account's limits leave out. NULL for a project that does not exist.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.effective_project_features (p_project_id uuid) RETURNS text[] LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT ARRAY(
    SELECT f.keyword
    FROM unnest(COALESCE(p.features, (SELECT s.default_features FROM private.deployment_settings s))) WITH ORDINALITY AS f (keyword, position)
    WHERE l.allowed_features IS NULL OR f.keyword = ANY (l.allowed_features)
    ORDER BY f.position
  )
  FROM public.projects p
  LEFT JOIN private.account_limits l ON l.account_id = p.account_id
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
-- Writes both limits as stated, NULL for none. The caller must operate the deployment, else 42501. P0002 for an account that does not exist, 22023 for a NULL account and 23514 for a negative number or a malformed keyword. Recorded as one `account.limits` row with the old and the new limits when they differ.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_account_limits (
  p_account_id uuid,
  p_max_projects integer,
  p_allowed_features text[]
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_old private.account_limits%ROWTYPE;
BEGIN
  PERFORM private.require_operator('set_account_limits');
  PERFORM private.require_account('set_account_limits', p_account_id);

  SELECT * INTO v_old FROM private.account_limits l WHERE l.account_id = p_account_id;

  INSERT INTO private.account_limits (account_id, max_projects, allowed_features)
  VALUES (p_account_id, p_max_projects, p_allowed_features)
  ON CONFLICT (account_id) DO UPDATE
  SET max_projects = EXCLUDED.max_projects, allowed_features = EXCLUDED.allowed_features, updated_at = now();

  IF v_old.max_projects IS DISTINCT FROM p_max_projects OR v_old.allowed_features IS DISTINCT FROM p_allowed_features THEN
    PERFORM private.audit_append(
      (SELECT auth.uid()),
      NULL,
      p_account_id,
      'account.limits',
      ARRAY['max_projects', 'allowed_features'],
      jsonb_build_object(
        'from', jsonb_build_object('max_projects', v_old.max_projects, 'allowed_features', v_old.allowed_features),
        'to', jsonb_build_object('max_projects', p_max_projects, 'allowed_features', p_allowed_features)
      ),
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
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.suspend_account (p_account_id uuid, p_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_operator('suspend_account');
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
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE private.account_set_ups ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.account_set_ups
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- set_up_account: create an account with its limits, its first project and that project's first admin invitation, once per key
--
-- One transaction: any refusal leaves nothing behind, the key included. A repeat of the call with the same key and the same arguments creates nothing and answers the first call's ids with `created` false; the same key with other arguments is refused with OV110. Of two concurrent calls with one key, the second waits and then answers as a repeat.
--
-- Answers `{ account_id, project_id, invitation_id, created }`. The project starts closed to voters, and nothing is mailed. The caller must operate the deployment, else 42501; a blank name and an address no invitation can go to are 22023, and the refusals of a new project (public.create_project, OV108 and OV109) pass through.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_up_account (
  p_key text,
  p_account_name text,
  p_project_name text,
  p_default_locale text,
  p_admin_email text,
  p_locales text[] DEFAULT NULL,
  p_subdomain text DEFAULT NULL,
  p_max_projects integer DEFAULT NULL,
  p_allowed_features text[] DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text := lower(btrim(p_admin_email));
  v_hash bytea := sha256(convert_to(jsonb_build_array(
    btrim(p_account_name), p_project_name, p_default_locale, v_email, p_locales, p_subdomain, p_max_projects, p_allowed_features
  )::text, 'UTF8'));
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

    IF num_nonnulls(p_max_projects, p_allowed_features) > 0 THEN
      PERFORM public.set_account_limits(v_set_up.account_id, p_max_projects, p_allowed_features);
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

--------------------------------------------------------------------------------
-- add_project_subdomain: give a project one more host under the tenant zone, and answer it
--
-- The caller must hold `account.manage_projects` on the project's account, else 42501. The label meets the rules of public.validate_project_domain: OV101 for no DNS label, OV102 for a reserved one, OV103 without a tenant zone; a host already taken is 23505. The project's first host is primary whatever `p_is_primary` says.
--
-- SECURITY DEFINER because it reads the tenant zone, which no API role reads.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.add_project_subdomain (
  p_project_id uuid,
  p_subdomain text,
  p_is_primary boolean DEFAULT false
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_host text;
BEGIN
  IF p_project_id IS NULL OR p_subdomain IS NULL OR p_is_primary IS NULL THEN
    RAISE EXCEPTION 'add_project_subdomain: every argument must be stated'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.require_project_permission('add_project_subdomain', p_project_id, 'account.manage_projects', true);

  INSERT INTO public.project_domains (host, project_id, kind, is_primary)
  VALUES (
    (SELECT concat_ws('.', p_subdomain, s.tenant_zone) FROM private.deployment_settings s),
    p_project_id,
    'subdomain',
    p_is_primary
  )
  RETURNING host INTO v_host;

  RETURN v_host;
END;
$$;

--------------------------------------------------------------------------------
-- admin_accounts: one page of the accounts the caller manages, by name
--
-- An account is listed when the caller holds `account.manage_projects` on it, so a global admin reads every one and an account admin their own; anyone else reads an empty page. `p_search` narrows by name and `p_account_id` to one account.
--
-- Answers `{ total, rows, may_operate, tenant_zone }`. `may_operate` is whether the caller is a global admin, who alone creates accounts and sets their limits and suspensions. `tenant_zone` is the zone a project's subdomains lie under, NULL when the deployment has none and for a caller who manages no account. Each row has the account's `id`, `name` and `created_at`, its limits (`max_projects`, `allowed_features`, NULL for none), the reasons it is suspended (`suspensions`) and how many projects it holds in each status (`projects`).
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
          'max_projects', l.max_projects,
          'allowed_features', l.allowed_features,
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
-- admin_projects: one page of the projects the caller administers, by name
--
-- A project is listed when the caller holds `project.edit_project_settings` on it, so its own admins, its account's admins and a global admin read it and an editor does not. `p_account_id`, `p_status` and `p_project_id` narrow the list, and `p_search` finds a part of the project's name, its account's name or one of its hosts.
--
-- Answers `{ total, rows }`; each row has the project's `id`, `name`, `status`, `open_for_voters`, `default_locale` and `created_at`, its `account_id` and `account_name`, whether the caller holds `account.manage_projects` on that account (`may_manage`), the reasons it is suspended, its account's included (`suspensions`), the keywords it may use now (`features`), the number of its pending tasks, as admin_pending_tasks counts them (`pending_tasks`), and its `hosts`, the primary first, each `{ host, is_primary, verified }`.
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
          'suspensions', private.suspension_reasons(p.account_id, p.id),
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
-- Answers `{ total, rows }`; each row has the entry's `id`, `action`, `fields`, `details` and `created_at`, and the addresses of who acted (`actor_email`) and of whom it concerned (`subject_email`), each NULL when there is no such user, the user is gone or the address is a placeholder.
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
            'actor_email', (SELECT private.shown_email(u.email) FROM auth.users u WHERE u.id = p.actor_id),
            'subject_email', (SELECT private.shown_email(u.email) FROM auth.users u WHERE u.id = p.subject_user_id)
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
EXECUTE ON FUNCTION public.set_account_limits (uuid, integer, text[]),
public.suspend_account (uuid, text),
public.resume_account (uuid, text),
public.suspend_project (uuid, text),
public.resume_project (uuid, text),
public.set_up_account (text, text, text, text, text, text[], text, integer, text[]),
public.add_project_subdomain (uuid, text, boolean),
public.admin_accounts (text, integer, integer, uuid),
public.admin_projects (uuid, public.project_status, text, integer, integer, uuid),
public.admin_project_history (uuid, integer, integer)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.set_account_limits (uuid, integer, text[]),
public.suspend_account (uuid, text),
public.resume_account (uuid, text),
public.suspend_project (uuid, text),
public.resume_project (uuid, text),
public.set_up_account (text, text, text, text, text, text[], text, integer, text[]) TO authenticated,
service_role;

GRANT
EXECUTE ON FUNCTION public.add_project_subdomain (uuid, text, boolean),
public.admin_accounts (text, integer, integer, uuid),
public.admin_projects (uuid, public.project_status, text, integer, integer, uuid),
public.admin_project_history (uuid, integer, integer) TO authenticated;

--------------------------------------------------------------------------------
-- The re-issued functions
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_project_status (p_project_id uuid, p_status public.project_status) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_status IS NULL THEN
    RAISE EXCEPTION 'set_project_status: p_project_id and p_status must each be stated'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.require_project_permission('set_project_status', p_project_id, 'account.manage_projects', true);

  PERFORM private.lock_account(private.project_account_id(p_project_id));

  UPDATE public.projects SET status = p_status WHERE id = p_project_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_project_features (p_project_id uuid, p_features text[]) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL THEN
    RAISE EXCEPTION 'set_project_features: p_project_id must be stated'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.require_project_permission('set_project_features', p_project_id, 'account.manage_projects', true);

  PERFORM private.lock_account(private.project_account_id(p_project_id));

  UPDATE public.projects SET features = p_features WHERE id = p_project_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.project_features (p_project_id uuid) RETURNS text[] LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL THEN
    RAISE EXCEPTION 'project_features: p_project_id must be stated'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.require_project_permission('project_features', p_project_id, 'project.read_entities');

  RETURN private.effective_project_features(p_project_id);
END;
$$;
