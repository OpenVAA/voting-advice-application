-- 81-question-integrity-guards.test.sql: the category tenancy of a question, stored-answer protection for multiple-choice bounds, answer counts and the question version guard
--
-- A question names a category of its own project, whoever writes it: an insert or an update naming another project's category, by UUID or through bulk_import's bare-UUID reference, is refused with SQLSTATE 23514, a bulk_import reference by external id resolves only within the item's project, and a category holding questions cannot move to another project. Tightening a multiple-choice question's selection bounds is refused with OV012 when a stored candidate or organization answer that fitted the old effective bounds no longer fits the new ones; loosening is accepted, an answer already outside the old bounds and an empty-array answer never refuse, every other "stored answers would break" refusal of a question edit carries OV012 too, and relabelling an answered question's choices, every id kept, is accepted and keeps its answers. `public.multiple_choice_selection_fits` states the effective-bounds rule of the data model. `admin_question_answer_counts` answers, to a holder of `project.edit_questions` only, the number of candidates and of organizations holding an answer entry for each question of the project, drafts included. An update of a question or a category that names `updated_at` must name the stored one, or it is refused with OV007; an update that does not name it is not checked. Every write a guard decides runs as dynamic SQL inside an assertion, or through pg_temp.sqlstate_of, which answers the SQLSTATE and never raises; every "accepted" fact is asserted together with a refusal fact, and the two new functions are reached only through `to_regprocedure` guards or dynamic SQL, so before the guards exist each assertion fails on its own rather than aborting the file. Every assertion's description begins with `GUARD: `.
--
-- `updated_at` is set by a trigger to the transaction's start time, which is one value for the whole file. pg_temp.backdate moves a row's version an hour back with that trigger and the version guard disabled, so the version read after it is the stored one and the version from before it is a stale one.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, set_test_user, reset_role)
-- - 011-validation-functions.sql (validate_answer_value, multiple_choice_selection_fits)
-- - 103-questions.sql (question_categories, questions, validate_question_category_project, enforce_row_version)
-- - 105-answers.sql (validate_question_type_change)
-- - 501-bulk-operations.sql (bulk_import, resolve_external_ref)
-- - 504-admin-rpcs.sql (merge_question_custom_data, merge_question_custom_data_locale)
-- - 505-question-rpcs.sql (admin_question_answer_counts)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (39);

SELECT
  create_test_data ();

-- =====================================================================
-- Fixtures, as postgres
--
-- Project A: QC_A 01 (external id `guard_cat_shared`) and QC_A2 02, and an empty category QC_E 11. Project B: QC_B_ONLY 03 (external id `guard_cat_b_only`) and QC_B_SHARED 04 (external id `guard_cat_shared`). In QC_A: the multiple-choice questions QM 05 (bounds 1..3) and QL 06 (bounds 2..3) and QE 10 (bounds 1..3), the ranking QR 07, the single-choice QS 08 (external id `guard_q_s`) and the draft QD 09. Questions inserted by the assertions take ids 21 onwards.
--
-- Stored answers: candidate_a answers QM with three choices, QL with four (outside its bounds), QR with a full ranking and QS; candidate_a2 answers QM and QE with an empty array and QS; org_a answers QM with two choices, QL with one (outside its bounds) and QS. Nothing in the file changes an answer, so the counts below hold whenever they are read.
-- =====================================================================
SELECT
  reset_role ();

INSERT INTO
  question_categories (id, project_id, name, external_id)
VALUES
  (
    'eeeeeeee-eeee-eeee-eeee-000000007901',
    test_id ('project_a'),
    '{"en":"QC_A"}'::jsonb,
    'guard_cat_shared'
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000007902',
    test_id ('project_a'),
    '{"en":"QC_A2"}'::jsonb,
    NULL
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000007903',
    test_id ('project_b'),
    '{"en":"QC_B_ONLY"}'::jsonb,
    'guard_cat_b_only'
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000007904',
    test_id ('project_b'),
    '{"en":"QC_B_SHARED"}'::jsonb,
    'guard_cat_shared'
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000007911',
    test_id ('project_a'),
    '{"en":"QC_E"}'::jsonb,
    NULL
  );

INSERT INTO
  questions (
    id,
    project_id,
    type,
    category_id,
    name,
    choices,
    custom_data,
    external_id,
    draft
  )
