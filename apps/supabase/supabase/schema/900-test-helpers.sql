-- Test helpers: generic JSONB deep-merge RPC for test infrastructure
--
-- jsonb_recursive_merge: recursively merges two JSONB objects. When both sides are objects, keys are merged recursively. Otherwise, the patch value wins.
--
-- merge_jsonb_column: generic RPC for deep-merging a partial JSONB payload into any JSONB column of any table. Used by SupabaseAdminClient to update app_settings.settings without replacing sibling keys.
--
-- SECURITY INVOKER: runs with caller's permissions so that RLS policies on the target table are enforced.
--------------------------------------------------------------------------------
-- jsonb_recursive_merge: recursive deep merge of two JSONB values
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.jsonb_recursive_merge (p_base jsonb, p_patch jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN jsonb_typeof(p_base) = 'object' AND jsonb_typeof(p_patch) = 'object' THEN
      -- The aggregate is NULL when neither object has a key.
      COALESCE((SELECT jsonb_object_agg(
        COALESCE(k, pk),
        CASE
          WHEN k IS NOT NULL AND pk IS NOT NULL THEN public.jsonb_recursive_merge(p_base -> k, p_patch -> pk)
          WHEN pk IS NOT NULL THEN p_patch -> pk
          ELSE p_base -> k
        END
      )
      FROM (
        SELECT DISTINCT COALESCE(k, pk) AS key, k, pk
        FROM jsonb_object_keys(p_base) k
        FULL OUTER JOIN jsonb_object_keys(p_patch) pk ON k = pk
      ) keys), '{}'::jsonb)
    ELSE p_patch
  END;
$$;

--------------------------------------------------------------------------------
-- merge_jsonb_column: generic deep-merge into any table's JSONB column
--
-- Parameters:
-- - p_table_name - name of the target table
-- - p_column_name - name of the JSONB column to merge into
-- - p_row_id - UUID primary key of the row to update
-- - p_partial_data - JSONB object to deep-merge into the existing value
-- - p_replaced_paths - dotted paths whose stored value is replaced whole instead of merged into, each where p_partial_data names it
--
-- SECURITY INVOKER: the caller's RLS policies apply to the UPDATE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.merge_jsonb_column (
  p_table_name text,
  p_column_name text,
  p_row_id uuid,
  p_partial_data jsonb,
  p_replaced_paths text[] DEFAULT '{}'
) RETURNS void LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_base text := format('%I', p_column_name);
  v_path text[];
BEGIN
  FOR v_path IN SELECT string_to_array(r.path, '.') FROM unnest(p_replaced_paths) AS r(path) LOOP
    IF p_partial_data #> v_path IS NOT NULL THEN
      v_base := format('%s #- %L::text[]', v_base, v_path);
    END IF;
  END LOOP;

  EXECUTE format(
    'UPDATE public.%I SET %I = public.jsonb_recursive_merge(%s, $1) WHERE id = $2',
    p_table_name, p_column_name, v_base
  ) USING p_partial_data, p_row_id;
END;
$$;

--------------------------------------------------------------------------------
-- Grants: service_role and authenticated can call these functions
--------------------------------------------------------------------------------
GRANT
EXECUTE ON FUNCTION public.jsonb_recursive_merge (jsonb, jsonb) TO service_role;

REVOKE
EXECUTE ON FUNCTION public.merge_jsonb_column (text, text, uuid, jsonb, text[])
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.merge_jsonb_column (text, text, uuid, jsonb, text[]) TO service_role;

GRANT
EXECUTE ON FUNCTION public.merge_jsonb_column (text, text, uuid, jsonb, text[]) TO authenticated;
