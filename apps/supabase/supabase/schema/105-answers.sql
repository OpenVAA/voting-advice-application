-- JSONB answer validation, cascade and type-change protection
--
-- Answers are stored as a JSONB column shaped Record<QuestionId, {value: ..., info?: ...}> on public.candidates and public.organizations.
-- Both columns are declared in those tables' CREATE TABLE bodies in 102-entities.sql; this file owns the behaviour that keeps their contents valid.
--
-- Features:
--   1. Smart validation trigger: validates only changed answer keys on UPDATE
--   2. Question delete cascade: removes orphaned answer keys when a question is deleted
--   3. Question edit protection: prevents a change of type, choices, ranking bounds or multiple-choice bounds that would invalidate existing answers, through the answer scan private.question_stored_answers and the per-answer test private.answer_misfit_reason that admin_question_answers_fit shares
--
-- Depends on: 011-validation-functions.sql (validate_answer_value, private.multiple_choice_selection_fits, private.answer_outside_limit, the private schema), 102-entities.sql, 103-questions.sql
--------------------------------------------------------------------------------
-- JSONB answer validation trigger function (smart: validates only changed keys)
--
-- - On INSERT: validates every key.
-- - On UPDATE: validates only new or modified keys.
-- - Returns early when the answers column is unchanged or empty.
-- - Refuses an answer to a draft question, or to a question of a draft category, with OV011 for every writer (private.question_is_draft, asked before the lookup, which runs under the writer's row-level security); an unchanged stored answer to one is skipped and kept. A draft hides the question, not the answers already stored: they stay on the entity rows, which voters read whole, until the question is deleted or the answers are removed.
-- - Refuses a value outside a limit of its question with OV025 (private.answer_outside_limit, and validate_answer_value for a ranking), its detail the JSON object `{"questionId", "limit"}`: the question's id and the limit's name. A value that is stored already is kept when only the rest of its answer changes, so a limit lowered later never stops an open answer from being edited.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_answers_jsonb () RETURNS trigger
SET
  search_path = '' AS $$
DECLARE
  p_question_id text;
  p_answer_value jsonb;
  p_question_record record;
  p_old_answers jsonb;
  p_limit text;
BEGIN
  -- Short-circuit: no change to answers column
  IF TG_OP = 'UPDATE' AND NEW.answers IS NOT DISTINCT FROM OLD.answers THEN
    RETURN NEW;
  END IF;

  -- Short-circuit: empty/null answers
  IF NEW.answers IS NULL OR NEW.answers = '{}'::jsonb THEN
    RETURN NEW;
  END IF;

  -- Get old answers for diffing (NULL on INSERT)
  p_old_answers := CASE WHEN TG_OP = 'UPDATE' THEN OLD.answers ELSE NULL END;

  FOR p_question_id, p_answer_value IN SELECT * FROM jsonb_each(NEW.answers)
  LOOP
    -- Skip unchanged answer keys (only validate new or modified)
    IF p_old_answers IS NOT NULL
       AND p_old_answers ? p_question_id
       AND p_old_answers -> p_question_id IS NOT DISTINCT FROM p_answer_value THEN
      CONTINUE;
    END IF;

    IF private.question_is_draft (p_question_id::uuid, NEW.project_id) THEN
      RAISE EXCEPTION 'Question % is a draft and takes no answers', p_question_id
        USING ERRCODE = 'OV011';
    END IF;

    SELECT q.type, q.choices, q.custom_data
    INTO p_question_record
    FROM public.questions q
    WHERE q.id = p_question_id::uuid
      AND q.project_id = NEW.project_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Question % not found in project', p_question_id;
    END IF;

    p_limit := NULL;
    -- validate_answer_value refuses a ranking over its limit without knowing the question's id, so that refusal is raised again below.
    BEGIN
      PERFORM public.validate_answer_value(
        p_answer_value,
        p_question_record.type,
        p_question_record.choices,
        p_question_record.custom_data
      );
    EXCEPTION WHEN SQLSTATE 'OV025' THEN
      GET STACKED DIAGNOSTICS p_limit = PG_EXCEPTION_DETAIL;
    END;

    IF p_limit IS NULL AND p_old_answers -> p_question_id -> 'value' IS DISTINCT FROM p_answer_value -> 'value' THEN
      p_limit := private.answer_outside_limit(p_answer_value -> 'value', p_question_record.type, p_question_record.custom_data);
    END IF;

    IF p_limit IS NOT NULL THEN
      RAISE EXCEPTION 'The answer to question % is outside its limit %', p_question_id, p_limit
        USING ERRCODE = 'OV025', DETAIL = json_build_object('questionId', p_question_id, 'limit', p_limit)::text;
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER validate_answers_before_insert_or_update
BEFORE INSERT OR UPDATE ON public.candidates FOR EACH ROW
EXECUTE FUNCTION public.validate_answers_jsonb ();

CREATE TRIGGER validate_answers_before_insert_or_update
BEFORE INSERT OR UPDATE ON public.organizations FOR EACH ROW
EXECUTE FUNCTION public.validate_answers_jsonb ();

--------------------------------------------------------------------------------
-- Question delete cascade: remove orphaned answer keys from JSONB
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cascade_question_delete_to_jsonb_answers () RETURNS trigger
SET
  search_path = '' AS $$
BEGIN
  UPDATE public.candidates
  SET answers = answers - OLD.id::text
  WHERE project_id = OLD.project_id
    AND answers ? OLD.id::text;

  UPDATE public.organizations
  SET answers = answers - OLD.id::text
  WHERE project_id = OLD.project_id
    AND answers ? OLD.id::text;

  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER cascade_question_delete_to_answers
AFTER DELETE ON public.questions FOR EACH ROW
EXECUTE FUNCTION public.cascade_question_delete_to_jsonb_answers ();

--------------------------------------------------------------------------------
-- question_stored_answers: every stored candidate and organization answer to one question of a project
--
-- One row per entity whose `answers` hold the question's key: its type ('candidate' or 'organization'), its id, the stored answer and whether the entity is a test contestant. The answer guard on questions and admin_question_answers_fit both scan through it, so the two read the same set of answers, a test contestant's included: a test answer must fit its question too. The content rules of questions and categories (532-content-rules.sql) pass over the test rows, so only a real contestant's answer asks for a confirmation.
--
-- SECURITY INVOKER: the rows are those the caller's own row-level security admits.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.question_stored_answers (p_project_id uuid, p_question_id uuid) RETURNS TABLE (
  entity_type text,
  entity_id uuid,
  answer jsonb,
  is_test boolean
) LANGUAGE sql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
  SELECT 'candidate', c.id, c.answers -> p_question_id::text, c.is_test
  FROM public.candidates c
  WHERE c.project_id = p_project_id
    AND c.answers ? p_question_id::text
  UNION ALL
  SELECT 'organization', o.id, o.answers -> p_question_id::text, o.is_test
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

CREATE TRIGGER validate_question_type_change_trigger
BEFORE UPDATE ON public.questions FOR EACH ROW
EXECUTE FUNCTION public.validate_question_type_change ();
