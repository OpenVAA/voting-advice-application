--------------------------------------------------------------------------------
-- Question import
--
-- WHAT IT ADDS.
-- - private.question_stored_answers(uuid, uuid), private.question_change_rechecks_answers(question_type, jsonb, jsonb, question_type, jsonb, jsonb) and private.answer_misfit_reason(jsonb, question_type, jsonb, jsonb, question_type, jsonb, jsonb): every stored candidate and organization answer to one question, whether a question change re-validates its stored answers, and the reason one stored answer does not fit the change (NULL when it fits), the three parts of the answer guard on questions, shared by the guard and the fits check. None is SECURITY DEFINER; the API roles hold EXECUTE.
-- - public.admin_question_answers_fit(uuid, jsonb), plpgsql STABLE with invoker rights, EXECUTE revoked from PUBLIC and anon and granted to authenticated: for each submitted question of a project, whether every stored candidate and organization answer fits the submitted type, choices and settings. It writes nothing and answers no row to a caller without `project.edit_questions` on the project.
-- - public.admin_import_questions(uuid, jsonb, jsonb), plpgsql with invoker rights, EXECUTE revoked from PUBLIC and anon and granted to authenticated: writes the question_categories and questions items of an import through bulk_import in one call, after checking the caller's permission (42501), the items' and references' shape (22023) and, under row locks, each touched row's version (OV007). A JSON null in place of an item's `elections` or `constituencies` is written as `[]`, meaning all.
--
-- WHAT IT CHANGES. public.validate_question_type_change() is re-created on those helpers. It also re-checks stored answers when a multiple-choice question's "minSelections" or "maxSelections" changes, and refuses an edit after which a stored multiple-choice answer that fitted the old effective bounds no longer fits (private.multiple_choice_selection_fits); every refusal it raises carries SQLSTATE OV012. The trigger that calls it is unchanged.
--
-- WHAT IT LEAVES. Every table, column, trigger, policy and grant, bulk_import and every other existing function, and all data.
--------------------------------------------------------------------------------

--------------------------------------------------------------------------------
-- question_stored_answers: every stored candidate and organization answer to one question of a project
--
-- One row per entity whose `answers` hold the question's key: its type ('candidate' or 'organization'), its id and the stored answer. The answer guard on questions and admin_question_answers_fit both scan through it, so the two read the same set of answers.
--
-- SECURITY INVOKER: the rows are those the caller's own row-level security admits.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.question_stored_answers (p_project_id uuid, p_question_id uuid) RETURNS TABLE (entity_type text, entity_id uuid, answer jsonb) LANGUAGE sql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
  SELECT 'candidate', c.id, c.answers -> p_question_id::text
  FROM public.candidates c
  WHERE c.project_id = p_project_id
    AND c.answers ? p_question_id::text
  UNION ALL
  SELECT 'organization', o.id, o.answers -> p_question_id::text
  FROM public.organizations o
  WHERE o.project_id = p_project_id
    AND o.answers ? p_question_id::text;
$$;

--------------------------------------------------------------------------------
-- question_change_rechecks_answers: whether a change of a question's type, choices or custom_data re-validates its stored answers
--
-- True when the type or the choices change, or, for a ranking (preferenceOrder) or multiple-choice (multipleChoiceCategorical) question after the change, its custom_data "minSelections" or "maxSelections". Only those two keys of custom_data are compared, and only for those two types, so a change of any other key re-validates nothing.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.question_change_rechecks_answers (
  p_old_type public.question_type,
  p_old_choices jsonb,
  p_old_custom_data jsonb,
  p_new_type public.question_type,
  p_new_choices jsonb,
  p_new_custom_data jsonb
) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT NOT (
    p_old_type IS NOT DISTINCT FROM p_new_type
    AND p_old_choices IS NOT DISTINCT FROM p_new_choices
    AND (p_new_type NOT IN ('preferenceOrder', 'multipleChoiceCategorical')
         OR ((p_old_custom_data -> 'minSelections') IS NOT DISTINCT FROM (p_new_custom_data -> 'minSelections')
             AND (p_old_custom_data -> 'maxSelections') IS NOT DISTINCT FROM (p_new_custom_data -> 'maxSelections')))
  );
