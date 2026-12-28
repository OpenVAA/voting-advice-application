-- 99u-plans-and-limits.test.sql: plans, what a project gets from one, and what holds the project to it
--
-- Section 1 asserts who may call what, section 2 the copy a project gets and its extras, section 3 contestants, section 4 voter sessions, section 5 the time of the two apps, section 6 the features and section 7 the daily mails. Project A gets a plan; project B, which has none, goes on as before. Every assertion's description begins with `PLANS: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, set_test_user, reset_role)
-- - 114-entitlements.sql, 528-plan-rpcs.sql
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (103);

SELECT
  create_test_data ();

-- =====================================================================
-- Instruments
-- =====================================================================
-- The SQLSTATE of one statement run as a user of 00-helpers, or as `service_role`; '00000' when it succeeds.
CREATE FUNCTION pg_temp.state_as (p_user text, p_sql text) RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_state text := '00000';
BEGIN
  IF p_user = 'service_role' THEN
    PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
    PERFORM set_config('role', 'service_role', true);
  ELSE
    PERFORM set_test_user('authenticated', test_user_id(p_user), test_user_grants(p_user));
  END IF;
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    v_state := SQLSTATE;
  END;
  PERFORM reset_role();
  RETURN v_state;
END;
$fn$;

-- Saves the plan `small` with these limits and features, and gives it to project A.
CREATE FUNCTION pg_temp.give_a (p_limits jsonb, p_features text[] DEFAULT NULL) RETURNS void LANGUAGE plpgsql AS $fn$
BEGIN
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  PERFORM set_config('role', 'service_role', true);
  PERFORM public.save_plan('small', 'Small', p_limits, p_features, false);
  PERFORM public.set_project_plan(test_id('project_a'), 'small');
  PERFORM reset_role();
END;
$fn$;

-- What start_voter_session answers the voter-session function about a visit.
CREATE FUNCTION pg_temp.visit (p_project text) RETURNS boolean LANGUAGE plpgsql AS $fn$
DECLARE
  v_admitted boolean;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  PERFORM set_config('role', 'service_role', true);
  v_admitted := public.start_voter_session(test_id(p_project));
  PERFORM reset_role();
  RETURN v_admitted;
END;
$fn$;

-- What `project_entitlements` answers a user about project A, their token carrying the grants the table holds.
CREATE FUNCTION pg_temp.entitlements_as (p_user text) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_answer jsonb;
BEGIN
  PERFORM set_test_user('authenticated', test_user_id(p_user), '[]');
  v_answer := public.project_entitlements(test_id('project_a'));
  PERFORM reset_role();
  RETURN v_answer;
END;
$fn$;

CREATE FUNCTION pg_temp.add_candidates (p_project text, p_count integer) RETURNS text LANGUAGE sql AS $fn$
  SELECT format(
    'INSERT INTO public.candidates (project_id, first_name, last_name) SELECT %L, ''New'', n::text FROM generate_series(1, %s) n',
    test_id(p_project), p_count
  );
$fn$;

-- =====================================================================
-- 1. Who may call what
-- =====================================================================
SELECT
  is (
    pg_temp.state_as (u.name, c.sql),
    '42501',
    format('PLANS: %s may not call %s', u.name, c.name)
  )
FROM
  (
    VALUES
      ('plans', 'SELECT public.plans()'),
      (
        'save_plan',
        'SELECT public.save_plan(''x'', ''X'', ''{}'', NULL, false)'
      ),
      ('delete_plan', 'SELECT public.delete_plan(''x'')'),
      (
        'set_project_plan',
        format(
          'SELECT public.set_project_plan(%L, NULL)',
          test_id ('project_a')
        )
      ),
      (
        'set_project_extras',
        format(
          'SELECT public.set_project_extras(%L, ''staff'', ''{}'', ''{}'')',
          test_id ('project_a')
        )
      )
  ) c (name, sql)
  CROSS JOIN unnest(ARRAY['admin_a', 'account_admin_a']) AS u (name);

