-- =====================================================================
-- Test contestants
--
-- A test candidate or organization is created by admin_add_test_contestants alone, is public nowhere, counts toward no limit and no answer count, is left out of the official list's data, asks for no confirmation of a change to a question it answered, is offered to no real contestant as a parent and never stands under a real one, nor a real one under it. admin_remove_test_contestants deletes them all and nothing else. Both refuse a caller without authority over the project, and a plan without the feature adds none.
--
-- Project A is open for voters, so each "not public" assertion has the real rows of create_test_data beside it as its control.
--
-- Schema under test: 536-test-contestants.sql, and the passes over test rows in 301-auth-functions.sql, 503-entity-rpcs.sql, 505-question-rpcs.sql, 522-official-list-rpcs.sql, 532-content-rules.sql and 114-entitlements.sql.
-- =====================================================================
BEGIN;

SELECT
  plan (30);

SELECT
  create_test_data ();

-- `answer_counts` is question A's `[candidates, organizations]` of admin_question_answer_counts, which the administrator writes before adding.
CREATE TEMP TABLE held ON
COMMIT
DROP AS
SELECT
  private.contestants_held (test_id ('project_a')) AS n,
  NULL::jsonb AS answer_counts;

GRANT
SELECT
,
UPDATE ON held TO authenticated,
anon;

-- Question A's `[candidates, organizations]` as admin_question_answer_counts answers the caller.
CREATE FUNCTION pg_temp.answer_counts () RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_build_array(r.candidate_count, r.organization_count)
  FROM public.admin_question_answer_counts(public.test_id('project_a')) AS r
  WHERE r.question_id = public.test_id('question_a');
$fn$;

-- ---------------------------------------------------------------------
-- Who may add, and what is added
-- ---------------------------------------------------------------------
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_add_test_contestants(%L, '[]'::jsonb, '[]'::jsonb)$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'a candidate adds no test contestant'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

UPDATE held
SET
  answer_counts = pg_temp.answer_counts ();

SELECT
  lives_ok (
    format(
      $$SELECT public.admin_add_test_contestants(
        %1$L,
        jsonb_build_array(jsonb_build_object(
          'key', 'o1',
          'name', jsonb_build_object('en', 'Test Party'),
          'contests', jsonb_build_array(jsonb_build_object('election_id', %2$L, 'constituency_id', %3$L))
        )),
        jsonb_build_array(
          jsonb_build_object(
            'first_name', 'Test', 'last_name', 'Listed', 'organization_key', 'o1',
            'answers', jsonb_build_object(%4$L, jsonb_build_object('value', 1)),
            'contests', jsonb_build_array(jsonb_build_object('election_id', %2$L, 'constituency_id', %3$L))
          ),
          jsonb_build_object('first_name', 'Test', 'last_name', 'Bare')
        )
      )$$,
      test_id ('project_a'),
      test_id ('election_a'),
      test_id ('constituency_a'),
      test_id ('question_a')
    ),
    'an administrator adds a test organization and two test candidates, one with an answer'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.candidates
      WHERE
        project_id = test_id ('project_a')
        AND is_test
        AND confirmed
    ),
    2,
    'the administrator reads both test candidates, confirmed'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.nominations
      WHERE
        project_id = test_id ('project_a')
        AND is_test
        AND confirmed
    ),
    2,
    'the organization and the listed candidate are nominated, as test nominations'
  );

SELECT
  is (
    (
      SELECT
        p.organization_id
      FROM
        public.nominations n
        JOIN public.candidates c ON c.id = n.candidate_id
        JOIN public.nominations p ON p.id = n.parent_nomination_id
      WHERE
        c.last_name = 'Listed'
        AND c.is_test
    ),
    (
      SELECT
        id
      FROM
        public.organizations
      WHERE
        is_test
    ),
    'the listed candidate stands under the test organization'
  );

-- ---------------------------------------------------------------------
-- Left out of the answer counts and of the official list's data
-- ---------------------------------------------------------------------
SELECT
  is (
    pg_temp.answer_counts (),
    COALESCE(
      (
        SELECT
          answer_counts
        FROM
          held
      ),
      '"not read before the add"'::jsonb
    ),
    'a test candidate''s answer changes no answer count'
  );

