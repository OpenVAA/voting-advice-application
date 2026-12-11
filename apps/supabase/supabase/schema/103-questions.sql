-- Question categories and questions
--
-- Includes two validation triggers: choice-type questions must have a valid choices array, and the entity type filter of a question and of a category must be null or an array of entity types.
CREATE TABLE public.question_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  -- Localized string `{ "<locale>": string }`.
  name jsonb,
  -- Localized string `{ "<locale>": string }`: the abbreviated name.
  short_name jsonb,
  -- Localized string `{ "<locale>": string }`: a longer description.
  info jsonb,
  -- `Colors` from @openvaa/data: `{ normal, dark? }`, colour strings for the default and dark themes.
  color jsonb,
  -- `StoredImage` from @openvaa/app-shared: storage paths in the public-assets bucket, not URLs.
  image jsonb,
  -- Ascending display order, nulls last.
  sort_order integer,
  -- A free-text label that tells apart objects of the same kind.
  subtype text,
  -- A free-form JSON object, read by the frontend as `customData`.
  custom_data jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- `opinion` for questions used in matching, `info` for background questions, `default` when unspecified.
  category_type public.category_type DEFAULT 'opinion',
  -- JSON array of the election ids (strings) the category applies to; null or empty means all.
  election_ids jsonb,
  -- JSON array of the election round numbers the category applies to; null or empty means all.
  election_rounds jsonb,
  -- JSON array of the constituency ids (strings) the category applies to; null or empty means all.
  constituency_ids jsonb,
  -- JSON array of the `entity_type` values whose entities answer the category's questions; null or empty means all.
  entity_type jsonb,
  -- The import key bulk_import matches rows by; unique per project and unchangeable once set (500-external-id.sql).
  external_id text
);

CREATE TRIGGER set_updated_at
BEFORE UPDATE ON public.question_categories FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at ();

-- Refuses an entity type filter that is not null or a JSON array of entity types, for every writer; the function is declared in 011-validation-functions.sql.
CREATE TRIGGER validate_entity_type_list
BEFORE INSERT OR UPDATE OF entity_type ON public.question_categories FOR EACH ROW
EXECUTE FUNCTION public.validate_entity_type_list ();

CREATE TABLE public.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  -- Localized string `{ "<locale>": string }`.
  name jsonb,
  -- Localized string `{ "<locale>": string }`: the abbreviated name.
  short_name jsonb,
  -- Localized string `{ "<locale>": string }`: a longer description.
  info jsonb,
  -- `Colors` from @openvaa/data: `{ normal, dark? }`, colour strings for the default and dark themes.
  color jsonb,
  -- `StoredImage` from @openvaa/app-shared: storage paths in the public-assets bucket, not URLs.
  image jsonb,
  -- Ascending display order, nulls last.
  sort_order integer,
  -- A free-text label that tells apart objects of the same kind.
  subtype text,
  -- A free-form JSON object, read by the frontend as `customData`; number and ranking (preferenceOrder) questions keep `min` and `max` here, and `allowOpen` here overrides the allow_open column.
  custom_data jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- The answer type, which decides the shape of an answer value and whether `choices` is required.
  type public.question_type NOT NULL,
  category_id uuid NOT NULL REFERENCES public.question_categories (id),
  -- JSON array of `LocalizedChoice` objects from @openvaa/app-shared, `{ id, label, normalizableValue? }` with a localized label; at least two for the choice types (validate_question_choices).
  choices jsonb,
  -- A free-form JSON object of settings for the question type; no stored schema validates it.
  settings jsonb,
  -- JSON array of the election ids (strings) the question applies to, within its category's list; null or empty means all.
  election_ids jsonb,
  -- JSON array of the election round numbers the question applies to, within its category's list; null or empty means all.
  election_rounds jsonb,
  -- JSON array of the constituency ids (strings) the question applies to, within its category's list; null or empty means all.
  constituency_ids jsonb,
  -- JSON array of the `entity_type` values whose entities answer the question, within its category's list; null or empty means all.
  entity_type jsonb,
  -- Whether an answer may carry an open-text explanation in `info`.
  allow_open boolean DEFAULT true,
  -- Whether an answer is required; the database does not enforce it.
  required boolean DEFAULT true,
  -- The import key bulk_import matches rows by; unique per project and unchangeable once set (500-external-id.sql).
  external_id text
);

CREATE TRIGGER set_updated_at
BEFORE UPDATE ON public.questions FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at ();

-- Refuses an entity type filter that is not null or a JSON array of entity types, for every writer; the function is declared in 011-validation-functions.sql.
CREATE TRIGGER validate_entity_type_list
BEFORE INSERT OR UPDATE OF entity_type ON public.questions FOR EACH ROW
EXECUTE FUNCTION public.validate_entity_type_list ();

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

CREATE TRIGGER validate_question_choices_before_insert_or_update
BEFORE INSERT OR UPDATE ON public.questions FOR EACH ROW
EXECUTE FUNCTION public.validate_question_choices ();
