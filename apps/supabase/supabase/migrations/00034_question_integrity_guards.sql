--------------------------------------------------------------------------------
-- Question integrity guards
--
-- WHAT IT ADDS. public.effective_selection_bounds(jsonb, jsonb, numeric, numeric), the data model's `getEffectiveSelectionBounds`: the least and most choices an answer to a ranking or multiple-choice question selects, given its choices, its custom data and the type's defaults, IMMUTABLE. private.multiple_choice_selection_fits(jsonb, jsonb, jsonb), whether a multiple-choice answer selects a number of choices within the question's effective bounds, IMMUTABLE and not SECURITY DEFINER, EXECUTE for the API roles. public.validate_question_category_project(), SECURITY DEFINER with EXECUTE revoked from PUBLIC, anon and authenticated, and its two triggers: on public.questions (BEFORE INSERT OR UPDATE OF category_id, project_id) it refuses a question whose category is of another project, and on public.question_categories (BEFORE UPDATE OF project_id) a move of a category that holds questions, both with SQLSTATE 23514. public.enforce_row_version() and its two triggers `enforce_row_version` (BEFORE UPDATE OF updated_at) on the two tables: an update that names `updated_at` must name the stored one, or it is refused with OV007 (22023 for NULL). public.admin_question_answer_counts(uuid), SECURITY INVOKER, EXECUTE for authenticated only: each question's number of candidates and organizations holding an answer entry for it, for a caller with `project.edit_questions` on the project, and no row for anyone else.
--
-- WHAT IT CHANGES. public.validate_answer_value reads a ranking's bounds through public.effective_selection_bounds, so they are also clamped to the number of choices, as the data model clamps them; its signature, defaults and every other branch are unchanged.
--
-- WHAT IT LEAVES. public.validate_question_type_change, public.bulk_import, every policy and grant, public.admin_audit_log, and every other table, trigger and function.
--------------------------------------------------------------------------------

--------------------------------------------------------------------------------
-- effective_selection_bounds: the least and most choices an answer to a ranking or multiple-choice question selects
--
-- The data model's `getEffectiveSelectionBounds`: with n choices and the bounds read from p_custom_data's "minSelections" and "maxSelections" only when they are numbers, the defaults when neither is set, and otherwise `minSelections` (default 1) and `maxSelections` (default n), each at most n. A ranking passes n and n as the defaults, a multiple-choice question 1 and n.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.effective_selection_bounds (
  p_choices jsonb,
  p_custom_data jsonb,
  p_default_min numeric,
  p_default_max numeric,
  OUT min_selections numeric,
  OUT max_selections numeric
) LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT
    CASE WHEN b.min_set IS NULL AND b.max_set IS NULL THEN p_default_min ELSE LEAST(COALESCE(b.min_set, 1), b.choice_count) END,
    CASE WHEN b.min_set IS NULL AND b.max_set IS NULL THEN p_default_max ELSE LEAST(COALESCE(b.max_set, b.choice_count), b.choice_count) END
  FROM (
    SELECT
      (CASE WHEN jsonb_typeof(p_choices) = 'array' THEN jsonb_array_length(p_choices) ELSE 0 END)::numeric AS choice_count,
      CASE WHEN jsonb_typeof(p_custom_data -> 'minSelections') = 'number' THEN (p_custom_data ->> 'minSelections')::numeric END AS min_set,
      CASE WHEN jsonb_typeof(p_custom_data -> 'maxSelections') = 'number' THEN (p_custom_data ->> 'maxSelections')::numeric END AS max_set
  ) AS b;
$$;

