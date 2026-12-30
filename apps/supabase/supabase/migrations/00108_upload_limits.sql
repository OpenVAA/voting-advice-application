-- Upload limits: 20 MiB at most, a declared limit per image question, and names that say what the triggers do
--
-- WHAT IT CHANGES. An upload outside a slot takes at most 20 MiB whatever its type, a PDF and a video included, since no bucket takes more. public.request_upload_slot reads an image question's limit from `custom_data.maxUploadBytes`, a whole number from 1 to 20971520, and no longer from `settings`; it keeps an earlier slot's row while the entity's row names its path, and no longer writes the column `entity_table`, which is dropped. The trigger and function `enforce_upload_slot` on storage.objects become `enforce_upload_limits`, replaced in this one transaction, and `check_upload_slot_field` on the four entity tables becomes `validate_upload_slot_field`, fired on an insert and on an update of `image` or `answers` only. The index `upload_slots_entity_field_idx` becomes `idx_upload_slots_entity_field`.
--
-- WHAT IT ADDS. public.referenced_storage_fields, the one walk over the files a row names, which public.referenced_storage_paths and the slot-field trigger read; the trigger `validate_question_upload_limit` on public.questions, which refuses an image question a `maxUploadBytes` that is not a whole number from 1 to 20971520; the index `idx_upload_slots_project_id` on the slot table's foreign key.
--
-- WHAT IT LEAVES. The arguments and the answer of public.request_upload_slot, the storage policies, the buckets and every stored object. A value stored under an image question's `settings.maxUploadBytes` stays where it is and is not read: its slots take 20 MiB until the limit is set in `custom_data`.
--------------------------------------------------------------------------------
CREATE INDEX idx_upload_slots_project_id ON private.upload_slots (project_id);

ALTER INDEX private.upload_slots_entity_field_idx
RENAME TO idx_upload_slots_entity_field;

ALTER TABLE private.upload_slots
DROP COLUMN entity_table;

CREATE OR REPLACE FUNCTION public.referenced_storage_fields (p_row jsonb) RETURNS TABLE (field text, path text) LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT 'image', p_row -> 'image' ->> k.key
  FROM (VALUES ('path'), ('pathDark')) AS k (key)
  UNION ALL
  SELECT a.key, a.value -> 'value' ->> k.key
  FROM jsonb_each(CASE WHEN jsonb_typeof(p_row -> 'answers') = 'object' THEN p_row -> 'answers' ELSE '{}'::jsonb END) AS a
  CROSS JOIN (VALUES ('path'), ('pathDark')) AS k (key)
  WHERE jsonb_typeof(a.value -> 'value') = 'object';
$$;

REVOKE
EXECUTE ON FUNCTION public.referenced_storage_fields (jsonb)
FROM
  PUBLIC,
  anon,
  authenticated;

CREATE OR REPLACE FUNCTION public.referenced_storage_paths (p_row jsonb) RETURNS text[] LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT coalesce(array_agg(DISTINCT f.path) FILTER (WHERE f.path IS NOT NULL AND f.path <> ''), ARRAY[]::text[])
  FROM public.referenced_storage_fields(p_row) f;
$$;