$$;

--------------------------------------------------------------------------------
-- answer_misfit_reason: the reason one stored answer does not fit a question's new type, choices and custom_data, or NULL
--
-- NULL when the answer fits; otherwise the reason it does not, as text. The answer is re-validated by validate_answer_value against the new values, which enforces the ranking bounds. A multiple-choice answer is checked against the bounds here, because validate_answer_value checks no count for it: it does not fit when it fits the old effective bounds (or the question was not multiple-choice before) and does not fit the new ones (private.multiple_choice_selection_fits). An answer already outside the old bounds, an empty selection, and every loosening fit.
--
-- It reads no table and writes nothing. The answer guard on questions and admin_question_answers_fit both ask it, so the two always agree.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.answer_misfit_reason (
  p_answer jsonb,
  p_old_type public.question_type,
  p_old_choices jsonb,
  p_old_custom_data jsonb,
  p_new_type public.question_type,
  p_new_choices jsonb,
  p_new_custom_data jsonb
) RETURNS text LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
BEGIN
  PERFORM public.validate_answer_value(p_answer, p_new_type, p_new_choices, p_new_custom_data);
  IF p_new_type = 'multipleChoiceCategorical'
     AND jsonb_typeof(p_answer -> 'value') = 'array'
     AND p_answer -> 'value' != '[]'::jsonb
     AND NOT private.multiple_choice_selection_fits(p_answer -> 'value', p_new_choices, p_new_custom_data)
     AND (p_old_type IS DISTINCT FROM 'multipleChoiceCategorical'
          OR private.multiple_choice_selection_fits(p_answer -> 'value', p_old_choices, p_old_custom_data)) THEN
    IF private.multiple_choice_selection_fits(p_answer -> 'value', p_new_choices, COALESCE(p_new_custom_data, '{}'::jsonb) || '{"maxSelections": null}'::jsonb) THEN
      RETURN 'Multiple-choice answer selects more choices than the question allows';
    END IF;
    RETURN 'Multiple-choice answer selects fewer choices than the question requires';
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLERRM;
END;
$$;

-- Called as their caller by the answer guard, which runs for every writer of a question, and by the fits check. The blanket grant on the private schema in 301-auth-functions.sql also reaches them.
GRANT
EXECUTE ON FUNCTION private.question_stored_answers (uuid, uuid),
private.question_change_rechecks_answers (
  public.question_type,
  jsonb,
  jsonb,
  public.question_type,
  jsonb,
  jsonb
),
private.answer_misfit_reason (
  jsonb,
  public.question_type,
  jsonb,
  jsonb,
  public.question_type,
  jsonb,
  jsonb
) TO anon,
authenticated,
service_role;

--------------------------------------------------------------------------------
-- Question edit protection: type, choices, ranking bounds and multiple-choice bounds
--
-- Re-validates every stored answer of the question when its type or its choices change, or, for a ranking (preferenceOrder) or multiple-choice (multipleChoiceCategorical) question, its custom_data "minSelections" or "maxSelections" (private.question_change_rechecks_answers), and refuses the edit naming the first entity whose answer would become invalid (private.question_stored_answers and private.answer_misfit_reason, which admin_question_answers_fit asks too).
--
-- Every refusal carries SQLSTATE OV012, so a writer tells "stored answers would break" apart by the code alone.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_question_type_change () RETURNS trigger
SET
  search_path = '' AS $$
DECLARE
  r record;
  p_message text;
