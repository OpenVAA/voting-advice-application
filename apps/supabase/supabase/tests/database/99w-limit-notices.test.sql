-- 99w-limit-notices.test.sql: the notices that warn a project's admins before a limit is used up
--
-- Every assertion's description begins with `LIMIT-NOTICES: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id)
-- - 114-entitlements.sql, 530-limit-notices.sql, 600-scheduled-clean-up.sql
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (17);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- Gives project A these limits as they are.
CREATE FUNCTION pg_temp.limit_a (p_limits jsonb) RETURNS void LANGUAGE sql AS $fn$
  INSERT INTO private.project_entitlements (project_id, plan_key, plan_name, limits)
  VALUES (test_id('project_a'), 'small', 'Small', p_limits)
  ON CONFLICT (project_id) DO UPDATE SET limits = EXCLUDED.limits;
$fn$;

-- Lets project A have used this much of a counted limit.
CREATE FUNCTION pg_temp.use_a (
  p_key text,
  p_used bigint,
  p_since timestamptz DEFAULT now()
) RETURNS void LANGUAGE sql AS $fn$
  INSERT INTO private.project_usage (project_id, key, used, since) VALUES (test_id('project_a'), p_key, p_used, p_since)
  ON CONFLICT (project_id, key) DO UPDATE SET used = EXCLUDED.used, since = EXCLUDED.since;
  SELECT private.set_closing_times(test_id('project_a'));
$fn$;

-- What is due for project A, as `key:percent`.
CREATE FUNCTION pg_temp.due_a () RETURNS text[] LANGUAGE sql AS $fn$
  SELECT COALESCE(array_agg(d.key || ':' || d.percent ORDER BY d.key), '{}') FROM private.limit_notices_due(test_id('project_a')) d;
$fn$;

SELECT
  is (
    limit_notice_claim (test_id ('project_a')),
    '{"state": "done"}'::jsonb,
    'LIMIT-NOTICES: a project without a plan has nothing to be told'
  );

SELECT
  pg_temp.limit_a (
    '{"voter_sessions": 100, "daily_mails": 0, "protected_days": 0}'
  );

SELECT
  pg_temp.use_a ('voter_sessions', 79);

SELECT
  is (
    pg_temp.due_a (),
    '{}',
    'LIMIT-NOTICES: 79 percent is not told of, nor a limit that is set and not counted, nor the mails of a day'
  );

SELECT
  is (
    limit_notice_claim (test_id ('project_a')),
    jsonb_build_object(
      'state',
      'done',
      'project_id',
      test_id ('project_a')
    ),
    'LIMIT-NOTICES: with nothing due the claim names the project and nothing else'
  );

SELECT
  pg_temp.use_a ('voter_sessions', 80);

SELECT
  is (
    pg_temp.due_a (),
    '{voter_sessions:80}',
    'LIMIT-NOTICES: 80 percent is told of'
  );

UPDATE auth.users
SET
  email_confirmed_at = NULL;

SELECT
  is (
    limit_notice_claim (test_id ('project_a')) ->> 'state',
    'no-recipient',
    'LIMIT-NOTICES: an address that is not confirmed is not mailed'
  );

SELECT
  is (
    pg_temp.due_a (),
    '{voter_sessions:80}',
    'LIMIT-NOTICES: and the notice stays due'
  );

UPDATE auth.users
SET
  email_confirmed_at = now();

SELECT
  is (
    limit_notice_claim (test_id ('project_a')),
    jsonb_build_object(
      'state',
      'send',
      'project_id',
      test_id ('project_a'),
      'recipients',
      (
        SELECT
          jsonb_agg(
            lower(u.email)
            ORDER BY
              lower(u.email)
          )
        FROM
          auth.users u
        WHERE
          u.id IN (
            test_user_id ('admin_a'),
            test_user_id ('account_admin_a')
          )
      ),
      'limits',
      '[{"key": "voter_sessions", "max": 100, "used": 80, "percent": 80, "closes_at": null}]'::jsonb
    ),
    'LIMIT-NOTICES: the claim hands over what is due and the admins of the project and of its account, and no one else'
  );

