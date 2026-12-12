--------------------------------------------------------------------------------
-- Draft questions and question categories
--
-- WHAT IT ADDS. A `draft boolean NOT NULL DEFAULT false` column, last, on public.question_categories and public.questions: an editorial state, so every existing row and every writer that does not name the column stays published. private.question_category_is_draft(uuid), whether a category is a draft (true for an id no category holds), and private.question_is_draft(uuid, uuid), whether a question of a project is a draft or in a draft category (false for an id the project does not hold); both are SECURITY DEFINER with an empty search_path, and the API roles hold EXECUTE on them, as on every policy helper in `private`.
--
-- WHAT IT CHANGES. The four SELECT policies of the two tables are re-created with the same names: anon reads a category or question of an open project only when it is not a draft and, for a question, its category is not a draft; an authenticated caller reads such a row under the existing `project.read_structure` or open-project disjunction, and reads any row, drafts included, when it holds `project.edit_questions`. public.get_questions excludes draft categories, draft questions and every question of a draft category for every caller, with the same signature and grants. public.validate_answers_jsonb refuses a new or changed answer to a draft question, or to a question of a draft category, with SQLSTATE OV011 for every writer, asked before its own lookup; an unchanged stored answer is skipped and kept.
--
-- WHAT IT LEAVES. Every other table, column, policy, trigger, grant and function, the write policies of the two tables included.
--------------------------------------------------------------------------------

ALTER TABLE public.question_categories
ADD COLUMN draft boolean NOT NULL DEFAULT false;

ALTER TABLE public.questions
ADD COLUMN draft boolean NOT NULL DEFAULT false;

--------------------------------------------------------------------------------
-- question_category_is_draft: is this question category a draft?
--
-- The category term of the draft rule, called by the two question SELECT policies and by get_questions: a published question of a draft category is hidden like the category. SECURITY DEFINER so the answer does not depend on the caller's own row-level security on question_categories, which hides a draft category from the very callers the question policies must answer for.
--
-- Denies by default: an id no category holds answers true.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.question_category_is_draft (p_category_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT c.draft
      FROM public.question_categories c
      WHERE c.id = p_category_id
    ),
    true
  );
$$;

--------------------------------------------------------------------------------
-- question_is_draft: is this question of this project a draft, or in a draft category?
--
-- Called by validate_answers_jsonb before its own lookup, which runs under the writer's row-level security and finds no draft question for a writer who may not edit questions, so every writer meets the same refusal. SECURITY DEFINER for the same reason.
--
-- Answers false when the project holds no question with that id, so the trigger's own "not found" refusal stays the answer for an unknown id.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.question_is_draft (p_question_id uuid, p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.questions q
    WHERE q.id = p_question_id
      AND q.project_id = p_project_id
      AND (q.draft OR private.question_category_is_draft (q.category_id))
  );
$$;

GRANT
EXECUTE ON FUNCTION private.question_category_is_draft (uuid),
private.question_is_draft (uuid, uuid) TO anon,
authenticated,
service_role;

--------------------------------------------------------------------------------
-- get_questions RPC: returns question categories and questions in a single round trip
--
-- The return is a single jsonb value of the shape { "categories": [...], "questions": [...] }. It is jsonb rather than a table because the two result sets have different shapes, and because a jsonb return adds no column nullability for the generated types to misstate; the adapter validates the payload with zod.
--
-- p_project_id is REQUIRED and carries no DEFAULT, so a caller that omits it gets an undefined_function error rather than every project's questions.
--
-- Drafts are excluded for every caller: a draft category, a draft question and every question of a draft category (private.question_category_is_draft). The voter app viewed by a signed-in administrator therefore shows what anon sees; an editor reads draft rows from the tables directly, where the read policies admit `project.edit_questions`.
--
-- Filter semantics, on the three OPTIONAL axes and for both tables: NULL or empty means "applies to all", never "applies to none". A row is included when the parameter is NULL, when the row's column is NULL, when the column is an empty array, or when the column contains the parameter. Categories and questions are filtered independently, so a question narrower than its category is excluded on its own terms.
--
-- Note that question_categories.election_rounds and questions.election_rounds are JSONB arrays, unlike the scalar nominations.election_round that get_nominations filters; the two predicates are not interchangeable.
--
-- SECURITY INVOKER: the reads run with the caller's permissions, so the question_categories and questions RLS policies gate the caller rather than the function owner.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_questions (
  p_project_id uuid,
  p_election_id uuid DEFAULT NULL,
  p_constituency_id uuid DEFAULT NULL,
  p_election_round integer DEFAULT NULL
) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object(
    'categories',
    COALESCE(
      (
        SELECT jsonb_agg(to_jsonb(qc) ORDER BY qc.sort_order NULLS LAST, qc.id)
        FROM public.question_categories qc
        -- The project predicate is an unconditional equality rather than the `IS NULL OR` shape the other three filters use: there is no every-project case. It comes first so the project bound is found without reading past the three optional filters.
        WHERE qc.project_id = p_project_id
          AND NOT qc.draft
          AND (p_election_id IS NULL
               OR qc.election_ids IS NULL
               OR jsonb_array_length(qc.election_ids) = 0
               OR qc.election_ids @> to_jsonb(p_election_id::text))
          AND (p_constituency_id IS NULL
               OR qc.constituency_ids IS NULL
               OR jsonb_array_length(qc.constituency_ids) = 0
               OR qc.constituency_ids @> to_jsonb(p_constituency_id::text))
          AND (p_election_round IS NULL
               OR qc.election_rounds IS NULL
               OR jsonb_array_length(qc.election_rounds) = 0
               OR qc.election_rounds @> to_jsonb(p_election_round))
      ),
      '[]'::jsonb
    ),
    'questions',
    COALESCE(
      (
        SELECT jsonb_agg(to_jsonb(q) ORDER BY q.sort_order NULLS LAST, q.id)
        FROM public.questions q
        WHERE q.project_id = p_project_id
          AND NOT q.draft
          AND NOT private.question_category_is_draft (q.category_id)
          AND (p_election_id IS NULL
               OR q.election_ids IS NULL
               OR jsonb_array_length(q.election_ids) = 0
               OR q.election_ids @> to_jsonb(p_election_id::text))
          AND (p_constituency_id IS NULL
               OR q.constituency_ids IS NULL
               OR jsonb_array_length(q.constituency_ids) = 0
               OR q.constituency_ids @> to_jsonb(p_constituency_id::text))
          AND (p_election_round IS NULL
               OR q.election_rounds IS NULL
               OR jsonb_array_length(q.election_rounds) = 0
               OR q.election_rounds @> to_jsonb(p_election_round))
      ),
      '[]'::jsonb
    )
  );
