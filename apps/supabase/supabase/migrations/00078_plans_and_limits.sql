--------------------------------------------------------------------------------
-- Forward migration: plans, and the limits and features of a project.
--
-- WHAT IT CHANGES.
-- - private.plans holds named sets of limits and features, private.project_entitlements the copy one project was given and private.project_usage what it has used. An operator writes them through save_plan, delete_plan, set_project_plan and set_project_extras.
-- - A project held to a plan takes no more contestants than its limit (OV112), closes to voters and locks its Contestant App when their time has run out, counts voter sessions through start_voter_session, and sends no more mails to many a day than its own limit. Bank authentication and the features of a project ask private.feature_allowed.
-- - admin_audit_log_scope_action_check also admits the two actions of a project's plan.
--
-- WHAT IT LEAVES. Every project: none has a plan, and one without a plan has no limits and every feature. The two periods of each project are recorded from when they began, as far as the grants and the log tell.
--------------------------------------------------------------------------------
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

REVOKE
EXECUTE ON FUNCTION private.limits_valid (jsonb),
private.project_limit (uuid, text),
private.feature_allowed (uuid, text),
private.voter_app_protected (uuid),
private.contestant_time_over (uuid),
private.organizations_are_contestants (uuid),
private.contestants_held (uuid),
private.limit_used (uuid, text),
private.set_closing_times (uuid),
private.start_period (uuid, text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE TRIGGER start_contestant_period
AFTER INSERT ON public.grants FOR EACH ROW WHEN (NEW.scope = 'entity')
EXECUTE FUNCTION public.start_contestant_period ();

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
    'suspension.lift',
    'template.publish',
    'template.withdraw',
    'project.plan',
    'project.extras'
  )
);

--------------------------------------------------------------------------------
-- public.project_open_for_voters, as in 301-auth-functions.sql
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.project_open_for_voters (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT p.open_for_voters
        AND p.status = 'active'
        AND NOT EXISTS (
          SELECT 1 FROM private.project_entitlements e
          WHERE e.project_id = p.id
            AND e.voters_close_at <= now()
            AND NOT private.voter_app_protected(p.id)
        )
      FROM public.projects p
      WHERE p.id = p_project_id
    ),
    false
  );
$$;

--------------------------------------------------------------------------------
-- private.project_contestant_editing, as in 301-auth-functions.sql
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.project_contestant_editing (p_project_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT COALESCE(
        (SELECT private.contestant_editing_in(s.settings)
           FROM public.app_settings s
          WHERE s.project_id = p.id),
        'open'
      )
      FROM public.projects p
      WHERE p.id = p_project_id
        AND p.status = 'active'
        AND NOT private.contestant_time_over(p.id)
    ),
    'locked'
  );
$$;

--------------------------------------------------------------------------------
-- private.project_contestant_app_closed, as in 301-auth-functions.sql
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.project_contestant_app_closed (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT COALESCE(
        (SELECT s.settings #> '{access,contestantApp}' = 'false'::jsonb
           FROM public.app_settings s
          WHERE s.project_id = p.id),
        false
      )
      FROM public.projects p
      WHERE p.id = p_project_id
        AND p.status = 'active'
        AND NOT private.contestant_time_over(p.id)
    ),
    true
  );
$$;

--------------------------------------------------------------------------------
-- private.registration_mode_allowed, as in 301-auth-functions.sql
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.registration_mode_allowed (
  p_project_id uuid,
  p_entity_type text,
  p_mode text
) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT private.registration_mode_allowed_in(s.settings, p_entity_type, p_mode)
      FROM public.app_settings s
      WHERE s.project_id = p_project_id
        AND (p_mode <> 'identity_provider' OR private.feature_allowed(p_project_id, 'bank_auth'))
    ),
    false
  );
$$;

--------------------------------------------------------------------------------
-- public.enforce_project_account_rules, as in 308-account-limits.sql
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

  IF v_features_change
    AND (
      NOT (NEW.features <@ v_limits.allowed_features)
      OR EXISTS (SELECT 1 FROM unnest(NEW.features) AS f (keyword) WHERE NOT private.feature_allowed(NEW.id, f.keyword))
    )
  THEN
    RAISE EXCEPTION 'projects: the account or the project may not use every one of these features'
      USING ERRCODE = 'OV109';
  END IF;

  RETURN NEW;