SELECT
  is (
    pg_temp.state_as (
      'admin_a',
      format(
        'SELECT public.project_entitlements(%L)',
        test_id ('project_a')
      )
    ),
    '00000',
    'PLANS: a project admin reads what its project has'
  );

SELECT
  is (
    pg_temp.state_as (
      'admin_a',
      format(
        'SELECT public.project_entitlements(%L)',
        test_id ('project_b')
      )
    ),
    '42501',
    'PLANS: but not what another has'
  );

SELECT
  is (
    pg_temp.state_as (
      'service_role',
      format(
        'SELECT public.project_entitlements(%L)',
        test_id ('project_b')
      )
    ),
    '00000',
    'PLANS: the service role reads what any project has'
  );

SELECT
  is (
    pg_temp.state_as (
      'service_role',
      format(
        'SELECT public.save_plan(''bad'', ''Bad'', %L, NULL, false)',
        v.limits
      )
    ),
    '23514',
    'PLANS: no plan takes the limits ' || v.limits
  )
FROM
  (
    VALUES
      ('[]'),
      ('{"contestants": -1}'),
      ('{"contestants": 1.5}'),
      ('{"contestants": null}'),
      ('{"Contestants": 1}'),
      ('{"contestants": 1000000000000001}')
  ) v (limits);

SELECT
  is (
    pg_temp.state_as (
      'service_role',
      format(
        'SELECT public.set_project_extras(%L, ''staff'', ''{}'', ''{}'')',
        test_id ('project_a')
      )
    ),
    'OV113',
    'PLANS: a project without a plan takes no extras'
  );

-- =====================================================================
-- 2. The copy a project gets
-- =====================================================================
SELECT
  pg_temp.give_a ('{"contestants": 100, "unknown_yet": 7}', '{llm}');

SELECT
  is (
    pg_temp.state_as (
      'service_role',
      'SELECT public.save_plan(''small'', ''Small'', ''{"contestants": 80}'', ''{llm}'', false)'
    ),
    '00000',
    'PLANS: a plan is changed'
  );

SELECT
  is (
    private.project_limit (test_id ('project_a'), 'contestants'),
    100::bigint,
    'PLANS: a project keeps the number it was given'
  );

SELECT
  is (
    pg_temp.state_as (
      'service_role',
      format(
        'SELECT public.set_project_extras(%L, ''staff'', ''{"contestants": 50, "voter_days": 5}'', ''{identity_provider}'')',
        test_id ('project_a')
      )
    ),
    '00000',
    'PLANS: a project gets extras'
  );

SELECT
  is (
    private.project_limit (test_id ('project_a'), 'contestants'),
    150::bigint,
    'PLANS: an extra adds to the limit'
  );

