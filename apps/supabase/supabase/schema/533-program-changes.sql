-- Program changes: what a connected program may change, and only as it was previewed
--
-- - count_program_call() - count a call of the program, and say whether it may be made
-- - save_program_preview() - try a change, undo it and keep it for an hour
-- - apply_program_preview() - make a change that was previewed
-- - enforce_program_project_columns on public.projects, enforce_program_app_settings on public.app_settings - the settings a program does not change
-- - enforce_program_answers on public.candidates and public.organizations - the answers it does not change
-- - enforce_program_ai_drafts on public.questions - the lists a language model may write, which it does not add to or reword
--
-- A program has no other way to write content: private.program_request_kind lists these functions and none that writes at once. So the server can show the user what a change does before it is made, and what is made is what was tried.
--
-- Depends on:
-- - 109-deployment-settings.sql (private.deployment_settings)
-- - 115-connected-programs.sql (the choices, private.current_program)
-- - 307-audit-triggers.sql (private.audit_append)
-- - 505-question-rpcs.sql (public.admin_question_answer_counts)
-- - 506-invitation-rpcs.sql (private.access_throttle_take_swept)
-- - 517-admin-entity-import-rpcs.sql, 518-admin-settings-rpcs.sql (the writes a program may preview)
-- - 535-question-ai-drafts.sql (private.split_program_ai_drafts, private.save_program_ai_drafts, when private.make_program_change runs)
--------------------------------------------------------------------------------
-- program_previews: the latest change each program has previewed in each project
--
-- `change` is the function that makes the change and `arguments` what it is given besides the project. `unanswered` holds the questions the change names that had no stored answer when it was previewed. A preview is good for an hour; a newer one of the same program in the same project replaces it, and using it deletes it. It goes with the user's choice.
--
-- No API role reads or writes the table: row-level security is enabled with no policy and every privilege is revoked.
--------------------------------------------------------------------------------
CREATE TABLE private.program_previews (
  user_id uuid NOT NULL,
  client_id uuid NOT NULL,
  project_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  change text NOT NULL,
  arguments jsonb NOT NULL,
  unanswered uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, client_id, project_id),
  FOREIGN KEY (user_id, client_id, project_id) REFERENCES private.program_access_projects (user_id, client_id, project_id) ON DELETE CASCADE
);

ALTER TABLE private.program_previews ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.program_previews
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- count_program_call: count a call of the program, and say whether it may be made
--
-- False when the program has made `program_calls_per_minute` calls for this user since the minute began, which starts with the first call after the last one ended. The server asks it before it serves a call. A caller who is no program is not counted.
--
-- The count is the key `program-call:<user id>:<program id>` of private.access_throttle, so it is lost neither when the program is allowed again nor when its access is taken away.
--
-- SECURITY DEFINER because private.access_throttle is closed to every API role; it counts only the caller's own.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.count_program_call () RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  RETURN private.current_program() IS NULL OR private.access_throttle_take_swept(
    'program-call:',
    (SELECT auth.uid())::text || ':' || private.current_program()::text,
    (SELECT s.program_calls_per_minute FROM private.deployment_settings s),
    interval '1 minute'
  );
END;
$$;

--------------------------------------------------------------------------------
-- make_program_change: call one of the functions a program may preview
--
-- An import's questions may carry texts for the lists a language model may write. The ones the stored question does not hold are taken out of the import and kept as drafts for an administrator's review (private.split_program_ai_drafts, private.save_program_ai_drafts, 535-question-ai-drafts.sql), so nothing a program sends is published before it is approved.
--
-- Refusals: 22023 for any other function, and whatever the function refuses. SECURITY INVOKER, as the functions are.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.make_program_change (
  p_project_id uuid,
  p_change text,
  p_arguments jsonb
) RETURNS jsonb LANGUAGE plpgsql VOLATILE
SET
  search_path = '' AS $$
DECLARE
  v_split jsonb;
  v_result jsonb;
