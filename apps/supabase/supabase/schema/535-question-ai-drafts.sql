-- AI drafts: the texts a language model wrote for a question, kept apart until an administrator approves them
--
-- The lists `arguments`, `infoSections` and `terms` of a question's custom data are published as stored: every reader of public.questions and of get_questions gets them. A text a language model wrote is therefore not stored there until an administrator has approved it. It waits in private.question_ai_drafts, which no API role reads.
--
-- - private.question_ai_drafts - the drafts of each question
-- - private.is_ai_draft() - whether a list item carries a language model's mark without an approval
-- - validate_question_ai_lists on public.questions - no writer stores an unapproved text in the published lists
-- - private.store_question_ai_drafts() - stores the drafts of one question in one locale
-- - save_question_ai_drafts() - a language-model job stores them as a whole new set
-- - list_question_ai_drafts() - the drafts of a project, for the review
-- - resolve_question_ai_drafts() - an administrator approves or discards the drafts of one list of a question in one locale
-- - private.split_program_ai_drafts(), private.save_program_ai_drafts() - the texts a connected program's import adds become drafts
--
-- Depends on:
-- - 100-tenancy.sql (public.projects), 103-questions.sql (public.questions)
-- - 115-connected-programs.sql (private.current_program)
-- - 301-auth-functions.sql (public.user_can)
-- - 533-program-changes.sql (private.ai_written_list_items; private.make_program_change calls the two program functions)
--
-- The file sorts after 301-auth-functions.sql, so the blanket EXECUTE grant on the `private` schema there does not reach a private function defined here: each function's REVOKE names the roles it is taken from.
--------------------------------------------------------------------------------
-- private.question_ai_drafts: the drafts of each question
--
-- One row for a question that has drafts. `drafts` has the shape of the three lists in a question's custom data, `{"<list>": {"<locale>": [<item>, …]}}`, with only the lists and locales that hold a draft; each item is an object whose `ai` mark has `approved` false. The mark of a text a connected program's import added also has `added` true: its approval adds the drafts to the language model's texts the question publishes, where the approval of drafts without it replaces those texts. `updated_at` is the row's version: the review names the one it read, so that it does not approve drafts that were replaced since. A row goes with its question and with its project.
--
-- No API role reads or writes it: row-level security is enabled with no policy and every privilege is revoked. The functions below do, for a caller who holds `project.edit_questions` on the question's project.
--------------------------------------------------------------------------------
CREATE TABLE private.question_ai_drafts (
  question_id uuid PRIMARY KEY REFERENCES public.questions (id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  drafts jsonb NOT NULL CONSTRAINT question_ai_drafts_drafts_check CHECK (jsonb_typeof(drafts) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX idx_question_ai_drafts_project_id ON private.question_ai_drafts (project_id);

ALTER TABLE private.question_ai_drafts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.question_ai_drafts
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- private.is_ai_draft: does this list item carry a language model's mark without an approval?
--
-- True for an item whose `ai` member is present and not a JSON null, unless it is an object whose `approved` is the JSON boolean true. A mark that is no object so counts as unapproved. It is the rule `isAiDraft` of the application states for the same items.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.is_ai_draft (p_item jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(p_item -> 'ai' <> 'null'::jsonb, false)
    AND (p_item -> 'ai' -> 'approved') IS DISTINCT FROM 'true'::jsonb;
$$;

--------------------------------------------------------------------------------
-- private.validate_question_ai_lists: BEFORE INSERT OR UPDATE trigger on public.questions
--
-- Refuses, for every writer, a question whose lists `arguments`, `infoSections` or `terms` hold an unapproved text of a language model (private.is_ai_draft): SQLSTATE 22023. Such a text is stored with public.save_question_ai_drafts and reaches the lists only through public.resolve_question_ai_drafts, so what the table holds can be published as it is.
--
-- SECURITY DEFINER so that every role that writes a question can run the two helpers it asks, which read no table.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.validate_question_ai_lists () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM private.ai_written_list_items(NEW.custom_data) AS i
    WHERE private.is_ai_draft(i.item)
  ) THEN
    RAISE EXCEPTION 'A text of a language model that is not approved is stored as a draft (save_question_ai_drafts), not in the question''s custom data' USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_question_ai_lists
BEFORE INSERT OR UPDATE OF custom_data ON public.questions FOR EACH ROW
EXECUTE FUNCTION private.validate_question_ai_lists ();

--------------------------------------------------------------------------------
-- private.store_question_ai_drafts: store the drafts of one question in one locale
--
-- p_drafts is `{"<list>": [<item>, …]}` with one key or more of `arguments`, `infoSections` and `terms`. Each list given replaces the question's earlier drafts of that list in p_locale; an empty array removes them. The drafts of the other lists and locales, and everything the question publishes, stay as they are, so voters keep the approved texts until the new ones are approved. Each item is stored with `approved` false in its `ai` mark, whatever it says, and with an empty mark when it has none. The mark's `added` is p_added alone, true or absent, whatever the item says.
--
-- The caller must hold `project.edit_questions` on the question's project. public.save_question_ai_drafts calls it for the language-model jobs, and private.save_program_ai_drafts for a connected program. The refusals name the public function, the one a caller of the API meets.
--
-- Refusals: 22023 when an argument is NULL, p_locale is blank, p_drafts is not an object, names another key, or holds a list that is not an array of objects; 42501 when the caller may not edit the project's questions, or the question does not exist.
--
-- SECURITY DEFINER because the table is closed to every API role.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.store_question_ai_drafts (
  p_question_id uuid,
  p_locale text,
  p_drafts jsonb,
  p_added boolean
) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_project uuid;
  v_drafts jsonb;
  v_list text;
  v_items jsonb;
BEGIN
  IF p_question_id IS NULL OR p_locale IS NULL OR btrim(p_locale) = '' OR p_drafts IS NULL OR jsonb_typeof(p_drafts) <> 'object' THEN
    RAISE EXCEPTION 'save_question_ai_drafts: a question, a locale and an object of lists must be stated' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_each(p_drafts) AS d (list, items)
    WHERE d.list NOT IN ('arguments', 'infoSections', 'terms')
      OR jsonb_typeof(d.items) <> 'array'
      OR EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(d.items) = 'array' THEN d.items ELSE '[]'::jsonb END) AS i (item) WHERE jsonb_typeof(i.item) <> 'object')
  ) THEN
    RAISE EXCEPTION 'save_question_ai_drafts: each list must be `arguments`, `infoSections` or `terms`, and an array of objects' USING ERRCODE = '22023';
  END IF;

  SELECT q.project_id INTO v_project FROM public.questions q WHERE q.id = p_question_id FOR KEY SHARE;

  IF v_project IS NULL OR NOT COALESCE(public.user_can('project', v_project, 'project.edit_questions'), false) THEN
    RAISE EXCEPTION 'save_question_ai_drafts: not allowed' USING ERRCODE = '42501';
  END IF;

  SELECT d.drafts INTO v_drafts FROM private.question_ai_drafts d WHERE d.question_id = p_question_id FOR UPDATE;
  v_drafts := COALESCE(v_drafts, '{}'::jsonb);

  FOR v_list, v_items IN SELECT d.list, d.items FROM jsonb_each(p_drafts) AS d (list, items)
  LOOP
    SELECT COALESCE(
      jsonb_agg(
        i.item || jsonb_build_object(
          'ai',
          CASE WHEN jsonb_typeof(i.item -> 'ai') = 'object' THEN (i.item -> 'ai') - 'added' ELSE '{}'::jsonb END
          || CASE WHEN p_added THEN '{"approved": false, "added": true}'::jsonb ELSE '{"approved": false}'::jsonb END
        )
        ORDER BY i.position
      ),
      '[]'::jsonb
    )
    INTO v_items
    FROM jsonb_array_elements(v_items) WITH ORDINALITY AS i (item, position);

    v_drafts := private.with_ai_drafts(v_drafts, v_list, p_locale, v_items);
  END LOOP;

  IF v_drafts = '{}'::jsonb THEN
    DELETE FROM private.question_ai_drafts d WHERE d.question_id = p_question_id;
  ELSE
    INSERT INTO private.question_ai_drafts (question_id, project_id, drafts)
    VALUES (p_question_id, v_project, v_drafts)
    ON CONFLICT (question_id) DO UPDATE SET drafts = EXCLUDED.drafts, updated_at = clock_timestamp();
  END IF;
