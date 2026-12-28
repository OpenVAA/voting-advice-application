-- 76-preference-order-questions.test.sql: ranking (preferenceOrder) questions, their settings and their answers
--
-- A ranking question keeps at least two choices whose ids are unique non-blank strings, and optional whole-number bounds `custom_data.minSelections` and `custom_data.maxSelections` with 1 <= minSelections <= maxSelections <= the number of choices. A ranking answer is a non-empty array of distinct choice ids whose length lies in the effective bounds: exactly the number of choices when neither bound is set, otherwise from minSelections (default 1) to maxSelections (default the number of choices). A question edit that would leave a stored ranking invalid is refused naming the entity, and bulk_import stores a ranking question like any other. A multipleChoiceCategorical question's optional bounds are whole numbers with minSelections >= 0, maxSelections >= 1 and minSelections <= maxSelections, with no ceiling at the number of choices, checked on insert and when a bound changes. Every refusal states its exact message, and every fixture is created inside an assertion. Every assertion's description begins with `RANK: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, reset_role)
-- - 011-validation-functions.sql (validate_answer_value)
-- - 103-questions.sql (validate_question_choices)
-- - 105-answers.sql (validate_answers_jsonb, validate_question_type_change)
-- - 501-bulk-operations.sql (bulk_import)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (74);

SELECT
  create_test_data ();

-- =====================================================================
-- Section 1: the label and the validator's signature
-- =====================================================================
SELECT
  ok (
    'preferenceOrder' = ANY (enum_range(NULL::public.question_type)::text[]),
    'RANK: question_type has the preferenceOrder label'
  );

SELECT
  has_function (
    'public',
    'validate_answer_value',
    ARRAY['jsonb', 'question_type', 'jsonb', 'jsonb'],
    'RANK: validate_answer_value takes the question''s custom_data as a fourth argument'
  );

SELECT
  hasnt_function (
    'public',
    'validate_answer_value',
    ARRAY['jsonb', 'question_type', 'jsonb'],
    'RANK: no three-argument validate_answer_value is left'
  );

SELECT
  lives_ok (
    $$SELECT public.validate_answer_value('{"value": ["a", "b"]}'::jsonb, 'preferenceOrder', '[{"id":"a"},{"id":"b"}]'::jsonb, '{"minSelections": 3}'::jsonb)$$,
    'RANK: a minSelections above the number of choices is clamped to it, as the data model''s effective bounds clamp it'
  );

-- =====================================================================
-- Section 2: settings a ranking question is stored with
-- =====================================================================
SELECT
  lives_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007601', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, NULL)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    'RANK: a ranking question with three choices and no bounds is stored'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007602', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '{"minSelections": 2}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    'RANK: a ranking question with a minSelections only is stored'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007603', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '{"maxSelections": 2}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    'RANK: a ranking question with a maxSelections only is stored'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007604', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '{"minSelections": 1, "maxSelections": 2}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    'RANK: a ranking question with both bounds is stored'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007605', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '{"minSelections": null, "maxSelections": null}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    'RANK: a ranking question with both bounds null is stored'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007607', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '{"minSelections": 3, "maxSelections": 3}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    'RANK: a ranking question whose minSelections and maxSelections equal the number of choices is stored'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007608', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '{"min": 0, "max": 99}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    'RANK: a ranking question is not bounded by the number question keys min and max'
  );

-- =====================================================================
-- Section 3: settings a ranking question is refused with
-- =====================================================================
SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007610', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, NULL, NULL)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Choice-type question must have a choices array (type: preferenceOrder)',
    'RANK: a ranking question without choices is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007611', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '{"a": {"id": "a"}}'::jsonb, NULL)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Question choices must be a JSON array, got object',
    'RANK: a ranking question whose choices are an object is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007612', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":"a"}]'::jsonb, NULL)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Choice-type question must have at least 2 choices, got 1',
    'RANK: a ranking question with one choice is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007613', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '["a",{"id":"b"}]'::jsonb, NULL)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Each choice must be a JSON object',
    'RANK: a ranking question with a choice that is not an object is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007614', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"label":"a"},{"id":"b"}]'::jsonb, NULL)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Each choice must have an "id" property',
    'RANK: a ranking question with a choice without an id is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007615', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":{"x":1}},{"id":"b"}]'::jsonb, NULL)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Ranking question choice ids must be non-blank strings',
    'RANK: a ranking question with an object choice id is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007616', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":true},{"id":"b"}]'::jsonb, NULL)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Ranking question choice ids must be non-blank strings',
    'RANK: a ranking question with a boolean choice id is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007617', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":null},{"id":"b"}]'::jsonb, NULL)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Ranking question choice ids must be non-blank strings',
    'RANK: a ranking question with a null choice id is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007618', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":"a"},{"id":"a"},{"id":"b"}]'::jsonb, NULL)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Question choice ids must be unique',
    'RANK: a ranking question with a repeated choice id is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007606', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":1},{"id":2},{"id":3}]'::jsonb, NULL)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Ranking question choice ids must be non-blank strings',
    'RANK: a ranking question with numeric choice ids is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007619', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":""},{"id":"b"}]'::jsonb, NULL)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Ranking question choice ids must be non-blank strings',
    'RANK: a ranking question with an empty choice id is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007626', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":" \t "},{"id":"b"}]'::jsonb, NULL)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Ranking question choice ids must be non-blank strings',
    'RANK: a ranking question with a whitespace-only choice id is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007646', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":"\u00a0\u3000\ufeff"},{"id":"b"}]'::jsonb, NULL)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Ranking question choice ids must be non-blank strings',
    'RANK: a ranking question whose choice id holds only blanks private.blank_trimmed trims (no-break space, ideographic space, byte order mark) is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007620', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '{"minSelections": 1.5}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Ranking question minSelections must be a whole number or null',
    'RANK: a ranking question with a fractional minSelections is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007621', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '{"maxSelections": "2"}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Ranking question maxSelections must be a whole number or null',
    'RANK: a ranking question with a string maxSelections is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007622', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '{"minSelections": 0}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Ranking question minSelections must be between 1 and the number of choices',
    'RANK: a ranking question with minSelections 0 is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007623', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '{"minSelections": 4}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Ranking question minSelections must be between 1 and the number of choices',
    'RANK: a ranking question with a minSelections above the number of choices is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007624', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '{"maxSelections": 4}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Ranking question maxSelections must be between 1 and the number of choices',
    'RANK: a ranking question with a maxSelections above the number of choices is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007625', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '{"minSelections": 3, "maxSelections": 2}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Ranking question minSelections must not exceed its maxSelections',
    'RANK: a ranking question whose minSelections exceeds its maxSelections is refused'
  );

-- =====================================================================
-- Section 4: ranking answers that are stored
-- =====================================================================
SELECT
  lives_ok (
    format(
      $$UPDATE candidates SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007601', '{"value": ["c","a","b"]}'::jsonb) WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    'RANK: a complete ranking is stored'
  );

SELECT
  is (
    (
      SELECT
        answers -> 'eeeeeeee-eeee-eeee-eeee-000000007601'
      FROM
        candidates
      WHERE
        id = test_id ('candidate_a')
    ),
    '{"value": ["c","a","b"]}'::jsonb,
    'RANK: the stored ranking keeps its order'
  );

SELECT
  lives_ok (
    format(
      $$UPDATE candidates SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007601', '{"value": ["b","c","a"], "info": "Because"}'::jsonb) WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    'RANK: a complete ranking with a string info is stored'
  );

SELECT
  lives_ok (
    format(
      $$UPDATE candidates SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007604', '{"value": ["b"]}'::jsonb) WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    'RANK: a ranking of one choice is stored when minSelections is 1'
  );

SELECT
  lives_ok (
    format(
      $$UPDATE candidates SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007602', '{"value": ["a","b"]}'::jsonb) WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    'RANK: a ranking of exactly minSelections choices is stored'
  );

SELECT
  lives_ok (
    format(
      $$UPDATE candidates SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007603', '{"value": ["a","b"]}'::jsonb) WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    'RANK: a ranking of exactly maxSelections choices is stored'
  );

SELECT
  lives_ok (
    format(
      $$UPDATE candidates SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007607', '{"value": null}'::jsonb) WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    'RANK: a null ranking is stored as unanswered'
  );

SELECT
  lives_ok (
    format(
      $$UPDATE organizations SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007605', '{"value": ["a","b","c"]}'::jsonb) WHERE id = %L$$,
      test_id ('org_a')
    ),
    'RANK: an organization''s complete ranking is stored'
  );

-- =====================================================================
-- Section 5: ranking answers that are refused
-- =====================================================================
SELECT
  throws_ok (
    format(
      $$UPDATE candidates SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007601', '{"value": "a"}'::jsonb) WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    NULL,
    'Answer for ranking question must be an array',
    'RANK: a ranking that is not an array is refused'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE candidates SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007601', '{"value": []}'::jsonb) WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    NULL,
    'Answer for ranking question must rank at least one choice',
    'RANK: an empty ranking is refused'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE candidates SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007601', '{"value": [3,1,2]}'::jsonb) WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    NULL,
    'Each item in ranking answer must be a string choice ID',
    'RANK: a ranking with numeric items is refused'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE candidates SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007601', '{"value": [{"id":"a"}]}'::jsonb) WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    NULL,
    'Each item in ranking answer must be a string choice ID',
    'RANK: a ranking with an object item is refused'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE candidates SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007601', '{"value": [true]}'::jsonb) WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    NULL,
    'Each item in ranking answer must be a string choice ID',
    'RANK: a ranking with a boolean item is refused'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE candidates SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007601', '{"value": [null]}'::jsonb) WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    NULL,
    'Each item in ranking answer must be a string choice ID',
    'RANK: a ranking with a null item is refused'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE candidates SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007601', '{"value": ["a","z","b"]}'::jsonb) WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    NULL,
    'Ranking answer choice ID not in valid choices',
    'RANK: a ranking with an id that is not a choice is refused'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE candidates SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007601', '{"value": ["a","a","b"]}'::jsonb) WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    NULL,
    'Ranking answer must not rank a choice twice',
    'RANK: a ranking that names a choice twice is refused'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE candidates SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007602', '{"value": ["a"]}'::jsonb) WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    NULL,
    'Ranking answer ranks fewer choices than the question requires',
    'RANK: a ranking shorter than minSelections is refused'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE candidates SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007603', '{"value": ["a","b","c"]}'::jsonb) WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    'OV025',
    'The answer to question eeeeeeee-eeee-eeee-eeee-000000007603 is outside its limit maxSelections',
    'RANK: a ranking longer than maxSelections is refused'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE candidates SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007601', '{"value": ["a","b"]}'::jsonb) WHERE id = %L$$,
      test_id ('candidate_a')
    ),
    NULL,
    'Ranking answer ranks fewer choices than the question requires',
    'RANK: a partial ranking is refused when neither bound is set'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE organizations SET answers = answers || jsonb_build_object('eeeeeeee-eeee-eeee-eeee-000000007605', '{"value": ["a","a","b"]}'::jsonb) WHERE id = %L$$,
      test_id ('org_a')
    ),
    NULL,
    'Ranking answer must not rank a choice twice',
    'RANK: an organization''s ranking that names a choice twice is refused'
  );

-- =====================================================================
-- Section 6: question edits over stored rankings
-- =====================================================================
SELECT
  throws_ok (
    $$UPDATE questions SET custom_data = '{"minSelections": 3, "maxSelections": 2}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007604' AND type = 'preferenceOrder'$$,
    NULL,
    'Ranking question minSelections must not exceed its maxSelections',
    'RANK: an edit to settings that are invalid is refused by the settings rule first'
  );

SELECT
  throws_like (
    $$UPDATE questions SET custom_data = '{"minSelections": 2, "maxSelections": 2}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007604' AND type = 'preferenceOrder'$$,
    '%candidate%would be invalid: Ranking answer ranks fewer choices than the question requires',
    'RANK: raising minSelections above a stored ranking''s length is refused'
  );

SELECT
  throws_like (
    $$UPDATE questions SET custom_data = '{"maxSelections": 2}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007601' AND type = 'preferenceOrder'$$,
    '%candidate%would be invalid: Ranking answer ranks more choices than the question allows',
    'RANK: lowering maxSelections below a stored ranking''s length is refused'
  );

SELECT
  throws_like (
    $$UPDATE questions SET choices = '[{"id":"a"},{"id":"b"},{"id":"c"},{"id":"d"}]'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007601' AND type = 'preferenceOrder'$$,
    '%candidate%would be invalid: Ranking answer ranks fewer choices than the question requires',
    'RANK: adding a choice under a stored complete ranking is refused'
  );

SELECT
  throws_like (
    $$UPDATE questions SET choices = '[{"id":"a"},{"id":"b"}]'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007601' AND type = 'preferenceOrder'$$,
    '%candidate%would be invalid: Ranking answer choice ID not in valid choices',
    'RANK: removing a ranked choice is refused'
  );

SELECT
  throws_like (
    $$UPDATE questions SET custom_data = '{"maxSelections": 2}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007605' AND type = 'preferenceOrder'$$,
    '%organization%would be invalid: Ranking answer ranks more choices than the question allows',
    'RANK: lowering maxSelections below an organization''s stored ranking is refused'
  );

SELECT
  lives_ok (
    $$UPDATE questions SET custom_data = '{"maxSelections": 3}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007603' AND type = 'preferenceOrder'$$,
    'RANK: widening maxSelections over stored rankings is accepted'
  );

SELECT
  is (
    (
      SELECT
        custom_data -> 'maxSelections'
      FROM
        questions
      WHERE
        id = 'eeeeeeee-eeee-eeee-eeee-000000007603'
    ),
    '3'::jsonb,
    'RANK: the widened maxSelections is stored'
  );

SELECT
  lives_ok (
    $$UPDATE questions SET choices = '[{"id":"a"},{"id":"b"},{"id":"c"},{"id":"d"}]'::jsonb, custom_data = '{"maxSelections": 3}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007601' AND type = 'preferenceOrder'$$,
    'RANK: adding a choice under a stored complete ranking is accepted when the same edit sets maxSelections to the former choice count'
  );

SELECT
  is (
    (
      SELECT
        jsonb_array_length(choices)
      FROM
        questions
      WHERE
        id = 'eeeeeeee-eeee-eeee-eeee-000000007601'
    ),
    4,
    'RANK: the added choice is stored'
  );

-- =====================================================================
-- Section 7: bulk_import of a ranking question, then an answer to it
-- =====================================================================
-- The service role is the seeder's role.
SELECT
  set_config('request.jwt.claims', '', true);

SELECT
  set_config('role', 'service_role', true);

SELECT
  lives_ok (
    format(
      $$SELECT public.bulk_import (jsonb_build_object('questions', jsonb_build_array(jsonb_build_object('project_id', %L, 'external_id', 'po-import', 'type', 'preferenceOrder', 'category', %L, 'choices', '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, 'custom_data', '{"minSelections": 1, "maxSelections": 2}'::jsonb))))$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    'RANK: bulk_import stores a ranking question'
  );

SELECT
  throws_like (
    format(
      $$SELECT public.bulk_import (jsonb_build_object('questions', jsonb_build_array(jsonb_build_object('project_id', %L, 'external_id', 'po-import-bad', 'type', 'preferenceOrder', 'category', %L, 'choices', '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, 'custom_data', '{"minSelections": 3, "maxSelections": 2}'::jsonb))))$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    '%Ranking question minSelections must not exceed its maxSelections%',
    'RANK: bulk_import refuses a ranking question whose minSelections exceeds its maxSelections'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        jsonb_build_object(
          'type',
          q.type::text,
          'choices',
          q.choices,
          'custom_data',
          q.custom_data
        )
      FROM
        questions q
      WHERE
        q.project_id = test_id ('project_a')
        AND q.external_id = 'po-import'
    ),
    '{"type": "preferenceOrder", "choices": [{"id":"a"},{"id":"b"},{"id":"c"}], "custom_data": {"minSelections": 1, "maxSelections": 2}}'::jsonb,
    'RANK: the imported question keeps its type, choices and bounds'
  );

SELECT
  lives_ok (
    format(
      $$UPDATE candidates SET answers = answers || jsonb_build_object((SELECT q.id::text FROM questions q WHERE q.project_id = %L AND q.external_id = 'po-import'), '{"value": ["b","a"]}'::jsonb) WHERE id = %L$$,
      test_id ('project_a'),
      test_id ('candidate_a')
    ),
    'RANK: a ranking answer to the imported question is stored'
  );

SELECT
  is (
    (
      SELECT
        c.answers -> q.id::text
      FROM
        candidates c,
        questions q
      WHERE
        c.id = test_id ('candidate_a')
        AND q.project_id = test_id ('project_a')
        AND q.external_id = 'po-import'
    ),
    '{"value": ["b","a"]}'::jsonb,
    'RANK: the ranking answer to the imported question is read back'
  );

-- =====================================================================
-- Section 8: the bounds of a multiple-choice categorical question
-- =====================================================================
SELECT
  lives_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007640', %L, 'multipleChoiceCategorical', %L, '{"en":"Pick"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '{"minSelections": 0, "maxSelections": 9}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    'RANK: a multiple-choice question with minSelections 0 and a maxSelections above the number of choices is stored'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007641', %L, 'multipleChoiceCategorical', %L, '{"en":"Pick"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '{"maxSelections": 0}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Multiple-choice question maxSelections must be at least 1',
    'RANK: a multiple-choice question with maxSelections 0 is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007642', %L, 'multipleChoiceCategorical', %L, '{"en":"Pick"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '{"minSelections": 1.5}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Multiple-choice question minSelections must be a whole number or null',
    'RANK: a multiple-choice question with a fractional minSelections is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007643', %L, 'multipleChoiceCategorical', %L, '{"en":"Pick"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '{"minSelections": -1}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Multiple-choice question minSelections must be at least 0',
    'RANK: a multiple-choice question with a negative minSelections is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007644', %L, 'multipleChoiceCategorical', %L, '{"en":"Pick"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '{"minSelections": 3, "maxSelections": 2}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Multiple-choice question minSelections must not exceed its maxSelections',
    'RANK: a multiple-choice question whose minSelections exceeds its maxSelections is refused'
  );

-- A row stored before the rule is built with the trigger disabled, inside this transaction only.
SELECT
  lives_ok (
    format(
      $$ALTER TABLE questions DISABLE TRIGGER validate_question_choices_before_insert_or_update; INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007645', %L, 'multipleChoiceCategorical', %L, '{"en":"Legacy"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '{"maxSelections": 0}'::jsonb); ALTER TABLE questions ENABLE TRIGGER validate_question_choices_before_insert_or_update$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    'RANK: fixture, a multiple-choice question stored with invalid bounds before the rule'
  );

SELECT
  lives_ok (
    $$UPDATE questions SET name = '{"en":"Legacy, renamed"}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007645'$$,
    'RANK: an edit that leaves invalid multiple-choice bounds untouched is not re-checked'
  );

SELECT
  throws_ok (
    $$UPDATE questions SET custom_data = '{"minSelections": 1, "maxSelections": 0}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007645'$$,
    NULL,
    'Multiple-choice question maxSelections must be at least 1',
    'RANK: an edit of multiple-choice bounds that are still invalid is refused'
  );

SELECT
  lives_ok (
    $$UPDATE questions SET custom_data = '{"maxSelections": 2}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007645'$$,
    'RANK: an edit that makes the multiple-choice bounds valid is accepted'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
