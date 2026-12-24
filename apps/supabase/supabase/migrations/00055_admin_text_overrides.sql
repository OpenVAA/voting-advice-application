--------------------------------------------------------------------------------
-- Rewording the applications' texts in the Admin App
--
-- WHAT IT ADDS. For `authenticated`: admin_save_text_overrides, which sets and removes texts of the project's stored translation overrides and refuses a save made against texts that have changed.
--
-- WHAT IT LEAVES. Every table, policy, stored value and every function that was there.
--------------------------------------------------------------------------------
-- admin_save_text_overrides: set and remove members of `app_settings.customization.translationOverrides`
--
-- p_expected and p_changes are objects `{<key>: {<locale>: <text> or null}}`; null stands for a text that is not overridden, which a stored value that is blank or no text counts as. p_expected is what the caller read, and must hold every key and locale that p_changes names. A key left without a text is removed. Every other override and every other member of the customization is kept as it is. A project without a settings row gets one.
--
-- The changes are applied as a whole and not one by one, since an import can hold every text of the applications in every locale.
--
-- Refusals: 42501 without `project.edit_app_settings`; 22023 for an argument of another shape or a change that is not expected; OV007 when an expected text is stored with another value now, and then nothing is written. Nothing here checks what a text may hold: the caller does.
--
-- Invoker rights: row-level security gates the read and the write besides the explicit check.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_save_text_overrides (p_project_id uuid, p_expected jsonb, p_changes jsonb) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_customization jsonb;
  v_stored jsonb;
  v_overrides jsonb;
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_app_settings'), false) THEN
    RAISE EXCEPTION 'Editing the texts of the project is not allowed' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_expected) IS DISTINCT FROM 'object' OR jsonb_typeof(p_changes) IS DISTINCT FROM 'object'
    OR jsonb_path_exists(jsonb_build_array(p_expected, p_changes), 'strict $[*].* ? (@.type() != "object")')
    OR jsonb_path_exists(jsonb_build_array(p_expected, p_changes), 'strict $[*].*.* ? (@.type() != "string" && @.type() != "null")', '{}', true) THEN
    RAISE EXCEPTION 'admin_save_text_overrides: the expected texts and the changes must be texts by locale, by key' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_each(p_changes) c, jsonb_object_keys(c.value) l
    WHERE NOT COALESCE((p_expected -> c.key) ? l, false)
  ) THEN
    RAISE EXCEPTION 'admin_save_text_overrides: a change is not among the expected texts' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.app_settings (project_id) VALUES (p_project_id) ON CONFLICT (project_id) DO NOTHING;
  SELECT s.customization INTO STRICT v_customization FROM public.app_settings s WHERE s.project_id = p_project_id FOR UPDATE;
  v_customization := CASE WHEN jsonb_typeof(v_customization) = 'object' THEN v_customization ELSE '{}'::jsonb END;
  v_stored := v_customization -> 'translationOverrides';
  v_stored := CASE WHEN jsonb_typeof(v_stored) = 'object' THEN v_stored ELSE '{}'::jsonb END;

  IF EXISTS (
    SELECT 1
    FROM
      jsonb_each(p_expected) e,
      jsonb_each(e.value) l,
      LATERAL (SELECT v_stored -> e.key -> l.key AS value) s
    WHERE
      CASE WHEN jsonb_typeof(s.value) = 'string' THEN NULLIF(s.value, '""'::jsonb) END IS DISTINCT FROM NULLIF(l.value, 'null'::jsonb)
  ) THEN
    RAISE EXCEPTION 'admin_save_text_overrides: a text was changed since it was read' USING ERRCODE = 'OV007';
  END IF;

  SELECT jsonb_object_agg(m.key, m.texts) INTO v_overrides
  FROM (
    SELECT
      COALESCE(s.key, c.key) AS key,
      CASE
        WHEN c.key IS NULL THEN s.value
        ELSE jsonb_strip_nulls(CASE WHEN jsonb_typeof(s.value) = 'object' THEN s.value ELSE '{}'::jsonb END || c.value)
      END AS texts
    FROM jsonb_each(v_stored) s FULL JOIN jsonb_each(p_changes) c ON c.key = s.key
  ) m
  WHERE m.texts <> '{}'::jsonb;

  UPDATE public.app_settings s
  SET customization = CASE
    WHEN v_overrides IS NULL THEN v_customization - 'translationOverrides'
    ELSE v_customization || jsonb_build_object('translationOverrides', v_overrides)
  END
  WHERE s.project_id = p_project_id;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_save_text_overrides (uuid, jsonb, jsonb)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.admin_save_text_overrides (uuid, jsonb, jsonb) TO authenticated;