SELECT
  is (
    private.project_limit (test_id ('project_a'), 'voter_days'),
    NULL::bigint,
    'PLANS: an extra limits nothing the plan leaves free'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  is (
    public.project_entitlements (test_id ('project_a')) #> '{plan,changed}',
    'true'::jsonb,
    'PLANS: the project is told that its plan has changed since'
  );

SELECT
  is (
    (
      SELECT
        l - 'used'
      FROM
        jsonb_array_elements(
          public.project_entitlements (test_id ('project_a')) -> 'limits'
        ) l
      WHERE
        l ->> 'key' = 'contestants'
    ),
    '{"key": "contestants", "max": 150, "extra": 50}'::jsonb,
    'PLANS: the project reads each limit with its extra'
  );

SELECT
  reset_role ();

SELECT
  pg_temp.give_a ('{"contestants": 80}', '{llm}');

SELECT
  is (
    private.project_limit (test_id ('project_a'), 'contestants'),
    130::bigint,
    'PLANS: given again, the plan brings its new number and leaves the extra'
  );

SELECT
  is (
    pg_temp.state_as (
      'service_role',
      format(
        'SELECT public.set_project_extras(%L, ''order 1'', ''{"contestants": 20}'', ''{identity_provider,branding}'')',
        test_id ('project_a')
      )
    ),
    '00000',
    'PLANS: a project gets extras under a second key'
  );

SELECT
  is (
    private.project_limit (test_id ('project_a'), 'contestants'),
    150::bigint,
    'PLANS: the extras of every key add to the limit'
  );

SELECT
  is (
    pg_temp.state_as (
      'service_role',
      format(
        'SELECT public.set_project_extras(%L, ''staff'', ''{"contestants": 5}'', ''{identity_provider}'')',
        test_id ('project_a')
      )
    ),
    '00000',
    'PLANS: the extras of one key are replaced'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('account_admin_a'),
    test_user_grants ('account_admin_a')
  );

SELECT
  is (
    (
      SELECT
        jsonb_build_object(
          'limits',
          (e -> 'limits') #- '{0,used}',
          'features',
          e -> 'features',
          'extras',
          e -> 'extras'
        )
      FROM
        public.project_entitlements (test_id ('project_a')) e
    ),
    '{
      "limits": [{"key": "contestants", "max": 105, "extra": 25}],
      "features": {"plan": ["llm"], "extra": ["branding", "identity_provider"]},
      "extras": [
        {"key": "order 1", "limits": {"contestants": 20}, "features": ["identity_provider", "branding"]},
        {"key": "staff", "limits": {"contestants": 5}, "features": ["identity_provider"]}
      ]
    }'::jsonb,
    'PLANS: the other key keeps its own, and the account''s admin reads the sums and each key'
  );

SELECT
  reset_role ();

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    test_user_id ('candidate_a2'),
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  );

SELECT
  is (
    pg_temp.entitlements_as (u.name) - 'plan' - 'limits' - 'features',
    '{"extras": null, "voters_close_at": null, "contestants_close_at": null, "protected": false}'::jsonb,
    format(
      'PLANS: the project''s %s reads the closing times, and not under which keys the extras were given',
      u.role
    )
  )
FROM
  (
    VALUES
      ('admin_a', 'admin'),
      ('candidate_a2', 'editor')
  ) u (name, role);

DELETE FROM public.grants
WHERE
  user_id = test_user_id ('candidate_a2')
  AND scope = 'project';

SELECT
  is_empty (
    format(
      $$SELECT 1 FROM public.admin_audit_log WHERE project_id = %L AND action = 'project.extras' AND details ? 'key'$$,
      test_id ('project_a')
    ),
    'PLANS: the project''s log names no key'
  );

SELECT
  isnt_empty (
    format(
      $$SELECT 1 FROM public.admin_audit_log WHERE account_id = %L AND project_id IS NULL AND action = 'project.extras' AND details ->> 'key' = 'order 1' AND details ->> 'project_id' = %L$$,
      test_id ('account_a'),
      test_id ('project_a')
    ),
    'PLANS: the account''s does, with the project'
  );

SELECT
  reset_role ();

SELECT
  pg_temp.give_a ('{}', '{llm,identity_provider}');

SELECT
  is (
    public.project_allowed_features (test_id ('project_a')),
    '{branding,identity_provider,llm}'::text[],
    'PLANS: a feature of both the plan and the extras is answered once'
  );

SELECT
  is (
    pg_temp.state_as (
      'service_role',
      format(
        'SELECT public.set_project_extras(%L, %L, ''{}'', ''{}'')',
        test_id ('project_a'),
        k.key
      )
    ),
    k.state,
    'PLANS: no extras go under the key ' || COALESCE(quote_literal(k.key), 'NULL')
  )
FROM
  (
    VALUES
      (' ', '23514'),
      (repeat('x', 201), '23514'),
      (NULL, '23502')
  ) k (key, state);

SELECT
  pg_temp.state_as (
    'service_role',
    format(
      'SELECT public.set_project_plan(%L, NULL)',
      test_id ('project_a')
    )
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.project_extras
    ),
    0::bigint,
    'PLANS: the extras go with the plan'
  );

SELECT
  pg_temp.give_a ('{"contestants": 80}', '{llm}');

