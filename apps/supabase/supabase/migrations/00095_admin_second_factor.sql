--------------------------------------------------------------------------------
-- A second factor for administrators
--
-- WHAT IT CHANGES. Adds `admin_second_factor` to private.deployment_settings: `all` (the value an existing row gets) or `global`. Adds private.second_factor_owed and public.get_caller_second_factor, and replaces public.user_can and public.user_has_account_grant so that neither counts a global, account or project grant in a session that owes a second factor: one of an account with a verified factor, of a holder of a global grant, or of anyone when the setting is `all`.
--
-- WHAT IT LEAVES. Entity grants, so a contestant signs in with one factor. No factor is enrolled or removed.
--
-- AFTER IT. A holder of a global grant administers nothing until they have enrolled a factor and signed in with it; the Admin App asks for both.
--------------------------------------------------------------------------------
ALTER TABLE private.deployment_settings
ADD COLUMN admin_second_factor text NOT NULL DEFAULT 'all' CONSTRAINT deployment_settings_admin_second_factor_check CHECK (admin_second_factor IN ('global', 'all'));

CREATE OR REPLACE FUNCTION private.second_factor_owed () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL
    AND COALESCE((SELECT auth.jwt()) ->> 'aal', 'aal1') <> 'aal2'
    AND (
      EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = (SELECT auth.uid()) AND f.status = 'verified')
      OR EXISTS (SELECT 1 FROM public.grants g WHERE g.user_id = (SELECT auth.uid()) AND g.scope = 'global')
      OR COALESCE((SELECT d.admin_second_factor FROM private.deployment_settings d) = 'all', false)
    );
$$;

GRANT
EXECUTE ON FUNCTION private.second_factor_owed () TO anon,
authenticated,
service_role;

CREATE OR REPLACE FUNCTION public.get_caller_second_factor () RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object(
    'enrolled', EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = (SELECT auth.uid()) AND f.status = 'verified'),
    'owed', private.second_factor_owed()
  );
$$;

REVOKE
EXECUTE ON FUNCTION public.get_caller_second_factor ()
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.get_caller_second_factor () TO authenticated;

CREATE OR REPLACE FUNCTION public.user_can (
  p_scope public.grant_scope_type,
  p_target_id uuid,
  p_permission public.grant_permission,
  p_target_type public.entity_type DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  g record;
  g_permissions public.grant_permission[];
  v_project_id uuid;
  v_account_id uuid;
  v_second_factor_owed boolean := private.second_factor_owed();
BEGIN
  IF p_scope IS NULL OR p_permission IS NULL THEN RETURN false; END IF;

  -- A NULL target is meaningful only at global scope, where there is no object to name. At every other scope it is a degenerate input and denies.
  IF p_target_id IS NULL AND p_scope <> 'global' THEN RETURN false; END IF;

  -- An entity is named by its type and id together, so an entity-scope question without a type denies.
  IF p_scope = 'entity' AND p_target_type IS NULL THEN RETURN false; END IF;

  IF private.current_program() IS NOT NULL THEN
    IF p_scope NOT IN ('project', 'entity') THEN RETURN false; END IF;
    IF p_scope = 'project' THEN
      v_project_id := p_target_id;
    ELSE
      v_project_id := private.entity_project_id(p_target_type, p_target_id);
    END IF;
    IF NOT private.within_program_reach(v_project_id) THEN RETURN false; END IF;
  END IF;

  -- The caller's own rows. A NULL caller id matches no row, so the loop does not run and the answer is false.
  FOR g IN
    SELECT gr.scope, gr.role, gr.target_type, gr.target_id
    FROM public.grants gr
    WHERE gr.user_id = (SELECT auth.uid())
  LOOP
    -- An administrative grant does not count in a session that owes a second factor.
    CONTINUE WHEN v_second_factor_owed AND g.scope <> 'entity';

    -- Half 1: the verb. This is the only place user_can consults the matrix.
    g_permissions := public.grant_role_permissions(g.scope, g.role, g.target_type);
    CONTINUE WHEN g_permissions IS NULL OR NOT (p_permission = ANY (g_permissions));

    -- Half 2: reach. Downward-or-equal from the grant's own target, plus the two named branches below. Every hop denies when it finds no row; no branch treats a NULL comparison result as a match.
    IF g.scope = 'global' THEN
      -- Reaches everything that exists. The existence check is deliberate: an entity that resolves to no project is not an object any grant reaches, and a global grant must not be the one branch that says otherwise because its lookup was skipped.
      CONTINUE WHEN p_scope = 'entity' AND private.entity_project_id(p_target_type, p_target_id) IS NULL;
      RETURN true;
    END IF;

    -- A project-scope question asked of an account or a project grant: the reach rule private.grant_reaches_project states once.
    IF p_scope = 'project' AND g.scope IN ('account', 'project')
       AND private.grant_reaches_project(g.scope, g.target_type, g.target_id, p_target_id) THEN
      RETURN true;
    END IF;

    IF g.scope = 'account' THEN
      IF p_scope = 'account' AND p_target_id = g.target_id THEN RETURN true; END IF;
      IF p_scope = 'entity' THEN
        v_project_id := private.entity_project_id(p_target_type, p_target_id);
        IF v_project_id IS NOT NULL THEN
          SELECT account_id INTO v_account_id FROM public.projects WHERE id = v_project_id;
          IF v_account_id IS NOT NULL AND v_account_id = g.target_id THEN RETURN true; END IF;
        END IF;
      END IF;
      CONTINUE;
    END IF;

    IF g.scope = 'project' THEN
      IF p_scope = 'entity' THEN
        v_project_id := private.entity_project_id(p_target_type, p_target_id);
        IF v_project_id IS NOT NULL AND v_project_id = g.target_id THEN RETURN true; END IF;
      END IF;
      CONTINUE;
    END IF;

    -- g.scope = 'entity'. Reach is equality with the granted entity, type and id both, which is what an `own` matrix cell means, plus the named branches below.
    IF p_scope = 'entity' AND g.target_type = p_target_type AND p_target_id = g.target_id THEN RETURN true; END IF;

    -- NAMED BRANCH 1, the project-read branch: an entity grantee may read the structure of its entity's project. The permission is a literal so the hop cannot widen to another verb; a general upward-reach rule would also answer yes to entity.edit_answers at account scope.
    IF p_scope = 'project' AND p_permission = 'project.read_structure' THEN
      v_project_id := private.entity_project_id(g.target_type, g.target_id);
      IF v_project_id IS NOT NULL AND v_project_id = p_target_id THEN RETURN true; END IF;
    END IF;

    -- NAMED BRANCH 2, the child-nominee branch: an entity grantee may read the nominations of an entity nominated under one of its own entity's nominations, but not that entity's answers. Like branch 1, the permission is a literal so the hop cannot widen to another verb.
    IF p_scope = 'entity' AND p_permission = 'nomination.read'
       AND private.is_child_nominee(g.target_type, g.target_id, p_target_type, p_target_id) THEN
      RETURN true;
    END IF;

    CONTINUE;
  END LOOP;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.user_has_account_grant (p_account_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.grants g
    WHERE g.user_id = (SELECT auth.uid())
      AND NOT private.second_factor_owed()
      AND private.current_program() IS NULL
      AND (
        (g.scope = 'global' AND g.role = 'admin')
        OR (g.scope = 'account' AND g.target_id = p_account_id)
        OR (g.scope = 'project' AND EXISTS (
              SELECT 1
              FROM public.projects p
              WHERE p.id = g.target_id
                AND p.account_id = p_account_id))
      )
  );
$$;
