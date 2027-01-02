--------------------------------------------------------------------------------
-- A second factor for connected programs, the texts they add, and a version for one locale's texts of a question
--
-- WHAT IT ADDS. private.program_project_ids, the projects a program's token reaches, as one array. The column `second_factor` of private.program_access: whether the user allowed the program in a session that gave a second factor. private.second_factor_required, whether the caller must give one. The trigger enforce_program_ai_texts on public.questions: every argument, info section and term a program adds or rewords waits for an administrator's approval.
--
-- WHAT IT CHANGES. A program's token is always at assurance level `aal1`, so private.second_factor_owed asks in its place whether the program was allowed with a second factor, and public.allow_program stores that. public.list_allowed_programs and public.list_program_projects say with `allow_again` that a program must be allowed again, and list_program_projects leaves out for a program a project that its user may no longer read as an administrator. private.program_request_kind also lists project_entitlements and project_allowed_features, so that a program reads what the project's plan allows. The `program_reach` policies ask private.program_project_ids once for a query, and a project whose feature `connected_programs` is off is in none. public.merge_question_custom_data_locale takes the version its caller read, and refuses a stale one with OV007.
--
-- WHAT IT LEAVES. A program allowed before this migration counts as allowed with one factor: its user allows it again once they owe a second. Texts stored before it, and what an administrator writes.
--------------------------------------------------------------------------------
ALTER TABLE private.program_access
ADD COLUMN second_factor boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION private.second_factor_required () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = (SELECT auth.uid()) AND f.status = 'verified')
    OR EXISTS (SELECT 1 FROM public.grants g WHERE g.user_id = (SELECT auth.uid()) AND g.scope = 'global')
    OR COALESCE((SELECT d.admin_second_factor FROM private.deployment_settings d) = 'all', false);
$$;

GRANT
EXECUTE ON FUNCTION private.second_factor_required () TO anon,
authenticated,
service_role;

CREATE OR REPLACE FUNCTION private.second_factor_owed () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL
    AND NOT CASE
      WHEN private.current_program() IS NULL THEN COALESCE((SELECT auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
      ELSE EXISTS (
        SELECT 1 FROM private.program_access a
        WHERE a.user_id = (SELECT auth.uid()) AND a.client_id = private.current_program() AND a.second_factor
      )
    END
    AND private.second_factor_required();
$$;

CREATE OR REPLACE FUNCTION public.allow_program (
  p_client_id uuid,
  p_project_ids uuid[],
  p_can_change boolean
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_name text;
BEGIN
  IF p_client_id IS NULL OR p_project_ids IS NULL OR p_can_change IS NULL
     OR cardinality(p_project_ids) NOT BETWEEN 1 AND 200
     OR array_position(p_project_ids, NULL) IS NOT NULL
     OR cardinality(p_project_ids) <> (SELECT count(DISTINCT x.id) FROM unnest(p_project_ids) AS x (id)) THEN
    RAISE EXCEPTION 'allow_program: a program, 1 to 200 different projects and whether it may change them must be stated'
      USING ERRCODE = '22023';
  END IF;

  IF v_uid IS NULL OR private.current_program() IS NOT NULL OR private.holds_global_grant()
     OR EXISTS (
       SELECT 1 FROM unnest(p_project_ids) AS x (id)
       WHERE public.user_can('project', x.id, 'project.read_entities') IS NOT TRUE
         OR NOT private.project_feature_enabled(x.id, 'connected_programs')
     ) THEN
    RAISE EXCEPTION 'allow_program: the caller may not allow a program in these projects'
      USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(NULLIF(btrim(c.client_name), ''), c.id::text)
  INTO v_name
  FROM auth.oauth_clients c
  WHERE c.id = p_client_id AND c.deleted_at IS NULL;
  IF v_name IS NULL THEN
    RAISE EXCEPTION 'allow_program: there is no such program' USING ERRCODE = 'P0002';
  END IF;

  DELETE FROM private.program_access a WHERE a.user_id = v_uid AND a.client_id = p_client_id;
  INSERT INTO private.program_access (user_id, client_id, name, can_change, second_factor)
  VALUES (v_uid, p_client_id, v_name, p_can_change, COALESCE((SELECT auth.jwt()) ->> 'aal', 'aal1') = 'aal2');
  INSERT INTO private.program_access_projects (user_id, client_id, project_id)
  SELECT v_uid, p_client_id, x.id FROM unnest(p_project_ids) AS x (id);
END;
$$;

CREATE OR REPLACE FUNCTION public.list_allowed_programs () RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'client_id', a.client_id,
        'name', a.name,
        'can_change', a.can_change,
        'allow_again', private.second_factor_required() AND NOT a.second_factor,
        'projects', (
          SELECT COALESCE(
            jsonb_agg(
              jsonb_build_object(
                'id', p.id,
                'name', p.name,
                'programs_on', private.project_feature_enabled(p.id, 'connected_programs')
              )
              ORDER BY p.name, p.id
            ),
            '[]'::jsonb
          )
          FROM private.program_access_projects ap
          JOIN public.projects p ON p.id = ap.project_id
          WHERE ap.user_id = a.user_id
            AND ap.client_id = a.client_id
            AND public.user_can('project', p.id, 'project.read_entities')
        )
      )
      ORDER BY a.name, a.client_id
    ),
    '[]'::jsonb
  )
  FROM private.program_access a
  WHERE a.user_id = (SELECT auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.list_program_projects () RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'programs_on', private.project_feature_enabled(p.id, 'connected_programs'),
        'can_change', NOT EXISTS (
          SELECT 1 FROM private.program_access a
          WHERE a.user_id = (SELECT auth.uid())
            AND a.client_id = private.current_program()
            AND NOT a.can_change
        ),
        'allow_again', private.current_program() IS NOT NULL AND private.second_factor_owed()
      )
      ORDER BY p.name, p.id
    ),
    '[]'::jsonb
  )
  FROM public.projects p
  WHERE EXISTS (
    SELECT 1 FROM public.grants g
    WHERE g.user_id = (SELECT auth.uid())
      AND private.grant_reaches_project(g.scope, g.target_type, g.target_id, p.id)
  )
  AND CASE
    WHEN private.current_program() IS NULL THEN public.user_can('project', p.id, 'project.read_entities')
    ELSE private.chosen_for_program(p.id) AND (
      NOT private.project_feature_enabled(p.id, 'connected_programs')
      OR private.second_factor_owed()
      OR public.user_can('project', p.id, 'project.read_entities')
    )
  END;