SELECT
  is (
    pg_temp.state_as (
      'service_role',
      format(
        'SELECT public.set_project_extras(%L, ''staff'', ''{"contestants": 1}'', ''{}'')',
        test_id ('project_a')
      )
    ),
    '00000',
    'PLANS: a plan given anew takes extras'
  );

SELECT
  is (
    pg_temp.state_as (
      'service_role',
      'SELECT public.save_plan(''free'', ''Free'', ''{"contestants": 1}'', ''{}'', true)'
    ),
    '00000',
    'PLANS: a plan is made the default'
  );

INSERT INTO
  public.projects (id, account_id, name)
VALUES
  (
    '00000000-0000-4000-8000-0000000000a2',
    test_id ('account_a'),
    'Project A2'
  );

SELECT
  is (
    private.project_limit (
      '00000000-0000-4000-8000-0000000000a2',
      'contestants'
    ),
    1::bigint,
    'PLANS: a new project gets the default plan'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.project_entitlements
      WHERE
        project_id = test_id ('project_b')
    ),
    0::bigint,
    'PLANS: a project there before gets none'
  );

SELECT
  is (
    pg_temp.state_as (
      'service_role',
      'SELECT public.delete_plan(''free'')'
    ),
    '00000',
    'PLANS: a plan in use is deleted'
  );

SELECT
  is (
    private.project_limit (
      '00000000-0000-4000-8000-0000000000a2',
      'contestants'
    ),
    1::bigint,
    'PLANS: and its projects keep their limits'
  );

-- =====================================================================
-- 3. Contestants
-- =====================================================================
SELECT
  is (
    pg_temp.state_as (
      'service_role',
      format(
        'SELECT public.set_project_extras(%L, ''staff'', ''{}'', ''{}'')',
        test_id ('project_a')
      )
    ),
    '00000',
    'PLANS: the extras are taken away'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.project_extras
    ),
    0::bigint,
    'PLANS: and leave no row'
  );

SELECT
  pg_temp.give_a (
    jsonb_build_object(
      'contestants',
      private.contestants_held (test_id ('project_a')) + 2
    )
  );

SELECT
  throws_ok (
    pg_temp.add_candidates ('project_a', 3),
    'OV112',
    NULL,
    'PLANS: more contestants than the limit go in not at all'
  );

SELECT
  lives_ok (
    pg_temp.add_candidates ('project_a', 2),
    'PLANS: as many as the limit go in'
  );

SELECT
  lives_ok (
    format(
      'INSERT INTO public.organizations (project_id, name) VALUES (%L, ''{"en": "New"}'')',
      test_id ('project_a')
    ),
    'PLANS: an organization the Contestant App does not serve is no contestant'
  );

-- Serves these entity types in project A.
CREATE FUNCTION pg_temp.serve (p_types text) RETURNS text LANGUAGE sql AS $fn$
  SELECT format(
    'UPDATE public.app_settings SET settings = jsonb_set(settings, ''{contestantApp}'', %L) WHERE project_id = %L',
    jsonb_build_object('servedEntityTypes', p_types::jsonb), test_id('project_a')
  );
$fn$;

SELECT
  throws_ok (
    pg_temp.serve (
      '{"candidate": {"registrationModes": ["identity_provider", "email"]}, "organization": {"registrationModes": []}}'
    ),
    'OV112',
    NULL,
    'PLANS: organizations are not served when they take the project past its limit'
  );

SELECT
  lives_ok (
    pg_temp.serve ('{"organization": {"registrationModes": []}}'),
    'PLANS: they are in place of its candidates'
  );

SELECT
  is (
    private.contestants_held (test_id ('project_a')),
    (
      SELECT
        count(*)
      FROM
        public.organizations
      WHERE
        project_id = test_id ('project_a')
    ),
    'PLANS: where only organizations are served, no candidate is a contestant'
  );

SELECT
  lives_ok (
    pg_temp.add_candidates ('project_a', 5),
    'PLANS: and any number of them goes in'
  );

