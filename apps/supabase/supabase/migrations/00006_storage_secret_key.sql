--------------------------------------------------------------------------------
-- The storage cleanup key, keyed secret_key and sent as Storage accepts a secret key
--
-- WHAT IT CHANGES. The public.storage_config row that holds the key the storage cleanup triggers send is keyed `secret_key` instead of `service_role_key`: the migration copies the value of a `service_role_key` row to a `secret_key` row, unless one exists, and then deletes the `service_role_key` row. public.delete_storage_object reads `secret_key`, sends a value beginning `sb_`, a secret key, as the `apikey` header alone, and names `secret_key` in its warning when the row is missing.
--
-- WHAT IT LEAVES. The row's value, the `supabase_url` row, the path whitelist, the other warnings, the `Authorization: Bearer` header alone for any other value, the function's privileges (EXECUTE revoked from PUBLIC, anon and authenticated, restated below), and every trigger. The statements run in the order copy, replace, delete, so the function never reads a key no row holds.
--------------------------------------------------------------------------------
INSERT INTO
  public.storage_config (key, value)
SELECT
  'secret_key',
  value
FROM
  public.storage_config
WHERE
  key = 'service_role_key'
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.delete_storage_object (p_bucket text, p_file_path text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  base_url text;
  secret_key text;
BEGIN
  -- The whitelist runs before anything reads the config or builds a URL.
  IF p_bucket IS NULL
    OR p_bucket NOT IN ('public-assets', 'private-assets')
    OR p_file_path IS NULL
    OR p_file_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(alliances|candidates|constituencies|constituency_groups|elections|factions|nominations|organizations|question_categories|questions)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp|gif|avif)$'
  THEN
    RAISE WARNING 'Storage cleanup refused a path outside the upload convention: bucket %, path %', p_bucket, p_file_path;
    RETURN;
  END IF;

  SELECT value INTO base_url FROM public.storage_config WHERE key = 'supabase_url';
  SELECT value INTO secret_key FROM public.storage_config WHERE key = 'secret_key';

  IF base_url IS NULL OR secret_key IS NULL THEN
    RAISE WARNING 'Storage cleanup skipped: missing supabase_url or secret_key in storage_config';
    RETURN;
  END IF;

  PERFORM net.http_delete(
    url := base_url || '/storage/v1/object/' || p_bucket || '/' || p_file_path,
    headers := CASE
      WHEN left(secret_key, 3) = 'sb_' THEN jsonb_build_object('apikey', secret_key)
      ELSE jsonb_build_object('Authorization', 'Bearer ' || secret_key)
    END
  );
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Storage cleanup failed for %/%: %', p_bucket, p_file_path, SQLERRM;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.delete_storage_object (text, text)
FROM
  PUBLIC,
  anon,
  authenticated;

DELETE FROM public.storage_config
WHERE
  key = 'service_role_key';
