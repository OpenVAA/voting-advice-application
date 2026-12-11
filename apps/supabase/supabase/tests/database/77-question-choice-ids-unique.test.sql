-- 77-question-choice-ids-unique.test.sql: a choice question's choice ids are unique as JSON values
--
-- Choice ids are compared as JSON values, the way an answer is matched to a choice, so the numbers 1 and 1.0 are the same id while the strings "1" and "1.0" are two. A question whose choices repeat an id is refused on insert and on an edit of its choices; an edit that leaves the choices untouched is not re-checked, except on a ranking question, which is checked on every write and whose ids must also be non-blank strings (76-preference-order-questions.test.sql). Every assertion's description begins with `CHOICE-ID: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id)
-- - 011-validation-functions.sql (is_valid_choice_id)
-- - 103-questions.sql (validate_question_choices)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (11);

SELECT
  create_test_data ();

-- =====================================================================
-- Section 1: insert
-- =====================================================================
SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007701', %L, 'singleChoiceCategorical', %L, '{"en":"Q"}'::jsonb, '[{"id":1},{"id":1.0}]'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Question choice ids must be unique',
    'CHOICE-ID: choice ids 1 and 1.0 on a single-choice question are refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007702', %L, 'multipleChoiceCategorical', %L, '{"en":"Q"}'::jsonb, '[{"id":2},{"id":1},{"id":1.00}]'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Question choice ids must be unique',
    'CHOICE-ID: choice ids 1 and 1.00 on a multiple-choice question are refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007703', %L, 'singleChoiceOrdinal', %L, '{"en":"Q"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"a"}]'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Question choice ids must be unique',
    'CHOICE-ID: a repeated string choice id on an ordinal question is refused'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007704', %L, 'singleChoiceOrdinal', %L, '{"en":"Q"}'::jsonb, '[{"id":1},{"id":2},{"id":"1"}]'::jsonb)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    'CHOICE-ID: distinct ids, the number 1 and the string "1" among them, are stored'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007705', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":"1"},{"id":"1.0"}]'::jsonb, NULL)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    'CHOICE-ID: a ranking question with the string ids "1" and "1.0" is stored'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices, custom_data) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007706', %L, 'preferenceOrder', %L, '{"en":"Rank"}'::jsonb, '[{"id":1},{"id":1.0}]'::jsonb, NULL)$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    NULL,
    'Ranking question choice ids must be non-blank strings',
    'CHOICE-ID: a ranking question with the number ids 1 and 1.0 is refused by the ranking rule'
  );

-- =====================================================================
-- Section 2: edit
-- =====================================================================
SELECT
  throws_ok (
    $$UPDATE questions SET choices = '[{"id":1},{"id":2},{"id":2.0}]'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007704'$$,
    NULL,
    'Question choice ids must be unique',
    'CHOICE-ID: an edit that makes two choice ids collide is refused'
  );

-- A row stored before the rule is built with the trigger disabled, inside this transaction only.
SELECT
  lives_ok (
    format(
      $$ALTER TABLE questions DISABLE TRIGGER validate_question_choices_before_insert_or_update; INSERT INTO questions (id, project_id, type, category_id, name, choices) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007707', %L, 'singleChoiceCategorical', %L, '{"en":"Legacy"}'::jsonb, '[{"id":1},{"id":1.0}]'::jsonb); ALTER TABLE questions ENABLE TRIGGER validate_question_choices_before_insert_or_update$$,
      test_id ('project_a'),
      test_id ('question_category_a')
    ),
    'CHOICE-ID: fixture, a question stored with colliding ids before the rule'
  );

SELECT
  lives_ok (
    $$UPDATE questions SET name = '{"en":"Legacy, renamed"}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007707'$$,
    'CHOICE-ID: an edit that leaves colliding choices untouched is not re-checked'
  );

SELECT
  throws_ok (
    $$UPDATE questions SET choices = '[{"id":1},{"id":1.0},{"id":3}]'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007707'$$,
    NULL,
    'Question choice ids must be unique',
    'CHOICE-ID: an edit of colliding choices that still collide is refused'
  );

SELECT
  lives_ok (
    $$UPDATE questions SET choices = '[{"id":1},{"id":3}]'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007707'$$,
    'CHOICE-ID: an edit that resolves the collision is accepted'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
