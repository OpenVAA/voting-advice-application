--------------------------------------------------------------------------------
-- Extras by key, contestants counted as served, and the feature `identity_provider`
--
-- WHAT IT CHANGES.
-- - What a project has on top of its plan is rows of private.project_extras, one for each key, in place of two columns of private.project_entitlements. The present extras move to the key `staff`. set_project_extras takes the key as `p_key` and replaces that row alone. private.project_limit and private.plan_features add the rows up, a feature that comes from several places being answered once, and project_entitlements lists the rows as `extras` to whoever manages the account. A `project.extras` row of the log names the key on the account's row alone.
-- - The feature `bank_auth` is `identity_provider`, as the registration mode it allows, in every plan, project, extra and account that names it.
-- - The contestant limit counts the entity types that the Contestant App serves, candidates included: private.is_contestant_type takes the place of private.organizations_are_contestants. admin_nomination_actions answers `contestant-limit` for an action the limit refuses.
-- - start_voter_session judges and counts a visit in one statement, so visits that arrive together cannot pass the limit.
-- - project_entitlements says how many `daily_mails` a project has used, and a project's editors may read it.
-- - get_public_app_settings answers `footer.showCredit` too.
-- - A project template keeps the project's name as it was when published; those published already get the present one. The refusal of its readers says what they lack.
--
-- WHAT IT ADDS.
-- - The trigger enforce_served_contestant_limit on public.app_settings refuses, with OV112, settings that serve an entity type anew, and their deletion, when that takes the project past its limit.
-- - Private helpers that hold one rule each: is_contestant_type_in, check_contestant_limit and project_daily_mails.
--
-- WHAT IT LEAVES. Every plan, limit, use and date of a project, and a project that is past its contestant limit already.
--------------------------------------------------------------------------------
--------------------------------------------------------------------------------
-- The feature identity_provider
--------------------------------------------------------------------------------
UPDATE private.plans
SET
  features = CASE
    WHEN 'identity_provider' = ANY (features) THEN array_remove(features, 'bank_auth')
    ELSE array_replace(features, 'bank_auth', 'identity_provider')
  END
WHERE
  'bank_auth' = ANY (features);

UPDATE private.project_entitlements
SET
  features = CASE
    WHEN 'identity_provider' = ANY (features) THEN array_remove(features, 'bank_auth')
    ELSE array_replace(features, 'bank_auth', 'identity_provider')
  END
WHERE
  'bank_auth' = ANY (features);

UPDATE private.project_entitlements
SET
  extra_features = CASE
    WHEN 'identity_provider' = ANY (extra_features) THEN array_remove(extra_features, 'bank_auth')
    ELSE array_replace(extra_features, 'bank_auth', 'identity_provider')
  END
WHERE
  'bank_auth' = ANY (extra_features);

UPDATE private.account_limits
SET
  allowed_features = CASE
    WHEN 'identity_provider' = ANY (allowed_features) THEN array_remove(allowed_features, 'bank_auth')
    ELSE array_replace(allowed_features, 'bank_auth', 'identity_provider')
  END
WHERE
  'bank_auth' = ANY (allowed_features);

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
        AND (p_mode <> 'identity_provider' OR private.feature_allowed(p_project_id, 'identity_provider'))
    ),
    false
  );
$$;

--------------------------------------------------------------------------------
-- Extras by key
--------------------------------------------------------------------------------
CREATE TABLE private.project_extras (
  -- A project without a plan has no extras.
  project_id uuid NOT NULL REFERENCES private.project_entitlements (project_id) ON DELETE CASCADE,
  -- Whom or what the extras come from, in the caller's own words, so that each giver replaces its own alone.
  key text NOT NULL CONSTRAINT project_extras_key_check CHECK (length(btrim(key)) BETWEEN 1 AND 200),
  -- Added to the plan's limits of the same keys. A key the plan does not limit stays unlimited.
  limits jsonb NOT NULL CONSTRAINT project_extras_limits_check CHECK (private.limits_valid (limits)),
  features text[] NOT NULL CONSTRAINT project_extras_features_check CHECK (private.feature_keywords_valid (features)),
  PRIMARY KEY (project_id, key)
);

ALTER TABLE private.project_extras ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.project_extras
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

INSERT INTO
  private.project_extras (project_id, key, limits, features)
SELECT
  e.project_id,
  'staff',
  e.extra_limits,
  e.extra_features
FROM
  private.project_entitlements e
WHERE
  e.extra_limits <> '{}'
  OR e.extra_features <> '{}';

ALTER TABLE private.project_entitlements
DROP COLUMN extra_limits,
DROP COLUMN extra_features;

CREATE OR REPLACE FUNCTION private.project_limit (p_project_id uuid, p_key text) RETURNS bigint LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT (e.limits ->> p_key)::bigint + COALESCE((
    SELECT sum((x.limits ->> p_key)::bigint) FROM private.project_extras x WHERE x.project_id = e.project_id
  ), 0)::bigint
  FROM private.project_entitlements e
  WHERE e.project_id = p_project_id;
$$;

CREATE OR REPLACE FUNCTION private.plan_features (p_project_id uuid) RETURNS text[] LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT CASE WHEN e.features IS NOT NULL THEN ARRAY(
    SELECT f.keyword FROM unnest(e.features) AS f (keyword)
    UNION
    SELECT f.keyword FROM private.project_extras x CROSS JOIN unnest(x.features) AS f (keyword) WHERE x.project_id = e.project_id
    ORDER BY keyword
  ) END
  FROM private.project_entitlements e
  WHERE e.project_id = p_project_id;
$$;

DROP FUNCTION public.set_project_extras (uuid, jsonb, text[]);

