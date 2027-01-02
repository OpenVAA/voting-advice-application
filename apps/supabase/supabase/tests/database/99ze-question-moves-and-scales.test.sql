-- 99ze-question-moves-and-scales.test.sql: questions moved to another category, several questions changed in one call, and the order of a scale's values
--
-- - `admin_reorder_questions` moves a question to another category only when `p_moved` names it with the category it is stored in. An arrangement that moves one silently, or names a category the question has left, is refused with OV013; a malformed `p_moved` with 22023. A move that changes what an answered question's answers mean, between a category of opinions and one of information, needs the confirmation (OV020).
-- - `admin_save_questions` writes every named question at its version, or none: a stale version (OV007), an unknown column (22023), another project's question (42501) and a value a trigger refuses each undo the whole call.
-- - An ordinal question's values rise or fall from each choice to the next (OV027), judged when the choices or the type change, not on another edit of a question stored otherwise.
--
-- Every assertion runs as postgres: test_sqlstate_as switches to the named user for the one statement and back.
--
-- Depends on:
-- - 00-helpers.test.sql
-- - 103-questions.sql (validate_question_choices, enforce_row_version)
-- - 505-question-rpcs.sql (admin_reorder_questions, admin_save_questions)
-- - 532-content-rules.sql (enforce_content_rule)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (24);

SELECT
  create_test_data ();

SELECT
  reset_role ();

