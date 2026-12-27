-- Admin RPC functions
--
-- Functions:
-- - merge_question_custom_data() - shallow JSONB merge on questions.custom_data
-- - merge_question_custom_data_locale() - one locale's entry of locale-keyed questions.custom_data keys
--------------------------------------------------------------------------------
-- merge_question_custom_data: shallow JSONB merge on questions.custom_data
--
-- SECURITY INVOKER: the admin_update_questions RLS policy limits the UPDATE to callers for whom user_can answers true for project.edit_questions on the row's project. A row the policy hides matches nothing, so the function raises the same error as for an unknown id.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.merge_question_custom_data (p_question_id uuid, p_patch jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  p_updated_data jsonb;
BEGIN
  UPDATE public.questions
  SET custom_data = COALESCE(custom_data, '{}'::jsonb) || p_patch
  WHERE id = p_question_id
  RETURNING public.questions.custom_data INTO p_updated_data;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Question not found or access denied: %', p_question_id;
  END IF;

  RETURN p_updated_data;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.merge_question_custom_data (uuid, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.merge_question_custom_data (uuid, jsonb) TO authenticated;

--------------------------------------------------------------------------------
-- merge_question_custom_data_locale: write one locale's entry of locale-keyed questions.custom_data keys
--
-- Each key of p_patch names a custom_data key whose value is an object keyed by locale, such as `arguments`, `terms` or `infoSections`; its value becomes that object's p_locale entry, and the key's other locales are kept. A key whose stored value is not an object is replaced by an object holding the one entry. Keys p_patch does not name are kept as they are.
--
-- Refusals: SQLSTATE 22023 when p_locale is NULL or blank, or p_patch is not a JSON object.
--
-- SECURITY INVOKER, like merge_question_custom_data: the admin_update_questions RLS policy limits the UPDATE to callers for whom user_can answers true for project.edit_questions on the row's project. A row the policy hides matches nothing, so the function raises the same error as for an unknown id. The set_updated_at trigger sets the row's updated_at. Not executable by anon.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.merge_question_custom_data_locale (p_question_id uuid, p_locale text, p_patch jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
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
  )
  WHERE q.id = p_question_id
  RETURNING q.custom_data INTO p_updated_data;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Question not found or access denied: %', p_question_id;
  END IF;

  RETURN p_updated_data;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.merge_question_custom_data_locale (uuid, text, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.merge_question_custom_data_locale (uuid, text, jsonb) TO authenticated;
