-- Entitlements: what one project may use, as limits and features, and how much of each limit it has used
--
-- A limit is a key with a number and a feature is a keyword. The database checks the shape of both and names a key only where it enforces it, so a plan's numbers, a new limit and a new restricted feature are data. The keys the application knows are listed in @openvaa/app-shared (`PLAN_LIMITS`, `PLAN_FEATURES`).
--
-- They serve whoever operates the deployment. The tables are in `private`, no API role reads or writes them, and 528-plan-rpcs.sql holds the functions that do. A project with no row in private.project_entitlements has no limits and every feature, which is how a deployment without plans stays.
--
-- Provides:
-- - private.plans - the named sets of limits and features the operator gives projects
-- - private.project_entitlements - what one project was given: a copy of its plan, and extras on top
-- - private.project_usage - what a project has used of the limits that are counted or timed, rather than read off its rows
-- - private.limits_valid() - whether an object is a set of limits
-- - private.project_limit(), private.feature_allowed() - what holds for a project; every enforcement asks one of the two
-- - private.voter_app_protected() - whether an election is so near that no limit closes the voter app
-- - private.contestant_time_over() - whether the time of the Contestant App has run out
-- - private.contestants_held() - how many contestants a project counts as holding
-- - private.limit_used() - how much of a limit a project has used
-- - private.set_closing_times(), private.start_period() - when the time of each app runs out
-- - project_allowed_features(), start_voter_session() - what the apps ask
-- - the triggers that give a new project the default plan, start the two periods (the Contestant App's trigger is in 300-auth-tables.sql) and hold a project to its contestants
--
-- Depends on:
-- - 100-tenancy.sql (public.projects, private.feature_keywords_valid)
-- - 101-elections.sql, 102-entities.sql, 106-app-settings.sql
--------------------------------------------------------------------------------
-- private.limits_valid: is this a set of limits?
--
-- An object whose keys have the shape of a feature keyword and whose values are whole numbers from 0 to 10^12. A limit that does not hold is left out, never null.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.limits_valid (p_limits jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN jsonb_typeof(p_limits) IS DISTINCT FROM 'object' THEN false
    ELSE NOT EXISTS (
      SELECT 1 FROM jsonb_each(p_limits) AS l (key, value)
      WHERE l.key !~ '^[a-z][a-z0-9_-]{0,31}$'
        OR jsonb_typeof(l.value) <> 'number'
        OR (l.value #>> '{}') !~ '^[0-9]{1,13}$'
        OR (l.value #>> '{}')::numeric > 1000000000000
    )
  END;
$$;

REVOKE
EXECUTE ON FUNCTION private.limits_valid (jsonb)
FROM
  PUBLIC;

CREATE TABLE private.plans (
  key text PRIMARY KEY CONSTRAINT plans_key_check CHECK (key ~ '^[a-z][a-z0-9_-]{0,31}$'),
  name text NOT NULL CONSTRAINT plans_name_check CHECK (btrim(name) <> ''),
  limits jsonb NOT NULL DEFAULT '{}' CONSTRAINT plans_limits_check CHECK (private.limits_valid (limits)),
  -- NULL for every feature.
  features text[] CONSTRAINT plans_features_check CHECK (
    features IS NULL
    OR private.feature_keywords_valid (features)
  ),
  -- Whether a new project gets it.
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_plans_one_default ON private.plans (is_default)
WHERE
  is_default;

CREATE TABLE private.project_entitlements (
  project_id uuid PRIMARY KEY REFERENCES public.projects (id) ON DELETE CASCADE,
  -- The plan it was given, its name included, both as they were then. No foreign key: the project keeps what it was given when the plan is changed or deleted.
  plan_key text NOT NULL,
  plan_name text NOT NULL,
  limits jsonb NOT NULL CONSTRAINT project_entitlements_limits_check CHECK (private.limits_valid (limits)),
  features text[] CONSTRAINT project_entitlements_features_check CHECK (
    features IS NULL
    OR private.feature_keywords_valid (features)
  ),
  -- Added to the limits of the same keys. A key the plan does not limit stays unlimited.
  extra_limits jsonb NOT NULL DEFAULT '{}' CONSTRAINT project_entitlements_extra_limits_check CHECK (private.limits_valid (extra_limits)),
  extra_features text[] NOT NULL DEFAULT '{}' CONSTRAINT project_entitlements_extra_features_check CHECK (private.feature_keywords_valid (extra_features)),
  given_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- When the time of each app runs out, NULL while it has not started or has no limit. Kept by private.set_closing_times, so that the visibility rules read one column.
  voters_close_at timestamptz,
  contestants_close_at timestamptz
);

CREATE TABLE private.project_usage (
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  key text NOT NULL CONSTRAINT project_usage_key_check CHECK (key ~ '^[a-z][a-z0-9_-]{0,31}$'),
  used bigint NOT NULL DEFAULT 0,
  since timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, key)
);

ALTER TABLE private.plans ENABLE ROW LEVEL SECURITY;

ALTER TABLE private.project_entitlements ENABLE ROW LEVEL SECURITY;

ALTER TABLE private.project_usage ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.plans,
private.project_entitlements,
private.project_usage
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- private.project_limit: a project's limit of one key, its extra included, or NULL for no limit
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.project_limit (p_project_id uuid, p_key text) RETURNS bigint LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT (e.limits ->> p_key)::bigint + COALESCE((e.extra_limits ->> p_key)::bigint, 0)
  FROM private.project_entitlements e
  WHERE e.project_id = p_project_id;
$$;

--------------------------------------------------------------------------------
-- private.feature_allowed: whether a project may use a restricted feature
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.feature_allowed (p_project_id uuid, p_feature text) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM private.project_entitlements e
    WHERE e.project_id = p_project_id
      AND e.features IS NOT NULL
      AND p_feature <> ALL (e.features || e.extra_features)
  );
$$;

--------------------------------------------------------------------------------
-- private.voter_app_protected: is an election of the project today or within its `protected_days`?
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.voter_app_protected (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.elections e
    WHERE e.project_id = p_project_id
      AND e.election_date >= current_date
      AND e.election_date - current_date <= private.project_limit(p_project_id, 'protected_days')
  );
$$;

--------------------------------------------------------------------------------
-- private.contestant_time_over: has the time the plan gives the Contestant App run out?
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.contestant_time_over (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM private.project_entitlements e
    WHERE e.project_id = p_project_id AND e.contestants_close_at <= now()
  );
$$;

--------------------------------------------------------------------------------
-- private.organizations_are_contestants: does the project's Contestant App serve organizations?
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.organizations_are_contestants (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.app_settings s
    WHERE s.project_id = p_project_id
      AND s.settings #> '{contestantApp,servedEntityTypes,organization}' IS NOT NULL
  );
$$;

--------------------------------------------------------------------------------
-- private.contestants_held: the project's candidates, and its organizations when its Contestant App serves them
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.contestants_held (p_project_id uuid) RETURNS bigint LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT (SELECT count(*) FROM public.candidates c WHERE c.project_id = p_project_id)
    + CASE
      WHEN private.organizations_are_contestants(p_project_id)
        THEN (SELECT count(*) FROM public.organizations o WHERE o.project_id = p_project_id)
      ELSE 0
    END;
$$;

--------------------------------------------------------------------------------
-- private.limit_used: how much of a limit a project has used, or NULL for a key whose use is not known here
--
-- A period counts the days begun since it started, 0 before that.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.limit_used (p_project_id uuid, p_key text) RETURNS bigint LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT CASE p_key
    WHEN 'contestants' THEN private.contestants_held(p_project_id)
    WHEN 'voter_sessions' THEN COALESCE(u.used, 0)
    WHEN 'voter_days' THEN COALESCE(ceil(extract(epoch FROM now() - u.since) / 86400), 0)
    WHEN 'contestant_days' THEN COALESCE(ceil(extract(epoch FROM now() - u.since) / 86400), 0)
  END::bigint
  FROM (SELECT 1) one
  LEFT JOIN private.project_usage u ON u.project_id = p_project_id AND u.key = p_key;
$$;

--------------------------------------------------------------------------------
-- private.set_closing_times: write again when the time of each app of a project runs out
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.set_closing_times (p_project_id uuid) RETURNS void LANGUAGE sql VOLATILE
SET
  search_path = '' AS $$
  UPDATE private.project_entitlements e
  SET
    voters_close_at = (
      SELECT u.since + private.project_limit(p_project_id, 'voter_days') * interval '1 day'
      FROM private.project_usage u WHERE u.project_id = p_project_id AND u.key = 'voter_days'
    ),
    contestants_close_at = (
      SELECT u.since + private.project_limit(p_project_id, 'contestant_days') * interval '1 day'
      FROM private.project_usage u WHERE u.project_id = p_project_id AND u.key = 'contestant_days'
    )
  WHERE e.project_id = p_project_id;
$$;

--------------------------------------------------------------------------------
-- private.start_period: start a project's period of this key now, unless it has started
--
-- Every project's periods are kept, so that a plan given later counts from the true start.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.start_period (p_project_id uuid, p_key text) RETURNS void LANGUAGE plpgsql VOLATILE
SET
  search_path = '' AS $$
BEGIN
  INSERT INTO private.project_usage (project_id, key) VALUES (p_project_id, p_key)
  ON CONFLICT DO NOTHING;
  IF FOUND THEN
    PERFORM private.set_closing_times(p_project_id);
  END IF;
END;
$$;

--------------------------------------------------------------------------------
-- project_allowed_features: the restricted features a project may use, or NULL for every one
--
-- The apps ask it with every settings read, as anon too, and leave out what a stored setting asks for beyond it. It says only which features the project has.
--
-- SECURITY DEFINER because no API role reads the entitlements.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.project_allowed_features (p_project_id uuid) RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT CASE WHEN e.features IS NOT NULL THEN e.features || e.extra_features END
  FROM private.project_entitlements e
  WHERE e.project_id = p_project_id;
$$;

--------------------------------------------------------------------------------
-- start_voter_session: count one visit to the project's questions or results, and say whether it may go on
--
-- Counts nothing and answers true for a project with no limit on `voter_sessions`, for one that is not open to voters, whose pages are closed by other rules, and for a caller who may read the project's entities, who works on it. Past the limit it lets in `voter_session_grace` percent more, and everyone while the voter app is protected. A visit it refuses is not counted.
--
-- It is told nothing about the visitor and stores nothing but the count, so it cannot tell a repeated call from a new visit.
--
-- SECURITY DEFINER because no API role reads or writes the usage.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.start_voter_session (p_project_id uuid) RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_max bigint := private.project_limit(p_project_id, 'voter_sessions');
BEGIN
  IF v_max IS NULL
    OR NOT public.project_open_for_voters(p_project_id)
    OR public.user_can('project', p_project_id, 'project.read_entities')
  THEN
    RETURN true;
  END IF;

  IF NOT private.voter_app_protected(p_project_id) THEN
    v_max := v_max + v_max * COALESCE(private.project_limit(p_project_id, 'voter_session_grace'), 0) / 100;
    IF v_max <= private.limit_used(p_project_id, 'voter_sessions') THEN
      RETURN false;
    END IF;
  END IF;

  INSERT INTO private.project_usage AS u (project_id, key, used) VALUES (p_project_id, 'voter_sessions', 1)
  ON CONFLICT (project_id, key) DO UPDATE SET used = u.used + 1;
  RETURN true;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.project_allowed_features (uuid),
public.start_voter_session (uuid)
FROM
  PUBLIC,
  service_role;

GRANT
EXECUTE ON FUNCTION public.project_allowed_features (uuid),
public.start_voter_session (uuid) TO anon,
authenticated;

-- account_access_mail_settings asks it with the service role's rights.
GRANT
EXECUTE ON FUNCTION public.project_allowed_features (uuid) TO service_role;

--------------------------------------------------------------------------------
-- give_default_plan: give a new project the default plan, when there is one
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.give_default_plan () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  INSERT INTO private.project_entitlements (project_id, plan_key, plan_name, limits, features)
  SELECT NEW.id, p.key, p.name, p.limits, p.features FROM private.plans p WHERE p.is_default;
  RETURN NULL;
END;
$$;

--------------------------------------------------------------------------------
-- start_voter_period: start the time of the voter app when a project is first opened to voters
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.start_voter_period () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.start_period(NEW.id, 'voter_days');
  RETURN NULL;
END;
$$;

--------------------------------------------------------------------------------
-- start_contestant_period: start the time of the Contestant App when a project's first contestant gets access
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.start_contestant_period () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_project_id uuid := private.entity_project_id(NEW.target_type, NEW.target_id);
BEGIN
  IF v_project_id IS NOT NULL THEN
    PERFORM private.start_period(v_project_id, 'contestant_days');
  END IF;
  RETURN NULL;
END;
$$;

--------------------------------------------------------------------------------
-- enforce_contestant_limit: refuse new contestants past a project's limit, with OV112
--
-- Asked once for each statement and project, after the rows are in, so a bulk import goes in whole or not at all. A project already past its limit keeps and edits what it holds.
--
-- SECURITY DEFINER because no API role reads the entitlements, and the caller may not read every contestant.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_contestant_limit () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_project_id uuid;
  v_max bigint;
BEGIN
  FOR v_project_id IN SELECT DISTINCT n.project_id FROM new_rows n LOOP
    -- Two statements at once would each count without the other's rows.
    PERFORM 1 FROM private.project_entitlements e WHERE e.project_id = v_project_id FOR NO KEY UPDATE;
    v_max := private.project_limit(v_project_id, 'contestants');
    CONTINUE WHEN v_max IS NULL
      OR (TG_TABLE_NAME = 'organizations' AND NOT private.organizations_are_contestants(v_project_id));
    IF private.contestants_held(v_project_id) > v_max THEN
      RAISE EXCEPTION 'the project may hold no more than % contestants', v_max
        USING ERRCODE = 'OV112';
    END IF;
  END LOOP;
  RETURN NULL;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.give_default_plan (),
public.start_voter_period (),
public.start_contestant_period (),
public.enforce_contestant_limit ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE TRIGGER give_default_plan
AFTER INSERT ON public.projects FOR EACH ROW
EXECUTE FUNCTION public.give_default_plan ();

CREATE TRIGGER start_voter_period
AFTER INSERT OR UPDATE OF open_for_voters ON public.projects FOR EACH ROW WHEN (NEW.open_for_voters)
EXECUTE FUNCTION public.start_voter_period ();

CREATE TRIGGER enforce_contestant_limit
AFTER INSERT ON public.candidates REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT
EXECUTE FUNCTION public.enforce_contestant_limit ();

CREATE TRIGGER enforce_contestant_limit
AFTER INSERT ON public.organizations REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT
EXECUTE FUNCTION public.enforce_contestant_limit ();
