-- 99zd-program-second-factor.test.sql: a connected program works for a user who owes a second factor only when they gave it on allowing the program
--
-- Depends on: 00-helpers.test.sql (create_test_data, test_seed_fixture_grants, set_test_user, test_set_aal, reset_role), 115-connected-programs.sql, 301-auth-functions.sql, 531-connected-program-rpcs.sql
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (8);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

INSERT INTO
  auth.oauth_clients (
    id,
    registration_type,
    redirect_uris,
    grant_types,
    client_name,
    token_endpoint_auth_method
  )
VALUES
  (
    'ffffffff-0000-0000-0000-0000000000f7',
    'dynamic',
    'https://program.example.org/callback',
    'authorization_code',
    'Assistant',
    'none'
  );

UPDATE private.deployment_settings
SET
  admin_second_factor = 'global',
  default_features = '{llm,connected_programs}';

UPDATE public.projects
SET
  features = NULL
WHERE
  id = test_id ('project_a');

-- The rest of the transaction acts as admin_a, signed in at the given level.
CREATE FUNCTION pg_temp.sign_in (p_aal text) RETURNS void LANGUAGE sql AS $fn$
  SELECT reset_role();
  SELECT set_test_user('authenticated', test_user_id('admin_a'), test_user_grants('admin_a'));
  SELECT test_set_aal(p_aal);
$fn$;

-- ... and as the program that acts for admin_a.
CREATE FUNCTION pg_temp.act_as_program () RETURNS void LANGUAGE sql AS $fn$
  SELECT pg_temp.sign_in('aal1');
  SELECT set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb || '{"client_id": "ffffffff-0000-0000-0000-0000000000f7"}')::text, true);
$fn$;

CREATE FUNCTION pg_temp.allow_sql () RETURNS text LANGUAGE sql AS $fn$
  SELECT format('SELECT public.allow_program(%L, ARRAY[%L]::uuid[], false)', 'ffffffff-0000-0000-0000-0000000000f7', test_id('project_a'));
$fn$;

SELECT
  pg_temp.sign_in ('aal1');

SELECT
  lives_ok (
    pg_temp.allow_sql (),
    'an admin who owes no second factor allows a program with one factor'
  );

SELECT
  pg_temp.act_as_program ();

SELECT
  ok (
    user_can (
      'project',
      test_id ('project_a'),
      'project.read_entities'
    ),
    'the program reads the project while its user owes no second factor'
  );

SELECT
  reset_role ();

UPDATE private.deployment_settings
SET
  admin_second_factor = 'all';

SELECT
  pg_temp.act_as_program ();

SELECT
  ok (
    NOT user_can (
      'project',
      test_id ('project_a'),
      'project.read_entities'
    ),
    'a program allowed with one factor reads nothing once its user owes a second'
  );

SELECT
  pg_temp.sign_in ('aal1');

SELECT
  throws_ok (
    pg_temp.allow_sql (),
    '42501',
    NULL,
    'a session that owes a second factor allows no program'
  );

SELECT
  pg_temp.sign_in ('aal2');

SELECT
  lives_ok (
    pg_temp.allow_sql (),
    'a session that gave the second factor allows the program'
  );

SELECT
  pg_temp.act_as_program ();

SELECT
  ok (
    user_can (
      'project',
      test_id ('project_a'),
      'project.read_entities'
    ),
    'the program then reads the project with its token at aal1'
  );

SELECT
  pg_temp.sign_in ('aal1');

SELECT
  ok (
    NOT user_can (
      'project',
      test_id ('project_a'),
      'project.read_entities'
    ),
    'its user, with one factor, still reads nothing'
  );

SELECT
  set_config(
    'request.jwt.claims',
    (
      current_setting('request.jwt.claims')::jsonb || '{"client_id": "ffffffff-0000-0000-0000-0000000000f8"}'
    )::text,
    true
  );

SELECT
  ok (
    NOT user_can (
      'project',
      test_id ('project_a'),
      'project.read_entities'
    ),
    'another program is not let in by the first one''s consent'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
