-- 10-schema-migrations.test.sql: schema migration tests
--
-- Asserts:
-- - the customization JSONB column on app_settings
-- - the feedback table with its CHECK constraint, RLS and rate limiting
-- - the upsert_answers RPC (merge/overwrite modes, null stripping, RLS), for candidates and organizations
-- - the admin_jobs table with admin-only RLS
-- - the merge_question_custom_data RPC for question custom_data JSONB merge, and merge_question_custom_data_locale for one locale's entry
-- - jsonb_recursive_merge of empty objects
-- - the entity display-name columns, the entity_type labels and the absence of the role vocabulary and its predicates
-- - the nominations.election_round lower bound and the app_settings project cascade
--
-- Depends on: 00-helpers.test.sql (set_test_user, create_test_data, test_id, test_entity_version, etc.)
--
-- Assertions are not hand-numbered: pgTAP numbers its own output, and a hand-maintained index drifts whenever an assertion is inserted. Describe what an assertion proves; do not number it.
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files in same session
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (103);

-- Create test fixture data
SELECT
  create_test_data ();

-- =====================================================================
-- customization column on app_settings
-- =====================================================================
-- Column exists
SELECT
  has_column (
    'public',
    'app_settings',
    'customization',
    'app_settings has customization column'
  );

-- Column type is jsonb
SELECT
  col_type_is (
    'public',
    'app_settings',
    'customization',
    'jsonb',
    'customization column is jsonb type'
  );

-- Anon can SELECT customization from app_settings
SELECT
  set_test_user ('anon');

SELECT
  ok (
    (
      SELECT
        customization IS NOT NULL
      FROM
        app_settings
      WHERE
        id = test_id ('app_settings_a')
    ),
    'anon can SELECT customization from app_settings (not null after insert)'
  );

-- Admin can UPDATE customization on own project app_settings
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  lives_ok (
    format(
      $$UPDATE app_settings SET customization = '{"logo": {"path": "test.png"}}'::jsonb WHERE id = '%s'$$,
      test_id ('app_settings_a')
    ),
    'admin_a can UPDATE customization on own project app_settings'
  );

-- Verify the update took effect
SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        customization ->> 'logo'
      FROM
        app_settings
      WHERE
        id = test_id ('app_settings_a')
    ),
    '{"path": "test.png"}',
    'customization was actually updated by admin_a'
  );

-- Admin from project_b cannot UPDATE app_settings of project_a
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_b'),
    test_user_grants ('admin_b')
  );

SELECT
  lives_ok (
    format(
      $$UPDATE app_settings SET customization = '{"hacked": true}'::jsonb WHERE id = '%s'$$,
      test_id ('app_settings_a')
    ),
    'admin_b UPDATE on project_a app_settings does not raise error (but affects 0 rows)'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        customization ->> 'logo'
      FROM
        app_settings
      WHERE
        id = test_id ('app_settings_a')
    ),
    '{"path": "test.png"}',
    'app_settings_a customization unchanged after admin_b update attempt'
  );

-- =====================================================================
-- feedback table
-- =====================================================================
-- Table exists
SELECT
  has_table ('public', 'feedback', 'feedback table exists');

-- Column existence checks
SELECT
  has_column (
    'public',
    'feedback',
    'id',
    'feedback has id column'
  );

SELECT
  has_column (
    'public',
    'feedback',
    'project_id',
    'feedback has project_id column'
  );

SELECT
  has_column (
    'public',
    'feedback',
    'rating',
    'feedback has rating column'
  );

SELECT
  has_column (
    'public',
    'feedback',
    'description',
    'feedback has description column'
  );

SELECT
  has_column (
    'public',
    'feedback',
    'date',
    'feedback has date column'
  );

SELECT
  has_column (
    'public',
    'feedback',
    'url',
    'feedback has url column'
  );

SELECT
  has_column (
    'public',
    'feedback',
    'user_agent',
    'feedback has user_agent column'
  );

SELECT
  has_column (
    'public',
    'feedback',
    'created_at',
    'feedback has created_at column'
  );

-- Anon can INSERT feedback with rating only (description NULL)
SELECT
  set_test_user ('anon');

SELECT
  lives_ok (
    format(
      $$INSERT INTO feedback (project_id, rating, date, created_at) VALUES ('%s', 5, now(), now())$$,
      test_id ('project_a')
    ),
    'anon can INSERT feedback with rating only (description NULL)'
  );

-- Anon can INSERT feedback with description only (rating NULL)
SELECT
  lives_ok (
    format(
      $$INSERT INTO feedback (project_id, description, date, created_at) VALUES ('%s', 'Some feedback', now(), now())$$,
      test_id ('project_a')
    ),
    'anon can INSERT feedback with description only (rating NULL)'
  );