CREATE OR REPLACE FUNCTION public.set_project_extras (
  p_project_id uuid,
  p_key text,
  p_limits jsonb,
  p_features text[]
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_old private.project_extras%ROWTYPE;
  v_details jsonb;
BEGIN
  PERFORM private.require_operated_project('set_project_extras', p_project_id);

  IF NOT EXISTS (SELECT 1 FROM private.project_entitlements e WHERE e.project_id = p_project_id) THEN
    RAISE EXCEPTION 'set_project_extras: the project has no plan' USING ERRCODE = 'OV113';
  END IF;

  SELECT * INTO v_old FROM private.project_extras x WHERE x.project_id = p_project_id AND x.key = p_key;
  INSERT INTO private.project_extras (project_id, key, limits, features)
  VALUES (p_project_id, p_key, p_limits, p_features)
  ON CONFLICT (project_id, key) DO UPDATE SET limits = EXCLUDED.limits, features = EXCLUDED.features;
  DELETE FROM private.project_extras x
  WHERE x.project_id = p_project_id AND x.key = p_key AND x.limits = '{}' AND x.features = '{}';
  PERFORM private.set_closing_times(p_project_id);

  v_details := jsonb_build_object(
    'from', jsonb_build_object('limits', COALESCE(v_old.limits, '{}'), 'features', COALESCE(v_old.features, '{}')),
    'to', jsonb_build_object('limits', p_limits, 'features', p_features)
  );
  PERFORM private.audit_append((SELECT auth.uid()), p_project_id, NULL, 'project.extras', '{}', v_details, NULL);
  PERFORM private.audit_append(
    (SELECT auth.uid()),
    NULL,
    private.project_account_id(p_project_id),
    'project.extras',
    '{}',
    v_details || jsonb_build_object('project_id', p_project_id, 'key', p_key),
    NULL
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.set_project_extras (uuid, text, jsonb, text[])
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.set_project_extras (uuid, text, jsonb, text[]) TO authenticated,
service_role;

CREATE OR REPLACE FUNCTION public.project_entitlements (p_project_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_project_permission('project_entitlements', p_project_id, 'project.edit_app_settings');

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
              'extra', private.project_limit(p_project_id, l.key) - (e.limits ->> l.key)::bigint,
              'used', private.limit_used(p_project_id, l.key)
            )
            ORDER BY l.key
          ),
          '[]'::jsonb
        )
        FROM jsonb_object_keys(COALESCE(e.limits, '{}'::jsonb)) AS l (key)
      ),
      'features', jsonb_build_object('plan', e.features, 'extra', ARRAY(
        SELECT DISTINCT f.keyword
        FROM private.project_extras x CROSS JOIN unnest(x.features) AS f (keyword)
        WHERE x.project_id = p_project_id
        ORDER BY f.keyword
      )),
      'extras', CASE
        WHEN public.user_can('account', private.project_account_id(p_project_id), 'account.manage_projects') THEN (
          SELECT COALESCE(
            jsonb_agg(jsonb_build_object('key', x.key, 'limits', x.limits, 'features', x.features) ORDER BY x.key),
            '[]'::jsonb
          )
          FROM private.project_extras x
          WHERE x.project_id = p_project_id
        )
      END,
      'voters_close_at', e.voters_close_at,
      'contestants_close_at', e.contestants_close_at,
      'protected', private.voter_app_protected(p_project_id)
    )
    FROM (SELECT 1) one
    LEFT JOIN private.project_entitlements e ON e.project_id = p_project_id
  );
END;
$$;

