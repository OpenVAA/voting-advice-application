--------------------------------------------------------------------------------
-- Upload slots for an entity's own editor
--
-- WHAT IT CHANGES. An entity's editor (a candidate, a party) stores a file only at a path public.request_upload_slot issued to them, for one field, within ten minutes. A stored object at such a path is refused when it is larger than the field's limit (20 MiB for the image, a question's `settings.maxUploadBytes` for an answer) or is not declared as an image, and an entity's row may name the path only in the field it was issued for. The two entity-scope insert policies on storage.objects gain the slot conjunct.
--
-- WHAT IT LEAVES. Objects already stored, and an administrator's uploads, which need no slot. The buckets keep their own limit.
--
-- AFTER IT. A frontend from before this migration can no longer upload a contestant's image: deploy the two together.
--------------------------------------------------------------------------------
--------------------------------------------------------------------------------
-- private.upload_slots: the paths the database has allowed an entity's editor to upload to
--
-- One row per path. `field` names what the file is for: `image` for the entity's own image, or the id of an `image` question for an answer. `max_bytes` is that field's limit, copied when the slot is issued. A slot admits an upload until `expires_at`; its row stays after that, so the limit still applies to an object stored under it, and goes with its entity's project.
--
-- No API role reads or writes it: public.request_upload_slot writes it, and the definer functions below read it.
--------------------------------------------------------------------------------
CREATE TABLE private.upload_slots (
  path text PRIMARY KEY,
  user_id uuid NOT NULL,
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  entity_table text NOT NULL,
  entity_id uuid NOT NULL,
  field text NOT NULL,
  max_bytes bigint NOT NULL CHECK (max_bytes > 0),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX upload_slots_entity_field_idx ON private.upload_slots (entity_id, field);

ALTER TABLE private.upload_slots ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON private.upload_slots
FROM
  PUBLIC,
  anon,
  authenticated;

--------------------------------------------------------------------------------
-- request_upload_slot: allow the caller one upload for one field of an entity they edit
--
-- Answers `{"path": ..., "maxBytes": ...}`: the object path in `public-assets` the caller may upload one image to within ten minutes, and the most bytes it may hold. The path follows the upload convention, `<project>/<table>/<entity>/<uuid>.<ext>`, so the cleanup triggers treat the object like any other.
--
-- The limit is the field's. The entity's own image (`p_field` = `image`) takes 20 MiB. An answer (`p_field` = the id of an `image` question of the entity's project) takes that question's `settings.maxUploadBytes`, a whole number of bytes from 1 to 524288000 (the bucket's own limit), and 20 MiB when the question sets none or sets something else.
--
-- One file per field. A slot issued earlier for the same entity and field is removed, and the object stored under it is deleted unless the entity's row names it, so an editor who uploads again and again keeps one stored file per field beside the one the row names.
--
-- The caller must hold the entity-scope write that storage_path_can answers, so a locked project, a project that is not active and an entity of another editor are refused. An administrator needs no slot: the project-scope storage policies admit their uploads.
--
-- Raises 42501 when the caller is anonymous or may not write the entity's files, and 22023 for an extension outside the image set or a field that is neither `image` nor an image question of the project.
--------------------------------------------------------------------------------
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
    OR NOT public.storage_path_can('entity', v_project::text, v_table, p_entity_id::text, 'write')
  THEN
    RAISE EXCEPTION 'The caller may not store files for this entity' USING ERRCODE = '42501';
  END IF;

  IF p_field IS DISTINCT FROM 'image' THEN
    SELECT q.settings -> 'maxUploadBytes'
    INTO STRICT v_setting
    FROM public.questions q
    WHERE q.id::text = p_field
      AND q.project_id = v_project
      AND q.type = 'image';

    IF jsonb_typeof(v_setting) = 'number'
      AND (v_setting #>> '{}') ~ '^[0-9]{1,9}$'
      AND (v_setting #>> '{}')::bigint BETWEEN 1 AND 524288000
    THEN
      v_max := (v_setting #>> '{}')::bigint;
    END IF;
  END IF;

  FOR v_old IN
    DELETE FROM private.upload_slots s
    WHERE s.entity_id = p_entity_id
      AND s.field = p_field
    RETURNING s.path
  LOOP
    IF NOT (v_old.path = ANY (public.referenced_storage_paths(v_row))) THEN
      PERFORM public.delete_storage_object('public-assets', v_old.path);
    END IF;
  END LOOP;

  v_path := v_project::text || '/' || v_table || '/' || p_entity_id::text || '/' || gen_random_uuid()::text || '.' || p_extension;

  INSERT INTO private.upload_slots (path, user_id, project_id, entity_table, entity_id, field, max_bytes, expires_at)
  VALUES (v_path, v_user, v_project, v_table, p_entity_id, p_field, v_max, now() + interval '10 minutes');

  RETURN jsonb_build_object('path', v_path, 'maxBytes', v_max);
EXCEPTION
  WHEN no_data_found THEN
    RAISE EXCEPTION 'The field is neither the image nor an image question of the project' USING ERRCODE = '22023';
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.request_upload_slot (public.entity_type, uuid, text, text)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.request_upload_slot (public.entity_type, uuid, text, text) TO authenticated;

--------------------------------------------------------------------------------
-- private.upload_slot_open: has the caller a slot for this path that has not expired?
--
-- The conjunct the two entity-scope insert policies add to storage_path_can: an entity's editor stores a file only at a path request_upload_slot issued to them. Storage asks the insert policy for every upload, a replacement of an object included, so the update policies carry none. It reads the slot table as the owner, since no API role may.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.upload_slot_open (p_path text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM private.upload_slots s
    WHERE s.path = p_path
      AND s.user_id = (SELECT auth.uid())
      AND s.expires_at > now()
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.upload_slot_open (text)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.upload_slot_open (text) TO authenticated;

--------------------------------------------------------------------------------
-- private.enforce_upload_slot: BEFORE INSERT OR UPDATE trigger on storage.objects
--
-- Refuses an object stored at a slot's path that is larger than the slot's limit or is not declared as one of the six image types. Storage writes the row as its own role, past the row-level policies: first with the declared `contentLength` and `mimetype`, then with the stored `size`. Each write is judged by the larger figure it carries, so the limit is held here: with the row refused, Storage serves no object at the path.
--
-- A path with no slot is not judged: an administrator's upload has none.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.enforce_upload_slot () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_max bigint;
BEGIN
  IF NEW.metadata IS NULL OR NEW.bucket_id NOT IN ('public-assets', 'private-assets') THEN
    RETURN NEW;
  END IF;

  SELECT s.max_bytes INTO v_max FROM private.upload_slots s WHERE s.path = NEW.name;

  IF v_max IS NULL THEN
    RETURN NEW;
  END IF;

  IF COALESCE((NEW.metadata ->> 'size')::bigint, (NEW.metadata ->> 'contentLength')::bigint, 0) > v_max THEN
    RAISE EXCEPTION 'The file is larger than the % bytes its field allows', v_max USING ERRCODE = '22023';
  END IF;

  IF COALESCE(NEW.metadata ->> 'mimetype', '') NOT IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif') THEN
    RAISE EXCEPTION 'The file is not an image of an allowed type' USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.enforce_upload_slot ()
FROM
  PUBLIC,
  anon,
  authenticated;

CREATE TRIGGER enforce_upload_slot BEFORE INSERT
OR
UPDATE ON storage.objects FOR EACH ROW
EXECUTE FUNCTION private.enforce_upload_slot ();

--------------------------------------------------------------------------------
-- private.check_upload_slot_field: BEFORE INSERT OR UPDATE trigger on the entity tables
--
-- Refuses a row that names a slot's path anywhere but in the field the slot was issued for: the image of the slot's entity for an `image` slot, that entity's answer to the slot's question otherwise. Without it a file stored under one question's larger limit could be named as the image. A path with no slot is not judged.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.check_upload_slot_field () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_row jsonb := to_jsonb(NEW);
BEGIN
  IF EXISTS (
    SELECT 1
    FROM (
      SELECT 'image' AS field, p.path
      FROM unnest(ARRAY[v_row -> 'image' ->> 'path', v_row -> 'image' ->> 'pathDark']) AS p (path)
      UNION ALL
      SELECT a.key, p.path
      FROM jsonb_each(CASE WHEN jsonb_typeof(v_row -> 'answers') = 'object' THEN v_row -> 'answers' ELSE '{}'::jsonb END) AS a (key, value),
        LATERAL unnest(ARRAY[a.value -> 'value' ->> 'path', a.value -> 'value' ->> 'pathDark']) AS p (path)
      WHERE jsonb_typeof(a.value) = 'object' AND jsonb_typeof(a.value -> 'value') = 'object'
    ) AS named
    JOIN private.upload_slots s ON s.path = named.path
    WHERE s.entity_id <> NEW.id OR s.field <> named.field
  ) THEN
    RAISE EXCEPTION 'A stored file is named in another field than the one it was uploaded for' USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.check_upload_slot_field ()
FROM
  PUBLIC,
  anon,
  authenticated;

CREATE TRIGGER check_upload_slot_field BEFORE INSERT
OR
UPDATE ON public.candidates FOR EACH ROW
EXECUTE FUNCTION private.check_upload_slot_field ();

CREATE TRIGGER check_upload_slot_field BEFORE INSERT
OR
UPDATE ON public.organizations FOR EACH ROW
EXECUTE FUNCTION private.check_upload_slot_field ();

CREATE TRIGGER check_upload_slot_field BEFORE INSERT
OR
UPDATE ON public.factions FOR EACH ROW
EXECUTE FUNCTION private.check_upload_slot_field ();

CREATE TRIGGER check_upload_slot_field BEFORE INSERT
OR
UPDATE ON public.alliances FOR EACH ROW
EXECUTE FUNCTION private.check_upload_slot_field ();

DROP POLICY "entity_insert_public_assets" ON storage.objects;

CREATE POLICY "entity_insert_public_assets" ON storage.objects FOR INSERT TO authenticated
WITH
  CHECK (
    bucket_id = 'public-assets'
    AND (
      SELECT
        storage_path_can (
          'entity',
          (storage.foldername (storage.objects.name)) [1],
          (storage.foldername (storage.objects.name)) [2],
          (storage.foldername (storage.objects.name)) [3],
          'write'
        )
    )
    AND (
      SELECT
        private.upload_slot_open (storage.objects.name)
    )
  );

DROP POLICY "entity_insert_private_assets" ON storage.objects;

CREATE POLICY "entity_insert_private_assets" ON storage.objects FOR INSERT TO authenticated
WITH
  CHECK (
    bucket_id = 'private-assets'
    AND (
      SELECT
        storage_path_can (
          'entity',
          (storage.foldername (storage.objects.name)) [1],
          (storage.foldername (storage.objects.name)) [2],
          (storage.foldername (storage.objects.name)) [3],
          'write'
        )
    )
    AND (
      SELECT
        private.upload_slot_open (storage.objects.name)
    )
  );

