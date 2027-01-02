-- 99zf-question-within-category.test.sql: a question applies only where its category does
--
-- - A question's list of elections, election rounds, constituencies or entity types that names something its category's list does not is refused with OV028, on insert, when a list changes and when the question moves to another category. A null or empty list names everything and is never outside; nothing is outside a category with no list.
-- - A question stored outside its category stays editable in its other columns.
-- - A category's list is not narrowed past one of its questions (OV028), unless that question was outside it already.
--
-- Every assertion runs as postgres: test_sqlstate_as switches to the named user for the one statement and back.
--
-- Depends on:
-- - 00-helpers.test.sql
-- - 103-questions.sql (enforce_question_within_category, enforce_category_holds_questions)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (9);

SELECT
  create_test_data ();

SELECT
  reset_role ();

-- Project A: CN, narrowed to candidates in round 1, holds QN; CW, with no list, holds QW.
CREATE FUNCTION pg_temp.n (p_name text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $fn$
  SELECT CASE p_name
    WHEN 'CN' THEN 'eeeeeeee-eeee-eeee-eeee-00000000af01'
    WHEN 'CW' THEN 'eeeeeeee-eeee-eeee-eeee-00000000af02'
    WHEN 'QN' THEN 'eeeeeeee-eeee-eeee-eeee-00000000af03'
    WHEN 'QW' THEN 'eeeeeeee-eeee-eeee-eeee-00000000af04'
  END::uuid;
$fn$;

CREATE FUNCTION pg_temp.set_question (p_question text, p_assignment text) RETURNS text LANGUAGE sql AS $fn$
  SELECT public.test_sqlstate_as('admin_a', format('UPDATE public.questions SET %s WHERE id = %L', p_assignment, pg_temp.n(p_question)));
$fn$;

CREATE FUNCTION pg_temp.set_category (p_category text, p_assignment text) RETURNS text LANGUAGE sql AS $fn$
  SELECT public.test_sqlstate_as('admin_a', format('UPDATE public.question_categories SET %s WHERE id = %L', p_assignment, pg_temp.n(p_category)));
$fn$;

INSERT INTO
  question_categories (
    id,
    project_id,
    name,
    category_type,
    sort_order,
    entity_type,
    election_rounds
  )
VALUES
  (
    pg_temp.n ('CN'),
    test_id ('project_a'),
    '{"en":"Narrow"}',
    'opinion',
    10,
    '["candidate"]',
    '[1]'
  ),
  (
    pg_temp.n ('CW'),
    test_id ('project_a'),
    '{"en":"Wide"}',
    'opinion',
    11,
    NULL,
    NULL
  );

INSERT INTO
  questions (
    id,
    project_id,
    type,
    category_id,
    name,
    sort_order
  )
VALUES
  (
    pg_temp.n ('QN'),
    test_id ('project_a'),
    'text',
    pg_temp.n ('CN'),
    '{"en":"QN"}',
    10
  ),
  (
    pg_temp.n ('QW'),
    test_id ('project_a'),
    'text',
    pg_temp.n ('CW'),
    '{"en":"QW"}',
    11
  );

SELECT
  is (
    ARRAY[
      pg_temp.set_question ('QN', $$entity_type = '["organization"]'$$),
      pg_temp.set_question (
        'QN',
        $$entity_type = '["candidate","organization"]'$$
      ),
      pg_temp.set_question ('QN', $$election_rounds = '[2]'$$)
    ],
    ARRAY['OV028', 'OV028', 'OV028'],
    'QUESTION: a list naming something the category does not is refused'
  );

SELECT
  is (
    ARRAY[
      pg_temp.set_question (
        'QN',
        $$entity_type = '["candidate"]', election_rounds = '[1]'$$
      ),
      pg_temp.set_question (
        'QN',
        $$entity_type = '[]', election_rounds = NULL$$
      ),
      pg_temp.set_question (
        'QN',
        format(
          $$election_ids = '["%s"]'$$,
          test_id ('election_a')
        )
      )
    ],
    ARRAY['00000', '00000', '00000'],
    'QUESTION: a list inside the category''s, an empty one, and any list where the category has none are stored'
  );

SELECT
  is (
    pg_temp.set_question (
      'QW',
      $$entity_type = '["organization"]', election_rounds = '[1,2]'$$
    ),
    '00000',
    'QUESTION: nothing is outside a category with no lists'
  );

SELECT
  is (
    pg_temp.set_question (
      'QW',
      format('category_id = %L', pg_temp.n ('CN'))
    ),
    'OV028',
    'MOVE: a question is not moved into a category its lists reach outside of'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        $$INSERT INTO public.questions (project_id, type, category_id, name, entity_type) VALUES (%L, 'text', %L, '{"en":"New"}', '["organization"]')$$,
        test_id ('project_a'),
        pg_temp.n ('CN')
      )
    ),
    'OV028',
    'INSERT: a new question is judged'
  );

SELECT
  is (
    ARRAY[
      pg_temp.set_category ('CW', $$entity_type = '["candidate"]'$$),
      pg_temp.set_category ('CW', $$election_rounds = '[1]'$$)
    ],
    ARRAY['OV028', 'OV028'],
    'CATEGORY: a list is not narrowed past one of the category''s questions'
  );

SELECT
  is (
    ARRAY[
      pg_temp.set_category (
        'CW',
        $$entity_type = '["organization","candidate"]', election_rounds = '[1,2,3]'$$
      ),
      pg_temp.set_category ('CN', $$entity_type = NULL$$)
    ],
    ARRAY['00000', '00000'],
    'CATEGORY: a list that still holds every question, and a widened one, are stored'
  );

-- A question stored outside its category, as rows written before the rule may be.
ALTER TABLE questions DISABLE TRIGGER enforce_question_within_category;

UPDATE questions
SET
  election_rounds = '[7]'
WHERE
  id = pg_temp.n ('QN');

ALTER TABLE questions ENABLE TRIGGER enforce_question_within_category;

SELECT
  is (
    ARRAY[
      pg_temp.set_question ('QN', $$name = '{"en":"Renamed"}'$$),
      pg_temp.set_question ('QN', $$election_rounds = '[7,8]'$$)
    ],
    ARRAY['00000', 'OV028'],
    'STORED: a question outside its category is edited elsewhere, and judged when its list changes'
  );

SELECT
  is (
    pg_temp.set_category ('CN', $$election_rounds = '[1,2]'$$),
    '00000',
    'STORED: a category is changed although a question was outside it already'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