VALUES
  (
    'eeeeeeee-eeee-eeee-eeee-000000007905',
    test_id ('project_a'),
    'multipleChoiceCategorical',
    'eeeeeeee-eeee-eeee-eeee-000000007901',
    '{"en":"QM"}'::jsonb,
    '[{"id":"c1"},{"id":"c2"},{"id":"c3"},{"id":"c4"}]'::jsonb,
    '{"minSelections": 1, "maxSelections": 3}'::jsonb,
    NULL,
    false
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000007906',
    test_id ('project_a'),
    'multipleChoiceCategorical',
    'eeeeeeee-eeee-eeee-eeee-000000007901',
    '{"en":"QL"}'::jsonb,
    '[{"id":"c1"},{"id":"c2"},{"id":"c3"},{"id":"c4"}]'::jsonb,
    '{"minSelections": 2, "maxSelections": 3}'::jsonb,
    NULL,
    false
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000007907',
    test_id ('project_a'),
    'preferenceOrder',
    'eeeeeeee-eeee-eeee-eeee-000000007901',
    '{"en":"QR"}'::jsonb,
    '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb,
    NULL,
    NULL,
    false
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000007908',
    test_id ('project_a'),
    'singleChoiceCategorical',
    'eeeeeeee-eeee-eeee-eeee-000000007901',
    '{"en":"QS"}'::jsonb,
    '[{"id":"y"},{"id":"n"}]'::jsonb,
    NULL,
    'guard_q_s',
    false
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000007909',
    test_id ('project_a'),
    'number',
    'eeeeeeee-eeee-eeee-eeee-000000007901',
    '{"en":"QD"}'::jsonb,
    NULL,
    NULL,
    NULL,
    true
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000007910',
    test_id ('project_a'),
    'multipleChoiceCategorical',
    'eeeeeeee-eeee-eeee-eeee-000000007901',
    '{"en":"QE"}'::jsonb,
    '[{"id":"c1"},{"id":"c2"},{"id":"c3"},{"id":"c4"}]'::jsonb,
    '{"minSelections": 1, "maxSelections": 3}'::jsonb,
    NULL,
    false
  );

UPDATE candidates
SET
  answers = COALESCE(answers, '{}'::jsonb) || jsonb_build_object(
    'eeeeeeee-eeee-eeee-eeee-000000007905',
    '{"value": ["c1","c2","c3"]}'::jsonb,
    'eeeeeeee-eeee-eeee-eeee-000000007906',
    '{"value": ["c1","c2","c3","c4"]}'::jsonb,
    'eeeeeeee-eeee-eeee-eeee-000000007907',
    '{"value": ["a","b","c"]}'::jsonb,
    'eeeeeeee-eeee-eeee-eeee-000000007908',
    '{"value": "y"}'::jsonb
  )
WHERE
  id = test_id ('candidate_a');

UPDATE candidates
SET
  answers = COALESCE(answers, '{}'::jsonb) || jsonb_build_object(
    'eeeeeeee-eeee-eeee-eeee-000000007905',
    '{"value": []}'::jsonb,
    'eeeeeeee-eeee-eeee-eeee-000000007910',
    '{"value": []}'::jsonb,
    'eeeeeeee-eeee-eeee-eeee-000000007908',
    '{"value": "n"}'::jsonb
  )
WHERE
  id = test_id ('candidate_a2');

UPDATE organizations
SET
  answers = COALESCE(answers, '{}'::jsonb) || jsonb_build_object(
    'eeeeeeee-eeee-eeee-eeee-000000007905',
    '{"value": ["c1","c2"]}'::jsonb,
    'eeeeeeee-eeee-eeee-eeee-000000007906',
    '{"value": ["c1"]}'::jsonb,
    'eeeeeeee-eeee-eeee-eeee-000000007908',
    '{"value": "y"}'::jsonb
  )
WHERE
  id = test_id ('org_a');

-- A project editor of project A: one `auth.users` row and one project-scope `grants` row, rolled back with the transaction.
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
    'cccccccc-cccc-cccc-cccc-0000000079e1',
    '00000000-0000-0000-0000-000000000000',
    'guard_editor_a@test.com',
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
    'cccccccc-cccc-cccc-cccc-0000000079e1',
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  );

-- Runs one statement and answers its SQLSTATE, '00000' when it succeeds; a successful write persists.
CREATE FUNCTION pg_temp.sqlstate_of (p_sql text) RETURNS text LANGUAGE plpgsql AS $fn$
BEGIN
  EXECUTE p_sql;
  RETURN '00000';
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE;
END;
$fn$;

-- Runs one statement and answers its error message, NULL when it succeeds.
CREATE FUNCTION pg_temp.error_of (p_sql text) RETURNS text LANGUAGE plpgsql AS $fn$
BEGIN
  EXECUTE p_sql;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLERRM;
END;
$fn$;

-- public.multiple_choice_selection_fits, or NULL while it does not exist.
CREATE FUNCTION pg_temp.fits (
  p_value jsonb,
  p_choices jsonb,
  p_custom_data jsonb
) RETURNS boolean LANGUAGE plpgsql AS $fn$
DECLARE
  v_fits boolean;
BEGIN
  IF to_regprocedure('public.multiple_choice_selection_fits(jsonb,jsonb,jsonb)') IS NULL THEN
    RETURN NULL;
  END IF;
  EXECUTE 'SELECT public.multiple_choice_selection_fits($1, $2, $3)' INTO v_fits USING p_value, p_choices, p_custom_data;
  RETURN v_fits;
END;
$fn$;

