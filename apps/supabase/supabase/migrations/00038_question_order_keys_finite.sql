--------------------------------------------------------------------------------
-- Finite question order keys
--
-- WHAT IT ADDS. A check constraint on the `sort_order` column of public.question_categories (question_categories_sort_order_finite) and of public.questions (questions_sort_order_finite) that refuses `NaN`, `Infinity` and `-Infinity` with 23514, for every writer. A null key stays allowed.
--
-- WHAT IT LEAVES. Every column type, every stored key, every other constraint, trigger, policy and grant, every function, and all data.
--------------------------------------------------------------------------------

ALTER TABLE public.question_categories
ADD CONSTRAINT question_categories_sort_order_finite CHECK (
  sort_order <> 'NaN'::double precision
  AND sort_order > '-Infinity'::double precision
  AND sort_order < 'Infinity'::double precision
);

ALTER TABLE public.questions
ADD CONSTRAINT questions_sort_order_finite CHECK (
  sort_order <> 'NaN'::double precision
  AND sort_order > '-Infinity'::double precision
  AND sort_order < 'Infinity'::double precision
);
