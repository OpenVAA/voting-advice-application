--------------------------------------------------------------------------------
-- What a connected program may change, and only as it was previewed
--
-- WHAT IT ADDS. The table private.program_previews, with an hourly job that deletes the old ones, and the functions count_program_call, save_program_preview and apply_program_preview, with their helpers; `program_calls_per_minute` and `program_change_max_bytes` on private.deployment_settings; triggers that keep a program from every setting of a project but its languages and from the app settings outside a list, and from stored answers to opinion questions; the action `program.change` in the audit log.
--
-- WHAT IT CHANGES. A program can no longer call admin_import_project. It previews a change and applies that preview.
--
-- WHAT IT LEAVES. What a program may read, and everything a person's own sign-in may do.
--------------------------------------------------------------------------------
ALTER TABLE private.deployment_settings
ADD COLUMN program_calls_per_minute integer NOT NULL DEFAULT 120 CONSTRAINT deployment_settings_program_calls_per_minute_check CHECK (program_calls_per_minute > 0),
ADD COLUMN program_change_max_bytes integer NOT NULL DEFAULT 2000000 CONSTRAINT deployment_settings_program_change_max_bytes_check CHECK (program_change_max_bytes > 0);

ALTER TABLE public.admin_audit_log
DROP CONSTRAINT admin_audit_log_scope_action_check;

ALTER TABLE public.admin_audit_log
ADD CONSTRAINT admin_audit_log_scope_action_check CHECK (
  entity_id IS NOT NULL
  OR action IN (
    'grant.claim',
    'grant.revoke',
    'grant.assign',
    'invitation.insert',
    'invitation.delete',
    'project.create',
    'project.status',
    'domain.insert',
    'domain.primary',
    'domain.verify',
    'domain.unverify',
    'domain.delete',
    'settings.write',
    'customization.write',
    'project.features',
    'contact.opt_in',
    'project.locales',
    'project.open',
    'project.delete',
    'support.update',
    'support.delete',
    'nominations.compare',
    'account.create',
    'account.rename',
    'account.limits',
    'suspension.add',
    'suspension.lift',
    'template.publish',
    'template.withdraw',
    'project.plan',
    'project.extras',
    'program.change'
  )
);

CREATE OR REPLACE FUNCTION private.program_request_kind (p_method text, p_path text) RETURNS text LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN p_method IN ('GET', 'HEAD') AND p_path IN (
      '/alliances',
      '/app_settings',
      '/candidates',
      '/constituencies',
      '/constituency_groups',
      '/elections',
      '/factions',
      '/nominations',
      '/organizations',
      '/projects',
      '/question_categories',
      '/questions'
    ) THEN 'read'
    WHEN p_method = 'POST' AND p_path IN (
      '/rpc/admin_entity_reach',
      '/rpc/admin_question_answer_counts',
      '/rpc/admin_question_answers_fit',
      '/rpc/get_user_projects',
      '/rpc/list_program_projects',
      '/rpc/user_can'
    ) THEN 'read'
    WHEN p_method = 'POST' AND p_path = '/rpc/count_program_call' THEN 'count'
    WHEN p_method = 'POST' AND p_path IN ('/rpc/apply_program_preview', '/rpc/save_program_preview') THEN 'change'
  END;
$$;

CREATE OR REPLACE FUNCTION private.admit_program_request () RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_secret text := NULLIF(current_setting('request.headers', true), '')::jsonb ->> 'x-openvaa-program-secret';
  v_kind text := private.program_request_kind(
    current_setting('request.method', true),
    current_setting('request.path', true)
  );
BEGIN
  IF v_kind IS NULL
     OR private.holds_global_grant()
     OR NOT EXISTS (
       SELECT 1 FROM private.deployment_settings s
       WHERE s.program_secret_hash = encode(sha256(convert_to(v_secret, 'UTF8')), 'hex')
     )
     OR NOT EXISTS (
       SELECT 1 FROM private.program_access a
       WHERE a.user_id = (SELECT auth.uid())
         AND a.client_id = private.current_program()
         AND (a.can_change OR v_kind <> 'change')
     ) THEN
    RAISE EXCEPTION 'A connected program may not make this request' USING ERRCODE = '42501';
  END IF;
  RETURN v_kind;
END;
$$;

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

CREATE OR REPLACE FUNCTION private.make_program_change (p_project_id uuid, p_change text, p_arguments jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE
SET
  search_path = '' AS $$
BEGIN
  CASE p_change
    WHEN 'admin_import_project' THEN
      RETURN public.admin_import_project(p_project_id, p_arguments -> 'p_data', p_arguments -> 'p_versions');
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

CREATE OR REPLACE FUNCTION private.purge_program_previews () RETURNS void LANGUAGE sql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
  DELETE FROM private.program_previews WHERE created_at <= now() - interval '1 hour';
$$;

CREATE OR REPLACE FUNCTION private.store_program_preview (p_project_id uuid, p_change text, p_arguments jsonb) RETURNS uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER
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

CREATE OR REPLACE FUNCTION public.save_program_preview (p_project_id uuid, p_change text, p_arguments jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER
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

CREATE OR REPLACE FUNCTION private.program_change_max_bytes () RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT s.program_change_max_bytes FROM private.deployment_settings s;
$$;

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
    'about', 'elections', 'entities', 'entityDetails', 'footer', 'frontPage', 'header', 'info', 'intro', 'matching', 'questions', 'results', 'video'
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
private.program_rule_answers ()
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
private.program_change_max_bytes () TO authenticated;

SELECT
  cron.schedule (
    'openvaa-purge-program-previews',
    '47 * * * *',
    'SELECT private.purge_program_previews()'
  );