-- Anon INSERT with both rating AND description NULL throws CHECK violation
SELECT
  throws_ok (
    format(
      $$INSERT INTO feedback (project_id, date, created_at) VALUES ('%s', now(), now())$$,
      test_id ('project_a')
    ),
    '23514',
    NULL,
    'anon INSERT feedback with both rating and description NULL throws CHECK violation'
  );

-- Anon cannot SELECT feedback (0 rows returned, RLS silently hides)
SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        feedback
    )::integer,
    0,
    'anon cannot SELECT feedback (0 rows returned, RLS silently hides)'
  );

-- Anon cannot UPDATE feedback (no UPDATE policy -- silently affects 0 rows)
SELECT
  lives_ok (
    format(
      $$UPDATE feedback SET rating = 1 WHERE id = '%s'$$,
      test_id ('feedback_a')
    ),
    'anon UPDATE on feedback does not raise error (but affects 0 rows due to RLS)'
  );

-- Admin_a can SELECT feedback for project_a
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  ok (
    (
      SELECT
        count(*)
      FROM
        feedback
      WHERE
        project_id = test_id ('project_a')
    )::integer >= 1,
    'admin_a can SELECT feedback for project_a'
  );

-- Admin_b cannot SELECT feedback for project_a (cross-project isolation)
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_b'),
    test_user_grants ('admin_b')
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        feedback
      WHERE
        project_id = test_id ('project_a')
    )::integer,
    0,
    'admin_b cannot SELECT feedback for project_a (cross-project isolation)'
  );

-- Admin_a can DELETE feedback for project_a
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  lives_ok (
    format(
      $$DELETE FROM feedback WHERE id = '%s'$$,
      test_id ('feedback_a')
    ),
    'admin_a can DELETE feedback for project_a'
  );

-- Rate limiting: a 6th insert from the same IP raises an exception.
-- Reset to postgres to clear the rate limit counter, then switch to anon.
SELECT
  reset_role ();

-- Clean the rate limit counter for our test IP
DELETE FROM private.access_throttle
WHERE
  key = 'feedback:10.0.0.99';

-- Set request headers with a unique test IP
SELECT
  set_config(
    'request.headers',
    '{"x-forwarded-for": "10.0.0.99"}',
    true
  );

SELECT
  set_test_user ('anon');

-- Insert 5 feedback rows (within rate limit)
INSERT INTO
  feedback (project_id, rating, date, created_at)
VALUES
  (test_id ('project_a'), 1, now(), now());

INSERT INTO
  feedback (project_id, rating, date, created_at)
VALUES
  (test_id ('project_a'), 2, now(), now());

INSERT INTO
  feedback (project_id, rating, date, created_at)
VALUES
  (test_id ('project_a'), 3, now(), now());

INSERT INTO
  feedback (project_id, rating, date, created_at)
VALUES
  (test_id ('project_a'), 4, now(), now());

INSERT INTO
  feedback (project_id, rating, date, created_at)
VALUES
  (test_id ('project_a'), 5, now(), now());

-- 6th insert should exceed rate limit
SELECT
  throws_ok (
    format(
      $$INSERT INTO feedback (project_id, rating, date, created_at) VALUES ('%s', 1, now(), now())$$,
      test_id ('project_a')
    ),
    'P0001',
    'Rate limit exceeded. Please try again later.',
    'rate limiting: 6th INSERT from same IP raises exception'
  );

-- =====================================================================
-- upsert_answers RPC
-- =====================================================================
SELECT
  reset_role ();

-- Function exists
SELECT
  has_function (
    'public',
    'upsert_answers',
    ARRAY[
      'entity_type',
      'uuid',
      'jsonb',
      'timestamptz',
      'boolean'
    ],
    'upsert_answers(entity_type, uuid, jsonb, timestamptz, boolean) function exists'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        pg_proc
      WHERE
        proname = 'upsert_answers'
    ),
    1,
    'upsert_answers has exactly one signature, so no overload is left'
  );

-- SECURITY INVOKER (not DEFINER)
SELECT
  ok (
    NOT (
      SELECT
        prosecdef
      FROM
        pg_proc
      WHERE
        proname = 'upsert_answers'
    ),
    'upsert_answers is SECURITY INVOKER (not DEFINER)'
  );

-- Candidate_a calling with overwrite=true and empty '{}' returns '{}'
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  is (
    (
      SELECT
        upsert_answers (
          'candidate',
          test_id ('candidate_a'),
          '{}'::jsonb,
          test_entity_version ('candidate', test_id ('candidate_a')),
          true
        ) -> 'answers'
    ),
    '{}'::jsonb,
    'upsert_answers with overwrite=true and empty answers returns {}'
  );

