--------------------------------------------------------------------------------
-- Draft questions and question categories
--
-- WHAT IT ADDS. A `draft boolean NOT NULL DEFAULT false` column, last, on public.question_categories and public.questions: an editorial state, so every existing row and every writer that does not name the column stays published. private.question_category_is_draft(uuid), whether a category is a draft (true for an id no category holds), and private.question_is_draft(uuid, uuid), whether a question of a project is a draft or in a draft category (false for an id the project does not hold); both are SECURITY DEFINER with an empty search_path, and the API roles hold EXECUTE on them, as on every policy helper in `private`. private.question_hidden_as_draft(boolean, uuid), the draft rule stated once (a question is hidden when it is a draft or its category is), not SECURITY DEFINER, EXECUTE for the API roles.
--
-- WHAT IT CHANGES. The four SELECT policies of the two tables are re-created with the same names: anon reads a category or question of an open project only when it is not a draft and, for a question, its category is not a draft; an authenticated caller reads such a row under the existing `project.read_structure` or open-project disjunction, and reads any row, drafts included, when it holds `project.edit_questions`. public.validate_answers_jsonb refuses a new or changed answer to a draft question, or to a question of a draft category, with SQLSTATE OV011 for every writer, asked before its own lookup; an unchanged stored answer is skipped and kept. public.storage_path_is_public answers false for the objects of a draft category, a draft question and a question of a draft category, and public.storage_path_can asks `project.edit_questions` for a read of them, so storage gives the same answer as the tables; both keep their signatures, SECURITY DEFINER, search_path and grants.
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
-- The category term of the draft rule, asked by private.question_hidden_as_draft: a published question of a draft category is hidden like the category. SECURITY DEFINER so the answer does not depend on the caller's own row-level security on question_categories, which hides a draft category from the very callers the question policies must answer for.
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
-- question_hidden_as_draft: is a question hidden as a draft?
--
-- The draft rule, stated once: a question is hidden when it is a draft or its category is (private.question_category_is_draft). The two question SELECT policies, get_questions, private.question_is_draft and storage_path_is_public ask it with the question's own `draft` and `category_id`.
--
-- Reads no table itself, so it is not SECURITY DEFINER.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.question_hidden_as_draft (p_draft boolean, p_category_id uuid) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT p_draft OR private.question_category_is_draft (p_category_id);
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
      AND private.question_hidden_as_draft (q.draft, q.category_id)
  );
$$;

