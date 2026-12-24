-- 79-admin-job-store.test.sql: public.admin_jobs as the job store -- one live job per feature, the heartbeat, the stale rule and the UPDATE policy
--
-- A live row is one whose end_status is `running` or `aborting`. The Admin App inserts a job's row as `running`, the task running it updates its progress and messages, an abort request sets `aborting` and the task's last write sets the end status. This file asserts the four rules that make the table a store several frontend tasks can share:
--   - the unique index `idx_admin_jobs_one_live_job_per_feature` admits one live row per project and feature, and no finished row counts against it;
--   - `admin_jobs_heartbeat` moves `heartbeat_at` on an update that leaves a live row's end_status as it was, and not on the abort request that changes it;
--   - `admin_update_admin_jobs` lets a holder of `project.edit_questions` update the project's live rows, and nobody update a finished row or reach another project;
--   - `fail_stale_admin_jobs` sets a live row whose heartbeat is more than 30 seconds old to `failed`, under the caller's row-level security, and inserting a live row first applies it to the row's project.
--
-- `now()` is the transaction's start time for the whole file, so a heartbeat is made stale by setting it an hour back as `postgres`, never by waiting.
--
-- Synthetic rows use the `79797979-` id range, which no fixture, seed or sibling test file uses.
--
-- Depends on: 00-helpers.test.sql (set_test_user, reset_role, create_test_data, test_id, test_user_id, test_user_grants).
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files in same session
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (23);

SELECT
  create_test_data ();

-- An UPDATE refused by a USING clause affects zero rows silently rather than raising, so the may-not half of each policy pair is read off the row count. SECURITY INVOKER (the default), so the statement runs as the caller and row-level security applies.
CREATE OR REPLACE FUNCTION t79_affected (p_sql text) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
  n integer;
BEGIN
  EXECUTE p_sql;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;

-- =====================================================================
-- Section 1: the columns and the index
-- =====================================================================
SELECT
  has_column (
    'public',
    'admin_jobs',
    'progress',
    'admin_jobs has a progress column'
  );

SELECT
  has_column (
    'public',
    'admin_jobs',
    'heartbeat_at',
    'admin_jobs has a heartbeat_at column'
  );

SELECT
  is (
    (
      SELECT
        indisunique
        AND pg_get_expr(indpred, indrelid) LIKE '%running%aborting%'
      FROM
        pg_index
      WHERE
        indexrelid = 'public.idx_admin_jobs_one_live_job_per_feature'::regclass
    ),
    true,
    'idx_admin_jobs_one_live_job_per_feature is unique over the live rows'
  );

-- =====================================================================
-- Section 2: one live job per project and feature
-- =====================================================================
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO admin_jobs (id, project_id, job_id, job_type, author, end_status) VALUES ('%s', '%s', 'job-79-1', 'ArgumentCondensation', 'admin_a@test.com', 'running')$$,
      '79797979-7979-7979-7979-000000000001',
      test_id ('project_a')
    ),
    'admin_a starts an ArgumentCondensation job in project A'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO admin_jobs (id, project_id, job_id, job_type, author, end_status) VALUES ('%s', '%s', 'job-79-2', 'ArgumentCondensation', 'admin_a@test.com', 'running')$$,
      '79797979-7979-7979-7979-000000000002',
      test_id ('project_a')
    ),
    '23505',
    NULL,
    'a second running ArgumentCondensation job in project A is refused by the index'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO admin_jobs (id, project_id, job_id, job_type, author, end_status) VALUES ('%s', '%s', 'job-79-3', 'QuestionInfoGeneration', 'admin_a@test.com', 'running')$$,
      '79797979-7979-7979-7979-000000000003',
      test_id ('project_a')
    ),
    'a job of the other feature runs beside it'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO admin_jobs (id, project_id, job_id, job_type, author, end_status) VALUES ('%s', '%s', 'job-79-4', 'ArgumentCondensation', 'admin_a@test.com', 'completed')$$,
      '79797979-7979-7979-7979-000000000004',
      test_id ('project_a')
    ),
    'a finished ArgumentCondensation row does not count against the index'
  );

SELECT
  is (
    t79_affected (
      format(
        $$UPDATE admin_jobs SET end_status = 'aborting' WHERE id = '%s'$$,
        '79797979-7979-7979-7979-000000000001'
      )
    ),
    1,
    'admin_a requests the abort of its running job'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO admin_jobs (id, project_id, job_id, job_type, author, end_status) VALUES ('%s', '%s', 'job-79-5', 'ArgumentCondensation', 'admin_a@test.com', 'running')$$,
      '79797979-7979-7979-7979-000000000005',
      test_id ('project_a')
    ),
    '23505',
    NULL,
    'an aborting job is still live: a new ArgumentCondensation job is refused until it ends'
  );

-- =====================================================================
-- Section 3: the heartbeat
-- =====================================================================
SELECT
  reset_role ();