BEGIN
  CASE p_change
    WHEN 'admin_import_project' THEN
      IF jsonb_typeof(p_arguments #> '{p_data,questions}') IS DISTINCT FROM 'array' THEN
        RETURN public.admin_import_project(p_project_id, p_arguments -> 'p_data', p_arguments -> 'p_versions');
      END IF;
      v_split := private.split_program_ai_drafts(p_project_id, p_arguments -> 'p_data');
      v_result := public.admin_import_project(p_project_id, v_split -> 'data', p_arguments -> 'p_versions');
      PERFORM private.save_program_ai_drafts(p_project_id, v_split -> 'drafts');
      RETURN v_result;
    WHEN 'admin_save_app_settings' THEN
      PERFORM public.admin_save_app_settings(p_project_id, p_arguments -> 'p_expected', p_arguments -> 'p_changes');
    WHEN 'admin_save_project_settings' THEN
      PERFORM public.admin_save_project_settings(p_project_id, p_arguments -> 'p_expected', p_arguments -> 'p_changes');
    ELSE
      RAISE EXCEPTION 'A connected program cannot make this change' USING ERRCODE = '22023';
  END CASE;
  RETURN NULL;
END;
$$;

--------------------------------------------------------------------------------
-- purge_program_previews: delete every preview that is too old to be used
--
-- `arguments` can hold the names and answers of candidates, so a preview is kept for its hour and no longer. The hourly job of 600-scheduled-clean-up.sql calls it, and private.store_program_preview does.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.purge_program_previews () RETURNS void LANGUAGE sql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
  DELETE FROM private.program_previews WHERE created_at <= now() - interval '1 hour';
$$;

--------------------------------------------------------------------------------
-- store_program_preview, take_program_preview: keep a preview, and take it out to be used
--
-- Storing deletes every preview that is too old, whosever it is, and keeps in `unanswered` the questions of an import that have no stored answer. Taking one is refused with OV007 when one of these has an answer now: the preview could not warn that the change rewords an answered question. Otherwise it records `program.change` in the project's log, which names the program; both are undone when the change is then refused. P0002 for a preview that is not the caller's, that was used or replaced, or that is too old.
--
-- SECURITY DEFINER because the previews and the log are closed to every API role; both act on the caller's own.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.store_program_preview (
  p_project_id uuid,
  p_change text,
  p_arguments jsonb
) RETURNS uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_id uuid;
  v_unanswered uuid[] := '{}';
BEGIN
  PERFORM private.purge_program_previews();
  IF p_change = 'admin_import_project' AND jsonb_typeof(p_arguments -> 'p_data' -> 'questions') = 'array' THEN
    SELECT COALESCE(array_agg(q.id), '{}') INTO v_unanswered
    FROM public.questions q
    JOIN public.admin_question_answer_counts(p_project_id) n ON n.question_id = q.id
    WHERE q.external_id IN (SELECT i.value ->> 'external_id' FROM jsonb_array_elements(p_arguments -> 'p_data' -> 'questions') AS i)
      AND n.candidate_count + n.organization_count = 0;
  END IF;
  INSERT INTO private.program_previews AS v (user_id, client_id, project_id, change, arguments, unanswered)
  VALUES ((SELECT auth.uid()), private.current_program(), p_project_id, p_change, p_arguments, v_unanswered)
  ON CONFLICT (user_id, client_id, project_id) DO UPDATE
  SET id = EXCLUDED.id,
      change = EXCLUDED.change,
      arguments = EXCLUDED.arguments,
      unanswered = EXCLUDED.unanswered,
      created_at = EXCLUDED.created_at
  RETURNING v.id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION private.take_program_preview (p_project_id uuid, p_preview_id uuid) RETURNS private.program_previews LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_preview private.program_previews;
BEGIN
  DELETE FROM private.program_previews v
  WHERE v.id = p_preview_id
    AND v.project_id = p_project_id
    AND v.user_id = (SELECT auth.uid())
    AND v.client_id = private.current_program()
    AND v.created_at > now() - interval '1 hour'
  RETURNING v.* INTO v_preview;
  IF v_preview.id IS NULL THEN
    RAISE EXCEPTION 'apply_program_preview: there is no such preview' USING ERRCODE = 'P0002';
  END IF;
  IF v_preview.unanswered <> '{}' AND EXISTS (
    SELECT 1
    FROM public.admin_question_answer_counts(p_project_id) n
    WHERE n.question_id = ANY (v_preview.unanswered)
      AND n.candidate_count + n.organization_count > 0
  ) THEN
    RAISE EXCEPTION 'apply_program_preview: a question of the change has been answered since the preview' USING ERRCODE = 'OV007';
  END IF;
  PERFORM private.audit_append(
    (SELECT auth.uid()), p_project_id, NULL, 'program.change', '{}', jsonb_build_object('change', v_preview.change), NULL
  );
  RETURN v_preview;
END;
$$;

