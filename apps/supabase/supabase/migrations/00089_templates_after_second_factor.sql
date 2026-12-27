--------------------------------------------------------------------------------
-- The project templates are closed to a session that owes a second factor
--
-- WHAT IT CHANGES. Replaces private.require_template_reader, which public.project_templates and public.project_template ask first: it refuses, with 42501, a session for which private.second_factor_owed() is true.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.require_template_reader (p_function text) RETURNS void LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
BEGIN
  IF private.second_factor_owed() OR NOT EXISTS (
    SELECT 1
    FROM public.grants g
    WHERE g.user_id = (SELECT auth.uid())
      AND 'project.edit_app_settings' = ANY (public.grant_role_permissions(g.scope, g.role, g.target_type))
  ) THEN
    RAISE EXCEPTION '%: the caller may edit the settings of no project', p_function
      USING ERRCODE = '42501';
  END IF;
END;
$$;
