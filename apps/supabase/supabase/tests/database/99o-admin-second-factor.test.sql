-- 99o-admin-second-factor.test.sql: administrative grants count only in a session that gave the second factor it owes
--
-- A session owes a second factor when its token is not at `aal2` and the account has a verified factor, holds a global grant, or the deployment's `admin_second_factor` is `all`. user_can and user_has_account_grant then count no global, account or project grant; an entity grant still counts.
--
-- Depends on: 00-helpers.test.sql (set_test_user, test_set_aal, reset_role, create_test_data, test_id, test_user_id, test_user_grants)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (21);

SELECT
  create_test_data ();

-- A global admin
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('super_admin'),
    test_user_grants ('super_admin')
  );

SELECT
  ok (
    user_can (
      'project',
      test_id ('project_a'),
      'project.edit_structure'
    ),
    'a global admin who gave a second factor administers a project'
  );

SELECT
  test_set_aal ('aal1');

SELECT
  ok (
    NOT user_can (
      'project',
      test_id ('project_a'),
      'project.edit_structure'
    ),
    'a global admin with one factor administers nothing'
  );

SELECT
  ok (
    NOT user_has_account_grant (test_id ('account_a')),
    'a global admin with one factor reads no account'
  );

SELECT
  is (
    get_caller_second_factor (),
    '{"enrolled": false, "owed": true, "required": true}'::jsonb,
    'a global admin with one factor and no factor enrolled owes one'
  );

SELECT
  throws_ok (
    'SELECT public.project_templates()',
    '42501',
    NULL,
    'a global admin with one factor reads no project template'
  );

SELECT
  test_set_aal (NULL);

SELECT
  ok (
    NOT user_can (
      'project',
      test_id ('project_a'),
      'project.edit_structure'
    ),
    'a token without the aal claim counts as one factor'
  );

-- A project admin under the setting `global`
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  test_set_aal ('aal1');

SELECT
  ok (
    user_can (
      'project',
      test_id ('project_a'),
      'project.edit_structure'
    ),
    'a project admin with one factor administers the project while the setting is global'
  );

SELECT
  is (
    get_caller_second_factor (),
    '{"enrolled": false, "owed": false, "required": false}'::jsonb,
    'and owes no factor'
  );

-- The same admin once a factor is verified
SELECT
  reset_role ();

INSERT INTO
  auth.mfa_factors (
    id,
    user_id,
    friendly_name,
    factor_type,
    status,
    created_at,
    updated_at,
    secret
  )
VALUES
  (
    gen_random_uuid(),
    test_user_id ('admin_a'),
    'unverified',
    'totp',
    'unverified',
    now(),
    now(),
    'x'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  test_set_aal ('aal1');

SELECT
  ok (
    user_can (
      'project',
      test_id ('project_a'),
      'project.edit_structure'
    ),
    'a factor that is not verified changes nothing'
  );

SELECT
  reset_role ();

UPDATE auth.mfa_factors
SET
  status = 'verified'
WHERE
  user_id = test_user_id ('admin_a');

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  test_set_aal ('aal1');

SELECT
  ok (
    NOT user_can (
      'project',
      test_id ('project_a'),
      'project.edit_structure'
    ),
    'an admin with a verified factor administers nothing until they give it'
  );

SELECT
  is (
    get_caller_second_factor (),
    '{"enrolled": true, "owed": true, "required": false}'::jsonb,
    'and is told so'
  );

SELECT
  test_set_aal ('aal2');

SELECT
  ok (
    user_can (
      'project',
      test_id ('project_a'),
      'project.edit_structure'
    ),
    'and administers the project once they have'
  );

SELECT
  is (
    get_caller_second_factor (),
    '{"enrolled": true, "owed": false, "required": false}'::jsonb,
    'and then owes nothing'
  );

-- The setting `all`
SELECT
  reset_role ();

UPDATE private.deployment_settings
SET
  admin_second_factor = 'all';

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_b'),
    test_user_grants ('admin_b')
  );

SELECT
  test_set_aal ('aal1');

SELECT
  ok (
    NOT user_can (
      'project',
      test_id ('project_b'),
      'project.edit_structure'
    ),
    'under the setting all, a project admin with one factor administers nothing'
  );

SELECT
  is (
    get_caller_second_factor (),
    '{"enrolled": false, "owed": true, "required": true}'::jsonb,
    'and is told that the deployment requires a factor of them'
  );

SELECT
  throws_ok (
    format(
      'SELECT public.set_admin_contact_opt_in(%L, true)',
      test_id ('project_b')
    ),
    '42501',
    NULL,
    'and does not change whether the project''s support requests are mailed to them'
  );

SELECT
  test_set_aal ('aal2');

SELECT
  ok (
    user_can (
      'project',
      test_id ('project_b'),
      'project.edit_structure'
    ),
    'and with two factors administers the project'
  );

SELECT
  lives_ok (
    format(
      'SELECT public.set_admin_contact_opt_in(%L, true)',
      test_id ('project_b')
    ),
    'and changes whether its support requests are mailed to them'
  );

-- A contestant keeps one factor
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  test_set_aal ('aal1');

SELECT
  ok (
    user_can (
      'entity',
      'dddddddd-dddd-dddd-dddd-000000000005',
      'entity.edit_answers',
      'candidate'
    ),
    'under the setting all, a candidate with one factor still edits their own entity'
  );

-- Nobody but the owner sets the level
SELECT
  reset_role ();

SELECT
  throws_ok (
    $$UPDATE private.deployment_settings SET admin_second_factor = 'none'$$,
    '23514',
    NULL,
    'the setting takes global or all alone'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'public.get_caller_second_factor(uuid)',
      'EXECUTE'
    ),
    'anon may not ask about a second factor'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
