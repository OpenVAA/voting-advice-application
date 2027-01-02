-- Question categories and questions
--
-- Includes two validation triggers: choice-type questions must have a valid choices array, and the entity type filter of a question and of a category must be null or an array of entity types.
-- Includes two guards on both tables: a question names a category of its own project (validate_question_category_project), and an update that names `updated_at` must name the stored one (enforce_row_version).
-- Includes the rule that a question applies within its category (private.list_outside, private.question_outside_category, enforce_question_within_category, enforce_category_holds_questions).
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
  -- Ascending display order, nulls last. A finite order key: a non-finite one would break order-key arithmetic and the readers that expect a JSON number.
  sort_order double precision CONSTRAINT question_categories_sort_order_finite CHECK (
    sort_order <> 'NaN'::double precision
    AND sort_order > '-Infinity'::double precision
    AND sort_order < 'Infinity'::double precision
  ),
  -- A free-text label that tells apart objects of the same kind.
  subtype text,
  -- A free-form JSON object, read by the frontend as `customData`.
  custom_data jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- `opinion` for questions used in matching, `info` for background questions.
  category_type public.category_type NOT NULL DEFAULT 'opinion',
  -- JSON array of the election ids (strings) the category applies to; null or empty means all.
  election_ids jsonb,
  -- JSON array of the election round numbers the category applies to; null or empty means all.
  election_rounds jsonb,
  -- JSON array of the constituency ids (strings) the category applies to; null or empty means all.
  constituency_ids jsonb,
  -- JSON array of the `entity_type` values whose entities answer the category's questions; null or empty means all.
  entity_type jsonb,
  -- The import key bulk_import matches rows by; unique per project and unchangeable once set (500-external-id.sql).
  external_id text,
  -- An editorial state: a draft category, and every question in it, is hidden from everyone who may not edit the project's questions (302-rls.sql), and get_questions excludes them for every caller. A draft hides the questions, not the answers already stored: they stay on the entity rows, which voters read whole, until the question is deleted or the answers are removed.
  draft boolean NOT NULL DEFAULT false
);

CREATE TRIGGER set_updated_at
BEFORE UPDATE ON public.question_categories FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at ();

-- Refuses an entity type filter that is not null or a JSON array of entity types, for every writer; the function is declared in 011-validation-functions.sql.
CREATE TRIGGER validate_entity_type_list
BEFORE INSERT OR UPDATE OF entity_type ON public.question_categories FOR EACH ROW
EXECUTE FUNCTION public.validate_entity_type_list ();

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

-- A write that names `updated_at` must name the stored one; the name sorts before `set_updated_at`, which then stores the new version.
CREATE TRIGGER enforce_row_version
BEFORE UPDATE OF updated_at ON public.question_categories FOR EACH ROW
EXECUTE FUNCTION public.enforce_row_version ();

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
  -- Ascending display order within its category, nulls last. A finite order key: a non-finite one would break order-key arithmetic and the readers that expect a JSON number.
  sort_order double precision CONSTRAINT questions_sort_order_finite CHECK (
    sort_order <> 'NaN'::double precision
    AND sort_order > '-Infinity'::double precision
    AND sort_order < 'Infinity'::double precision
  ),
  -- A free-text label that tells apart objects of the same kind.
  subtype text,
  -- A free-form JSON object, read by the frontend as `customData`; number questions keep their value range in `min` and `max` here, multiple-choice and ranking (preferenceOrder) questions the bounds on how many choices are selected or ranked in `minSelections` and `maxSelections`, and `allowOpen` here overrides the allow_open column.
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
  external_id text,
  -- An editorial state: a draft question is hidden from everyone who may not edit the project's questions (302-rls.sql), get_questions excludes it for every caller, and it takes no new answers (105-answers.sql). A draft hides the question, not the answers already stored: they stay on the entity rows, which voters read whole, until the question is deleted or the answers are removed.
  draft boolean NOT NULL DEFAULT false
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
-- For every one of them also:
--   - the choice ids must be unique, compared as JSON values the way an answer is matched to a choice (is_valid_choice_id), so the numbers 1 and 1.0 are one id; checked on insert and when the choices change, and for preferenceOrder on every write, so an edit that leaves the choices of another type untouched is not refused for them
--
-- For singleChoiceOrdinal also:
--   - the values the choices are matched by ("normalizableValue") rise or fall from each choice to the next, so that the order shown is the order of the scale; a choice without one is passed over. Checked on insert, when the type changes and when the choices change, so a question stored with another order stays editable until its choices are edited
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

  IF NEW.type = 'singleChoiceOrdinal'
     AND (TG_OP = 'INSERT' OR OLD.type IS DISTINCT FROM NEW.type OR OLD.choices IS DISTINCT FROM NEW.choices)
     AND (
       SELECT count(DISTINCT s.step) > 1 OR bool_or(s.step = 0)
       FROM (
         SELECT sign(v.value - lag(v.value) OVER (ORDER BY v.position)) AS step
         FROM (
           SELECT CASE WHEN jsonb_typeof(c.choice -> 'normalizableValue') = 'number' THEN (c.choice ->> 'normalizableValue')::numeric END AS value, c.position
           FROM jsonb_array_elements(NEW.choices) WITH ORDINALITY AS c (choice, position)
         ) AS v
         WHERE v.value IS NOT NULL
       ) AS s
     ) THEN
    RAISE EXCEPTION 'The values of an ordinal question''s choices must rise or fall from each choice to the next'
      USING ERRCODE = 'OV027';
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