SELECT
  throws_ok (
    pg_temp.serve (
      '{"candidate": {"registrationModes": ["identity_provider", "email"]}}'
    ),
    'OV112',
    NULL,
    'PLANS: candidates past the limit are not served either'
  );

-- Settings the app cannot read, as a row older than the rule on their shape may hold them.
ALTER TABLE public.app_settings DISABLE TRIGGER enforce_app_settings_shape;

SELECT
  throws_ok (
    pg_temp.serve (v.types),
    'OV112',
    NULL,
    format(
      'PLANS: nor through the served types %s, which the app reads as unset',
      v.types
    )
  )
FROM
  (
    VALUES
      ('{}'),
      ('{"faction": {"registrationModes": []}}')
  ) v (types);

SELECT
  throws_ok (
    format(
      'UPDATE public.app_settings SET settings = jsonb_set(settings, ''{contestantApp,entityTypes}'', ''[]'') WHERE project_id = %L',
      test_id ('project_a')
    ),
    'OV112',
    NULL,
    'PLANS: nor through a member of contestantApp that the app does not know'
  );

ALTER TABLE public.app_settings ENABLE TRIGGER enforce_app_settings_shape;

SELECT
  is (
    private.is_contestant_type_in (s.settings::jsonb, 'candidate')
    AND NOT private.is_contestant_type_in (s.settings::jsonb, 'organization'),
    TRUE,
    'PLANS: the app serves candidates under ' || s.settings
  )
FROM
  (
    VALUES
      ('{}'),
      ('{"contestantApp": {"servedEntityTypes": null}}'),
      ('{"contestantApp": {"servedEntityTypes": {}}}'),
      (
        '{"contestantApp": {"entityTypes": [], "servedEntityTypes": {"organization": {"registrationModes": []}}}}'
      )
  ) s (settings);

SELECT
  throws_ok (
    format(
      'DELETE FROM public.app_settings WHERE project_id = %L',
      test_id ('project_a')
    ),
    'OV112',
    NULL,
    'PLANS: nor by deleting the settings, without which the app serves candidates'
  );

SELECT
  pg_temp.give_a ('{}');

SELECT
  lives_ok (
    pg_temp.serve (
      '{"candidate": {"registrationModes": ["identity_provider", "email"]}, "organization": {"registrationModes": []}}'
    ),
    'PLANS: without a limit both are served'
  );

-- The settings row made anew under a limit the project is past.
CREATE TEMP TABLE kept_settings AS
SELECT
  *
FROM
  public.app_settings
WHERE
  project_id = test_id ('project_a');

SELECT
  lives_ok (
    format(
      'DELETE FROM public.app_settings WHERE project_id = %L',
      test_id ('project_a')
    ),
    'PLANS: settings that serve candidates are deleted'
  );

SELECT
  pg_temp.give_a ('{"contestants": 1}');

SELECT
  throws_ok (
    'INSERT INTO public.app_settings SELECT * FROM kept_settings',
    'OV112',
    NULL,
    'PLANS: and not made anew past the limit'
  );

SELECT
  pg_temp.give_a ('{}');

INSERT INTO
  public.app_settings
SELECT
  *
FROM
  kept_settings;

SELECT
  pg_temp.give_a ('{"contestants": 1}');

SELECT
  lives_ok (
    format(
      'UPDATE public.app_settings SET settings = jsonb_set(settings, ''{header}'', ''{"showHelp": true}'') WHERE project_id = %L',
      test_id ('project_a')
    ),
    'PLANS: a project past its limit saves its other settings'
  );

SELECT
  throws_ok (
    format(
      'INSERT INTO public.organizations (project_id, name) VALUES (%L, ''{"en": "Newer"}'')',
      test_id ('project_a')
    ),
    'OV112',
    NULL,
    'PLANS: one that it serves is'
  );

SELECT
  lives_ok (
    pg_temp.add_candidates ('project_b', 3),
    'PLANS: a project without a plan takes any number'
  );