-- The caller's `admin_question_answer_counts` of project A for the five counted fixture questions, as `{question id: [candidates, organizations]}`, or NULL while the function does not exist.
CREATE FUNCTION pg_temp.counts () RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_counts jsonb;
BEGIN
  IF to_regprocedure('public.admin_question_answer_counts(uuid)') IS NULL THEN
    RETURN NULL;
  END IF;
  EXECUTE $q$
    SELECT COALESCE(jsonb_object_agg(r.question_id::text, jsonb_build_array(r.candidate_count, r.organization_count)), '{}'::jsonb)
    FROM public.admin_question_answer_counts($1) AS r
    WHERE r.question_id = ANY ($2)
  $q$
  INTO v_counts
  USING
    public.test_id('project_a'),
    ARRAY[
      'eeeeeeee-eeee-eeee-eeee-000000007905',
      'eeeeeeee-eeee-eeee-eeee-000000007906',
      'eeeeeeee-eeee-eeee-eeee-000000007907',
      'eeeeeeee-eeee-eeee-eeee-000000007908',
      'eeeeeeee-eeee-eeee-eeee-000000007909'
    ]::uuid[];
  RETURN v_counts;
END;
$fn$;

-- Moves one row's version an hour back with `set_updated_at` and every trigger of the version guard disabled, found by function so a renamed guard trigger is disabled too, and answers the stored version.
CREATE FUNCTION pg_temp.backdate (p_table text, p_id uuid) RETURNS timestamptz LANGUAGE plpgsql AS $fn$
DECLARE
  v_triggers text[];
  v_trigger text;
  v_version timestamptz;
BEGIN
  SELECT COALESCE(array_agg(tgname::text), ARRAY[]::text[]) INTO v_triggers
  FROM pg_trigger
  WHERE tgrelid = ('public.' || p_table)::regclass AND NOT tgisinternal AND tgfoid = to_regproc('public.enforce_row_version');
  v_triggers := v_triggers || 'set_updated_at'::text;
  FOREACH v_trigger IN ARRAY v_triggers LOOP
    EXECUTE format('ALTER TABLE public.%I DISABLE TRIGGER %I', p_table, v_trigger);
  END LOOP;
  EXECUTE format('UPDATE public.%I SET updated_at = now() - interval ''1 hour'' WHERE id = $1 RETURNING updated_at', p_table)
    INTO v_version USING p_id;
  FOREACH v_trigger IN ARRAY v_triggers LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE TRIGGER %I', p_table, v_trigger);
  END LOOP;
  RETURN v_version;
END;
$fn$;

-- Outcomes and versions this file reads, kept across role changes.
CREATE TEMP TABLE outcomes (name text PRIMARY KEY, v text);

CREATE TEMP TABLE versions (name text PRIMARY KEY, version timestamptz);

GRANT ALL ON outcomes TO anon,
authenticated,
service_role;

GRANT ALL ON versions TO anon,
authenticated,
service_role;

-- =====================================================================
-- Section 1: the effective-bounds rule agrees with the data model
--
-- Four choices. Neither bound set gives 1..4; a minSelections below 1 counts as 1; a bound above the choice count is clamped to it; a value that is null, not an array or an empty array never fits.
-- =====================================================================
SELECT
  is (
    ARRAY[
      pg_temp.fits (
        '[]'::jsonb,
        '[{"id":"c1"},{"id":"c2"},{"id":"c3"},{"id":"c4"}]'::jsonb,
        NULL
      ),
      pg_temp.fits (
        '["c1"]'::jsonb,
        '[{"id":"c1"},{"id":"c2"},{"id":"c3"},{"id":"c4"}]'::jsonb,
        NULL
      ),
      pg_temp.fits (
        '["c1","c2","c3","c4"]'::jsonb,
        '[{"id":"c1"},{"id":"c2"},{"id":"c3"},{"id":"c4"}]'::jsonb,
        '{}'::jsonb
      ),
      pg_temp.fits (
        '["c1"]'::jsonb,
        '[{"id":"c1"},{"id":"c2"},{"id":"c3"},{"id":"c4"}]'::jsonb,
        '{"minSelections": 0}'::jsonb
      ),
      pg_temp.fits (
        '["c1","c2","c3","c4"]'::jsonb,
        '[{"id":"c1"},{"id":"c2"},{"id":"c3"},{"id":"c4"}]'::jsonb,
        '{"minSelections": 6}'::jsonb
      ),
      pg_temp.fits (
        '["c1","c2","c3","c4"]'::jsonb,
        '[{"id":"c1"},{"id":"c2"},{"id":"c3"},{"id":"c4"}]'::jsonb,
        '{"maxSelections": 9}'::jsonb
      ),
      pg_temp.fits (
        '["c1"]'::jsonb,
        '[{"id":"c1"},{"id":"c2"},{"id":"c3"},{"id":"c4"}]'::jsonb,
        '{"minSelections": 2}'::jsonb
      ),
      pg_temp.fits (
        '["c1","c2"]'::jsonb,
        '[{"id":"c1"},{"id":"c2"},{"id":"c3"},{"id":"c4"}]'::jsonb,
        '{"minSelections": 2}'::jsonb
      ),
      pg_temp.fits (
        '["c1","c2"]'::jsonb,
        '[{"id":"c1"},{"id":"c2"},{"id":"c3"},{"id":"c4"}]'::jsonb,
        '{"maxSelections": 2}'::jsonb
      ),
      pg_temp.fits (
        '["c1","c2","c3"]'::jsonb,
        '[{"id":"c1"},{"id":"c2"},{"id":"c3"},{"id":"c4"}]'::jsonb,
        '{"maxSelections": 2}'::jsonb
      ),
      pg_temp.fits (
        '["c1"]'::jsonb,
        '[{"id":"c1"},{"id":"c2"},{"id":"c3"},{"id":"c4"}]'::jsonb,
        '{"maxSelections": 0}'::jsonb
      ),
      pg_temp.fits (
        'null'::jsonb,
        '[{"id":"c1"},{"id":"c2"},{"id":"c3"},{"id":"c4"}]'::jsonb,
        NULL
      )
    ],
    ARRAY[
      false,
      true,
      true,
      true,
      true,
      true,
      false,
      true,
      true,
      false,
      false,
      false
    ],
    'GUARD: multiple_choice_selection_fits agrees with the data model''s effective selection bounds'
  );

