-- 99za-answer-limits.test.sql: a new answer keeps within the limits of its question, whoever writes it
--
-- The limits are the settings `min` and `max` of a number, `maxlength` of a text, `maxItems` of a list of texts and `maxSelections` of a multiple-choice question and of a ranking. An answer outside one is refused with SQLSTATE OV025, its detail the question's id and the name of the limit; too few texts or choices is not refused. A stored value that a limit lowered later leaves outside it stays while only the rest of its answer changes, and a new value is held to the new limit.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_sqlstate_as, test_entity_version, reset_role)
-- - 011-validation-functions.sql (validate_answer_value, private.answer_outside_limit)
-- - 105-answers.sql (validate_answers_jsonb)
-- - 503-entity-rpcs.sql (upsert_answers)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (28);

SELECT
  create_test_data ();

SELECT
  reset_role ();

INSERT INTO
  question_categories (id, project_id, name)
VALUES
  (
    'eeeeeeee-eeee-eeee-eeee-000000008000',
    test_id ('project_a'),
    '{"en":"Limits"}'::jsonb
  );

INSERT INTO
  questions (
    id,
    project_id,
    type,
    category_id,
    name,
    choices,
    custom_data
  )
VALUES
  (
    'eeeeeeee-eeee-eeee-eeee-000000008001',
    test_id ('project_a'),
    'number',
    'eeeeeeee-eeee-eeee-eeee-000000008000',
    '{"en":"Q01"}'::jsonb,
    NULL,
    '{"min": 0, "max": 10}'::jsonb
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000008002',
    test_id ('project_a'),
    'text',
    'eeeeeeee-eeee-eeee-eeee-000000008000',
    '{"en":"Q02"}'::jsonb,
    NULL,
    '{"maxlength": 5}'::jsonb
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000008003',
    test_id ('project_a'),
    'multipleText',
    'eeeeeeee-eeee-eeee-eeee-000000008000',
    '{"en":"Q03"}'::jsonb,
    NULL,
    '{"maxItems": 2}'::jsonb
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000008004',
    test_id ('project_a'),
    'multipleChoiceCategorical',
    'eeeeeeee-eeee-eeee-eeee-000000008000',
    '{"en":"Q04"}'::jsonb,
    '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb,
    '{"minSelections": 2, "maxSelections": 2}'::jsonb
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000008005',
    test_id ('project_a'),
    'number',
    'eeeeeeee-eeee-eeee-eeee-000000008000',
    '{"en":"Q05"}'::jsonb,
    NULL,
    '{"min": "0", "max": null}'::jsonb
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000008006',
    test_id ('project_a'),
    'preferenceOrder',
    'eeeeeeee-eeee-eeee-eeee-000000008000',
    '{"en":"Q06"}'::jsonb,
    '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb,
    '{"minSelections": 2, "maxSelections": 2}'::jsonb
  );

-- The SQLSTATE, the message and the detail of the refusal of an answer's direct write, or NULL when it is stored.
CREATE FUNCTION pg_temp.refusal (p_question_id text, p_answer jsonb) RETURNS text[] LANGUAGE plpgsql AS $$
DECLARE
  v_detail text;
BEGIN
  UPDATE public.candidates
  SET answers = COALESCE(answers, '{}'::jsonb) || jsonb_build_object(p_question_id, p_answer)
  WHERE id = test_id('candidate_a');
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS v_detail = PG_EXCEPTION_DETAIL;
  RETURN ARRAY[SQLSTATE, SQLERRM, v_detail];
END;
$$;

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008001": {"value": 10}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    '00000',
    'LIMITS: a number at the top of its range is stored'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008001": {"value": 11}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    'OV025',
    'LIMITS: a number above its range is refused'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008001": {"value": -1}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    'OV025',
    'LIMITS: a number below its range is refused'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008005": {"value": 99}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    '00000',
    'LIMITS: a limit that is not a number limits nothing'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008002": {"value": "12345"}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    '00000',
    'LIMITS: a text at its length is stored'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008002": {"value": "ääkkö"}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    '00000',
    'LIMITS: a text is measured in characters, not bytes'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008002": {"value": "123456"}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    'OV025',
    'LIMITS: a text over its length is refused'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008002": {"value": {"en": "ok", "fi": "123456"}}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    'OV025',
    'LIMITS: a text over its length in one language is refused'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008003": {"value": ["a", "b"]}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    '00000',
    'LIMITS: a list at its length is stored'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008003": {"value": ["a", {"en": "b"}, "c"]}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    'OV025',
    'LIMITS: a list over its length is refused'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008004": {"value": ["a", "b"]}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    '00000',
    'LIMITS: the most choices are stored'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008004": {"value": ["a", "b", "c"]}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    'OV025',
    'LIMITS: one choice too many is refused'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008004": {"value": ["a"]}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    '00000',
    'LIMITS: too few choices are stored'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008006": {"value": ["c", "a"]}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    '00000',
    'LIMITS: a ranking of the most choices is stored'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008006": {"value": ["c", "a", "b"]}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    'OV025',
    'LIMITS: a ranking of one choice too many is refused'
  );

