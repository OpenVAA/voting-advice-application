-- 99ze-account-notices.test.sql: the notices that tell an account's owner of a changed password, address or second factor
--
-- Every assertion's description begins with `ACCOUNT-NOTICES: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_seed_fixture_grants, test_id, test_user_id)
-- - 301-auth-functions.sql (send_email_hook), 536-account-notices.sql, 600-scheduled-clean-up.sql
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (22);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

DELETE FROM private.account_notices;

-- The event Auth hands the hook for one kind of mail.
CREATE FUNCTION pg_temp.event (
  p_type text,
  p_user text,
  p_old_email text DEFAULT ''
) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_build_object(
    'user', jsonb_build_object('id', test_user_id(p_user), 'email', p_user || '@test.com'),
    'email_data', jsonb_build_object('email_action_type', p_type, 'old_email', p_old_email, 'token', 'secret-token')
  );
$fn$;

-- The newest notice of a user.
CREATE FUNCTION pg_temp.notice (p_user text) RETURNS uuid LANGUAGE sql AS $fn$
  SELECT n.id FROM private.account_notices n WHERE n.user_id = test_user_id(p_user) ORDER BY n.created_at DESC, n.id LIMIT 1;
$fn$;

-- The requests queued to the function since the mark.
CREATE TEMP TABLE q_base AS
SELECT
  coalesce(max(id), 0) AS id
FROM
  net.http_request_queue;

CREATE FUNCTION pg_temp.asked () RETURNS SETOF jsonb LANGUAGE sql AS $fn$
  SELECT convert_from(q.body, 'UTF8')::jsonb FROM net.http_request_queue q
  WHERE q.id > (SELECT b.id FROM q_base b) AND q.url LIKE '%/functions/v1/account-notice';
$fn$;

SELECT
  is (
    send_email_hook (
      pg_temp.event ('password_changed_notification', 'candidate_a')
    ),
    '{}'::jsonb,
    'ACCOUNT-NOTICES: the hook answers a notice with an empty object'
  );

SELECT
  results_eq (
    $$SELECT n.user_id, n.kind, n.old_email FROM private.account_notices n$$,
    $$SELECT test_user_id('candidate_a'), 'password_changed', NULL::text$$,
    'ACCOUNT-NOTICES: and queues it for the account'
  );

SELECT
  results_eq (
    'SELECT * FROM pg_temp.asked()',
    $$SELECT jsonb_build_object('notice_id', pg_temp.notice('candidate_a'))$$,
    'ACCOUNT-NOTICES: the one request to the function names the notice and nothing else'
  );

SELECT
  is (
    send_email_hook (pg_temp.event ('recovery', 'candidate_a')) || send_email_hook (
      '{"email_data": {"email_action_type": "password_changed_notification"}, "user": {"id": "not-an-id"}}'
    ),
    '{}'::jsonb,
    'ACCOUNT-NOTICES: the hook answers any other mail, and an event it cannot read, the same way'
  );

SELECT
  is (
    (
      SELECT
        count(*)::int
      FROM
        private.account_notices
    ),
    1,
    'ACCOUNT-NOTICES: and queues nothing for them'
  );

SELECT
  is (
    account_notice_claim (pg_temp.notice ('candidate_a')),
    jsonb_build_object(
      'state',
      'send',
      'kind',
      'password_changed',
      'recipient',
      'candidate_a@test.com',
      'locale',
      NULL,
      'project_id',
      test_id ('project_a')
    ),
    'ACCOUNT-NOTICES: a claim names the kind, the address and the one project of the account''s grants'
  );

SELECT
  is (
    account_notice_claim (pg_temp.notice ('candidate_a')),
    '{"state": "done"}'::jsonb,
    'ACCOUNT-NOTICES: a held notice is not handed out twice'
  );

SELECT
  account_notice_failed (pg_temp.notice ('candidate_a'));

SELECT
  is (
    account_notice_claim (pg_temp.notice ('candidate_a')) ->> 'state',
    'send',
    'ACCOUNT-NOTICES: a notice whose mail failed is handed out again'
  );

SELECT
  account_notice_sent (pg_temp.notice ('candidate_a'));

SELECT
  is (
    account_notice_claim (pg_temp.notice ('candidate_a')),
    '{"state": "done"}'::jsonb,
    'ACCOUNT-NOTICES: a mailed notice is done'
  );

SELECT
  is (
    account_notice_claim (gen_random_uuid()),
    '{"state": "done"}'::jsonb,
    'ACCOUNT-NOTICES: and so is an unknown one'
  );

-- A changed address is told to the address before the change.
UPDATE auth.users
SET
  raw_user_meta_data = '{"preferred_locale": "fi"}'
WHERE
  id = test_user_id ('admin_a');

SELECT
  send_email_hook (
    pg_temp.event (
      'email_changed_notification',
      'admin_a',
      ' Old@Test.com '
    )
  );

SELECT
  is (
    account_notice_claim (pg_temp.notice ('admin_a')) - 'project_id',
    '{"state": "send", "kind": "email_changed", "recipient": "old@test.com", "locale": "fi"}'::jsonb,
    'ACCOUNT-NOTICES: a changed address is told to the address before the change, in the account''s locale'
  );

SELECT
  account_notice_sent (pg_temp.notice ('admin_a'));

SELECT
  is (
    (
      SELECT
        n.old_email
      FROM
        private.account_notices n
      WHERE
        n.id = pg_temp.notice ('admin_a')
    ),
    NULL,
    'ACCOUNT-NOTICES: the old address is forgotten once the mail is sent'
  );

