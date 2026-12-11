--------------------------------------------------------------------------------
-- Unique choice ids on every choice question
--
-- WHAT IT CHANGES. public.validate_question_choices also refuses a singleChoiceOrdinal, singleChoiceCategorical or multipleChoiceCategorical question whose choice ids repeat, compared as JSON values the way an answer is matched to a choice, so the numbers 1 and 1.0 are one id ('Question choice ids must be unique'). The rule runs on insert and when the choices change; an edit that leaves a question's choices untouched is not refused for them, so a question stored before this migration with repeated ids stays editable until its choices are edited.
--
-- WHAT IT LEAVES. The trigger, every table, policy and grant, every other function, and the ranking (preferenceOrder) rules, whose choice ids are already unique non-blank strings.
--------------------------------------------------------------------------------
-- validate_question_choices: enforce valid choices for choice-type questions
--
-- For singleChoiceOrdinal, singleChoiceCategorical, multipleChoiceCategorical, preferenceOrder:
--   - choices must be a non-null JSON array
--   - choices must contain at least 2 elements
--   - each choice must be an object with an "id" key
--
-- For the other three also:
--   - the choice ids must be unique, compared as JSON values the way an answer is matched to a choice (is_valid_choice_id), so the numbers 1 and 1.0 are one id; checked on insert and when the choices change, so an edit that leaves the choices untouched is not refused for them
--
-- For preferenceOrder also:
--   - each choice id must be a non-blank string, and the ids must be unique
--   - custom_data "min" and "max" must each be absent, null or a whole number from 1 to the number of choices, and min must not exceed max
--
-- Uses is_valid_choice_id helper from 011-validation-functions.sql.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_question_choices () RETURNS TRIGGER
SET
  search_path = '' AS $$
DECLARE
  p_choice JSONB;
  p_choice_count INTEGER;
  p_bound JSONB;
  p_min NUMERIC;
  p_max NUMERIC;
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

  IF NEW.type != 'preferenceOrder' THEN
    IF TG_OP = 'INSERT' OR OLD.choices IS DISTINCT FROM NEW.choices THEN
      IF (SELECT count(DISTINCT c -> 'id') FROM jsonb_array_elements(NEW.choices) AS c) != p_choice_count THEN
        RAISE EXCEPTION 'Question choice ids must be unique';
      END IF;
    END IF;
  END IF;

  IF NEW.type = 'preferenceOrder' THEN
    FOR p_choice IN SELECT * FROM jsonb_array_elements(NEW.choices)
    LOOP
      IF jsonb_typeof(p_choice -> 'id') != 'string' OR (p_choice ->> 'id') ~ '^\s*$' THEN
        RAISE EXCEPTION 'Ranking question choice ids must be non-blank strings';
      END IF;
    END LOOP;

    IF (SELECT count(DISTINCT c ->> 'id') FROM jsonb_array_elements(NEW.choices) AS c) != p_choice_count THEN
      RAISE EXCEPTION 'Ranking question choice ids must be unique';
    END IF;

    -- Bounds are compared as numeric, never cast to integer, so an oversized bound is refused rather than overflowing
    p_bound := NEW.custom_data -> 'min';
    IF p_bound IS NOT NULL AND p_bound != 'null'::jsonb THEN
      IF jsonb_typeof(p_bound) != 'number' THEN
        RAISE EXCEPTION 'Ranking question min must be a whole number or null';
      END IF;
      p_min := (p_bound #>> '{}')::numeric;
      IF p_min != trunc(p_min) THEN
        RAISE EXCEPTION 'Ranking question min must be a whole number or null';
      END IF;
      IF p_min < 1 OR p_min > p_choice_count THEN
        RAISE EXCEPTION 'Ranking question min must be between 1 and the number of choices';
      END IF;
    END IF;

    p_bound := NEW.custom_data -> 'max';
    IF p_bound IS NOT NULL AND p_bound != 'null'::jsonb THEN
      IF jsonb_typeof(p_bound) != 'number' THEN
        RAISE EXCEPTION 'Ranking question max must be a whole number or null';
      END IF;
      p_max := (p_bound #>> '{}')::numeric;
      IF p_max != trunc(p_max) THEN
        RAISE EXCEPTION 'Ranking question max must be a whole number or null';
      END IF;
      IF p_max < 1 OR p_max > p_choice_count THEN
        RAISE EXCEPTION 'Ranking question max must be between 1 and the number of choices';
      END IF;
    END IF;

    IF p_min > p_max THEN
      RAISE EXCEPTION 'Ranking question min must not exceed its max';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