END;
$$;

--------------------------------------------------------------------------------
-- save_question_ai_drafts: store the drafts of one question in one locale, as a whole new set
--
-- private.store_question_ai_drafts without the `added` mark, with its arguments, permission and refusals: what a language-model job of the Admin App calls, with the token of the administrator who started it. No argument of it sets the mark, and one in an item is dropped, so a caller of the API stores only drafts whose approval replaces the language model's earlier texts.
--
-- SECURITY INVOKER: the function it calls asks the permission and writes the table.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.save_question_ai_drafts (p_question_id uuid, p_locale text, p_drafts jsonb) RETURNS void LANGUAGE sql VOLATILE
SET
  search_path = '' AS $$
  SELECT private.store_question_ai_drafts(p_question_id, p_locale, p_drafts, false);
$$;

--------------------------------------------------------------------------------
-- private.with_ai_drafts: a question's drafts with one list of one locale replaced
--
-- p_drafts with p_items as its p_list in p_locale. An empty p_items removes the locale, and a list left with no locale is removed too, so the stored object names only what holds a draft.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.with_ai_drafts (
  p_drafts jsonb,
  p_list text,
  p_locale text,
  p_items jsonb
) RETURNS jsonb LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN l.locales = '{}'::jsonb THEN p_drafts - p_list
    ELSE p_drafts || jsonb_build_object(p_list, l.locales)
  END
  FROM (
    SELECT CASE
      WHEN p_items = '[]'::jsonb THEN COALESCE(p_drafts -> p_list, '{}'::jsonb) - p_locale
      ELSE COALESCE(p_drafts -> p_list, '{}'::jsonb) || jsonb_build_object(p_locale, p_items)
    END AS locales
  ) AS l;