-- =====================================================================
-- Section 2: multiple-choice bounds over stored answers, as postgres
-- =====================================================================
SELECT
  throws_ok (
    $$UPDATE questions SET custom_data = '{"minSelections": 1, "maxSelections": 2}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007905'$$,
    'OV012',
    NULL,
    'GUARD: lowering maxSelections below a stored candidate answer that fitted is refused with OV012'
  );

SELECT
  throws_like (
    $$UPDATE questions SET custom_data = '{"minSelections": 1, "maxSelections": 2}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007905'$$,
    '%candidate%would be invalid: Multiple-choice answer selects more choices than the question allows',
    'GUARD: the maxSelections refusal names the candidate and the reason'
  );

SELECT
  throws_ok (
    $$UPDATE questions SET custom_data = '{"minSelections": 3, "maxSelections": 3}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007905'$$,
    'OV012',
    NULL,
    'GUARD: raising minSelections above a stored organization answer that fitted is refused with OV012'
  );

SELECT
  throws_like (
    $$UPDATE questions SET custom_data = '{"minSelections": 3, "maxSelections": 3}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007905'$$,
    '%organization%would be invalid: Multiple-choice answer selects fewer choices than the question requires',
    'GUARD: the minSelections refusal names the organization and the reason'
  );

SELECT
  is (
    ARRAY[
      pg_temp.sqlstate_of (
        $$UPDATE questions SET custom_data = '{"minSelections": 1, "maxSelections": 4}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007905'$$
      ),
      pg_temp.sqlstate_of (
        $$UPDATE questions SET custom_data = '{"minSelections": 1, "maxSelections": 2}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007905'$$
      )
    ],
    ARRAY['00000', 'OV012'],
    'GUARD: loosening maxSelections is accepted, and tightening it again past a stored answer is refused'
  );

SELECT
  is (
    ARRAY[
      pg_temp.sqlstate_of (
        $$UPDATE questions SET custom_data = '{"minSelections": 2, "maxSelections": 2}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007906'$$
      ),
      pg_temp.sqlstate_of (
        $$UPDATE questions SET custom_data = '{"minSelections": 1, "maxSelections": 1}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007905'$$
      )
    ],
    ARRAY['00000', 'OV012'],
    'GUARD: a tightening that breaks only answers already outside the old bounds is accepted'
  );

SELECT
  is (
    ARRAY[
      pg_temp.sqlstate_of (
        $$UPDATE questions SET custom_data = '{"minSelections": 2, "maxSelections": 2}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007910'$$
      ),
      pg_temp.sqlstate_of (
        $$UPDATE questions SET custom_data = '{"minSelections": 1, "maxSelections": 1}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007905'$$
      )
    ],
    ARRAY['00000', 'OV012'],
    'GUARD: a stored empty-array answer never refuses a tightening'
  );

SELECT
  throws_ok (
    $$UPDATE questions SET choices = '[{"id":"c1"},{"id":"c2"},{"id":"c4"}]'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007905'$$,
    'OV012',
    NULL,
    'GUARD: removing a choice a stored answer selects is refused with OV012'
  );

-- QS's stored answers by owner, its choices, and its choices with every label changed and every id kept, in order.
CREATE FUNCTION pg_temp.qs_answers () RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT
    jsonb_object_agg(owner, entry)
  FROM
    (
      SELECT
        'candidate:' || id AS owner,
        answers -> 'eeeeeeee-eeee-eeee-eeee-000000007908' AS entry
      FROM
        candidates
      WHERE
        answers ? 'eeeeeeee-eeee-eeee-eeee-000000007908'
      UNION ALL
      SELECT
        'organization:' || id,
        answers -> 'eeeeeeee-eeee-eeee-eeee-000000007908'
      FROM
        organizations
      WHERE
        answers ? 'eeeeeeee-eeee-eeee-eeee-000000007908'
    ) AS stored;
