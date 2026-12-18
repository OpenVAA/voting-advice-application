-- 78-category-type.test.sql: a question category is an info or an opinion category
--
-- `public.category_type` holds 'info' and 'opinion' only, and `question_categories.category_type` is NOT NULL with DEFAULT 'opinion', so every category is one of the two and the data model needs no third reading. A category written without a type is an opinion category; 'default' and null are refused. Every assertion's description begins with `CATEGORY-TYPE: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id)
-- - 000-enums.sql (category_type)
-- - 103-questions.sql (question_categories.category_type)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (7);

SELECT
  create_test_data ();

SELECT
  is (
    enum_range(NULL::public.category_type)::text[],
    ARRAY['info', 'opinion'],
    'CATEGORY-TYPE: the enum holds info and opinion only'
  );

SELECT
  col_not_null (
    'public',
    'question_categories',
    'category_type',
    'CATEGORY-TYPE: the column is NOT NULL'
  );

SELECT
  col_default_is (
    'public',
    'question_categories',
    'category_type',
    'opinion',
    'CATEGORY-TYPE: the column defaults to opinion'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO question_categories (id, project_id, name) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007801', %L, '{"en":"Untyped"}'::jsonb)$$,
      test_id ('project_a')
    ),
    'CATEGORY-TYPE: a category written without a type is accepted'
  );

SELECT
  is (
    (
      SELECT
        category_type::text
      FROM
        question_categories
      WHERE
        id = 'eeeeeeee-eeee-eeee-eeee-000000007801'
    ),
    'opinion',
    'CATEGORY-TYPE: a category written without a type is an opinion category'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO question_categories (id, project_id, name, category_type) VALUES ('eeeeeeee-eeee-eeee-eeee-000000007802', %L, '{"en":"Default"}'::jsonb, 'default')$$,
      test_id ('project_a')
    ),
    '22P02',
    NULL,
    'CATEGORY-TYPE: the type default is refused'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE question_categories SET category_type = NULL WHERE id = %L$$,
      test_id ('question_category_a')
    ),
    '23502',
    NULL,
    'CATEGORY-TYPE: a null type is refused'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
