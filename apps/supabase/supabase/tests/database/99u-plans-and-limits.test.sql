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
  plan (51);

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

-- What start_voter_session answers a visitor.
CREATE FUNCTION pg_temp.visit (p_project text) RETURNS boolean LANGUAGE plpgsql AS $fn$
DECLARE
  v_admitted boolean;
BEGIN
  PERFORM set_test_user('anon');
  v_admitted := public.start_voter_session(test_id(p_project));
  PERFORM reset_role();
  RETURN v_admitted;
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
    pg_temp.state_as ('admin_a', c.sql),
    '42501',
    'PLANS: a project admin may not call ' || c.name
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
          'SELECT public.set_project_extras(%L, ''{}'', ''{}'')',
          test_id ('project_a')
        )
      )
  ) c (name, sql);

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
      ('{"Contestants": 1}')
  ) v (limits);

SELECT
  is (
    pg_temp.state_as (
      'service_role',
      format(
        'SELECT public.set_project_extras(%L, ''{}'', ''{}'')',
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
        'SELECT public.set_project_extras(%L, ''{"contestants": 50, "voter_days": 5}'', ''{bank_auth}'')',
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
        'SELECT public.set_project_extras(%L, ''{}'', ''{}'')',
        test_id ('project_a')
      )
    ),
    '00000',
    'PLANS: the extras are taken away'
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

UPDATE public.app_settings
SET
  settings = jsonb_set(
    settings,
    '{contestantApp}',
    '{"servedEntityTypes": {"candidate": {"registrationModes": ["identity_provider", "email"]}, "organization": {"registrationModes": []}}}'
  )
WHERE
  project_id = test_id ('project_a');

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
    '{t,t,t,t,t,t,f}'::boolean[],
    'PLANS: visits go in up to the limit and its grace'
  );

SELECT
  is (
    private.limit_used (test_id ('project_a'), 'voter_sessions'),
    6::bigint,
    'PLANS: a refused visit is not counted'
  );

SELECT
  is (
    pg_temp.state_as (
      'admin_a',
      format(
        'DO $x$ BEGIN IF NOT public.start_voter_session(%L) THEN RAISE EXCEPTION ''refused''; END IF; END $x$',
        test_id ('project_a')
      )
    ),
    '00000',
    'PLANS: whoever works on the project always gets in'
  );

UPDATE public.elections
SET
  election_date = current_date + 7
WHERE
  project_id = test_id ('project_a');

SELECT
  ok (
    pg_temp.visit ('project_a'),
    'PLANS: every visit goes in within the protected days'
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
  pg_temp.give_a ('{}', '{bank_auth}');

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

-- The mails of the project leave its colours out and keep them stored.
UPDATE public.app_settings
SET
  customization = '{"theme": {"light": {"primary": "#0b5fff"}}}'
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
  *
FROM
  finish ();

ROLLBACK;