$$;

--------------------------------------------------------------------------------
-- list_question_ai_drafts: the drafts of a project, for the review
--
-- A jsonb array with one entry for each question of p_project_id that has drafts, in the order get_questions gives the questions: `{"question_id", "question_name", "version", "drafts"}`. `question_name` is the question's stored name, an object by locale; `version` is the drafts' `updated_at`, which public.resolve_question_ai_drafts takes back; `drafts` is as stored, `{"<list>": {"<locale>": [<item>, …]}}`. A project without drafts answers `[]`.
--
-- Refusals: 42501 when the caller does not hold `project.edit_questions` on p_project_id, a project that does not exist included.
--
-- SECURITY DEFINER because the table is closed to every API role.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.list_question_ai_drafts (p_project_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_questions'), false) THEN
    RAISE EXCEPTION 'list_question_ai_drafts: not allowed' USING ERRCODE = '42501';
  END IF;

  RETURN (
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'question_id', q.id,
          'question_name', q.name,
          'version', d.updated_at,
          'drafts', d.drafts
        )
        ORDER BY qc.sort_order NULLS LAST, qc.id, q.sort_order NULLS LAST, q.id
      ),
      '[]'::jsonb
    )
    FROM private.question_ai_drafts d
    JOIN public.questions q ON q.id = d.question_id
    LEFT JOIN public.question_categories qc ON qc.id = q.category_id
    WHERE d.project_id = p_project_id
  );
END;
$$;

--------------------------------------------------------------------------------
-- resolve_question_ai_drafts: approve or discard the drafts of one list of a question in one locale
--
-- p_decision is `approve` or `discard`. Discarding removes the drafts and changes nothing the question publishes. Approving publishes them, after the items the question's `custom_data.<p_list>.<p_locale>` keeps, with `approved` true and without `added`. Which items it keeps depends on the drafts. Drafts without `added` in their mark are a whole new set, as a language-model job of the Admin App stores: only the items a person wrote, those without an `ai` mark, are kept, so the texts a language model wrote earlier are replaced and not added to. Drafts with `added`, the texts a connected program's import added, are published beside everything the question holds when the approval is made, so a text removed since the import stays removed. A list stored without locales, as a bare array, becomes an object holding the one locale, with the array's items kept by the same rule. The question's version changes with the approval.
--
-- p_expected_version is the `version` public.list_question_ai_drafts answered.
--
-- Refusals, asked in this order: 22023 when an argument is NULL, p_list is none of the three lists or p_decision neither word; 42501 when the caller is a connected program, may not edit the project's questions, or the question does not exist; OV007 when the question's drafts are not at p_expected_version, or hold none of p_list in p_locale: the review was made on a stale read.
--
-- SECURITY DEFINER because the table is closed to every API role. The write to public.questions is made as the owner, after the same permission the table's update policy asks.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolve_question_ai_drafts (
  p_question_id uuid,
  p_locale text,
  p_list text,
  p_decision text,
  p_expected_version timestamptz
) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_project uuid;
  v_custom_data jsonb;
  v_row private.question_ai_drafts;
  v_items jsonb;
  v_adds boolean;
  v_drafts jsonb;
