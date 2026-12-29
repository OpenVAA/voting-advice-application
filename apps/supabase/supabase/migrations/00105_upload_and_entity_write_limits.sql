-- Limits on what administrators upload, and an entity's custom data left to administrators
--
-- WHAT IT CHANGES. private.enforce_upload_slot now also judges an object stored outside an upload slot: its declared type must be a raster or SVG image, a WOFF2 font, WebVTT captions, a PDF or an MP4 or WebM video, and its size within that type's limit. public.validate_entity_size bounds `subtype` at 4096 bytes. public.enforce_entity_admin_columns, registered on the four entity tables, refuses a change of `custom_data` by a signed-in caller who is not an administrator of the entity.
--
-- WHAT IT LEAVES. Every stored object and row: a limit is judged only when a write sets the value. The buckets' own ceiling, and uploads at a slot's path, are as they were.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.enforce_upload_slot () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_max bigint;
  v_type text := lower(btrim(split_part(COALESCE(NEW.metadata ->> 'mimetype', ''), ';', 1)));
  v_raster boolean := v_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif');
  v_slot boolean;
BEGIN
  IF NEW.metadata IS NULL OR NEW.bucket_id NOT IN ('public-assets', 'private-assets') THEN
    RETURN NEW;
  END IF;

  SELECT s.max_bytes INTO v_max FROM private.upload_slots s WHERE s.path = NEW.name;
  v_slot := FOUND;

  IF NOT v_slot THEN
    IF TG_OP = 'UPDATE' AND NEW.metadata IS NOT DISTINCT FROM OLD.metadata THEN
      RETURN NEW;
    END IF;
    v_max := CASE
      WHEN v_raster THEN 20971520
      WHEN v_type = 'image/svg+xml' THEN 1048576
      WHEN v_type = 'font/woff2' THEN 2097152
      WHEN v_type = 'text/vtt' THEN 1048576
      WHEN v_type = 'application/pdf' THEN 52428800
      WHEN v_type IN ('video/mp4', 'video/webm') THEN 524288000
    END;
  END IF;

  IF (v_slot AND NOT v_raster) OR v_max IS NULL THEN
    RAISE EXCEPTION 'The file is not of an allowed type' USING ERRCODE = '22023';
  END IF;

  IF COALESCE((NEW.metadata ->> 'size')::bigint, (NEW.metadata ->> 'contentLength')::bigint, 0) > v_max THEN
    RAISE EXCEPTION 'The file is larger than the % bytes allowed', v_max USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_entity_size () RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_new jsonb := pg_catalog.to_jsonb(NEW);
  v_old jsonb := CASE WHEN TG_OP = 'UPDATE' THEN pg_catalog.to_jsonb(OLD) ELSE '{}'::jsonb END;
  v_column text;
  v_limit integer;
  v_question text;
BEGIN
  FOR v_column, v_limit IN
    SELECT *
    FROM (
      VALUES
        ('first_name', 400), ('last_name', 400),
        ('name', 4096), ('short_name', 4096), ('color', 4096), ('image', 4096), ('subtype', 4096),
        ('info', 65536), ('custom_data', 65536), ('answers', 1048576)
    ) AS limits (col, max_bytes)
  LOOP
    CONTINUE WHEN (v_new -> v_column) IS NOT DISTINCT FROM (v_old -> v_column);
    IF pg_catalog.octet_length((v_new -> v_column)::text) > v_limit THEN
      RAISE EXCEPTION 'entity_too_large: %.% is over % bytes', TG_TABLE_NAME, v_column, v_limit
        USING ERRCODE = '22001';
    END IF;
  END LOOP;

  IF pg_catalog.jsonb_typeof(v_new -> 'answers') = 'object' AND (v_new -> 'answers') IS DISTINCT FROM (v_old -> 'answers') THEN
    SELECT a.key INTO v_question
    FROM pg_catalog.jsonb_each(v_new -> 'answers') AS a
    WHERE pg_catalog.octet_length(a.value::text) > 65536
      AND a.value IS DISTINCT FROM (v_old -> 'answers' -> a.key)
    LIMIT 1;
    IF v_question IS NOT NULL THEN
      RAISE EXCEPTION 'entity_too_large: %.answers.% is over 65536 bytes', TG_TABLE_NAME, pg_catalog.left(v_question, 36)
        USING ERRCODE = '22001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_entity_admin_columns () RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
BEGIN
  IF current_user = 'authenticated'
     AND NEW.custom_data IS DISTINCT FROM OLD.custom_data
     AND NOT public.user_can('entity', NEW.id, 'entity.edit_immutable', left(TG_TABLE_NAME, -1)::public.entity_type) THEN
    RAISE EXCEPTION 'entity_admin_column: custom_data of %.% row % is changed by an administrator only',
      TG_TABLE_SCHEMA, TG_TABLE_NAME, NEW.id
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_entity_admin_columns
BEFORE UPDATE OF custom_data ON public.organizations FOR EACH ROW
EXECUTE FUNCTION public.enforce_entity_admin_columns ();

CREATE TRIGGER enforce_entity_admin_columns
BEFORE UPDATE OF custom_data ON public.candidates FOR EACH ROW
EXECUTE FUNCTION public.enforce_entity_admin_columns ();

CREATE TRIGGER enforce_entity_admin_columns
BEFORE UPDATE OF custom_data ON public.factions FOR EACH ROW
EXECUTE FUNCTION public.enforce_entity_admin_columns ();

CREATE TRIGGER enforce_entity_admin_columns
BEFORE UPDATE OF custom_data ON public.alliances FOR EACH ROW
EXECUTE FUNCTION public.enforce_entity_admin_columns ();