END;
$$;

--------------------------------------------------------------------------------
-- public.storage_path_can, as in 400-storage.sql
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.storage_path_can (
  p_scope public.grant_scope_type,
  p_project text,
  p_type text,
  p_id text,
  p_verb public.storage_verb
) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_permission public.grant_permission;
  v_project_id uuid;
  v_entity_id uuid;
  v_row_project uuid;
  v_entity_type public.entity_type;
BEGIN
  IF p_scope IS NULL OR p_type IS NULL OR p_verb IS NULL THEN
    RETURN false;
  END IF;

  -- The mapping. Each arm's two permissions are the ones that segment's own table policies ask: the four entity tables ask entity.read_answers / entity.edit_answers at entity scope and project.read_entities / project.edit_entities at project scope; elections, constituencies and constituency_groups ask project.read_structure / project.edit_structure; questions and question_categories ask project.read_structure / project.edit_questions, and project.edit_questions for a read of a draft; nominations ask project.read_entities / project.edit_nominations; and the project-level path is app_settings' own pair, project.read_structure / project.edit_app_settings.
  IF p_scope = 'entity' THEN
    -- Only the four entity tables have an entity-scope answer. The other seven segments are reachable at project scope only, so here they fall through and deny.
    v_permission := CASE
      WHEN p_type IN ('candidates', 'organizations', 'factions', 'alliances') THEN
        (CASE p_verb WHEN 'read' THEN 'entity.read_answers' ELSE 'entity.edit_answers' END)
      ELSE NULL
    END::public.grant_permission;
    v_entity_type := CASE p_type
      WHEN 'candidates' THEN 'candidate'
      WHEN 'organizations' THEN 'organization'
      WHEN 'factions' THEN 'faction'
      WHEN 'alliances' THEN 'alliance'
    END::public.entity_type;
  ELSIF p_scope = 'project' THEN
    v_permission := CASE
      WHEN p_type IN ('candidates', 'organizations', 'factions', 'alliances') THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_entities' ELSE 'project.edit_entities' END)
      WHEN p_type IN ('elections', 'constituencies', 'constituency_groups') THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_structure' ELSE 'project.edit_structure' END)
      WHEN p_type IN ('questions', 'question_categories') THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_structure' ELSE 'project.edit_questions' END)
      WHEN p_type = 'nominations' THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_entities' ELSE 'project.edit_nominations' END)
      WHEN p_type = 'project' THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_structure' ELSE 'project.edit_app_settings' END)
      ELSE NULL
    END::public.grant_permission;
  ELSE
    -- account and global are not scopes a path names. A grant held at either still counts, because user_can asked at project or entity scope reaches down from the scopes above.
    RETURN false;
  END IF;

  -- The fall-through: an unrecognised type segment denies.
  IF v_permission IS NULL THEN
    RETURN false;
  END IF;

  v_project_id := p_project::uuid;

  -- The project-level path names no row, so there is nothing to pair it against.
  IF p_scope = 'project' AND p_type = 'project' THEN
    RETURN public.user_can('project', v_project_id, v_permission);
  END IF;

  v_entity_id := p_id::uuid;

  EXECUTE format('SELECT project_id FROM public.%I WHERE id = $1', p_type)
  INTO v_row_project
  USING v_entity_id;

  -- No row in the table the segment names: the type/id pairing refusal.
  IF v_row_project IS NULL THEN
    RETURN false;
  END IF;

  -- The row exists but lives in another project: the path-forgery refusal.
  IF v_row_project <> v_project_id THEN
    RETURN false;
  END IF;

  IF p_scope = 'entity' THEN
    -- Contestant editing: an entity-scope write is refused while it is `locked` in the project. The setting is read through the invoker helper `private.contestant_editing_in` rather than `private.project_contestant_editing`, so no second definer call is nested in this one.
    IF p_verb = 'write' AND EXISTS (
      SELECT 1
      FROM public.app_settings s
      WHERE s.project_id = v_project_id
        AND private.contestant_editing_in(s.settings) = 'locked'
    ) THEN
      RETURN false;
    END IF;

    -- The lifecycle status: an entity-scope write is refused while the project is not `active`, and once the time its plan gives the Contestant App has run out. The status is read inline, like the setting above.
    IF p_verb = 'write' AND NOT EXISTS (
      SELECT 1
      FROM public.projects p
      WHERE p.id = v_project_id
        AND p.status = 'active'
        AND NOT private.contestant_time_over(p.id)
    ) THEN
      RETURN false;
    END IF;

    RETURN public.user_can('entity', v_entity_id, v_permission, v_entity_type);
  END IF;

  -- A draft category, a draft question and a question of a draft category are read, as their tables read them, under `project.edit_questions` alone. The draft states are read here rather than through private.question_category_is_draft, so no second definer call is nested in this one.
  IF p_verb = 'read'
     AND (
       (p_type = 'question_categories' AND EXISTS (
         SELECT 1 FROM public.question_categories c WHERE c.id = v_entity_id AND c.draft
       ))
       OR (p_type = 'questions' AND EXISTS (
         SELECT 1
         FROM public.questions q
         LEFT JOIN public.question_categories c ON c.id = q.category_id
         WHERE q.id = v_entity_id
           AND (q.draft OR COALESCE(c.draft, true))
       ))
     ) THEN
    v_permission := 'project.edit_questions';
  END IF;

  RETURN public.user_can('project', v_project_id, v_permission);