-- Candidate_a calling with overwrite=false and empty '{}' returns '{}'
SELECT
  is (
    (
      SELECT
        upsert_answers (
          'candidate',
          test_id ('candidate_a'),
          '{}'::jsonb,
          test_entity_version ('candidate', test_id ('candidate_a')),
          false
        ) -> 'answers'
    ),
    '{}'::jsonb,
    'upsert_answers with overwrite=false and empty answers returns {}'
  );

-- Candidate_a cannot call upsert_answers for candidate_b's id
SELECT
  throws_ok (
    format(
      $$SELECT upsert_answers('candidate', '%s', '{}'::jsonb, test_entity_version ('candidate', '%s'), false)$$,
      test_id ('candidate_b'),
      test_id ('candidate_b')
    ),
    NULL,
    NULL,
    'candidate_a cannot call upsert_answers for candidate_b (throws error)'
  );

-- The same refusal inside the caller's own project, where no project boundary helps. candidate_a2 is another candidate of project A that has no nomination, so the caller cannot read it and the function ends at its not-found RAISE. org_a is an organization of project A the caller can read, holding the version the call names, on which it holds no editor grant: the update policy admits no row and the function refuses with 42501, never OV007.
SELECT
  throws_ok (
    format(
      $$SELECT upsert_answers('candidate', %L, '{"x": 1}'::jsonb, test_entity_version ('candidate', %L), false)$$,
      test_id ('candidate_a2'),
      test_id ('candidate_a2')
    ),
    'P0001',
    'Entity not found or access denied: ' || test_id ('candidate_a2')::text,
    'candidate_a cannot call upsert_answers for candidate_a2, another candidate of its own project'
  );

SELECT
  throws_ok (
    format(
      $$SELECT upsert_answers('organization', %L, '{"x": 1}'::jsonb, test_entity_version ('organization', %L), false)$$,
      test_id ('org_a'),
      test_id ('org_a')
    ),
    '42501',
    'upsert_answers: the entity cannot be edited by the caller',
    'candidate_a cannot call upsert_answers for org_a, an organization of its own project'
  );

-- Reset to postgres for RPC merge/overwrite tests
SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        answers
      FROM
        candidates
      WHERE
        id = test_id ('candidate_a2')
    ),
    '{}'::jsonb,
    'candidate_a2 answers are untouched by the rejected write of another candidate of its project'
  );

SELECT
  is (
    (
      SELECT
        answers
      FROM
        organizations
      WHERE
        id = test_id ('org_a')
    ),
    '{}'::jsonb,
    'org_a answers are untouched by the rejected write of a candidate editor of its project'
  );

-- Set up a valid answer on candidate_a for merge testing (question_a is singleChoiceOrdinal in project_a)
UPDATE candidates
SET
  answers = jsonb_build_object(
    test_id ('question_a')::text,
    '{"value": 1}'::jsonb
  )
WHERE
  id = test_id ('candidate_a');

-- Switch back to candidate_a
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

-- Merge mode: overwrite=false merges new answers with existing ones. A text question keeps the merge test simple.
SELECT
  reset_role ();

INSERT INTO
  questions (id, project_id, type, category_id, name)
VALUES
  (
    'eeeeeeee-eeee-eeee-eeee-000000000301'::uuid,
    test_id ('project_a'),
    'text',
    test_id ('question_category_a'),
    '{"en":"Text Question for Merge Test"}'::jsonb
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  ok (
    (
      SELECT
        upsert_answers (
          'candidate',
          test_id ('candidate_a'),
          jsonb_build_object(
            'eeeeeeee-eeee-eeee-eeee-000000000301',
            '{"value": "merge answer"}'::jsonb
          ),
          test_entity_version ('candidate', test_id ('candidate_a')),
          false
        ) -> 'answers'
    ) ? test_id ('question_a')::text,
    'merge mode (overwrite=false) preserves existing answers'
  );

-- Overwrite mode: overwrite=true replaces all answers
SELECT
  is (
    (
      SELECT
        upsert_answers (
          'candidate',
          test_id ('candidate_a'),
          jsonb_build_object(
            'eeeeeeee-eeee-eeee-eeee-000000000301',
            '{"value": "only answer"}'::jsonb
          ),
          test_entity_version ('candidate', test_id ('candidate_a')),
          true
        ) -> 'answers'
    ) ? test_id ('question_a')::text,
    false,
    'overwrite mode (overwrite=true) replaces existing answers (old key gone)'
  );

-- Null stripping: null values are removed from merged result
SELECT
  ok (
    NOT (
      (
        SELECT
          upsert_answers (
            'candidate',
            test_id ('candidate_a'),
            jsonb_build_object(
              'eeeeeeee-eeee-eeee-eeee-000000000301',
              'null'::jsonb
            ),
            test_entity_version ('candidate', test_id ('candidate_a')),
            false
          ) -> 'answers'
      ) ? 'eeeeeeee-eeee-eeee-eeee-000000000301'
    ),
    'upsert_answers strips null values from merged answers'
  );

-- =====================================================================
-- upsert_answers covers every entity carrying an answers column
-- =====================================================================
-- upsert_answers writes the one table its entity type names: candidates or organizations, the only two tables carrying an answers column.
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('organization_a'),
    test_user_grants ('organization_a')
  );

