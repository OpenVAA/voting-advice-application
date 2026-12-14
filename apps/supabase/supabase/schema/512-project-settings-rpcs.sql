-- Project settings functions: the settings of a project that only its account's admins or a global admin write
--
-- Functions:
-- - set_project_features() - set or reset a project's feature list
-- - project_features() - the feature keywords a project has enabled
--
-- This file sorts after 301-auth-functions.sql, so the blanket EXECUTE grant on the private schema there does not reach the functions defined here.
--
-- Depends on:
-- - 100-tenancy.sql (public.projects.features, private.feature_keywords_valid)
-- - 109-deployment-settings.sql (private.deployment_settings.default_features)
-- - 301-auth-functions.sql (public.user_can)
-- - 305-invitations.sql (private.project_account_id)
-- - 511-access-rpcs.sql (record_project_audit, which records each change of the list)
--------------------------------------------------------------------------------
-- set_project_features: set or reset a project's feature list
--
-- The only writer of public.projects.features for an API role: the column is outside every column grant, which is why the function is SECURITY DEFINER. It writes that column and nothing else. A NULL list resets the project to the deployment's `default_features`; a list the column's CHECK refuses raises 23514. Each change is recorded as a `project.features` row by the table's audit trigger.
--
-- The caller must hold `account.manage_projects` on the project's account, which an account admin and a global admin do and a project admin does not; any other caller is refused with 42501. Authority is asked before existence: a project that does not exist is reported, with P0002, only to a caller who holds the permission at global scope, and refused with 42501 to everyone else, so the function tells no one which project ids exist. A NULL project id is refused with 22023.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_project_features (p_project_id uuid, p_features text[]) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_account_id uuid;
BEGIN
  IF p_project_id IS NULL THEN
    RAISE EXCEPTION 'set_project_features: p_project_id must be stated'
      USING ERRCODE = '22023';
  END IF;

  v_account_id := private.project_account_id(p_project_id);

  -- user_can denies a NULL target at account scope for every caller, so a missing project is asked at global scope.
  IF v_account_id IS NULL THEN
    IF COALESCE(public.user_can('global', NULL, 'account.manage_projects'), false) THEN
      RAISE EXCEPTION 'set_project_features: the project does not exist'
        USING ERRCODE = 'P0002';
    END IF;

    RAISE EXCEPTION 'set_project_features: the caller does not hold account.manage_projects on the project''s account'
      USING ERRCODE = '42501';
  END IF;

  IF NOT COALESCE(public.user_can('account', v_account_id, 'account.manage_projects'), false) THEN
    RAISE EXCEPTION 'set_project_features: the caller does not hold account.manage_projects on the project''s account'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.projects SET features = p_features WHERE id = p_project_id;
END;
$$;

-- Default privileges make a new `public` function executable by every API role, so the right is taken from anon and the service role and stated for authenticated.
REVOKE
EXECUTE ON FUNCTION public.set_project_features (uuid, text[])
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.set_project_features (uuid, text[]) TO authenticated;

--------------------------------------------------------------------------------
-- project_features: the feature keywords a project has enabled
--
-- The project's own list when it has one, else the deployment's `default_features`, else `{llm}`, the column's default, when the deployment has no settings row. The keywords are not checked against a known set: which ones the application acts on is decided outside the database.
--
-- The caller must hold `project.read_structure` on the project, which its admins and editors, its account's admins and a global admin do; any other caller is refused with 42501. Authority is asked before existence, so only a global holder, whose grant reaches every project id, is told with P0002 that a project does not exist. A NULL project id is refused with 22023.
--
-- SECURITY DEFINER because it reads private.deployment_settings, which no API role reads.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.project_features (p_project_id uuid) RETURNS text[] LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_features text[];
  v_found boolean;
BEGIN
  IF p_project_id IS NULL THEN
    RAISE EXCEPTION 'project_features: p_project_id must be stated'
      USING ERRCODE = '22023';
  END IF;

  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.read_structure'), false) THEN
    RAISE EXCEPTION 'project_features: the caller does not hold project.read_structure on the project'
      USING ERRCODE = '42501';
  END IF;

  SELECT p.features, true INTO v_features, v_found FROM public.projects p WHERE p.id = p_project_id;

  IF v_found IS NULL THEN
    RAISE EXCEPTION 'project_features: the project does not exist'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN COALESCE(
    v_features,
    (SELECT ds.default_features FROM private.deployment_settings ds),
    '{llm}'::text[]
  );
END;
$$;

-- Default privileges make a new `public` function executable by every API role, so the right is taken from anon and the service role and stated for authenticated.
REVOKE
EXECUTE ON FUNCTION public.project_features (uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.project_features (uuid) TO authenticated;
