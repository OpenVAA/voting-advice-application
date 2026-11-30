-- 60-feedback-rate-limit-expiry.test.sql: a feedback rate-limit row lives only until its window has passed
--
-- `check_feedback_rate_limit` keeps one row per client address in `private.feedback_rate_limits`. After upserting the caller's own row it deletes every other address's row whose five-minute window has passed. A row still inside its window is kept, so the limit keeps counting, and the caller's own expired row is reset to a new window rather than deleted.
--
-- Independently of feedback traffic, the pg_cron job `purge-expired-feedback-rate-limits` runs `private.purge_expired_feedback_rate_limits` every five minutes, which deletes every expired row and keeps the rows inside their window, so an address outlives its last window by at most one run interval. No API role may execute the purge.
--
-- `now()` is frozen in the transaction, so window ages are set as explicit offsets from it. Every address is in 198.51.100.0/24 (TEST-NET-2), and the rows in that range are deleted first, so leftover local state cannot decide an assertion. The final ROLLBACK undoes every change.
--
-- Depends on: 00-helpers.test.sql (set_test_user, reset_role, create_test_data, test_id).
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files in same session
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (11);

SELECT
  create_test_data ();

SELECT
  reset_role ();

DELETE FROM private.feedback_rate_limits
WHERE
  ip_address LIKE '198.51.100.%';

UPDATE private.deployment_settings
SET
  behind_cloudflare = false;

INSERT INTO
  private.feedback_rate_limits (ip_address, count, window_start)
VALUES
  ('198.51.100.7', 3, now() - interval '6 minutes'),
  ('198.51.100.9', 2, now() - interval '4 minutes');

SELECT
  set_test_user ('anon');

SELECT
  set_config(
    'request.headers',
    '{"x-forwarded-for":"198.51.100.8"}',
    true
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO feedback (project_id, rating) VALUES (%L, 1)$$,
      test_id ('project_a')
    ),
    'an insert from 198.51.100.8 succeeds'
  );

SELECT
  reset_role ();

SELECT
  ok (
    NOT EXISTS (
      SELECT
        1
      FROM
        private.feedback_rate_limits
      WHERE
        ip_address = '198.51.100.7'
    ),
    'a row whose window has passed is deleted by the next insert from another address'
  );

SELECT
  is (
    (
      SELECT
        count
      FROM
        private.feedback_rate_limits
      WHERE
        ip_address = '198.51.100.8'
    ),
    1,
    'the inserting address has its own row'
  );

SELECT
  is (
    (
      SELECT
        count
      FROM
        private.feedback_rate_limits
      WHERE
        ip_address = '198.51.100.9'
    ),
    2,
    'a row still inside its window is kept with its count'
  );

-- The inserting address's own expired row is reset, not deleted
UPDATE private.feedback_rate_limits
SET
  count = 5,
  window_start = now() - interval '6 minutes'
WHERE
  ip_address = '198.51.100.8';

SELECT
  set_test_user ('anon');

SELECT
  set_config(
    'request.headers',
    '{"x-forwarded-for":"198.51.100.8"}',
    true
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO feedback (project_id, rating) VALUES (%L, 2)$$,
      test_id ('project_a')
    ),
    'an insert from an address whose own window has passed succeeds'
  );

SELECT
  reset_role ();

SELECT
  ok (
    EXISTS (
      SELECT
        1
      FROM
        private.feedback_rate_limits
      WHERE
        ip_address = '198.51.100.8'
        AND count = 1
        AND window_start = now()
    ),
    'the inserting address''s own expired row is reset to a new window with count 1'
  );

-- The scheduled purge, with no feedback insert
INSERT INTO
  private.feedback_rate_limits (ip_address, count, window_start)
VALUES
  ('198.51.100.20', 4, now() - interval '5 minutes'),
  ('198.51.100.21', 1, now() - interval '1 minute');

SELECT
  is (
    (
      SELECT
        schedule || ' ' || command
      FROM
        cron.job
      WHERE
        jobname = 'purge-expired-feedback-rate-limits'
    ),
    '*/5 * * * * SELECT private.purge_expired_feedback_rate_limits()',
    'a pg_cron job runs the purge every five minutes'
  );

SELECT
  cmp_ok (
    private.purge_expired_feedback_rate_limits (),
    '>=',
    1,
    'the purge reports the expired rows it deleted'
  );

SELECT
  ok (
    NOT EXISTS (
      SELECT
        1
      FROM
        private.feedback_rate_limits
      WHERE
        window_start + interval '5 minutes' <= now()
    ),
    'after the purge no row whose window has passed is left'
  );

SELECT
  is (
    (
      SELECT
        array_agg(
          ip_address
          ORDER BY
            ip_address
        )
      FROM
        private.feedback_rate_limits
      WHERE
        ip_address IN ('198.51.100.20', '198.51.100.21')
    ),
    ARRAY['198.51.100.21']::text[],
    'the purge keeps a row inside its window'
  );

SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    'SELECT private.purge_expired_feedback_rate_limits()',
    '42501',
    NULL,
    'the anon role may not run the purge'
  );

SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