-- An organization admin writes its own organization's answers through the same RPC a candidate uses.
SELECT
  upsert_answers (
    'organization',
    test_id ('org_a'),
    jsonb_build_object(
      test_id ('question_a')::text,
      '{"value": 1}'::jsonb
    ),
    test_entity_version ('organization', test_id ('org_a')),
    false
  );

-- The write landed on the organizations row, read back outside the caller's session
SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        answers
      FROM
        organizations
      WHERE
        id = test_id ('org_a')
    ),
    jsonb_build_object(
      test_id ('question_a')::text,
      '{"value": 1}'::jsonb
    ),
    'an organization admin can store its own organization answers through upsert_answers'
  );

-- Merge semantics with an empty answers object is a no-op that still returns the stored value
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('organization_a'),
    test_user_grants ('organization_a')
  );

SELECT
  is (
    (
      SELECT
        upsert_answers (
          'organization',
          test_id ('org_a'),
          '{}'::jsonb,
          test_entity_version ('organization', test_id ('org_a')),
          false
        ) -> 'answers'
    ),
    jsonb_build_object(
      test_id ('question_a')::text,
      '{"value": 1}'::jsonb
    ),
    'upsert_answers with merge semantics and an empty answers object leaves the stored organization answers unchanged and returns them'
  );

-- The candidate path stores answers on the candidate row
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  upsert_answers (
    'candidate',
    test_id ('candidate_a'),
    jsonb_build_object(
      'eeeeeeee-eeee-eeee-eeee-000000000301',
      '{"value": "still a candidate write"}'::jsonb
    ),
    test_entity_version ('candidate', test_id ('candidate_a')),
    true
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        answers
      FROM
        candidates
      WHERE
        id = test_id ('candidate_a')
    ),
    jsonb_build_object(
      'eeeeeeee-eeee-eeee-eeee-000000000301',
      '{"value": "still a candidate write"}'::jsonb
    ),
    'a candidate call stores answers on the candidate row'
  );

-- An id matching no row of the named table raises the not-found exception
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('organization_a'),
    test_user_grants ('organization_a')
  );

SELECT
  throws_ok (
    $$SELECT upsert_answers('organization', 'eeeeeeee-eeee-eeee-eeee-000000000399'::uuid, '{"x": 1}'::jsonb, now(), false)$$,
    'P0001',
    'Entity not found or access denied: eeeeeeee-eeee-eeee-eeee-000000000399',
    'an id matching no organization raises the not-found exception'
  );

-- The organization write is gated by that table's RLS, not merely by the id existing; the candidate write's negative is candidate_a cannot write candidate_b, above. org_b sits in project_b and organization_a holds no grant that reaches it, so organizations' update policies admit no row: the UPDATE matches nothing and the function ends at the same not-found RAISE as an unknown id.
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('organization_a'),
    test_user_grants ('organization_a')
  );

SELECT
  throws_ok (
    format(
      $$SELECT upsert_answers('organization', '%s', '{"x": 1}'::jsonb, test_entity_version ('organization', '%s'), false)$$,
      test_id ('org_b'),
      test_id ('org_b')
    ),
    'P0001',
    NULL,
    'organization_a cannot call upsert_answers for org_b (the organization write is gated by that table''s RLS, not merely by the id existing)'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        answers
      FROM
        organizations
      WHERE
        id = test_id ('org_b')
    ),
    '{}'::jsonb,
    'org_b answers are untouched by the rejected cross-organization write (the throw is not merely a return-value artefact - nothing landed)'
  );

-- The other direction of the cross-type refusal: an organization editor naming the type `candidate` and a candidate of its own project. candidate_a holds stored answers by now, written by its own editor above, so "untouched" is asserted against a value that is not empty.
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('organization_a'),
    test_user_grants ('organization_a')
  );

