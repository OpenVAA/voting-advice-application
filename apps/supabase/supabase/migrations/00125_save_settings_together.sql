-- admin_save_settings: app settings and the project's own settings saved together, all or none.

--------------------------------------------------------------------------------
-- admin_save_settings: save app settings and the project's own settings together
--
-- The four arguments are those of admin_save_project_settings and admin_save_app_settings, whose checks and refusals apply. A NULL pair of changes is left out. Either both saves are made or neither.
--
-- Invoker rights, as the two saves have.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_save_settings (
  p_project_id uuid,
  p_app_expected jsonb,
  p_app_changes jsonb,
  p_project_expected jsonb,
  p_project_changes jsonb
) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_changes IS NOT NULL THEN
    PERFORM public.admin_save_project_settings(p_project_id, p_project_expected, p_project_changes);
  END IF;
  IF p_app_changes IS NOT NULL THEN
    PERFORM public.admin_save_app_settings(p_project_id, p_app_expected, p_app_changes);
  END IF;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_save_settings (uuid, jsonb, jsonb, jsonb, jsonb)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.admin_save_settings (uuid, jsonb, jsonb, jsonb, jsonb) TO authenticated;
