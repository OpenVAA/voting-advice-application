--------------------------------------------------------------------------------
-- merge_question_custom_data_locale: one locale's entry of locale-keyed question custom data
--
-- WHAT IT ADDS. The function public.merge_question_custom_data_locale (p_question_id, p_locale, p_patch), SECURITY INVOKER, executable by authenticated and not by anon. For each key of p_patch it sets that custom_data key's p_locale entry to the key's value and keeps the key's other locales, so the admin features that generate argument summaries, terms and info sections write one locale without overwriting the others. A key whose stored value is not an object is replaced by an object holding the one entry. It refuses a NULL or blank locale and a patch that is not a JSON object with SQLSTATE 22023, and an id the caller cannot update with the same error as merge_question_custom_data.
--
-- WHAT IT LEAVES. merge_question_custom_data, the questions table, its policies and triggers. The custom data already stored is not rewritten.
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