SELECT
  throws_ok (
    format(
      $$SELECT upsert_answers('candidate', %L, '{"x": 1}'::jsonb, test_entity_version ('candidate', %L), false)$$,
      test_id ('candidate_a'),
      test_id ('candidate_a')
    ),
    '42501',
    'upsert_answers: the entity cannot be edited by the caller',
    'organization_a cannot call upsert_answers for candidate_a, a candidate of its own project'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        answers
      FROM
        candidates
      WHERE
        id = test_id ('candidate_a')
    ),
    jsonb_build_object(
      'eeeeeeee-eeee-eeee-eeee-000000000301',
      '{"value": "still a candidate write"}'::jsonb
    ),
    'candidate_a answers are untouched by the rejected write of an organization editor of its project'
  );

-- =====================================================================
-- admin_jobs table
-- =====================================================================
SELECT
  reset_role ();

-- Table exists
SELECT
  has_table ('public', 'admin_jobs', 'admin_jobs table exists');

-- Column existence checks
SELECT
  has_column (
    'public',
    'admin_jobs',
    'id',
    'admin_jobs has id column'
  );

SELECT
  has_column (
    'public',
    'admin_jobs',
    'project_id',
    'admin_jobs has project_id column'
  );

SELECT
  has_column (
    'public',
    'admin_jobs',
    'job_id',
    'admin_jobs has job_id column'
  );

SELECT
  has_column (
    'public',
    'admin_jobs',
    'job_type',
    'admin_jobs has job_type column'
  );

SELECT
  has_column (
    'public',
    'admin_jobs',
    'election_id',
    'admin_jobs has election_id column'
  );

SELECT
  has_column (
    'public',
    'admin_jobs',
    'author',
    'admin_jobs has author column'
  );

SELECT
  has_column (
    'public',
    'admin_jobs',
    'end_status',
    'admin_jobs has end_status column'
  );

SELECT
  has_column (
    'public',
    'admin_jobs',
    'start_time',
    'admin_jobs has start_time column'
  );

SELECT
  has_column (
    'public',
    'admin_jobs',
    'end_time',
    'admin_jobs has end_time column'
  );

SELECT
  has_column (
    'public',
    'admin_jobs',
    'input',
    'admin_jobs has input column'
  );

SELECT
  has_column (
    'public',
    'admin_jobs',
    'output',
    'admin_jobs has output column'
  );

SELECT
  has_column (
    'public',
    'admin_jobs',
    'messages',
    'admin_jobs has messages column'
  );

-- Admin_a can SELECT admin_jobs for project_a
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  ok (
    (
      SELECT
        count(*)
      FROM
        admin_jobs
      WHERE
        project_id = test_id ('project_a')
    )::integer >= 1,
    'admin_a can SELECT admin_jobs for project_a'
  );

-- Admin_b cannot SELECT admin_jobs for project_a (cross-project isolation)
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_b'),
    test_user_grants ('admin_b')
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        admin_jobs
      WHERE
        project_id = test_id ('project_a')
    )::integer,
    0,
    'admin_b cannot SELECT admin_jobs for project_a (cross-project isolation)'
  );

-- Candidate cannot SELECT admin_jobs (admin-only)
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        admin_jobs
    )::integer,
    0,
    'candidate_a cannot SELECT admin_jobs (admin-only table)'
  );

-- Anon cannot SELECT admin_jobs
SELECT
  set_test_user ('anon');

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        admin_jobs
    )::integer,
    0,
    'anon cannot SELECT admin_jobs'
  );

-- =====================================================================
-- merge_question_custom_data RPC
-- =====================================================================
SELECT
  reset_role ();

-- Function exists
SELECT
  has_function (
    'public',
    'merge_question_custom_data',
    ARRAY['uuid', 'jsonb'],
    'merge_question_custom_data(uuid, jsonb) function exists'
  );

-- SECURITY INVOKER (not DEFINER)
SELECT
  ok (
    NOT (
      SELECT
        prosecdef
      FROM
        pg_proc
      WHERE
        proname = 'merge_question_custom_data'
    ),
    'merge_question_custom_data is SECURITY INVOKER (not DEFINER)'
  );

-- Admin_a can merge custom_data on question in own project
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  ok (
    (
      SELECT
        merge_question_custom_data (
          test_id ('question_a'),
          '{"arguments": [{"en": "test"}]}'::jsonb
        )
    ) IS NOT NULL,
    'admin_a can call merge_question_custom_data on own project question'
  );

-- Verify the merge result contains the new key
SELECT
  reset_role ();