UPDATE admin_jobs
SET
  heartbeat_at = now() - interval '1 hour'
WHERE
  id = '79797979-7979-7979-7979-000000000003';

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  is (
    t79_affected (
      format(
        $$UPDATE admin_jobs SET progress = 0.5, messages = '[{"type":"info","message":"Halfway","timestamp":"2026-01-01T00:00:00.000Z"}]'::jsonb WHERE id = '%s'$$,
        '79797979-7979-7979-7979-000000000003'
      )
    ),
    1,
    'admin_a writes the progress and messages of its running job'
  );

SELECT
  is (
    (
      SELECT
        heartbeat_at
      FROM
        admin_jobs
      WHERE
        id = '79797979-7979-7979-7979-000000000003'
    ),
    now(),
    'that write moves heartbeat_at to now'
  );

SELECT
  reset_role ();

UPDATE admin_jobs
SET
  heartbeat_at = now() - interval '1 hour'
WHERE
  id = '79797979-7979-7979-7979-000000000003';

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

UPDATE admin_jobs
SET
  end_status = 'aborting'
WHERE
  id = '79797979-7979-7979-7979-000000000003';

SELECT
  is (
    (
      SELECT
        heartbeat_at
      FROM
        admin_jobs
      WHERE
        id = '79797979-7979-7979-7979-000000000003'
    ),
    now() - interval '1 hour',
    'an abort request is not a sign of life: it leaves heartbeat_at where it was'
  );

-- =====================================================================
-- Section 4: the UPDATE policy reaches the project's live rows only
-- =====================================================================
SELECT
  is (
    t79_affected (
      format(
        $$UPDATE admin_jobs SET progress = 1 WHERE id = '%s'$$,
        '79797979-7979-7979-7979-000000000004'
      )
    ),
    0,
    'admin_a CANNOT update a finished job record'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE admin_jobs SET project_id = '%s' WHERE id = '%s'$$,
      test_id ('project_b'),
      '79797979-7979-7979-7979-000000000001'
    ),
    '42501',
    NULL,
    'admin_a CANNOT move a live job into a project it does not administer'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  is (
    t79_affected (
      format(
        $$UPDATE admin_jobs SET end_status = 'aborted' WHERE id = '%s'$$,
        '79797979-7979-7979-7979-000000000001'
      )
    ),
    0,
    'candidate_a, an entity grantee of the same project, CANNOT update a live job'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_b'),
    test_user_grants ('admin_b')
  );

SELECT
  is (
    t79_affected (
      format(
        $$UPDATE admin_jobs SET end_status = 'aborted' WHERE id = '%s'$$,
        '79797979-7979-7979-7979-000000000001'
      )
    ),
    0,
    'admin_b, an admin of project B, CANNOT update a live job of project A'
  );

-- =====================================================================
-- Section 5: the stale rule
--
-- Job 3 is live (aborting) with a heartbeat an hour old; job 1 is live (aborting) with a fresh one.
-- =====================================================================
SELECT
  is (
    fail_stale_admin_jobs (test_id ('project_a')),
    0,
    'admin_b fails no job of project A: the function runs under the caller''s row-level security'
  );

SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    format(
      $$SELECT fail_stale_admin_jobs ('%s')$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'anon CANNOT execute fail_stale_admin_jobs'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  is (
    fail_stale_admin_jobs (test_id ('project_a')),
    1,
    'admin_a fails the one stale job of project A'
  );

SELECT
  is (
    (
      SELECT
        end_status || ' ' || (end_time = now() - interval '1 hour')::text
      FROM
        admin_jobs
      WHERE
        id = '79797979-7979-7979-7979-000000000003'
    ),
    'failed true',
    'the stale job reads as failed, ended at its last heartbeat'
  );

SELECT
  is (
    (
      SELECT
        end_status
      FROM
        admin_jobs
      WHERE
        id = '79797979-7979-7979-7979-000000000001'
    ),
    'aborting',
    'a live job with a fresh heartbeat is left as it is'
  );

SELECT
  reset_role ();

UPDATE admin_jobs
SET
  heartbeat_at = now() - interval '1 hour'
WHERE
  id = '79797979-7979-7979-7979-000000000001';

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO admin_jobs (id, project_id, job_id, job_type, author, end_status) VALUES ('%s', '%s', 'job-79-6', 'ArgumentCondensation', 'admin_a@test.com', 'running')$$,
      '79797979-7979-7979-7979-000000000006',
      test_id ('project_a')
    ),
    'a new ArgumentCondensation job starts while the feature''s only live row is stale'
  );

SELECT
  is (
    (
      SELECT
        end_status
      FROM
        admin_jobs
      WHERE
        id = '79797979-7979-7979-7979-000000000001'
    ),
    'failed',
    'starting it failed the stale row first, so the stopped task does not hold the feature'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
