-- =====================================================================
-- Retention and account deletion
--
-- delete_own_account removes a contestant's sign-in account with its grants and leaves the entity; it refuses an anonymous caller and an administrator. retention_run removes feedback, closed invitations and unused accounts only past a period that is set, and run_retention is the service role's alone.
--
-- Schema under test: 531-retention.sql.
-- =====================================================================
BEGIN;

SELECT
  plan (23);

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
    private.retention_run () - 'support_tickets' - 'throttle_rows' - 'upload_slots' - 'audit_rows' - 'mailings' - 'closed_projects',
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
    private.retention_run () - 'support_tickets' - 'throttle_rows' - 'upload_slots' - 'audit_rows' - 'mailings' - 'closed_projects',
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

-- The audit log and mailings
INSERT INTO
  public.admin_audit_log (
    project_id,
    entity_type,
    entity_id,
    action,
    created_at
  )
VALUES
  (
    test_id ('project_a'),
    'candidate',
    test_id ('candidate_a'),
    'entity.update',
    now() - interval '400 days'
  ),
  (
    test_id ('project_a'),
    'candidate',
    test_id ('candidate_a'),
    'entity.update',
    now()
  );

INSERT INTO
  private.mailings (
    id,
    project_id,
    entity_type,
    group_ids,
    status,
    finished_at
  )
VALUES
  (
    '70700000-0000-4000-8000-000000000001',
    test_id ('project_a'),
    'candidate',
    '{}',
    'sent',
    now() - interval '400 days'
  ),
  (
    '70700000-0000-4000-8000-000000000002',
    test_id ('project_a'),
    'candidate',
    '{}',
    'sent',
    now()
  ),
  (
    '70700000-0000-4000-8000-000000000003',
    test_id ('project_a'),
    'candidate',
    '{}',
    'draft',
    NULL
  );

UPDATE private.mailings
SET
  updated_at = now() - interval '400 days'
WHERE
  id = '70700000-0000-4000-8000-000000000003';

SELECT
  is (
    (private.retention_run () ->> 'audit_rows')::integer + (private.retention_run () ->> 'mailings')::integer,
    0,
    'with no period set, audit rows and mailings are kept'
  );

UPDATE private.retention_settings
SET
  audit_log_days = 365,
  mailing_days = 180;

SELECT
  is (
    (
      SELECT
        jsonb_build_object(
          'audit_rows',
          r -> 'audit_rows',
          'mailings',
          r -> 'mailings'
        )
      FROM
        private.retention_run () r
    ),
    '{"audit_rows": 1, "mailings": 1}'::jsonb,
    'past the periods, the old audit row and the old sent mailing are removed'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        private.mailings
      WHERE
        id = '70700000-0000-4000-8000-000000000003'
    ),
    1,
    'an old draft is kept'
  );

-- A project's own deletion date; the shape of the stored settings refuses a value that is not a date, so one is stored past it
ALTER TABLE public.app_settings DISABLE TRIGGER enforce_app_settings_shape;

INSERT INTO
  public.app_settings (project_id, settings)
VALUES
  (
    test_id ('project_b'),
    '{"privacy": {"deleteContestantDataOn": "not a date"}}'
  )
ON CONFLICT (project_id) DO UPDATE
SET
  settings = EXCLUDED.settings;

ALTER TABLE public.app_settings ENABLE TRIGGER enforce_app_settings_shape;

SELECT
  is (
    private.retention_close_projects () -> 'grants',
    '0'::jsonb,
    'a value that is not a date removes nothing'
  );

UPDATE public.app_settings
SET
  settings = jsonb_build_object(
    'privacy',
    jsonb_build_object(
      'deleteContestantDataOn',
      to_char(current_date, 'YYYY-MM-DD')
    )
  )
WHERE
  project_id = test_id ('project_b');

SELECT
  cmp_ok (
    (
      private.retention_close_projects () ->> 'accounts'
    )::integer,
    '>=',
    1,
    'on the stated date, the project''s contestant accounts are removed'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        auth.users
      WHERE
        id IN (
          test_user_id ('candidate_b'),
          test_user_id ('admin_b'),
          test_user_id ('candidate_a2')
        )
    ),
    2,
    'the candidate''s account of that project is gone; its administrator and another project''s candidate stay'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.candidates
      WHERE
        id = test_id ('candidate_b')
    ),
    1,
    'the candidate and their answers stay'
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