SELECT
  ok (
    (
      SELECT
        custom_data ? 'arguments'
      FROM
        questions
      WHERE
        id = test_id ('question_a')
    ),
    'question_a custom_data now has arguments key after merge'
  );

-- Merge preserves existing keys when adding new ones
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  ok (
    (
      SELECT
        merge_question_custom_data (
          test_id ('question_a'),
          '{"terms": [{"en": "term1"}]}'::jsonb
        )
    ) ? 'arguments',
    'merge_question_custom_data preserves existing keys (arguments still present after adding terms)'
  );

-- Admin_b cannot call merge_question_custom_data on project_a question
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_b'),
    test_user_grants ('admin_b')
  );

SELECT
  throws_ok (
    format(
      $$SELECT merge_question_custom_data('%s', '{"hacked": true}'::jsonb)$$,
      test_id ('question_a')
    ),
    NULL,
    NULL,
    'admin_b cannot call merge_question_custom_data on project_a question (throws error)'
  );

-- Candidate cannot call merge_question_custom_data
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  throws_ok (
    format(
      $$SELECT merge_question_custom_data('%s', '{"hacked": true}'::jsonb)$$,
      test_id ('question_a')
    ),
    NULL,
    NULL,
    'candidate_a cannot call merge_question_custom_data (throws error)'
  );

-- merge_question_custom_data handles NULL custom_data (COALESCE)
SELECT
  reset_role ();

UPDATE questions
SET
  custom_data = NULL
WHERE
  id = test_id ('question_a');

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  ok (
    (
      SELECT
        merge_question_custom_data (
          test_id ('question_a'),
          '{"video": {"en": "url"}}'::jsonb
        )
    ) ? 'video',
    'merge_question_custom_data handles NULL custom_data via COALESCE'
  );

-- =====================================================================
-- merge_question_custom_data_locale RPC
-- =====================================================================
SELECT
  reset_role ();

SELECT
  has_function (
    'public',
    'merge_question_custom_data_locale',
    ARRAY['uuid', 'text', 'jsonb'],
    'merge_question_custom_data_locale(uuid, text, jsonb) function exists'
  );

SELECT
  ok (
    NOT (
      SELECT
        prosecdef
      FROM
        pg_proc
      WHERE
        proname = 'merge_question_custom_data_locale'
    ),
    'merge_question_custom_data_locale is SECURITY INVOKER (not DEFINER)'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'public.merge_question_custom_data_locale(uuid, text, jsonb)',
      'EXECUTE'
    ),
    'anon cannot execute merge_question_custom_data_locale'
  );

-- A stored whole-list value, as merge_question_custom_data writes it, becomes a locale-keyed object
UPDATE questions
SET
  custom_data = '{"video": {"en": "url"}, "arguments": [{"type": "likertPros"}]}'::jsonb
WHERE
  id = test_id ('question_a');

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  is (
    (
      SELECT
        merge_question_custom_data_locale (
          test_id ('question_a'),
          'fi',
          '{"arguments": [{"type": "likertPros", "arguments": [{"content": "fi"}]}]}'::jsonb
        )
    ) -> 'arguments',
    '{"fi": [{"type": "likertPros", "arguments": [{"content": "fi"}]}]}'::jsonb,
    'merge_question_custom_data_locale replaces a non-object value with an object holding the one locale'
  );

-- A second locale is added beside the first, and the other keys are kept
SELECT
  is (
    (
      SELECT
        merge_question_custom_data_locale (
          test_id ('question_a'),
          'sv',
          '{"arguments": [{"type": "likertPros", "arguments": [{"content": "sv"}]}], "terms": []}'::jsonb
        )
    ),
    '{"video": {"en": "url"}, "arguments": {"fi": [{"type": "likertPros", "arguments": [{"content": "fi"}]}], "sv": [{"type": "likertPros", "arguments": [{"content": "sv"}]}]}, "terms": {"sv": []}}'::jsonb,
    'merge_question_custom_data_locale writes one locale and keeps the other locales and keys'
  );

-- Rewriting a locale replaces only that locale's entry
SELECT
  is (
    (
      SELECT
        merge_question_custom_data_locale (
          test_id ('question_a'),
          'fi',
          '{"arguments": []}'::jsonb
        )
    ) -> 'arguments',
    '{"fi": [], "sv": [{"type": "likertPros", "arguments": [{"content": "sv"}]}]}'::jsonb,
    'merge_question_custom_data_locale replaces the entry of the locale it writes'
  );

SELECT
  throws_ok (
    format(
      $$SELECT merge_question_custom_data_locale('%s', ' ', '{"terms": []}'::jsonb)$$,
      test_id ('question_a')
    ),
    '22023',
    NULL,
    'merge_question_custom_data_locale refuses a blank locale with 22023'
  );