EXCEPTION
  WHEN OTHERS THEN
    RETURN false;
END;
$$;

--------------------------------------------------------------------------------
-- public.mail_allowance, as in 521-admin-mailing-rpcs.sql
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mail_allowance (p_project_id uuid, p_limit integer) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object('left', greatest(a.remaining, 0), 'limit', a.allowed, 'shared', a.shared)
  FROM (
    SELECT
      false AS shared,
      l.max AS allowed,
      l.max - COALESCE((
        SELECT sum(t.mails)
        FROM private.mail_allowance_takes t
        WHERE t.project_id = p_project_id AND t.taken_at > now() - interval '24 hours'
      ), 0) AS remaining
    FROM (SELECT LEAST(p_limit, private.project_limit(p_project_id, 'daily_mails')) AS max) l
    UNION ALL
    SELECT true, l.max_daily_mails, l.max_daily_mails - private.account_daily_mails(l.account_id)
    FROM public.projects p
    JOIN private.account_limits l ON l.account_id = p.account_id
    WHERE p.id = p_project_id AND l.max_daily_mails IS NOT NULL
  ) a
  ORDER BY a.remaining, a.shared
  LIMIT 1;
$$;

--------------------------------------------------------------------------------
-- private.effective_project_features, as in 524-account-rpcs.sql
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.effective_project_features (p_project_id uuid) RETURNS text[] LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT ARRAY(
    SELECT f.keyword
    FROM unnest(COALESCE(p.features, (SELECT s.default_features FROM private.deployment_settings s))) WITH ORDINALITY AS f (keyword, position)
    WHERE (l.allowed_features IS NULL OR f.keyword = ANY (l.allowed_features))
      AND private.feature_allowed(p.id, f.keyword)
    ORDER BY f.position
  )
  FROM public.projects p
  LEFT JOIN private.account_limits l ON l.account_id = p.account_id
  WHERE p.id = p_project_id;
$$;

--------------------------------------------------------------------------------
-- plans: every plan, by name, with how many projects have it
--
-- An array of `{ key, name, limits, features, is_default, projects }`. The caller must operate the deployment, else 42501.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.plans () RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_operator('plans');
  RETURN (
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'key', p.key,
          'name', p.name,
          'limits', p.limits,
          'features', p.features,
          'is_default', p.is_default,
          'projects', (SELECT count(*) FROM private.project_entitlements e WHERE e.plan_key = p.key)
        )
        ORDER BY p.created_at, p.key
      ),
      '[]'::jsonb
    )
    FROM private.plans p
  );
END;
$$;