$$;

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
      '/rpc/project_allowed_features',
      '/rpc/project_entitlements',
      '/rpc/user_can'
    ) THEN 'read'
    WHEN p_method = 'POST' AND p_path = '/rpc/count_program_call' THEN 'count'
    WHEN p_method = 'POST' AND p_path IN ('/rpc/apply_program_preview', '/rpc/save_program_preview') THEN 'change'
  END;
$$;

CREATE OR REPLACE FUNCTION private.ai_text_items (p_custom_data jsonb) RETURNS TABLE (list text, locale text, item jsonb) LANGUAGE sql IMMUTABLE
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

CREATE OR REPLACE FUNCTION private.program_rule_ai_texts () RETURNS trigger LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_before jsonb := '{}'::jsonb;
BEGIN
  IF private.current_program() IS NULL THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' THEN v_before := OLD.custom_data; END IF;
  IF EXISTS (
    SELECT 1
    FROM (
      SELECT * FROM private.ai_text_items(NEW.custom_data)
      EXCEPT
      SELECT * FROM private.ai_text_items(v_before)
    ) n
    WHERE n.locale = ''
      OR jsonb_typeof(n.item -> 'ai') IS DISTINCT FROM 'object'
      OR n.item -> 'ai' -> 'approved' = 'true'::jsonb
  ) THEN
    RAISE EXCEPTION 'A text a connected program adds or rewords must be in a language and carry `ai` with `approved` false' USING ERRCODE = '42501';
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER enforce_program_ai_texts
AFTER INSERT OR UPDATE OF custom_data ON public.questions FOR EACH ROW
EXECUTE FUNCTION private.program_rule_ai_texts ();

REVOKE
EXECUTE ON FUNCTION private.program_rule_ai_texts (),
private.ai_text_items (jsonb)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION private.ai_text_items (jsonb) TO authenticated;

DROP FUNCTION public.merge_question_custom_data_locale (uuid, text, jsonb);

CREATE OR REPLACE FUNCTION public.merge_question_custom_data_locale (
  p_question_id uuid,
  p_locale text,
  p_patch jsonb,
  p_expected_version timestamptz DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  p_updated_data jsonb;
BEGIN
  IF p_locale IS NULL OR btrim(p_locale) = '' THEN
    RAISE EXCEPTION 'merge_question_custom_data_locale: a locale is required'
      USING ERRCODE = '22023';
  END IF;

  IF p_patch IS NULL OR jsonb_typeof(p_patch) <> 'object' THEN
    RAISE EXCEPTION 'merge_question_custom_data_locale: the patch must be a JSON object'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.questions AS q
  SET custom_data = COALESCE(q.custom_data, '{}'::jsonb) || (
    SELECT
      COALESCE(
        jsonb_object_agg(
          patch.key,
          CASE
            WHEN jsonb_typeof(q.custom_data -> patch.key) = 'object' THEN q.custom_data -> patch.key
            ELSE '{}'::jsonb
          END || jsonb_build_object(p_locale, patch.value)
        ),
        '{}'::jsonb
      )
    FROM
      jsonb_each(p_patch) AS patch
  ),
  updated_at = COALESCE(p_expected_version, q.updated_at)
  WHERE q.id = p_question_id
  RETURNING q.custom_data INTO p_updated_data;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Question not found or access denied: %', p_question_id;
  END IF;

  RETURN p_updated_data;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.merge_question_custom_data_locale (uuid, text, jsonb, timestamptz)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.merge_question_custom_data_locale (uuid, text, jsonb, timestamptz) TO authenticated;

CREATE OR REPLACE FUNCTION private.program_project_ids () RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(array_agg(a.project_id), '{}')
  FROM private.program_access_projects a
  WHERE a.user_id = (SELECT auth.uid())
    AND a.client_id = private.current_program()
    AND private.project_feature_enabled(a.project_id, 'connected_programs');
$$;

REVOKE
EXECUTE ON FUNCTION private.program_project_ids ()
FROM
  PUBLIC;

GRANT
EXECUTE ON FUNCTION private.program_project_ids () TO authenticated;

DROP POLICY "program_reach" ON public.alliances;

DROP POLICY "program_reach" ON public.app_settings;

DROP POLICY "program_reach" ON public.candidates;

DROP POLICY "program_reach" ON public.constituencies;

DROP POLICY "program_reach" ON public.constituency_groups;

DROP POLICY "program_reach" ON public.elections;

DROP POLICY "program_reach" ON public.factions;

DROP POLICY "program_reach" ON public.nominations;

DROP POLICY "program_reach" ON public.organizations;

DROP POLICY "program_reach" ON public.question_categories;

DROP POLICY "program_reach" ON public.questions;

CREATE POLICY "program_reach" ON public.alliances AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.app_settings AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.candidates AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.constituencies AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.constituency_groups AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.elections AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.factions AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.nominations AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.organizations AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.question_categories AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.questions AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );
