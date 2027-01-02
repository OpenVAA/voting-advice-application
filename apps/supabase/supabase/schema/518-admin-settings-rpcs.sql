-- Admin settings functions: how the Admin App saves a project's settings
--
-- Functions:
-- - private.jsonb_with_member() - a JSON object with one member set or removed at a path
-- - admin_save_app_settings() - set and remove members of the project's stored app settings
-- - admin_save_project_settings() - save the project's name, locales and openness to voters
-- - admin_save_settings() - both saves together, all or none
--
-- Both saves name the values they were made against, so two admins who change different settings both keep their change and two who change the same one do not overwrite each other. The trigger enforce_app_settings_shape (312-app-settings-shape.sql) holds the shape of the stored settings, and the caller checks the rules beyond it.
--
-- Depends on:
-- - 100-tenancy.sql, 106-app-settings.sql and their policies in 302-rls.sql
-- - 510-tenancy-rpcs.sql (private.require_project_permission)
-- - 512-project-settings-rpcs.sql (set_project_locales)
--------------------------------------------------------------------------------
-- jsonb_with_member: a JSON object with one member set or removed at a path
--
-- p_path names the member from the object's root. A NULL p_value removes the member, and every object the removal leaves empty with it. An object missing on the way is made, and a value on the way that is no object is replaced by one. No other member changes.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.jsonb_with_member (p_object jsonb, p_path text[], p_value jsonb) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE
SET
  search_path = '' AS $$
DECLARE
  v_object jsonb := CASE WHEN jsonb_typeof(p_object) = 'object' THEN p_object ELSE '{}'::jsonb END;
  v_member jsonb := p_value;
BEGIN
  IF cardinality(p_path) > 1 THEN
    v_member := NULLIF(private.jsonb_with_member(v_object -> p_path[1], p_path[2:], p_value), '{}'::jsonb);
  END IF;
  RETURN CASE WHEN v_member IS NULL THEN v_object - p_path[1] ELSE v_object || jsonb_build_object(p_path[1], v_member) END;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.jsonb_with_member (jsonb, text[], jsonb)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION private.jsonb_with_member (jsonb, text[], jsonb) TO authenticated;

--------------------------------------------------------------------------------
-- admin_save_app_settings: set and remove members of the project's stored app settings
--
-- p_expected and p_changes are arrays of `{"path": [<key>, …], "value": <any>}`; an entry without `value` stands for a member that is not stored. p_expected is what the caller read, and must hold every path that p_changes names. Members that no entry names are kept as they are, whatever they hold. A project without a settings row gets one.
--
-- Refusals: 42501 without `project.edit_app_settings`; 22023 for an argument of another shape or a change whose path is not expected; OV007 when an expected member is stored with another value now, and then nothing is written; 23514 for a member of another shape than the app's schema describes, by the trigger enforce_app_settings_shape (312-app-settings-shape.sql).
--
-- Invoker rights: row-level security gates the read and the write besides the explicit check.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_save_app_settings (
  p_project_id uuid,
  p_expected jsonb,
  p_changes jsonb
) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_settings jsonb;
  v_entry jsonb;
BEGIN
  PERFORM private.require_project_permission('admin_save_app_settings', p_project_id, 'project.edit_app_settings');
  IF jsonb_typeof(p_expected) IS DISTINCT FROM 'array' OR jsonb_typeof(p_changes) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'admin_save_app_settings: the expected values and the changes must be arrays' USING ERRCODE = '22023';
  END IF;
  FOR v_entry IN SELECT e.value FROM jsonb_array_elements(p_expected || p_changes) AS e(value) LOOP
    IF jsonb_typeof(v_entry -> 'path') IS DISTINCT FROM 'array' OR v_entry -> 'path' = '[]'::jsonb
      OR jsonb_path_exists(v_entry, '$.path[*] ? (@.type() != "string")') THEN
      RAISE EXCEPTION 'admin_save_app_settings: an entry has no path' USING ERRCODE = '22023';
    END IF;
  END LOOP;
  IF EXISTS (
    SELECT c.value -> 'path' FROM jsonb_array_elements(p_changes) AS c(value)
    EXCEPT
    SELECT e.value -> 'path' FROM jsonb_array_elements(p_expected) AS e(value)
  ) THEN
    RAISE EXCEPTION 'admin_save_app_settings: a change is not among the expected values' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.app_settings (project_id) VALUES (p_project_id) ON CONFLICT (project_id) DO NOTHING;
  SELECT s.settings INTO STRICT v_settings FROM public.app_settings s WHERE s.project_id = p_project_id FOR UPDATE;

  FOR v_entry IN SELECT e.value FROM jsonb_array_elements(p_expected) AS e(value) LOOP
    IF v_settings #> ARRAY(SELECT jsonb_array_elements_text(v_entry -> 'path')) IS DISTINCT FROM v_entry -> 'value' THEN
      RAISE EXCEPTION 'admin_save_app_settings: % was changed since it was read', v_entry -> 'path' USING ERRCODE = 'OV007';
    END IF;
  END LOOP;

  FOR v_entry IN SELECT c.value FROM jsonb_array_elements(p_changes) AS c(value) LOOP
    v_settings := private.jsonb_with_member(
      v_settings, ARRAY(SELECT jsonb_array_elements_text(v_entry -> 'path')), v_entry -> 'value'
    );
  END LOOP;

  UPDATE public.app_settings s SET settings = v_settings WHERE s.project_id = p_project_id;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_save_app_settings (uuid, jsonb, jsonb)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.admin_save_app_settings (uuid, jsonb, jsonb) TO authenticated;