-- An account that is not of one project.
SELECT
  send_email_hook (
    pg_temp.event ('mfa_factor_enrolled_notification', 'super_admin')
  );

SELECT
  is (
    account_notice_claim (pg_temp.notice ('super_admin')) -> 'project_id',
    'null'::jsonb,
    'ACCOUNT-NOTICES: an account with a global grant is told as the deployment'
  );

INSERT INTO
  public.grants (user_id, scope, target_id, role)
VALUES
  (
    test_user_id ('admin_b'),
    'project',
    test_id ('project_a'),
    'editor'
  );

SELECT
  send_email_hook (
    pg_temp.event ('mfa_factor_unenrolled_notification', 'admin_b')
  );

SELECT
  is (
    account_notice_claim (pg_temp.notice ('admin_b')) -> 'project_id',
    'null'::jsonb,
    'ACCOUNT-NOTICES: and so is an account with grants in two projects'
  );

-- An account with no address to tell.
UPDATE auth.users
SET
  email_confirmed_at = NULL
WHERE
  id = test_user_id ('candidate_b');

SELECT
  send_email_hook (
    pg_temp.event ('password_changed_notification', 'candidate_b')
  );

SELECT
  is (
    account_notice_claim (pg_temp.notice ('candidate_b')),
    '{"state": "done"}'::jsonb,
    'ACCOUNT-NOTICES: an account without a confirmed address is not told'
  );

SELECT
  is (
    pg_temp.notice ('candidate_b'),
    NULL,
    'ACCOUNT-NOTICES: and its notice is forgotten'
  );

-- Ten notices an hour for one account.
SELECT
  send_email_hook (
    pg_temp.event ('password_changed_notification', 'organization_a')
  )
FROM
  generate_series(1, 12);

SELECT
  is (
    (
      SELECT
        count(*)::int
      FROM
        private.account_notices n
      WHERE
        n.user_id = test_user_id ('organization_a')
    ),
    10,
    'ACCOUNT-NOTICES: an account gets ten notices an hour at most'
  );

-- The job.
DELETE FROM private.account_notices;

INSERT INTO
  private.account_notices (
    id,
    user_id,
    kind,
    created_at,
    claimed_at,
    sent_at
  )
VALUES
  (
    'aaaaaaaa-0000-4000-8000-000000000001',
    test_user_id ('candidate_a'),
    'password_changed',
    now() - interval '25 hours',
    NULL,
    NULL
  ),
  (
    'aaaaaaaa-0000-4000-8000-000000000002',
    test_user_id ('candidate_a'),
    'password_changed',
    now() - interval '3 minutes',
    NULL,
    NULL
  ),
  (
    'aaaaaaaa-0000-4000-8000-000000000003',
    test_user_id ('candidate_a'),
    'password_changed',
    now() - interval '1 minute',
    NULL,
    NULL
  ),
  (
    'aaaaaaaa-0000-4000-8000-000000000004',
    test_user_id ('candidate_a'),
    'password_changed',
    now() - interval '5 minutes',
    now() - interval '4 minutes',
    NULL
  ),
  (
    'aaaaaaaa-0000-4000-8000-000000000005',
    test_user_id ('candidate_a'),
    'password_changed',
    now() - interval '1 hour',
    now() - interval '1 hour',
    now() - interval '1 hour'
  ),
  (
    'aaaaaaaa-0000-4000-8000-000000000006',
    test_user_id ('candidate_a'),
    'password_changed',
    now() - interval '1 hour',
    now() - interval '1 hour',
    NULL
  );

UPDATE q_base
SET
  id = (
    SELECT
      coalesce(max(id), 0)
    FROM
      net.http_request_queue
  );

SELECT
  private.ask_for_account_notices ();

SELECT
  results_eq (
    $$SELECT right(a ->> 'notice_id', 1) FROM pg_temp.asked() a ORDER BY 1$$,
    $$VALUES ('2'), ('6')$$,
    'ACCOUNT-NOTICES: the job asks again for a notice that is two minutes old, not mailed and held by no sender'
  );

SELECT
  is (
    (
      SELECT
        count(*)::int
      FROM
        private.account_notices
    ),
    5,
    'ACCOUNT-NOTICES: and forgets the notices older than a day'
  );

SELECT
  throws_ok (
    $$INSERT INTO private.account_notices (user_id, kind) VALUES (test_user_id('candidate_a'), 'recovery')$$,
    '23514',
    NULL,
    'ACCOUNT-NOTICES: a notice is of one of the four kinds'
  );

SELECT
  ok (
    NOT EXISTS (
      SELECT
      FROM
        unnest(ARRAY['anon', 'authenticated']) AS r (name),
        unnest(
          ARRAY[
            'public.account_notice_claim(uuid)',
            'public.account_notice_sent(uuid)',
            'public.account_notice_failed(uuid)',
            'private.account_notice_enqueue(uuid, text, text)',
            'private.ask_for_account_notices()'
          ]
        ) AS f (name)
      WHERE
        has_function_privilege(r.name, f.name, 'execute')
    )
    AND NOT has_function_privilege(
      'service_role',
      'private.account_notice_enqueue(uuid, text, text)',
      'execute'
    )
    AND has_function_privilege(
      'service_role',
      'public.account_notice_claim(uuid)',
      'execute'
    ),
    'ACCOUNT-NOTICES: the sender''s three calls are the service role''s alone, and no API role queues a notice'
  );

SELECT
  ok (
    NOT has_table_privilege(
      'service_role',
      'private.account_notices',
      'select'
    )
    AND NOT has_table_privilege(
      'authenticated',
      'private.account_notices',
      'select'
    ),
    'ACCOUNT-NOTICES: no API role reads the notices'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