-- Project A: CA (question_category_a) with QA (question_a) and the scale S1, C2 with S2, and the information category CI. candidate_a answers S1.
CREATE FUNCTION pg_temp.n (p_name text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $fn$
  SELECT CASE p_name
    WHEN 'CA' THEN 'dddddddd-dddd-dddd-dddd-000000000013'
    WHEN 'C2' THEN 'eeeeeeee-eeee-eeee-eeee-00000000ae01'
    WHEN 'CI' THEN 'eeeeeeee-eeee-eeee-eeee-00000000ae02'
    WHEN 'QA' THEN 'dddddddd-dddd-dddd-dddd-000000000015'
    WHEN 'S1' THEN 'eeeeeeee-eeee-eeee-eeee-00000000ae03'
    WHEN 'S2' THEN 'eeeeeeee-eeee-eeee-eeee-00000000ae04'
    WHEN 'QB' THEN 'dddddddd-dddd-dddd-dddd-000000000016'
  END::uuid;
$fn$;

CREATE FUNCTION pg_temp.scale (VARIADIC p_values numeric[]) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_agg(
    jsonb_build_object('id', x.o::text, 'label', jsonb_build_object('en', 'Choice ' || x.o), 'normalizableValue', x.v)
    ORDER BY x.o
  )
  FROM unnest(p_values) WITH ORDINALITY AS x(v, o);
$fn$;

DELETE FROM questions
WHERE
  project_id = test_id ('project_a')
  AND id <> pg_temp.n ('QA');

DELETE FROM question_categories
WHERE
  project_id = test_id ('project_a')
  AND id <> pg_temp.n ('CA');

UPDATE question_categories
SET
  sort_order = 0,
  category_type = 'opinion'
WHERE
  id = pg_temp.n ('CA');

UPDATE questions
SET
  sort_order = 0
WHERE
  id = pg_temp.n ('QA');

INSERT INTO
  question_categories (id, project_id, name, category_type, sort_order)
VALUES
  (
    pg_temp.n ('C2'),
    test_id ('project_a'),
    '{"en":"Second"}',
    'opinion',
    1
  ),
  (
    pg_temp.n ('CI'),
    test_id ('project_a'),
    '{"en":"Information"}',
    'info',
    2
  );

INSERT INTO
  questions (
    id,
    project_id,
    type,
    category_id,
    name,
    choices,
    sort_order
  )
VALUES
  (
    pg_temp.n ('S1'),
    test_id ('project_a'),
    'singleChoiceOrdinal',
    pg_temp.n ('CA'),
    '{"en":"S1"}',
    pg_temp.scale (1, 2, 3),
    1
  ),
  (
    pg_temp.n ('S2'),
    test_id ('project_a'),
    'singleChoiceOrdinal',
    pg_temp.n ('C2'),
    '{"en":"S2"}',
    pg_temp.scale (1, 2, 3),
    2
  );

UPDATE candidates
SET
  answers = jsonb_build_object(pg_temp.n ('S1'), '{"value":"1"}'::jsonb)
WHERE
  id = test_id ('candidate_a');

-- The call that arranges CA, C2 and CI with the given questions, and moves the given ones with order key 5.
CREATE FUNCTION pg_temp.arrange (
  p_ca text[],
  p_c2 text[],
  p_ci text[],
  p_moved jsonb,
  p_keyed text[] DEFAULT '{}'
) RETURNS text LANGUAGE sql AS $fn$
  SELECT format(
    'SELECT public.admin_reorder_questions(%L::uuid, %L::jsonb, %L::jsonb, %L::jsonb)',
    public.test_id('project_a'),
    jsonb_build_array(
      jsonb_build_object('category_id', pg_temp.n('CA'), 'question_ids', to_jsonb(ARRAY(SELECT pg_temp.n(x) FROM unnest(p_ca) AS x))),
      jsonb_build_object('category_id', pg_temp.n('C2'), 'question_ids', to_jsonb(ARRAY(SELECT pg_temp.n(x) FROM unnest(p_c2) AS x))),
      jsonb_build_object('category_id', pg_temp.n('CI'), 'question_ids', to_jsonb(ARRAY(SELECT pg_temp.n(x) FROM unnest(p_ci) AS x)))
    ),
    jsonb_build_object(
      'categories', '[]'::jsonb,
      'questions', to_jsonb(ARRAY(SELECT jsonb_build_object('id', pg_temp.n(x), 'sort_order', 5) FROM unnest(p_keyed) AS x))
    ),
    p_moved
  );
$fn$;

CREATE FUNCTION pg_temp.moved (p_question text, p_from text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_build_array(jsonb_build_object('id', pg_temp.n(p_question), 'from', pg_temp.n(p_from)));
$fn$;

CREATE FUNCTION pg_temp.place (p_question text) RETURNS text LANGUAGE sql AS $fn$
  SELECT CASE q.category_id WHEN pg_temp.n('CA') THEN 'CA' WHEN pg_temp.n('C2') THEN 'C2' WHEN pg_temp.n('CI') THEN 'CI' END || ' ' || q.sort_order
  FROM public.questions q WHERE q.id = pg_temp.n(p_question);
$fn$;

CREATE FUNCTION pg_temp.name_of (p_question text) RETURNS text LANGUAGE sql AS $fn$
  SELECT name ->> 'en' FROM public.questions WHERE id = pg_temp.n(p_question);
$fn$;

-- The change of one question at its present version, or at the given one.
CREATE FUNCTION pg_temp.change (
  p_question text,
  p_columns jsonb,
  p_version timestamptz DEFAULT NULL
) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT p_columns || jsonb_build_object(
    'id', pg_temp.n(p_question),
    'updated_at', COALESCE(p_version, (SELECT updated_at FROM public.questions WHERE id = pg_temp.n(p_question)))
  );
$fn$;

CREATE FUNCTION pg_temp.save (VARIADIC p_changes jsonb[]) RETURNS text LANGUAGE sql AS $fn$
  SELECT format('SELECT public.admin_save_questions(%L::uuid, %L::jsonb)', public.test_id('project_a'), to_jsonb(p_changes));
$fn$;

-- =====================================================================
-- Moves between categories
-- =====================================================================
SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      pg_temp.arrange (
        ARRAY['QA'],
        ARRAY['S2', 'S1'],
        ARRAY[]::text[],
        '[]',
        ARRAY['S1']
      )
    ),
    'OV013',
    'MOVE: a question listed under another category without being named as moved is refused'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      pg_temp.arrange (
        ARRAY['QA'],
        ARRAY['S2', 'S1'],
        ARRAY[]::text[],
        pg_temp.moved ('S1', 'CI'),
        ARRAY['S1']
      )
    ),
    'OV013',
    'MOVE: a question named as moved from a category it is not in is refused'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      pg_temp.arrange (
        ARRAY['QA', 'S1'],
        ARRAY['S2'],
        ARRAY[]::text[],
        pg_temp.moved ('QB', 'CA')
      )
    ),
    'OV013',
    'MOVE: a moved question outside the arrangement is refused'
  );

SELECT
  is (
    ARRAY[
      test_sqlstate_as (
        'admin_a',
        pg_temp.arrange (
          ARRAY['QA', 'S1'],
          ARRAY['S2'],
          ARRAY[]::text[],
          '{}'
        )
      ),
      test_sqlstate_as (
        'admin_a',
        pg_temp.arrange (
          ARRAY['QA', 'S1'],
          ARRAY['S2'],
          ARRAY[]::text[],
          '[{"id":"x","from":"y"}]'
        )
      ),
      test_sqlstate_as (
        'admin_a',
        pg_temp.arrange (
          ARRAY['QA', 'S1'],
          ARRAY['S2'],
          ARRAY[]::text[],
          pg_temp.moved ('S1', 'CA') || pg_temp.moved ('S1', 'CA')
        )
      )
    ],
    ARRAY['22023', '22023', '22023'],
    'MOVE: a malformed list of moved questions, a moved id that is no uuid and a question moved twice are refused'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      pg_temp.arrange (
        ARRAY['QA'],
        ARRAY['S2', 'S1'],
        ARRAY[]::text[],
        pg_temp.moved ('S1', 'CA'),
        ARRAY['S1']
      )
    ),
    '42501',
    'MOVE: a candidate may not move a question'
  );

