-- Account limits and suspensions: what an account may hold, why an account or a project is suspended, and the triggers that hold public.projects to both
--
-- Both serve whoever operates the deployment, not the account's own admins: the tables are in `private`, no API role reads or writes them, and 524-account-rpcs.sql holds the functions that do. An account with no row in either is unlimited and not suspended, which is how a single-project deployment stays.
--
-- Depends on:
-- - 100-tenancy.sql (public.accounts, public.projects, private.feature_keywords_valid)
-- - 114-entitlements.sql (private.limits_valid, private.plan_features)
-- - 307-audit-triggers.sql (private.audit_append)
CREATE TABLE private.account_limits (
  account_id uuid PRIMARY KEY REFERENCES public.accounts (id) ON DELETE CASCADE,
  -- The feature keywords the account's projects may use. NULL for every one.
  allowed_features text[] CONSTRAINT account_limits_allowed_features_check CHECK (
    allowed_features IS NULL
    OR private.feature_keywords_valid (allowed_features)
  ),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- What the account may hold, by key; a key left out is no limit. The database holds an account to four:
  -- - `max_projects`: projects that are not archived
  -- - `max_archived_projects`: archived projects beside those
  -- - `max_storage_bytes`: bytes the files of all its projects take, the archived ones' included
  -- - `max_daily_mails`: mails all its projects together send to many within 24 hours, beside each project's own limit
  limits jsonb NOT NULL DEFAULT '{}' CONSTRAINT account_limits_limits_check CHECK (private.limits_valid (limits))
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

REVOKE ALL ON TABLE private.account_limits,
private.suspensions
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- private.account_limit: an account's limit of one key, or NULL for no limit
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.account_limit (p_account_id uuid, p_key text) RETURNS bigint LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT (l.limits ->> p_key)::bigint FROM private.account_limits l WHERE l.account_id = p_account_id;
$$;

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
EXECUTE ON FUNCTION private.account_limit (uuid, text),
private.lock_account (uuid),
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
-- Limits. A project that is created, unarchived or moved into an account that already holds `max_projects` other projects that are not archived is refused with OV108, and one that is archived, or moved in archived, past `max_archived_projects` with OV111. A written feature list with a keyword outside `allowed_features`, or outside what the project was given (private.plan_features), is refused with OV109. Lowering a limit touches no project: those past it stay as they are, and private.effective_project_features drops a keyword no longer allowed.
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
  v_allowed_features text[];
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

  IF (v_arrives OR v_unarchived)
    AND NEW.status <> 'archived'
    AND (
      SELECT count(*) FROM public.projects p
      WHERE p.account_id = NEW.account_id AND p.status <> 'archived' AND p.id <> NEW.id
    ) >= private.account_limit(NEW.account_id, 'max_projects')
  THEN
    RAISE EXCEPTION 'projects: the account already holds as many projects as it may'
      USING ERRCODE = 'OV108';
  END IF;

  IF v_status_changes
    AND NEW.status = 'archived'
    AND (
      SELECT count(*) FROM public.projects p
      WHERE p.account_id = NEW.account_id AND p.status = 'archived' AND p.id <> NEW.id
    ) >= private.account_limit(NEW.account_id, 'max_archived_projects')
  THEN
    RAISE EXCEPTION 'projects: the account already holds as many archived projects as it may'
      USING ERRCODE = 'OV111';
  END IF;

  -- Not public.project_allowed_features: a project being moved is still stored under its old account, whose list must not decide.
  SELECT l.allowed_features INTO v_allowed_features FROM private.account_limits l WHERE l.account_id = NEW.account_id;

  IF v_features_change
    AND (
      NOT (NEW.features <@ v_allowed_features)
      OR NOT (NEW.features <@ private.plan_features(NEW.id))
    )
  THEN
    RAISE EXCEPTION 'projects: the account or the project may not use every one of these features'
      USING ERRCODE = 'OV109';
  END IF;

  RETURN NEW;
END;
$$;

--------------------------------------------------------------------------------
-- record_manual_suspension: give a project stored as suspended without a reason the `manual` one
--
-- Reached by a write of `suspended` to the table itself. public.set_project_status and the functions that suspend for another reason write their reason first.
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
