-- 99zq-project-step-marks.test.sql: the steps of getting started that are marked as done, by an administrator or by the application
--
-- Section 1 asserts the shape: `public.projects.getting_started_done` is NOT NULL with an empty default, takes at most 32 well-formed names and refuses anything else with 23514, and no API role writes it through the table.
--
-- Section 2 asserts the writer, `public.mark_getting_started_step`: a project admin and a project editor mark and unmark a step, a second mark of the same step adds nothing, an unmark of a step that is not marked changes nothing, a candidate's editor and anon are refused with 42501, a NULL argument and a malformed name are 22023.
--
-- Every assertion's description begins with `MARKS: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, test_seed_fixture_grants, test_create_user, set_test_user, reset_role)
-- - 100-tenancy.sql (public.projects.getting_started_done)
-- - 512-project-settings-rpcs.sql (mark_getting_started_step)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (17);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- =====================================================================
-- Section 1: the column
-- =====================================================================
SELECT
  col_not_null (
    'public',
    'projects',
    'getting_started_done',
    'MARKS: the list is never NULL'
  );

SELECT
  is (
    (
      SELECT
        p.getting_started_done
      FROM
        public.projects p
      WHERE
        p.id = test_id ('project_a')
    ),
    '{}'::text[],
    'MARKS: a project starts with no step marked'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE public.projects SET getting_started_done = '{Bad name}' WHERE id = %L$$,
      test_id ('project_a')
    ),
    '23514',
    NULL,
    'MARKS: a malformed name is refused by the table'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE public.projects SET getting_started_done = ARRAY(SELECT 'step' || n FROM generate_series(1, 33) n) WHERE id = %L$$,
      test_id ('project_a')
    ),
    '23514',
    NULL,
    'MARKS: more than 32 names are refused by the table'
  );

SELECT
  ok (
    NOT has_column_privilege(
      'authenticated',
      'public.projects',
      'getting_started_done',
      'UPDATE'
    )
    AND NOT has_column_privilege(
      'authenticated',
      'public.projects',
      'getting_started_done',
      'INSERT'
    ),
    'MARKS: authenticated writes the list neither by UPDATE nor in a new row'
  );

-- =====================================================================
-- Section 2: mark_getting_started_step
-- =====================================================================
SELECT
  test_create_user (
    'cccccccc-cccc-cccc-cccc-000000000891',
    'marks_editor_a@test.com'
  );

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    'cccccccc-cccc-cccc-cccc-000000000891',
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.mark_getting_started_step(%L, 'look', true)$$,
      test_id ('project_a')
    ),
    'MARKS: a project admin marks a step'
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.mark_getting_started_step(%L, 'look', true)$$,
      test_id ('project_a')
    ),
    'MARKS: a second mark of the same step is accepted'
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.mark_getting_started_step(%L, 'try', true)$$,
      test_id ('project_a')
    ),
    'MARKS: a project admin marks another step'
  );

SELECT
  is (
    (
      SELECT
        p.getting_started_done
      FROM
        public.projects p
      WHERE
        p.id = test_id ('project_a')
    ),
    '{look,try}'::text[],
    'MARKS: each marked step is listed once, in the order marked'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.mark_getting_started_step(%L, 'Bad name', true)$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'MARKS: a malformed name is 22023'
  );

SELECT
  throws_ok (
    $$SELECT public.mark_getting_started_step(NULL, 'look', true)$$,
    '22023',
    NULL,
    'MARKS: a NULL project is 22023'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.mark_getting_started_step(%L, 'look', NULL)$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'MARKS: a NULL state is 22023'
  );

SELECT
  reset_role ();

SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-000000000891'
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.mark_getting_started_step(%L, 'look', false)$$,
      test_id ('project_a')
    ),
    'MARKS: a project editor unmarks a step'
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.mark_getting_started_step(%L, 'open', false)$$,
      test_id ('project_a')
    ),
    'MARKS: an unmark of a step that is not marked is accepted'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        p.getting_started_done
      FROM
        public.projects p
      WHERE
        p.id = test_id ('project_a')
    ),
    '{try}'::text[],
    'MARKS: the unmarked step is gone and the other stays'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.mark_getting_started_step(%L, 'look', true)$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'MARKS: a candidate''s editor is refused'
  );

SELECT
  reset_role ();

SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    format(
      $$SELECT public.mark_getting_started_step(%L, 'look', true)$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'MARKS: anon is refused'
  );

SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
