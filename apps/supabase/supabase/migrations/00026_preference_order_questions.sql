--------------------------------------------------------------------------------
-- Ranking (preferenceOrder) questions and their answers
--
-- WHAT IT ADDS. The question_type label 'preferenceOrder', appended last. A ranking question keeps at least two choices whose ids are unique non-blank strings, and optional whole-number bounds custom_data "minSelections" and "maxSelections" with 1 <= minSelections <= maxSelections <= the number of choices. Its answer is a non-empty array of distinct choice id strings whose length lies in the effective bounds: exactly the number of choices when neither bound is set, otherwise from minSelections (default 1) to maxSelections (default the number of choices).
--
-- WHAT IT CHANGES. public.validate_answer_value takes a fourth argument, the question's custom_data (DEFAULT NULL), and validates ranking answers. Because its signature changes, the three-argument function is dropped and the four-argument one created, so no overload is left; it keeps its search_path and its default privileges. public.validate_question_choices validates a ranking question's choice ids and bounds, and also refuses a singleChoiceOrdinal, singleChoiceCategorical or multipleChoiceCategorical question whose choice ids repeat, compared as JSON values the way an answer is matched to a choice, so the numbers 1 and 1.0 are one id; for those three types the rule runs on insert and when the choices change, so a question stored with repeated ids stays editable until its choices are edited. It also refuses a multipleChoiceCategorical question whose custom_data "minSelections" is not absent, null or a whole number of at least 0, whose "maxSelections" is not absent, null or a whole number of at least 1, or whose minSelections exceeds its maxSelections; that rule runs on insert, when the type changes and when either bound changes, so a question stored with invalid bounds stays editable until its bounds are edited. public.validate_answers_jsonb passes the question's custom_data to validate_answer_value. public.validate_question_type_change also re-validates stored answers when a ranking question's custom_data "minSelections" or "maxSelections" changes, and passes the new custom_data.
--
-- WHAT IT LEAVES. Every table, trigger, policy and grant, and every other function.
--------------------------------------------------------------------------------
ALTER TYPE public.question_type ADD VALUE 'preferenceOrder';

DROP FUNCTION public.validate_answer_value (jsonb, public.question_type, jsonb);

--------------------------------------------------------------------------------
-- validate_answer_value: validate an answer against its question type
--
-- Answer format: {"value": ..., "info": ...}. The "info" field is optional and can be a plain string or localized string. A NULL or JSON null value passes without further checks.
--
-- Text answers: value can be a plain string or a localized string object.
-- MultipleText answers: value must be an array of strings or localized strings.
-- Choice answers: value must be a valid choice ID from the choices array.
-- MultipleChoice answers: all array items must be valid choice IDs.
-- Ranking (preferenceOrder) answers: value must be a non-empty array of distinct valid choice ID strings whose length lies in the effective bounds read from p_custom_data's "minSelections" and "maxSelections": exactly the number of choices when neither is set, otherwise from minSelections (default 1) to maxSelections (default the number of choices).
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
        IF jsonb_typeof(p_custom_data -> 'minSelections') = 'number' THEN
          p_min := (p_custom_data ->> 'minSelections')::numeric;
        END IF;
        IF jsonb_typeof(p_custom_data -> 'maxSelections') = 'number' THEN
          p_max := (p_custom_data ->> 'maxSelections')::numeric;
        END IF;
        IF p_min IS NULL AND p_max IS NULL THEN
          p_min := p_choice_count::numeric;
          p_max := p_choice_count::numeric;
        ELSE
          p_min := COALESCE(p_min, 1::numeric);
          p_max := COALESCE(p_max, p_choice_count::numeric);
        END IF;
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
-- validate_question_choices: enforce valid choices for choice-type questions
--
-- For singleChoiceOrdinal, singleChoiceCategorical, multipleChoiceCategorical, preferenceOrder:
--   - choices must be a non-null JSON array
--   - choices must contain at least 2 elements
--   - each choice must be an object with an "id" key
--
-- For every one of them also:
--   - the choice ids must be unique, compared as JSON values the way an answer is matched to a choice (is_valid_choice_id), so the numbers 1 and 1.0 are one id; checked on insert and when the choices change, and for preferenceOrder on every write, so an edit that leaves the choices of another type untouched is not refused for them
--
-- For preferenceOrder also:
--   - each choice id must be a non-blank string
--   - custom_data "minSelections" and "maxSelections" must each be absent, null or a whole number from 1 to the number of choices, and minSelections must not exceed maxSelections
--
-- For multipleChoiceCategorical also:
--   - custom_data "minSelections" must be absent, null or a whole number of at least 0, "maxSelections" absent, null or a whole number of at least 1, with no ceiling at the number of choices, and minSelections must not exceed maxSelections; checked on insert, when the type changes and when either bound changes, so a question stored with invalid bounds stays editable until its bounds are edited
--
-- Uses is_valid_choice_id helper from 011-validation-functions.sql.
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
      IF jsonb_typeof(p_choice -> 'id') != 'string' OR (p_choice ->> 'id') ~ '^\s*$' THEN
        RAISE EXCEPTION 'Ranking question choice ids must be non-blank strings';
      END IF;
    END LOOP;
  END IF;

  IF (TG_OP = 'INSERT' OR OLD.choices IS DISTINCT FROM NEW.choices OR NEW.type = 'preferenceOrder')
     AND (SELECT count(DISTINCT c -> 'id') FROM jsonb_array_elements(NEW.choices) AS c) != p_choice_count THEN
    RAISE EXCEPTION 'Question choice ids must be unique';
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

--------------------------------------------------------------------------------
-- JSONB answer validation trigger function (smart: validates only changed keys)
--
-- - On INSERT: validates every key.
-- - On UPDATE: validates only new or modified keys.
-- - Returns early when the answers column is unchanged or empty.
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

--------------------------------------------------------------------------------
-- Question edit protection: type, choices and ranking bounds
--
-- Re-validates every stored answer of the question when its type or its choices change, or, for a ranking (preferenceOrder) question, its custom_data "minSelections" or "maxSelections", and refuses the edit naming the first entity whose answer would become invalid. Only those two keys of custom_data are compared, and only for a ranking, so a write of any other key, or of any key of another type's custom_data, re-validates nothing.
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
     AND (NEW.type != 'preferenceOrder'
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
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Cannot change question % type, choices or bounds: existing answer for candidate % would be invalid: %',
        NEW.id, p_entity_record.id, SQLERRM;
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
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Cannot change question % type, choices or bounds: existing answer for organization % would be invalid: %',
        NEW.id, p_entity_record.id, SQLERRM;
    END;
  END LOOP;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