SELECT
  throws_ok (
    format(
      $$SELECT merge_question_custom_data_locale('%s', 'fi', '[]'::jsonb)$$,
      test_id ('question_a')
    ),
    '22023',
    NULL,
    'merge_question_custom_data_locale refuses a patch that is not an object with 22023'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_b'),
    test_user_grants ('admin_b')
  );

SELECT
  throws_ok (
    format(
      $$SELECT merge_question_custom_data_locale('%s', 'fi', '{"terms": []}'::jsonb)$$,
      test_id ('question_a')
    ),
    NULL,
    NULL,
    'admin_b cannot call merge_question_custom_data_locale on project_a question (throws error)'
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
      $$SELECT merge_question_custom_data_locale('%s', 'fi', '{"terms": []}'::jsonb)$$,
      test_id ('question_a')
    ),
    NULL,
    NULL,
    'candidate_a cannot call merge_question_custom_data_locale (throws error)'
  );

-- No function is defined under the name merge_custom_data. A stale definition left in the catalogue is invisible to a source-tree grep, so only the catalogue can show it is absent.
SELECT
  reset_role ();

SELECT
  hasnt_function (
    'public',
    'merge_custom_data',
    'no function named merge_custom_data exists in public, so merge_question_custom_data is the only definition of the merge'
  );

-- =====================================================================
-- jsonb_recursive_merge of empty objects
-- =====================================================================
SELECT
  is (
    jsonb_recursive_merge ('{}'::jsonb, '{}'::jsonb),
    '{}'::jsonb,
    'jsonb_recursive_merge of two empty objects is an empty object, not NULL'
  );

SELECT
  is (
    jsonb_recursive_merge ('{"a": {}}'::jsonb, '{"a": {}}'::jsonb),
    '{"a": {}}'::jsonb,
    'jsonb_recursive_merge of two nested empty objects keeps an empty object, not null'
  );

SELECT
  is (
    jsonb_recursive_merge ('{"a": 1}'::jsonb, '{}'::jsonb),
    '{"a": 1}'::jsonb,
    'jsonb_recursive_merge with an empty patch keeps the base'
  );

-- =====================================================================
-- entity display-name columns
-- =====================================================================
SELECT
  reset_role ();

-- candidates carries no name column
SELECT
  hasnt_column (
    'public',
    'candidates',
    'name',
    'candidates has no name column (a candidate display name is derived from first_name/last_name)'
  );

-- organizations carries one
SELECT
  has_column (
    'public',
    'organizations',
    'name',
    'organizations has a name column (an organization has no first/last name to derive one from)'
  );

-- candidates carries the initials override
SELECT
  has_column (
    'public',
    'candidates',
    'short_name',
    'candidates has a short_name column (the generated-initials override)'
  );

-- =====================================================================
-- role and entity enum vocabularies
-- =====================================================================
SELECT
  reset_role ();

-- user_role_type is ABSENT from the catalogue: no predicate compares a role literal, because permissions come from the grant map (grant_role_permissions). The source tree can neither satisfy nor invalidate a catalogue read.
SELECT
  hasnt_type (
    'public',
    'user_role_type',
    'user_role_type does not exist (a role type here would be a second authority vocabulary beside the grant map)'
  );

-- the entity vocabulary
SELECT
  enum_has_labels (
    'public',
    'entity_type',
    ARRAY[
      'candidate',
      'organization',
      'faction',
      'alliance'
    ]::name[],
    'entity_type carries exactly the four entity labels, in order'
  );

-- =====================================================================
-- the absent role-scope vocabulary and the predicates that read it
--
-- role_scope_type, user_roles, has_role and can_access_project are absent from the catalogue. Every assertion here reads the catalogue, so a source comment naming any of them can neither satisfy nor invalidate one.
--
-- The two function checks exclude the name at ANY signature, so a reappearance is caught whatever its argument types.
-- =====================================================================
SELECT
  reset_role ();

SELECT
  hasnt_type (
    'public',
    'role_scope_type',
    'role_scope_type does not exist (public.grants.scope carries grant_scope_type)'
  );

SELECT
  hasnt_table (
    'public',
    'user_roles',
    'public.user_roles does not exist (public.grants is the only authority table)'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE
        n.nspname = 'public'
        AND p.proname = 'has_role'
    ),
    0,
    'no public.has_role exists at ANY signature (permissions are asked through user_can)'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE
        n.nspname = 'public'
        AND p.proname = 'can_access_project'
    ),
    0,
    'and no public.can_access_project exists at ANY signature either (policies ask user_can)'
  );