--------------------------------------------------------------------------------
-- Contestants, counted as the Contestant App serves them
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.is_contestant_type_in (p_settings jsonb, p_entity_type text) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN private.contestant_app_served_entity_types_valid(p_settings)
      AND jsonb_typeof(p_settings #> '{contestantApp,servedEntityTypes}') = 'object'
      THEN (p_settings #> '{contestantApp,servedEntityTypes}') ? p_entity_type
    ELSE p_entity_type = 'candidate'
  END;
$$;

CREATE OR REPLACE FUNCTION private.is_contestant_type (p_project_id uuid, p_entity_type text) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT private.is_contestant_type_in(
    (SELECT s.settings FROM public.app_settings s WHERE s.project_id = p_project_id),
    p_entity_type
  );
$$;

CREATE OR REPLACE FUNCTION private.contestants_held (p_project_id uuid) RETURNS bigint LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT CASE
      WHEN private.is_contestant_type(p_project_id, 'candidate')
        THEN (SELECT count(*) FROM public.candidates c WHERE c.project_id = p_project_id)
      ELSE 0
    END
    + CASE
      WHEN private.is_contestant_type(p_project_id, 'organization')
        THEN (SELECT count(*) FROM public.organizations o WHERE o.project_id = p_project_id)
      ELSE 0
    END;
$$;

CREATE OR REPLACE FUNCTION private.check_contestant_limit (p_project_id uuid, p_entity_type text) RETURNS void LANGUAGE plpgsql VOLATILE
SET
  search_path = '' AS $$
DECLARE
  v_max bigint;
BEGIN
  -- Two writes at once would each count without the other's rows.
  PERFORM 1 FROM private.project_entitlements e WHERE e.project_id = p_project_id FOR NO KEY UPDATE;
  v_max := private.project_limit(p_project_id, 'contestants');
  IF v_max IS NOT NULL
    AND private.is_contestant_type(p_project_id, p_entity_type)
    AND private.contestants_held(p_project_id) > v_max
  THEN
    RAISE EXCEPTION 'the project may hold no more than % contestants', v_max
      USING ERRCODE = 'OV112';
  END IF;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.is_contestant_type_in (jsonb, text),
private.is_contestant_type (uuid, text),
private.check_contestant_limit (uuid, text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION public.enforce_contestant_limit () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_project_id uuid;
BEGIN
  FOR v_project_id IN SELECT DISTINCT n.project_id FROM new_rows n LOOP
    PERFORM private.check_contestant_limit(v_project_id, CASE TG_TABLE_NAME WHEN 'candidates' THEN 'candidate' ELSE 'organization' END);
  END LOOP;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_served_contestant_limit () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_entity_type text;
BEGIN
  FOREACH v_entity_type IN ARRAY ARRAY['candidate', 'organization'] LOOP
    IF TG_OP <> 'DELETE'
      AND private.is_contestant_type_in(NEW.settings, v_entity_type)
      AND (
        TG_OP = 'INSERT'
        OR NEW.project_id <> OLD.project_id
        OR NOT private.is_contestant_type_in(OLD.settings, v_entity_type)
      )
    THEN
      PERFORM private.check_contestant_limit(NEW.project_id, v_entity_type);
    END IF;

    IF (TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND NEW.project_id <> OLD.project_id))
      AND private.is_contestant_type_in(NULL, v_entity_type)
      AND NOT private.is_contestant_type_in(OLD.settings, v_entity_type)
      AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = OLD.project_id)
    THEN
      PERFORM private.check_contestant_limit(OLD.project_id, v_entity_type);
    END IF;
  END LOOP;
  RETURN NULL;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.enforce_served_contestant_limit ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE TRIGGER enforce_served_contestant_limit
AFTER INSERT OR DELETE OR UPDATE OF settings,
project_id ON public.app_settings FOR EACH ROW
EXECUTE FUNCTION public.enforce_served_contestant_limit ();

DROP FUNCTION private.organizations_are_contestants (uuid);

CREATE OR REPLACE FUNCTION public.admin_nomination_actions (p_project_id uuid, p_actions jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  c_kinds constant text[] := ARRAY[
    'link', 'create', 'accept', 'reject', 'confirm', 'unconfirm', 'symbol', 'merge', 'delete', 'approve-name', 'reject-name'];
  v_action jsonb;
  v_index integer;
  v_kind text;
  v_label text;
  v_members jsonb;
  v_member jsonb;
  v_entity jsonb;
  v_results jsonb := '[]'::jsonb;
  v_result jsonb;
  v_batch uuid;
  v_row_batch uuid;
  v_row_noticed boolean;
  v_state text;
  v_message text;
  v_nomination public.nominations;
  v_child public.nominations;
  v_request public.contestant_requests;
  v_version timestamptz;
  v_written uuid;
  v_entity_id uuid;
  v_member_type public.entity_type;
  v_parent_type public.entity_type;
  v_parent_entity uuid;
  v_parent_nomination uuid;
  v_created boolean;
  v_parents_created integer;
  v_requested text;
  v_key text;
  v_outcome text;
  v_matches uuid[];
  v_name jsonb;
  v_short_name jsonb;
  v_color jsonb;
  v_columns text[];
  v_created_version timestamptz;
  v_symbol text;
  v_reason text;
  v_confirm boolean;
  v_may_confirm boolean;
BEGIN
  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'admin_nomination_actions: the caller may not resolve requests in this project'
      USING ERRCODE = '42501';
  END IF;

  v_may_confirm := COALESCE(public.user_can('project', p_project_id, 'nomination.confirm'), false);

  -- The shape of the whole argument, before anything is read.
  IF jsonb_typeof(p_actions) IS DISTINCT FROM 'array' OR jsonb_array_length(p_actions) NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'admin_nomination_actions: p_actions must be an array of 1 to 1000 actions'
      USING ERRCODE = '22023';
  END IF;

  FOR v_action, v_index IN SELECT t.a, (t.o - 1)::integer FROM jsonb_array_elements(p_actions) WITH ORDINALITY AS t (a, o) LOOP
    v_label := format('p_actions[%s]', v_index);
    v_kind := v_action ->> 'action';

    IF jsonb_typeof(v_action) IS DISTINCT FROM 'object'
       OR jsonb_typeof(v_action -> 'action') IS DISTINCT FROM 'string'
       OR NOT v_kind = ANY (c_kinds) THEN
      RAISE EXCEPTION 'admin_nomination_actions: % is not an object naming one of the actions %', v_label, c_kinds
        USING ERRCODE = '22023';
    END IF;

    IF v_kind IN ('link', 'create', 'accept', 'reject') THEN
      v_members := v_action -> 'members';
      IF jsonb_typeof(v_members) IS DISTINCT FROM 'array'
         OR jsonb_array_length(v_members) NOT BETWEEN 1 AND 1000
         OR EXISTS (
           SELECT 1
           FROM jsonb_array_elements(v_members) AS m (value)
           WHERE jsonb_typeof(m.value) <> 'object'
             OR jsonb_typeof(m.value -> 'id') IS DISTINCT FROM 'string'
             OR NOT pg_input_is_valid(m.value ->> 'id', 'uuid')
             OR jsonb_typeof(m.value -> 'version') IS DISTINCT FROM 'string'
             OR NOT pg_input_is_valid(m.value ->> 'version', 'timestamptz')
         )
         OR (SELECT count(DISTINCT lower(m.value ->> 'id')) FROM jsonb_array_elements(v_members) AS m (value))
            <> jsonb_array_length(v_members) THEN
        RAISE EXCEPTION 'admin_nomination_actions: % must hold 1 to 1000 members, each a distinct nomination id with its version', v_label
          USING ERRCODE = '22023';
      END IF;
    ELSIF v_kind IN ('approve-name', 'reject-name') THEN
      IF jsonb_typeof(v_action -> 'request_id') IS DISTINCT FROM 'string'
         OR NOT pg_input_is_valid(v_action ->> 'request_id', 'uuid')
         OR jsonb_typeof(v_action -> 'request_version') IS DISTINCT FROM 'string'
         OR NOT pg_input_is_valid(v_action ->> 'request_version', 'timestamptz')
         OR (v_kind = 'approve-name' AND (
           jsonb_typeof(v_action -> 'entity_version') IS DISTINCT FROM 'string'
           OR NOT pg_input_is_valid(v_action ->> 'entity_version', 'timestamptz'))) THEN
        RAISE EXCEPTION 'admin_nomination_actions: % must name a request with its version, and an approval the entity''s version', v_label
          USING ERRCODE = '22023';
      END IF;
    ELSIF jsonb_typeof(v_action -> 'id') IS DISTINCT FROM 'string'
       OR NOT pg_input_is_valid(v_action ->> 'id', 'uuid')
       OR jsonb_typeof(v_action -> 'version') IS DISTINCT FROM 'string'
       OR NOT pg_input_is_valid(v_action ->> 'version', 'timestamptz') THEN
      RAISE EXCEPTION 'admin_nomination_actions: % must name a nomination id with its version', v_label
        USING ERRCODE = '22023';
    END IF;

    IF v_kind IN ('link', 'merge')
       AND (jsonb_typeof(v_action -> 'parent_entity_id') IS DISTINCT FROM 'string'
         OR NOT pg_input_is_valid(v_action ->> 'parent_entity_id', 'uuid')) THEN
      RAISE EXCEPTION 'admin_nomination_actions: % must name the parent_entity_id of a party', v_label
        USING ERRCODE = '22023';
    END IF;

    IF v_kind = 'create' THEN
      v_entity := v_action -> 'entity';
      IF jsonb_typeof(v_entity) IS DISTINCT FROM 'object'
         OR EXISTS (
           SELECT 1
           FROM jsonb_object_keys(CASE WHEN jsonb_typeof(v_entity) = 'object' THEN v_entity ELSE '{}'::jsonb END) AS k
           WHERE k NOT IN ('name', 'short_name', 'color')
         )
         OR NOT public.is_localized_string(v_entity -> 'name')
         OR NOT EXISTS (
           SELECT 1
           FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'name') = 'object' THEN v_entity -> 'name' ELSE '{}'::jsonb END) AS v
           WHERE private.blank_trimmed(v.value) <> ''
         )
         OR (jsonb_typeof(v_entity -> 'short_name') NOT IN ('null') AND NOT public.is_localized_string(v_entity -> 'short_name'))
         OR jsonb_typeof(v_entity -> 'color') NOT IN ('null', 'object')
         OR EXISTS (
           SELECT 1
           FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'name') = 'object' THEN v_entity -> 'name' ELSE '{}'::jsonb END) AS v
           WHERE char_length(private.blank_trimmed(v.value)) > 200
         )
         OR EXISTS (
           SELECT 1
           FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'short_name') = 'object' THEN v_entity -> 'short_name' ELSE '{}'::jsonb END) AS v
           WHERE char_length(private.blank_trimmed(v.value)) > 200
         ) THEN
        RAISE EXCEPTION 'admin_nomination_actions: % must hold an entity with a localized name, and optionally a localized short_name and a color, each name at most 200 characters', v_label
          USING ERRCODE = '22023';
      END IF;
    END IF;

    IF v_kind = 'confirm' AND COALESCE(jsonb_typeof(v_action -> 'with_parents'), 'boolean') <> 'boolean' THEN
      RAISE EXCEPTION 'admin_nomination_actions: % must hold with_parents as true or false', v_label
        USING ERRCODE = '22023';
    END IF;

    IF v_kind = 'symbol' THEN
      IF NOT v_action ? 'symbol' OR jsonb_typeof(v_action -> 'symbol') NOT IN ('string', 'null') THEN
        RAISE EXCEPTION 'admin_nomination_actions: % must hold a symbol that is a string or null', v_label
          USING ERRCODE = '22023';
      END IF;
      PERFORM private.nomination_symbol_checked(v_action ->> 'symbol', 'admin_nomination_actions', v_label);
    END IF;

    IF v_kind IN ('reject', 'delete', 'reject-name')
       AND v_action ? 'reason'
       AND (jsonb_typeof(v_action -> 'reason') NOT IN ('string', 'null')
         OR char_length(v_action ->> 'reason') > 1000) THEN
      RAISE EXCEPTION 'admin_nomination_actions: % has a reason that is not a string of at most 1000 characters', v_label
        USING ERRCODE = '22023';
    END IF;
  END LOOP;

  -- Each action in its own sub-transaction: a refusal rolls back that action's writes, audit rows and notices, and the loop goes on.
  FOR v_action, v_index IN SELECT t.a, (t.o - 1)::integer FROM jsonb_array_elements(p_actions) WITH ORDINALITY AS t (a, o) LOOP
    v_label := format('p_actions[%s]', v_index);
    v_kind := v_action ->> 'action';
    v_result := jsonb_build_object('index', v_index);
    v_row_batch := COALESCE(v_batch, gen_random_uuid());
    v_row_noticed := false;
    v_reason := NULLIF(v_action ->> 'reason', '');

    BEGIN
      IF NOT v_may_confirm AND v_kind NOT IN ('approve-name', 'reject-name') THEN
        RAISE EXCEPTION 'admin_nomination_actions: % needs nomination.confirm, which the caller does not hold in this project', v_label
          USING ERRCODE = '42501';
      END IF;

      IF v_kind IN ('link', 'create', 'accept', 'reject') THEN
        -- Every member is read in the project at its version, and must ask for a parent.
        v_parent_type := NULL;
        v_key := NULL;
        v_requested := NULL;

        FOR v_member IN SELECT m.value FROM jsonb_array_elements(v_action -> 'members') AS m (value) LOOP
          SELECT n.* INTO v_nomination
          FROM public.nominations n
          WHERE n.id = (v_member ->> 'id')::uuid
            AND n.project_id = p_project_id;

          IF NOT FOUND THEN
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that is not in the project', v_label
              USING ERRCODE = 'P0002';
          END IF;

          IF v_nomination.updated_at IS DISTINCT FROM (v_member ->> 'version')::timestamptz THEN
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that has changed since it was read', v_label
              USING ERRCODE = 'OV007';
          END IF;

          IF NOT public.nomination_requests_parent(v_nomination.custom_data) THEN
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that asks for no parent', v_label
              USING ERRCODE = 'P0002';
          END IF;

          v_member_type := CASE v_nomination.entity_type
            WHEN 'candidate' THEN 'organization'::public.entity_type
            WHEN 'organization' THEN 'alliance'::public.entity_type
          END;

          IF v_member_type IS NULL OR v_member_type IS DISTINCT FROM COALESCE(v_parent_type, v_member_type) THEN
            RAISE EXCEPTION 'admin_nomination_actions: the members of % must all be candidates or all be organizations', v_label
              USING ERRCODE = '22023';
          END IF;
          v_parent_type := v_member_type;

          IF v_kind = 'accept' THEN
            IF v_key IS NULL THEN
              v_key := private.requested_name_key(v_nomination.custom_data ->> 'requestedParentOrganization');
              v_requested := private.blank_collapsed(v_nomination.custom_data ->> 'requestedParentOrganization');
            ELSIF private.requested_name_key(v_nomination.custom_data ->> 'requestedParentOrganization') IS DISTINCT FROM v_key THEN
              RAISE EXCEPTION 'admin_nomination_actions: the members of % ask for different parents', v_label
                USING ERRCODE = '22023';
            END IF;
          END IF;
        END LOOP;

        IF v_kind = 'reject' THEN
          FOR v_member IN SELECT m.value FROM jsonb_array_elements(v_action -> 'members') AS m (value) LOOP
            SELECT n.* INTO v_nomination FROM public.nominations n WHERE n.id = (v_member ->> 'id')::uuid;

            IF v_nomination.parent_nomination_id IS NULL
               AND COALESCE(public.nomination_shape_rule(
                 (SELECT e.nomination_shape FROM public.elections e WHERE e.id = v_nomination.election_id),
                 v_nomination.entity_type) = 'parent_required', false) THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a nomination whose election requires a parent', v_label
                USING ERRCODE = 'OV008';
            END IF;

            UPDATE public.nominations n
            SET custom_data = (private.nomination_parent_target('none', NULL, n.custom_data, NULL)).custom_data
            WHERE n.id = v_nomination.id
              AND n.updated_at = (v_member ->> 'version')::timestamptz
            RETURNING n.id INTO v_written;

            IF v_written IS NULL THEN
              PERFORM private.nomination_write_refused(v_label, v_nomination.id, (v_member ->> 'version')::timestamptz);
            END IF;

            v_entity_id := COALESCE(v_nomination.candidate_id, v_nomination.organization_id);
            PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.parent', ARRAY[v_nomination.id::text]);
            PERFORM private.contestant_notice_record(
              p_project_id, v_nomination.entity_type, v_entity_id, v_nomination.id, 'rejected',
              jsonb_build_object('requested', v_nomination.custom_data ->> 'requestedParentOrganization'),
              v_reason, v_row_batch);
            v_row_noticed := true;
          END LOOP;
        ELSE
          -- The party: named, created, or found by the requested name.
          v_outcome := 'linked';
          v_parent_entity := NULL;

          IF v_kind = 'link' THEN
            v_parent_entity := (v_action ->> 'parent_entity_id')::uuid;
          ELSIF v_kind = 'accept' THEN
            IF v_parent_type = 'organization' THEN
              v_matches := ARRAY(
                SELECT o.id
                FROM public.organizations o
                WHERE o.project_id = p_project_id
                  AND jsonb_typeof(o.name) = 'object'
                  AND EXISTS (SELECT 1 FROM jsonb_each_text(o.name) AS v WHERE private.requested_name_key(v.value) = v_key)
                ORDER BY o.id);
            ELSE
              v_matches := ARRAY(
                SELECT a.id
                FROM public.alliances a
                WHERE a.project_id = p_project_id
                  AND jsonb_typeof(a.name) = 'object'
                  AND EXISTS (SELECT 1 FROM jsonb_each_text(a.name) AS v WHERE private.requested_name_key(v.value) = v_key)
                ORDER BY a.id);
            END IF;

            IF cardinality(v_matches) > 1 THEN
              RAISE EXCEPTION 'admin_nomination_actions: % asks for a name that % parties of the project hold', v_label, cardinality(v_matches)
                USING ERRCODE = 'OV010';
            END IF;
            v_parent_entity := v_matches[1];
          END IF;

          IF v_parent_entity IS NULL THEN
            v_outcome := 'created';

            IF v_kind = 'create' THEN
              v_entity := v_action -> 'entity';
              v_name := (
                SELECT jsonb_object_agg(v.key, private.blank_trimmed(v.value))
                FROM jsonb_each_text(v_entity -> 'name') AS v
                WHERE private.blank_trimmed(v.value) <> '');
              v_short_name := (
                SELECT jsonb_object_agg(v.key, private.blank_trimmed(v.value))
                FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'short_name') = 'object' THEN v_entity -> 'short_name' ELSE '{}'::jsonb END) AS v
                WHERE private.blank_trimmed(v.value) <> '');
              v_color := CASE WHEN jsonb_typeof(v_entity -> 'color') = 'object' THEN v_entity -> 'color' END;
            ELSE
              v_name := jsonb_build_object(public.project_default_locale(p_project_id), v_requested);
              v_short_name := NULL;
              v_color := NULL;
            END IF;

            IF v_parent_type = 'organization' THEN
              INSERT INTO public.organizations (project_id, name, short_name, color, confirmed)
              VALUES (p_project_id, v_name, v_short_name, v_color, true)
              RETURNING id, updated_at INTO v_parent_entity, v_created_version;
            ELSE
              INSERT INTO public.alliances (project_id, name, short_name, color, confirmed)
              VALUES (p_project_id, v_name, v_short_name, v_color, true)
              RETURNING id, updated_at INTO v_parent_entity, v_created_version;
            END IF;

            v_columns := ARRAY['name']
              || CASE WHEN v_short_name IS NOT NULL THEN ARRAY['short_name'] ELSE '{}'::text[] END
              || CASE WHEN v_color IS NOT NULL THEN ARRAY['color'] ELSE '{}'::text[] END
              || ARRAY['confirmed'];
            PERFORM private.audit_record(p_project_id, v_parent_type, v_parent_entity, 'entity.create', v_columns);

            v_result := v_result || jsonb_build_object(
              'created_entity_id', v_parent_entity,
              'created_entity_type', v_parent_type,
              'created_entity_version', v_created_version);
          END IF;

          -- Each member under the party's nomination at its own contest.
          v_parents_created := 0;
          FOR v_member IN SELECT m.value FROM jsonb_array_elements(v_action -> 'members') AS m (value) LOOP
            SELECT n.* INTO v_nomination FROM public.nominations n WHERE n.id = (v_member ->> 'id')::uuid;

            SELECT r.nomination_id, r.created INTO v_parent_nomination, v_created
            FROM private.parent_nomination_resolved(
              p_project_id, v_parent_type, v_parent_entity,
              v_nomination.election_id, v_nomination.constituency_id, v_nomination.election_round,
              'admin_nomination_actions', v_label) AS r;

            IF v_parent_nomination IS NULL THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a party whose nomination the caller cannot read or create', v_label
                USING ERRCODE = '42501';
            END IF;

            IF v_created THEN
              v_parents_created := v_parents_created + 1;
            END IF;

            UPDATE public.nominations n
            SET parent_nomination_id = v_parent_nomination,
                custom_data = (private.nomination_parent_target('entity', NULL, n.custom_data, NULL)).custom_data
            WHERE n.id = v_nomination.id
              AND n.updated_at = (v_member ->> 'version')::timestamptz
            RETURNING n.id INTO v_written;

            IF v_written IS NULL THEN
              PERFORM private.nomination_write_refused(v_label, v_nomination.id, (v_member ->> 'version')::timestamptz);
            END IF;

            v_entity_id := COALESCE(v_nomination.candidate_id, v_nomination.organization_id);
            PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.parent', ARRAY[v_nomination.id::text]);
            PERFORM private.contestant_notice_record(
              p_project_id, v_nomination.entity_type, v_entity_id, v_nomination.id, 'approved',
              jsonb_build_object(
                'requested', v_nomination.custom_data ->> 'requestedParentOrganization',
                'parent_entity_type', v_parent_type,
                'parent_entity_id', v_parent_entity)
                || CASE WHEN v_outcome = 'created' THEN jsonb_build_object('created', true) ELSE '{}'::jsonb END,
              NULL, v_row_batch);
            v_row_noticed := true;
          END LOOP;

          v_result := v_result || jsonb_build_object('parents_created', v_parents_created);
        END IF;
      ELSIF v_kind IN ('confirm', 'unconfirm', 'symbol', 'merge', 'delete') THEN
        v_version := (v_action ->> 'version')::timestamptz;

        SELECT n.* INTO v_nomination
        FROM public.nominations n
        WHERE n.id = (v_action ->> 'id')::uuid
          AND n.project_id = p_project_id;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that is not in the project', v_label
            USING ERRCODE = 'P0002';
        END IF;

        IF v_nomination.updated_at IS DISTINCT FROM v_version THEN
          RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that has changed since it was read', v_label
            USING ERRCODE = 'OV007';
        END IF;

        v_entity_id := COALESCE(v_nomination.candidate_id, v_nomination.organization_id, v_nomination.faction_id, v_nomination.alliance_id);
        v_written := v_nomination.id;

        IF v_kind IN ('confirm', 'unconfirm') THEN
          v_confirm := v_kind = 'confirm';
          IF v_nomination.confirmed IS DISTINCT FROM v_confirm THEN
            IF v_confirm AND (v_action ->> 'with_parents')::boolean AND v_nomination.parent_nomination_id IS NOT NULL THEN
              PERFORM private.nomination_publish(p_project_id, v_nomination.parent_nomination_id);
            END IF;
            UPDATE public.nominations n
            SET confirmed = v_confirm
            WHERE n.id = v_nomination.id
              AND n.updated_at = v_version
            RETURNING n.id INTO v_written;

            IF v_written IS NOT NULL THEN
              PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.' || v_kind, ARRAY[v_nomination.id::text]);
            END IF;
          END IF;
        ELSIF v_kind = 'symbol' THEN
          v_symbol := private.nomination_symbol_checked(v_action ->> 'symbol', 'admin_nomination_actions', v_label);
          IF v_nomination.election_symbol IS DISTINCT FROM v_symbol THEN
            UPDATE public.nominations n
            SET election_symbol = v_symbol
            WHERE n.id = v_nomination.id
              AND n.updated_at = v_version
            RETURNING n.id INTO v_written;

            IF v_written IS NOT NULL THEN
              PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.symbol', ARRAY[v_nomination.id::text]);
            END IF;
          END IF;
        ELSE
          IF NOT private.nomination_provisional_checked(p_project_id, v_nomination.id) THEN
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that is not a provisional parent', v_label
              USING ERRCODE = 'P0002';
          END IF;

          IF v_kind = 'merge' THEN
            v_parent_entity := (v_action ->> 'parent_entity_id')::uuid;
            IF v_parent_entity = v_entity_id THEN
              RAISE EXCEPTION 'admin_nomination_actions: % merges a provisional parent into its own party', v_label
                USING ERRCODE = '22023';
            END IF;

            SELECT r.nomination_id INTO v_parent_nomination
            FROM private.parent_nomination_resolved(
              p_project_id, v_nomination.entity_type, v_parent_entity,
              v_nomination.election_id, v_nomination.constituency_id, v_nomination.election_round,
              'admin_nomination_actions', v_label) AS r;

            IF v_parent_nomination IS NULL THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a party whose nomination the caller cannot read or create', v_label
                USING ERRCODE = '42501';
            END IF;
          END IF;

          FOR v_child IN
            SELECT n.* FROM public.nominations n WHERE n.parent_nomination_id = v_nomination.id ORDER BY n.id
          LOOP
            IF v_kind = 'delete'
               AND COALESCE(public.nomination_shape_rule(
                 (SELECT e.nomination_shape FROM public.elections e WHERE e.id = v_child.election_id),
                 v_child.entity_type) = 'parent_required', false) THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a provisional parent whose child''s election requires a parent', v_label
                USING ERRCODE = 'OV008';
            END IF;

            UPDATE public.nominations n
            SET parent_nomination_id = CASE WHEN v_kind = 'merge' THEN v_parent_nomination END
            WHERE n.id = v_child.id
              AND n.updated_at = v_child.updated_at
            RETURNING n.id INTO v_written;

            IF v_written IS NULL THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a provisional parent whose children have changed since they were read', v_label
                USING ERRCODE = 'OV007';
            END IF;

            PERFORM private.audit_record(
              p_project_id, v_child.entity_type,
              COALESCE(v_child.candidate_id, v_child.organization_id, v_child.faction_id, v_child.alliance_id),
              'nomination.parent', ARRAY[v_child.id::text]);

            IF v_kind = 'delete' THEN
              PERFORM private.contestant_notice_record(
                p_project_id, v_child.entity_type,
                COALESCE(v_child.candidate_id, v_child.organization_id, v_child.faction_id, v_child.alliance_id),
                v_child.id, 'removed',
                jsonb_build_object(
                  'requested', NULL,
                  'parent_entity_type', v_nomination.entity_type,
                  'parent_entity_id', v_entity_id),
                v_reason, v_row_batch);
              v_row_noticed := true;
            END IF;
          END LOOP;

          DELETE FROM public.nominations n
          WHERE n.id = v_nomination.id
            AND n.updated_at = v_version
          RETURNING n.id INTO v_written;

          IF v_written IS NULL THEN
            PERFORM private.nomination_write_refused(v_label, v_nomination.id, v_version, 'delete');
          END IF;

          PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.' || v_kind, ARRAY[v_nomination.id::text]);
        END IF;

        IF v_written IS NULL THEN
          PERFORM private.nomination_write_refused(v_label, v_nomination.id, v_version);
        END IF;
      ELSE
        -- approve-name and reject-name.
        SELECT r.* INTO v_request
        FROM public.contestant_requests r
        WHERE r.id = (v_action ->> 'request_id')::uuid
          AND r.project_id = p_project_id
          AND r.kind = 'name'
          AND r.status = 'pending';

        IF NOT FOUND THEN
          RAISE EXCEPTION 'admin_nomination_actions: % names no pending name request of the project', v_label
            USING ERRCODE = 'P0002';
        END IF;

        IF v_request.updated_at IS DISTINCT FROM (v_action ->> 'request_version')::timestamptz THEN
          RAISE EXCEPTION 'admin_nomination_actions: % names a name request that has changed since it was read', v_label
            USING ERRCODE = 'OV007';
        END IF;

        v_entity_id := v_request.entity_id;

        IF v_kind = 'approve-name' THEN
          PERFORM public.update_entity_properties(
            v_request.entity_type, v_entity_id, v_request.details, (v_action ->> 'entity_version')::timestamptz);
          PERFORM private.name_request_decided(
            p_project_id, v_request.id, v_request.updated_at, 'approved', NULL, v_row_batch);
          PERFORM private.audit_record(p_project_id, v_request.entity_type, v_entity_id, 'name.approve', '{}'::text[]);
        ELSE
          PERFORM private.name_request_decided(
            p_project_id, v_request.id, v_request.updated_at, 'rejected', v_reason, v_row_batch);
          PERFORM private.audit_record(p_project_id, v_request.entity_type, v_entity_id, 'name.reject', '{}'::text[]);
        END IF;
        v_row_noticed := true;
      END IF;

      -- Raise the end-of-transaction parent rule inside this action, and leave the constraint deferred.
      SET CONSTRAINTS public.validate_nomination_parent_required IMMEDIATE;
      SET CONSTRAINTS public.validate_nomination_parent_required DEFERRED;

      v_result := v_result || jsonb_build_object('outcome', 'done');
      IF v_row_noticed THEN
        v_batch := v_row_batch;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_message = MESSAGE_TEXT;
      v_result := jsonb_build_object(
        'index', v_index,
        'outcome', CASE
          WHEN v_state = 'OV007' THEN 'changed'
          WHEN v_state = 'OV008' OR (v_state = '23514' AND v_message LIKE 'Nomination parent required:%') THEN 'parent-required'
          WHEN v_state = 'OV018' THEN 'parent-unconfirmed'
          WHEN v_state = '42501' THEN 'forbidden'
          WHEN v_state = '23505' THEN 'duplicate'
          WHEN v_state = 'OV010' THEN 'ambiguous'
          WHEN v_state = 'OV112' THEN 'contestant-limit'
          WHEN v_state = 'P0002' THEN 'not-found'
          ELSE 'failed'
        END);
    END;

    v_results := v_results || jsonb_build_array(v_result);
  END LOOP;

  RETURN jsonb_build_object('batch_id', v_batch, 'results', v_results);
