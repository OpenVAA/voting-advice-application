-- Question RPC functions
--
-- Functions:
-- - get_questions() - return question categories and their questions in one round trip
-- - admin_question_answer_counts() - each question's number of candidate and organization answers, for a caller who edits the project's questions
-- - admin_reorder_questions() - store a new arrangement of the project's categories and questions in one call, writing only the keys of the rows that move, for a caller who edits the project's questions
--------------------------------------------------------------------------------
-- get_questions RPC: returns question categories and questions in a single round trip
--
-- The return is a single jsonb value of the shape { "categories": [...], "questions": [...] }. It is jsonb rather than a table because the two result sets have different shapes, and because a jsonb return adds no column nullability for the generated types to misstate; the adapter validates the payload with zod.
--
-- p_project_id is REQUIRED and carries no DEFAULT, so a caller that omits it gets an undefined_function error rather than every project's questions.
--
-- Order: categories by `sort_order` with nulls last and then by id; questions by their category's place in that order first, and within a category by their own `sort_order` with nulls last and then by id, because a question's key orders it only within its category.
--
-- Drafts are excluded for every caller: a draft category, a draft question and every question of a draft category (private.question_category_is_draft). The voter app viewed by a signed-in administrator therefore shows what anon sees; an editor reads draft rows from the tables directly, where the read policies admit `project.edit_questions`.
--
-- Filter semantics, on the three OPTIONAL axes and for both tables: NULL or empty means "applies to all", never "applies to none". A row is included when the parameter is NULL, when the row's column is NULL, when the column is an empty array, or when the column contains the parameter. Categories and questions are filtered independently, so a question narrower than its category is excluded on its own terms.
--
-- Note that question_categories.election_rounds and questions.election_rounds are JSONB arrays, unlike the scalar nominations.election_round that get_nominations filters; the two predicates are not interchangeable.
--
-- SECURITY INVOKER: the reads run with the caller's permissions, so the question_categories and questions RLS policies gate the caller rather than the function owner.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_questions (
  p_project_id uuid,
  p_election_id uuid DEFAULT NULL,
  p_constituency_id uuid DEFAULT NULL,
  p_election_round integer DEFAULT NULL
) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object(
    'categories',
    COALESCE(
      (
        SELECT jsonb_agg(to_jsonb(qc) ORDER BY qc.sort_order NULLS LAST, qc.id)
        FROM public.question_categories qc
        -- The project predicate is an unconditional equality rather than the `IS NULL OR` shape the other three filters use: there is no every-project case. It comes first so the project bound is found without reading past the three optional filters.
        WHERE qc.project_id = p_project_id
          AND NOT qc.draft
          AND (p_election_id IS NULL
               OR qc.election_ids IS NULL
               OR jsonb_array_length(qc.election_ids) = 0
               OR qc.election_ids @> to_jsonb(p_election_id::text))
          AND (p_constituency_id IS NULL
               OR qc.constituency_ids IS NULL
               OR jsonb_array_length(qc.constituency_ids) = 0
               OR qc.constituency_ids @> to_jsonb(p_constituency_id::text))
          AND (p_election_round IS NULL
               OR qc.election_rounds IS NULL
               OR jsonb_array_length(qc.election_rounds) = 0
               OR qc.election_rounds @> to_jsonb(p_election_round))
      ),
      '[]'::jsonb
    ),
    'questions',
    COALESCE(
      (
        SELECT jsonb_agg(to_jsonb(q) ORDER BY qc.sort_order NULLS LAST, qc.id, q.sort_order NULLS LAST, q.id)
        FROM public.questions q
        LEFT JOIN public.question_categories qc ON qc.id = q.category_id
        WHERE q.project_id = p_project_id
          AND NOT q.draft
          AND NOT private.question_category_is_draft (q.category_id)
          AND (p_election_id IS NULL
               OR q.election_ids IS NULL
               OR jsonb_array_length(q.election_ids) = 0
               OR q.election_ids @> to_jsonb(p_election_id::text))
          AND (p_constituency_id IS NULL
               OR q.constituency_ids IS NULL
               OR jsonb_array_length(q.constituency_ids) = 0
               OR q.constituency_ids @> to_jsonb(p_constituency_id::text))
          AND (p_election_round IS NULL
               OR q.election_rounds IS NULL
               OR jsonb_array_length(q.election_rounds) = 0
               OR q.election_rounds @> to_jsonb(p_election_round))
      ),
      '[]'::jsonb
    )
  );