--------------------------------------------------------------------------------
-- validate_answer_value: validate an answer against its question type
--
-- Answer format: {"value": ..., "info": ...}. The "info" field is optional and can be a plain string or localized string. A NULL or JSON null value passes without further checks.
--
-- Text answers: value can be a plain string or a localized string object.
-- MultipleText answers: value must be an array of strings or localized strings.
-- Choice answers: value must be a valid choice ID from the choices array.
-- MultipleChoice answers: all array items must be valid choice IDs.
-- Ranking (preferenceOrder) answers: value must be a non-empty array of distinct valid choice ID strings whose length lies in the effective bounds (effective_selection_bounds): exactly the number of choices when neither "minSelections" nor "maxSelections" is set, otherwise from minSelections (default 1) to maxSelections (default the number of choices), each at most the number of choices.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_answer_value (
  p_answer_val JSONB,
  p_q_type public.question_type,
  p_valid_choices JSONB DEFAULT NULL,
  p_custom_data JSONB DEFAULT NULL
) RETURNS VOID LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  p_answer_value JSONB;
  p_answer_info JSONB;
  p_item JSONB;
  p_count INTEGER;
  p_choice_count INTEGER;
  p_min NUMERIC;
  p_max NUMERIC;
BEGIN
  p_answer_value := p_answer_val -> 'value';

  IF p_answer_value IS NULL OR p_answer_value = 'null'::jsonb THEN
    RETURN;
  END IF;

  -- Validate optional info field: must be string or localized string
  p_answer_info := p_answer_val -> 'info';
  IF p_answer_info IS NOT NULL AND p_answer_info != 'null'::jsonb THEN
    IF jsonb_typeof(p_answer_info) != 'string' AND NOT public.is_localized_string(p_answer_info) THEN
      RAISE EXCEPTION 'Answer info must be a string or localized string object';
    END IF;
  END IF;

  CASE p_q_type
    WHEN 'text' THEN
      -- Text answers accept plain strings or localized string objects
      IF jsonb_typeof(p_answer_value) != 'string' AND NOT public.is_localized_string(p_answer_value) THEN
        RAISE EXCEPTION 'Answer for text question must be a string or localized string object';
      END IF;
    WHEN 'number' THEN
      IF jsonb_typeof(p_answer_value) != 'number' THEN
        RAISE EXCEPTION 'Answer for number question must be a number';
      END IF;
    WHEN 'boolean' THEN
      IF jsonb_typeof(p_answer_value) != 'boolean' THEN
        RAISE EXCEPTION 'Answer for boolean question must be a boolean';
      END IF;
    WHEN 'date' THEN
      IF jsonb_typeof(p_answer_value) != 'string' THEN
        RAISE EXCEPTION 'Answer for date question must be a date string';
      END IF;
    WHEN 'singleChoiceOrdinal', 'singleChoiceCategorical' THEN
      IF jsonb_typeof(p_answer_value) != 'string' AND jsonb_typeof(p_answer_value) != 'number' THEN
        RAISE EXCEPTION 'Answer for choice question must be a choice ID (string or number)';
      END IF;
      IF NOT public.is_valid_choice_id(p_answer_value, p_valid_choices) THEN
        RAISE EXCEPTION 'Answer choice ID not in valid choices';
      END IF;
    WHEN 'multipleChoiceCategorical' THEN
      IF jsonb_typeof(p_answer_value) != 'array' THEN
        RAISE EXCEPTION 'Answer for multiple choice question must be an array';
      END IF;
      -- Validate each item is a valid choice ID
      IF p_valid_choices IS NOT NULL THEN
        FOR p_item IN SELECT * FROM jsonb_array_elements(p_answer_value)
        LOOP
          IF NOT public.is_valid_choice_id(p_item, p_valid_choices) THEN
            RAISE EXCEPTION 'Answer choice ID % not in valid choices', p_item;
          END IF;
        END LOOP;
      END IF;
    WHEN 'multipleText' THEN
      IF jsonb_typeof(p_answer_value) != 'array' THEN
        RAISE EXCEPTION 'Answer for multipleText question must be an array';
      END IF;
      -- Each array item must be a string or localized string
      FOR p_item IN SELECT * FROM jsonb_array_elements(p_answer_value)
      LOOP
        IF jsonb_typeof(p_item) != 'string' AND NOT public.is_localized_string(p_item) THEN
          RAISE EXCEPTION 'Each item in multipleText answer must be a string or localized string object';
        END IF;
      END LOOP;
    WHEN 'image' THEN
      PERFORM public.validate_image(p_answer_value);
    WHEN 'preferenceOrder' THEN
      IF jsonb_typeof(p_answer_value) != 'array' THEN
        RAISE EXCEPTION 'Answer for ranking question must be an array';
      END IF;
      p_count := jsonb_array_length(p_answer_value);
      IF p_count = 0 THEN
        RAISE EXCEPTION 'Answer for ranking question must rank at least one choice';
      END IF;
      FOR p_item IN SELECT * FROM jsonb_array_elements(p_answer_value)
      LOOP
        IF jsonb_typeof(p_item) != 'string' THEN
          RAISE EXCEPTION 'Each item in ranking answer must be a string choice ID';
        END IF;
        IF NOT public.is_valid_choice_id(p_item, p_valid_choices) THEN
          RAISE EXCEPTION 'Ranking answer choice ID not in valid choices';
        END IF;
      END LOOP;
      IF (SELECT count(DISTINCT e) FROM jsonb_array_elements(p_answer_value) AS e) != p_count THEN
        RAISE EXCEPTION 'Ranking answer must not rank a choice twice';
      END IF;
      -- The bounds need the number of choices, so they are checked only when the choices are known
      IF jsonb_typeof(p_valid_choices) = 'array' THEN
        p_choice_count := jsonb_array_length(p_valid_choices);
        SELECT b.min_selections, b.max_selections INTO p_min, p_max
        FROM public.effective_selection_bounds(p_valid_choices, p_custom_data, p_choice_count, p_choice_count) AS b;
        IF p_count < p_min THEN
          RAISE EXCEPTION 'Ranking answer ranks fewer choices than the question requires';
        END IF;
        IF p_count > p_max THEN
          RAISE EXCEPTION 'Ranking answer ranks more choices than the question allows';
        END IF;
      END IF;
  END CASE;