CREATE OR REPLACE FUNCTION public.request_upload_slot (
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_field text,
  p_extension text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_table text;
  v_project uuid;
  v_row jsonb;
  v_max bigint := 20971520;
  v_setting jsonb;
  v_path text;
  v_old record;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'An upload slot needs a signed-in user' USING ERRCODE = '42501';
  END IF;

  IF p_extension IS NULL OR p_extension NOT IN ('jpg', 'jpeg', 'png', 'webp', 'gif', 'avif') THEN
    RAISE EXCEPTION 'An upload takes an image file' USING ERRCODE = '22023';
  END IF;

  v_table := CASE p_entity_type
    WHEN 'candidate' THEN 'candidates'
    WHEN 'organization' THEN 'organizations'
    WHEN 'faction' THEN 'factions'
    WHEN 'alliance' THEN 'alliances'
  END;

  EXECUTE format('SELECT to_jsonb(e) FROM public.%I e WHERE e.id = $1', v_table)
  INTO v_row
  USING p_entity_id;

  v_project := (v_row ->> 'project_id')::uuid;

  IF v_project IS NULL
    OR NOT (
      public.storage_path_can('entity', v_project::text, v_table, p_entity_id::text, 'write')
      OR public.storage_path_can('project', v_project::text, v_table, p_entity_id::text, 'write')
    )
  THEN
    RAISE EXCEPTION 'The caller may not store files for this entity' USING ERRCODE = '42501';
  END IF;

  IF p_field IS DISTINCT FROM 'image' THEN
    SELECT q.custom_data -> 'maxUploadBytes'
    INTO STRICT v_setting
    FROM public.questions q
    WHERE q.id::text = p_field
      AND q.project_id = v_project
      AND q.type = 'image';

    IF jsonb_typeof(v_setting) = 'number'
      AND (v_setting #>> '{}') ~ '^[0-9]{1,8}$'
      AND (v_setting #>> '{}')::bigint BETWEEN 1 AND 20971520
    THEN
      v_max := (v_setting #>> '{}')::bigint;
    END IF;
  END IF;

  FOR v_old IN
    DELETE FROM private.upload_slots s
    WHERE s.entity_id = p_entity_id
      AND s.field = p_field
      AND NOT (s.path = ANY (public.referenced_storage_paths(v_row)))
    RETURNING s.path
  LOOP
    PERFORM public.delete_storage_object('public-assets', v_old.path);
  END LOOP;

  v_path := v_project::text || '/' || v_table || '/' || p_entity_id::text || '/' || gen_random_uuid()::text || '.' || p_extension;

  INSERT INTO private.upload_slots (path, user_id, project_id, entity_id, field, max_bytes, expires_at)
  VALUES (v_path, v_user, v_project, p_entity_id, p_field, v_max, now() + interval '10 minutes');

  RETURN jsonb_build_object('path', v_path, 'maxBytes', v_max);
EXCEPTION
  WHEN no_data_found THEN
    RAISE EXCEPTION 'The field is neither the image nor an image question of the project' USING ERRCODE = '22023';
END;
$$;

DROP TRIGGER enforce_upload_slot ON storage.objects;

DROP FUNCTION private.enforce_upload_slot ();

CREATE OR REPLACE FUNCTION private.enforce_upload_limits () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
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
      WHEN v_raster OR v_type IN ('application/pdf', 'video/mp4', 'video/webm') THEN 20971520
      WHEN v_type = 'image/svg+xml' THEN 1048576
      WHEN v_type = 'font/woff2' THEN 2097152
      WHEN v_type = 'text/vtt' THEN 1048576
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

REVOKE
EXECUTE ON FUNCTION private.enforce_upload_limits ()
FROM
  PUBLIC,
  anon,
  authenticated;

CREATE TRIGGER enforce_upload_limits
BEFORE INSERT OR UPDATE ON storage.objects FOR EACH ROW
EXECUTE FUNCTION private.enforce_upload_limits ();

DROP TRIGGER check_upload_slot_field ON public.candidates;

DROP TRIGGER check_upload_slot_field ON public.organizations;

DROP TRIGGER check_upload_slot_field ON public.factions;

DROP TRIGGER check_upload_slot_field ON public.alliances;

DROP FUNCTION private.check_upload_slot_field ();

CREATE OR REPLACE FUNCTION private.validate_upload_slot_field () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.referenced_storage_fields(to_jsonb(NEW)) AS named
    JOIN private.upload_slots s ON s.path = named.path
    WHERE s.entity_id <> NEW.id OR s.field <> named.field
  ) THEN
    RAISE EXCEPTION 'A stored file is named in another field than the one it was uploaded for' USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.validate_upload_slot_field ()
FROM
  PUBLIC,
  anon,
  authenticated;

CREATE TRIGGER validate_upload_slot_field
BEFORE INSERT
OR
UPDATE OF image,
answers ON public.candidates FOR EACH ROW
EXECUTE FUNCTION private.validate_upload_slot_field ();

CREATE TRIGGER validate_upload_slot_field
BEFORE INSERT
OR
UPDATE OF image,
answers ON public.organizations FOR EACH ROW
EXECUTE FUNCTION private.validate_upload_slot_field ();

CREATE TRIGGER validate_upload_slot_field
BEFORE INSERT
OR
UPDATE OF image ON public.factions FOR EACH ROW
EXECUTE FUNCTION private.validate_upload_slot_field ();

CREATE TRIGGER validate_upload_slot_field
BEFORE INSERT
OR
UPDATE OF image ON public.alliances FOR EACH ROW
EXECUTE FUNCTION private.validate_upload_slot_field ();

CREATE OR REPLACE FUNCTION private.validate_question_upload_limit () RETURNS TRIGGER LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_limit jsonb := NEW.custom_data -> 'maxUploadBytes';
BEGIN
  IF NEW.type <> 'image' OR v_limit IS NULL OR v_limit = 'null'::jsonb THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.type = NEW.type AND OLD.custom_data -> 'maxUploadBytes' IS NOT DISTINCT FROM v_limit THEN
    RETURN NEW;
  END IF;

  IF jsonb_typeof(v_limit) <> 'number' OR (v_limit #>> '{}') !~ '^[0-9]{1,8}$' THEN
    RAISE EXCEPTION 'An image question''s maxUploadBytes must be a whole number of bytes from 1 to 20971520' USING ERRCODE = '22023';
  END IF;

  IF (v_limit #>> '{}')::bigint NOT BETWEEN 1 AND 20971520 THEN
    RAISE EXCEPTION 'An image question''s maxUploadBytes must be a whole number of bytes from 1 to 20971520' USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.validate_question_upload_limit ()
FROM
  PUBLIC,
  anon,
  authenticated;

CREATE TRIGGER validate_question_upload_limit
BEFORE INSERT
OR
UPDATE OF custom_data,
type ON public.questions FOR EACH ROW
EXECUTE FUNCTION private.validate_question_upload_limit ();
