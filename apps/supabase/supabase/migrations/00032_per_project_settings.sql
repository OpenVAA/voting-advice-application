--------------------------------------------------------------------------------
-- Per-project settings
--
-- WHAT IT ADDS. private.feature_keywords_valid answers whether a list of feature keywords is one a project or a deployment may store: no NULL entry, no repeat, every entry one lower-case letter followed by at most 31 lower-case letters, digits, underscores and hyphens, the empty list included; the keywords themselves are not fixed in the database. public.projects gains `features text[]`, appended last and NULL by default, a NULL list following the deployment's default, with projects_features_check refusing a malformed list with 23514. private.deployment_settings gains `default_features text[] NOT NULL DEFAULT '{llm}'`, appended last, with deployment_settings_default_features_check, so the existing row and every project with no list of its own keep `llm` enabled. public.set_project_features, the only writer of the column for an API role, `authenticated` alone executing it, sets a project's list or resets it to the default with NULL for a caller who holds `account.manage_projects` on the project's account, an account admin or a global admin: 42501 for every other caller, P0002 for a project that does not exist only to a global holder, 22023 for a NULL project id, 23514 for a malformed list. public.project_features, `authenticated` alone executing it, answers the project's list, else the deployment's `default_features`, else `{llm}` when the deployment has no settings row, to a caller who holds `project.read_structure` on the project: 42501 for every other caller, P0002 for a project that does not exist only to a global holder, 22023 for a NULL project id. admin_audit_log_scope_action_check admits `project.features` on a row without an entity, its other fourteen actions kept. public.record_project_audit is re-issued and its trigger re-created to fire after an UPDATE of `features` as well: one `project.features` row with `fields` `{features}` and the old and the new list in `details` when the list changed, independently of the `project.status` row, so an UPDATE that changed both writes both.
--
-- WHAT IT LEAVES. The UPDATE column grant on public.projects, which does not name `features`, so no API role writes the column through the table; public.set_project_status; public.create_project and private.project_create, which do not write the column, so a new project follows the deployment's default. The `project.create` and `project.status` rows of public.record_project_audit, written as before; private.audit_append; the 23 contestant actions of admin_audit_log_action_check.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.feature_keywords_valid (p_features text[]) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(
    p_features IS NOT NULL
    AND (cardinality(p_features) = 0 OR array_ndims(p_features) = 1)
    AND NOT EXISTS (
      SELECT 1 FROM unnest(p_features) AS f (keyword)
      WHERE f.keyword IS NULL OR f.keyword !~ '^[a-z][a-z0-9_-]{0,31}$'
    )
    AND (SELECT count(DISTINCT f.keyword) FROM unnest(p_features) AS f (keyword)) = cardinality(p_features),
    false
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.feature_keywords_valid (text[])
FROM
  PUBLIC;

GRANT
EXECUTE ON FUNCTION private.feature_keywords_valid (text[]) TO anon,
authenticated,
service_role;

ALTER TABLE public.projects
ADD COLUMN features text[];

ALTER TABLE public.projects
ADD CONSTRAINT projects_features_check CHECK (
  features IS NULL
  OR private.feature_keywords_valid (features)
);

ALTER TABLE private.deployment_settings
ADD COLUMN default_features text[] NOT NULL DEFAULT '{llm}' CONSTRAINT deployment_settings_default_features_check CHECK (private.feature_keywords_valid (default_features));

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
    'project.features'
  )
);

CREATE OR REPLACE FUNCTION public.record_project_audit () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM private.audit_append((SELECT auth.uid()), NEW.id, NEW.account_id, 'project.create', '{}', '{}', NULL);
    PERFORM private.audit_append(
      (SELECT auth.uid()),
      NULL,
      NEW.account_id,
      'project.create',
      '{}',
      jsonb_build_object('project_id', NEW.id),
      NULL
    );
  ELSE
    IF OLD.status IS DISTINCT FROM NEW.status THEN
      PERFORM private.audit_append(
        (SELECT auth.uid()),
        NEW.id,
        NULL,
        'project.status',
        ARRAY['status'],
        jsonb_build_object('from', OLD.status, 'to', NEW.status),
        NULL
      );
    END IF;

    IF OLD.features IS DISTINCT FROM NEW.features THEN
      PERFORM private.audit_append(
        (SELECT auth.uid()),
        NEW.id,
        NULL,
        'project.features',
        ARRAY['features'],
        jsonb_build_object('from', to_jsonb(OLD.features), 'to', to_jsonb(NEW.features)),
        NULL
      );
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.record_project_audit ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

DROP TRIGGER IF EXISTS record_audit ON public.projects;

CREATE TRIGGER record_audit
AFTER INSERT OR UPDATE OF status, features ON public.projects FOR EACH ROW
EXECUTE FUNCTION public.record_project_audit ();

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

REVOKE
EXECUTE ON FUNCTION public.set_project_features (uuid, text[])
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.set_project_features (uuid, text[]) TO authenticated;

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

REVOKE
EXECUTE ON FUNCTION public.project_features (uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.project_features (uuid) TO authenticated;