GRANT
EXECUTE ON FUNCTION private.question_category_is_draft (uuid),
private.question_hidden_as_draft (boolean, uuid),
private.question_is_draft (uuid, uuid) TO anon,
authenticated,
service_role;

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
-- Depends on: 011-validation-functions.sql (validate_answer_value, private.multiple_choice_selection_fits, the private schema), 102-entities.sql, 103-questions.sql
--------------------------------------------------------------------------------
-- JSONB answer validation trigger function (smart: validates only changed keys)
--
-- - On INSERT: validates every key.
-- - On UPDATE: validates only new or modified keys.
-- - Returns early when the answers column is unchanged or empty.
-- - Refuses an answer to a draft question, or to a question of a draft category, with OV011 for every writer (private.question_is_draft, asked before the lookup, which runs under the writer's row-level security); an unchanged stored answer to one is skipped and kept. A draft hides the question, not the answers already stored: they stay on the entity rows, which voters read whole, until the question is deleted or the answers are removed.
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
-- Both disjuncts of the published arm are load-bearing: without the public term a caller with no grant sees less than an anon caller in an open project, and without the user_can term a closed project goes dark to its own grantees. 22-content-policies.test.sql asserts each case (cells 3 and 4). A draft is an editorial state, not a second answer to "is this public": it is read only through the `project.edit_questions` arm, which no entity grant holds (80-question-drafts.test.sql). The column test comes first and the editor arm last, so a published row never pays for the editor call.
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

-- Anon read: an open project's questions that are not hidden as drafts, themselves or through their category. private.question_hidden_as_draft states the draft rule and asks private.question_category_is_draft, so it does not depend on the category table's own row-level security.
CREATE POLICY "anon_select_questions" ON public.questions FOR
SELECT
  TO anon USING (
    (
      SELECT
        project_open_for_voters (project_id)
    )
    AND NOT private.question_hidden_as_draft (draft, category_id)
  );

-- Authenticated read: the same shape as question_categories, with the draft rule (private.question_hidden_as_draft) as its draft term: a published question of a draft category is hidden like the category, and read only through the `project.edit_questions` arm. `get_questions` (505-question-rpcs.sql) is SECURITY INVOKER, so this policy and the category one gate the whole question surface of the voter and contestant apps, and a predicate one term too narrow renders no questions rather than raising an error.
CREATE POLICY "authenticated_select_questions" ON public.questions FOR
SELECT
  TO authenticated USING (
    (
      NOT private.question_hidden_as_draft (draft, category_id)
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

--------------------------------------------------------------------------------
-- storage_path_can: may this caller do this verb to this path, at this scope?
--
-- The storage layer's whole authority decision, delegated to `user_can` (301-auth-functions.sql) with the path's scope and id, and at entity scope with the entity type the type segment names. Fourteen of the fifteen policies on storage.objects call it and carry no predicate of their own; the anon read routes through storage_path_is_public instead, for the reason stated there.
--
-- The mapping describes the storage layout. For each of the eleven values the type segment can take (the ten tables carrying `cleanup_entity_storage_files`, whose path prefix is TG_TABLE_NAME, plus `project` for the project-level path), it names the permission that table's own policies ask, and `user_can` answers it. The role x permission matrix lives only in `grant_role_permissions`. An unrecognised segment denies.
--
-- The verb is an argument the body branches on, so read and write are separate questions. 20-storage-authority.test.sql asserts two read-but-not-write cases: an entity grantee reads another entity's publicly visible asset but may not write it, and a holder of `project.read_structure` without `project.edit_structure` reads an election's asset but may not write it.
--
-- Every segment is caller-controlled text, because the caller chooses `storage.objects.name`. So the id arguments are `text` and are cast only inside this function, whose exception arm denies. A policy casting segment [3] to uuid would raise on the project-level path, whose segment [3] is not a uuid, and abort the caller's whole statement instead of hiding one row.
--
-- The row must exist in the table the type segment names, and its own project must be the project the path claims. Without the lookup, a path could claim one entity type while carrying another type's id, and a project-scope caller could write into a path that names their project but carries another project's entity id.
--
-- An entity-scope write is refused while the project's contestant editing is `locked` (the app setting `access.contestantEditing`, read as `private.project_contestant_editing` reads it); a project-scope write is not, so a project editor and a project admin still store files while contestant editing is locked. A read is not affected.
--
-- SECURITY DEFINER with an empty search_path, so the type/id lookup reads the table itself rather than the rows the caller's row-level security admits; the authority answer still comes from `user_can`, which reads the caller's own rows of public.grants. `%I` quotes a table name the CASE has already restricted to ten literals, so the dynamic name is not caller-controlled.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.storage_path_can (
  p_scope public.grant_scope_type,
  p_project text,
  p_type text,
  p_id text,
  p_verb public.storage_verb
) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_permission public.grant_permission;
  v_project_id uuid;
  v_entity_id uuid;
  v_row_project uuid;
  v_entity_type public.entity_type;
BEGIN
  IF p_scope IS NULL OR p_type IS NULL OR p_verb IS NULL THEN
    RETURN false;
  END IF;

  -- The mapping. Each arm's two permissions are the ones that segment's own table policies ask: the four entity tables ask entity.read_answers / entity.edit_answers at entity scope and project.read_entities / project.edit_entities at project scope; elections, constituencies and constituency_groups ask project.read_structure / project.edit_structure; questions and question_categories ask project.read_structure / project.edit_questions, and project.edit_questions for a read of a draft; nominations ask project.read_entities / project.edit_nominations; and the project-level path is app_settings' own pair, project.read_structure / project.edit_app_settings.
  IF p_scope = 'entity' THEN
    -- Only the four entity tables have an entity-scope answer. The other seven segments are reachable at project scope only, so here they fall through and deny.
    v_permission := CASE
      WHEN p_type IN ('candidates', 'organizations', 'factions', 'alliances') THEN
        (CASE p_verb WHEN 'read' THEN 'entity.read_answers' ELSE 'entity.edit_answers' END)
      ELSE NULL
    END::public.grant_permission;
    v_entity_type := CASE p_type
      WHEN 'candidates' THEN 'candidate'
      WHEN 'organizations' THEN 'organization'
      WHEN 'factions' THEN 'faction'
      WHEN 'alliances' THEN 'alliance'
    END::public.entity_type;
  ELSIF p_scope = 'project' THEN
    v_permission := CASE
      WHEN p_type IN ('candidates', 'organizations', 'factions', 'alliances') THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_entities' ELSE 'project.edit_entities' END)
      WHEN p_type IN ('elections', 'constituencies', 'constituency_groups') THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_structure' ELSE 'project.edit_structure' END)
      WHEN p_type IN ('questions', 'question_categories') THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_structure' ELSE 'project.edit_questions' END)
      WHEN p_type = 'nominations' THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_entities' ELSE 'project.edit_nominations' END)
      WHEN p_type = 'project' THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_structure' ELSE 'project.edit_app_settings' END)
      ELSE NULL
    END::public.grant_permission;
  ELSE
    -- account and global are not scopes a path names. A grant held at either still counts, because user_can asked at project or entity scope reaches down from the scopes above.
    RETURN false;
  END IF;

  -- The fall-through: an unrecognised type segment denies.
  IF v_permission IS NULL THEN
    RETURN false;
  END IF;

  v_project_id := p_project::uuid;

  -- The project-level path names no row, so there is nothing to pair it against.
  IF p_scope = 'project' AND p_type = 'project' THEN
    RETURN public.user_can('project', v_project_id, v_permission);
  END IF;

  v_entity_id := p_id::uuid;

  EXECUTE format('SELECT project_id FROM public.%I WHERE id = $1', p_type)
  INTO v_row_project
  USING v_entity_id;

  -- No row in the table the segment names: the type/id pairing refusal.
  IF v_row_project IS NULL THEN
    RETURN false;
  END IF;

  -- The row exists but lives in another project: the path-forgery refusal.
  IF v_row_project <> v_project_id THEN
    RETURN false;
  END IF;

  IF p_scope = 'entity' THEN
    -- Contestant editing: an entity-scope write is refused while it is `locked` in the project. The setting is read through the invoker helper `private.contestant_editing_in` rather than `private.project_contestant_editing`, so no second definer call is nested in this one.
    IF p_verb = 'write' AND EXISTS (
      SELECT 1
      FROM public.app_settings s
      WHERE s.project_id = v_project_id
        AND private.contestant_editing_in(s.settings) = 'locked'
    ) THEN
      RETURN false;
    END IF;

    RETURN public.user_can('entity', v_entity_id, v_permission, v_entity_type);
  END IF;

  -- A draft category, a draft question and a question of a draft category are read, as their tables read them, under `project.edit_questions` alone. The draft states are read here rather than through private.question_category_is_draft, so no second definer call is nested in this one.
  IF p_verb = 'read'
     AND (
       (p_type = 'question_categories' AND EXISTS (
         SELECT 1 FROM public.question_categories c WHERE c.id = v_entity_id AND c.draft
       ))
       OR (p_type = 'questions' AND EXISTS (
         SELECT 1
         FROM public.questions q
         LEFT JOIN public.question_categories c ON c.id = q.category_id
         WHERE q.id = v_entity_id
           AND (q.draft OR COALESCE(c.draft, true))
       ))
     ) THEN
    v_permission := 'project.edit_questions';
  END IF;

  RETURN public.user_can('project', v_project_id, v_permission);
EXCEPTION
  WHEN OTHERS THEN
    RETURN false;
END;
$$;

--------------------------------------------------------------------------------
-- storage_path_is_public: is the object at this path readable by the anonymous caller?
--
-- The public visibility rule, asked of a path instead of a row. Each branch restates, over path segments, the anon SELECT policy of the table its segment names, composed from 301-auth-functions.sql's helpers `project_open_for_voters`, `entity_has_confirmed_nomination` and `nomination_entities_confirmed`. It adds no rule of its own, so storage gives the same answer as the tables.
--
-- Not `user_can`: it denies a caller whose JWT carries no `grants` key, which is every anon caller, so an anon policy built on it would deny everything and the public application would render blank. The anon policy therefore asks about visibility, and the other fourteen ask about authority.
--
-- The project-level path is anon-readable only while the project is open for voters, like every other path. 20-storage-authority.test.sql asserts both directions.
--
-- An anon list request pays for this function on every object it reads. That cost is accepted because `public-assets` is a public bucket: Storage serves its downloads (`/object/public/...`, which the voter app uses, and `/object/authenticated/...`) without evaluating `storage.objects` RLS, only an anon `list` consults it, and no application code lists `public-assets` as anon. If the bucket is made private, every download becomes a policy evaluation, and the cost must be measured before that change ships.
--
-- The same hardening, and the same deny on a missing row or a raised error, as storage_path_can.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.storage_path_is_public (p_project text, p_type text, p_id text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_project_id uuid;
  v_entity_id uuid;
  v_row_visible boolean;
BEGIN
  IF p_type IS NULL THEN
    RETURN false;
  END IF;

  v_project_id := p_project::uuid;

  -- The conjunct every branch carries, and the only one the project-level path has.
  IF NOT public.project_open_for_voters(v_project_id) THEN
    RETURN false;
  END IF;

  IF p_type = 'project' THEN
    RETURN true;
  END IF;

  v_entity_id := p_id::uuid;

  -- The three project-structure tables: their anon policies carry the project conjunct and nothing else, so the row need only exist in this project.
  IF p_type IN ('elections', 'constituencies', 'constituency_groups') THEN
    EXECUTE format('SELECT true FROM public.%I WHERE id = $1 AND project_id = $2', p_type)
    INTO v_row_visible
    USING v_entity_id, v_project_id;
    RETURN COALESCE(v_row_visible, false);
  END IF;

  -- questions and question_categories: their anon policies add the draft rule (private.question_hidden_as_draft), so a draft category, a draft question and a question of a draft category are not public.
  IF p_type = 'questions' THEN
    SELECT NOT private.question_hidden_as_draft(q.draft, q.category_id)
    INTO v_row_visible
    FROM public.questions q
    WHERE q.id = v_entity_id AND q.project_id = v_project_id;
    RETURN COALESCE(v_row_visible, false);
  END IF;

  IF p_type = 'question_categories' THEN
    SELECT NOT c.draft
    INTO v_row_visible
    FROM public.question_categories c
    WHERE c.id = v_entity_id AND c.project_id = v_project_id;
    RETURN COALESCE(v_row_visible, false);
  END IF;

  -- nominations: anon_select_nominations' own three conjuncts.
  IF p_type = 'nominations' THEN
    SELECT n.confirmed AND private.nomination_entities_confirmed(n.id)
    INTO v_row_visible
    FROM public.nominations n
    WHERE n.id = v_entity_id AND n.project_id = v_project_id;
    RETURN COALESCE(v_row_visible, false);
  END IF;

  -- The four entity tables: the entity's own confirmation flag and a confirming nomination in this project.
  IF p_type IN ('candidates', 'organizations', 'factions', 'alliances') THEN
    EXECUTE format('SELECT e.confirmed FROM public.%I e WHERE e.id = $1 AND e.project_id = $2', p_type)
    INTO v_row_visible
    USING v_entity_id, v_project_id;

    IF NOT COALESCE(v_row_visible, false) THEN
      RETURN false;
    END IF;

    RETURN private.entity_has_confirmed_nomination(
      (CASE p_type
        WHEN 'candidates' THEN 'candidate'
        WHEN 'organizations' THEN 'organization'
        WHEN 'factions' THEN 'faction'
        ELSE 'alliance'
      END)::public.entity_type,
      v_entity_id,
      v_project_id
    );
  END IF;

  RETURN false;
EXCEPTION
  WHEN OTHERS THEN
    RETURN false;
END;
$$;