CREATE TRIGGER validate_question_choices_before_insert_or_update
BEFORE INSERT OR UPDATE ON public.questions FOR EACH ROW
EXECUTE FUNCTION public.validate_question_choices ();

-- Refuses a question whose category is of another project.
CREATE TRIGGER validate_question_category_project
BEFORE INSERT OR UPDATE OF category_id,
project_id ON public.questions FOR EACH ROW
EXECUTE FUNCTION public.validate_question_category_project ();

-- A write that names `updated_at` must name the stored one; the name sorts before `set_updated_at`, which then stores the new version.
CREATE TRIGGER enforce_row_version
BEFORE UPDATE OF updated_at ON public.questions FOR EACH ROW
EXECUTE FUNCTION public.enforce_row_version ();

--------------------------------------------------------------------------------
-- A question applies within its category
--
-- A category's and a question's lists of elections, election rounds, constituencies and entity types each narrow where the question applies, and a question's list narrows its category's. private.list_outside says whether a list names something its outer list does not; a null or empty list names everything and is never outside, and nothing is outside a null or empty outer list. private.question_outside_category asks it of the four pairs of lists, and both triggers judge by its answer.
--
-- enforce_question_within_category refuses (OV028) a question whose list names something its category's does not. It is judged on insert and when the category or one of the four lists changes, so a question stored otherwise stays editable until then. Both functions are SECURITY DEFINER, so the rule holds whatever rows the writer may read.
--
-- enforce_category_holds_questions refuses (OV028) a change of a category's lists that would leave one of its questions naming something outside them. It looks only at the questions that were inside the lists before the change.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.list_outside (p_inner jsonb, p_outer jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(
    jsonb_typeof(p_inner) = 'array' AND jsonb_array_length(p_inner) > 0
    AND jsonb_typeof(p_outer) = 'array' AND jsonb_array_length(p_outer) > 0
    AND NOT (p_inner <@ p_outer),
    false
  );
$$;

CREATE OR REPLACE FUNCTION private.question_outside_category (
  p_question public.questions,
  p_category public.question_categories
) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT private.list_outside(p_question.election_ids, p_category.election_ids)
    OR private.list_outside(p_question.election_rounds, p_category.election_rounds)
    OR private.list_outside(p_question.constituency_ids, p_category.constituency_ids)
    OR private.list_outside(p_question.entity_type, p_category.entity_type);
$$;

CREATE OR REPLACE FUNCTION public.enforce_question_within_category () RETURNS TRIGGER SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_category public.question_categories%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.category_id = OLD.category_id
     AND NEW.election_ids IS NOT DISTINCT FROM OLD.election_ids
     AND NEW.election_rounds IS NOT DISTINCT FROM OLD.election_rounds
     AND NEW.constituency_ids IS NOT DISTINCT FROM OLD.constituency_ids
     AND NEW.entity_type IS NOT DISTINCT FROM OLD.entity_type THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_category FROM public.question_categories WHERE id = NEW.category_id;

  IF private.question_outside_category(NEW, v_category) THEN
    RAISE EXCEPTION 'A question applies only where its category does'
      USING ERRCODE = 'OV028';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Not an RPC: a trigger fires whatever EXECUTE its function carries.
REVOKE
EXECUTE ON FUNCTION public.enforce_question_within_category ()
FROM
  PUBLIC,
  anon,
  authenticated;

-- After the row triggers that judge each list by itself; its name sorts after `enforce_content_rule` (532-content-rules.sql), so that a list that is not one, or names what the project lacks, is refused as that.
CREATE TRIGGER enforce_question_within_category
AFTER INSERT OR UPDATE OF category_id,
election_ids,
election_rounds,
constituency_ids,
entity_type ON public.questions FOR EACH ROW
EXECUTE FUNCTION public.enforce_question_within_category ();

CREATE OR REPLACE FUNCTION public.enforce_category_holds_questions () RETURNS TRIGGER SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.questions q
    WHERE q.category_id = NEW.id
      AND NOT private.question_outside_category(q, OLD)
      AND private.question_outside_category(q, NEW)
  ) THEN
    RAISE EXCEPTION 'A question of the category applies outside the category''s new lists'
      USING ERRCODE = 'OV028';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Not an RPC: a trigger fires whatever EXECUTE its function carries.
REVOKE
EXECUTE ON FUNCTION public.enforce_category_holds_questions ()
FROM
  PUBLIC,
  anon,
  authenticated;

-- After the same triggers, by its name as above.
CREATE TRIGGER enforce_questions_within_category
AFTER UPDATE OF election_ids,
election_rounds,
constituency_ids,
entity_type ON public.question_categories FOR EACH ROW
EXECUTE FUNCTION public.enforce_category_holds_questions ();