BEGIN
  IF p_question_id IS NULL OR p_locale IS NULL OR p_expected_version IS NULL
     OR p_list IS NULL OR p_list NOT IN ('arguments', 'infoSections', 'terms')
     OR p_decision IS NULL OR p_decision NOT IN ('approve', 'discard') THEN
    RAISE EXCEPTION 'resolve_question_ai_drafts: a question, a locale, one of the three lists, `approve` or `discard` and a version must be stated' USING ERRCODE = '22023';
  END IF;

  SELECT q.project_id, COALESCE(q.custom_data, '{}'::jsonb) INTO v_project, v_custom_data
  FROM public.questions q
  WHERE q.id = p_question_id
  FOR UPDATE;

  IF v_project IS NULL
     OR private.current_program() IS NOT NULL
     OR NOT COALESCE(public.user_can('project', v_project, 'project.edit_questions'), false) THEN
    RAISE EXCEPTION 'resolve_question_ai_drafts: not allowed' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row FROM private.question_ai_drafts d WHERE d.question_id = p_question_id FOR UPDATE;
  v_items := v_row.drafts #> ARRAY[p_list, p_locale];

  IF v_row.question_id IS NULL OR v_row.updated_at <> p_expected_version OR v_items IS NULL THEN
    RAISE EXCEPTION 'resolve_question_ai_drafts: the drafts changed since they were read' USING ERRCODE = 'OV007';
  END IF;

  IF p_decision = 'approve' THEN
    v_adds := EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_items) AS d (item) WHERE d.item #> '{ai,added}' = 'true'::jsonb
    );

    UPDATE public.questions q
    SET custom_data = v_custom_data || jsonb_build_object(
      p_list,
      CASE WHEN jsonb_typeof(v_custom_data -> p_list) = 'object' THEN v_custom_data -> p_list ELSE '{}'::jsonb END
      || jsonb_build_object(
        p_locale,
        COALESCE(
          (
            SELECT jsonb_agg(s.item ORDER BY s.position)
            FROM jsonb_array_elements(
              CASE
                WHEN jsonb_typeof(v_custom_data -> p_list) = 'array' THEN v_custom_data -> p_list
                WHEN jsonb_typeof(v_custom_data #> ARRAY[p_list, p_locale]) = 'array' THEN v_custom_data #> ARRAY[p_list, p_locale]
                ELSE '[]'::jsonb
              END
            ) WITH ORDINALITY AS s (item, position)
            WHERE v_adds OR COALESCE(s.item -> 'ai', 'null'::jsonb) = 'null'::jsonb
          ),
          '[]'::jsonb
        ) || (
          SELECT jsonb_agg(jsonb_set(d.item #- '{ai,added}', '{ai,approved}', 'true'::jsonb) ORDER BY d.position)
          FROM jsonb_array_elements(v_items) WITH ORDINALITY AS d (item, position)
        )
      )
    )
    WHERE q.id = p_question_id;
  END IF;

  v_drafts := private.with_ai_drafts(v_row.drafts, p_list, p_locale, '[]'::jsonb);

  IF v_drafts = '{}'::jsonb THEN
    DELETE FROM private.question_ai_drafts d WHERE d.question_id = p_question_id;
  ELSE
    UPDATE private.question_ai_drafts d
    SET drafts = v_drafts, updated_at = clock_timestamp()
    WHERE d.question_id = p_question_id;
  END IF;
END;
$$;

--------------------------------------------------------------------------------
-- private.split_program_ai_drafts: take the texts an import adds to the three lists out of it, as drafts
--
-- p_data is an import of a project (public.admin_import_project) whose `questions` is an array. For each question item that names its `external_id` and carries `custom_data`, and for each of the lists `arguments`, `infoSections` and `terms` written there by locale, an item that is an object and that the stored question's list of that locale does not hold, compared as JSON, is an added text. A question the project lacks holds none, so every item of it is one.
--
-- Answers `{"data", "drafts"}`: `data` is p_data with the added texts taken out of each list that had one, and `drafts` is `[{"external_id", "list", "locale", "items"}, …]`, one entry for each such list, whose `items` are the added texts alone, in the import's order. The items the import keeps are not copied: `data` publishes them as before, and the approval reads what the question holds when it is made (public.resolve_question_ai_drafts). An import that adds nothing to a list leaves the drafts of it as they are. A list written without locales is left as it is, for private.program_rule_ai_drafts to judge.
--
-- SECURITY INVOKER: it reads the stored questions as the caller, who needs `project.edit_questions` for the import that follows.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.split_program_ai_drafts (p_project_id uuid, p_data jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
DECLARE
  v_questions jsonb := '[]'::jsonb;
  v_drafts jsonb := '[]'::jsonb;
  v_item jsonb;
  v_stored jsonb;
  v_list text;
  v_locale text;
  v_items jsonb;
  v_kept jsonb;
  v_added jsonb;
BEGIN
  FOR v_item IN
    SELECT i.value FROM jsonb_array_elements(p_data -> 'questions') WITH ORDINALITY AS i (value, position) ORDER BY i.position
  LOOP
    IF jsonb_typeof(v_item) = 'object'
       AND jsonb_typeof(v_item -> 'custom_data') = 'object'
       AND jsonb_typeof(v_item -> 'external_id') = 'string' THEN
      v_stored := (
        SELECT q.custom_data
        FROM public.questions q
        WHERE q.project_id = p_project_id AND q.external_id = v_item ->> 'external_id'
        LIMIT 1
      );

      FOREACH v_list IN ARRAY ARRAY['arguments', 'infoSections', 'terms']
      LOOP
        CONTINUE WHEN jsonb_typeof(v_item #> ARRAY['custom_data', v_list]) IS DISTINCT FROM 'object';

        FOR v_locale, v_items IN SELECT l.key, l.value FROM jsonb_each(v_item #> ARRAY['custom_data', v_list]) AS l
        LOOP
          CONTINUE WHEN jsonb_typeof(v_items) <> 'array';

          SELECT
            COALESCE(jsonb_agg(e.item ORDER BY e.position) FILTER (WHERE NOT e.added), '[]'::jsonb),
            COALESCE(jsonb_agg(e.item ORDER BY e.position) FILTER (WHERE e.added), '[]'::jsonb)
          INTO v_kept, v_added
          FROM (
            SELECT
              x.item,
              x.position,
              jsonb_typeof(x.item) = 'object' AND NOT EXISTS (
                SELECT 1
                FROM jsonb_array_elements(
                  CASE WHEN jsonb_typeof(v_stored #> ARRAY[v_list, v_locale]) = 'array' THEN v_stored #> ARRAY[v_list, v_locale] ELSE '[]'::jsonb END
                ) AS s (item)
                WHERE s.item = x.item
              ) AS added
            FROM jsonb_array_elements(v_items) WITH ORDINALITY AS x (item, position)
          ) AS e;

          IF v_added <> '[]'::jsonb THEN
            v_item := jsonb_set(v_item, ARRAY['custom_data', v_list, v_locale], v_kept);
            v_drafts := v_drafts || jsonb_build_array(
              jsonb_build_object('external_id', v_item ->> 'external_id', 'list', v_list, 'locale', v_locale, 'items', v_added)
            );
          END IF;
        END LOOP;
      END LOOP;
    END IF;

    v_questions := v_questions || jsonb_build_array(v_item);
  END LOOP;

  RETURN jsonb_build_object('data', jsonb_set(p_data, '{questions}', v_questions), 'drafts', v_drafts);
END;
$$;

--------------------------------------------------------------------------------
-- private.save_program_ai_drafts: keep what private.split_program_ai_drafts took out as drafts
--
-- p_drafts is that function's `drafts`. Each entry is stored with private.store_question_ai_drafts for the question of p_project_id with its `external_id`, which the import has written by then, so the texts replace the earlier drafts of their list and locale. They are stored with `added` in their mark, so that their approval adds them to what the question publishes. SECURITY INVOKER: the caller's own right to edit the project's questions is asked for each.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.save_program_ai_drafts (p_project_id uuid, p_drafts jsonb) RETURNS void LANGUAGE plpgsql VOLATILE
SET
  search_path = '' AS $$
DECLARE
  v_entry jsonb;
BEGIN
  FOR v_entry IN SELECT d.value FROM jsonb_array_elements(p_drafts) AS d (value)
  LOOP
    PERFORM private.store_question_ai_drafts(
      (
        SELECT q.id
        FROM public.questions q
        WHERE q.project_id = p_project_id AND q.external_id = v_entry ->> 'external_id'
        LIMIT 1
      ),
      v_entry ->> 'locale',
      jsonb_build_object(v_entry ->> 'list', v_entry -> 'items'),
      true
    );
  END LOOP;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.is_ai_draft (jsonb),
private.validate_question_ai_lists (),
private.with_ai_drafts (jsonb, text, text, jsonb),
private.store_question_ai_drafts (uuid, text, jsonb, boolean),
public.save_question_ai_drafts (uuid, text, jsonb),
public.list_question_ai_drafts (uuid),
public.resolve_question_ai_drafts (uuid, text, text, text, timestamptz),
private.split_program_ai_drafts (uuid, jsonb),
private.save_program_ai_drafts (uuid, jsonb)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION private.store_question_ai_drafts (uuid, text, jsonb, boolean),
public.save_question_ai_drafts (uuid, text, jsonb),
public.list_question_ai_drafts (uuid),
public.resolve_question_ai_drafts (uuid, text, text, text, timestamptz),
private.split_program_ai_drafts (uuid, jsonb),
private.save_program_ai_drafts (uuid, jsonb) TO authenticated;
