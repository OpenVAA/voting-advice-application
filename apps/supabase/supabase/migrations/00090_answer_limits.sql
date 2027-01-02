--------------------------------------------------------------------------------
-- A new answer keeps within its question's limits
--
-- WHAT IT ADDS. The function private.answer_outside_limit, which names the limit an answer is outside: a number's range, a text's length, the length of a list of texts and the most choices.
--
-- WHAT IT CHANGES. validate_answers_jsonb refuses a new or changed answer outside a limit of its question with OV025, whoever writes it, the question's id and the limit's name in the detail. validate_answer_value refuses a ranking over its most choices with the same code, so its refusal is answered in the same form.
--
-- WHAT IT LEAVES. The answers already stored, and an answer with fewer texts or choices than the question asks for, which may be saved.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.answer_outside_limit (
  p_value jsonb,
  p_type public.question_type,
  p_custom_data jsonb
) RETURNS text LANGUAGE plpgsql IMMUTABLE
SET
  search_path = '' AS $$
DECLARE
  v_maxlength numeric;
BEGIN
  IF p_value IS NULL OR p_value = 'null'::jsonb THEN
    RETURN NULL;
  END IF;
  CASE p_type
    WHEN 'number' THEN
      IF jsonb_typeof(p_custom_data -> 'min') = 'number' AND (p_value #>> '{}')::numeric < (p_custom_data ->> 'min')::numeric THEN
        RETURN 'min';
      END IF;
      IF jsonb_typeof(p_custom_data -> 'max') = 'number' AND (p_value #>> '{}')::numeric > (p_custom_data ->> 'max')::numeric THEN
        RETURN 'max';
      END IF;
    WHEN 'text' THEN
      IF jsonb_typeof(p_custom_data -> 'maxlength') = 'number' THEN
        v_maxlength := (p_custom_data ->> 'maxlength')::numeric;
        IF EXISTS (
          SELECT 1
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(p_value) = 'object' THEN p_value ELSE jsonb_build_object('', p_value) END) AS t (locale, content)
          WHERE char_length(t.content) > v_maxlength
        ) THEN
          RETURN 'maxlength';
        END IF;
      END IF;
    WHEN 'multipleText' THEN
      IF jsonb_typeof(p_custom_data -> 'maxItems') = 'number' AND jsonb_array_length(p_value) > (p_custom_data ->> 'maxItems')::numeric THEN
        RETURN 'maxItems';
      END IF;
    WHEN 'multipleChoiceCategorical' THEN
      IF jsonb_typeof(p_custom_data -> 'maxSelections') = 'number'
         AND (SELECT count(DISTINCT e) FROM jsonb_array_elements(p_value) AS e) > (p_custom_data ->> 'maxSelections')::numeric THEN
        RETURN 'maxSelections';
      END IF;
    ELSE
      NULL;
  END CASE;
  RETURN NULL;
END;
$$;

-- Called as its caller by the answers trigger, which runs for every writer of an entity's answers.
GRANT
EXECUTE ON FUNCTION private.answer_outside_limit (jsonb, public.question_type, jsonb) TO anon,
authenticated,
service_role;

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
          RAISE EXCEPTION 'Ranking answer ranks more choices than the question allows'
            USING ERRCODE = 'OV025', DETAIL = 'maxSelections';
        END IF;
      END IF;
  END CASE;
END;
$$;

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