$$;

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

DROP POLICY "anon_select_question_categories" ON public.question_categories;

DROP POLICY "authenticated_select_question_categories" ON public.question_categories;

-- Anon read: an open project's categories that are not drafts.
CREATE POLICY "anon_select_question_categories" ON public.question_categories FOR
SELECT
  TO anon USING (
    (
      SELECT
        project_open_for_voters (project_id)
    )
    AND NOT draft
  );

-- Authenticated read: a category that is not a draft, under the same two-term disjunction as the structure tables, repeated so the content tables cannot drift from them; or any category, a draft included, for a caller who may edit the project's questions. Every grant in the project holds `project.read_structure`, entity grants included, so the user_can term means "the caller holds some grant in this project"; `project_open_for_voters` is a SECURITY DEFINER helper because an inline lookup of `public.projects` is filtered by that table's own row-level security.
--
-- Both disjuncts of the published arm are load-bearing: without the public term a caller with no grant sees less than an anon caller in an open project, and without the user_can term a closed project goes dark to its own grantees. 22-content-policies.test.sql asserts each case (cells 3 and 4). A draft is an editorial state, not a second answer to "is this public": it is read only through the `project.edit_questions` arm, which no entity grant holds (78-question-drafts.test.sql). The column test comes first and the editor arm last, so a published row never pays for the editor call.
CREATE POLICY "authenticated_select_question_categories" ON public.question_categories FOR
SELECT
  TO authenticated USING (
    (
      NOT draft
      AND (
        (
          SELECT
            user_can ('project', project_id, 'project.read_structure')
        )
        OR (
          SELECT
            project_open_for_voters (project_id)
        )
      )
    )
    OR (
      SELECT
        user_can ('project', project_id, 'project.edit_questions')
    )
  );

DROP POLICY "anon_select_questions" ON public.questions;

DROP POLICY "authenticated_select_questions" ON public.questions;

-- Anon read: an open project's questions that are not drafts and whose category is not a draft. The category term asks private.question_category_is_draft, so it does not depend on the category table's own row-level security.
CREATE POLICY "anon_select_questions" ON public.questions FOR
SELECT
  TO anon USING (
    (
      SELECT
        project_open_for_voters (project_id)
    )
    AND NOT draft
    AND NOT (
      SELECT
        private.question_category_is_draft (category_id)
    )
  );

-- Authenticated read: the same shape as question_categories, with the category's draft state as a second draft term: a published question of a draft category is hidden like the category, and read only through the `project.edit_questions` arm. `get_questions` (505-question-rpcs.sql) is SECURITY INVOKER, so this policy and the category one gate the whole question surface of the voter and contestant apps, and a predicate one term too narrow renders no questions rather than raising an error.
CREATE POLICY "authenticated_select_questions" ON public.questions FOR
SELECT
  TO authenticated USING (
    (
      NOT draft
      AND NOT (
        SELECT
          private.question_category_is_draft (category_id)
      )
      AND (
        (
          SELECT
            user_can ('project', project_id, 'project.read_structure')
        )
        OR (
          SELECT
            project_open_for_voters (project_id)
        )
      )
    )
    OR (
      SELECT
        user_can ('project', project_id, 'project.edit_questions')
    )
  );