--------------------------------------------------------------------------------
-- save_program_preview: try a change, undo it and keep it for an hour
--
-- p_change names the function and p_arguments holds what it is given besides the project. The change is made and undone, so everything the database refuses is refused here already. Returns `{"id", "result"}`: the preview, and what the function answered.
--
-- Refusals: 42501 for a caller who is no program; 54000 for arguments of more than `program_change_max_bytes`; and whatever the function refuses. SECURITY INVOKER, so the change is tried with the caller's own rights.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.save_program_preview (
  p_project_id uuid,
  p_change text,
  p_arguments jsonb
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = ''
SET
  statement_timeout = '50s' AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF private.current_program() IS NULL THEN
    RAISE EXCEPTION 'save_program_preview: only a connected program previews a change' USING ERRCODE = '42501';
  END IF;
  IF octet_length(p_arguments::text) > private.program_change_max_bytes() THEN
    RAISE EXCEPTION 'save_program_preview: the change is too large' USING ERRCODE = '54000';
  END IF;

  BEGIN
    v_result := private.make_program_change(p_project_id, p_change, p_arguments);
    SET CONSTRAINTS ALL IMMEDIATE;
    RAISE EXCEPTION USING ERRCODE = 'OV999', MESSAGE = 'undo';
  EXCEPTION
    WHEN SQLSTATE 'OV999' THEN NULL;
  END;

  RETURN jsonb_build_object('id', private.store_program_preview(p_project_id, p_change, p_arguments), 'result', v_result);
END;
$$;

--------------------------------------------------------------------------------
-- apply_program_preview: make a change that was previewed, all of it or nothing
--
-- Returns `{"change", "result"}`: the function that made it, and what that answered. A preview is used once.
--
-- Refusals: P0002 for a preview the caller cannot use; OV007 when something the change touches was changed since, or a question of it was answered since; and whatever else the function refuses. SECURITY INVOKER, so the change is made with the rights the caller has now.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.apply_program_preview (p_project_id uuid, p_preview_id uuid) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = ''
SET
  statement_timeout = '50s' AS $$
DECLARE
  v_change text;
  v_arguments jsonb;
BEGIN
  SELECT v.change, v.arguments INTO v_change, v_arguments
  FROM private.take_program_preview(p_project_id, p_preview_id) AS v;
  RETURN jsonb_build_object(
    'change', v_change,
    'result', private.make_program_change(p_project_id, v_change, v_arguments)
  );
END;
$$;

--------------------------------------------------------------------------------
-- program_change_max_bytes: the deployment's limit on the size of a previewed change
--
-- SECURITY DEFINER because the settings are closed to every API role.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.program_change_max_bytes () RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT s.program_change_max_bytes FROM private.deployment_settings s;
$$;

--------------------------------------------------------------------------------
-- program_rule_project, program_rule_settings: the settings a program does not change
--
-- Of a project a program changes its languages alone, so it neither opens nor closes the site. Of the app settings it changes those that say how the app asks, matches and shows, listed here, and not who may register, whom a visitor writes to, what a visitor is sent to or what is recorded of them. A trigger, so that it holds for every way of writing them. `lib/admin/settings/programSettings.ts` names the same settings.
--
-- A row that does not change passes. SQLSTATE 42501.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.program_rule_project () RETURNS trigger LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  c_allowed constant text[] := ARRAY['locales', 'default_locale', 'updated_at'];
BEGIN
  IF private.current_program() IS NOT NULL AND to_jsonb(OLD) - c_allowed IS DISTINCT FROM to_jsonb(NEW) - c_allowed THEN
    RAISE EXCEPTION 'A connected program changes only the languages of a project' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.program_rule_settings () RETURNS trigger LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  c_allowed constant text[] := ARRAY[
    'about', 'answerEditing', 'bookmarks', 'elections', 'entities', 'entityDetails', 'footer', 'frontPage', 'header', 'info', 'intro', 'matching', 'questions', 'results', 'video'
  ];
  v_before jsonb := '{}'::jsonb;
BEGIN
  IF private.current_program() IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN v_before := OLD.settings; END IF;
  IF COALESCE(v_before, '{}'::jsonb) - c_allowed IS DISTINCT FROM COALESCE(NEW.settings, '{}'::jsonb) - c_allowed THEN
    RAISE EXCEPTION 'A connected program does not change these settings' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

--------------------------------------------------------------------------------
-- program_rule_answers: a program does not change what a candidate or an organization has answered to an opinion question
--
-- Neither the value nor the explanation of a stored answer is changed or removed. An answer to an opinion question that has none is added, and answers to the other questions are changed, as the user may. A question's category says whether it is one of opinion, and content_rule_question keeps a program from moving an answered question to another kind.
--
-- SECURITY DEFINER, so an answer counts whether or not the program may read its question. SQLSTATE OV024.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.program_rule_answers () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF private.current_program() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM jsonb_each(NULLIF(OLD.answers, 'null'::jsonb)) AS a (question_id, answer)
    JOIN public.questions q ON q.id = a.question_id::uuid
    JOIN public.question_categories c ON c.id = q.category_id
    WHERE c.category_type = 'opinion'
      AND a.answer IS DISTINCT FROM NEW.answers -> a.question_id
  ) THEN
    RAISE EXCEPTION 'A connected program does not change stored answers to opinion questions' USING ERRCODE = 'OV024';
  END IF;
  RETURN NULL;