END;
$$;

--------------------------------------------------------------------------------
-- Visits and mails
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

  v_max := CASE
    WHEN NOT private.voter_app_protected(p_project_id)
      THEN v_max + v_max * COALESCE(private.project_limit(p_project_id, 'voter_session_grace'), 0) / 100
  END;

  -- Judged and counted in one statement, so visits that arrive together cannot share the last place.
  INSERT INTO private.project_usage AS u (project_id, key, used)
  SELECT p_project_id, 'voter_sessions', 1
  WHERE v_max IS NULL OR v_max > 0
  ON CONFLICT (project_id, key) DO UPDATE SET used = u.used + 1
  WHERE v_max IS NULL OR u.used < v_max;
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION private.project_daily_mails (p_project_id uuid) RETURNS bigint LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(sum(t.mails), 0)::bigint
  FROM private.mail_allowance_takes t
  WHERE t.project_id = p_project_id AND t.taken_at > now() - interval '24 hours';
$$;

REVOKE
EXECUTE ON FUNCTION private.project_daily_mails (uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION public.mail_allowance (p_project_id uuid, p_limit integer) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object('left', greatest(a.remaining, 0), 'limit', a.allowed, 'shared', a.shared)
  FROM (
    SELECT
      false AS shared,
      l.max AS allowed,
      l.max - private.project_daily_mails(p_project_id) AS remaining
    FROM (SELECT LEAST(p_limit, private.project_limit(p_project_id, 'daily_mails')) AS max) l
    UNION ALL
    SELECT true, l.max, l.max - private.account_daily_mails(l.account_id)
    FROM (
      SELECT p.account_id, private.account_limit(p.account_id, 'max_daily_mails') AS max
      FROM public.projects p
      WHERE p.id = p_project_id
    ) l
    WHERE l.max IS NOT NULL
  ) a
  ORDER BY a.remaining, a.shared
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.limit_used (p_project_id uuid, p_key text) RETURNS bigint LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
BEGIN
  RETURN (SELECT CASE p_key
    WHEN 'contestants' THEN private.contestants_held(p_project_id)
    WHEN 'voter_sessions' THEN COALESCE(u.used, 0)
    WHEN 'voter_days' THEN COALESCE(ceil(extract(epoch FROM now() - u.since) / 86400), 0)
    WHEN 'contestant_days' THEN COALESCE(ceil(extract(epoch FROM now() - u.since) / 86400), 0)
    WHEN 'daily_mails' THEN private.project_daily_mails(p_project_id)
  END::bigint
  FROM (SELECT 1) one
  LEFT JOIN private.project_usage u ON u.project_id = p_project_id AND u.key = p_key);
END;
$$;

--------------------------------------------------------------------------------
-- The credit of a closed project
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_public_app_settings (p_project_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  WITH
    stored AS (
      SELECT
        v.settings #> '{access,contestantApp}' AS contestant_app,
        v.settings #> '{access,contestantEditing}' AS contestant_editing,
        private.contestant_editing_in(v.settings) AS contestant_editing_word,
        v.settings #> '{analytics,trackEvents}' AS track_events,
        v.settings #> '{analytics,enabled}' AS analytics_enabled,
        v.settings #> '{analytics,consentMode}' AS consent_mode,
        v.settings #> '{analytics,visitIdMode}' AS visit_id_mode,
        v.settings #> '{footer,showCredit}' AS show_credit,
        v.settings #> '{contestantApp,servedEntityTypes}' AS served_entity_types,
        private.contestant_app_served_entity_types_valid(v.settings) AS served_entity_types_valid,
        v.customization
      FROM (
        SELECT
          (SELECT s.settings FROM public.app_settings s WHERE s.project_id = p_project_id) AS settings,
          (SELECT s.customization FROM public.app_settings s WHERE s.project_id = p_project_id) AS customization
      ) v
    )
  SELECT jsonb_build_object(
    'access', jsonb_build_object(
      'contestantApp', CASE WHEN a.contestant_app IS NULL OR jsonb_typeof(a.contestant_app) IN ('boolean', 'null') THEN a.contestant_app ELSE '"invalid"'::jsonb END,
      'contestantEditing', CASE WHEN a.contestant_editing IS NULL OR a.contestant_editing = 'null'::jsonb OR a.contestant_editing_word IS NOT NULL THEN a.contestant_editing ELSE '"invalid"'::jsonb END
    ),
    'analytics', jsonb_build_object(
      'trackEvents', CASE WHEN a.track_events IS NULL OR jsonb_typeof(a.track_events) IN ('boolean', 'null') THEN a.track_events ELSE '"invalid"'::jsonb END,
      'enabled', CASE WHEN a.analytics_enabled IS NULL OR jsonb_typeof(a.analytics_enabled) IN ('boolean', 'null') THEN a.analytics_enabled ELSE '"invalid"'::jsonb END,
      'consentMode', CASE WHEN a.consent_mode IS NULL OR a.consent_mode IN ('"gated"'::jsonb, '"free"'::jsonb, 'null'::jsonb) THEN a.consent_mode ELSE '"invalid"'::jsonb END,
      'visitIdMode', CASE WHEN a.visit_id_mode IS NULL OR a.visit_id_mode IN ('"memory"'::jsonb, '"none"'::jsonb, 'null'::jsonb) THEN a.visit_id_mode ELSE '"invalid"'::jsonb END
    ),
    'contestantApp', jsonb_build_object(
      'servedEntityTypes', CASE WHEN a.served_entity_types_valid THEN a.served_entity_types ELSE '"invalid"'::jsonb END
    ),
    'footer', jsonb_build_object(
      'showCredit', CASE WHEN a.show_credit IS NULL OR jsonb_typeof(a.show_credit) IN ('boolean', 'null') THEN a.show_credit ELSE '"invalid"'::jsonb END
    ),
    'customization', (
      SELECT
        jsonb_object_agg(
          m.key,
          CASE WHEN m.value IS NULL OR jsonb_typeof(m.value) = m.shape OR (m.nullable AND jsonb_typeof(m.value) = 'null') THEN m.value ELSE '"invalid"'::jsonb END
        )
      FROM (
        SELECT k.key, k.shape, k.nullable, a.customization -> k.key AS value
        FROM (
          VALUES
            ('theme', 'object', false),
            ('font', 'object', false),
            ('publisherName', 'object', false),
            ('favicon', 'object', true),
            ('publisherLogo', 'object', true),
            ('poster', 'object', true),
            ('contestantPoster', 'object', true),
            ('adminPoster', 'object', true),
            ('shareImage', 'object', true),
            ('partnerLogos', 'array', true)
        ) AS k (key, shape, nullable)
      ) m
    )
  )
  FROM stored a;
$$;

--------------------------------------------------------------------------------
-- Project templates under the name they were published with
--------------------------------------------------------------------------------
ALTER TABLE private.project_templates
ADD COLUMN name text;

UPDATE private.project_templates t
SET
  name = p.name
FROM
  public.projects p
WHERE
  p.id = t.project_id;

ALTER TABLE private.project_templates
ALTER COLUMN name
SET NOT NULL;

CREATE OR REPLACE FUNCTION private.require_template_reader (p_function text) RETURNS void LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.grants g
    WHERE g.user_id = (SELECT auth.uid())
      AND 'project.edit_app_settings' = ANY (public.grant_role_permissions(g.scope, g.role, g.target_type))
  ) THEN
    RAISE EXCEPTION '%: the caller may edit the settings of no project', p_function
      USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.publish_project_template (
  p_project_id uuid,
  p_description text,
  p_version integer,
  p_content jsonb
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_operator('publish_project_template');
  IF private.project_account_id(p_project_id) IS NULL THEN
    RAISE EXCEPTION 'publish_project_template: the project does not exist'
      USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO private.project_templates (project_id, name, description, version, content)
  SELECT p.id, p.name, btrim(p_description), p_version, p_content FROM public.projects p WHERE p.id = p_project_id
  ON CONFLICT (project_id) DO UPDATE
  SET name = EXCLUDED.name, description = EXCLUDED.description, version = EXCLUDED.version, content = EXCLUDED.content, published_at = now();

  PERFORM private.audit_append((SELECT auth.uid()), p_project_id, NULL, 'template.publish', '{}', '{}', NULL);
END;
$$;

CREATE OR REPLACE FUNCTION public.project_templates () RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_template_reader('project_templates');
  RETURN (
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object('project_id', t.project_id, 'name', t.name, 'description', t.description, 'published_at', t.published_at)
      ORDER BY t.name, t.project_id
    ), '[]'::jsonb)
    FROM private.project_templates t
  );
END;
$$;
