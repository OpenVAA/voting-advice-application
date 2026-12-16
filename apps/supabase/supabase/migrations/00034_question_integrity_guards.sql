--------------------------------------------------------------------------------
-- Question integrity guards
--
-- WHAT IT ADDS. public.multiple_choice_selection_fits(jsonb, jsonb, jsonb), whether a multiple-choice answer selects a number of choices within the question's effective bounds, IMMUTABLE and not SECURITY DEFINER. public.validate_question_category_project(), SECURITY DEFINER with EXECUTE revoked from PUBLIC, anon and authenticated, and its two triggers: on public.questions (BEFORE INSERT OR UPDATE OF category_id, project_id) it refuses a question whose category is of another project, and on public.question_categories (BEFORE UPDATE OF project_id) a move of a category that holds questions, both with SQLSTATE 23514. public.enforce_row_version() and its two triggers `enforce_row_version` (BEFORE UPDATE OF updated_at) on the two tables: an update that names `updated_at` must name the stored one, or it is refused with OV007 (22023 for NULL). public.admin_question_answer_counts(uuid), SECURITY INVOKER, EXECUTE for authenticated only: each question's number of candidates and organizations holding an answer entry for it, for a caller with `project.edit_questions` on the project, and no row for anyone else.
--
-- WHAT IT CHANGES. public.validate_question_type_change() also re-checks stored answers when a multiple-choice question's "minSelections" or "maxSelections" changes, and refuses an edit after which a stored multiple-choice answer that fitted the old effective bounds no longer fits; every refusal it raises carries SQLSTATE OV012. The trigger that calls it is unchanged.
--
-- WHAT IT LEAVES. public.validate_answer_value, public.bulk_import, every policy and grant, public.admin_audit_log, and every other table, trigger and function.
--------------------------------------------------------------------------------

--------------------------------------------------------------------------------
-- multiple_choice_selection_fits: does a multiple-choice answer select a number of choices within the question's effective bounds?
--
-- p_value is the answer's `value`, not the `{"value", "info"}` object. The effective bounds are those of the data model's `getEffectiveSelectionBounds` with the multiple-choice defaults: with n choices and the bounds read from p_custom_data's "minSelections" and "maxSelections" only when they are numbers, the least is `minSelections` (default 1, and at least 1) and the most is `maxSelections` (default n), each at most n. The answer fits when the number of distinct choices it selects lies within them. A value that is null, not an array or an empty array selects nothing and never fits, and neither does any answer while `maxSelections` is 0.
--
-- validate_question_type_change asks it for a question's old and new settings, to refuse only an edit that newly breaks a stored answer.
--
-- Reads no table, so it is IMMUTABLE and not SECURITY DEFINER. It lives in `public` because this file is applied before the `private` schema exists.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.multiple_choice_selection_fits (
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
      SELECT count(DISTINCT e) BETWEEN LEAST(GREATEST(COALESCE(b.min_selections, 1), 1), b.choice_count)
        AND LEAST(COALESCE(b.max_selections, b.choice_count), b.choice_count)
      FROM (
        SELECT
          CASE WHEN jsonb_typeof(p_choices) = 'array' THEN jsonb_array_length(p_choices) ELSE 0 END AS choice_count,
          CASE WHEN jsonb_typeof(p_custom_data -> 'minSelections') = 'number' THEN (p_custom_data ->> 'minSelections')::numeric END AS min_selections,
          CASE WHEN jsonb_typeof(p_custom_data -> 'maxSelections') = 'number' THEN (p_custom_data ->> 'maxSelections')::numeric END AS max_selections
      ) AS b
      CROSS JOIN jsonb_array_elements(p_value) AS e
      GROUP BY b.choice_count, b.min_selections, b.max_selections
    )
  END;
$$;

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
-- Question edit protection: type, choices, ranking bounds and multiple-choice bounds
--
-- Re-validates every stored answer of the question when its type or its choices change, or, for a ranking (preferenceOrder) or multiple-choice (multipleChoiceCategorical) question, its custom_data "minSelections" or "maxSelections", and refuses the edit naming the first entity whose answer would become invalid. Only those two keys of custom_data are compared, and only for those two types, so a write of any other key, or of any key of another type's custom_data, re-validates nothing.
--
-- A ranking answer is re-validated by validate_answer_value, which enforces the ranking bounds. A multiple-choice answer is checked against the bounds here, because validate_answer_value checks no count for it: the edit is refused when the answer fits the old effective bounds (or the question was not multiple-choice before) and does not fit the new ones (multiple_choice_selection_fits). An answer already outside the old bounds, an empty selection, and every loosening are accepted.
--
-- Every refusal carries SQLSTATE OV012, so a writer tells "stored answers would break" apart by the code alone.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_question_type_change () RETURNS trigger
SET
  search_path = '' AS $$