END;
$$;

--------------------------------------------------------------------------------
-- multiple_choice_selection_fits: does a multiple-choice answer select a number of choices within the question's effective bounds?
--
-- p_value is the answer's `value`, not the `{"value", "info"}` object. The effective bounds are effective_selection_bounds with the multiple-choice defaults, 1 and the number of choices, and the least at least 1. The answer fits when the number of distinct choices it selects lies within them. A value that is null, not an array or an empty array selects nothing and never fits, and neither does any answer while `maxSelections` is 0.
--
-- private.answer_misfit_reason asks it for a question's old and new settings, to refuse only an edit that newly breaks a stored answer.
--
-- Reads no table, so it is IMMUTABLE and not SECURITY DEFINER.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.multiple_choice_selection_fits (
  p_value jsonb,
  p_choices jsonb,
  p_custom_data jsonb
) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN jsonb_typeof(p_value) IS DISTINCT FROM 'array' THEN false
    WHEN jsonb_array_length(p_value) = 0 THEN false
    ELSE (
      SELECT count(DISTINCT e) BETWEEN GREATEST(b.min_selections, 1) AND b.max_selections
      FROM public.effective_selection_bounds(
        p_choices,
        p_custom_data,
        1,
        (CASE WHEN jsonb_typeof(p_choices) = 'array' THEN jsonb_array_length(p_choices) ELSE 0 END)::numeric
      ) AS b
      CROSS JOIN jsonb_array_elements(p_value) AS e
      GROUP BY b.min_selections, b.max_selections
    )
  END;
$$;

-- Called as their caller by the answer guard on questions, which runs for every writer of a question.
GRANT
EXECUTE ON FUNCTION private.multiple_choice_selection_fits (jsonb, jsonb, jsonb) TO anon,
authenticated,
service_role;

