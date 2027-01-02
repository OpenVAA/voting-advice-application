--------------------------------------------------------------------------------
-- An administrator's upload slot
--
-- WHAT IT CHANGES. public.request_upload_slot also issues a slot to a caller who holds the project-scope write on the entity's files, so an administrator who edits an entity through its own editor stores a file while the project is locked to its editors.
--
-- WHAT IT LEAVES. The slot table, the limits, the triggers and the storage policies.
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
    OR NOT (
      public.storage_path_can('entity', v_project::text, v_table, p_entity_id::text, 'write')
      OR public.storage_path_can('project', v_project::text, v_table, p_entity_id::text, 'write')
    )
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