$fn$;

CREATE TEMP TABLE qs_relabel AS
SELECT
  pg_temp.qs_answers () AS answers,
  q.choices AS choices,
  (
    SELECT
      jsonb_agg(
        choice || jsonb_build_object(
          'label',
          jsonb_build_object('en', 'Relabelled ' || (choice ->> 'id'))
        )
        ORDER BY
          position
      )
    FROM
      jsonb_array_elements(q.choices) WITH ORDINALITY AS listed (choice, position)
  ) AS relabelled
FROM
  questions q
WHERE
  q.id = 'eeeeeeee-eeee-eeee-eeee-000000007908';

SELECT
  is (
    pg_temp.sqlstate_of (
      format(
        $$UPDATE questions SET choices = %L::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007908'$$,
        (
          SELECT
            relabelled
          FROM
            qs_relabel
        )
      )
    ),
    '00000',
    'GUARD: relabelling the choices of an answered question, keeping every id, is accepted'
  );

SELECT
  is (
    jsonb_build_object(
      'answers',
      pg_temp.qs_answers (),
      'choices',
      (
        SELECT
          choices
        FROM
          questions
        WHERE
          id = 'eeeeeeee-eeee-eeee-eeee-000000007908'
      )
    ),
    (
      SELECT
        jsonb_build_object('answers', answers, 'choices', relabelled)
      FROM
        qs_relabel
      WHERE
        (
          SELECT
            count(*)
          FROM
            jsonb_object_keys(answers)
        ) = 3
    ),
    'GUARD: relabelling the choices of an answered question keeps every stored answer and every choice id'
  );

-- QS takes back its fixture choices, which Sections 4 to 7 read.
UPDATE questions
SET
  choices = (
    SELECT
      choices
    FROM
      qs_relabel
  )
WHERE
  id = 'eeeeeeee-eeee-eeee-eeee-000000007908';

SELECT
  throws_ok (
    $$UPDATE questions SET custom_data = '{"maxSelections": 2}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007907'$$,
    'OV012',
    NULL,
    'GUARD: lowering a ranking''s maxSelections below a stored ranking is refused with OV012'
  );

-- =====================================================================
-- Section 3: category tenancy by UUID, as admin_a
-- =====================================================================
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007921', %L, 'number', 'eeeeeeee-eeee-eeee-eeee-000000007903', '{"en":"x"}'::jsonb)$$,
      test_id ('project_a')
    ),
    '23514',
    NULL,
    'GUARD: an admin''s insert of a question naming another project''s category is refused'
  );

SELECT
  throws_ok (
    $$UPDATE questions SET category_id = 'eeeeeeee-eeee-eeee-eeee-000000007903' WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007908'$$,
    '23514',
    NULL,
    'GUARD: an admin''s update moving a question to another project''s category is refused'
  );

SELECT
  is (
    ARRAY[
      (
        pg_temp.sqlstate_of (
          format(
            $$UPDATE questions SET project_id = %L WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007908'$$,
            test_id ('project_b')
          )
        ) <> '00000'
      )::text,
      pg_temp.sqlstate_of (
        format(
          $$INSERT INTO questions (id, project_id, type, category_id, name) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007922', %L, 'number', 'eeeeeeee-eeee-eeee-eeee-000000007903', '{"en":"x"}'::jsonb)$$,
          test_id ('project_a')
        )
      )
    ],
    ARRAY['true', '23514'],
    'GUARD: an admin can neither move a question to another project nor insert one naming another project''s category'
  );

SELECT
  is (
    ARRAY[
      pg_temp.sqlstate_of (
        format(
          $$INSERT INTO questions (id, project_id, type, category_id, name) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007923', %L, 'number', 'eeeeeeee-eeee-eeee-eeee-000000007902', '{"en":"x"}'::jsonb)$$,
          test_id ('project_a')
        )
      ),
      pg_temp.sqlstate_of (
        $$UPDATE questions SET category_id = 'eeeeeeee-eeee-eeee-eeee-000000007901' WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007908'$$
      ),
      pg_temp.sqlstate_of (
        format(
          $$INSERT INTO questions (id, project_id, type, category_id, name) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007924', %L, 'number', 'eeeeeeee-eeee-eeee-eeee-000000007903', '{"en":"x"}'::jsonb)$$,
          test_id ('project_a')
        )
      )
    ],
    ARRAY['00000', '00000', '23514'],
    'GUARD: an admin''s insert and update naming a category of the question''s own project are accepted'
  );

-- =====================================================================
-- Section 4: category tenancy by UUID and by external id, as the service role
-- =====================================================================
SELECT
  reset_role ();

SELECT
  set_config('request.jwt.claims', '', true);

