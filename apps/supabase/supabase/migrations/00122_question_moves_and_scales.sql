-- Questions moved between categories and changed several at a time, and ordinal scales whose values follow the order shown
--
-- WHAT IT CHANGES. public.admin_reorder_questions takes `p_moved`, the questions that change category; a call without it works as before. public.admin_save_questions is new: it changes several questions in one version-checked call. public.validate_question_choices refuses, with OV027, an ordinal question whose choices' values neither rise nor fall from each choice to the next.
--
-- WHAT IT LEAVES. Every stored row: a scale is judged only when a question is inserted or its type or its choices change.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_question_choices () RETURNS TRIGGER
SET
  search_path = '' AS $$
DECLARE
  p_choice JSONB;
  p_choice_count INTEGER;
  p_key TEXT;
  p_bound JSONB;
  p_min NUMERIC;
  p_max NUMERIC;
  p_label TEXT;
  p_lowest NUMERIC;
BEGIN
  -- Only validate choice-type questions
  IF NEW.type NOT IN ('singleChoiceOrdinal', 'singleChoiceCategorical', 'multipleChoiceCategorical', 'preferenceOrder') THEN
    RETURN NEW;
  END IF;

  -- Choices must be present and non-null
  IF NEW.choices IS NULL OR NEW.choices = 'null'::jsonb THEN
    RAISE EXCEPTION 'Choice-type question must have a choices array (type: %)', NEW.type;
  END IF;

  -- Choices must be an array
  IF jsonb_typeof(NEW.choices) != 'array' THEN
    RAISE EXCEPTION 'Question choices must be a JSON array, got %', jsonb_typeof(NEW.choices);
  END IF;

  -- Must have at least 2 choices
  p_choice_count := jsonb_array_length(NEW.choices);
  IF p_choice_count < 2 THEN
    RAISE EXCEPTION 'Choice-type question must have at least 2 choices, got %', p_choice_count;
  END IF;

  -- Each choice must be an object with an "id" key
  FOR p_choice IN SELECT * FROM jsonb_array_elements(NEW.choices)
  LOOP
    IF jsonb_typeof(p_choice) != 'object' THEN
      RAISE EXCEPTION 'Each choice must be a JSON object';
    END IF;
    IF NOT (p_choice ? 'id') THEN
      RAISE EXCEPTION 'Each choice must have an "id" property';
    END IF;
  END LOOP;

  IF NEW.type = 'preferenceOrder' THEN
    FOR p_choice IN SELECT * FROM jsonb_array_elements(NEW.choices)
    LOOP
      IF jsonb_typeof(p_choice -> 'id') != 'string' OR private.blank_trimmed(p_choice ->> 'id') = '' THEN
        RAISE EXCEPTION 'Ranking question choice ids must be non-blank strings';
      END IF;
    END LOOP;
  END IF;

  IF (TG_OP = 'INSERT' OR OLD.choices IS DISTINCT FROM NEW.choices OR NEW.type = 'preferenceOrder')
     AND (SELECT count(DISTINCT c -> 'id') FROM jsonb_array_elements(NEW.choices) AS c) != p_choice_count THEN
    RAISE EXCEPTION 'Question choice ids must be unique';
  END IF;

  IF NEW.type = 'singleChoiceOrdinal'
     AND (TG_OP = 'INSERT' OR OLD.type IS DISTINCT FROM NEW.type OR OLD.choices IS DISTINCT FROM NEW.choices)
     AND (
       SELECT count(DISTINCT s.step) > 1 OR bool_or(s.step = 0)
       FROM (
         SELECT sign(v.value - lag(v.value) OVER (ORDER BY v.position)) AS step
         FROM (
           SELECT CASE WHEN jsonb_typeof(c.choice -> 'normalizableValue') = 'number' THEN (c.choice ->> 'normalizableValue')::numeric END AS value, c.position
           FROM jsonb_array_elements(NEW.choices) WITH ORDINALITY AS c (choice, position)
         ) AS v
         WHERE v.value IS NOT NULL
       ) AS s
     ) THEN
    RAISE EXCEPTION 'The values of an ordinal question''s choices must rise or fall from each choice to the next'
      USING ERRCODE = 'OV027';
  END IF;

  IF NEW.type = 'preferenceOrder'
     OR (NEW.type = 'multipleChoiceCategorical'
         AND (TG_OP = 'INSERT'
              OR OLD.type IS DISTINCT FROM NEW.type
              OR OLD.custom_data -> 'minSelections' IS DISTINCT FROM NEW.custom_data -> 'minSelections'
              OR OLD.custom_data -> 'maxSelections' IS DISTINCT FROM NEW.custom_data -> 'maxSelections')) THEN
    p_label := CASE NEW.type WHEN 'preferenceOrder' THEN 'Ranking' ELSE 'Multiple-choice' END;
    -- Bounds are compared as numeric, never cast to integer, so an oversized bound is refused rather than overflowing. The type check stands in its own IF before any cast, because SQL does not guarantee short-circuit evaluation.
    FOREACH p_key IN ARRAY ARRAY['minSelections', 'maxSelections']
    LOOP
      p_bound := NEW.custom_data -> p_key;
      CONTINUE WHEN p_bound IS NULL OR p_bound = 'null'::jsonb;
      IF jsonb_typeof(p_bound) != 'number' THEN
        RAISE EXCEPTION '% question % must be a whole number or null', p_label, p_key;
      END IF;
      IF (p_bound #>> '{}')::numeric != trunc((p_bound #>> '{}')::numeric) THEN
        RAISE EXCEPTION '% question % must be a whole number or null', p_label, p_key;
      END IF;
      IF NEW.type = 'preferenceOrder' THEN
        IF (p_bound #>> '{}')::numeric < 1 OR (p_bound #>> '{}')::numeric > p_choice_count THEN
          RAISE EXCEPTION 'Ranking question % must be between 1 and the number of choices', p_key;
        END IF;
      ELSE
        p_lowest := CASE p_key WHEN 'minSelections' THEN 0 ELSE 1 END;
        IF (p_bound #>> '{}')::numeric < p_lowest THEN
          RAISE EXCEPTION 'Multiple-choice question % must be at least %', p_key, p_lowest;
        END IF;
      END IF;
    END LOOP;

    p_min := (NEW.custom_data ->> 'minSelections')::numeric;
    p_max := (NEW.custom_data ->> 'maxSelections')::numeric;
    IF p_min > p_max THEN
      RAISE EXCEPTION '% question minSelections must not exceed its maxSelections', p_label;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP FUNCTION public.admin_reorder_questions (uuid, jsonb, jsonb);

CREATE OR REPLACE FUNCTION public.admin_reorder_questions (
  p_project_id uuid,
  p_order jsonb,
  p_order_keys jsonb,
  p_moved jsonb DEFAULT '[]'
) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_category_ids uuid[];
  v_question_ids uuid[];
  v_question_categories uuid[];
  v_category_order_key_ids uuid[];
  v_category_order_keys double precision[];
  v_question_order_key_ids uuid[];
  v_question_order_keys double precision[];
  v_moved_ids uuid[];
  v_moved_from uuid[];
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

  IF p_order_keys IS NULL
     OR jsonb_typeof(p_order_keys) <> 'object'
     OR jsonb_typeof(p_order_keys -> 'categories') IS DISTINCT FROM 'array'
     OR jsonb_typeof(p_order_keys -> 'questions') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'admin_reorder_questions: the keys must be {"categories": [...], "questions": [...]}' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM (
      SELECT e.value FROM jsonb_array_elements(p_order_keys -> 'categories') AS e(value)
      UNION ALL
      SELECT e.value FROM jsonb_array_elements(p_order_keys -> 'questions') AS e(value)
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
    INTO v_category_order_key_ids, v_category_order_keys
    FROM jsonb_array_elements(p_order_keys -> 'categories') WITH ORDINALITY AS e(value, position);

    SELECT
      COALESCE(array_agg((e.value ->> 'id')::uuid ORDER BY e.position), ARRAY[]::uuid[]),
      COALESCE(array_agg((e.value ->> 'sort_order')::double precision ORDER BY e.position), ARRAY[]::double precision[])
    INTO v_question_order_key_ids, v_question_order_keys
    FROM jsonb_array_elements(p_order_keys -> 'questions') WITH ORDINALITY AS e(value, position);
  EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
    RAISE EXCEPTION 'admin_reorder_questions: every key id must be a uuid and every key a double precision number' USING ERRCODE = '22023';
  END;

  IF cardinality(v_category_order_key_ids) <> (SELECT count(DISTINCT x) FROM unnest(v_category_order_key_ids) AS x)
     OR cardinality(v_question_order_key_ids) <> (SELECT count(DISTINCT x) FROM unnest(v_question_order_key_ids) AS x)
     OR EXISTS (SELECT 1 FROM unnest(v_category_order_key_ids) AS x WHERE x <> ALL (v_category_ids))
     OR EXISTS (SELECT 1 FROM unnest(v_question_order_key_ids) AS x WHERE x <> ALL (v_question_ids)) THEN
    RAISE EXCEPTION 'admin_reorder_questions: each key must name a row of the order once, in its own list' USING ERRCODE = '22023';
  END IF;

  IF p_moved IS NULL OR jsonb_typeof(p_moved) <> 'array' OR EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_moved) AS m(value)
    WHERE jsonb_typeof(m.value) <> 'object'
      OR jsonb_typeof(m.value -> 'id') IS DISTINCT FROM 'string'
      OR jsonb_typeof(m.value -> 'from') IS DISTINCT FROM 'string'
  ) THEN
    RAISE EXCEPTION 'admin_reorder_questions: the moved questions must be [{"id", "from"}, ...]' USING ERRCODE = '22023';
  END IF;
  BEGIN
    SELECT
      COALESCE(array_agg((m.value ->> 'id')::uuid ORDER BY m.position), ARRAY[]::uuid[]),
      COALESCE(array_agg((m.value ->> 'from')::uuid ORDER BY m.position), ARRAY[]::uuid[])
    INTO v_moved_ids, v_moved_from
    FROM jsonb_array_elements(p_moved) WITH ORDINALITY AS m(value, position);
  EXCEPTION WHEN invalid_text_representation THEN
    RAISE EXCEPTION 'admin_reorder_questions: every moved id must be a uuid' USING ERRCODE = '22023';
  END;
  IF cardinality(v_moved_ids) <> (SELECT count(DISTINCT x) FROM unnest(v_moved_ids) AS x) THEN
    RAISE EXCEPTION 'admin_reorder_questions: a moved question is named once' USING ERRCODE = '22023';
  END IF;

  PERFORM 1 FROM public.question_categories WHERE project_id = p_project_id ORDER BY id FOR UPDATE;
  PERFORM 1 FROM public.questions WHERE project_id = p_project_id ORDER BY id FOR UPDATE;

  IF cardinality(v_category_ids) <> (SELECT count(DISTINCT x) FROM unnest(v_category_ids) AS x)
     OR cardinality(v_question_ids) <> (SELECT count(DISTINCT x) FROM unnest(v_question_ids) AS x)
     OR (SELECT array_agg(qc.id ORDER BY qc.id) FROM public.question_categories qc WHERE qc.project_id = p_project_id)
        IS DISTINCT FROM (SELECT array_agg(x ORDER BY x) FROM unnest(v_category_ids) AS x)
     OR (SELECT ROW(array_agg(q.id ORDER BY q.id), array_agg(q.category_id ORDER BY q.id)) FROM public.questions q WHERE q.project_id = p_project_id)
        IS DISTINCT FROM (
          SELECT ROW(array_agg(n.id ORDER BY n.id), array_agg(COALESCE(m.category_id, n.category_id) ORDER BY n.id))
          FROM unnest(v_question_ids, v_question_categories) AS n(id, category_id)
          LEFT JOIN unnest(v_moved_ids, v_moved_from) AS m(id, category_id) ON m.id = n.id
        )
     OR EXISTS (SELECT 1 FROM unnest(v_moved_ids) AS x WHERE x <> ALL (v_question_ids)) THEN
    RAISE EXCEPTION 'question set changed' USING ERRCODE = 'OV013';
  END IF;

  IF EXISTS (
       WITH effective AS (
         SELECT qc.id, COALESCE(k.sort_order, qc.sort_order) AS sort_order
         FROM public.question_categories qc
         LEFT JOIN unnest(v_category_order_key_ids, v_category_order_keys) AS k(id, sort_order) ON k.id = qc.id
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
         SELECT q.id, n.category_id, COALESCE(k.sort_order, q.sort_order) AS sort_order
         FROM public.questions q
         JOIN unnest(v_question_ids, v_question_categories) AS n(id, category_id) ON n.id = q.id
         LEFT JOIN unnest(v_question_order_key_ids, v_question_order_keys) AS k(id, sort_order) ON k.id = q.id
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
  JOIN unnest(v_category_order_key_ids, v_category_order_keys) AS k(id, sort_order) ON k.id = qc.id
  WHERE qc.project_id = p_project_id
    AND qc.sort_order IS DISTINCT FROM k.sort_order;

  UPDATE public.question_categories qc
  SET sort_order = k.sort_order
  FROM unnest(v_category_order_key_ids, v_category_order_keys) AS k(id, sort_order)
  WHERE qc.id = k.id
    AND qc.project_id = p_project_id
    AND qc.sort_order IS DISTINCT FROM k.sort_order;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> v_expected THEN
    RAISE EXCEPTION 'admin_reorder_questions: not allowed' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO v_expected
  FROM public.questions q
  JOIN unnest(v_question_ids, v_question_categories) AS n(id, category_id) ON n.id = q.id
  LEFT JOIN unnest(v_question_order_key_ids, v_question_order_keys) AS k(id, sort_order) ON k.id = q.id
  WHERE q.project_id = p_project_id
    AND (q.category_id <> n.category_id OR q.sort_order IS DISTINCT FROM COALESCE(k.sort_order, q.sort_order));

  UPDATE public.questions q
  SET category_id = n.category_id, sort_order = COALESCE(k.sort_order, q.sort_order)
  FROM unnest(v_question_ids, v_question_categories) AS n(id, category_id)
  LEFT JOIN unnest(v_question_order_key_ids, v_question_order_keys) AS k(id, sort_order) ON k.id = n.id
  WHERE q.id = n.id
    AND q.project_id = p_project_id
    AND (q.category_id <> n.category_id OR q.sort_order IS DISTINCT FROM COALESCE(k.sort_order, q.sort_order));
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> v_expected THEN
    RAISE EXCEPTION 'admin_reorder_questions: not allowed' USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_reorder_questions (uuid, jsonb, jsonb, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_reorder_questions (uuid, jsonb, jsonb, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_save_questions (p_project_id uuid, p_questions jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  c_columns constant text[] := ARRAY['name', 'short_name', 'info', 'type', 'category_id', 'choices', 'custom_data', 'allow_open', 'required', 'election_ids', 'constituency_ids', 'entity_type', 'sort_order'];
  v_change jsonb;
  v_stored public.questions;
  v_next public.questions;
  v_version timestamptz;
  v_versions jsonb := '{}'::jsonb;
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_questions'), false) THEN
    RAISE EXCEPTION 'admin_save_questions: not allowed' USING ERRCODE = '42501';
  END IF;
  IF p_questions IS NULL OR jsonb_typeof(p_questions) <> 'array' OR EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_questions) AS q(value)
    WHERE jsonb_typeof(q.value) <> 'object'
      OR jsonb_typeof(q.value -> 'id') IS DISTINCT FROM 'string'
      OR jsonb_typeof(q.value -> 'updated_at') IS DISTINCT FROM 'string'
      OR (q.value - 'id' - 'updated_at' - c_columns) <> '{}'::jsonb
  ) THEN
    RAISE EXCEPTION 'admin_save_questions: each element must be {"id", "updated_at"} with columns of a question' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_questions) <> (SELECT count(DISTINCT lower(q.value ->> 'id')) FROM jsonb_array_elements(p_questions) AS q(value)) THEN
    RAISE EXCEPTION 'admin_save_questions: a question is named once' USING ERRCODE = '22023';
  END IF;

  FOR v_change IN SELECT q.value FROM jsonb_array_elements(p_questions) AS q(value) ORDER BY q.value ->> 'id'
  LOOP
    SELECT q.* INTO v_stored
    FROM public.questions q
    WHERE q.id = (v_change ->> 'id')::uuid AND q.project_id = p_project_id
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'admin_save_questions: not allowed' USING ERRCODE = '42501';
    END IF;

    v_next := jsonb_populate_record(v_stored, v_change - 'id' - 'updated_at');
    UPDATE public.questions q
    SET name = v_next.name,
        short_name = v_next.short_name,
        info = v_next.info,
        type = v_next.type,
        category_id = v_next.category_id,
        choices = v_next.choices,
        custom_data = v_next.custom_data,
        allow_open = v_next.allow_open,
        required = v_next.required,
        election_ids = v_next.election_ids,
        constituency_ids = v_next.constituency_ids,
        entity_type = v_next.entity_type,
        sort_order = v_next.sort_order,
        updated_at = (v_change ->> 'updated_at')::timestamptz
    WHERE q.id = v_stored.id AND q.project_id = p_project_id
    RETURNING q.updated_at INTO v_version;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'admin_save_questions: not allowed' USING ERRCODE = '42501';
    END IF;
    v_versions := v_versions || jsonb_build_object(v_stored.id::text, v_version);
  END LOOP;
  RETURN v_versions;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_save_questions (uuid, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_save_questions (uuid, jsonb) TO authenticated;