SELECT
  is (
    limit_notice_claim (test_id ('project_a')) ->> 'state',
    'done',
    'LIMIT-NOTICES: a claimed notice is not claimed again'
  );

SELECT
  limit_notice_failed (test_id ('project_a'));

SELECT
  is (
    pg_temp.due_a (),
    '{voter_sessions:80}',
    'LIMIT-NOTICES: a notice no mail went out for is due again'
  );

SELECT
  limit_notice_claim (test_id ('project_a'));

SELECT
  limit_notice_sent (test_id ('project_a'));

SELECT
  limit_notice_failed (test_id ('project_a'));

SELECT
  pg_temp.use_a ('voter_sessions', 94);

SELECT
  is (
    pg_temp.due_a (),
    '{}',
    'LIMIT-NOTICES: a sent notice is sent once'
  );

SELECT
  pg_temp.use_a ('voter_sessions', 120);

SELECT
  is (
    pg_temp.due_a (),
    '{voter_sessions:100}',
    'LIMIT-NOTICES: of the steps passed since, only the highest is told of'
  );

SELECT
  pg_temp.limit_a (
    '{"voter_sessions": 140, "voter_days": 10, "protected_days": 0}'
  );

SELECT
  pg_temp.use_a (
    'voter_days',
    0,
    now() - interval '7 days 23 hours'
  );

SELECT
  is (
    pg_temp.due_a (),
    '{voter_sessions:80}',
    'LIMIT-NOTICES: a changed limit is told of again, and the days of an app count by the time that has passed'
  );

SELECT
  pg_temp.use_a ('voter_days', 0, now() - interval '8 days');

SELECT
  is (
    (
      SELECT
        d.closes_at
      FROM
        private.limit_notices_due (test_id ('project_a')) d
      WHERE
        d.key = 'voter_days'
        AND d.percent = 80
    ),
    now() + interval '2 days',
    'LIMIT-NOTICES: 8 of 10 days are told of, with the time the app closes'
  );

SELECT
  pg_temp.use_a (
    'voter_days',
    0,
    now() - interval '9 days 23 hours'
  );

SELECT
  ok (
    'voter_days:95' = ANY (pg_temp.due_a ()),
    'LIMIT-NOTICES: an app is not said to be closed on its last day'
  );

-- The daily job asks about the active projects with something to say.
UPDATE public.storage_config
SET
  value = 'http://127.0.0.1:9'
WHERE
  key = 'supabase_url';

DELETE FROM net.http_request_queue;

SELECT
  private.ask_for_limit_notices ();

SELECT
  results_eq (
    $$SELECT q.url, convert_from(q.body, 'UTF8')::jsonb FROM net.http_request_queue q$$,
    $$SELECT 'http://127.0.0.1:9/functions/v1/limit-notify', jsonb_build_object('project_id', test_id('project_a'))$$,
    'LIMIT-NOTICES: the job asks for the notices of project A alone, by its id alone'
  );

DELETE FROM net.http_request_queue;

UPDATE public.projects
SET
  status = 'suspended'
WHERE
  id = test_id ('project_a');

SELECT
  private.ask_for_limit_notices ();

SELECT
  is_empty (
    'SELECT 1 FROM net.http_request_queue',
    'LIMIT-NOTICES: and not for a suspended project'
  );

SELECT
  ok (
    NOT EXISTS (
      SELECT
      FROM
        unnest(ARRAY['anon', 'authenticated']) AS r (name)
        CROSS JOIN unnest(
          ARRAY[
            'public.limit_notice_claim(uuid)',
            'public.limit_notice_sent(uuid)',
            'public.limit_notice_failed(uuid)',
            'private.limit_notice_recipients(uuid)'
          ]
        ) AS f (signature)
      WHERE
        has_function_privilege(r.name, f.signature, 'execute')
    ),
    'LIMIT-NOTICES: no visitor and no user reaches an address'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
