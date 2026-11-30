-- 60-feedback-rate-limit-expiry.test.sql: a feedback rate-limit row lives only until its window has passed
--
-- `check_feedback_rate_limit` keeps one row per client address in `private.feedback_rate_limits`. After upserting the caller's own row it deletes every other address's row whose five-minute window has passed, so an address is kept no longer than the next feedback insert after its window ends. A row still inside its window is kept, so the limit keeps counting, and the caller's own expired row is reset to a new window rather than deleted.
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
  plan (6);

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

SELECT
  *
FROM
  finish ();

ROLLBACK;