SELECT
  is (
    (
      SELECT
        jsonb_build_array(
          (
            SELECT
              count(*)
            FROM
              (
                SELECT
                  jsonb_array_elements(d.data -> 'organizations') ->> 'id'
                UNION ALL
                SELECT
                  jsonb_array_elements(d.data -> 'candidates') ->> 'id'
                UNION ALL
                SELECT
                  jsonb_array_elements(d.data -> 'nominations') ->> 'id'
              ) AS listed (id)
            WHERE
              listed.id::uuid IN (
                SELECT
                  id
                FROM
                  public.organizations
                WHERE
                  is_test
                UNION ALL
                SELECT
                  id
                FROM
                  public.candidates
                WHERE
                  is_test
                UNION ALL
                SELECT
                  id
                FROM
                  public.nominations
                WHERE
                  is_test
              )
          ),
          jsonb_array_length(d.data -> 'candidates') > 0
        )
      FROM
        (
          SELECT
            public.admin_official_list_data (test_id ('project_a'), test_id ('election_a'))
        ) AS d (data)
    ),
    '[0, true]'::jsonb,
    'the official list''s data holds the real candidates and no test organization, candidate or nomination'
  );

-- ---------------------------------------------------------------------
-- The mark is written by the function alone
-- ---------------------------------------------------------------------
SELECT
  throws_ok (
    format(
      $$INSERT INTO public.candidates (project_id, first_name, last_name, is_test) VALUES (%L, 'Hand', 'Made', true)$$,
      test_id ('project_a')
    ),
    '42501',
    'is_test is set by admin_add_test_contestants alone',
    'an administrator does not insert a marked row by hand'
  );

SELECT
  reset_role ();

SELECT
  is (
    private.contestants_held (test_id ('project_a')),
    (
      SELECT
        n
      FROM
        held
    ),
    'test contestants count toward no limit'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE public.candidates SET is_test = true WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    '42501',
    'is_test is never changed',
    'no writer marks a real candidate'
  );

SELECT
  throws_ok (
    $$UPDATE public.organizations SET is_test = false WHERE is_test$$,
    '42501',
    'is_test is never changed',
    'no writer unmarks a test organization'
  );

-- ---------------------------------------------------------------------
-- A test contestant's answer asks for no confirmation of a changed question
-- ---------------------------------------------------------------------
-- The write is undone, so both changes meet the question as it was.
CREATE FUNCTION pg_temp.reword_question_a () RETURNS text LANGUAGE sql AS $fn$
  SELECT public.test_sqlstate_as(
    'admin_a',
    format(
      $sql$DO $do$ BEGIN UPDATE public.questions SET name = '{"en": "Question A, reworded"}' WHERE id = %L; RAISE EXCEPTION USING ERRCODE = 'ZZ000'; END $do$$sql$,
      public.test_id('question_a')
    )
  );
$fn$;

SELECT
  is (
    pg_temp.reword_question_a (),
    'ZZ000',
    'a reworded question answered by test contestants alone saves without confirmation'
  );

UPDATE public.candidates
SET
  answers = jsonb_build_object(test_id ('question_a'), '{"value": 1}'::jsonb)
WHERE
  id = test_id ('candidate_a');

SELECT
  is (
    pg_temp.reword_question_a (),
    'OV020',
    'and must be confirmed once a real candidate has answered it'
  );

-- ---------------------------------------------------------------------
-- A test contestant and a real one do not stand under each other
-- ---------------------------------------------------------------------
SELECT
  throws_ok (
    format(
      $$INSERT INTO public.nominations (project_id, candidate_id, election_id, constituency_id, election_round, parent_nomination_id)
        SELECT %1$L, %2$L, n.election_id, n.constituency_id, n.election_round, n.id
        FROM public.nominations n WHERE n.is_test AND n.organization_id IS NOT NULL$$,
      test_id ('project_a'),
      test_id ('candidate_a2')
    ),
    'OV029',
    NULL,
    'a real candidate is not nominated under a test organization'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.nominations (project_id, candidate_id, election_id, constituency_id, election_round, parent_nomination_id)
        SELECT %1$L, c.id, n.election_id, n.constituency_id, n.election_round, n.id
        FROM public.nominations n, public.candidates c
        WHERE n.id = %2$L AND c.is_test AND c.last_name = 'Bare'$$,
      test_id ('project_a'),
      test_id ('nomination_org_a')
    ),
    'OV029',
    NULL,
    'a test candidate is not nominated under a real organization'
  );

SELECT
  is (
    (
      SELECT
        bool_and(NOT is_test)
      FROM
        public.nominations
      WHERE
        candidate_id = test_id ('candidate_a')
    ),
    true,
    'a real candidate''s nomination carries no mark'
  );

-- ---------------------------------------------------------------------
-- Public nowhere, in an open project
-- ---------------------------------------------------------------------
SELECT
  set_test_user ('anon');

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.candidates
      WHERE
        is_test
    ),
    0,
    'the anonymous reader sees no test candidate'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.organizations
      WHERE
        is_test
    ),
    0,
    'nor a test organization'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.nominations
      WHERE
        is_test
    ),
    0,
    'nor a test nomination'
  );

