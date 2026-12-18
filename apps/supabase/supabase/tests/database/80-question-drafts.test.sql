-- 80-question-drafts.test.sql: draft questions and question categories
--
-- A question or a question category carries `draft`, an editorial state that defaults to false. A draft category, a draft question and every question of a draft category are absent from direct reads for anon, for entity grantees and for another project's administrator, and from `get_questions` for every caller, an administrator included, so the voter app shows a signed-in administrator what anon sees. A holder of `project.edit_questions` (a project editor, a project administrator) reads the draft rows directly. An answer to a draft question, or to a question of a draft category, is refused with OV011 for every writer, and an answer stored before its question became a draft is kept. Every assertion's description begins with `DRAFT: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, set_test_user, reset_role)
-- - 103-questions.sql (question_categories, questions)
-- - 105-answers.sql (validate_answers_jsonb)
-- - 301-auth-functions.sql (private.question_category_is_draft, private.question_is_draft)
-- - 302-rls.sql (the question and category read policies)
-- - 501-bulk-operations.sql (bulk_import)
-- - 503-entity-rpcs.sql (upsert_answers)
-- - 505-question-rpcs.sql (get_questions)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (44);

SELECT
  create_test_data ();

-- =====================================================================
-- Fixtures, as postgres, in open project A
--
-- QCP 01 (published category) holds QP 03, QD 04 (made a draft below) and QP2 06; QCD 02 (made a draft below) holds QIC 05, a question that is itself published. Every question is a number question, so `{"value": n}` is a valid answer. A project editor is one `auth.users` row and one project-scope `grants` row, rolled back with the transaction, as in 22-content-policies.test.sql.
-- =====================================================================
SELECT
  reset_role ();

INSERT INTO
  question_categories (id, project_id, name)
VALUES
  (
    'eeeeeeee-eeee-eeee-eeee-000000007801',
    test_id ('project_a'),
    '{"en":"QCP"}'::jsonb
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000007802',
    test_id ('project_a'),
    '{"en":"QCD"}'::jsonb
  );

INSERT INTO
  questions (id, project_id, type, category_id, name)
VALUES
  (
    'eeeeeeee-eeee-eeee-eeee-000000007803',
    test_id ('project_a'),
    'number',
    'eeeeeeee-eeee-eeee-eeee-000000007801',
    '{"en":"QP"}'::jsonb
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000007804',
    test_id ('project_a'),
    'number',
    'eeeeeeee-eeee-eeee-eeee-000000007801',
    '{"en":"QD"}'::jsonb
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000007805',
    test_id ('project_a'),
    'number',
    'eeeeeeee-eeee-eeee-eeee-000000007802',
    '{"en":"QIC"}'::jsonb
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000007806',
    test_id ('project_a'),
    'number',
    'eeeeeeee-eeee-eeee-eeee-000000007801',
    '{"en":"QP2"}'::jsonb
  );

-- The answer the retention case keeps: stored while QP is published.
UPDATE candidates
SET
  answers = COALESCE(answers, '{}'::jsonb) || jsonb_build_object(
    'eeeeeeee-eeee-eeee-eeee-000000007803',
    '{"value": 5}'::jsonb
  )
WHERE
  id = test_id ('candidate_a');

INSERT INTO
  auth.users (
    id,
    instance_id,
    email,
    encrypted_password,
    aud,
    role,
    email_confirmed_at,
    raw_user_meta_data,
    raw_app_meta_data,
    created_at,
    updated_at
  )
VALUES
  (
    'cccccccc-cccc-cccc-cccc-0000000078e1',
    '00000000-0000-0000-0000-000000000000',
    'question_editor_a@test.com',
    crypt ('testpass', gen_salt ('bf')),
    'authenticated',
    'authenticated',
    now(),
    '{}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  );

INSERT INTO
  grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    'cccccccc-cccc-cccc-cccc-0000000078e1',
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  );

-- Whether a `get_questions` answer names any of the given ids, among its categories or its questions.
CREATE OR REPLACE FUNCTION t78_names (p_answer jsonb, p_ids uuid[]) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(COALESCE(p_answer -> 'categories', '[]'::jsonb) || COALESCE(p_answer -> 'questions', '[]'::jsonb)) AS e
    WHERE (e ->> 'id')::uuid = ANY (p_ids)
  );
$$;

-- `(names a hidden row, names QP)` for one caller's `get_questions` of project A.
CREATE OR REPLACE FUNCTION t78_get_questions_cell () RETURNS text LANGUAGE sql STABLE AS $$
  SELECT ROW(
    t78_names (
      get_questions (test_id ('project_a')),
      ARRAY[
        'eeeeeeee-eeee-eeee-eeee-000000007802',
        'eeeeeeee-eeee-eeee-eeee-000000007804',
        'eeeeeeee-eeee-eeee-eeee-000000007805'
      ]::uuid[]
    ),
    t78_names (
      get_questions (test_id ('project_a')),
      ARRAY['eeeeeeee-eeee-eeee-eeee-000000007803']::uuid[]
    )
  )::text;
$$;

-- The `get_questions` answer anon receives, compared with the administrator's below.
CREATE TEMP TABLE t78_anon_answer (v jsonb) ON
COMMIT
DROP;

GRANT ALL ON t78_anon_answer TO anon,
authenticated;

-- =====================================================================
-- Section 1: the default is published
-- =====================================================================
INSERT INTO
  question_categories (id, project_id, name)
VALUES
  (
    'eeeeeeee-eeee-eeee-eeee-000000007807',
    test_id ('project_a'),
    '{"en":"Default category"}'::jsonb
  );

INSERT INTO
  questions (id, project_id, type, category_id, name)
VALUES
  (
    'eeeeeeee-eeee-eeee-eeee-000000007808',
    test_id ('project_a'),
    'number',
    'eeeeeeee-eeee-eeee-eeee-000000007807',
    '{"en":"Default question"}'::jsonb
  );

SELECT
  is (
    (
      SELECT
        c.draft
      FROM
        question_categories c
      WHERE
        c.id = 'eeeeeeee-eeee-eeee-eeee-000000007807'
    ),
    false,
    'DRAFT: a category inserted without the key is published'
  );

SELECT
  is (
    (
      SELECT
        q.draft
      FROM
        questions q
      WHERE
        q.id = 'eeeeeeee-eeee-eeee-eeee-000000007808'
    ),
    false,
    'DRAFT: a question inserted without the key is published'
  );

SELECT
  set_config('request.jwt.claims', '', true);

SELECT
  set_config('role', 'service_role', true);

SELECT
  lives_ok (
    format(
      $$SELECT public.bulk_import(jsonb_build_object(
        'question_categories', jsonb_build_array(
          jsonb_build_object('project_id', %1$L, 'external_id', 'draft78-cat', 'name', '{"en":"Imported"}'::jsonb)),
        'questions', jsonb_build_array(
          jsonb_build_object('project_id', %1$L, 'external_id', 'draft78-q', 'type', 'number', 'category', jsonb_build_object('external_id', 'draft78-cat')),
          jsonb_build_object('project_id', %1$L, 'external_id', 'draft78-qd', 'type', 'number', 'category', jsonb_build_object('external_id', 'draft78-cat'), 'draft', true))))$$,
      test_id ('project_a')
    ),
    'DRAFT: the service role bulk-imports a category and a question without the key and a question with `draft: true`'
  );

SELECT
  reset_role ();

SELECT
  is (
    ROW (
      (
        SELECT
          c.draft
        FROM
          question_categories c
        WHERE
          c.project_id = test_id ('project_a')
          AND c.external_id = 'draft78-cat'
      ),
      (
        SELECT
          q.draft
        FROM
          questions q
        WHERE
          q.project_id = test_id ('project_a')
          AND q.external_id = 'draft78-q'
      ),
      (
        SELECT
          q.draft
        FROM
          questions q
        WHERE
          q.project_id = test_id ('project_a')
          AND q.external_id = 'draft78-qd'
      )
    )::text,
    '(f,f,t)',
    'DRAFT: bulk_import stores the two rows without the key as published and the one with `draft: true` as a draft'
  );

-- =====================================================================
-- Section 2: QCD and QD become drafts
-- =====================================================================
SELECT
  lives_ok (
    $$UPDATE question_categories SET draft = true WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007802'$$,
    'DRAFT: category QCD is made a draft'
  );

SELECT
  lives_ok (
    $$UPDATE questions SET draft = true WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007804'$$,
    'DRAFT: question QD is made a draft'
  );

-- =====================================================================
-- Section 3: the read matrix
--
-- Per identity: a direct read of QCD, of QD and of QIC (a published question of draft category QCD), and `get_questions (project A)`: whether it names any of the three and whether it names published QP. Anon, two entity grantees of project A and project B's administrator read none of the three; the project editor and project A's administrator read all three with their draft state; `get_questions` names none of them and names QP for all six.
-- =====================================================================
-- anon
SELECT
  set_test_user ('anon');

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        question_categories
      WHERE
        id = 'eeeeeeee-eeee-eeee-eeee-000000007802'
    ),
    0,
    'DRAFT: anon does not read draft category QCD'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        questions
      WHERE
        id = 'eeeeeeee-eeee-eeee-eeee-000000007804'
    ),
    0,
    'DRAFT: anon does not read draft question QD'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        questions
      WHERE
        id = 'eeeeeeee-eeee-eeee-eeee-000000007805'
    ),
    0,
    'DRAFT: anon does not read QIC, a published question of draft category QCD'
  );

SELECT
  is (
    t78_get_questions_cell (),
    '(f,t)',
    'DRAFT: get_questions as anon names none of QCD, QD and QIC, and names QP'
  );

INSERT INTO
  t78_anon_answer (v)
SELECT
  get_questions (test_id ('project_a'));

-- candidate_a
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
        count(*)::integer
      FROM
        question_categories
      WHERE
        id = 'eeeeeeee-eeee-eeee-eeee-000000007802'
    ),
    0,
    'DRAFT: candidate_a does not read draft category QCD'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        questions
      WHERE
        id = 'eeeeeeee-eeee-eeee-eeee-000000007804'
    ),
    0,
    'DRAFT: candidate_a does not read draft question QD'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        questions
      WHERE
        id = 'eeeeeeee-eeee-eeee-eeee-000000007805'
    ),
    0,
    'DRAFT: candidate_a does not read QIC, a published question of draft category QCD'
  );

SELECT
  is (
    t78_get_questions_cell (),
    '(f,t)',
    'DRAFT: get_questions as candidate_a names none of QCD, QD and QIC, and names QP'
  );

-- organization_a, the party editor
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
        count(*)::integer
      FROM
        question_categories
      WHERE
        id = 'eeeeeeee-eeee-eeee-eeee-000000007802'
    ),
    0,
    'DRAFT: organization_a does not read draft category QCD'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        questions
      WHERE
        id = 'eeeeeeee-eeee-eeee-eeee-000000007804'
    ),
    0,
    'DRAFT: organization_a does not read draft question QD'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        questions
      WHERE
        id = 'eeeeeeee-eeee-eeee-eeee-000000007805'
    ),
    0,
    'DRAFT: organization_a does not read QIC, a published question of draft category QCD'
  );

SELECT
  is (
    t78_get_questions_cell (),
    '(f,t)',
    'DRAFT: get_questions as organization_a names none of QCD, QD and QIC, and names QP'
  );

-- admin_b, project B's administrator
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
        count(*)::integer
      FROM
        question_categories
      WHERE
        id = 'eeeeeeee-eeee-eeee-eeee-000000007802'
    ),
    0,
    'DRAFT: admin_b does not read project A''s draft category QCD'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        questions
      WHERE
        id = 'eeeeeeee-eeee-eeee-eeee-000000007804'
    ),
    0,
    'DRAFT: admin_b does not read project A''s draft question QD'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        questions
      WHERE
        id = 'eeeeeeee-eeee-eeee-eeee-000000007805'
    ),
    0,
    'DRAFT: admin_b does not read project A''s QIC, a published question of draft category QCD'
  );

SELECT
  is (
    t78_get_questions_cell (),
    '(f,t)',
    'DRAFT: get_questions as admin_b names none of QCD, QD and QIC, and names QP'
  );

-- the project editor of project A
SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-0000000078e1',
    '[]'::jsonb
  );

SELECT
  is (
    (
      SELECT
        ROW (count(*), bool_or(c.draft))::text
      FROM
        question_categories c
      WHERE
        c.id = 'eeeeeeee-eeee-eeee-eeee-000000007802'
    ),
    '(1,t)',
    'DRAFT: the project editor reads draft category QCD as a draft'
  );

SELECT
  is (
    (
      SELECT
        ROW (count(*), bool_or(q.draft))::text
      FROM
        questions q
      WHERE
        q.id = 'eeeeeeee-eeee-eeee-eeee-000000007804'
    ),
    '(1,t)',
    'DRAFT: the project editor reads draft question QD as a draft'
  );

SELECT
  is (
    (
      SELECT
        ROW (
          count(*),
          bool_or(q.draft),
          (
            SELECT
              c.draft
            FROM
              question_categories c
            WHERE
              c.id = 'eeeeeeee-eeee-eeee-eeee-000000007802'
          )
        )::text
      FROM
        questions q
      WHERE
        q.id = 'eeeeeeee-eeee-eeee-eeee-000000007805'
    ),
    '(1,f,t)',
    'DRAFT: the project editor reads QIC, published, in its draft category QCD'
  );

SELECT
  is (
    t78_get_questions_cell (),
    '(f,t)',
    'DRAFT: get_questions as the project editor names none of QCD, QD and QIC, and names QP'
  );

-- admin_a, project A's administrator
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
        ROW (count(*), bool_or(c.draft))::text
      FROM
        question_categories c
      WHERE
        c.id = 'eeeeeeee-eeee-eeee-eeee-000000007802'
    ),
    '(1,t)',
    'DRAFT: admin_a reads draft category QCD as a draft'
  );

SELECT
  is (
    (
      SELECT
        ROW (count(*), bool_or(q.draft))::text
      FROM
        questions q
      WHERE
        q.id = 'eeeeeeee-eeee-eeee-eeee-000000007804'
    ),
    '(1,t)',
    'DRAFT: admin_a reads draft question QD as a draft'
  );

SELECT
  is (
    (
      SELECT
        ROW (
          count(*),
          bool_or(q.draft),
          (
            SELECT
              c.draft
            FROM
              question_categories c
            WHERE
              c.id = 'eeeeeeee-eeee-eeee-eeee-000000007802'
          )
        )::text
      FROM
        questions q
      WHERE
        q.id = 'eeeeeeee-eeee-eeee-eeee-000000007805'
    ),
    '(1,f,t)',
    'DRAFT: admin_a reads QIC, published, in its draft category QCD'
  );

SELECT
  is (
    t78_get_questions_cell (),
    '(f,t)',
    'DRAFT: get_questions as admin_a names none of QCD, QD and QIC, and names QP'
  );

SELECT
  is (
    ROW (
      get_questions (test_id ('project_a')) = (
        SELECT
          v
        FROM
          t78_anon_answer
      ),
      t78_names (
        get_questions (test_id ('project_a')),
        ARRAY[
          'eeeeeeee-eeee-eeee-eeee-000000007802',
          'eeeeeeee-eeee-eeee-eeee-000000007804',
          'eeeeeeee-eeee-eeee-eeee-000000007805'
        ]::uuid[]
      )
    )::text,
    '(t,f)',
    'DRAFT: get_questions as admin_a returns exactly what anon receives, without the draft rows'
  );

-- =====================================================================
-- Section 4: answers to drafts are refused with OV011
-- =====================================================================
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  throws_ok (
    format(
      $$SELECT upsert_answers('candidate', %1$L, '{"eeeeeeee-eeee-eeee-eeee-000000007804": {"value": 1}}'::jsonb, (SELECT updated_at FROM candidates WHERE id = %1$L))$$,
      test_id ('candidate_a')
    ),
    'OV011',
    'Question eeeeeeee-eeee-eeee-eeee-000000007804 is a draft and takes no answers',
    'DRAFT: candidate_a''s answer to draft question QD is refused with OV011'
  );

SELECT
  throws_ok (
    format(
      $$SELECT upsert_answers('candidate', %1$L, '{"eeeeeeee-eeee-eeee-eeee-000000007805": {"value": 1}}'::jsonb, (SELECT updated_at FROM candidates WHERE id = %1$L))$$,
      test_id ('candidate_a')
    ),
    'OV011',
    'Question eeeeeeee-eeee-eeee-eeee-000000007805 is a draft and takes no answers',
    'DRAFT: candidate_a''s answer to QIC, a question of draft category QCD, is refused with OV011'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('organization_a'),
    test_user_grants ('organization_a')
  );

SELECT
  throws_ok (
    format(
      $$SELECT upsert_answers('organization', %1$L, '{"eeeeeeee-eeee-eeee-eeee-000000007805": {"value": 1}}'::jsonb, (SELECT updated_at FROM organizations WHERE id = %1$L))$$,
      test_id ('org_a')
    ),
    'OV011',
    'Question eeeeeeee-eeee-eeee-eeee-000000007805 is a draft and takes no answers',
    'DRAFT: organization_a''s answer for org_a to QIC, a question of draft category QCD, is refused with OV011'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  throws_ok (
    format(
      $$SELECT upsert_answers('candidate', %1$L, '{"eeeeeeee-eeee-eeee-eeee-000000007804": {"value": 1}}'::jsonb, (SELECT updated_at FROM candidates WHERE id = %1$L))$$,
      test_id ('candidate_a')
    ),
    'OV011',
    'Question eeeeeeee-eeee-eeee-eeee-000000007804 is a draft and takes no answers',
    'DRAFT: admin_a''s answer for candidate_a to draft question QD is refused with OV011'
  );

SELECT
  set_config('request.jwt.claims', '', true);

SELECT
  set_config('role', 'service_role', true);

SELECT
  throws_ok (
    format(
      $$UPDATE candidates SET answers = COALESCE(answers, '{}'::jsonb) || '{"eeeeeeee-eeee-eeee-eeee-000000007804": {"value": 1}}'::jsonb WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    'OV011',
    'Question eeeeeeee-eeee-eeee-eeee-000000007804 is a draft and takes no answers',
    'DRAFT: the service role''s answer for candidate_a to draft question QD is refused with OV011'
  );

-- =====================================================================
-- Section 5: a stored answer survives its question's draft round trip
-- =====================================================================
SELECT
  reset_role ();

SELECT
  lives_ok (
    $$UPDATE questions SET draft = true WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007803'$$,
    'DRAFT: question QP, which candidate_a has answered, is made a draft'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  is (
    ROW (
      (
        upsert_answers (
          'candidate',
          test_id ('candidate_a'),
          '{"eeeeeeee-eeee-eeee-eeee-000000007806": {"value": 7}}'::jsonb,
          (
            SELECT
              updated_at
            FROM
              candidates
            WHERE
              id = test_id ('candidate_a')
          )
        ) -> 'answers'
      ) ?& ARRAY[
        'eeeeeeee-eeee-eeee-eeee-000000007803',
        'eeeeeeee-eeee-eeee-eeee-000000007806'
      ],
      t78_names (
        get_questions (test_id ('project_a')),
        ARRAY['eeeeeeee-eeee-eeee-eeee-000000007803']::uuid[]
      )
    )::text,
    '(t,f)',
    'DRAFT: candidate_a saves an answer to published QP2 and keeps its answer to QP, which get_questions no longer names'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        ROW (
          c.answers ? 'eeeeeeee-eeee-eeee-eeee-000000007803',
          (
            SELECT
              q.draft
            FROM
              questions q
            WHERE
              q.id = 'eeeeeeee-eeee-eeee-eeee-000000007803'
          )
        )::text
      FROM
        candidates c
      WHERE
        c.id = test_id ('candidate_a')
    ),
    '(t,t)',
    'DRAFT: candidate_a''s answer to QP is stored while QP is a draft'
  );

SELECT
  lives_ok (
    $$UPDATE questions SET draft = false WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007803'$$,
    'DRAFT: question QP is published again'
  );

SELECT
  is (
    (
      SELECT
        ROW (
          c.answers ? 'eeeeeeee-eeee-eeee-eeee-000000007803',
          (
            SELECT
              q.draft
            FROM
              questions q
            WHERE
              q.id = 'eeeeeeee-eeee-eeee-eeee-000000007803'
          )
        )::text
      FROM
        candidates c
      WHERE
        c.id = test_id ('candidate_a')
    ),
    '(t,f)',
    'DRAFT: candidate_a''s answer to QP is still stored once QP is published again'
  );

-- =====================================================================
-- Storage: a draft's objects are read as its row is read
--
-- One object of each of QP, QD, QIC and QCD in public-assets, and of QP and QD in private-assets. Anon lists only published QP's public object; an entity grantee of project A also reads QP's private one; the project editor reads all six.
-- =====================================================================
SELECT
  reset_role ();

INSERT INTO
  storage.objects (id, bucket_id, name)
SELECT
  gen_random_uuid(),
  o.bucket,
  test_id ('project_a')::text || '/' || o.segment || '/' || o.id || '/' || o.label || '.png'
FROM
  (
    VALUES
      (
        'public-assets',
        'questions',
        'eeeeeeee-eeee-eeee-eeee-000000007803',
        'pub-QP'
      ),
      (
        'public-assets',
        'questions',
        'eeeeeeee-eeee-eeee-eeee-000000007804',
        'pub-QD'
      ),
      (
        'public-assets',
        'questions',
        'eeeeeeee-eeee-eeee-eeee-000000007805',
        'pub-QIC'
      ),
      (
        'public-assets',
        'question_categories',
        'eeeeeeee-eeee-eeee-eeee-000000007802',
        'pub-QCD'
      ),
      (
        'private-assets',
        'questions',
        'eeeeeeee-eeee-eeee-eeee-000000007803',
        'priv-QP'
      ),
      (
        'private-assets',
        'questions',
        'eeeeeeee-eeee-eeee-eeee-000000007804',
        'priv-QD'
      )
  ) AS o (bucket, segment, id, label);

-- The labels of this section's objects the caller can select, in name order.
CREATE OR REPLACE FUNCTION t78_draft_objects () RETURNS text LANGUAGE sql STABLE AS $$
  SELECT COALESCE(string_agg(regexp_replace(o.name, '^.*/([^/]+)\.png$', '\1'), ',' ORDER BY regexp_replace(o.name, '^.*/([^/]+)\.png$', '\1')), '')
  FROM storage.objects o
  WHERE o.name LIKE public.test_id('project_a')::text || '/question%'
    AND o.name ~ '/(pub|priv)-[A-Z]+\.png$';
$$;

GRANT
EXECUTE ON FUNCTION t78_draft_objects () TO anon,
authenticated;

SELECT
  set_test_user ('anon');

SELECT
  is (
    t78_draft_objects (),
    'pub-QP',
    'DRAFT: anon lists no object of a draft question, of a question of a draft category or of a draft category'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  is (
    t78_draft_objects (),
    'priv-QP,pub-QP',
    'DRAFT: an entity grantee of the project reads no object of a draft, in either bucket'
  );

SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-0000000078e1'::uuid,
    '[]'::jsonb
  );

SELECT
  is (
    t78_draft_objects (),
    'priv-QD,priv-QP,pub-QCD,pub-QD,pub-QIC,pub-QP',
    'DRAFT: the project editor reads every object, drafts included'
  );

SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
