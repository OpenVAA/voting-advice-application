-- 35a-feedback-shape.test.sql: the bounds on a new feedback row
--
-- Asserts what the `enforce_feedback_shape` trigger does on insert: a rating outside 1 to 5 refused with 23514; a description over 4,000, a url over 256 and a user agent over 512 characters refused with 22023; a client date more than a day off stored as the time of the insert, and one within a day stored as sent. An update of a stored row is not judged, so a stored row is never rewritten.
--
-- Every assertion's description begins with `FEEDBACK-SHAPE: `. The feedback rate limit takes five inserts per client address, so the inserts are spread over addresses of 198.51.100.0/24 (TEST-NET-2). The final ROLLBACK undoes every write.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, set_test_user, reset_role)
-- - 107-feedback.sql (public.feedback, enforce_feedback_shape)
-- - 109-deployment-settings.sql (behind_cloudflare)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (13);

SELECT
  create_test_data ();

UPDATE private.deployment_settings
SET
  behind_cloudflare = false;

-- The request's headers as PostgREST sets them, with one gateway-appended client address.
CREATE FUNCTION pg_temp.client (p_address text) RETURNS void LANGUAGE sql AS $fn$
  SELECT set_config('request.headers', json_build_object('x-forwarded-for', p_address)::text, true);
$fn$;

SELECT
  set_test_user ('anon');

SELECT
  pg_temp.client ('198.51.100.211');

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.feedback (project_id, rating) VALUES (%L, 0)$$,
      test_id ('project_a')
    ),
    '23514',
    NULL,
    'FEEDBACK-SHAPE: a rating of 0 is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.feedback (project_id, rating) VALUES (%L, 6)$$,
      test_id ('project_a')
    ),
    '23514',
    NULL,
    'FEEDBACK-SHAPE: a rating of 6 is refused'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO public.feedback (project_id, rating) VALUES (%L, 5)$$,
      test_id ('project_a')
    ),
    'FEEDBACK-SHAPE: a rating of 5 is stored'
  );

SELECT
  pg_temp.client ('198.51.100.212');

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.feedback (project_id, description) VALUES (%L, repeat('d', 4001))$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'FEEDBACK-SHAPE: a description of 4,001 characters is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.feedback (project_id, rating, url) VALUES (%L, 4, repeat('u', 257))$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'FEEDBACK-SHAPE: a url of 257 characters is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.feedback (project_id, rating, user_agent) VALUES (%L, 4, repeat('a', 513))$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'FEEDBACK-SHAPE: a user agent of 513 characters is refused'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO public.feedback (project_id, description, date) VALUES (%L, 'Date probe ahead', now() + interval '2 days')$$,
      test_id ('project_a')
    ),
    'FEEDBACK-SHAPE: a client date two days ahead is stored'
  );

SELECT
  pg_temp.client ('198.51.100.213');

SELECT
  lives_ok (
    format(
      $$INSERT INTO public.feedback (project_id, description, date) VALUES (%L, 'Date probe near', now() - interval '1 hour')$$,
      test_id ('project_a')
    ),
    'FEEDBACK-SHAPE: a client date an hour back is stored'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO public.feedback (project_id, description) VALUES (%L, 'Description only')$$,
      test_id ('project_a')
    ),
    'FEEDBACK-SHAPE: a row with a description and no rating is stored'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        date
      FROM
        public.feedback
      WHERE
        description = 'Date probe ahead'
    ),
    now(),
    'FEEDBACK-SHAPE: a client date more than a day off is stored as the time of the insert'
  );

SELECT
  is (
    (
      SELECT
        date
      FROM
        public.feedback
      WHERE
        description = 'Date probe near'
    ),
    now() - interval '1 hour',
    'FEEDBACK-SHAPE: a client date within a day is stored as sent'
  );

UPDATE public.feedback
SET
  date = now() - interval '10 days'
WHERE
  description = 'Date probe near';

SELECT
  is (
    (
      SELECT
        date
      FROM
        public.feedback
      WHERE
        description = 'Date probe near'
    ),
    now() - interval '10 days',
    'FEEDBACK-SHAPE: an update of a stored row keeps the date it writes, which an insert would have replaced'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.feedback
      WHERE
        project_id = test_id ('project_a')
        AND rating = 5
        AND description IS NULL
    ),
    1::bigint,
    'FEEDBACK-SHAPE: the rating-only row is stored'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