DECLARE
  p_entity_record record;
  p_valid_choices jsonb;
BEGIN
  -- Only act on type, choices or bounds changes
  IF OLD.type IS NOT DISTINCT FROM NEW.type
     AND OLD.choices IS NOT DISTINCT FROM NEW.choices
     AND (NEW.type NOT IN ('preferenceOrder', 'multipleChoiceCategorical')
          OR ((OLD.custom_data -> 'minSelections') IS NOT DISTINCT FROM (NEW.custom_data -> 'minSelections')
              AND (OLD.custom_data -> 'maxSelections') IS NOT DISTINCT FROM (NEW.custom_data -> 'maxSelections'))) THEN
    RETURN NEW;
  END IF;

  -- Get effective choices for validation
  p_valid_choices := NEW.choices;

  -- Validate all existing candidate answers against the new type
  FOR p_entity_record IN
    SELECT c.id, c.answers -> OLD.id::text AS answer_value
    FROM public.candidates c
    WHERE c.project_id = NEW.project_id
      AND c.answers ? OLD.id::text
  LOOP
    BEGIN
      PERFORM public.validate_answer_value(p_entity_record.answer_value, NEW.type, p_valid_choices, NEW.custom_data);
      IF NEW.type = 'multipleChoiceCategorical'
         AND jsonb_typeof(p_entity_record.answer_value -> 'value') = 'array'
         AND p_entity_record.answer_value -> 'value' != '[]'::jsonb
         AND NOT public.multiple_choice_selection_fits(p_entity_record.answer_value -> 'value', NEW.choices, NEW.custom_data)
         AND (OLD.type IS DISTINCT FROM 'multipleChoiceCategorical'
              OR public.multiple_choice_selection_fits(p_entity_record.answer_value -> 'value', OLD.choices, OLD.custom_data)) THEN
        IF public.multiple_choice_selection_fits(p_entity_record.answer_value -> 'value', NEW.choices, COALESCE(NEW.custom_data, '{}'::jsonb) || '{"maxSelections": null}'::jsonb) THEN
          RAISE EXCEPTION 'Multiple-choice answer selects more choices than the question allows';
        END IF;
        RAISE EXCEPTION 'Multiple-choice answer selects fewer choices than the question requires';
      END IF;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Cannot change question % type, choices or bounds: existing answer for candidate % would be invalid: %',
        NEW.id, p_entity_record.id, SQLERRM
        USING ERRCODE = 'OV012';
    END;
  END LOOP;

  -- Validate all existing organization answers against the new type
  FOR p_entity_record IN
    SELECT o.id, o.answers -> OLD.id::text AS answer_value
    FROM public.organizations o
    WHERE o.project_id = NEW.project_id
      AND o.answers ? OLD.id::text
  LOOP
    BEGIN
      PERFORM public.validate_answer_value(p_entity_record.answer_value, NEW.type, p_valid_choices, NEW.custom_data);
      IF NEW.type = 'multipleChoiceCategorical'
         AND jsonb_typeof(p_entity_record.answer_value -> 'value') = 'array'
         AND p_entity_record.answer_value -> 'value' != '[]'::jsonb
         AND NOT public.multiple_choice_selection_fits(p_entity_record.answer_value -> 'value', NEW.choices, NEW.custom_data)
         AND (OLD.type IS DISTINCT FROM 'multipleChoiceCategorical'
              OR public.multiple_choice_selection_fits(p_entity_record.answer_value -> 'value', OLD.choices, OLD.custom_data)) THEN
        IF public.multiple_choice_selection_fits(p_entity_record.answer_value -> 'value', NEW.choices, COALESCE(NEW.custom_data, '{}'::jsonb) || '{"maxSelections": null}'::jsonb) THEN
          RAISE EXCEPTION 'Multiple-choice answer selects more choices than the question allows';
        END IF;
        RAISE EXCEPTION 'Multiple-choice answer selects fewer choices than the question requires';
      END IF;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Cannot change question % type, choices or bounds: existing answer for organization % would be invalid: %',
        NEW.id, p_entity_record.id, SQLERRM
        USING ERRCODE = 'OV012';
    END;
  END LOOP;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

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
