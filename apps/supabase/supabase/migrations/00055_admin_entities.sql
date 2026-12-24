--------------------------------------------------------------------------------
-- The functions the Admin App creates, edits and deletes entities with
--
-- WHAT IT ADDS. The functions admin_save_entity, admin_entity_deletion and admin_delete_entity, for `authenticated`, and the two private functions they share. The audit log takes a new action, `entity.delete`.
--
-- WHAT IT CHANGES. Nothing that is stored: the check on the audit log's action is replaced by one that admits one more value.
--
-- WHAT IT LEAVES. The column grants and the policies of the entity tables are as they were: an entity's own editor can write nothing more than before.
--------------------------------------------------------------------------------
ALTER TABLE public.admin_audit_log
DROP CONSTRAINT admin_audit_log_action_check;

ALTER TABLE public.admin_audit_log
ADD CONSTRAINT admin_audit_log_action_check CHECK (
  action IN (
    'entity.update',
    'entity.confirm',
    'entity.unconfirm',
    'entity.image',
    'address.change',
    'link.send',
    'link.copy',
    'invitation.reissue',
    'invitation.address',
    'invitation.create',
    'editor.detach',
    'identifier.reveal',
    'answers.write',
    'nominations.write',
    'profile.write',
    'nomination.confirm',
    'nomination.unconfirm',
    'nomination.symbol',
    'nomination.parent',
    'nomination.merge',
    'nomination.delete',
    'entity.create',
    'entity.delete',
    'name.reject',
    'name.approve'
  )
  OR entity_id IS NULL
);

--------------------------------------------------------------------------------
-- entity_type_of_collection: the entity type a collection of entities holds
--
-- Raises SQLSTATE 42501 when the caller does not hold `project.edit_entities` on the project, and 22023 for anything but `organizations`, `candidates`, `factions` or `alliances`. Every function of this file asks it first.
--
-- SECURITY INVOKER: user_can reads the caller's own grants.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.entity_type_of_collection (p_project_id uuid, p_collection text) RETURNS public.entity_type LANGUAGE plpgsql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'Editing the entities of the project is not allowed' USING ERRCODE = '42501';
  END IF;
  IF p_collection IS NULL OR p_collection NOT IN ('organizations', 'candidates', 'factions', 'alliances') THEN
    RAISE EXCEPTION 'No collection of entities: %', p_collection USING ERRCODE = '22023';
  END IF;
  RETURN left(p_collection, -1)::public.entity_type;
END;
$$;

--------------------------------------------------------------------------------
-- admin_save_entity: create or save one organization, candidate, faction or alliance as an administrator
--
-- p_values holds column values by column name; a column left out keeps its value, or takes its default in a new row, and a JSON null clears one. `answers`, of an organization or a candidate, is merged over the stored answers by question id, a JSON null removing one.
--
-- p_id is NULL for a new row. For a stored one p_expected_version is the `updated_at` it was read with.
--
-- Returns `{"id", "updated_at"}`.
--
-- Refusals: 42501 without `project.edit_entities`, or without `entity.confirm` when p_values names `confirmed`; 22023 for a collection, a column or a value's shape the function does not take, or a missing version; P0002 for a row the project does not have; OV007 for a row written since it was read; 23514 for an organization of another project; OV015 for a faction moved to another organization while it is nominated; and whatever the tables' own triggers refuse, an answer to a draft question (OV011) among them.
--
-- Each kind of change adds its row to public.admin_audit_log as an administrator's change of a contestant does: `entity.create` for a new row, else `entity.update`, `entity.image`, `profile.write` for the colour, `entity.confirm` or `entity.unconfirm`, and `answers.write` with the question ids. They name what changed and never a value.
--
-- SECURITY DEFINER with an empty search_path, because the entities' own editors share the `authenticated` role and hold no UPDATE on `sort_order`, `external_id` and `organization_id` (303-column-grants.sql). The permission and the project are checked here, on every path.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_save_entity (
  p_project_id uuid,
  p_collection text,
  p_id uuid,
  p_values jsonb,
  p_expected_version timestamptz DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_type public.entity_type := private.entity_type_of_collection(p_project_id, p_collection);
  v_allowed text[] := ARRAY['short_name', 'info', 'color', 'image', 'sort_order', 'subtype', 'custom_data', 'confirmed', 'external_id']
    || CASE v_type
      WHEN 'candidate' THEN ARRAY['first_name', 'last_name', 'answers']
      WHEN 'organization' THEN ARRAY['name', 'answers']
      WHEN 'faction' THEN ARRAY['name', 'organization_id']
      ELSE ARRAY['name']
    END;
  v_values jsonb := p_values;
  v_old jsonb;
  v_new jsonb;
  v_names text;
  v_changed text[];
  v_answers text[];
  v_id uuid;
  v_key text;
  v_value jsonb;