-- =====================================================================
-- 4. Voter sessions
-- =====================================================================
UPDATE public.projects
SET
  open_for_voters = true
WHERE
  id IN (test_id ('project_a'), test_id ('project_b'));

UPDATE public.elections
SET
  election_date = current_date + 30
WHERE
  project_id = test_id ('project_a');

SELECT
  pg_temp.give_a (
    '{"voter_sessions": 5, "voter_session_grace": 20, "protected_days": 7}'
  );

SELECT
  is (
    (
      SELECT
        array_agg(pg_temp.visit ('project_a'))
      FROM
        generate_series(1, 7)
    ),
    '{t,t,t,t,t,t,t}'::boolean[],
    'PLANS: every visit goes in while an election is ahead'
  );

SELECT
  is (
    private.limit_used (test_id ('project_a'), 'voter_sessions'),
    7::bigint,
    'PLANS: and is counted past the limit'
  );

UPDATE public.elections
SET
  election_date = NULL
WHERE
  project_id = test_id ('project_a');

SELECT
  ok (
    pg_temp.visit ('project_a'),
    'PLANS: and while the date of an election is not known'
  );

DELETE FROM private.project_usage
WHERE
  project_id = test_id ('project_a')
  AND key = 'voter_sessions';

UPDATE public.elections
SET
  election_date = current_date - 2
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    (
      SELECT
        array_agg(pg_temp.visit ('project_a'))
      FROM
        generate_series(1, 7)
    ),
    '{t,t,t,t,t,t,f}'::boolean[],
    'PLANS: once the elections are over visits go in up to the limit and its grace'
  );

SELECT
  is (
    private.limit_used (test_id ('project_a'), 'voter_sessions'),
    6::bigint,
    'PLANS: a refused visit is not counted'
  );

SELECT
  ok (
    pg_temp.visit ('project_b')
    AND NOT EXISTS (
      SELECT
        1
      FROM
        private.project_usage
      WHERE
        project_id = test_id ('project_b')
        AND key = 'voter_sessions'
    ),
    'PLANS: visits to a project without a plan go in uncounted'
  );

DELETE FROM private.project_usage
WHERE
  project_id = test_id ('project_a')
  AND key = 'voter_sessions';

SELECT
  pg_temp.give_a ('{"voter_sessions": 0}');

SELECT
  ok (
    NOT pg_temp.visit ('project_a'),
    'PLANS: a limit of no visits lets not even the first in'
  );

UPDATE public.elections
SET
  election_date = current_date + 7
WHERE
  project_id = test_id ('project_a');

-- =====================================================================
-- 5. The time of the two apps
-- =====================================================================
UPDATE private.project_usage
SET
  since = now() - interval '10 days'
WHERE
  project_id = test_id ('project_a');

SELECT
  pg_temp.give_a (
    '{"voter_days": 10, "contestant_days": 10, "protected_days": 7}'
  );

SELECT
  ok (
    public.project_open_for_voters (test_id ('project_a')),
    'PLANS: the voter app stays open past its time within the protected days'
  );

UPDATE public.elections
SET
  election_date = current_date + 8
WHERE
  project_id = test_id ('project_a');

SELECT
  ok (
    NOT public.project_open_for_voters (test_id ('project_a')),
    'PLANS: and closes outside them'
  );

SELECT
  pg_temp.give_a ('{"voter_days": 11, "contestant_days": 11}');

SELECT
  ok (
    public.project_open_for_voters (test_id ('project_a')),
    'PLANS: more days open it again'
  );

-- No `protected_days`, and both the time and the visits used up.
SELECT
  pg_temp.give_a ('{"voter_sessions": 1, "voter_days": 1}');

UPDATE public.elections
SET
  election_date = current_date
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    ARRAY[
      public.project_open_for_voters (test_id ('project_a')),
      pg_temp.visit ('project_a')
    ],
    ARRAY[TRUE, TRUE],
    'PLANS: on election day the voter app is open and lets everyone in, whatever the plan protects'
  );

