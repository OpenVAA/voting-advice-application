-- Utility functions
--
-- Functions:
-- - update_updated_at() - trigger for automatic updated_at timestamps
-- - enforce_row_version() - trigger that refuses an update made from a stale read
-- - get_localized() - extract a locale string from JSONB (the admin contestant list's sort)
--------------------------------------------------------------------------------
-- update_updated_at
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_updated_at () RETURNS TRIGGER
SET
  search_path = '' AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

--------------------------------------------------------------------------------
-- enforce_row_version: an update that names the version must name the stored one
--
-- The version of a row of a content table is its `updated_at`. An update whose SET list names `updated_at` is refused with SQLSTATE OV007 when the value differs from the stored one, so a save made from a stale read does not overwrite another writer's newer edit, and with 22023 when the value is NULL. A writer that does not name `updated_at` is not checked: bulk_import and every other writer that sets other columns only. merge_question_custom_data_locale names the stored one when its caller gives none.
--
-- A writer sends the exact `updated_at` string its read returned and never passes it through a JavaScript `Date`, whose millisecond precision turns every save into a false OV007 against the microsecond `timestamptz`.
--
-- Reads only OLD and NEW, so it is not SECURITY DEFINER.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_row_version () RETURNS trigger LANGUAGE plpgsql
SET
  search_path = '' AS $$
BEGIN
  IF NEW.updated_at IS NULL THEN
    RAISE EXCEPTION '%: the version is required', TG_TABLE_NAME
      USING ERRCODE = '22023';
  END IF;
  IF NEW.updated_at IS DISTINCT FROM OLD.updated_at THEN
    RAISE EXCEPTION '%: the row has changed since it was read', TG_TABLE_NAME
      USING ERRCODE = 'OV007';
  END IF;
  RETURN NEW;
END;
$$;

--------------------------------------------------------------------------------
-- get_localized: extract locale string from JSONB with fallback chain
--
-- Used where the server must pick one text itself: admin_contestant_page (508-admin-contestant-service-rpcs.sql) sorts organizations by it. Voter/candidate API responses return all locales as JSONB; locale selection happens client-side.
--
-- Fallback order:
--   1. p_val->>p_locale          (requested locale)
--   2. p_val->>p_default_locale  (project default)
--   3. first available key       (any content is better than NULL)
--   4. NULL                      (p_val is NULL or empty)
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_localized (
  p_val JSONB,
  p_locale TEXT,
  p_default_locale TEXT DEFAULT 'en'
) RETURNS TEXT LANGUAGE plpgsql IMMUTABLE
SET
  search_path = '' AS $$
BEGIN
  IF p_val IS NULL THEN
    RETURN NULL;
  END IF;

  IF p_val ? p_locale THEN
    RETURN p_val ->> p_locale;
  END IF;

  IF p_val ? p_default_locale THEN
    RETURN p_val ->> p_default_locale;
  END IF;

  RETURN (SELECT p_val ->> k FROM jsonb_object_keys(p_val) AS k LIMIT 1);
END;
$$;