SELECT
  ok (
    (
      SELECT
        count(*)
      FROM
        public.nominations
      WHERE
        project_id = test_id ('project_a')
    ) > 0,
    'and does see the real nominations of the open project'
  );

-- ---------------------------------------------------------------------
-- get_nominations: as voters see an open project, all of it in a closed one
-- ---------------------------------------------------------------------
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
        count(*)::integer
      FROM
        public.get_nominations (test_id ('project_a')) g
      WHERE
        g.entity_id IN (
          SELECT
            id
          FROM
            public.candidates
          WHERE
            is_test
          UNION ALL
          SELECT
            id
          FROM
            public.organizations
          WHERE
            is_test
        )
    ),
    0,
    'in an open project the administrator is listed no test nomination'
  );

SELECT
  reset_role ();

UPDATE public.projects
SET
  open_for_voters = false
WHERE
  id = test_id ('project_a');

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
        count(*)::integer
      FROM
        public.get_nominations (test_id ('project_a')) g
      WHERE
        g.entity_id IN (
          SELECT
            id
          FROM
            public.candidates
          WHERE
            is_test
          UNION ALL
          SELECT
            id
          FROM
            public.organizations
          WHERE
            is_test
        )
    ),
    2,
    'in a closed project the administrator is listed both'
  );

-- ---------------------------------------------------------------------
-- Parent options: real to real, test to test
-- ---------------------------------------------------------------------
SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        jsonb_array_elements(
          public.get_nomination_parent_options (
            test_id ('project_a'),
            'candidate',
            (
              SELECT
                id
              FROM
                public.candidates
              WHERE
                is_test
                AND last_name = 'Bare'
            ),
            '[]'::jsonb
          )
        ) o
      WHERE
        (o ->> 'id')::uuid NOT IN (
          SELECT
            id
          FROM
            public.organizations
          WHERE
            is_test
        )
    ),
    0,
    'a test candidate is offered no real organization'
  );

SELECT
  is (
    jsonb_array_length(
      public.get_nomination_parent_options (
        test_id ('project_a'),
        'candidate',
        (
          SELECT
            id
          FROM
            public.candidates
          WHERE
            is_test
            AND last_name = 'Bare'
        ),
        '[]'::jsonb
      )
    ),
    1,
    'and is offered the test organization'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  ok (
    jsonb_array_length(
      public.get_nomination_parent_options (
        test_id ('project_a'),
        'candidate',
        test_id ('candidate_a'),
        '[]'::jsonb
      )
    ) > 0
    AND NOT EXISTS (
      SELECT
        1
      FROM
        jsonb_array_elements(
          public.get_nomination_parent_options (
            test_id ('project_a'),
            'candidate',
            test_id ('candidate_a'),
            '[]'::jsonb
          )
        ) o
      WHERE
        o -> 'name' ->> 'en' = 'Test Party'
    ),
    'a real candidate is offered the real organizations and not the test one'
  );

-- ---------------------------------------------------------------------
-- The cap, and removal
-- ---------------------------------------------------------------------
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_add_test_contestants(
        %L,
        '[]'::jsonb,
        (SELECT jsonb_agg(jsonb_build_object('first_name', 'T', 'last_name', i::text)) FROM generate_series(1, 298) i)
      )$$,
      test_id ('project_a')
    ),
    'OV030',
    NULL,
    'a project holds at most 300 test contestants'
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
      $$SELECT public.admin_remove_test_contestants(%L)$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'a candidate removes no test contestants'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  is (
    public.admin_remove_test_contestants (test_id ('project_a')),
    3,
    'removal deletes the three test contestants'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.nominations
      WHERE
        is_test
    ) + (
      SELECT
        count(*)::integer
      FROM
        public.candidates
      WHERE
        id = test_id ('candidate_a')
    ),
    1,
    'no test nomination is left, and the real candidate stays'
  );

-- ---------------------------------------------------------------------
-- The plan
-- ---------------------------------------------------------------------
INSERT INTO
  private.project_entitlements (project_id, plan_key, plan_name, limits, features)
VALUES
  (
    test_id ('project_a'),
    'small',
    'Small',
    '{}',
    '{}'
  )
ON CONFLICT (project_id) DO UPDATE
SET
  features = EXCLUDED.features;

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_add_test_contestants(%L, '[]'::jsonb, '[{"first_name": "T", "last_name": "One"}]'::jsonb)$$,
      test_id ('project_a')
    ),
    'OV109',
    NULL,
    'a plan without try_apps adds no test contestants'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
