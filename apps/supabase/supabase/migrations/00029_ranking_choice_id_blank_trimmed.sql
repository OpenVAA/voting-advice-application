--------------------------------------------------------------------------------
-- Ranking choice ids are judged blank by private.blank_trimmed
--
-- WHAT IT ADDS. Nothing.
--
-- WHAT IT CHANGES. public.validate_question_choices() judges a ranking (preferenceOrder) question's choice id blank when private.blank_trimmed trims it to empty, so an id of blanks of any kind only is refused with the same message as before: the Unicode white-space characters and the byte order mark private.blank_trimmed names, not the locale-dependent class of the regular expression `\s`. The function keeps its signature, security, search_path and grants, and every other rule it applies.
--
-- WHAT IT LEAVES. Every table, trigger, policy and grant, and every other function. Ranking questions already stored are judged again by the new rule only on their next write.
--------------------------------------------------------------------------------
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
--   - each choice id must be a string that private.blank_trimmed does not trim to empty, so an id that is empty or holds only blanks of any kind is refused
--   - custom_data "minSelections" and "maxSelections" must each be absent, null or a whole number from 1 to the number of choices, and minSelections must not exceed maxSelections
--
-- For multipleChoiceCategorical also:
--   - custom_data "minSelections" must be absent, null or a whole number of at least 0, "maxSelections" absent, null or a whole number of at least 1, with no ceiling at the number of choices, and minSelections must not exceed maxSelections; checked on insert, when the type changes and when either bound changes, so a question stored with invalid bounds stays editable until its bounds are edited
--
-- Uses the is_valid_choice_id and private.blank_trimmed helpers from 011-validation-functions.sql.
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
