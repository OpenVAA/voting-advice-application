--------------------------------------------------------------------------------
-- A question category is an info or an opinion category
--
-- WHAT IT ADDS. Nothing.
--
-- WHAT IT CHANGES. public.category_type holds two values, 'info' and 'opinion': the value 'default' is removed. A question category whose category_type is 'default' or null is first set to 'opinion', the column's default, which also sets its updated_at. Because PostgreSQL cannot drop a value from an enum, the type is renamed, a new public.category_type is created with the two values, public.question_categories.category_type is converted to it and the old type is dropped. The column becomes NOT NULL, keeping its DEFAULT 'opinion'.
--
-- WHAT IT LEAVES. Every other column, trigger, policy, grant and function. No function reads category_type by type; get_questions returns the column as it is stored.
--------------------------------------------------------------------------------
UPDATE public.question_categories
SET
  category_type = 'opinion'
WHERE
  category_type IS NULL
  OR category_type = 'default';

ALTER TABLE public.question_categories
ALTER COLUMN category_type
DROP DEFAULT;

ALTER TYPE public.category_type
RENAME TO category_type_old;

CREATE TYPE public.category_type AS ENUM('info', 'opinion');

ALTER TABLE public.question_categories
ALTER COLUMN category_type TYPE public.category_type USING category_type::text::public.category_type;

DROP TYPE public.category_type_old;

ALTER TABLE public.question_categories
ALTER COLUMN category_type
SET DEFAULT 'opinion',
ALTER COLUMN category_type
SET NOT NULL;
