-- =====================================================================
-- Retention and account deletion
--
-- delete_own_account removes a contestant's sign-in account with its grants and leaves the entity; it refuses an anonymous caller and an administrator. retention_run removes feedback, closed invitations and unused accounts only past a period that is set, and run_retention is the service role's alone.
--
-- Schema under test: 531-retention.sql.
-- =====================================================================
BEGIN;

SELECT
  plan (16);

SELECT
  create_test_data ();

INSERT INTO
  private.account_invitations (account_id, email)
VALUES
  (test_id ('account_a'), 'candidate_a@test.com'),
  (test_id ('account_a'), 'account-invited@test.com');

-- delete_own_account
SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    $$SELECT public.delete_own_account()$$,
    '42501',
    NULL,
    'an anonymous caller cannot execute delete_own_account'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  throws_ok (
    $$SELECT public.delete_own_account()$$,
    '42501',
    'delete_own_account: an administrator''s account is not deleted by its holder',
    'an administrator is refused'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  lives_ok (
    $$SELECT public.delete_own_account()$$,
    'a contestant deletes their own account'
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
        id = test_user_id ('candidate_a')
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
        user_id = test_user_id ('candidate_a')
    ),
    0,
    'its grants are gone'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.candidates
      WHERE
        id = test_id ('candidate_a')
    ),
    1,
    'the entity it edited stays'
  );

SELECT
  is_empty (
    $$SELECT 1 FROM private.account_invitations WHERE email = 'candidate_a@test.com'$$,
    'an account invitation naming the address is removed'
  );

-- retention_run: nothing is removed while no period is set
INSERT INTO
  public.feedback (project_id, rating, created_at)
VALUES
  (
    test_id ('project_a'),
    5,
    now() - interval '100 days'
  ),
  (test_id ('project_a'), 4, now());

INSERT INTO
  public.invitations (
    project_id,
    scope,
    target_type,
    target_id,
    role,
    email,
    claimed_at,
    created_by
  )
VALUES
  (
    test_id ('project_a'),
    'entity',
    'candidate',
    test_id ('candidate_a'),
    'editor',
    'old@test.com',
    now() - interval '100 days',
    NULL
  ),
  (
    test_id ('project_a'),
    'entity',
    'candidate',
    test_id ('candidate_a'),
    'editor',
    'open@test.com',
    NULL,
    NULL
  );

INSERT INTO
  auth.users (
    id,
    instance_id,
    email,
    encrypted_password,
    aud,
    role,
    created_at,
    updated_at
  )
VALUES
  (
    'eeeeeeee-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000000',
    'unused@test.com',
    '',
    'authenticated',
    'authenticated',
    now() - interval '100 days',
    now()
  ),
  (
    'eeeeeeee-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000000',
    'open@test.com',
    '',
    'authenticated',
    'authenticated',
    now() - interval '100 days',
    now()
  ),
  (
    'eeeeeeee-0000-0000-0000-000000000003',
    '00000000-0000-0000-0000-000000000000',
    'account-invited@test.com',
    '',
    'authenticated',
    'authenticated',
    now() - interval '100 days',
    now()
  );

SELECT
  is (
    private.retention_run () - 'support_tickets' - 'throttle_rows' - 'upload_slots',
    '{"feedback": 0, "invitations": 0, "accounts": 0}'::jsonb,
    'with no period set, feedback, invitations and accounts are kept'
  );

UPDATE private.retention_settings
SET
  feedback_days = 30,
  invitation_days = 30,
  unused_account_days = 30;

SELECT
  is (
    private.retention_run () - 'support_tickets' - 'throttle_rows' - 'upload_slots',
    '{"feedback": 1, "invitations": 1, "accounts": 1}'::jsonb,
    'past the periods, one row of each store is removed'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.feedback
      WHERE
        rating = 4
        AND created_at > now() - interval '1 day'
    ),
    1,
    'the recent feedback stays'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.invitations
      WHERE
        email = 'open@test.com'
    ),
    1,
    'an open invitation stays'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        auth.users
      WHERE
        email IN ('open@test.com', 'admin_a@test.com')
    ),
    2,
    'an account an open invitation names, and an account with a grant, stay'
  );

SELECT
  isnt_empty (
    $$SELECT 1 FROM auth.users WHERE email = 'account-invited@test.com'$$,
    'an account an account invitation names stays'
  );

SELECT
  throws_ok (
    $$UPDATE private.retention_settings SET unused_account_days = 1$$,
    '23514',
    NULL,
    'an unused account is kept at least seven days'
  );

-- Who may run it
SELECT
  ok (
    has_function_privilege(
      'service_role',
      'public.run_retention()',
      'EXECUTE'
    ),
    'the service role may run the clean-up'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'authenticated',
      'public.run_retention()',
      'EXECUTE'
    )
    AND NOT has_function_privilege('anon', 'public.delete_own_account()', 'EXECUTE'),
    'a signed-in user may not run the clean-up, and an anonymous one may not delete an account'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