BEGIN
  IF NOT private.question_change_rechecks_answers(OLD.type, OLD.choices, OLD.custom_data, NEW.type, NEW.choices, NEW.custom_data) THEN
    RETURN NEW;
  END IF;

  FOR r IN SELECT * FROM private.question_stored_answers(NEW.project_id, OLD.id)
  LOOP
    p_message := private.answer_misfit_reason(
      r.answer, OLD.type, OLD.choices, OLD.custom_data, NEW.type, NEW.choices, NEW.custom_data
    );
    IF p_message IS NOT NULL THEN
      RAISE EXCEPTION 'Cannot change question % type, choices or bounds: existing answer for % % would be invalid: %',
        NEW.id, r.entity_type, r.entity_id, p_message
        USING ERRCODE = 'OV012';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

--------------------------------------------------------------------------------
-- admin_question_answers_fit: whether the stored answers of each submitted question fit its submitted type, choices and settings, for a caller who edits the project's questions
--
-- p_questions is `[{"external_id": "<text>", "type": "<question type>", "choices": <json>, "custom_data": <json>}, …]`. A key left out stands for the stored value; a JSON null stands for no value. One row is answered for each element naming a question of p_project_id, drafts included, in the order submitted; an element naming no question of the project answers no row.
--
-- `fits` is true when the change re-validates nothing (private.question_change_rechecks_answers), and otherwise when no stored candidate or organization answer of the question gets a reason from private.answer_misfit_reason (private.question_stored_answers names them): the same two tests the answer guard on questions applies on an update, so a change this answers `true` for is one the guard accepts, and one it answers `false` for is one the guard refuses with OV012.
--
-- It writes nothing. A preview asks it instead of attempting the update in a rolled-back transaction, so a check never takes a row lock, never fires a write trigger and never changes a version.
--
-- Returns no row -- never raises -- to a caller without `project.edit_questions` on p_project_id. A p_questions that is not an array of objects with a text `external_id`, or that names an unknown question type, is refused with 22023.
--
-- SECURITY INVOKER: the answers read are the rows the caller's own row-level security admits, and every holder of `project.edit_questions` also holds `project.read_entities`, which admits every entity of the project. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_question_answers_fit (p_project_id uuid, p_questions jsonb) RETURNS TABLE (external_id text, fits boolean) LANGUAGE plpgsql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_questions'), false) THEN
    RETURN;
  END IF;

  IF p_questions IS NULL OR jsonb_typeof(p_questions) <> 'array' THEN
    RAISE EXCEPTION 'admin_question_answers_fit: the questions must be a JSON array' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_questions) AS s(value)
    WHERE jsonb_typeof(s.value) <> 'object'
      OR jsonb_typeof(s.value -> 'external_id') IS DISTINCT FROM 'string'
      OR (s.value ? 'type'
          AND (jsonb_typeof(s.value -> 'type') IS DISTINCT FROM 'string'
               OR NOT (s.value ->> 'type') = ANY (enum_range(NULL::public.question_type)::text[])))
  ) THEN
    RAISE EXCEPTION 'admin_question_answers_fit: each question must be an object with a text external_id and a known type' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT
    q.external_id,
    (
      NOT private.question_change_rechecks_answers(q.type, q.choices, q.custom_data, n.type, n.choices, n.custom_data)
      OR NOT EXISTS (
        SELECT 1
        FROM private.question_stored_answers(p_project_id, q.id) AS a
        WHERE private.answer_misfit_reason(
          a.answer, q.type, q.choices, q.custom_data, n.type, n.choices, n.custom_data
        ) IS NOT NULL
      )
    )
  FROM jsonb_array_elements(p_questions) WITH ORDINALITY AS s(value, position)
  JOIN public.questions q
    ON q.project_id = p_project_id
    AND q.external_id = s.value ->> 'external_id'
  CROSS JOIN LATERAL (
    SELECT
      CASE WHEN s.value ? 'type' THEN (s.value ->> 'type')::public.question_type ELSE q.type END AS type,
      CASE WHEN s.value ? 'choices' THEN NULLIF(s.value -> 'choices', 'null'::jsonb) ELSE q.choices END AS choices,
      CASE WHEN s.value ? 'custom_data' THEN NULLIF(s.value -> 'custom_data', 'null'::jsonb) ELSE q.custom_data END AS custom_data
  ) AS n
  ORDER BY s.position;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_question_answers_fit (uuid, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_question_answers_fit (uuid, jsonb) TO authenticated;

--------------------------------------------------------------------------------
-- admin_import_questions: write an import of a project's categories and questions in one version-checked call, for a caller who edits the project's questions
--
-- p_data is `{"question_categories": [<item>, …], "questions": [<item>, …]}`, either key optional: bulk_import items without a project. Each item names its row by `external_id`; a reference is `{"external_id": "<text>"}` (a question's `category`) or a JSON array of them (`elections`, `constituencies`), and a JSON null in place of such an array writes `[]`, meaning all. An item for a row the project has carries only the keys it changes, a JSON null clearing one; any other item creates a row.
--
-- p_versions is `[{"kind": "category" | "question", "external_id": "<text>", "updated_at": "<timestamptz>" | null}, …]`: the version of each row the import read, or null for an external id the import creates. Every item must be named by an entry of its kind.
--
-- Refusals, every one raised before the first write, so a refused call changes nothing:
-- - 42501 when the caller does not hold `project.edit_questions` on p_project_id.
-- - 22023 when p_data is not an object, holds a collection other than question_categories and questions or one that is not an array, or an item that is not an object with a non-empty text `external_id`; when an item names `project_id`, `id`, `image`, `created_at`, `updated_at`, `category_id`, `election_ids` or `constituency_ids`; when a reference is not `{"external_id": "<text>"}` or a list of references is not an array; when p_versions is not an array of entries of the shape above with a valid timestamp; and when an item has no entry.
-- - OV007 (`<kind> <external_id> changed since the preview`) when an entry's version differs from the stored row's, names a row the project lacks, or is null for a row the project has. The import was planned on a stale view; the caller reads again.
--
-- The project's categories and then its questions are locked, in id order, before the versions are compared, so the rows the import was planned on stay as they are until the call ends; a commit therefore writes the merge of the rows as they stand, or nothing.
--
-- Every item is written with `project_id` = p_project_id, so a reference resolves inside the project alone. An item for a stored question is completed with the stored `type`, category, `choices` and `custom_data` for each of them it leaves out, because bulk_import's upsert checks the proposed row as an insert before it updates; the values written are the stored ones, so the row's other columns keep their values. Then the data goes to bulk_import in the same transaction, and its result is returned: `{"questions": {"created", "updated"}, "question_categories": {"created", "updated"}}`. A write bulk_import or a trigger refuses -- a missing choice list, an answer the change breaks (OV012) -- aborts the whole call.
--
-- Invoker rights: the row-level security policies, which admit `project.edit_questions`, gate every read and write as well as the explicit check. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_import_questions (p_project_id uuid, p_data jsonb, p_versions jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_entry jsonb;
  v_item jsonb;
  v_found boolean;
  v_stored timestamptz;
  v_question record;
  v_categories jsonb := '[]'::jsonb;
  v_questions jsonb := '[]'::jsonb;
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_questions'), false) THEN
    RAISE EXCEPTION 'admin_import_questions: not allowed' USING ERRCODE = '42501';
  END IF;

  IF p_data IS NULL OR jsonb_typeof(p_data) <> 'object' THEN
    RAISE EXCEPTION 'admin_import_questions: the data must be a JSON object' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_each(p_data) AS c(key, value)
    WHERE c.key NOT IN ('question_categories', 'questions')
      OR jsonb_typeof(c.value) <> 'array'
  ) THEN
    RAISE EXCEPTION 'admin_import_questions: the data holds only question_categories and questions arrays' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_each(p_data) AS c(key, value)
    CROSS JOIN jsonb_array_elements(c.value) AS i(value)
    WHERE jsonb_typeof(i.value) <> 'object'
      OR jsonb_typeof(i.value -> 'external_id') IS DISTINCT FROM 'string'
      OR i.value ->> 'external_id' = ''
  ) THEN
    RAISE EXCEPTION 'admin_import_questions: each item must be an object with a text external_id' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_each(p_data) AS c(key, value)
    CROSS JOIN jsonb_array_elements(c.value) AS i(value)
    CROSS JOIN jsonb_object_keys(i.value) AS k(key)
    WHERE k.key IN ('project_id', 'id', 'image', 'created_at', 'updated_at', 'category_id', 'election_ids', 'constituency_ids')
  ) THEN
    RAISE EXCEPTION 'admin_import_questions: an item names a key the import does not take' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(COALESCE(p_data -> 'questions', '[]'::jsonb)) AS i(value)
    WHERE i.value ? 'category'
      AND NOT (
        jsonb_typeof(i.value -> 'category') = 'object'
        AND jsonb_typeof(i.value -> 'category' -> 'external_id') IS NOT DISTINCT FROM 'string'
        AND (SELECT count(*) FROM jsonb_object_keys(i.value -> 'category')) = 1
      )
  ) THEN
    RAISE EXCEPTION 'admin_import_questions: a category must be referenced as {"external_id"}' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_each(p_data) AS c(key, value)
    CROSS JOIN jsonb_array_elements(c.value) AS i(value)
    CROSS JOIN unnest(ARRAY['elections', 'constituencies']) AS s(key)
    WHERE i.value ? s.key
      AND jsonb_typeof(i.value -> s.key) NOT IN ('array', 'null')
  ) OR EXISTS (
    SELECT 1
    FROM jsonb_each(p_data) AS c(key, value)
    CROSS JOIN jsonb_array_elements(c.value) AS i(value)
    CROSS JOIN unnest(ARRAY['elections', 'constituencies']) AS s(key)
    CROSS JOIN jsonb_array_elements(CASE WHEN jsonb_typeof(i.value -> s.key) = 'array' THEN i.value -> s.key ELSE '[]'::jsonb END) AS r(value)
    WHERE NOT (
      jsonb_typeof(r.value) = 'object'
      AND jsonb_typeof(r.value -> 'external_id') IS NOT DISTINCT FROM 'string'
      AND (SELECT count(*) FROM jsonb_object_keys(r.value)) = 1
    )
  ) THEN
    RAISE EXCEPTION 'admin_import_questions: elections and constituencies must be arrays of {"external_id"}' USING ERRCODE = '22023';
  END IF;

  IF p_versions IS NULL OR jsonb_typeof(p_versions) <> 'array' THEN
    RAISE EXCEPTION 'admin_import_questions: the versions must be a JSON array' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_versions) AS e(value)
    WHERE jsonb_typeof(e.value) <> 'object'
      OR jsonb_typeof(e.value -> 'kind') IS DISTINCT FROM 'string'
      OR e.value ->> 'kind' NOT IN ('category', 'question')
      OR jsonb_typeof(e.value -> 'external_id') IS DISTINCT FROM 'string'
      OR COALESCE(jsonb_typeof(e.value -> 'updated_at'), 'absent') NOT IN ('string', 'null')
  ) THEN
    RAISE EXCEPTION 'admin_import_questions: each version must be {"kind", "external_id", "updated_at"}' USING ERRCODE = '22023';
  END IF;
  BEGIN
    PERFORM (e.value ->> 'updated_at')::timestamptz
    FROM jsonb_array_elements(p_versions) AS e(value)
    WHERE jsonb_typeof(e.value -> 'updated_at') = 'string';
  EXCEPTION WHEN data_exception THEN
    RAISE EXCEPTION 'admin_import_questions: each version must be a timestamp' USING ERRCODE = '22023';
  END;
  IF EXISTS (
    SELECT 1
    FROM jsonb_each(p_data) AS c(key, value)
    CROSS JOIN jsonb_array_elements(c.value) AS i(value)
    WHERE NOT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(p_versions) AS e(value)
      WHERE e.value ->> 'kind' = CASE c.key WHEN 'question_categories' THEN 'category' ELSE 'question' END
        AND e.value ->> 'external_id' = i.value ->> 'external_id'
    )
  ) THEN
    RAISE EXCEPTION 'admin_import_questions: each item must have a version' USING ERRCODE = '22023';
  END IF;

  PERFORM 1 FROM public.question_categories WHERE project_id = p_project_id ORDER BY id FOR UPDATE;
  PERFORM 1 FROM public.questions WHERE project_id = p_project_id ORDER BY id FOR UPDATE;

  FOR v_entry IN SELECT e.value FROM jsonb_array_elements(p_versions) AS e(value)
  LOOP
    IF v_entry ->> 'kind' = 'category' THEN
      SELECT qc.updated_at INTO v_stored
      FROM public.question_categories qc
      WHERE qc.project_id = p_project_id
        AND qc.external_id = v_entry ->> 'external_id';
    ELSE
      SELECT q.updated_at INTO v_stored
      FROM public.questions q
      WHERE q.project_id = p_project_id
        AND q.external_id = v_entry ->> 'external_id';
    END IF;
    v_found := FOUND;
    IF (jsonb_typeof(v_entry -> 'updated_at') = 'null' AND v_found)
       OR (jsonb_typeof(v_entry -> 'updated_at') = 'string'
           AND (NOT v_found OR v_stored IS DISTINCT FROM (v_entry ->> 'updated_at')::timestamptz)) THEN
      RAISE EXCEPTION 'admin_import_questions: % % changed since the preview', v_entry ->> 'kind', v_entry ->> 'external_id'
        USING ERRCODE = 'OV007';
    END IF;
  END LOOP;

  -- A JSON null in place of a scope list is the client's cleared value, written as `[]`, meaning all, as bulk_import writes it.
  SELECT COALESCE(jsonb_object_agg(c.key, (
    SELECT COALESCE(jsonb_agg(
      i.value || (
        SELECT COALESCE(jsonb_object_agg(k.key, '[]'::jsonb), '{}'::jsonb)
        FROM unnest(ARRAY['elections', 'constituencies']) AS k(key)
        WHERE jsonb_typeof(i.value -> k.key) = 'null'
      ) ORDER BY i.position), '[]'::jsonb)
    FROM jsonb_array_elements(c.value) WITH ORDINALITY AS i(value, position)
  )), '{}'::jsonb)
  INTO p_data
  FROM jsonb_each(p_data) AS c(key, value);

  FOR v_item IN SELECT i.value FROM jsonb_array_elements(COALESCE(p_data -> 'question_categories', '[]'::jsonb)) AS i(value)
  LOOP
    v_categories := v_categories || jsonb_build_array(v_item || jsonb_build_object('project_id', p_project_id));
  END LOOP;

  FOR v_item IN SELECT i.value FROM jsonb_array_elements(COALESCE(p_data -> 'questions', '[]'::jsonb)) AS i(value)
  LOOP
    SELECT q.type, q.category_id, q.choices, q.custom_data INTO v_question
    FROM public.questions q
    WHERE q.project_id = p_project_id
      AND q.external_id = v_item ->> 'external_id';
    IF FOUND THEN
      v_item := jsonb_build_object(
        'type', v_question.type,
        'category', v_question.category_id,
        'choices', v_question.choices,
        'custom_data', v_question.custom_data
      ) || v_item;
    END IF;
    v_questions := v_questions || jsonb_build_array(v_item || jsonb_build_object('project_id', p_project_id));
  END LOOP;

  RETURN public.bulk_import(jsonb_build_object('question_categories', v_categories, 'questions', v_questions));
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_import_questions (uuid, jsonb, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_import_questions (uuid, jsonb, jsonb) TO authenticated;
