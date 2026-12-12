--------------------------------------------------------------------------------
-- A contestant's answer and property writes guarded by the entity row's version
--
-- WHAT IT ADDS. public.update_entity_properties(entity_type, uuid, jsonb, timestamptz), a SECURITY INVOKER function through which an entity's editor writes its names, image and colour: the columns the Contestant App writes and the column grants admit, the contestant editing lock asked first with SQLSTATE OV002, and the write made only while the row holds the `updated_at` the caller read. private.entity_write_refused, the refusal both writers raise when their guarded UPDATE wrote nothing: not found, OV007 for a row holding another version, 42501 for a row its policies refused. EXECUTE on both is revoked from PUBLIC and anon and granted to authenticated.
--
-- WHAT IT CHANGES. public.upsert_answers takes a required p_expected_version timestamptz before p_overwrite, writes only while the row holds it, refuses a NULL version with 22023 and a newer row with OV007, and returns `{ "answers", "updated_at" }` instead of the answers alone. Because its signature changes, the four-argument function is dropped and the five-argument one created, so no overload is left; EXECUTE is revoked from PUBLIC and anon and granted to authenticated. public.get_entity_user_data returns the row's `updated_at` as a fourteenth output column; because its return columns change, it is dropped and recreated with the same signature, and its REVOKE and GRANT are applied again.
--
-- WHAT IT LEAVES. Every table, policy and trigger, the contestant editing lock's bypass for a holder of `project.edit_entities`, and every other function.
--------------------------------------------------------------------------------

DROP FUNCTION public.upsert_answers (public.entity_type, uuid, jsonb, boolean);

DROP FUNCTION public.get_entity_user_data (uuid, public.entity_type, uuid);