--------------------------------------------------------------------------------
-- save_plan: write the plan of this key, a new one or in place of the old one
--
-- NULL features for every one. A plan saved as the default takes the place of the present default. The caller must operate the deployment, else 42501; 23514 or 23502 for a value a plan may not have.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.save_plan (
  p_key text,
  p_name text,
  p_limits jsonb,
  p_features text[],
  p_is_default boolean
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_operator('save_plan');
  IF p_is_default THEN
    UPDATE private.plans p SET is_default = false WHERE p.is_default AND p.key <> p_key;
  END IF;
  INSERT INTO private.plans AS p (key, name, limits, features, is_default)
  VALUES (p_key, btrim(p_name), p_limits, p_features, p_is_default)
  ON CONFLICT (key) DO UPDATE
  SET
    name = EXCLUDED.name,
    limits = EXCLUDED.limits,
    features = EXCLUDED.features,
    is_default = EXCLUDED.is_default,
    updated_at = now();
END;
$$;

--------------------------------------------------------------------------------
-- delete_plan: delete a plan; the projects that were given it keep what they have
--
-- The caller must operate the deployment, else 42501. P0002 for a plan that does not exist.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_plan (p_key text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_operator('delete_plan');
  DELETE FROM private.plans p WHERE p.key = p_key;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'delete_plan: the plan does not exist' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

--------------------------------------------------------------------------------
-- private.require_operated_project: lock a project's account for an operator, or refuse with 42501, or with P0002 when the project does not exist
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.require_operated_project (p_function text, p_project_id uuid) RETURNS void LANGUAGE plpgsql VOLATILE
SET
  search_path = '' AS $$
DECLARE
  v_account_id uuid := private.project_account_id(p_project_id);
BEGIN
  PERFORM private.require_operator(p_function);
  IF v_account_id IS NULL THEN
    RAISE EXCEPTION '%: the project does not exist', p_function USING ERRCODE = 'P0002';
  END IF;
  PERFORM private.lock_account(v_account_id);
END;
$$;

--------------------------------------------------------------------------------
-- set_project_plan: give a project a copy of a plan as it is now, or, for NULL, no limits at all
--
-- What the project has used and its extras stay; without a plan the extras go too. Lowering a limit takes nothing away: a project past it adds no more. Recorded as one `project.plan` row naming the old and the new plan and limits. The caller must operate the deployment, else 42501. P0002 for a project or a plan that does not exist.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_project_plan (p_project_id uuid, p_plan_key text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_old private.project_entitlements%ROWTYPE;
  v_plan private.plans%ROWTYPE;
BEGIN
  PERFORM private.require_operated_project('set_project_plan', p_project_id);

  SELECT * INTO v_old FROM private.project_entitlements e WHERE e.project_id = p_project_id;

  IF p_plan_key IS NULL THEN
    DELETE FROM private.project_entitlements e WHERE e.project_id = p_project_id;
  ELSE
    SELECT * INTO v_plan FROM private.plans p WHERE p.key = p_plan_key;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'set_project_plan: the plan does not exist' USING ERRCODE = 'P0002';
    END IF;
    INSERT INTO private.project_entitlements (project_id, plan_key, plan_name, limits, features)
    VALUES (p_project_id, v_plan.key, v_plan.name, v_plan.limits, v_plan.features)
    ON CONFLICT (project_id) DO UPDATE
    SET
      plan_key = EXCLUDED.plan_key,
      plan_name = EXCLUDED.plan_name,
      limits = EXCLUDED.limits,
      features = EXCLUDED.features,
      given_at = now(),
      updated_at = now();
    PERFORM private.set_closing_times(p_project_id);
  END IF;

  PERFORM private.audit_append(
    (SELECT auth.uid()),
    p_project_id,
    NULL,
    'project.plan',
    '{}',
    jsonb_build_object(
      'from', CASE WHEN v_old.project_id IS NOT NULL THEN jsonb_build_object('plan', v_old.plan_name, 'limits', v_old.limits, 'features', v_old.features) END,
      'to', CASE WHEN v_plan.key IS NOT NULL THEN jsonb_build_object('plan', v_plan.name, 'limits', v_plan.limits, 'features', v_plan.features) END
    ),
    NULL
  );
END;
$$;

--------------------------------------------------------------------------------
-- set_project_extras: set what a project has on top of its plan, in place of its present extras
--
-- p_limits are added to the plan's numbers, p_features to its features. Recorded as one `project.extras` row. The caller must operate the deployment, else 42501. P0002 for a project that does not exist, OV113 for one without a plan, and 23514 or 23502 for a value that is no set of limits or features.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_project_extras (p_project_id uuid, p_limits jsonb, p_features text[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_old private.project_entitlements%ROWTYPE;
BEGIN
  PERFORM private.require_operated_project('set_project_extras', p_project_id);

  SELECT * INTO v_old FROM private.project_entitlements e WHERE e.project_id = p_project_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'set_project_extras: the project has no plan' USING ERRCODE = 'OV113';
  END IF;

  UPDATE private.project_entitlements e
  SET extra_limits = p_limits, extra_features = p_features, updated_at = now()
  WHERE e.project_id = p_project_id;
  PERFORM private.set_closing_times(p_project_id);

  PERFORM private.audit_append(
    (SELECT auth.uid()),
    p_project_id,
    NULL,
    'project.extras',
    '{}',
    jsonb_build_object(
      'from', jsonb_build_object('limits', v_old.extra_limits, 'features', v_old.extra_features),
      'to', jsonb_build_object('limits', p_limits, 'features', p_features)
    ),
    NULL
  );
END;
$$;

--------------------------------------------------------------------------------
-- project_entitlements: what a project was given and what it has used
--
-- `{ plan, limits, features, voters_close_at, contestants_close_at, protected }`. `plan` is NULL for a project without limits, else `{ key, name, given_at, changed }`, `changed` when the plan of that key now differs from the project's copy. `limits` has one `{ key, max, extra, used }` for each key of the plan, `max` with the extra in it and `used` NULL for a key that is not counted. `features` is `{ plan, extra }`, the first NULL for every one. `protected` says that no limit closes the voter app now.
--
-- The caller must hold `project.edit_project_settings` on the project, else 42501.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.project_entitlements (p_project_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_project_permission('project_entitlements', p_project_id, 'project.edit_project_settings');

  RETURN (
    SELECT jsonb_build_object(
      'plan', CASE WHEN e.project_id IS NOT NULL THEN jsonb_build_object(
        'key', e.plan_key,
        'name', e.plan_name,
        'given_at', e.given_at,
        'changed', EXISTS (
          SELECT 1 FROM private.plans p
          WHERE p.key = e.plan_key AND (p.name, p.limits, p.features) IS DISTINCT FROM (e.plan_name, e.limits, e.features)
        )
      ) END,
      'limits', (
        SELECT COALESCE(
          jsonb_agg(
            jsonb_build_object(
              'key', l.key,
              'max', private.project_limit(p_project_id, l.key),
              'extra', COALESCE((e.extra_limits ->> l.key)::bigint, 0),
              'used', private.limit_used(p_project_id, l.key)
            )
            ORDER BY l.key
          ),
          '[]'::jsonb
        )
        FROM jsonb_object_keys(COALESCE(e.limits, '{}'::jsonb)) AS l (key)
      ),
      'features', jsonb_build_object('plan', e.features, 'extra', COALESCE(e.extra_features, '{}')),
      'voters_close_at', e.voters_close_at,
      'contestants_close_at', e.contestants_close_at,
      'protected', private.voter_app_protected(p_project_id)
    )
    FROM (SELECT 1) one
    LEFT JOIN private.project_entitlements e ON e.project_id = p_project_id
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.require_operated_project (text, uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

REVOKE
EXECUTE ON FUNCTION public.plans (),
public.save_plan (text, text, jsonb, text[], boolean),
public.delete_plan (text),
public.set_project_plan (uuid, text),
public.set_project_extras (uuid, jsonb, text[]),
public.project_entitlements (uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.plans (),
public.save_plan (text, text, jsonb, text[], boolean),
public.delete_plan (text),
public.set_project_plan (uuid, text),
public.set_project_extras (uuid, jsonb, text[]) TO authenticated,
service_role;

GRANT
EXECUTE ON FUNCTION public.project_entitlements (uuid) TO authenticated;

--------------------------------------------------------------------------------
-- The periods that have begun
--------------------------------------------------------------------------------
INSERT INTO
  private.project_usage (project_id, key, since)
SELECT
  p.id,
  'voter_days',
  COALESCE(min(l.created_at), now())
FROM
  public.projects p
  LEFT JOIN public.admin_audit_log l ON l.project_id = p.id
  AND l.action = 'project.open'
WHERE
  p.open_for_voters
  OR l.id IS NOT NULL
GROUP BY
  p.id;

INSERT INTO
  private.project_usage (project_id, key, since)
SELECT
  e.project_id,
  'contestant_days',
  min(e.created_at)
FROM
  (
    SELECT
      private.entity_project_id (g.target_type, g.target_id) AS project_id,
      g.created_at
    FROM
      public.grants g
    WHERE
      g.scope = 'entity'
  ) e
WHERE
  e.project_id IS NOT NULL
GROUP BY
  e.project_id;

--------------------------------------------------------------------------------
-- The mails of a project that may not use its own branding are drawn without it
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.account_access_mail_settings (p_project_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
BEGIN
  RETURN (
    SELECT
      jsonb_build_object(
        'defaultLocale', pr.default_locale,
        'locales', to_jsonb(pr.locales),
        'overrides', COALESCE(
          (
            SELECT jsonb_object_agg(o.key, o.strings)
            FROM (
              SELECT
                t.key,
                (
                  SELECT jsonb_object_agg(m.key, m.value)
                  FROM jsonb_each(t.value) m
                  WHERE jsonb_typeof(m.value) = 'string'
                ) AS strings
              FROM
                public.app_settings s,
                jsonb_each(
                  CASE
                    WHEN jsonb_typeof(s.customization -> 'translationOverrides') = 'object' THEN s.customization -> 'translationOverrides'
                    ELSE '{}'::jsonb
                  END
                ) t
              WHERE
                s.project_id = pr.id
                AND (t.key = 'dynamic.appName' OR t.key LIKE 'accountAccess.%')
                AND jsonb_typeof(t.value) = 'object'
            ) o
            WHERE o.strings IS NOT NULL
          ),
          '{}'::jsonb
        ),
        'branding', (
          SELECT
            jsonb_build_object(
              'lightTheme', CASE WHEN jsonb_typeof(b.customization #> '{theme,light}') = 'object' THEN b.customization #> '{theme,light}' END,
              'lightLogoPath', CASE WHEN jsonb_typeof(b.customization #> '{publisherLogo,path}') = 'string' THEN b.customization #> '{publisherLogo,path}' END,
              'lightLogoPathByLocale', COALESCE(
                (
                  SELECT jsonb_object_agg(l.key, l.value -> 'path')
                  FROM jsonb_each(
                    CASE
                      WHEN jsonb_typeof(b.customization #> '{publisherLogo,byLocale}') = 'object' THEN b.customization #> '{publisherLogo,byLocale}'
                      ELSE '{}'::jsonb
                    END
                  ) l
                  WHERE jsonb_typeof(l.value -> 'path') = 'string'
                ),
                '{}'::jsonb
              )
            )
          FROM (
            SELECT (
              SELECT s.customization
              FROM public.app_settings s
              WHERE
                s.project_id = pr.id
                AND COALESCE('branding' = ANY (public.project_allowed_features(pr.id)), true)
            ) AS customization
          ) b
        ),
        'senderName', (
          SELECT n.sender_name
          FROM public.app_settings s, LATERAL (SELECT s.settings #>> '{mail,senderName}' AS sender_name) n
          WHERE
            s.project_id = pr.id
            AND jsonb_typeof(s.settings #> '{mail,senderName}') = 'string'
            AND char_length(n.sender_name) BETWEEN 1 AND 64
            AND n.sender_name !~ '[\x01-\x1f\x7f-\x9f<>"\\]'
            AND n.sender_name !~ '^[ \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$'
        ),
        'adminContact', public.project_admin_contact(p_project_id)
      )
    FROM public.projects pr
    WHERE pr.id = p_project_id
  );
END;
$$;