SELECT
  is (
    pg_temp.place ('S1'),
    'CA 1',
    'MOVE: every refusal leaves the question where it was'
  );

SELECT
  is (
    ARRAY[
      test_sqlstate_as (
        'admin_a',
        pg_temp.arrange (
          ARRAY['QA'],
          ARRAY['S2', 'S1'],
          ARRAY[]::text[],
          pg_temp.moved ('S1', 'CA'),
          ARRAY['S1']
        )
      ),
      pg_temp.place ('S1')
    ],
    ARRAY['00000', 'C2 5'],
    'MOVE: an answered question moves between two categories of opinions without a confirmation'
  );

SELECT
  is (
    ARRAY[
      test_sqlstate_as (
        'admin_a',
        pg_temp.arrange (
          ARRAY['QA'],
          ARRAY['S2'],
          ARRAY['S1'],
          pg_temp.moved ('S1', 'C2')
        )
      ),
      pg_temp.place ('S1')
    ],
    ARRAY['OV020', 'C2 5'],
    'MOVE: an answered question moves to a category of information only with a confirmation'
  );

SELECT
  set_config(
    'request.headers',
    '{"x-openvaa-confirm":"answers"}',
    true
  );

SELECT
  is (
    ARRAY[
      test_sqlstate_as (
        'admin_a',
        pg_temp.arrange (
          ARRAY['QA'],
          ARRAY['S2'],
          ARRAY['S1'],
          pg_temp.moved ('S1', 'C2')
        )
      ),
      pg_temp.place ('S1')
    ],
    ARRAY['00000', 'CI 5'],
    'MOVE: with the confirmation it moves, and keeps its order key when the arrangement needs no new one'
  );

SELECT
  is (
    ARRAY[
      test_sqlstate_as (
        'admin_a',
        pg_temp.arrange (
          ARRAY['QA', 'S1'],
          ARRAY['S2'],
          ARRAY[]::text[],
          pg_temp.moved ('S1', 'CI')
        )
      ),
      pg_temp.place ('S1')
    ],
    ARRAY['00000', 'CA 5'],
    'MOVE: it moves back the same way'
  );

SELECT
  set_config('request.headers', '', true);

-- =====================================================================
-- Several questions in one call
-- =====================================================================
SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'public.admin_save_questions(uuid,jsonb)',
      'EXECUTE'
    )
    AND has_function_privilege(
      'authenticated',
      'public.admin_save_questions(uuid,jsonb)',
      'EXECUTE'
    ),
    'SAVE: anon has no EXECUTE on admin_save_questions and authenticated has'
  );

SELECT
  is (
    ARRAY[
      test_sqlstate_as (
        'admin_a',
        pg_temp.save (
          pg_temp.change ('QA', '{"name":{"en":"First"}}'),
          pg_temp.change ('S2', '{"name":{"en":"Second"}}')
        )
      ),
      pg_temp.name_of ('QA'),
      pg_temp.name_of ('S2'),
      pg_temp.place ('S2')
    ],
    ARRAY['00000', 'First', 'Second', 'C2 2'],
    'SAVE: every named question gets its columns and keeps the others'
  );

SELECT
  is (
    ARRAY[
      test_sqlstate_as (
        'admin_a',
        pg_temp.save (
          pg_temp.change ('QA', '{"name":{"en":"Lost"}}'),
          pg_temp.change (
            'S2',
            '{"name":{"en":"Lost"}}',
            now() - interval '1 day'
          )
        )
      ),
      pg_temp.name_of ('QA')
    ],
    ARRAY['OV007', 'First'],
    'SAVE: a version that is no longer stored undoes the whole call'
  );

SELECT
  is (
    ARRAY[
      test_sqlstate_as (
        'admin_a',
        pg_temp.save (
          pg_temp.change ('QA', '{"name":{"en":"Lost"}}'),
          pg_temp.change ('QB', '{"name":{"en":"Lost"}}')
        )
      ),
      pg_temp.name_of ('QA')
    ],
    ARRAY['42501', 'First'],
    'SAVE: a question of another project undoes the whole call'
  );