-- =====================================================================
-- nominations.election_round lower bound
-- =====================================================================
SELECT
  reset_role ();

-- a zeroth round is rejected by the constraint, not merely discouraged by a comment
SELECT
  throws_ok (
    format(
      $$INSERT INTO nominations (project_id, candidate_id, election_id, constituency_id, election_round)
      VALUES ('%s', '%s', '%s', '%s', 0)$$,
      test_id ('project_a'),
      test_id ('candidate_a2'),
      test_id ('election_a'),
      test_id ('constituency_a')
    ),
    '23514',
    NULL,
    'nominations rejects election_round = 0 with a check violation (the column carries DEFAULT 1, and without the constraint a zeroth round would insert cleanly)'
  );

-- The constraint carries the name 104-nominations.sql declares; without this assertion the name is only a comment, and a rename would go unnoticed until a throws_ok matching on it failed somewhere else.
SELECT
  is (
    (
      SELECT
        pg_get_constraintdef(oid)
      FROM
        pg_constraint
      WHERE
        conrelid = 'public.nominations'::regclass
        AND conname = 'nominations_election_round_check'
    ),
    'CHECK ((election_round >= 1))',
    'the election_round lower bound is carried by a constraint actually named nominations_election_round_check (the name is declared in 104-nominations.sql, not merely PostgreSQL''s generated default)'
  );

-- a negative round is rejected by the same constraint
SELECT
  throws_ok (
    format(
      $$INSERT INTO nominations (project_id, candidate_id, election_id, constituency_id, election_round)
      VALUES ('%s', '%s', '%s', '%s', -1)$$,
      test_id ('project_a'),
      test_id ('candidate_a2'),
      test_id ('election_a'),
      test_id ('constituency_a')
    ),
    '23514',
    NULL,
    'nominations rejects a negative election_round with a check violation'
  );

-- the control: a first round is still accepted, so the constraint is a lower bound and not a blanket rejection
SELECT
  lives_ok (
    format(
      $$INSERT INTO nominations (project_id, candidate_id, election_id, constituency_id, election_round)
      VALUES ('%s', '%s', '%s', '%s', 1)$$,
      test_id ('project_a'),
      test_id ('candidate_a2'),
      test_id ('election_a'),
      test_id ('constituency_a')
    ),
    'nominations accepts election_round = 1 (the lower bound admits the value it bounds at)'
  );

-- the limit of the constraint, made observable rather than only written down
SELECT
  lives_ok (
    format(
      $$INSERT INTO nominations (project_id, candidate_id, election_id, constituency_id, election_round)
      VALUES ('%s', '%s', '%s', '%s', NULL)$$,
      test_id ('project_a'),
      test_id ('candidate_a2'),
      test_id ('election_a'),
      test_id ('constituency_a')
    ),
    'nominations accepts a NULL election_round: the constraint bounds the value and does not require its presence (a CHECK passes on NULL, and the column is not NOT NULL)'
  );

-- =====================================================================
-- app_settings cascades with its project
-- =====================================================================
SELECT
  reset_role ();

-- the durable form: the referential action read straight out of the catalogue, which holds whether or not a fixture row happens to exist
SELECT
  is (
    (
      SELECT
        confdeltype::text
      FROM
        pg_constraint
      WHERE
        conrelid = 'public.app_settings'::regclass
        AND contype = 'f'
        AND confrelid = 'public.projects'::regclass
    ),
    'c',
    'the app_settings project foreign key deletes with CASCADE (with no referential action, a project delete would raise a foreign-key violation)'
  );

-- the behavioural form. Three statements, because "no foreign-key violation was raised" and "the child row was removed" are different claims and only the second is the cascade. The pre-state assertion is what stops the post-state one being vacuous: 0 after proves nothing unless it was not 0 before.
SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        app_settings
      WHERE
        project_id = test_id ('project_a')
    ),
    1,
    'project_a has its app_settings row before the delete (create_test_data inserts app_settings_a), so the post-delete count below is an observation and not a coincidence'
  );

-- This DELETE removes project_a and everything under it, so it is the last assertion in the file; pgTAP rolls the whole file back afterwards.
SELECT
  lives_ok (
    format(
      $$DELETE FROM projects WHERE id = '%s'$$,
      test_id ('project_a')
    ),
    'deleting a project cascades to its app_settings row instead of raising a foreign-key violation'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        app_settings
      WHERE
        project_id = test_id ('project_a')
    ),
    0,
    'the app_settings row is gone after the project delete (the cascade is observed firing, not merely inferred from the absence of an error)'
  );

-- =====================================================================
-- Cleanup
-- =====================================================================
SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
