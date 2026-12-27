-- 84-admin-import-questions.test.sql: committing a question import in one version-checked transaction, and the read-only check of whether stored answers fit a question change
--
-- `admin_import_questions(p_project_id, p_data, p_versions)` writes the `question_categories` and `questions` items of `p_data` through bulk_import in one call. Only a holder of `project.edit_questions` on the project may call it (42501); anon has no EXECUTE. It refuses with 22023 a `p_data` that is not an object of those two collections, an item that is not an object with a text `external_id`, an item that names `project_id`, `id`, `image`, `updated_at` or an id column (`category_id`, `election_ids`, `constituency_ids`), a reference that is not `{"external_id": <text>}`, a `p_versions` that is not an array of `{kind, external_id, updated_at}` entries, and an item no entry names. It refuses with OV007 an entry whose `updated_at` differs from the stored row's, names a row the project lacks, or is null for a row that exists. Every refusal leaves the project's categories and questions unchanged. A write the database refuses later in the call -- a question without its required choices, an edit that breaks a stored answer (OV012, passed through), a reference to a category of another project -- leaves nothing written, categories created earlier in the call included. A successful call stamps `p_project_id` on every item, writes only the keys an update names, `null` clearing a key, and returns bulk_import's counts.
--
-- `admin_question_answers_fit(p_project_id, p_questions)` answers, for each submitted `{external_id, type, choices, custom_data}` naming a question of the project, whether every stored candidate and organization answer of the question fits the submitted values, by the same per-answer test the answer guard on questions applies. It writes nothing, answers no row and raises nothing for a caller without `project.edit_questions`, answers no row for an external id the project lacks, and refuses a `p_questions` that is not an array of objects with 22023.
--
-- `updated_at` is set by a trigger to the transaction's start time, which is one value for the whole file, so a stale version is written as a date long past. The two functions are reached only through `to_regprocedure` guards and dynamic SQL, so before they exist each assertion fails on its own rather than aborting the file. Every assertion runs as postgres: test_sqlstate_as switches to the named user for the one statement and back, and answers the statement's SQLSTATE without raising. Every assertion's description begins with `IMPORT: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, set_test_user, reset_role, test_sqlstate_as)
-- - 011-validation-functions.sql (validate_answer_value, private.multiple_choice_selection_fits)
-- - 103-questions.sql (question_categories, questions, validate_question_choices)
-- - 105-answers.sql (validate_question_type_change, private.question_stored_answers, private.answer_misfit_reason)
-- - 501-bulk-operations.sql (bulk_import, resolve_external_ref)
-- - 505-question-rpcs.sql (admin_question_answers_fit, admin_import_questions)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (63);

SELECT
  create_test_data ();

-- =====================================================================
-- Fixtures, as postgres
--
-- Project A: CA (question_category_a, external id `cat-a`) holding QA (question_a, `q-a`, ordinal, with an info text and a colour), QS 8401 (`q-single`, single choice y/n), QM 8402 (`q-mc`, multiple choice a/b/c, bounds 1..3) and QF 8403 (`q-free`, text, unanswered). Project B: CB (question_category_b, `cat-shared`) and CB2 8411 (`cat-b-only`). candidate_a answers QS with y and QM with a and b; org_a answers QS with n.
-- =====================================================================
SELECT
  reset_role ();

-- The uuid of a fixture name; raises on an unknown name so a typo never becomes a NULL id.
CREATE FUNCTION pg_temp.n (p_name text) RETURNS text LANGUAGE plpgsql IMMUTABLE AS $fn$
DECLARE
  v_id text;
BEGIN
  v_id := CASE p_name
    WHEN 'CA' THEN 'dddddddd-dddd-dddd-dddd-000000000013'
    WHEN 'QA' THEN 'dddddddd-dddd-dddd-dddd-000000000015'
    WHEN 'QS' THEN 'eeeeeeee-eeee-eeee-eeee-000000008401'
    WHEN 'QM' THEN 'eeeeeeee-eeee-eeee-eeee-000000008402'
    WHEN 'QF' THEN 'eeeeeeee-eeee-eeee-eeee-000000008403'
    WHEN 'CB' THEN 'dddddddd-dddd-dddd-dddd-000000000014'
    WHEN 'CB2' THEN 'eeeeeeee-eeee-eeee-eeee-000000008411'
  END;
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'pg_temp.n: unknown fixture name %', p_name;
  END IF;
  RETURN v_id;
END;
$fn$;

UPDATE question_categories
SET
  external_id = 'cat-a'
WHERE
  id = pg_temp.n ('CA')::uuid;

UPDATE question_categories
SET
  external_id = 'cat-shared'
WHERE
  id = pg_temp.n ('CB')::uuid;

