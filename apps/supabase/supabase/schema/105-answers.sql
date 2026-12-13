-- JSONB answer validation, cascade and type-change protection
--
-- Answers are stored as a JSONB column shaped Record<QuestionId, {value: ..., info?: ...}> on public.candidates and public.organizations.
-- Both columns are declared in those tables' CREATE TABLE bodies in 102-entities.sql; this file owns the behaviour that keeps their contents valid.
--
-- Features:
--   1. Smart validation trigger: validates only changed answer keys on UPDATE
--   2. Question delete cascade: removes orphaned answer keys when a question is deleted
--   3. Question edit protection: prevents a change of type, choices or ranking bounds that would invalidate existing answers
--
-- Depends on: 102-entities.sql, 103-questions.sql
--------------------------------------------------------------------------------
-- JSONB answer validation trigger function (smart: validates only changed keys)
--
-- - On INSERT: validates every key.
-- - On UPDATE: validates only new or modified keys.
-- - Returns early when the answers column is unchanged or empty.
-- - Refuses an answer to a draft question, or to a question of a draft category, with OV011 for every writer (private.question_is_draft, asked before the lookup, which runs under the writer's row-level security); an unchanged stored answer to one is skipped and kept.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_answers_jsonb () RETURNS trigger
SET
  search_path = '' AS $$
DECLARE
  p_question_id text;
  p_answer_value jsonb;
  p_question_record record;
  p_old_answers jsonb;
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

    PERFORM public.validate_answer_value(
      p_answer_value,
      p_question_record.type,
      p_question_record.choices,
      p_question_record.custom_data
    );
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

CREATE TRIGGER validate_question_type_change_trigger
BEFORE UPDATE ON public.questions FOR EACH ROW
EXECUTE FUNCTION public.validate_question_type_change ();