SELECT
  set_config('role', 'service_role', true);

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007925', %L, 'number', 'eeeeeeee-eeee-eeee-eeee-000000007903', '{"en":"x"}'::jsonb)$$,
      test_id ('project_a')
    ),
    '23514',
    NULL,
    'GUARD: the service role''s insert of a question naming another project''s category is refused'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE questions SET project_id = %L WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007908'$$,
      test_id ('project_b')
    ),
    '23514',
    NULL,
    'GUARD: the service role''s move of a question to another project than its category''s is refused'
  );

SELECT
  is (
    ARRAY[
      pg_temp.sqlstate_of (
        format(
          $$INSERT INTO questions (id, project_id, type, category_id, name) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007926', %L, 'number', 'eeeeeeee-eeee-eeee-eeee-000000007902', '{"en":"x"}'::jsonb)$$,
          test_id ('project_a')
        )
      ),
      pg_temp.sqlstate_of (
        format(
          $$INSERT INTO questions (id, project_id, type, category_id, name) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007927', %L, 'number', 'eeeeeeee-eeee-eeee-eeee-000000007903', '{"en":"x"}'::jsonb)$$,
          test_id ('project_a')
        )
      )
    ],
    ARRAY['00000', '23514'],
    'GUARD: the service role''s insert naming a category of the question''s own project is accepted'
  );

SELECT
  is (
    ARRAY[
      pg_temp.error_of (
        format(
          $$SELECT public.bulk_import(jsonb_build_object('questions', jsonb_build_array(jsonb_build_object(
            'project_id', %L, 'external_id', 'guard_q_ext_b_only', 'type', 'number',
            'category', jsonb_build_object('external_id', 'guard_cat_b_only'), 'name', '{"en":"x"}'::jsonb))))$$,
          test_id ('project_a')
        )
      ),
      pg_temp.sqlstate_of (
        format(
          $$SELECT public.bulk_import(jsonb_build_object('questions', jsonb_build_array(jsonb_build_object(
            'project_id', %L, 'external_id', 'guard_q_ext_uuid', 'type', 'number',
            'category', 'eeeeeeee-eeee-eeee-eeee-000000007903', 'name', '{"en":"x"}'::jsonb))))$$,
          test_id ('project_a')
        )
      )
    ],
    ARRAY[
      'External reference not found: external_id "guard_cat_b_only" in table "question_categories"',
      '23514'
    ],
    'GUARD: bulk_import refuses a category external id only another project holds, and a bare UUID of another project''s category'
  );

INSERT INTO
  outcomes
VALUES
  (
    'import_shared',
    pg_temp.sqlstate_of (
      format(
        $$SELECT public.bulk_import(jsonb_build_object('questions', jsonb_build_array(jsonb_build_object(
          'project_id', %L, 'external_id', 'guard_q_ext_shared', 'type', 'number',
          'category', jsonb_build_object('external_id', 'guard_cat_shared'), 'name', '{"en":"x"}'::jsonb))))$$,
        test_id ('project_a')
      )
    )
  ),
  (
    'import_uuid',
    pg_temp.sqlstate_of (
      format(
        $$SELECT public.bulk_import(jsonb_build_object('questions', jsonb_build_array(jsonb_build_object(
          'project_id', %L, 'external_id', 'guard_q_ext_uuid', 'type', 'number',
          'category', 'eeeeeeee-eeee-eeee-eeee-000000007903', 'name', '{"en":"x"}'::jsonb))))$$,
        test_id ('project_a')
      )
    )
  );

SELECT
  is (
    ARRAY[
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'import_shared'
      ),
      (
        SELECT
          category_id::text
        FROM
          questions
        WHERE
          project_id = test_id ('project_a')
          AND external_id = 'guard_q_ext_shared'
      ),
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'import_uuid'
      )
    ],
    ARRAY[
      '00000',
      'eeeeeeee-eeee-eeee-eeee-000000007901',
      '23514'
    ],
    'GUARD: bulk_import resolves an external id both projects hold to the item''s own project''s category'
  );

-- =====================================================================
-- Section 5: a category holding questions stays in its project, as postgres
-- =====================================================================
SELECT
  reset_role ();

SELECT
  throws_ok (
    format(
      $$UPDATE question_categories SET project_id = %L WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007901'$$,
      test_id ('project_b')
    ),
    '23514',
    NULL,
    'GUARD: moving a category that holds questions to another project is refused'
  );

SELECT
  is (
    ARRAY[
      pg_temp.sqlstate_of (
        format(
          $$UPDATE question_categories SET project_id = %L WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007911'$$,
          test_id ('project_b')
        )
      ),
      pg_temp.sqlstate_of (
        format(
          $$UPDATE question_categories SET project_id = %L WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007902'$$,
          test_id ('project_b')
        )
      )
    ],
    ARRAY['00000', '23514'],
    'GUARD: moving a category that holds no question is accepted'
  );