INSERT INTO
  question_categories (id, project_id, name, external_id)
VALUES
  (
    pg_temp.n ('CB2')::uuid,
    test_id ('project_b'),
    '{"en":"CB2"}'::jsonb,
    'cat-b-only'
  );

UPDATE questions
SET
  external_id = 'q-a',
  info = '{"en":"Info A"}'::jsonb,
  color = '{"normal":"#123456"}'::jsonb
WHERE
  id = pg_temp.n ('QA')::uuid;

INSERT INTO
  questions (
    id,
    project_id,
    type,
    category_id,
    name,
    choices,
    custom_data,
    external_id
  )
VALUES
  (
    pg_temp.n ('QS')::uuid,
    test_id ('project_a'),
    'singleChoiceCategorical',
    pg_temp.n ('CA')::uuid,
    '{"en":"QS"}'::jsonb,
    '[{"id":"y","label":{"en":"Y"}},{"id":"n","label":{"en":"N"}}]'::jsonb,
    NULL,
    'q-single'
  ),
  (
    pg_temp.n ('QM')::uuid,
    test_id ('project_a'),
    'multipleChoiceCategorical',
    pg_temp.n ('CA')::uuid,
    '{"en":"QM"}'::jsonb,
    '[{"id":"a","label":{"en":"A"}},{"id":"b","label":{"en":"B"}},{"id":"c","label":{"en":"C"}}]'::jsonb,
    '{"minSelections":1,"maxSelections":3}'::jsonb,
    'q-mc'
  ),
  (
    pg_temp.n ('QF')::uuid,
    test_id ('project_a'),
    'text',
    pg_temp.n ('CA')::uuid,
    '{"en":"QF"}'::jsonb,
    NULL,
    NULL,
    'q-free'
  );

UPDATE candidates
SET
  answers = COALESCE(answers, '{}'::jsonb) || jsonb_build_object(
    pg_temp.n ('QS'),
    '{"value": "y"}'::jsonb,
    pg_temp.n ('QM'),
    '{"value": ["a", "b"]}'::jsonb
  )
WHERE
  id = test_id ('candidate_a');

UPDATE organizations
SET
  answers = COALESCE(answers, '{}'::jsonb) || jsonb_build_object(pg_temp.n ('QS'), '{"value": "n"}'::jsonb)
WHERE
  id = test_id ('org_a');

-- A digest of every category and question row of the named project ('a' or 'b'), versions included.
CREATE FUNCTION pg_temp.fp (p_project text) RETURNS text LANGUAGE sql AS $fn$
  SELECT md5(
    COALESCE((SELECT string_agg(to_jsonb(qc)::text, '|' ORDER BY qc.id) FROM public.question_categories qc WHERE qc.project_id = public.test_id('project_' || p_project)), '')
    || '#'
    || COALESCE((SELECT string_agg(to_jsonb(q)::text, '|' ORDER BY q.id) FROM public.questions q WHERE q.project_id = public.test_id('project_' || p_project)), '')
  );
$fn$;

