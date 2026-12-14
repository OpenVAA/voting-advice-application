-- Project settings functions: the settings of a project that only its account's admins or a global admin write, and a project admin's own opt-in to the project's support notifications
--
-- Functions:
-- - set_project_features() - set or reset a project's feature list
-- - project_features() - the feature keywords a project has enabled
-- - set_admin_contact_opt_in() - a project admin opts in to or out of the project's support notifications
--
-- This file sorts after 301-auth-functions.sql, so the blanket EXECUTE grant on the private schema there does not reach the functions defined here.
--
-- Depends on:
-- - 100-tenancy.sql (public.projects.features, private.feature_keywords_valid)
-- - 109-deployment-settings.sql (private.deployment_settings.default_features)
-- - 112-admin-contact-opt-ins.sql (private.admin_contact_opt_ins)
-- - 300-auth-tables.sql (public.grants)
-- - 301-auth-functions.sql (public.user_can)
-- - 305-invitations.sql (private.project_account_id)
-- - 511-access-rpcs.sql (record_project_audit, which records each change of the list; private.audit_append)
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

--------------------------------------------------------------------------------
-- set_admin_contact_opt_in: a project admin opts in to or out of the project's support notifications
--
-- With true, the caller asks to be notified of the support requests filed in the project; with false, they stop. It writes only the caller's own row of private.admin_contact_opt_ins and stores no address: the notification goes to the caller's own address, read when it is sent. A repeated opt-in keeps the first opt-in time, and an opt-out of a caller who is not opted in changes nothing.
--
-- The caller must hold a direct project-admin grant on the project. An admin of its account or a global admin reaches the project too, but is not one of its admins to notify, so they are refused with 42501 like every other caller, a project that does not exist included. A NULL argument is refused with 22023.
--
-- Each call that changes the state writes one `contact.opt_in` row of the audit log, naming the caller as actor and subject, with `{opted_in}` in its details.
--
-- SECURITY DEFINER because the table is out of every API role's reach.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_admin_contact_opt_in (p_project_id uuid, p_opt_in boolean) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_changed integer;
BEGIN
  IF p_project_id IS NULL OR p_opt_in IS NULL THEN
    RAISE EXCEPTION 'set_admin_contact_opt_in: p_project_id and p_opt_in must be stated'
      USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.grants g
    WHERE g.user_id = (SELECT auth.uid())
      AND g.scope = 'project'
      AND g.role = 'admin'
      AND g.target_id = p_project_id
  ) THEN
    RAISE EXCEPTION 'set_admin_contact_opt_in: the caller does not hold a project admin grant on the project'
      USING ERRCODE = '42501';
  END IF;

  IF p_opt_in THEN
    INSERT INTO private.admin_contact_opt_ins (project_id, user_id)
    VALUES (p_project_id, (SELECT auth.uid()))
    ON CONFLICT (project_id, user_id) DO NOTHING;
  ELSE
    DELETE FROM private.admin_contact_opt_ins o
    WHERE o.project_id = p_project_id
      AND o.user_id = (SELECT auth.uid());
  END IF;

  GET DIAGNOSTICS v_changed = ROW_COUNT;

  IF v_changed > 0 THEN
    PERFORM private.audit_append(
      (SELECT auth.uid()),
      p_project_id,
      NULL,
      'contact.opt_in',
      '{}',
      jsonb_build_object('opted_in', p_opt_in),
      (SELECT auth.uid())
    );
  END IF;
END;
$$;

-- Default privileges make a new `public` function executable by every API role, so the right is taken from anon and the service role and stated for authenticated.
REVOKE
EXECUTE ON FUNCTION public.set_admin_contact_opt_in (uuid, boolean)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.set_admin_contact_opt_in (uuid, boolean) TO authenticated;