END;
$$;

--------------------------------------------------------------------------------
-- program_rule_ai_drafts: a program does not add to or reword the lists a language model may write
--
-- The lists `arguments`, `infoSections` and `terms` of a question's custom data are published as they are stored. What a program sends may be a model's text whatever it says of it, so a program adds no item to them and rewords none: SQLSTATE 42501. The texts it sends are kept as drafts for an administrator's review instead, which private.make_program_change does before an import, so this trigger refuses a write that did not come that way, and a text without a language, which no review shows. A program keeps and removes the stored items.
--
-- private.ai_written_list_items walks the lists of a value of that shape: one row for each item that is an object, with its list and its locale, the empty string for a list stored without locales.
--
-- An AFTER trigger, because an import writes a question by INSERT ... ON CONFLICT DO UPDATE: a BEFORE INSERT trigger would run for a stored question too, with no OLD to compare with.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.ai_written_list_items (p_custom_data jsonb) RETURNS TABLE (list text, locale text, item jsonb) LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT k.list, l.locale, i.item
  FROM unnest(ARRAY['arguments', 'infoSections', 'terms']) AS k (list)
  CROSS JOIN LATERAL jsonb_each(
    CASE jsonb_typeof(p_custom_data -> k.list)
      WHEN 'object' THEN p_custom_data -> k.list
      WHEN 'array' THEN jsonb_build_object('', p_custom_data -> k.list)
      ELSE '{}'::jsonb
    END
  ) AS l (locale, items)
  CROSS JOIN LATERAL jsonb_array_elements(CASE jsonb_typeof(l.items) WHEN 'array' THEN l.items ELSE '[]'::jsonb END) AS i (item)
  WHERE jsonb_typeof(i.item) = 'object';
$$;

CREATE OR REPLACE FUNCTION private.program_rule_ai_drafts () RETURNS trigger LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_before jsonb := '{}'::jsonb;
BEGIN
  IF private.current_program() IS NULL THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' THEN v_before := OLD.custom_data; END IF;
  IF EXISTS (
    SELECT * FROM private.ai_written_list_items(NEW.custom_data)
    EXCEPT
    SELECT * FROM private.ai_written_list_items(v_before)
  ) THEN
    RAISE EXCEPTION 'A connected program adds no text to the lists a language model may write and rewords none; its texts are kept as drafts, each in a language' USING ERRCODE = '42501';
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER enforce_program_project_columns
BEFORE UPDATE ON public.projects FOR EACH ROW
EXECUTE FUNCTION private.program_rule_project ();

CREATE TRIGGER enforce_program_app_settings
BEFORE INSERT OR UPDATE ON public.app_settings FOR EACH ROW
EXECUTE FUNCTION private.program_rule_settings ();

CREATE TRIGGER enforce_program_answers
AFTER UPDATE ON public.candidates FOR EACH ROW WHEN (OLD.answers IS DISTINCT FROM NEW.answers)
EXECUTE FUNCTION private.program_rule_answers ();

CREATE TRIGGER enforce_program_answers
AFTER UPDATE ON public.organizations FOR EACH ROW WHEN (OLD.answers IS DISTINCT FROM NEW.answers)
EXECUTE FUNCTION private.program_rule_answers ();

CREATE TRIGGER enforce_program_ai_drafts
AFTER INSERT OR UPDATE OF custom_data ON public.questions FOR EACH ROW
EXECUTE FUNCTION private.program_rule_ai_drafts ();

REVOKE
EXECUTE ON FUNCTION public.count_program_call (),
public.save_program_preview (uuid, text, jsonb),
public.apply_program_preview (uuid, uuid),
private.make_program_change (uuid, text, jsonb),
private.purge_program_previews (),
private.store_program_preview (uuid, text, jsonb),
private.take_program_preview (uuid, uuid),
private.program_change_max_bytes (),
private.program_rule_project (),
private.program_rule_settings (),
private.program_rule_answers (),
private.program_rule_ai_drafts (),
private.ai_written_list_items (jsonb)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION public.count_program_call (),
public.save_program_preview (uuid, text, jsonb),
public.apply_program_preview (uuid, uuid),
private.make_program_change (uuid, text, jsonb),
private.store_program_preview (uuid, text, jsonb),
private.take_program_preview (uuid, uuid),
private.program_change_max_bytes (),
private.ai_written_list_items (jsonb) TO authenticated;