SELECT
  ok (
    COALESCE(
      NOT has_function_privilege(
        'authenticated',
        to_regprocedure('public.validate_question_category_project()'),
        'EXECUTE'
      ),
      false
    ),
    'GUARD: validate_question_category_project is not executable by authenticated'
  );

-- =====================================================================
-- Section 6: answer counts
--
-- QM: candidate_a and candidate_a2 (an empty-array entry counts) and org_a. QL: candidate_a and org_a. QR: candidate_a. QS: both candidates and org_a. QD, a draft: none.
-- =====================================================================
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  is (
    pg_temp.counts (),
    '{
      "eeeeeeee-eeee-eeee-eeee-000000007905": [2, 1],
      "eeeeeeee-eeee-eeee-eeee-000000007906": [1, 1],
      "eeeeeeee-eeee-eeee-eeee-000000007907": [1, 0],
      "eeeeeeee-eeee-eeee-eeee-000000007908": [2, 1],
      "eeeeeeee-eeee-eeee-eeee-000000007909": [0, 0]
    }'::jsonb,
    'GUARD: admin_question_answer_counts answers admin_a each question''s candidate and organization counts, drafts included'
  );

SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-0000000079e1',
    '[]'::jsonb
  );

SELECT
  is (
    pg_temp.counts (),
    '{
      "eeeeeeee-eeee-eeee-eeee-000000007905": [2, 1],
      "eeeeeeee-eeee-eeee-eeee-000000007906": [1, 1],
      "eeeeeeee-eeee-eeee-eeee-000000007907": [1, 0],
      "eeeeeeee-eeee-eeee-eeee-000000007908": [2, 1],
      "eeeeeeee-eeee-eeee-eeee-000000007909": [0, 0]
    }'::jsonb,
    'GUARD: admin_question_answer_counts answers a project editor the same counts'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  is (
    pg_temp.counts (),
    '{}'::jsonb,
    'GUARD: admin_question_answer_counts answers candidate_a no row'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_b'),
    test_user_grants ('admin_b')
  );

SELECT
  is (
    pg_temp.counts (),
    '{}'::jsonb,
    'GUARD: admin_question_answer_counts answers another project''s admin no row'
  );

SELECT
  reset_role ();

SELECT
  ok (
    COALESCE(
      NOT has_function_privilege(
        'anon',
        to_regprocedure('public.admin_question_answer_counts(uuid)'),
        'EXECUTE'
      ),
      false
    ),
    'GUARD: admin_question_answer_counts is not executable by anon'
  );

SELECT
  ok (
    COALESCE(
      has_function_privilege(
        'authenticated',
        to_regprocedure('public.admin_question_answer_counts(uuid)'),
        'EXECUTE'
      ),
      false
    ),
    'GUARD: admin_question_answer_counts is executable by authenticated'
  );

-- =====================================================================
-- Section 7: the version guard
--
-- `qs_read` and `qc_read` are the versions an admin read, stored by pg_temp.backdate; `qs_stale` and `qc_stale`, the versions from before it, stand for a read made before another admin's save.
-- =====================================================================
INSERT INTO
  versions
SELECT
  'qs_stale',
  updated_at
FROM
  questions
WHERE
  id = 'eeeeeeee-eeee-eeee-eeee-000000007908';

INSERT INTO
  versions
SELECT
  'qc_stale',
  updated_at
FROM
  question_categories
WHERE
  id = 'eeeeeeee-eeee-eeee-eeee-000000007902';

INSERT INTO
  versions
VALUES
  (
    'qs_read',
    pg_temp.backdate (
      'questions',
      'eeeeeeee-eeee-eeee-eeee-000000007908'
    )
  ),
  (
    'qc_read',
    pg_temp.backdate (
      'question_categories',
      'eeeeeeee-eeee-eeee-eeee-000000007902'
    )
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
      $$UPDATE questions SET name = '{"en":"QS stale"}'::jsonb, updated_at = %L WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007908'$$,
      (
        SELECT
          version
        FROM
          versions
        WHERE
          name = 'qs_stale'
      )
    ),
    'OV007',
    'questions: the row has changed since it was read',
    'GUARD: a question update naming a stale version is refused with OV007'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE question_categories SET name = '{"en":"QC_A2 stale"}'::jsonb, updated_at = %L WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007902'$$,
      (
        SELECT
          version
        FROM
          versions
        WHERE
          name = 'qc_stale'
      )
    ),
    'OV007',
    'question_categories: the row has changed since it was read',
    'GUARD: a category update naming a stale version is refused with OV007'
  );

INSERT INTO
  outcomes
VALUES
  (
    'qs_stale',
    pg_temp.sqlstate_of (
      format(
        $$UPDATE questions SET name = '{"en":"QS stale"}'::jsonb, updated_at = %L WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007908'$$,
        (
          SELECT
            version
          FROM
            versions
          WHERE
            name = 'qs_stale'
        )
      )
    )
  );

INSERT INTO
  outcomes