UPDATE public.elections
SET
  election_date = current_date - 1
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    ARRAY[
      public.project_open_for_voters (test_id ('project_a')),
      pg_temp.visit ('project_a')
    ],
    ARRAY[TRUE, TRUE],
    'PLANS: and on the day after it'
  );

UPDATE public.elections
SET
  election_date = current_date - 2
WHERE
  project_id = test_id ('project_a');

SELECT
  ok (
    NOT public.project_open_for_voters (test_id ('project_a')),
    'PLANS: and no longer than that'
  );

-- A project with no history: its periods start with its first opening and its first contestant.
INSERT INTO
  public.candidates (id, project_id, first_name, last_name)
VALUES
  (
    '00000000-0000-4000-8000-0000000000c1',
    '00000000-0000-4000-8000-0000000000a2',
    'First',
    'Contestant'
  );

SELECT
  pg_temp.state_as (
    'service_role',
    'SELECT public.save_plan(''timed'', ''Timed'', ''{"voter_days": 3, "contestant_days": 5}'', NULL, false), public.set_project_plan(''00000000-0000-4000-8000-0000000000a2'', ''timed'')'
  );

UPDATE public.projects
SET
  open_for_voters = true
WHERE
  id = '00000000-0000-4000-8000-0000000000a2';

SELECT
  results_eq (
    $$SELECT voters_close_at, contestants_close_at FROM private.project_entitlements WHERE project_id = '00000000-0000-4000-8000-0000000000a2'$$,
    $$VALUES (now() + interval '3 days', NULL::timestamptz)$$,
    'PLANS: the voters'' time starts when the project is opened'
  );

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    test_user_id ('candidate_a'),
    'entity',
    'candidate',
    '00000000-0000-4000-8000-0000000000c1',
    'editor'
  );

SELECT
  results_eq (
    $$SELECT voters_close_at, contestants_close_at FROM private.project_entitlements WHERE project_id = '00000000-0000-4000-8000-0000000000a2'$$,
    $$VALUES (now() + interval '3 days', now() + interval '5 days')$$,
    'PLANS: the contestants'' time starts with the first who gets access'
  );

UPDATE private.project_usage
SET
  since = now() - interval '1 day'
WHERE
  project_id = '00000000-0000-4000-8000-0000000000a2'
  AND key = 'contestant_days';

INSERT INTO
  public.organizations (id, project_id, name)
VALUES
  (
    '00000000-0000-4000-8000-0000000000b1',
    '00000000-0000-4000-8000-0000000000a2',
    '{"en": "Second"}'
  );

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    test_user_id ('candidate_a2'),
    'entity',
    'organization',
    '00000000-0000-4000-8000-0000000000b1',
    'editor'
  );

SELECT
  results_eq (
    $$SELECT e.contestants_close_at, u.since FROM private.project_entitlements e JOIN private.project_usage u ON u.project_id = e.project_id AND u.key = 'contestant_days' WHERE e.project_id = '00000000-0000-4000-8000-0000000000a2'$$,
    $$VALUES (now() + interval '5 days', now() - interval '1 day')$$,
    'PLANS: and a second one moves neither the date nor the start'
  );

INSERT INTO
  private.project_usage (project_id, key, since)
VALUES
  (
    test_id ('project_a'),
    'contestant_days',
    now() - interval '10 days'
  )
ON CONFLICT (project_id, key) DO UPDATE
SET
  since = EXCLUDED.since;

SELECT
  pg_temp.give_a ('{"contestant_days": 10}');

SELECT
  is (
    public.effective_contestant_editing (test_id ('project_a')),
    'locked',
    'PLANS: contestants edit nothing once their time is over'
  );

SELECT
  is (
    public.identity_provider_entity_types (test_id ('project_a')),
    '{}'::text[],
    'PLANS: and nobody registers'
  );

-- =====================================================================
-- 6. Features
-- =====================================================================
SELECT
  pg_temp.give_a ('{}', '{identity_provider}');