BEGIN
  IF jsonb_typeof(p_values) IS DISTINCT FROM 'object' OR p_values = '{}'::jsonb THEN
    RAISE EXCEPTION 'admin_save_entity: the values must be a JSON object with a column' USING ERRCODE = '22023';
  END IF;
  FOR v_key, v_value IN SELECT * FROM jsonb_each(p_values)
  LOOP
    IF NOT v_key = ANY (v_allowed) THEN
      RAISE EXCEPTION 'admin_save_entity: % is not a column this function sets', v_key USING ERRCODE = '22023';
    END IF;
    IF NOT (CASE
      WHEN v_key IN ('first_name', 'last_name') THEN jsonb_typeof(v_value) = 'string' AND private.blank_trimmed(v_value #>> '{}') <> ''
      WHEN v_key = 'confirmed' THEN jsonb_typeof(v_value) = 'boolean'
      WHEN v_key = 'organization_id' THEN jsonb_typeof(v_value) = 'string'
      WHEN v_key = 'answers' THEN jsonb_typeof(v_value) = 'object'
      WHEN v_key IN ('subtype', 'external_id') THEN jsonb_typeof(v_value) IN ('string', 'null')
      WHEN v_key = 'sort_order' THEN jsonb_typeof(v_value) IN ('number', 'null')
      ELSE jsonb_typeof(v_value) IN ('object', 'null')
    END) THEN
      RAISE EXCEPTION 'admin_save_entity: the value of % has the wrong shape', v_key USING ERRCODE = '22023';
    END IF;
  END LOOP;
  IF p_id IS NULL AND NOT p_values ?& (CASE v_type
    WHEN 'candidate' THEN ARRAY['first_name', 'last_name']
    WHEN 'faction' THEN ARRAY['organization_id']
    ELSE '{}'::text[]
  END) THEN
    RAISE EXCEPTION 'admin_save_entity: a new row lacks a column it must have' USING ERRCODE = '22023';
  END IF;
  IF p_id IS NOT NULL AND p_expected_version IS NULL THEN
    RAISE EXCEPTION 'admin_save_entity: the version is required' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(p_values -> 'image') = 'object' THEN
    PERFORM public.validate_image(p_values -> 'image');
  END IF;
  IF p_values ? 'confirmed' AND NOT COALESCE(public.user_can('project', p_project_id, 'entity.confirm'), false) THEN
    RAISE EXCEPTION 'admin_save_entity: confirming is not allowed' USING ERRCODE = '42501';
  END IF;
  IF p_values ? 'organization_id' AND NOT EXISTS (
    SELECT 1 FROM public.organizations o WHERE o.id = (p_values ->> 'organization_id')::uuid AND o.project_id = p_project_id
  ) THEN
    RAISE EXCEPTION 'admin_save_entity: the organization is not one of the project' USING ERRCODE = 'check_violation';
  END IF;

  IF p_id IS NOT NULL THEN
    EXECUTE format('SELECT to_jsonb(r) FROM public.%I r WHERE r.id = $1 AND r.project_id = $2 FOR UPDATE', p_collection)
      INTO v_old USING p_id, p_project_id;
    IF v_old IS NULL THEN
      RAISE EXCEPTION 'admin_save_entity: no such row in the project' USING ERRCODE = 'P0002';
    END IF;
  END IF;
  IF v_type = 'faction' AND v_values ->> 'organization_id' <> v_old ->> 'organization_id' THEN
    PERFORM private.structure_change_refused(ARRAY(
      SELECT n.id FROM public.nominations n WHERE n.faction_id = p_id AND n.parent_nomination_id IS NOT NULL ORDER BY n.id
    ));
  END IF;
  IF v_values ? 'answers' THEN
    v_values := v_values || jsonb_build_object('answers', (
      SELECT COALESCE(jsonb_object_agg(a.key, a.value), '{}'::jsonb)
      FROM jsonb_each(COALESCE(NULLIF(v_old -> 'answers', 'null'::jsonb), '{}'::jsonb) || (p_values -> 'answers')) AS a(key, value)
      WHERE a.value <> 'null'::jsonb
    ));
  END IF;

  IF p_id IS NULL THEN
    v_values := v_values || jsonb_build_object('project_id', p_project_id);
    SELECT string_agg(quote_ident(k.key), ', ') INTO v_names FROM jsonb_object_keys(v_values) AS k(key);
    EXECUTE format(
      'INSERT INTO public.%1$I AS r (%2$s) SELECT %2$s FROM jsonb_populate_record(NULL::public.%1$I, $1) RETURNING to_jsonb(r)',
      p_collection, v_names
    ) INTO v_new USING v_values;
  ELSE
    -- Naming the version makes enforce_row_version compare it and set_updated_at replace it.
    v_values := v_values || jsonb_build_object('updated_at', p_expected_version);
    SELECT string_agg(format('%1$I = v.%1$I', k.key), ', ') INTO v_names FROM jsonb_object_keys(v_values) AS k(key);
    EXECUTE format(
      'UPDATE public.%1$I r SET %2$s FROM jsonb_populate_record(NULL::public.%1$I, $1) v WHERE r.id = $2 RETURNING to_jsonb(r)',
      p_collection, v_names
    ) INTO v_new USING v_values, p_id;
  END IF;
  v_id := (v_new ->> 'id')::uuid;

  v_changed := ARRAY(
    SELECT k.key
    FROM jsonb_object_keys(p_values) AS k(key)
    WHERE NULLIF(v_new -> k.key, 'null'::jsonb) IS DISTINCT FROM NULLIF(v_old -> k.key, 'null'::jsonb)
    ORDER BY k.key
  );
  v_answers := ARRAY(
    SELECT a.key
    FROM jsonb_object_keys(COALESCE(p_values -> 'answers', '{}'::jsonb)) AS a(key)
    WHERE v_new -> 'answers' -> a.key IS DISTINCT FROM v_old -> 'answers' -> a.key
    ORDER BY a.key
  );
  IF p_id IS NULL THEN
    PERFORM private.audit_record(p_project_id, v_type, v_id, 'entity.create', array_remove(array_remove(v_changed, 'answers'), 'confirmed'));
  ELSE
    IF v_changed && ARRAY(SELECT c FROM unnest(v_allowed) AS c WHERE c NOT IN ('image', 'color', 'confirmed', 'answers')) THEN
      PERFORM private.audit_record(p_project_id, v_type, v_id, 'entity.update', ARRAY(
        SELECT c FROM unnest(v_changed) AS c WHERE c NOT IN ('image', 'color', 'confirmed', 'answers')
      ));
    END IF;
    IF 'image' = ANY (v_changed) THEN
      PERFORM private.audit_record(p_project_id, v_type, v_id, 'entity.image', ARRAY['image']);
    END IF;
    IF 'color' = ANY (v_changed) THEN
      PERFORM private.audit_record(p_project_id, v_type, v_id, 'profile.write', ARRAY['color']);
    END IF;
  END IF;
  -- A new row is unconfirmed unless it was given confirmed.
  IF p_values ? 'confirmed' AND (v_new -> 'confirmed') <> COALESCE(v_old -> 'confirmed', 'false'::jsonb) THEN
    PERFORM private.audit_record(
      p_project_id, v_type, v_id,
      CASE WHEN (v_new ->> 'confirmed')::boolean THEN 'entity.confirm' ELSE 'entity.unconfirm' END,
      ARRAY['confirmed']
    );
  END IF;
  IF cardinality(v_answers) > 0 THEN
    PERFORM private.audit_record(p_project_id, v_type, v_id, 'answers.write', v_answers);
  END IF;

  RETURN jsonb_build_object('id', v_id, 'updated_at', v_new -> 'updated_at');
END;
$$;

--------------------------------------------------------------------------------
-- entity_nomination_ids: the nominations that go when an entity is deleted
--
-- The entity's own, and for an organization those of its factions, which go with it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.entity_nomination_ids (p_type public.entity_type, p_id uuid) RETURNS uuid[] LANGUAGE sql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
  SELECT ARRAY(
    SELECT n.id
    FROM public.nominations n
    WHERE CASE p_type
      WHEN 'candidate' THEN n.candidate_id = p_id
      WHEN 'organization' THEN n.organization_id = p_id
        OR n.faction_id IN (SELECT f.id FROM public.factions f WHERE f.organization_id = p_id)
      WHEN 'faction' THEN n.faction_id = p_id
      ELSE n.alliance_id = p_id
    END
  );
$$;

--------------------------------------------------------------------------------
-- admin_entity_deletion: what deleting an organization, a candidate, a faction or an alliance does
--
-- Returns the counts, each 0 where it does not apply:
-- - `answers`: the questions the entity has answered.
-- - `nominations`: its nominations, those of an organization's factions among them.
-- - `factions`: the factions of an organization.
-- - `accounts`: the users who may edit it, whose accounts stay and lose it.
-- - `invitations`: the unclaimed invitations to edit it.
-- - `listedNominations`: the nominations of others that are listed under one of its own. An entity with any is not deleted.
--
-- Refusals: 42501 and 22023 as entity_type_of_collection says, P0002 for a row the project does not have.
--
-- SECURITY DEFINER with an empty search_path, because no API role may read public.grants.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_entity_deletion (p_project_id uuid, p_collection text, p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_type public.entity_type := private.entity_type_of_collection(p_project_id, p_collection);
  v_row jsonb;
  v_ids uuid[];
  v_nominations uuid[];
BEGIN
  EXECUTE format('SELECT to_jsonb(r) FROM public.%I r WHERE r.id = $1 AND r.project_id = $2', p_collection)
    INTO v_row USING p_id, p_project_id;
  IF v_row IS NULL THEN
    RAISE EXCEPTION 'admin_entity_deletion: no such row in the project' USING ERRCODE = 'P0002';
  END IF;
  v_ids := CASE v_type WHEN 'organization' THEN ARRAY(SELECT f.id FROM public.factions f WHERE f.organization_id = p_id) ELSE '{}' END;
  v_nominations := private.entity_nomination_ids(v_type, p_id);

  RETURN jsonb_build_object(
    'answers', (SELECT count(*) FROM jsonb_object_keys(COALESCE(NULLIF(v_row -> 'answers', 'null'::jsonb), '{}'::jsonb))),
    'nominations', cardinality(v_nominations),
    'factions', cardinality(v_ids),
    'accounts', (
      SELECT count(DISTINCT g.user_id)
      FROM public.grants g
      WHERE g.scope = 'entity' AND g.target_type = v_type AND g.target_id = p_id
    ),
    'invitations', (
      SELECT count(*)
      FROM public.invitations i
      WHERE i.scope = 'entity' AND i.target_type = v_type AND i.target_id = p_id AND i.claimed_at IS NULL
    ),
    'listedNominations', (
      SELECT count(*)
      FROM public.nominations n
      WHERE n.parent_nomination_id = ANY (v_nominations) AND n.id <> ALL (v_nominations)
    )
  );
END;
$$;

--------------------------------------------------------------------------------
-- admin_delete_entity: delete an organization, a candidate, a faction or an alliance, if it still does what the caller was shown
--
-- p_expected is what admin_entity_deletion answered. When it answers anything else now, the delete is refused with OV007. An entity under whose nomination others are listed is refused with 23503. The nominations and factions go by their foreign keys, and the grants, the invitations and the stored files by the tables' own triggers (cleanup_grants_on_delete, cleanup_entity_storage_files).
--
-- The entity, and each faction that goes with an organization, adds one `entity.delete` row to public.admin_audit_log, which outlives it.
--
-- Other refusals: 42501, 22023 and P0002 as admin_entity_deletion gives them. SECURITY DEFINER for its reason.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_delete_entity (
  p_project_id uuid,
  p_collection text,
  p_id uuid,
  p_expected jsonb
) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_type public.entity_type := private.entity_type_of_collection(p_project_id, p_collection);
  v_now jsonb;
BEGIN
  -- The row is locked before it is counted: a nomination or a faction that names it waits for the end of the delete.
  EXECUTE format('SELECT 1 FROM public.%I WHERE id = $1 AND project_id = $2 FOR UPDATE', p_collection)
    USING p_id, p_project_id;
  v_now := public.admin_entity_deletion(p_project_id, p_collection, p_id);
  IF v_now IS DISTINCT FROM p_expected THEN
    RAISE EXCEPTION 'admin_delete_entity: what the delete does has changed since it was shown' USING ERRCODE = 'OV007';
  END IF;
  IF (v_now ->> 'listedNominations')::integer > 0 THEN
    RAISE EXCEPTION 'admin_delete_entity: nominations of others are listed under the entity' USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF v_type = 'organization' THEN
    PERFORM private.audit_record(p_project_id, 'faction', f.id, 'entity.delete', '{}')
    FROM public.factions f
    WHERE f.organization_id = p_id;
  END IF;
  PERFORM private.audit_record(p_project_id, v_type, p_id, 'entity.delete', '{}');
  EXECUTE format('DELETE FROM public.%I WHERE id = $1 AND project_id = $2', p_collection) USING p_id, p_project_id;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.entity_type_of_collection (uuid, text),
private.entity_nomination_ids (public.entity_type, uuid),
public.admin_save_entity (uuid, text, uuid, jsonb, timestamptz),
public.admin_entity_deletion (uuid, text, uuid),
public.admin_delete_entity (uuid, text, uuid, jsonb)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION public.admin_save_entity (uuid, text, uuid, jsonb, timestamptz),
public.admin_entity_deletion (uuid, text, uuid),
public.admin_delete_entity (uuid, text, uuid, jsonb) TO authenticated;