SELECT
  is (
    ARRAY[
      test_sqlstate_as (
        'admin_a',
        pg_temp.save (pg_temp.change ('QA', '{"project_id":"x"}'))
      ),
      test_sqlstate_as (
        'admin_a',
        pg_temp.save (
          pg_temp.change ('QA', '{}'),
          pg_temp.change ('QA', '{}')
        )
      ),
      test_sqlstate_as ('admin_a', pg_temp.save ('{"id":"x"}'))
    ],
    ARRAY['22023', '22023', '22023'],
    'SAVE: another column, a question named twice and a question without a version are refused'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      pg_temp.save (pg_temp.change ('QA', '{"name":{"en":"Lost"}}'))
    ),
    '42501',
    'SAVE: a candidate may not change a question'
  );

SELECT
  is (
    ARRAY[
      test_sqlstate_as (
        'admin_a',
        pg_temp.save (
          pg_temp.change (
            'S1',
            jsonb_build_object('choices', pg_temp.scale (1, 2, 7))
          ),
          pg_temp.change (
            'S2',
            jsonb_build_object('choices', pg_temp.scale (1, 2, 7))
          )
        )
      ),
      (
        SELECT
          choices #>> '{2,normalizableValue}'
        FROM
          questions
        WHERE
          id = pg_temp.n ('S2')
      )
    ],
    ARRAY['OV020', '3'],
    'SAVE: a change of what the answers of one of them mean needs the confirmation, and undoes the others'
  );

-- =====================================================================
-- The values of a scale
-- =====================================================================
SELECT
  is (
    ARRAY[
      test_sqlstate_as (
        'admin_a',
        format(
          'UPDATE public.questions SET choices = %L WHERE id = %L',
          pg_temp.scale (3, 1.5, -2),
          pg_temp.n ('S2')
        )
      ),
      test_sqlstate_as (
        'admin_a',
        format(
          'UPDATE public.questions SET choices = %L WHERE id = %L',
          pg_temp.scale (1, 2.5, 7),
          pg_temp.n ('S2')
        )
      )
    ],
    ARRAY['00000', '00000'],
    'SCALE: falling values and uneven rising ones are taken'
  );

SELECT
  is (
    ARRAY[
      test_sqlstate_as (
        'admin_a',
        format(
          'UPDATE public.questions SET choices = %L WHERE id = %L',
          pg_temp.scale (1, 3, 2),
          pg_temp.n ('S2')
        )
      ),
      test_sqlstate_as (
        'admin_a',
        format(
          'UPDATE public.questions SET choices = %L WHERE id = %L',
          pg_temp.scale (1, 2, 2),
          pg_temp.n ('S2')
        )
      ),
      test_sqlstate_as (
        'admin_a',
        format(
          'UPDATE public.questions SET choices = %L WHERE id = %L',
          pg_temp.scale (2, 2),
          pg_temp.n ('S2')
        )
      )
    ],
    ARRAY['OV027', 'OV027', 'OV027'],
    'SCALE: values that turn, and equal ones, are refused'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'UPDATE public.questions SET choices = %L WHERE id = %L',
        pg_temp.scale (1, 2, 3) #- '{1,normalizableValue}',
        pg_temp.n ('S2')
      )
    ),
    '00000',
    'SCALE: a choice without a value is passed over'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'UPDATE public.questions SET type = %L, choices = %L WHERE id = %L',
        'singleChoiceCategorical',
        pg_temp.scale (1, 3, 2),
        pg_temp.n ('S2')
      )
    ),
    '00000',
    'SCALE: a question of another type is not judged'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'UPDATE public.questions SET type = %L WHERE id = %L',
        'singleChoiceOrdinal',
        pg_temp.n ('S2')
      )
    ),
    'OV027',
    'SCALE: a change of type to a scale judges the choices'
  );

ALTER TABLE questions DISABLE TRIGGER USER;

UPDATE questions
SET
  type = 'singleChoiceOrdinal'
WHERE
  id = pg_temp.n ('S2');

ALTER TABLE questions ENABLE TRIGGER USER;

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'UPDATE public.questions SET name = %L WHERE id = %L',
        '{"en":"Renamed"}',
        pg_temp.n ('S2')
      )
    ),
    '00000',
    'SCALE: a question stored with another order can be edited otherwise'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'INSERT INTO public.questions (project_id, type, category_id, name, choices) VALUES (%L, %L, %L, %L, %L)',
        test_id ('project_a'),
        'singleChoiceOrdinal',
        pg_temp.n ('CA'),
        '{"en":"New"}',
        pg_temp.scale (1, 3, 2)
      )
    ),
    'OV027',
    'SCALE: a new question is judged'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