SELECT
  is (
    public.identity_provider_entity_types (test_id ('project_a')),
    '{candidate}'::text[],
    'PLANS: bank authentication registers where the plan has it'
  );

SELECT
  is (
    private.effective_project_features (test_id ('project_a')),
    '{}'::text[],
    'PLANS: a default feature is off where the plan leaves it out'
  );

SELECT
  is (
    pg_temp.state_as (
      'super_admin',
      format(
        'SELECT public.set_project_features(%L, ''{llm}'')',
        test_id ('project_a')
      )
    ),
    'OV109',
    'PLANS: and cannot be switched on'
  );

SELECT
  pg_temp.give_a ('{}', '{}');

SELECT
  is (
    public.identity_provider_entity_types (test_id ('project_a')),
    '{}'::text[],
    'PLANS: bank authentication registers nobody where the plan leaves it out'
  );

SELECT
  is (
    public.project_allowed_features (test_id ('project_b')),
    NULL::text[],
    'PLANS: a project without a plan has every feature'
  );

UPDATE public.app_settings
SET
  settings = jsonb_set(
    settings,
    '{contestantApp}',
    '{"servedEntityTypes": {"candidate": {"registrationModes": ["identity_provider"]}}}'
  )
WHERE
  project_id = test_id ('project_b');

SELECT
  ok (
    private.registration_mode_allowed (
      test_id ('project_b'),
      'candidate',
      'identity_provider'
    ),
    'PLANS: bank authentication among them'
  );

INSERT INTO
  private.account_limits (account_id, allowed_features)
VALUES
  (test_id ('account_a'), '{llm,beta}'),
  (test_id ('account_b'), '{llm}');

SELECT
  ok (
    NOT private.registration_mode_allowed (
      test_id ('project_b'),
      'candidate',
      'identity_provider'
    ),
    'PLANS: bank authentication registers nobody where the account''s list leaves it out'
  );

SELECT
  is (
    public.project_allowed_features (test_id ('project_b')),
    '{llm}'::text[],
    'PLANS: a project without a plan has its account''s features'
  );

SELECT
  pg_temp.give_a ('{}', '{identity_provider,llm}');

SELECT
  is (
    public.project_allowed_features (test_id ('project_a')),
    '{llm}'::text[],
    'PLANS: and one with a plan those that are in both lists'
  );

DELETE FROM private.account_limits;

SELECT
  pg_temp.give_a ('{}', '{}');

-- The mails of the project leave its colours out and keep them stored.
UPDATE public.app_settings
SET
  customization = '{"theme": {"light": {"primary": "#0b5fff", "secondary": "#333333", "accent": "#444444", "neutral": "#222222", "base-100": "#ffffff", "warning": "#a83232"}}}'
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) #> '{branding,lightTheme}',
    'null'::jsonb,
    'PLANS: the mails of a project without branding do not use its colours'
  );

SELECT
  pg_temp.give_a ('{}', '{branding}');

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) #>> '{branding,lightTheme,primary}',
    '#0b5fff',
    'PLANS: and do once it has it'
  );

-- =====================================================================
-- 7. Daily mails
-- =====================================================================
SELECT
  pg_temp.give_a ('{"daily_mails": 5}');

SELECT
  is (
    public.mail_allowance (test_id ('project_a'), 100) || public.mail_allowance (test_id ('project_b'), 90),
    '{"left": 90, "limit": 90, "shared": false}'::jsonb,
    'PLANS: a project without a plan keeps the limit of the deployment'
  );

SELECT
  is (
    public.mail_allowance (test_id ('project_a'), 100),
    '{"left": 5, "limit": 5, "shared": false}'::jsonb,
    'PLANS: a lower limit of the project holds'
  );

SELECT
  public.mail_allowance_take (test_id ('project_a'), 2, 100);

SELECT
  is (
    private.limit_used (test_id ('project_a'), 'daily_mails'),
    2::bigint,
    'PLANS: and the project is told how many of them it sent'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