--------------------------------------------------------------------------------
-- admin_save_project_settings: save the project's name, locales and openness to voters
--
-- p_expected and p_changes are objects with any of `name`, `open_for_voters`, `locales` and `default_locale`. p_expected is what the caller read, and must hold every key that p_changes names. The two locale keys are written through set_project_locales, whose refusals pass through unchanged. All of it is one transaction.
--
-- Refusals: 42501 without `project.edit_project_settings`; 22023 for an argument of another shape, another key, a blank name or a change whose key is not expected; P0002 for a project that does not exist, told only to a caller whose authority reaches every project; OV007 when an expected value has changed, and then nothing is written.
--
-- Invoker rights, as admin_save_app_settings has.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_save_project_settings (
  p_project_id uuid,
  p_expected jsonb,
  p_changes jsonb
) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_project jsonb;
  v_new public.projects;
BEGIN
  PERFORM private.require_project_permission('admin_save_project_settings', p_project_id, 'project.edit_project_settings');
  IF jsonb_typeof(p_expected) IS DISTINCT FROM 'object' OR jsonb_typeof(p_changes) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'admin_save_project_settings: the expected values and the changes must be objects' USING ERRCODE = '22023';
  END IF;
  IF p_expected - ARRAY['name', 'open_for_voters', 'locales', 'default_locale'] <> '{}'::jsonb
    OR p_changes - ARRAY(SELECT jsonb_object_keys(p_expected)) <> '{}'::jsonb THEN
    RAISE EXCEPTION 'admin_save_project_settings: a value names a column the function does not take or expect' USING ERRCODE = '22023';
  END IF;
  IF p_changes ? 'name' AND btrim(COALESCE(p_changes ->> 'name', '')) = '' THEN
    RAISE EXCEPTION 'admin_save_project_settings: the name is blank' USING ERRCODE = '22023';
  END IF;
  IF p_changes ? 'open_for_voters' AND jsonb_typeof(p_changes -> 'open_for_voters') <> 'boolean' THEN
    RAISE EXCEPTION 'admin_save_project_settings: open_for_voters must be true or false' USING ERRCODE = '22023';
  END IF;

  SELECT to_jsonb(p) INTO v_project FROM public.projects p WHERE p.id = p_project_id FOR UPDATE;
  IF v_project IS NULL THEN
    RAISE EXCEPTION 'admin_save_project_settings: the project does not exist' USING ERRCODE = 'P0002';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_each(p_expected) e WHERE v_project -> e.key IS DISTINCT FROM e.value) THEN
    RAISE EXCEPTION 'admin_save_project_settings: a value was changed since it was read' USING ERRCODE = 'OV007';
  END IF;

  v_new := jsonb_populate_record(NULL::public.projects, v_project || p_changes);
  IF p_changes ?| ARRAY['name', 'open_for_voters'] THEN
    UPDATE public.projects p SET name = btrim(v_new.name), open_for_voters = v_new.open_for_voters WHERE p.id = p_project_id;
  END IF;
  IF p_changes ?| ARRAY['locales', 'default_locale'] THEN
    PERFORM public.set_project_locales(p_project_id, v_new.locales, v_new.default_locale);
  END IF;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_save_project_settings (uuid, jsonb, jsonb)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.admin_save_project_settings (uuid, jsonb, jsonb) TO authenticated;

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
