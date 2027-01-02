-- =====================================================================
-- An administrator deletes their own account
--
-- delete_own_account lets an administrator go when another administrator is left: a project's admin when its account has one, an account's or the deployment's admin when there is a second. It refuses the only admin of the deployment, of an account, and of a project whose account has none. An editor is never refused. It refuses a holder of an administrative grant whose session owes a second factor, and never asks a contestant for one.
--
-- Schema under test: 534-retention.sql.
-- =====================================================================
BEGIN;

SELECT
  plan (11);

SELECT
  create_test_data ();

-- The deployment's only admin.
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('super_admin'),
    test_user_grants ('super_admin')
  );

SELECT
  throws_ok (
    $$SELECT public.delete_own_account()$$,
    '42501',
    'delete_own_account: the last administrator''s account is not deleted',
    'the only administrator of the deployment is refused'
  );

-- A project's admin with a verified factor, in a session that gave one factor.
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
    'verified',
    'totp',
    'verified',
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
  throws_ok (
    $$SELECT public.delete_own_account()$$,
    '42501',
    'delete_own_account: the session owes a second factor',
    'an administrator whose session owes a second factor is refused'
  );

-- A project's only admin, whose account has an admin, once the second factor is given.
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  lives_ok (
    $$SELECT public.delete_own_account()$$,
    'a project''s admin deletes their account when the account has an admin'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        auth.users
      WHERE
        id = test_user_id ('admin_a')
    ),
    0,
    'the account is gone'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.grants
      WHERE
        user_id = test_user_id ('admin_a')
    ),
    0,
    'and its grants with it'
  );

-- A project's only admin, whose account has none.
DELETE FROM public.grants
WHERE
  scope = 'account'
  AND target_id = test_id ('account_b');

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_b'),
    test_user_grants ('admin_b')
  );

SELECT
  throws_ok (
    $$SELECT public.delete_own_account()$$,
    '42501',
    'delete_own_account: the last administrator''s account is not deleted',
    'the only administrator of a project whose account has none is refused'
  );

-- A second admin of the project frees the first.
SELECT
  reset_role ();

INSERT INTO
  public.grants (user_id, scope, target_id, role)
VALUES
  (
    test_user_id ('candidate_b'),
    'project',
    test_id ('project_b'),
    'admin'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_b'),
    test_user_grants ('admin_b')
  );

SELECT
  lives_ok (
    $$SELECT public.delete_own_account()$$,
    'a project''s admin deletes their account when the project has another'
  );

-- The account's only admin, and then one of two.
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('account_admin_a'),
    test_user_grants ('account_admin_a')
  );

SELECT
  throws_ok (
    $$SELECT public.delete_own_account()$$,
    '42501',
    'delete_own_account: the last administrator''s account is not deleted',
    'the only administrator of an account is refused'
  );

SELECT
  reset_role ();

INSERT INTO
  public.grants (user_id, scope, target_id, role)
VALUES
  (
    test_user_id ('candidate_a'),
    'account',
    test_id ('account_a'),
    'admin'
  ),
  (
    test_user_id ('organization_a'),
    'project',
    test_id ('project_a'),
    'editor'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('account_admin_a'),
    test_user_grants ('account_admin_a')
  );

SELECT
  lives_ok (
    $$SELECT public.delete_own_account()$$,
    'an account''s admin deletes their account when the account has another'
  );

-- An editor of a project, the only one, is not an administrator.
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('organization_a'),
    test_user_grants ('organization_a') || jsonb_build_array(
      jsonb_build_object(
        'role',
        'editor',
        'scope',
        'project',
        'target_id',
        test_id ('project_a'),
        'target_type',
        NULL
      )
    )
  );

SELECT
  lives_ok (
    $$SELECT public.delete_own_account()$$,
    'an editor deletes their account'
  );

-- A contestant where the deployment asks every administrator for a second factor.
SELECT
  reset_role ();

UPDATE private.deployment_settings
SET
  admin_second_factor = 'all';

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a2'),
    test_user_grants ('candidate_a2')
  );

SELECT
  test_set_aal ('aal1');

SELECT
  lives_ok (
    $$SELECT public.delete_own_account()$$,
    'a contestant deletes their account without a second factor'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