SELECT
  is (
    pg_temp.refusal (s.question_id, s.answer),
    ARRAY[
      'OV025',
      format(
        'The answer to question %s is outside its limit %s',
        s.question_id,
        s.limit_name
      ),
      json_build_object(
        'questionId',
        s.question_id,
        'limit',
        s.limit_name
      )::text
    ],
    format(
      'LIMITS: the refusal of %s names the question and the limit',
      s.what
    )
  )
FROM
  (
    VALUES
      (
        'a number',
        'eeeeeeee-eeee-eeee-eeee-000000008001',
        '{"value": -1}'::jsonb,
        'min'
      ),
      (
        'a ranking',
        'eeeeeeee-eeee-eeee-eeee-000000008006',
        '{"value": ["c", "a", "b"]}'::jsonb,
        'maxSelections'
      )
  ) AS s (what, question_id, answer, limit_name);

SELECT
  is (
    pg_temp.refusal (s.question_id, s.answer),
    ARRAY['P0001', s.message, ''],
    format(
      'LIMITS: another refusal of an answer is passed on as it is: %s',
      s.message
    )
  )
FROM
  (
    VALUES
      (
        'eeeeeeee-eeee-eeee-eeee-000000008006',
        '{"value": ["a", "a"]}'::jsonb,
        'Ranking answer must not rank a choice twice'
      ),
      (
        'eeeeeeee-eeee-eeee-eeee-000000008006',
        '{"value": ["a"]}'::jsonb,
        'Ranking answer ranks fewer choices than the question requires'
      ),
      (
        'eeeeeeee-eeee-eeee-eeee-000000008001',
        '{"value": "11"}'::jsonb,
        'Answer for number question must be a number'
      )
  ) AS s (question_id, answer, message);

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008004": {"value": []}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    '00000',
    'LIMITS: an empty selection is stored'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008001": {"value": null}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    '00000',
    'LIMITS: an answer without a value is stored'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008001": {"value": 11}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    'OV025',
    'LIMITS: an administrator''s write is held to the limits too'
  );

SELECT
  is (
    private.answer_outside_limit ('11'::jsonb, 'number', '{"max": 10}'::jsonb),
    'max',
    'LIMITS: the limit an answer is outside is named'
  );

-- The stored text is five characters long; the limit is then lowered to three.
UPDATE questions
SET
  custom_data = '{"maxlength": 3}'::jsonb
WHERE
  id = 'eeeeeeee-eeee-eeee-eeee-000000008002';

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008002": {"value": "ääkkö", "info": "why"}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    '00000',
    'LIMITS: a stored value outside a limit lowered later stays while its open answer changes'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008002": {"value": "1234", "info": "why"}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    'OV025',
    'LIMITS: a new value is held to the lowered limit'
  );

UPDATE questions
SET
  custom_data = '{"maxlength": 3}'::jsonb
WHERE
  id = 'eeeeeeee-eeee-eeee-eeee-000000008001';

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      $q$SELECT upsert_answers('candidate', test_id('candidate_a'), '{"eeeeeeee-eeee-eeee-eeee-000000008001": {"value": 11}}'::jsonb, test_entity_version('candidate', test_id('candidate_a')))$q$
    ),
    '00000',
    'LIMITS: another type''s setting limits nothing'
  );

SELECT
  is (
    (
      SELECT
        answers -> 'eeeeeeee-eeee-eeee-eeee-000000008002' ->> 'value'
      FROM
        candidates
      WHERE
        id = test_id ('candidate_a')
    ),
    'ääkkö',
    'LIMITS: a refused write leaves the stored answer as it was'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