$$;

GRANT
EXECUTE ON FUNCTION public.get_questions (uuid, uuid, uuid, integer) TO anon,
authenticated;

--------------------------------------------------------------------------------
-- admin_question_answer_counts: each question's number of candidate and organization answers, for a caller who edits the project's questions
--
-- One row for every question of p_project_id, drafts included, with the number of candidates and the number of organizations holding an answer entry for the question. A count is the number of entities whose `answers` hold the question's key, whatever its value, an empty array included: the entries a question delete removes and a question edit re-validates. A question nobody answered has 0 and 0.
--
-- Returns no row -- never raises -- to a caller without `project.edit_questions` on p_project_id. The permission is asked once per call.
--
-- SECURITY INVOKER: the counts cover only the rows the caller's own row-level security admits, and every holder of `project.edit_questions` also holds `project.read_entities`, which admits every entity of the project. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_question_answer_counts (p_project_id uuid) RETURNS TABLE (
  question_id uuid,
  candidate_count integer,
  organization_count integer
) LANGUAGE sql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
  WITH answered AS (
    SELECT k AS question_key, true AS is_candidate
    FROM public.candidates c, jsonb_object_keys(c.answers) AS k
    WHERE c.project_id = p_project_id
      AND jsonb_typeof(c.answers) = 'object'
    UNION ALL
    SELECT k AS question_key, false AS is_candidate
    FROM public.organizations o, jsonb_object_keys(o.answers) AS k
    WHERE o.project_id = p_project_id
      AND jsonb_typeof(o.answers) = 'object'
  )
  SELECT
    q.id,
    (count(a.question_key) FILTER (WHERE a.is_candidate))::integer,
    (count(a.question_key) FILTER (WHERE NOT a.is_candidate))::integer
  FROM public.questions q
  LEFT JOIN answered a ON a.question_key = q.id::text
  WHERE q.project_id = p_project_id
    AND (SELECT COALESCE(public.user_can('project', p_project_id, 'project.edit_questions'), false))
  GROUP BY q.id;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_question_answer_counts (uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_question_answer_counts (uuid) TO authenticated;

--------------------------------------------------------------------------------
-- admin_reorder_questions: store a new arrangement of the project's categories and questions in one call, writing only the keys of the rows that move, for a caller who edits the project's questions
--
-- p_order is `[{"category_id": "<uuid>", "question_ids": ["<uuid>", …]}, …]`: every category of p_project_id once, in the new order, and inside each every question of that category once, in the new order. Drafts are rows like any other and are listed too.
--
-- p_keys is `{"categories": [{"id": "<uuid>", "sort_order": <number>}, …], "questions": [{"id": "<uuid>", "sort_order": <number>}, …]}`: the new `sort_order` of each row that moves, and of no other row. Both lists are present, either may be empty. A category's key orders it among the project's categories; a question's key orders it within its category only. The caller computes the keys; this function compares and writes them, and does no key arithmetic.
--
-- Refusals, every one raised before the first write, so a refused call changes nothing:
-- - 42501 when the caller does not hold `project.edit_questions` on p_project_id.
-- - 22023 when p_order is not of the shape above: NULL, not an array, an element that is not an object, a `category_id` that is not a string, a `question_ids` that is not an array of strings, or an id that is not a uuid.
-- - 22023 when p_keys is not of the shape above: NULL, not an object, a list missing or not an array, an element that is not an object, an `id` that is not a uuid string, a `sort_order` that is not a JSON number or is out of `double precision` range, an id named twice in one list, or an id p_order does not name in that role (a category key for a category of p_order, a question key for a question of p_order).
-- - OV013 (`question set changed`) when the set in p_order differs from the stored one: a category or question missing, extra, named twice, of another project, or listed under a category other than its stored one.
-- - OV013 (`question set changed`) when the order that results from the keys is not p_order: each row's key is its new key when p_keys names it and its stored key otherwise, the categories are ranked by key with nulls last and then by id, the questions likewise within each category, and every rank must equal the row's position in p_order. A concurrent reorder between the caller's read and this call, or keys computed from a stale read, land here.
-- In both OV013 cases the arrangement or its keys were built from a stale view; the caller reads again. The function guards the keys a call sends, not the arrangement it asks for: a caller that reads the keys again and sends the same arrangement with them, as the Admin App's writer does, overrides a concurrent reorder of the same rows (last writer wins), and only a change to the set of rows stays a refusal.
--
-- The project's categories and then its questions are locked, in id order, before the comparisons, so a concurrent writer cannot change the set or the keys between the comparisons and the writes.
--
-- Only rows whose key changes are written, so an unmoved row keeps its version. The writes never name `updated_at`, so the version guard (enforce_row_version) does not apply, and a moved row gets a new version from its trigger: an edit page open on a moved row then meets OV007 on save and reads again, and one open on an unmoved row does not.
--
-- Invoker rights: the row-level security UPDATE policies, which admit `project.edit_questions`, gate every write as well as the explicit check. Row-level security skips a hidden row's UPDATE without an error, so each UPDATE's row count is compared with the number of rows whose key changes, and a shortfall is refused whole with 42501 rather than left as a partial order. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_reorder_questions (p_project_id uuid, p_order jsonb, p_keys jsonb) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_category_ids uuid[];
  v_question_ids uuid[];
  v_question_categories uuid[];
  v_category_key_ids uuid[];
  v_category_keys double precision[];
  v_question_key_ids uuid[];
  v_question_keys double precision[];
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

  IF p_keys IS NULL
     OR jsonb_typeof(p_keys) <> 'object'
     OR jsonb_typeof(p_keys -> 'categories') IS DISTINCT FROM 'array'
     OR jsonb_typeof(p_keys -> 'questions') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'admin_reorder_questions: the keys must be {"categories": [...], "questions": [...]}' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM (
      SELECT e.value FROM jsonb_array_elements(p_keys -> 'categories') AS e(value)
      UNION ALL
      SELECT e.value FROM jsonb_array_elements(p_keys -> 'questions') AS e(value)
    ) AS k
    WHERE jsonb_typeof(k.value) <> 'object'
      OR jsonb_typeof(k.value -> 'id') IS DISTINCT FROM 'string'
      OR jsonb_typeof(k.value -> 'sort_order') IS DISTINCT FROM 'number'
  ) THEN
    RAISE EXCEPTION 'admin_reorder_questions: each key must be {"id": string, "sort_order": number}' USING ERRCODE = '22023';
  END IF;

  BEGIN
    SELECT
      COALESCE(array_agg((e.value ->> 'id')::uuid ORDER BY e.position), ARRAY[]::uuid[]),
      COALESCE(array_agg((e.value ->> 'sort_order')::double precision ORDER BY e.position), ARRAY[]::double precision[])
    INTO v_category_key_ids, v_category_keys
    FROM jsonb_array_elements(p_keys -> 'categories') WITH ORDINALITY AS e(value, position);

    SELECT
      COALESCE(array_agg((e.value ->> 'id')::uuid ORDER BY e.position), ARRAY[]::uuid[]),
      COALESCE(array_agg((e.value ->> 'sort_order')::double precision ORDER BY e.position), ARRAY[]::double precision[])
    INTO v_question_key_ids, v_question_keys
    FROM jsonb_array_elements(p_keys -> 'questions') WITH ORDINALITY AS e(value, position);
  EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
    RAISE EXCEPTION 'admin_reorder_questions: every key id must be a uuid and every key a double precision number' USING ERRCODE = '22023';
  END;

  IF cardinality(v_category_key_ids) <> (SELECT count(DISTINCT x) FROM unnest(v_category_key_ids) AS x)
     OR cardinality(v_question_key_ids) <> (SELECT count(DISTINCT x) FROM unnest(v_question_key_ids) AS x)
     OR EXISTS (SELECT 1 FROM unnest(v_category_key_ids) AS x WHERE x <> ALL (v_category_ids))
     OR EXISTS (SELECT 1 FROM unnest(v_question_key_ids) AS x WHERE x <> ALL (v_question_ids)) THEN
    RAISE EXCEPTION 'admin_reorder_questions: each key must name a row of the order once, in its own list' USING ERRCODE = '22023';
  END IF;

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

  IF EXISTS (
       WITH effective AS (
         SELECT qc.id, COALESCE(k.sort_order, qc.sort_order) AS sort_order
         FROM public.question_categories qc
         LEFT JOIN unnest(v_category_key_ids, v_category_keys) AS k(id, sort_order) ON k.id = qc.id
         WHERE qc.project_id = p_project_id
       ), ranked AS (
         SELECT e.id, row_number() OVER (ORDER BY e.sort_order NULLS LAST, e.id) AS position
         FROM effective e
       )
       SELECT 1
       FROM ranked r
       JOIN unnest(v_category_ids) WITH ORDINALITY AS n(id, position) ON n.id = r.id
       WHERE r.position <> n.position
     )
     OR EXISTS (
       WITH effective AS (
         SELECT q.id, q.category_id, COALESCE(k.sort_order, q.sort_order) AS sort_order
         FROM public.questions q
         LEFT JOIN unnest(v_question_key_ids, v_question_keys) AS k(id, sort_order) ON k.id = q.id
         WHERE q.project_id = p_project_id
       ), ranked AS (
         SELECT e.id, row_number() OVER (PARTITION BY e.category_id ORDER BY e.sort_order NULLS LAST, e.id) AS position
         FROM effective e
       ), arranged AS (
         SELECT n.id, row_number() OVER (PARTITION BY n.category_id ORDER BY n.ordinal) AS position
         FROM unnest(v_question_ids, v_question_categories) WITH ORDINALITY AS n(id, category_id, ordinal)
       )
       SELECT 1
       FROM ranked r
       JOIN arranged a ON a.id = r.id
       WHERE r.position <> a.position
     ) THEN
    RAISE EXCEPTION 'question set changed' USING ERRCODE = 'OV013';
  END IF;

  SELECT count(*) INTO v_expected
  FROM public.question_categories qc
  JOIN unnest(v_category_key_ids, v_category_keys) AS k(id, sort_order) ON k.id = qc.id
  WHERE qc.project_id = p_project_id
    AND qc.sort_order IS DISTINCT FROM k.sort_order;

  UPDATE public.question_categories qc
  SET sort_order = k.sort_order
  FROM unnest(v_category_key_ids, v_category_keys) AS k(id, sort_order)
  WHERE qc.id = k.id
    AND qc.project_id = p_project_id
    AND qc.sort_order IS DISTINCT FROM k.sort_order;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> v_expected THEN
    RAISE EXCEPTION 'admin_reorder_questions: not allowed' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO v_expected
  FROM public.questions q
  JOIN unnest(v_question_key_ids, v_question_keys) AS k(id, sort_order) ON k.id = q.id
  WHERE q.project_id = p_project_id
    AND q.sort_order IS DISTINCT FROM k.sort_order;

  UPDATE public.questions q
  SET sort_order = k.sort_order
  FROM unnest(v_question_key_ids, v_question_keys) AS k(id, sort_order)
  WHERE q.id = k.id
    AND q.project_id = p_project_id
    AND q.sort_order IS DISTINCT FROM k.sort_order;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> v_expected THEN
    RAISE EXCEPTION 'admin_reorder_questions: not allowed' USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_reorder_questions (uuid, jsonb, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_reorder_questions (uuid, jsonb, jsonb) TO authenticated;