VALUES
  (
    'qs_current',
    pg_temp.sqlstate_of (
      format(
        $$UPDATE questions SET name = '{"en":"QS current"}'::jsonb, updated_at = %L WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007908'$$,
        (
          SELECT
            version
          FROM
            versions
          WHERE
            name = 'qs_read'
        )
      )
    )
  );

SELECT
  is (
    ARRAY[
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'qs_stale'
      ),
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'qs_current'
      ),
      (
        (
          SELECT
            updated_at
          FROM
            questions
          WHERE
            id = 'eeeeeeee-eeee-eeee-eeee-000000007908'
        ) > (
          SELECT
            version
          FROM
            versions
          WHERE
            name = 'qs_read'
        )
      )::text
    ],
    ARRAY['OV007', '00000', 'true'],
    'GUARD: a question update naming the stored version is accepted and stores a newer one'
  );

SELECT
  is (
    ARRAY[
      pg_temp.sqlstate_of (
        format(
          $$UPDATE question_categories SET name = '{"en":"QC_A2 stale"}'::jsonb, updated_at = %L WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007902'$$,
          (
            SELECT
              version
            FROM
              versions
            WHERE
              name = 'qc_stale'
          )
        )
      ),
      pg_temp.sqlstate_of (
        format(
          $$UPDATE question_categories SET name = '{"en":"QC_A2 current"}'::jsonb, updated_at = %L WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007902'$$,
          (
            SELECT
              version
            FROM
              versions
            WHERE
              name = 'qc_read'
          )
        )
      )
    ],
    ARRAY['OV007', '00000'],
    'GUARD: a category update naming the stored version is accepted'
  );

-- QS now holds the transaction's time, so `qs_read` is stale from here on.
SELECT
  is (
    ARRAY[
      pg_temp.sqlstate_of (
        $$UPDATE questions SET name = '{"en":"QS unversioned"}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007908'$$
      ),
      pg_temp.sqlstate_of (
        format(
          $$UPDATE questions SET name = '{"en":"QS stale"}'::jsonb, updated_at = %L WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007908'$$,
          (
            SELECT
              version
            FROM
              versions
            WHERE
              name = 'qs_read'
          )
        )
      )
    ],
    ARRAY['00000', 'OV007'],
    'GUARD: a question update that does not name the version is not checked'
  );

SELECT
  throws_ok (
    $$UPDATE questions SET name = '{"en":"QS null"}'::jsonb, updated_at = NULL WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007908'$$,
    '22023',
    'questions: the version is required',
    'GUARD: a question update naming a NULL version is refused'
  );

SELECT
  is (
    ARRAY[
      pg_temp.sqlstate_of (
        $$SELECT public.merge_question_custom_data('eeeeeeee-eeee-eeee-eeee-000000007908', '{"note": "merged"}'::jsonb)$$
      ),
      pg_temp.sqlstate_of (
        format(
          $$UPDATE questions SET name = '{"en":"QS stale"}'::jsonb, updated_at = %L WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007908'$$,
          (
            SELECT
              version
            FROM
              versions
            WHERE
              name = 'qs_read'
          )
        )
      )
    ],
    ARRAY['00000', 'OV007'],
    'GUARD: merge_question_custom_data is not checked by the version guard'
  );

SELECT
  is (
    ARRAY[
      pg_temp.sqlstate_of (
        $$SELECT public.merge_question_custom_data_locale('eeeeeeee-eeee-eeee-eeee-000000007908', 'en', '{"terms": []}'::jsonb)$$
      ),
      pg_temp.sqlstate_of (
        format(
          $$UPDATE questions SET name = '{"en":"QS stale"}'::jsonb, updated_at = %L WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007908'$$,
          (
            SELECT
              version
            FROM
              versions
            WHERE
              name = 'qs_read'
          )
        )
      )
    ],
    ARRAY['00000', 'OV007'],
    'GUARD: merge_question_custom_data_locale is not checked by the version guard'
  );

SELECT
  reset_role ();

SELECT
  set_config('request.jwt.claims', '', true);

SELECT
  set_config('role', 'service_role', true);

SELECT
  is (
    ARRAY[
      pg_temp.sqlstate_of (
        format(
          $$SELECT public.bulk_import(jsonb_build_object('questions', jsonb_build_array(jsonb_build_object(
            'project_id', %L, 'external_id', 'guard_q_s', 'type', 'singleChoiceCategorical',
            'category', jsonb_build_object('external_id', 'guard_cat_shared'), 'name', '{"en":"QS imported"}'::jsonb,
            'choices', '[{"id":"y"},{"id":"n"}]'::jsonb))))$$,
          test_id ('project_a')
        )
      ),
      pg_temp.sqlstate_of (
        format(
          $$UPDATE questions SET name = '{"en":"QS stale"}'::jsonb, updated_at = %L WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007908'$$,
          (
            SELECT
              version
            FROM
              versions
            WHERE
              name = 'qs_read'
          )
        )
      )
    ],
    ARRAY['00000', 'OV007'],
    'GUARD: a bulk_import re-upsert of a question is not checked by the version guard'
  );

SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
