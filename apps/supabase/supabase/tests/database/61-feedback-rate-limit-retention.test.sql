-- 61-feedback-rate-limit-retention.test.sql: the feedback rate limit keeps an address no longer than its window and the next feedback
--
-- `check_feedback_rate_limit` keeps one row per client address in `private.feedback_rate_limits`: the address, a count and the start of its five-minute window. After its own upsert, each feedback insert deletes the rows of the other addresses whose window has ended, skipping rows another transaction has locked. Its own row is reset to a new window instead, and a row whose window is still running stays as it was.
--
-- The rows of other addresses are planted directly in 203.0.113.0/24 (TEST-NET-3), which no other pgTAP file uses, and the inserts key on the last `x-forwarded-for` hop with `behind_cloudflare` false. `now()` is frozen inside the transaction, so a planted `window_start` decides whether a window has ended. The final ROLLBACK undoes every write and settings change.
--
-- The limit itself, five inserts per five minutes per address, and the function's security mode, search path and revoked EXECUTE are pinned too.
--
-- Depends on: 00-helpers.test.sql (set_test_user, reset_role, create_test_data, test_id).
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files in same session
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (14);

SELECT
  create_test_data ();

-- =====================================================================
-- 1. A feedback insert deletes the other addresses' ended windows and leaves a running one
-- =====================================================================
SELECT
  reset_role ();

DELETE FROM private.feedback_rate_limits
WHERE
  ip_address LIKE '203.0.113.%';

UPDATE private.deployment_settings
SET
  behind_cloudflare = false;

INSERT INTO
  private.feedback_rate_limits (ip_address, count, window_start)
VALUES
  ('203.0.113.1', 3, now() - interval '5 minutes'),
  ('203.0.113.2', 5, now() - interval '1 hour'),
  (
    '203.0.113.3',
    2,
    now() - interval '4 minutes 59 seconds'
  );

SELECT
  set_test_user ('anon');

SELECT
  set_config(
    'request.headers',
    '{"x-forwarded-for":"203.0.113.10"}',
    true
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO feedback (project_id, rating) VALUES (%L, 1)$$,
      test_id ('project_a')
    ),
    'retention: a first insert from 203.0.113.10 succeeds'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        private.feedback_rate_limits
      WHERE
        ip_address = '203.0.113.1'
    ),
    0,
    'retention: another address whose window ended exactly five minutes ago is deleted'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        private.feedback_rate_limits
      WHERE
        ip_address = '203.0.113.2'
    ),
    0,
    'retention: another address whose window ended an hour ago is deleted'
  );

SELECT
  is (
    (
      SELECT
        count::text || ' ' || (
          window_start = now() - interval '4 minutes 59 seconds'
        )::text
      FROM
        private.feedback_rate_limits
      WHERE
        ip_address = '203.0.113.3'
    ),
    '2 true',
    'retention: another address whose window is still running stays, its count and window unchanged'
  );

SELECT
  is (
    (
      SELECT
        count
      FROM
        private.feedback_rate_limits
      WHERE
        ip_address = '203.0.113.10'
    ),
    1,
    'retention: the sending address holds a row with count 1 after its first insert'
  );

-- =====================================================================
-- 2. The sending address's own ended window is reset, not deleted
-- =====================================================================
INSERT INTO
  private.feedback_rate_limits (ip_address, count, window_start)
VALUES
  ('203.0.113.4', 5, now() - interval '10 minutes');

SELECT
  set_test_user ('anon');

SELECT
  set_config(
    'request.headers',
    '{"x-forwarded-for":"203.0.113.4"}',
    true
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO feedback (project_id, rating) VALUES (%L, 2)$$,
      test_id ('project_a')
    ),
    'retention: an insert from an address whose own window ended succeeds'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count::text || ' ' || (window_start = now())::text
      FROM
        private.feedback_rate_limits
      WHERE
        ip_address = '203.0.113.4'
    ),
    '1 true',
    'retention: the sending address''s own ended window is reset to count 1 and a new window'
  );

-- =====================================================================
-- 3. The limit is unchanged: five inserts per window, the sixth refused
-- =====================================================================
SELECT
  set_test_user ('anon');

SELECT
  set_config(
    'request.headers',
    '{"x-forwarded-for":"203.0.113.10"}',
    true
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO feedback (project_id, rating) SELECT %L, 3 FROM generate_series(1, 4)$$,
      test_id ('project_a')
    ),
    'limit: the second to fifth inserts from 203.0.113.10 in one window succeed'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count
      FROM
        private.feedback_rate_limits
      WHERE
        ip_address = '203.0.113.10'
    ),
    5,
    'limit: the address has counted five inserts in its window'
  );

SELECT
  set_test_user ('anon');

SELECT
  set_config(
    'request.headers',
    '{"x-forwarded-for":"203.0.113.10"}',
    true
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO feedback (project_id, rating) VALUES (%L, 4)$$,
      test_id ('project_a')
    ),
    'P0001',
    'Rate limit exceeded. Please try again later.',
    'limit: a sixth insert from the same address in one window is refused'
  );

SELECT
  reset_role ();

-- =====================================================================
-- 4. The function's hardening
-- =====================================================================
SELECT
  ok (
    (
      SELECT
        p.prosecdef
      FROM
        pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE
        n.nspname = 'public'
        AND p.proname = 'check_feedback_rate_limit'
    ),
    'hardening: check_feedback_rate_limit is SECURITY DEFINER'
  );

SELECT
  is (
    (
      SELECT
        p.proconfig
      FROM
        pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE
        n.nspname = 'public'
        AND p.proname = 'check_feedback_rate_limit'
    ),
    ARRAY['search_path=""']::text[],
    'hardening: check_feedback_rate_limit sets an empty search_path'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'public.check_feedback_rate_limit()',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'authenticated',
      'public.check_feedback_rate_limit()',
      'EXECUTE'
    ),
    'hardening: neither anon nor authenticated holds EXECUTE on check_feedback_rate_limit'
  );

SELECT
  ok (
    (
      SELECT
        p.prosrc ~ 'FOR UPDATE SKIP LOCKED'
      FROM
        pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE
        n.nspname = 'public'
        AND p.proname = 'check_feedback_rate_limit'
    ),
    'concurrency: the delete skips rows another transaction has locked, so concurrent senders never wait on each other''s rows'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