--------------------------------------------------------------------------------
-- get_entity_user_data: the editable row of ONE entity the caller edits, or no row
--
-- Returns the row of the candidate or organization named by p_entity_type and p_entity_id when it lies in p_project_id and the caller holds an `(entity, <type>, <id>, editor)` grant on it, read from public.grants through private.caller_entity_ids. The entity is named by its type and id together, because the entity tables have independent primary keys and one uuid can name a candidate and an organization at once.
--
-- Returns no row -- never raises -- for an entity that is not the caller's, a type that does not match the id, an entity of another project and an id that does not exist, so the answer does not distinguish "does not exist" from "not yours". A faction or an alliance has no arm and returns no row.
--
-- One column list serves both types: `name` is NULL for a candidate, and `first_name` and `last_name` are NULL for an organization.
--
-- `updated_at` is the row's version: the value the caller's next upsert_answers or update_entity_properties of this entity passes as p_expected_version.
--
-- No parameter carries a DEFAULT: the project, the type and the id are each stated by the caller.
--
-- SECURITY INVOKER: the grant lookup is the one definer call on the path, and the row comes back only when the caller's own row-level security admits it too. The condition is `id IN (the caller's entity ids)` on the entity table itself, so a row that row-level security hides is not returned.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_entity_user_data (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS TABLE (
  id uuid,
  project_id uuid,
  name jsonb,
  short_name jsonb,
  info jsonb,
  color jsonb,
  image jsonb,
  sort_order integer,
  subtype text,
  custom_data jsonb,
  answers jsonb,
  first_name text,
  last_name text,
  updated_at timestamptz
) LANGUAGE sql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
  SELECT c.id, c.project_id, NULL::jsonb, c.short_name, c.info,
         c.color, c.image, c.sort_order, c.subtype,
         c.custom_data, c.answers,
         c.first_name, c.last_name, c.updated_at
  FROM public.candidates c
  WHERE p_entity_type = 'candidate'
    AND c.id = p_entity_id
    AND c.project_id = p_project_id
    AND c.id IN (SELECT private.caller_entity_ids (p_project_id, 'candidate'))
  UNION ALL
  SELECT o.id, o.project_id, o.name, o.short_name, o.info,
         o.color, o.image, o.sort_order, o.subtype,
         o.custom_data, o.answers,
         NULL::text, NULL::text, o.updated_at
  FROM public.organizations o
  WHERE p_entity_type = 'organization'
    AND o.id = p_entity_id
    AND o.project_id = p_project_id
    AND o.id IN (SELECT private.caller_entity_ids (p_project_id, 'organization'));
$$;

REVOKE
EXECUTE ON FUNCTION public.get_entity_user_data (uuid, public.entity_type, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.get_entity_user_data (uuid, public.entity_type, uuid) TO authenticated;

--------------------------------------------------------------------------------
-- entity_write_refused: the refusal of an entity editor's write that wrote no row
--
-- Called by upsert_answers and update_entity_properties when their version-guarded UPDATE wrote nothing, and always raises. It reads the row's `updated_at` as the caller sees it: no row the caller can read raises `Entity not found or access denied: <id>`; a row holding another version than p_expected_version raises SQLSTATE OV007 and `<p_function>: the entity has changed since it was read`; a row still holding it was refused by the row's policies or column grants and raises 42501 and `<p_function>: the entity cannot be edited by the caller`.
--
-- SECURITY INVOKER, so it sees what the caller's policies let it see; the two writers call it as their caller, so `authenticated` holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.entity_write_refused (
  p_function text,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_expected_version timestamptz
) RETURNS void LANGUAGE plpgsql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_current timestamptz;
BEGIN
  v_current := CASE p_entity_type
    WHEN 'candidate' THEN (SELECT c.updated_at FROM public.candidates c WHERE c.id = p_entity_id)
    WHEN 'organization' THEN (SELECT o.updated_at FROM public.organizations o WHERE o.id = p_entity_id)
  END;

  IF v_current IS NULL THEN
    RAISE EXCEPTION 'Entity not found or access denied: %', p_entity_id;
  END IF;

  IF v_current <> p_expected_version THEN
    RAISE EXCEPTION '%: the entity has changed since it was read', p_function
      USING ERRCODE = 'OV007';
  END IF;

  RAISE EXCEPTION '%: the entity cannot be edited by the caller', p_function
    USING ERRCODE = '42501';
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.entity_write_refused (text, public.entity_type, uuid, timestamptz)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.entity_write_refused (text, public.entity_type, uuid, timestamptz) TO authenticated;

--------------------------------------------------------------------------------
-- upsert_answers: atomic answer write for a single entity, guarded by the row's version
--
-- The entity is named by its type and id together, because the entity tables have independent primary keys and one UUID can name a candidate and an organization at once. The type selects the one table written: 'candidate' writes public.candidates and 'organization' writes public.organizations, the only two tables carrying an answers column. Any other type, and a NULL type, raises before any table is written.
--
-- p_expected_version is the `updated_at` the caller read, from get_entity_user_data or from the previous write's answer. The write is made only while the row still holds it. p_overwrite = true replaces the stored answers with p_answers; otherwise p_answers is merged over them. Either way, keys whose value is JSON null are dropped.
--
-- Returns `{ "answers", "updated_at" }`: the answers as stored and the row's new version, which the caller's next write of the entity passes as p_expected_version.
--
-- Refusals, asked in this order so each code names one cause:
-- - SQLSTATE 22023 when p_expected_version is NULL.
-- - While the entity's project's contestant editing is `locked` (`private.project_contestant_editing`), a caller that does not hold `project.edit_entities` on the project is refused before any table is written, with SQLSTATE OV002 and `upsert_answers: answers are locked in this project`. The entity's project is read as the caller: an entity the caller cannot read is not judged here.
-- - When no row was written, the row's `updated_at` is read as the caller sees it: a row the caller cannot read, or no row, raises `Entity not found or access denied: <id>`; a row holding another version raises SQLSTATE OV007 and `upsert_answers: the entity has changed since it was read`; a row still holding the version was refused by its policies and raises 42501. OV007 therefore means only that a newer row exists.
--
-- SECURITY INVOKER: the UPDATE is gated by the named table's RLS policies, so a caller can update only the answers of an entity those policies let them edit. A project editor and a project admin pass the lock and write as they do for a direct update.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.upsert_answers (
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_answers jsonb,
  p_expected_version timestamptz,
  p_overwrite boolean DEFAULT false
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_answers jsonb;
  v_project_id uuid;
  v_version timestamptz;
BEGIN
  IF p_expected_version IS NULL THEN
    RAISE EXCEPTION 'upsert_answers: p_expected_version is required'
      USING ERRCODE = '22023';
  END IF;

  v_project_id := CASE p_entity_type
    WHEN 'candidate' THEN (SELECT c.project_id FROM public.candidates c WHERE c.id = p_entity_id)
    WHEN 'organization' THEN (SELECT o.project_id FROM public.organizations o WHERE o.id = p_entity_id)
  END;

  IF v_project_id IS NOT NULL
     AND private.project_contestant_editing(v_project_id) = 'locked'
     AND NOT COALESCE(public.user_can('project', v_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'upsert_answers: answers are locked in this project'
      USING ERRCODE = 'OV002';
  END IF;

  CASE p_entity_type
    WHEN 'candidate' THEN
      UPDATE public.candidates
      SET answers = (
        SELECT COALESCE(jsonb_object_agg(k, v), '{}'::jsonb)
        FROM jsonb_each(
          CASE WHEN p_overwrite THEN '{}'::jsonb ELSE COALESCE(public.candidates.answers, '{}'::jsonb) END
          || COALESCE(p_answers, '{}'::jsonb)
        ) AS t(k, v)
        WHERE v IS NOT NULL AND v != 'null'::jsonb
      )
      WHERE id = p_entity_id
        AND updated_at = p_expected_version
      RETURNING public.candidates.answers, public.candidates.updated_at INTO v_answers, v_version;
    WHEN 'organization' THEN
      UPDATE public.organizations
      SET answers = (
        SELECT COALESCE(jsonb_object_agg(k, v), '{}'::jsonb)
        FROM jsonb_each(
          CASE WHEN p_overwrite THEN '{}'::jsonb ELSE COALESCE(public.organizations.answers, '{}'::jsonb) END
          || COALESCE(p_answers, '{}'::jsonb)
        ) AS t(k, v)
        WHERE v IS NOT NULL AND v != 'null'::jsonb
      )
      WHERE id = p_entity_id
        AND updated_at = p_expected_version
      RETURNING public.organizations.answers, public.organizations.updated_at INTO v_answers, v_version;
    ELSE
      RAISE EXCEPTION 'Entity type % has no answers', p_entity_type;
  END CASE;

  IF v_version IS NULL THEN
    PERFORM private.entity_write_refused('upsert_answers', p_entity_type, p_entity_id, p_expected_version);
  END IF;

  RETURN jsonb_build_object('answers', v_answers, 'updated_at', v_version);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.upsert_answers (
  public.entity_type,
  uuid,
  jsonb,
  timestamptz,
  boolean
)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.upsert_answers (
  public.entity_type,
  uuid,
  jsonb,
  timestamptz,
  boolean
) TO authenticated;

--------------------------------------------------------------------------------
-- update_entity_properties: an entity's editor's write of its names, image and colour, guarded by the row's version
--
-- p_properties is an object of the columns to set. A candidate takes `first_name` and `last_name` (strings) and `image` (an object or null); an organization takes `name`, `short_name` and `image` (an object or null) and `color` (an object or null). These are the columns the contestant application writes and the column grants admit. A key the object does not hold keeps its stored value.
--
-- p_expected_version is the `updated_at` the caller read, as for upsert_answers. Returns an object of the columns given, as stored, and `updated_at`, the row's new version.
--
-- Refusals, asked in this order so each code names one cause:
-- - SQLSTATE 22023: a NULL version, properties that are not an object or hold a key the type does not take or a value of another shape, and an entity type other than candidate and organization.
-- - OV002 and `update_entity_properties: editing is locked in this project`, while the project's contestant editing is `locked`, for a caller that does not hold `project.edit_entities` on the project, before anything is written.
-- - When no row was written, as upsert_answers: not found, OV007 for a row holding another version, 42501 for a row its policies refused.
-- - enforce_entity_immutability still applies: a changed name of a confirmed entity is refused with OV001.
--
-- SECURITY INVOKER: the row is written as the caller, so the entity tables' policies, column grants and triggers decide as they do for a direct update.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_entity_properties (
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_properties jsonb,
  p_expected_version timestamptz
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_allowed text[];
  v_key text;
  v_project_id uuid;
  v_row jsonb;
BEGIN
  IF p_expected_version IS NULL THEN
    RAISE EXCEPTION 'update_entity_properties: p_expected_version is required'
      USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(p_properties) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'update_entity_properties: p_properties must be an object'
      USING ERRCODE = '22023';
  END IF;

  v_allowed := CASE p_entity_type
    WHEN 'candidate' THEN ARRAY['first_name', 'last_name', 'image']
    WHEN 'organization' THEN ARRAY['name', 'short_name', 'image', 'color']
  END;

  IF v_allowed IS NULL THEN
    RAISE EXCEPTION 'update_entity_properties: the entity type must be candidate or organization'
      USING ERRCODE = '22023';
  END IF;

  FOR v_key IN SELECT jsonb_object_keys(p_properties) LOOP
    IF NOT v_key = ANY (v_allowed) THEN
      RAISE EXCEPTION 'update_entity_properties: % is not a column this function sets', v_key
        USING ERRCODE = '22023';
    END IF;

    IF NOT (CASE
      WHEN v_key IN ('first_name', 'last_name') THEN jsonb_typeof(p_properties -> v_key) = 'string'
      ELSE jsonb_typeof(p_properties -> v_key) IN ('object', 'null')
    END) THEN
      RAISE EXCEPTION 'update_entity_properties: the value of % has the wrong shape', v_key
        USING ERRCODE = '22023';
    END IF;
  END LOOP;

  v_project_id := CASE p_entity_type
    WHEN 'candidate' THEN (SELECT c.project_id FROM public.candidates c WHERE c.id = p_entity_id)
    WHEN 'organization' THEN (SELECT o.project_id FROM public.organizations o WHERE o.id = p_entity_id)
  END;

  IF v_project_id IS NOT NULL
     AND private.project_contestant_editing(v_project_id) = 'locked'
     AND NOT COALESCE(public.user_can('project', v_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'update_entity_properties: editing is locked in this project'
      USING ERRCODE = 'OV002';
  END IF;

  CASE p_entity_type
    WHEN 'candidate' THEN
      UPDATE public.candidates c
      SET
        first_name = CASE WHEN p_properties ? 'first_name' THEN p_properties ->> 'first_name' ELSE c.first_name END,
        last_name = CASE WHEN p_properties ? 'last_name' THEN p_properties ->> 'last_name' ELSE c.last_name END,
        image = CASE WHEN p_properties ? 'image' THEN NULLIF(p_properties -> 'image', 'null'::jsonb) ELSE c.image END
      WHERE c.id = p_entity_id
        AND c.updated_at = p_expected_version
      RETURNING jsonb_build_object('first_name', c.first_name, 'last_name', c.last_name, 'image', c.image, 'updated_at', c.updated_at)
      INTO v_row;
    WHEN 'organization' THEN
      UPDATE public.organizations o
      SET
        name = CASE WHEN p_properties ? 'name' THEN NULLIF(p_properties -> 'name', 'null'::jsonb) ELSE o.name END,
        short_name = CASE WHEN p_properties ? 'short_name' THEN NULLIF(p_properties -> 'short_name', 'null'::jsonb) ELSE o.short_name END,
        image = CASE WHEN p_properties ? 'image' THEN NULLIF(p_properties -> 'image', 'null'::jsonb) ELSE o.image END,
        color = CASE WHEN p_properties ? 'color' THEN NULLIF(p_properties -> 'color', 'null'::jsonb) ELSE o.color END
      WHERE o.id = p_entity_id
        AND o.updated_at = p_expected_version
      RETURNING jsonb_build_object('name', o.name, 'short_name', o.short_name, 'image', o.image, 'color', o.color, 'updated_at', o.updated_at)
      INTO v_row;
  END CASE;

  IF v_row IS NULL THEN
    PERFORM private.entity_write_refused('update_entity_properties', p_entity_type, p_entity_id, p_expected_version);
  END IF;

  RETURN (
    SELECT jsonb_object_agg(k, v)
    FROM jsonb_each(v_row) AS t(k, v)
    WHERE k = 'updated_at' OR p_properties ? k
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.update_entity_properties (public.entity_type, uuid, jsonb, timestamptz)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.update_entity_properties (public.entity_type, uuid, jsonb, timestamptz) TO authenticated;
