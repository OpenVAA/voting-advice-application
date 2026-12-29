--------------------------------------------------------------------------------
-- A switch per project for connected programs, and what a program reads beside content
--
-- WHAT IT ADDS. The feature keyword `connected_programs`, public.list_program_projects and private.chosen_for_program. A program may read public.app_settings and call list_program_projects.
--
-- WHAT IT CHANGES. A program reaches a chosen project only while the project has the feature on, a user cannot allow one in a project without it, and public.list_allowed_programs says of each project whether it is on. The deployment's default features gain the keyword, in the column's default and in the stored row.
--
-- WHAT IT LEAVES. A project with a feature list of its own: a program does not reach it until the keyword is added there.
--------------------------------------------------------------------------------
ALTER TABLE private.deployment_settings
ALTER COLUMN default_features
SET DEFAULT '{llm,connected_programs}';

UPDATE private.deployment_settings
SET
  default_features = default_features || 'connected_programs'::text
WHERE
  NOT 'connected_programs' = ANY (default_features);

CREATE OR REPLACE FUNCTION private.chosen_for_program (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM private.program_access_projects a
    WHERE a.user_id = (SELECT auth.uid())
      AND a.client_id = private.current_program()
      AND a.project_id = p_project_id
  );
$$;

CREATE OR REPLACE FUNCTION private.within_program_reach (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT private.current_program() IS NULL OR (
    private.chosen_for_program(p_project_id)
    AND private.project_feature_enabled(p_project_id, 'connected_programs')
  );
$$;

CREATE OR REPLACE FUNCTION private.program_project_ids () RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(array_agg(a.project_id), '{}')
  FROM private.program_access_projects a
  WHERE a.user_id = (SELECT auth.uid())
    AND a.client_id = private.current_program()
    AND private.project_feature_enabled(a.project_id, 'connected_programs');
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
  INSERT INTO private.program_access (user_id, client_id, name, can_change)
  VALUES (v_uid, p_client_id, v_name, p_can_change);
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
        )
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
    ELSE private.chosen_for_program(p.id)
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
      '/rpc/user_can'
    ) THEN 'read'
    WHEN p_method = 'POST' AND p_path = '/rpc/admin_import_project' THEN 'change'
  END;
$$;

REVOKE
EXECUTE ON FUNCTION private.project_feature_enabled (uuid, text),
private.chosen_for_program (uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

REVOKE
EXECUTE ON FUNCTION public.list_program_projects ()
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.list_program_projects () TO authenticated;
