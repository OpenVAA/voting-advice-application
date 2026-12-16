--------------------------------------------------------------------------------
-- Question order
--
-- WHAT IT ADDS. public.admin_reorder_questions(uuid, jsonb), plpgsql with invoker rights, EXECUTE revoked from PUBLIC and anon and granted to authenticated: stores, in one call, the order of every category of a project and of every question inside each, for a caller with `project.edit_questions` on the project (42501 otherwise). An order of the wrong shape is refused with 22023 and an order whose set of categories and questions differs from the stored one with OV013; category `sort_order` becomes the 0-based position and question `sort_order` the 0-based position running across the project in the new category order, and only rows whose position changes are written. An UPDATE that affects fewer rows than must move is refused whole with 42501.
--
-- WHAT IT LEAVES. Every table, column, trigger, policy and grant, every existing function, and all data.
--------------------------------------------------------------------------------

--------------------------------------------------------------------------------
-- admin_reorder_questions: store a new order of the project's categories and questions in one call, for a caller who edits the project's questions
--
-- p_order is `[{"category_id": "<uuid>", "question_ids": ["<uuid>", …]}, …]`: every category of p_project_id once, in the new order, and inside each every question of that category once, in the new order. Drafts are rows like any other and are listed too.
--
-- Positions: a category's `sort_order` is its 0-based position in p_order; a question's `sort_order` is its 0-based position running across the whole project in the new category order (the first category's questions first, then the second's), so a reader that sorts categories and then questions by `sort_order`, and one that sorts every question of the project by it, see the same order.
--
-- Refusals, every one raised before the first write, so a refused call changes nothing:
-- - 42501 when the caller does not hold `project.edit_questions` on p_project_id.
-- - 22023 when p_order is not of the shape above: NULL, not an array, an element that is not an object, a `category_id` that is not a string, a `question_ids` that is not an array of strings, or an id that is not a uuid.
-- - OV013 (`question set changed`) when the set in p_order differs from the stored one: a category or question missing, extra, named twice, of another project, or listed under a category other than its stored one. The order was built from a stale view; the caller reads again.
--
-- The project's categories and then its questions are locked, in id order, before the comparison, so a concurrent writer cannot change the set between the comparison and the writes.
--
-- Only rows whose position changes are written, so an unmoved row keeps its version. The writes never name the version column, so the version guard (enforce_row_version) does not apply, and a moved row gets a new version from its trigger: an edit page open on a moved row then meets OV007 on save and reads again.
--
-- Invoker rights: the row-level security UPDATE policies, which admit `project.edit_questions`, gate every write as well as the explicit check. Row-level security skips a hidden row's UPDATE without an error, so each UPDATE's row count is compared with the number of rows that must move, and a shortfall is refused whole with 42501 rather than left as a partial order. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_reorder_questions (p_project_id uuid, p_order jsonb) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_category_ids uuid[];
  v_question_ids uuid[];
  v_question_categories uuid[];
  v_expected integer;
  v_rows integer;
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_questions'), false) THEN
    RAISE EXCEPTION 'admin_reorder_questions: not allowed' USING ERRCODE = '42501';
  END IF;

  IF p_order IS NULL OR jsonb_typeof(p_order) <> 'array' THEN
    RAISE EXCEPTION 'admin_reorder_questions: the order must be a JSON array' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_order) AS c(value)
    WHERE jsonb_typeof(c.value) <> 'object'
      OR jsonb_typeof(c.value -> 'category_id') IS DISTINCT FROM 'string'
      OR jsonb_typeof(c.value -> 'question_ids') IS DISTINCT FROM 'array'
  ) THEN
    RAISE EXCEPTION 'admin_reorder_questions: each element must be {"category_id", "question_ids"}' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_order) AS c(value)
    CROSS JOIN jsonb_array_elements(c.value -> 'question_ids') AS q(value)
    WHERE jsonb_typeof(q.value) <> 'string'
  ) THEN
    RAISE EXCEPTION 'admin_reorder_questions: each question id must be a string' USING ERRCODE = '22023';
  END IF;

  BEGIN
    SELECT COALESCE(array_agg((c.value ->> 'category_id')::uuid ORDER BY c.position), ARRAY[]::uuid[])
    INTO v_category_ids
    FROM jsonb_array_elements(p_order) WITH ORDINALITY AS c(value, position);

    SELECT
      COALESCE(array_agg((q.value #>> '{}')::uuid ORDER BY c.position, q.position), ARRAY[]::uuid[]),
      COALESCE(array_agg((c.value ->> 'category_id')::uuid ORDER BY c.position, q.position), ARRAY[]::uuid[])
    INTO v_question_ids, v_question_categories
    FROM jsonb_array_elements(p_order) WITH ORDINALITY AS c(value, position)
    CROSS JOIN jsonb_array_elements(c.value -> 'question_ids') WITH ORDINALITY AS q(value, position);
  EXCEPTION WHEN invalid_text_representation THEN
    RAISE EXCEPTION 'admin_reorder_questions: every id must be a uuid' USING ERRCODE = '22023';
  END;

  PERFORM 1 FROM public.question_categories WHERE project_id = p_project_id ORDER BY id FOR UPDATE;
  PERFORM 1 FROM public.questions WHERE project_id = p_project_id ORDER BY id FOR UPDATE;

  IF cardinality(v_category_ids) <> (SELECT count(DISTINCT x) FROM unnest(v_category_ids) AS x)
     OR cardinality(v_question_ids) <> (SELECT count(DISTINCT x) FROM unnest(v_question_ids) AS x)
     OR EXISTS (
       SELECT qc.id FROM public.question_categories qc WHERE qc.project_id = p_project_id
       EXCEPT
       SELECT x FROM unnest(v_category_ids) AS x
     )
     OR EXISTS (
       SELECT x FROM unnest(v_category_ids) AS x
       EXCEPT
       SELECT qc.id FROM public.question_categories qc WHERE qc.project_id = p_project_id
     )
     OR EXISTS (
       SELECT q.id, q.category_id FROM public.questions q WHERE q.project_id = p_project_id
       EXCEPT
       SELECT n.id, n.category_id FROM unnest(v_question_ids, v_question_categories) AS n(id, category_id)
     )
     OR EXISTS (
       SELECT n.id, n.category_id FROM unnest(v_question_ids, v_question_categories) AS n(id, category_id)
       EXCEPT
       SELECT q.id, q.category_id FROM public.questions q WHERE q.project_id = p_project_id
     ) THEN
    RAISE EXCEPTION 'question set changed' USING ERRCODE = 'OV013';
  END IF;

  SELECT count(*) INTO v_expected
  FROM public.question_categories qc
  JOIN unnest(v_category_ids) WITH ORDINALITY AS n(id, position) ON n.id = qc.id
  WHERE qc.project_id = p_project_id
    AND qc.sort_order IS DISTINCT FROM (n.position - 1)::integer;

  UPDATE public.question_categories qc
  SET sort_order = (n.position - 1)::integer
  FROM unnest(v_category_ids) WITH ORDINALITY AS n(id, position)
  WHERE qc.id = n.id
    AND qc.project_id = p_project_id
    AND qc.sort_order IS DISTINCT FROM (n.position - 1)::integer;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> v_expected THEN
    RAISE EXCEPTION 'admin_reorder_questions: not allowed' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO v_expected
  FROM public.questions q
  JOIN unnest(v_question_ids) WITH ORDINALITY AS n(id, position) ON n.id = q.id
  WHERE q.project_id = p_project_id
    AND q.sort_order IS DISTINCT FROM (n.position - 1)::integer;

  UPDATE public.questions q
  SET sort_order = (n.position - 1)::integer
  FROM unnest(v_question_ids) WITH ORDINALITY AS n(id, position)
  WHERE q.id = n.id
    AND q.project_id = p_project_id
    AND q.sort_order IS DISTINCT FROM (n.position - 1)::integer;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> v_expected THEN
    RAISE EXCEPTION 'admin_reorder_questions: not allowed' USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_reorder_questions (uuid, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_reorder_questions (uuid, jsonb) TO authenticated;