-- The version evidence of a row of project A: its stored `updated_at` as PostgREST writes it, or null when the project has no such row.
CREATE FUNCTION pg_temp.ver (p_kind text, p_external_id text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_build_object(
    'kind', p_kind,
    'external_id', p_external_id,
    'updated_at', CASE p_kind
      WHEN 'category' THEN (SELECT to_jsonb(qc.updated_at) FROM public.question_categories qc WHERE qc.project_id = public.test_id('project_a') AND qc.external_id = p_external_id)
      ELSE (SELECT to_jsonb(q.updated_at) FROM public.questions q WHERE q.project_id = public.test_id('project_a') AND q.external_id = p_external_id)
    END
  );
$fn$;

-- An evidence entry with a version long past.
CREATE FUNCTION pg_temp.stale (p_kind text, p_external_id text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_build_object('kind', p_kind, 'external_id', p_external_id, 'updated_at', '2000-01-01T00:00:00+00:00');
$fn$;

-- admin_import_questions on project A as the named user: its SQLSTATE, or 'missing' while the function does not exist.
CREATE FUNCTION pg_temp.import_as (p_user text, p_data jsonb, p_versions jsonb) RETURNS text LANGUAGE plpgsql AS $fn$
BEGIN
  IF to_regprocedure('public.admin_import_questions(uuid,jsonb,jsonb)') IS NULL THEN
    RETURN 'missing';
  END IF;
  RETURN test_sqlstate_as(
    p_user,
    format(
      'SELECT public.admin_import_questions(%L::uuid, %L::jsonb, %L::jsonb)',
      public.test_id('project_a'),
      p_data,
      p_versions
    )
  );
END;
$fn$;

-- admin_import_questions as admin_a, and whether both projects' rows are as before: 'STATE|unchanged' or 'STATE|changed'.
CREATE FUNCTION pg_temp.refusal (p_data jsonb, p_versions jsonb) RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_before text := pg_temp.fp('a') || pg_temp.fp('b');
  v_state text;
BEGIN
  v_state := pg_temp.import_as('admin_a', p_data, p_versions);
  RETURN v_state || '|' || CASE WHEN pg_temp.fp('a') || pg_temp.fp('b') = v_before THEN 'unchanged' ELSE 'changed' END;
END;
$fn$;

-- admin_import_questions on project A as admin_a: its result, 'error:STATE', or 'missing'.
CREATE FUNCTION pg_temp.import_result (p_data jsonb, p_versions jsonb) RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_result jsonb;
  v_text text;
BEGIN
  IF to_regprocedure('public.admin_import_questions(uuid,jsonb,jsonb)') IS NULL THEN
    RETURN 'missing';
  END IF;
  PERFORM set_test_user('authenticated', test_user_id('admin_a'), test_user_grants('admin_a'));
  BEGIN
    EXECUTE 'SELECT public.admin_import_questions($1, $2, $3)' INTO v_result USING public.test_id('project_a'), p_data, p_versions;
    v_text := v_result::text;
  EXCEPTION WHEN OTHERS THEN
    v_text := 'error:' || SQLSTATE;
  END;
  PERFORM reset_role();
  RETURN v_text;
END;
$fn$;

-- admin_question_answers_fit on project A as the named user (or anon): 'external_id=fits' pairs in answer order, '' for no row, 'error:STATE', or 'missing'.
CREATE FUNCTION pg_temp.fits_as (p_user text, p_questions jsonb) RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_text text;
BEGIN
  IF to_regprocedure('public.admin_question_answers_fit(uuid,jsonb)') IS NULL THEN
    RETURN 'missing';
  END IF;
  IF p_user = 'anon' THEN
    PERFORM set_test_user('anon');
  ELSE
    PERFORM set_test_user('authenticated', test_user_id(p_user), test_user_grants(p_user));
  END IF;
  BEGIN
    EXECUTE format(
      'SELECT COALESCE(string_agg(f.external_id || ''='' || f.fits::text, '',''), '''') FROM public.admin_question_answers_fit(%L::uuid, %L::jsonb) AS f',
      public.test_id('project_a'),
      p_questions
    ) INTO v_text;
  EXCEPTION WHEN OTHERS THEN
    v_text := 'error:' || SQLSTATE;
  END;
  PERFORM reset_role();
  RETURN v_text;
END;
$fn$;

-- One submitted question for the fits check.
CREATE FUNCTION pg_temp.fq (
  p_external_id text,
  p_type text,
  p_choices jsonb,
  p_custom_data jsonb
) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_build_object('external_id', p_external_id, 'type', p_type, 'choices', p_choices, 'custom_data', p_custom_data);
$fn$;

-- A one-question import payload with its evidence: an update of q-a's name.
CREATE FUNCTION pg_temp.qa_name () RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT '{"questions": [{"external_id": "q-a", "name": {"en": "Renamed"}}]}'::jsonb;
$fn$;

CREATE FUNCTION pg_temp.qa_ver () RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_build_array(pg_temp.ver('question', 'q-a'));
$fn$;

-- QA's columns other than name, info and color, as one text.
CREATE FUNCTION pg_temp.qa_rest () RETURNS text LANGUAGE sql AS $fn$
  SELECT concat_ws('|', q.type, q.choices, q.category_id, q.custom_data, q.short_name, q.sort_order, q.draft, q.project_id)
  FROM public.questions q WHERE q.id = pg_temp.n('QA')::uuid;
$fn$;

-- QF's type and version, as one text.
CREATE FUNCTION pg_temp.qf_state () RETURNS text LANGUAGE sql AS $fn$
  SELECT q.type::text || '|' || q.updated_at::text FROM public.questions q WHERE q.id = pg_temp.n('QF')::uuid;
$fn$;

CREATE TEMP TABLE outcomes (name text PRIMARY KEY, v text);

INSERT INTO
  outcomes
VALUES
  ('qa_rest', pg_temp.qa_rest ()),
  ('qf_state', pg_temp.qf_state ());

-- =====================================================================
-- The functions
-- =====================================================================
SELECT
  ok (
    to_regprocedure('public.admin_import_questions(uuid,jsonb,jsonb)') IS NOT NULL
    AND to_regprocedure('public.admin_question_answers_fit(uuid,jsonb)') IS NOT NULL,
    'IMPORT: admin_import_questions(uuid, jsonb, jsonb) and admin_question_answers_fit(uuid, jsonb) exist'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          p.proname || ':' || p.prosecdef::text || ':' || p.provolatile::text,
          ','
          ORDER BY
            p.proname
        )
      FROM
        pg_proc p
        JOIN pg_namespace ns ON ns.oid = p.pronamespace
      WHERE
        ns.nspname = 'public'
        AND p.proname IN (
          'admin_import_questions',
          'admin_question_answers_fit'
        )
    ),
    'admin_import_questions:false:v,admin_question_answers_fit:false:s',
    'IMPORT: both run with invoker rights, and the fits check is STABLE'
  );

SELECT
  ok (
    to_regprocedure(
      'private.answer_misfit_reason(jsonb,question_type,jsonb,jsonb,question_type,jsonb,jsonb)'
    ) IS NOT NULL,
    'IMPORT: the per-answer test is one private helper'
  );

-- =====================================================================
-- Permission
-- =====================================================================
SELECT
  is (
    ARRAY[
      pg_temp.import_as (
        'candidate_a',
        pg_temp.qa_name (),
        pg_temp.qa_ver ()
      ),
      pg_temp.fp ('a')
    ],
    ARRAY['42501', pg_temp.fp ('a')],
    'IMPORT: a candidate of the project is refused with 42501 and nothing is written'
  );

SELECT
  is (
    pg_temp.import_as ('admin_b', pg_temp.qa_name (), pg_temp.qa_ver ()),
    '42501',
    'IMPORT: another project''s admin is refused with 42501'
  );

SELECT
  is (
    pg_temp.import_as ('anon', pg_temp.qa_name (), pg_temp.qa_ver ()),
    '42501',
    'IMPORT: anon has no EXECUTE on the import'
  );

SELECT
  is (
    pg_temp.fits_as (
      'candidate_a',
      jsonb_build_array(
        pg_temp.fq (
          'q-mc',
          'multipleChoiceCategorical',
          NULL,
          '{"minSelections":1,"maxSelections":1}'
        )
      )
    ),
    '',
    'IMPORT: the fits check answers no row and raises nothing for a candidate'
  );

SELECT
  is (
    pg_temp.fits_as (
      'admin_b',
      jsonb_build_array(
        pg_temp.fq (
          'q-mc',
          'multipleChoiceCategorical',
          NULL,
          '{"minSelections":1,"maxSelections":1}'
        )
      )
    ),
    '',
    'IMPORT: the fits check answers no row and raises nothing for another project''s admin'
  );

SELECT
  is (
    pg_temp.fits_as (
      'anon',
      jsonb_build_array(pg_temp.fq ('q-free', 'number', NULL, NULL))
    ),
    'error:42501',
    'IMPORT: anon has no EXECUTE on the fits check'
  );

-- =====================================================================
-- Shapes: 22023, nothing written
-- =====================================================================
SELECT
  is (
    pg_temp.refusal ('[]'::jsonb, '[]'::jsonb),
    '22023|unchanged',
    'IMPORT: a p_data that is not an object is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (NULL, '[]'::jsonb),
    '22023|unchanged',
    'IMPORT: a NULL p_data is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal ('{"candidates": []}'::jsonb, '[]'::jsonb),
    '22023|unchanged',
    'IMPORT: a collection other than question_categories and questions is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal ('{"questions": {}}'::jsonb, '[]'::jsonb),
    '22023|unchanged',
    'IMPORT: a collection that is not an array is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (
      '{"questions": ["q-a"]}'::jsonb,
      pg_temp.qa_ver ()
    ),
    '22023|unchanged',
    'IMPORT: an item that is not an object is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (
      '{"questions": [{"external_id": 7, "name": {"en": "X"}}]}'::jsonb,
      pg_temp.qa_ver ()
    ),
    '22023|unchanged',
    'IMPORT: an item without a text external_id is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (
      jsonb_build_object(
        'questions',
        jsonb_build_array(
          jsonb_build_object(
            'external_id',
            'q-a',
            'project_id',
            test_id ('project_b')
          )
        )
      ),
      pg_temp.qa_ver ()
    ),
    '22023|unchanged',
    'IMPORT: an item naming project_id is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (
      jsonb_build_object(
        'questions',
        jsonb_build_array(
          jsonb_build_object('external_id', 'q-a', 'id', pg_temp.n ('QS'))
        )
      ),
      pg_temp.qa_ver ()
    ),
    '22023|unchanged',
    'IMPORT: an item naming id is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (
      '{"questions": [{"external_id": "q-a", "image": {"path": "x.png"}}]}'::jsonb,
      pg_temp.qa_ver ()
    ),
    '22023|unchanged',
    'IMPORT: an item naming image is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (
      '{"questions": [{"external_id": "q-a", "updated_at": "2000-01-01T00:00:00Z"}]}'::jsonb,
      pg_temp.qa_ver ()
    ),
    '22023|unchanged',
    'IMPORT: an item naming updated_at is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (
      jsonb_build_object(
        'questions',
        jsonb_build_array(
          jsonb_build_object(
            'external_id',
            'q-a',
            'category_id',
            pg_temp.n ('CA')
          )
        )
      ),
      pg_temp.qa_ver ()
    ),
    '22023|unchanged',
    'IMPORT: an item naming category_id is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (
      jsonb_build_object(
        'questions',
        jsonb_build_array(
          jsonb_build_object(
            'external_id',
            'q-a',
            'election_ids',
            jsonb_build_array(test_id ('election_a'))
          )
        )
      ),
      pg_temp.qa_ver ()
    ),
    '22023|unchanged',
    'IMPORT: an item naming election_ids is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (
      '{"questions": [{"external_id": "q-a", "category": "cat-a"}]}'::jsonb,
      pg_temp.qa_ver ()
    ),
    '22023|unchanged',
    'IMPORT: a category reference that is a string is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (
      jsonb_build_object(
        'questions',
        jsonb_build_array(
          jsonb_build_object(
            'external_id',
            'q-a',
            'category',
            jsonb_build_object('id', pg_temp.n ('CA'))
          )
        )
      ),
      pg_temp.qa_ver ()
    ),
    '22023|unchanged',
    'IMPORT: a category reference that is a uuid object is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (
      '{"questions": [{"external_id": "q-a", "category": {"external_id": "cat-a", "id": "x"}}]}'::jsonb,
      pg_temp.qa_ver ()
    ),
    '22023|unchanged',
    'IMPORT: a category reference with a key besides external_id is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (
      jsonb_build_object(
        'questions',
        jsonb_build_array(
          jsonb_build_object(
            'external_id',
            'q-a',
            'elections',
            jsonb_build_array(test_id ('election_a'))
          )
        )
      ),
      pg_temp.qa_ver ()
    ),
    '22023|unchanged',
    'IMPORT: an elections entry that is not {external_id} is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (
      '{"question_categories": [{"external_id": "cat-a", "constituencies": {"external_id": "c"}}]}'::jsonb,
      jsonb_build_array(pg_temp.ver ('category', 'cat-a'))
    ),
    '22023|unchanged',
    'IMPORT: a constituencies value that is not an array is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (pg_temp.qa_name (), '{}'::jsonb),
    '22023|unchanged',
    'IMPORT: a p_versions that is not an array is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (
      pg_temp.qa_name (),
      jsonb_build_array(pg_temp.ver ('question', 'q-a') - 'kind')
    ),
    '22023|unchanged',
    'IMPORT: a version entry without kind is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (
      pg_temp.qa_name (),
      jsonb_build_array(pg_temp.ver ('question', 'q-a') - 'external_id')
    ),
    '22023|unchanged',
    'IMPORT: a version entry without external_id is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (
      pg_temp.qa_name (),
      jsonb_build_array(
        pg_temp.ver ('question', 'q-a') || '{"kind": "candidate"}'::jsonb
      )
    ),
    '22023|unchanged',
    'IMPORT: a version entry of another kind is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (
      pg_temp.qa_name (),
      jsonb_build_array(
        pg_temp.ver ('question', 'q-a') || '{"updated_at": "not a time"}'::jsonb
      )
    ),
    '22023|unchanged',
    'IMPORT: a version that is not a timestamp is refused with 22023'
  );

SELECT
  is (
    pg_temp.refusal (pg_temp.qa_name (), '[]'::jsonb),
    '22023|unchanged',
    'IMPORT: an item no version entry names is refused with 22023'
  );

-- =====================================================================
-- Staleness: OV007, nothing written
-- =====================================================================
SELECT
  is (
    pg_temp.refusal (
      '{"question_categories": [{"external_id": "cat-a", "name": {"en": "Changed"}}]}'::jsonb,
      jsonb_build_array(pg_temp.stale ('category', 'cat-a'))
    ),
    'OV007|unchanged',
    'IMPORT: a category whose version differs from the evidence is refused with OV007'
  );

SELECT
  is (
    pg_temp.refusal (
      pg_temp.qa_name (),
      jsonb_build_array(pg_temp.stale ('question', 'q-a'))
    ),
    'OV007|unchanged',
    'IMPORT: a question whose version differs from the evidence is refused with OV007'
  );

SELECT
  is (
    pg_temp.refusal (
      pg_temp.qa_name (),
      '[{"kind": "question", "external_id": "q-a", "updated_at": null}]'::jsonb
    ),
    'OV007|unchanged',
    'IMPORT: a create whose external id now exists is refused with OV007'
  );

SELECT
  is (
    pg_temp.refusal (
      '{"questions": [{"external_id": "q-ghost", "name": {"en": "Ghost"}}]}'::jsonb,
      jsonb_build_array(pg_temp.stale ('question', 'q-ghost'))
    ),
    'OV007|unchanged',
    'IMPORT: evidence naming an external id the project lacks is refused with OV007'
  );

-- =====================================================================
-- All or nothing
-- =====================================================================
SELECT
  is (
    (
      SELECT
        ARRAY[
          (r.s NOT IN ('00000', 'missing'))::text,
          split_part(r.v, '|', 2),
          EXISTS (
            SELECT
              1
            FROM
              question_categories
            WHERE
              project_id = test_id ('project_a')
              AND external_id = 'auto-1'
          )::text
        ]
      FROM
        (
          SELECT
            pg_temp.refusal (
              jsonb_build_object(
                'question_categories',
                '[{"external_id": "auto-1", "draft": true, "sort_order": 5}]'::jsonb,
                'questions',
                '[
                  {"external_id": "q-new", "type": "text", "category": {"external_id": "auto-1"}, "name": {"en": "New"}, "draft": true, "sort_order": 0},
                  {"external_id": "q-a", "name": {"en": "Renamed"}},
                  {"external_id": "q-bad", "type": "singleChoiceOrdinal", "category": {"external_id": "cat-a"}, "name": {"en": "Bad"}, "draft": true, "sort_order": 9}
                ]'::jsonb
              ),
              jsonb_build_array(
                pg_temp.ver ('category', 'auto-1'),
                pg_temp.ver ('question', 'q-new'),
                pg_temp.ver ('question', 'q-a'),
                pg_temp.ver ('question', 'q-bad')
              )
            ) AS v
        ) AS x,
        LATERAL (
          SELECT
            split_part(x.v, '|', 1) AS s,
            x.v
        ) AS r
    ),
    ARRAY['true', 'unchanged', 'false'],
    'IMPORT: a later row the database refuses leaves no auto category, no created question and no update'
  );

SELECT
  is (
    pg_temp.refusal (
      '{"questions": [{"external_id": "q-single", "type": "number", "choices": null}]}'::jsonb,
      jsonb_build_array(pg_temp.ver ('question', 'q-single'))
    ),
    'OV012|unchanged',
    'IMPORT: a type change a stored answer does not fit is refused with OV012 and nothing is written'
  );

SELECT
  is (
    (
      SELECT
        ARRAY[
          (split_part(v, '|', 1) NOT IN ('00000', 'missing'))::text,
          split_part(v, '|', 2)
        ]
      FROM
        (
          SELECT
            pg_temp.refusal (
              '{"questions": [{"external_id": "q-cross2", "type": "text", "category": {"external_id": "cat-b-only"}, "name": {"en": "X"}, "draft": true, "sort_order": 0}]}'::jsonb,
              jsonb_build_array(pg_temp.ver ('question', 'q-cross2'))
            ) AS v
        ) AS x
    ),
    ARRAY['true', 'unchanged'],
    'IMPORT: a category external id only another project has is refused, never resolved to that project''s row'
  );

-- =====================================================================
-- A successful import
-- =====================================================================
SELECT
  is (
    pg_temp.import_result (
      jsonb_build_object(
        'question_categories',
        '[{"external_id": "auto-1", "draft": true, "sort_order": 5}]'::jsonb,
        'questions',
        '[
          {"external_id": "q-new", "type": "text", "category": {"external_id": "auto-1"}, "name": {"en": "New"}, "draft": true, "sort_order": 0},
          {"external_id": "q-a", "name": {"en": "Renamed"}, "info": null, "color": null}
        ]'::jsonb
      ),
      jsonb_build_array(
        pg_temp.ver ('category', 'auto-1'),
        pg_temp.ver ('question', 'q-new'),
        pg_temp.ver ('question', 'q-a')
      )
    ),
    '{"questions": {"created": 1, "updated": 1}, "question_categories": {"created": 1, "updated": 0}}',
    'IMPORT: an import creating a draft category and a question in it and updating another question returns the counts'
  );

SELECT
  is (
    (
      SELECT
        ARRAY[
          qc.project_id::text,
          qc.draft::text,
          qc.sort_order::text
        ]
      FROM
        question_categories qc
      WHERE
        qc.external_id = 'auto-1'
    ),
    ARRAY[test_id ('project_a')::text, 'true', '5'],
    'IMPORT: the auto category is a draft of p_project_id'
  );

SELECT
  is (
    (
      SELECT
        ARRAY[
          q.project_id::text,
          (q.category_id = qc.id)::text,
          q.draft::text
        ]
      FROM
        questions q
        JOIN question_categories qc ON qc.external_id = 'auto-1'
      WHERE
        q.external_id = 'q-new'
    ),
    ARRAY[test_id ('project_a')::text, 'true', 'true'],
    'IMPORT: the created question is in p_project_id and in the auto category'
  );

SELECT
  is (
    (
      SELECT
        ARRAY[
          q.name::text,
          (q.info IS NULL)::text,
          (q.color IS NULL)::text
        ]
      FROM
        questions q
      WHERE
        q.id = pg_temp.n ('QA')::uuid
    ),
    ARRAY['{"en": "Renamed"}', 'true', 'true'],
    'IMPORT: the update writes the new name and clears info and color with null'
  );

SELECT
  is (
    ARRAY[
      pg_temp.qa_rest (),
      (
        SELECT
          name::text
        FROM
          questions
        WHERE
          id = pg_temp.n ('QA')::uuid
      )
    ],
    ARRAY[
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'qa_rest'
      ),
      '{"en": "Renamed"}'
    ],
    'IMPORT: the update leaves every other column of the question, its type and choices included, as stored'
  );

SELECT
  is (
    (
      SELECT
        ARRAY[
          pg_temp.import_result (
            '{"question_categories": [{"external_id": "cat-shared", "draft": true, "sort_order": 9}], "questions": [{"external_id": "q-cross", "type": "text", "category": {"external_id": "cat-shared"}, "name": {"en": "Cross"}, "draft": true, "sort_order": 0}]}'::jsonb,
            jsonb_build_array(
              pg_temp.ver ('category', 'cat-shared'),
              pg_temp.ver ('question', 'q-cross')
            )
          ),
          b.before
        ]
      FROM
        (
          SELECT
            pg_temp.fp ('b') AS before
        ) AS b
    ),
    ARRAY[
      '{"questions": {"created": 1, "updated": 0}, "question_categories": {"created": 1, "updated": 0}}',
      pg_temp.fp ('b')
    ],
    'IMPORT: a category external id another project also has creates the category in p_project_id and leaves the other project alone'
  );

SELECT
  is (
    (
      SELECT
        ARRAY[
          (q.category_id = qc.id)::text,
          (q.category_id = pg_temp.n ('CB')::uuid)::text
        ]
      FROM
        questions q
        JOIN question_categories qc ON qc.external_id = 'cat-shared'
        AND qc.project_id = test_id ('project_a')
      WHERE
        q.external_id = 'q-cross'
    ),
    ARRAY['true', 'false'],
    'IMPORT: the question resolves to p_project_id''s category, never the other project''s row'
  );

-- =====================================================================
-- The fits check
-- =====================================================================
SELECT
  is (
    pg_temp.fits_as (
      'admin_a',
      jsonb_build_array(
        pg_temp.fq (
          'q-single',
          'singleChoiceCategorical',
          '[{"id":"y","label":{"en":"Yes"}},{"id":"n","label":{"en":"No"}}]',
          NULL
        )
      )
    ),
    'q-single=true',
    'IMPORT: relabelling choices every answer still names fits'
  );

SELECT
  is (
    pg_temp.fits_as (
      'admin_a',
      jsonb_build_array(
        pg_temp.fq (
          'q-single',
          'singleChoiceCategorical',
          '[{"id":"y","label":{"en":"Yes"}},{"id":"m","label":{"en":"Maybe"}}]',
          NULL
        )
      )
    ),
    'q-single=false',
    'IMPORT: removing a choice an organization answer names does not fit'
  );

SELECT
  is (
    pg_temp.fits_as (
      'admin_a',
      jsonb_build_array(pg_temp.fq ('q-single', 'number', NULL, NULL))
    ),
    'q-single=false',
    'IMPORT: a type change the answers do not fit does not fit'
  );

SELECT
  is (
    (
      SELECT
        ARRAY[
          pg_temp.fits_as (
            'admin_a',
            jsonb_build_array(
              pg_temp.fq (
                'q-mc',
                'multipleChoiceCategorical',
                '[{"id":"a","label":{"en":"A"}},{"id":"b","label":{"en":"B"}},{"id":"c","label":{"en":"C"}}]',
                '{"minSelections":1,"maxSelections":1}'
              )
            )
          ),
          b.before
        ]
      FROM
        (
          SELECT
            pg_temp.fp ('a') AS before
        ) AS b
    ),
    ARRAY['q-mc=false', pg_temp.fp ('a')],
    'IMPORT: a bound tightening that newly breaks an answer does not fit, and the check writes nothing'
  );

SELECT
  is (
    pg_temp.fits_as (
      'admin_a',
      jsonb_build_array(
        pg_temp.fq (
          'q-mc',
          'multipleChoiceCategorical',
          '[{"id":"a","label":{"en":"A"}},{"id":"b","label":{"en":"B"}},{"id":"c","label":{"en":"C"}}]',
          '{"minSelections":1}'
        )
      )
    ),
    'q-mc=true',
    'IMPORT: a bound loosening fits'
  );

SELECT
  is (
    pg_temp.fits_as (
      'admin_a',
      jsonb_build_array(
        pg_temp.fq (
          'q-mc',
          'multipleChoiceCategorical',
          '[{"id":"a","label":{"en":"A"}},{"id":"b","label":{"en":"B"}},{"id":"c","label":{"en":"C"}}]',
          '{"minSelections":1,"maxSelections":3}'
        )
      )
    ),
    'q-mc=true',
    'IMPORT: the stored values fit'
  );

SELECT
  is (
    pg_temp.fits_as (
      'admin_a',
      jsonb_build_array(pg_temp.fq ('q-free', 'number', NULL, NULL))
    ),
    'q-free=true',
    'IMPORT: a question nobody answered fits any change'
  );

SELECT
  is (
    pg_temp.fits_as (
      'admin_a',
      jsonb_build_array(pg_temp.fq ('q-nowhere', 'number', NULL, NULL))
    ),
    '',
    'IMPORT: an external id the project lacks answers no row'
  );

SELECT
  is (
    pg_temp.fits_as (
      'admin_a',
      jsonb_build_array(
        pg_temp.fq ('q-free', 'number', NULL, NULL),
        pg_temp.fq ('q-single', 'number', NULL, NULL)
      )
    ),
    'q-free=true,q-single=false',
    'IMPORT: several questions are answered one row each, in the order submitted'
  );

SELECT
  is (
    pg_temp.fits_as ('admin_a', '{}'::jsonb),
    'error:22023',
    'IMPORT: a p_questions that is not an array is refused with 22023'
  );

SELECT
  is (
    pg_temp.fits_as (
      'admin_a',
      '[{"external_id": "q-free", "type": "nonsense"}]'::jsonb
    ),
    'error:22023',
    'IMPORT: an unknown question type is refused with 22023'
  );

SELECT
  is (
    ARRAY[
      pg_temp.fits_as (
        'admin_a',
        jsonb_build_array(pg_temp.fq ('q-free', 'number', NULL, NULL))
      ),
      pg_temp.qf_state ()
    ],
    ARRAY[
      'q-free=true',
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'qf_state'
      )
    ],
    'IMPORT: the fits check changes no row: the question keeps its type and version'
  );

-- =====================================================================
-- Trigger parity
-- =====================================================================
SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'UPDATE public.questions SET custom_data = %L::jsonb WHERE id = %L',
        '{"minSelections":1,"maxSelections":1}',
        pg_temp.n ('QM')
      )
    ),
    'OV012',
    'IMPORT: the answer guard still refuses the bound tightening the fits check reports, with OV012'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'UPDATE public.questions SET choices = %L::jsonb WHERE id = %L',
        '[{"id":"y","label":{"en":"Yes"}},{"id":"m","label":{"en":"Maybe"}}]',
        pg_temp.n ('QS')
      )
    ),
    'OV012',
    'IMPORT: the answer guard still refuses removing a choice an answer names, with OV012'
  );

SELECT
  set_config(
    'request.headers',
    '{"x-openvaa-confirm": "answers"}',
    true
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'UPDATE public.questions SET custom_data = %L::jsonb WHERE id = %L',
        '{"minSelections":1}',
        pg_temp.n ('QM')
      )
    ),
    '00000',
    'IMPORT: the answer guard accepts the loosening the fits check reports as fitting'
  );

-- =====================================================================
-- Scope lists
-- =====================================================================
SELECT
  is (
    pg_temp.import_result (
      '{"questions": [{"external_id": "q-a", "elections": null, "constituencies": null}]}'::jsonb,
      pg_temp.qa_ver ()
    ),
    '{"questions": {"created": 0, "updated": 1}, "question_categories": {"created": 0, "updated": 0}}',
    'IMPORT: an import clearing a question''s elections and constituencies with null is written'
  );

SELECT
  is (
    (
      SELECT
        ARRAY[q.election_ids::text, q.constituency_ids::text]
      FROM
        questions q
      WHERE
        q.id = pg_temp.n ('QA')::uuid
    ),
    ARRAY['[]', '[]'],
    'IMPORT: an item with "elections": null and "constituencies": null stores [], meaning all'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