--------------------------------------------------------------------------------
-- validate_question_category_project: a question and its category belong to one project
--
-- The foreign key names the category, not its project, so without this a question of project A could name a category of project B, by a direct write or by bulk_import's bare-UUID reference. On `questions` it refuses an insert, or an update of `category_id` or `project_id`, whose category is not of the question's project; on `question_categories` it refuses moving a category to another project while it holds a question of its current one. Both refusals are SQLSTATE 23514 (check_violation): no editor offers another project's category, so the refusal is tampering or a defect, never a message an administrator reads.
--
-- Checked for every writer, administrators and service_role included, because a cross-project reference is corrupt data whoever wrote it. SECURITY DEFINER so the lookup does not depend on the writer's own row-level security, which could hide the category or the question it asks about.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_question_category_project () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF TG_TABLE_NAME = 'questions' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.question_categories c WHERE c.id = NEW.category_id AND c.project_id = NEW.project_id
    ) THEN
      RAISE EXCEPTION 'Question category % does not belong to the question''s project %', NEW.category_id, NEW.project_id
        USING ERRCODE = 'check_violation';
    END IF;
  ELSIF NEW.project_id IS DISTINCT FROM OLD.project_id AND EXISTS (
    SELECT 1 FROM public.questions q WHERE q.category_id = NEW.id AND q.project_id <> NEW.project_id
  ) THEN
    RAISE EXCEPTION 'Question category % holds questions of another project than %', NEW.id, NEW.project_id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

-- Not an RPC. A trigger fires whatever EXECUTE its function carries, so nothing is lost by revoking it from the API roles.
REVOKE
EXECUTE ON FUNCTION public.validate_question_category_project ()
FROM
  PUBLIC,
  anon,
  authenticated;

-- Refuses moving a category that holds questions to another project.
CREATE TRIGGER validate_question_category_project
BEFORE UPDATE OF project_id ON public.question_categories FOR EACH ROW
EXECUTE FUNCTION public.validate_question_category_project ();

-- Refuses a question whose category is of another project.
CREATE TRIGGER validate_question_category_project
BEFORE INSERT OR UPDATE OF category_id,
project_id ON public.questions FOR EACH ROW
EXECUTE FUNCTION public.validate_question_category_project ();

--------------------------------------------------------------------------------
-- enforce_row_version: an update that names the version must name the stored one
--
-- The version of a question or a question category is its `updated_at`. An update whose SET list names `updated_at` is refused with SQLSTATE OV007 when the value differs from the stored one, so a save made from a stale read does not overwrite another writer's newer edit, and with 22023 when the value is NULL. A writer that does not name `updated_at` is not checked: bulk_import, merge_question_custom_data and every other writer that sets other columns only.
--
-- A writer sends the exact `updated_at` string its read returned and never passes it through a JavaScript `Date`, whose millisecond precision turns every save into a false OV007 against the microsecond `timestamptz`.
--
-- Reads only OLD and NEW, so it is not SECURITY DEFINER.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_row_version () RETURNS trigger LANGUAGE plpgsql
SET
  search_path = '' AS $$
BEGIN
  IF NEW.updated_at IS NULL THEN
    RAISE EXCEPTION '%: the version is required', TG_TABLE_NAME
      USING ERRCODE = '22023';
  END IF;
  IF NEW.updated_at IS DISTINCT FROM OLD.updated_at THEN
    RAISE EXCEPTION '%: the row has changed since it was read', TG_TABLE_NAME
      USING ERRCODE = 'OV007';
  END IF;
  RETURN NEW;
END;
$$;

-- A write that names `updated_at` must name the stored one; the name sorts before `set_updated_at`, which then stores the new version.
CREATE TRIGGER enforce_row_version
BEFORE UPDATE OF updated_at ON public.question_categories FOR EACH ROW
EXECUTE FUNCTION public.enforce_row_version ();

-- A write that names `updated_at` must name the stored one; the name sorts before `set_updated_at`, which then stores the new version.
CREATE TRIGGER enforce_row_version
BEFORE UPDATE OF updated_at ON public.questions FOR EACH ROW
EXECUTE FUNCTION public.enforce_row_version ();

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
