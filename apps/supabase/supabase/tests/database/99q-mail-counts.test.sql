-- 99q-mail-counts.test.sql: the mails counted by project, day and kind
--
-- Every assertion's description begins with `MAIL-COUNTS: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id)
-- - 525-mail-counts.sql
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (7);

SELECT
  create_test_data ();

CREATE FUNCTION pg_temp.counts (p_project uuid) RETURNS text[] LANGUAGE sql AS $fn$
  SELECT array_agg(format('%s %s %s', c.mail, c.sent, c.failed) ORDER BY c.mail)
  FROM private.mail_counts c
  WHERE c.project_id IS NOT DISTINCT FROM p_project AND c.day = (now() AT TIME ZONE 'UTC')::date;
$fn$;

SELECT
  count_mail (test_id ('project_a'), 'mass', TRUE),
  count_mail (test_id ('project_a'), 'mass', TRUE),
  count_mail (test_id ('project_a'), 'mass', FALSE),
  count_mail (test_id ('project_a'), 'signIn', TRUE),
  count_mail (test_id ('project_b'), 'signIn', FALSE),
  count_mail (NULL, 'adminAppRecovery', TRUE),
  count_mail (NULL, 'adminAppRecovery', TRUE);

SELECT
  is (
    pg_temp.counts (test_id ('project_a')),
    ARRAY['mass 2 1', 'signIn 1 0'],
    'MAIL-COUNTS: sent and failed mails add up by kind'
  );

SELECT
  is (
    pg_temp.counts (test_id ('project_b')),
    ARRAY['signIn 0 1'],
    'MAIL-COUNTS: another project has its own counts'
  );

SELECT
  is (
    pg_temp.counts (NULL),
    ARRAY['adminAppRecovery 2 0'],
    'MAIL-COUNTS: the mails of the deployment add up in one row with no project'
  );

SELECT
  throws_ok (
    $$SELECT count_mail (NULL, 'someone@example.org', TRUE)$$,
    '23514',
    NULL,
    'MAIL-COUNTS: an address is not a kind of mail'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'public.count_mail(uuid, text, boolean)',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'authenticated',
      'public.count_mail(uuid, text, boolean)',
      'EXECUTE'
    ),
    'MAIL-COUNTS: no visitor and no signed-in user can count'
  );

SELECT
  ok (
    has_function_privilege(
      'service_role',
      'public.count_mail(uuid, text, boolean)',
      'EXECUTE'
    ),
    'MAIL-COUNTS: the functions can count'
  );

DELETE FROM public.projects
WHERE
  id = test_id ('project_b');

SELECT
  is (
    pg_temp.counts (test_id ('project_b')),
    NULL,
    'MAIL-COUNTS: a deleted project leaves no counts'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
