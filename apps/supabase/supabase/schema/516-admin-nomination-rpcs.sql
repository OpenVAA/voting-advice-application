-- Nominations as an administrator sets them
--
-- - private.admin_parent_nomination() - the nomination of any kind of parent at one contest, found or created
-- - admin_save_nomination() - add or edit one nomination of an entity of any type
-- - admin_delete_nomination() - remove one nomination
--
-- Depends on:
-- - 011-validation-functions.sql (nomination_shape_rule, nomination_requests_parent), 104-nominations.sql
-- - 301-auth-functions.sql (user_can, private.entity_project_id, private.nomination_id_in_contest, private.nominations_listed_under)
-- - 503-entity-rpcs.sql (private.nomination_symbol_checked, private.parent_nomination_resolved, private.nomination_parent_target)
-- - 507-admin-contestant-rpcs.sql (private.audit_record), 510-tenancy-rpcs.sql (private.require_project_permission), 522-official-list-rpcs.sql (private.nomination_publish)
--------------------------------------------------------------------------------
-- admin_parent_nomination: the nomination of any kind of parent at ONE contest, found or created
--
-- As private.parent_nomination_resolved, which it asks for an organization and an alliance, and for a faction too: a faction without a nomination at the contest gets one under its own organization's, which is created as well where it is missing. `created` counts the nominations it inserted, each unconfirmed. A parent of a type the election's nomination shape refuses is refused with SQLSTATE OV016, and one of another project with 22023.
--
-- SECURITY INVOKER: every insert meets the policies of public.nominations as the caller's own.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admin_parent_nomination (
  p_project_id uuid,
  p_parent_type public.entity_type,
  p_parent_id uuid,
  p_election_id uuid,
  p_constituency_id uuid,
  p_election_round integer,
  OUT nomination_id uuid,
  OUT created integer
) LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_resolved record;
  v_organization_id uuid;
BEGIN
  IF (
    SELECT public.nomination_shape_rule(e.nomination_shape, p_parent_type)
    FROM public.elections e
    WHERE e.id = p_election_id
  ) IS DISTINCT FROM 'admitted' THEN
    RAISE EXCEPTION 'admin_save_nomination: the election admits no nomination of a parent of this type' USING ERRCODE = 'OV016';
  END IF;

  IF p_parent_type <> 'faction' THEN
    v_resolved := private.parent_nomination_resolved(
      p_project_id, p_parent_type, p_parent_id, p_election_id, p_constituency_id, p_election_round,
      'admin_save_nomination', 'the nomination');
    nomination_id := v_resolved.nomination_id;
    created := v_resolved.created::integer;
    RETURN;
  END IF;

  SELECT f.organization_id INTO v_organization_id
  FROM public.factions f
  WHERE f.id = p_parent_id AND f.project_id = p_project_id;
  IF v_organization_id IS NULL THEN
    RAISE EXCEPTION 'admin_save_nomination: the parent is no entity of the project' USING ERRCODE = '22023';
  END IF;
  created := 0;
  nomination_id := private.nomination_id_in_contest(p_parent_type, p_parent_id, p_election_id, p_constituency_id, p_election_round);
  IF nomination_id IS NULL THEN
    v_resolved := private.admin_parent_nomination(
      p_project_id, 'organization', v_organization_id, p_election_id, p_constituency_id, p_election_round);
    INSERT INTO public.nominations (project_id, faction_id, election_id, constituency_id, election_round, parent_nomination_id)
    VALUES (p_project_id, p_parent_id, p_election_id, p_constituency_id, p_election_round, v_resolved.nomination_id)
    RETURNING id INTO nomination_id;
    created := v_resolved.created + 1;
  END IF;
END;
$$;

--------------------------------------------------------------------------------
-- admin_save_nomination: add one nomination of a candidate, an organization, a faction or an alliance, or edit one
--
-- p_nomination describes the whole nomination:
-- - `election_id`, `constituency_id`: uuids, required. The constituency is one of the election's.
-- - `election_round`: an integer of at least 1; null or absent, the stored round, or for a new nomination the election's current one.
-- - `election_symbol`: a string or null, as private.nomination_symbol_checked takes it.
-- - `parent`: `{"kind": "none"}`, `{"kind": "entity", "entity_type", "entity_id"}` or, in an edit, `{"kind": "keep"}`: the same parent at the nomination's contest, or the same requested one. A candidate stands under an organization or a faction, an organization under an alliance and a faction always under its own organization, so the key is not read for a faction or an alliance. A parent with no nomination at the contest gets an unconfirmed one.
-- - `confirmed`: a boolean, optional. A new nomination is unconfirmed unless it says otherwise. An edit that leaves it out keeps the confirmation, unless the nomination moves under a parent that is not confirmed.
-- - `confirm_parents`: a boolean, optional. True, with `confirmed` true: the nominations it stands under and their entities are confirmed too (private.nomination_publish).
--
-- p_id names a nomination of the entity to edit, with the `updated_at` it was read with in p_expected_version; null adds one.
--
-- Returns `{"id", "updated_at", "parents_created"}`.
--
-- Refusals: 42501 without `project.edit_nominations`, or without `nomination.confirm` when `confirmed` is true; 22023 for a value of another shape, an entity or a parent of another project, or confirming a nomination that asks for a parent; P0002 for a nomination that is not the entity's; OV007 for one written since it was read; OV016 when the election's nomination shape admits no nomination of the entity's or the parent's type; OV008 when it requires a parent and there is none; OV005 for a move to another contest while other nominations are listed under it; OV018 for confirming it under a parent that is not confirmed; OV019, for a caller without `nomination.confirm`, for a confirmed nomination that has confirmed ones under it; 23505 for a second nomination under the same parent at the same contest; and 23514 for a constituency that is not the election's.
--
-- Adds one `nominations.write` row to public.admin_audit_log naming the nomination, and a `nomination.confirm` or `nomination.unconfirm` row when the save changes whether it is confirmed.
--
-- SECURITY INVOKER: the policies, the column grants and the triggers of public.nominations decide every write.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_save_nomination (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_nomination jsonb,
  p_id uuid DEFAULT NULL,
  p_expected_version timestamptz DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_old public.nominations;
  v_old_parent public.nominations;
  v_new public.nominations;
  v_election public.elections;
  v_rule public.nomination_admission;
  v_election_id uuid;
  v_constituency_id uuid;
  v_round integer;
  v_symbol text;
  v_kind text;
  v_parent_type public.entity_type;
  v_parent_id uuid;
  v_target record;
  v_parent record;
  v_parents_created integer := 0;
  v_confirmed boolean;
  v_moved boolean;
BEGIN
  PERFORM private.require_project_permission('admin_save_nomination', p_project_id, 'project.edit_nominations');
  IF private.entity_project_id(p_entity_type, p_entity_id) IS DISTINCT FROM p_project_id THEN
    RAISE EXCEPTION 'admin_save_nomination: the entity is not one of the project' USING ERRCODE = '22023';
  END IF;
  v_kind := p_nomination -> 'parent' ->> 'kind';
  IF jsonb_typeof(p_nomination) IS DISTINCT FROM 'object'
     OR NOT COALESCE(pg_input_is_valid(p_nomination ->> 'election_id', 'uuid'), false)
     OR NOT COALESCE(pg_input_is_valid(p_nomination ->> 'constituency_id', 'uuid'), false)
     OR COALESCE(jsonb_typeof(p_nomination -> 'election_symbol'), 'null') NOT IN ('string', 'null')
     OR COALESCE(jsonb_typeof(p_nomination -> 'confirmed'), 'boolean') <> 'boolean'
     OR COALESCE(jsonb_typeof(p_nomination -> 'confirm_parents'), 'boolean') <> 'boolean'
     OR COALESCE(jsonb_typeof(p_nomination -> 'election_round'), 'null') NOT IN ('number', 'null')
     OR NOT pg_input_is_valid(COALESCE(p_nomination ->> 'election_round', '1'), 'integer')
     OR (p_id IS NOT NULL AND p_expected_version IS NULL) THEN
    RAISE EXCEPTION 'admin_save_nomination: the nomination has the wrong shape' USING ERRCODE = '22023';
  END IF;
  IF p_entity_type IN ('faction', 'alliance') THEN
    v_kind := 'none';
  ELSIF v_kind IS NULL OR v_kind NOT IN ('none', 'entity', 'keep') OR (v_kind = 'keep' AND p_id IS NULL)
     OR (v_kind = 'entity' AND NOT (
       CASE p_entity_type
         WHEN 'candidate' THEN p_nomination -> 'parent' ->> 'entity_type' IN ('organization', 'faction')
         ELSE p_nomination -> 'parent' ->> 'entity_type' = 'alliance'
       END IS TRUE
       AND COALESCE(pg_input_is_valid(p_nomination -> 'parent' ->> 'entity_id', 'uuid'), false)
     )) THEN
    RAISE EXCEPTION 'admin_save_nomination: the parent has the wrong shape' USING ERRCODE = '22023';
  END IF;

  IF p_id IS NOT NULL THEN
    SELECT n.* INTO v_old
    FROM public.nominations n
    WHERE n.id = p_id
      AND n.project_id = p_project_id
      AND n.entity_type = p_entity_type
      AND p_entity_id IN (n.candidate_id, n.organization_id, n.faction_id, n.alliance_id)
    FOR UPDATE;
    IF v_old.id IS NULL THEN
      RAISE EXCEPTION 'admin_save_nomination: no such nomination of the entity' USING ERRCODE = 'P0002';
    END IF;
    -- now() is the transaction's own time: an import that unconfirmed the nomination with its party wrote it itself.
    IF v_old.updated_at NOT IN (p_expected_version, now()) THEN
      RAISE EXCEPTION 'admin_save_nomination: the nomination has changed since it was read' USING ERRCODE = 'OV007';
    END IF;
    SELECT n.* INTO v_old_parent FROM public.nominations n WHERE n.id = v_old.parent_nomination_id;
  END IF;

  v_election_id := (p_nomination ->> 'election_id')::uuid;
  v_constituency_id := (p_nomination ->> 'constituency_id')::uuid;
  v_symbol := private.nomination_symbol_checked(p_nomination ->> 'election_symbol', 'admin_save_nomination', 'the nomination');
  v_confirmed := (p_nomination ->> 'confirmed')::boolean;
  SELECT e.* INTO v_election FROM public.elections e WHERE e.id = v_election_id AND e.project_id = p_project_id;
  IF v_election.id IS NULL THEN
    RAISE EXCEPTION 'admin_save_nomination: the election is not one of the project' USING ERRCODE = '22023';
  END IF;
  v_round := COALESCE((p_nomination ->> 'election_round')::integer, v_old.election_round, v_election.current_round, 1);
  v_rule := public.nomination_shape_rule(v_election.nomination_shape, p_entity_type);
  IF v_rule IS NULL OR v_rule = 'refused' THEN
    RAISE EXCEPTION 'admin_save_nomination: the election admits no nomination of this type' USING ERRCODE = 'OV016';
  END IF;
  IF v_confirmed AND NOT COALESCE(public.user_can('project', p_project_id, 'nomination.confirm'), false) THEN
    RAISE EXCEPTION 'admin_save_nomination: confirming is not allowed' USING ERRCODE = '42501';
  END IF;

  v_moved := v_old.id IS NOT NULL
    AND (v_old.election_id, v_old.constituency_id, COALESCE(v_old.election_round, 1)) IS DISTINCT FROM (v_election_id, v_constituency_id, v_round);
  IF v_moved AND private.nominations_listed_under(ARRAY[p_id]) THEN
    RAISE EXCEPTION 'admin_save_nomination: other nominations are listed under the nomination' USING ERRCODE = 'OV005';
  END IF;

  IF p_entity_type = 'faction' THEN
    v_parent_type := 'organization';
    SELECT f.organization_id INTO v_parent_id FROM public.factions f WHERE f.id = p_entity_id;
  ELSIF v_kind = 'entity' THEN
    v_parent_type := (p_nomination -> 'parent' ->> 'entity_type')::public.entity_type;
    v_parent_id := (p_nomination -> 'parent' ->> 'entity_id')::uuid;
  ELSIF v_kind = 'keep' AND v_old_parent.id IS NOT NULL THEN
    v_parent_type := v_old_parent.entity_type;
    v_parent_id := COALESCE(v_old_parent.organization_id, v_old_parent.faction_id, v_old_parent.alliance_id);
  END IF;
  v_target := private.nomination_parent_target(
    CASE WHEN v_parent_id IS NULL THEN v_kind ELSE 'entity' END, NULL, v_old.custom_data, NULL);
  IF v_parent_id IS NULL THEN
    IF v_rule = 'parent_required' AND NOT public.nomination_requests_parent(v_target.custom_data) THEN
      RAISE EXCEPTION 'admin_save_nomination: the election needs the nomination to have a parent' USING ERRCODE = 'OV008';
    END IF;
  ELSIF NOT v_moved AND v_old_parent.entity_type = v_parent_type
     AND v_parent_id IN (v_old_parent.organization_id, v_old_parent.faction_id, v_old_parent.alliance_id) THEN
    -- The parent can hold several nominations at the contest: an unchanged one stays the one it was.
    v_target.parent_nomination_id := v_old_parent.id;
  ELSE
    v_parent := private.admin_parent_nomination(p_project_id, v_parent_type, v_parent_id, v_election_id, v_constituency_id, v_round);
    v_target.parent_nomination_id := v_parent.nomination_id;
    v_parents_created := v_parent.created;
  END IF;
  IF v_confirmed AND public.nomination_requests_parent(v_target.custom_data) THEN
    RAISE EXCEPTION 'admin_save_nomination: a nomination that asks for a parent cannot be confirmed' USING ERRCODE = '22023';
  END IF;
  IF v_confirmed AND (p_nomination ->> 'confirm_parents')::boolean AND v_target.parent_nomination_id IS NOT NULL THEN
    PERFORM private.nomination_publish(p_project_id, v_target.parent_nomination_id);
  END IF;

  IF p_id IS NULL THEN
    INSERT INTO public.nominations (
      project_id, candidate_id, organization_id, faction_id, alliance_id,
      election_id, constituency_id, election_round, election_symbol, parent_nomination_id
    )
    VALUES (
      p_project_id,
      CASE p_entity_type WHEN 'candidate' THEN p_entity_id END,
      CASE p_entity_type WHEN 'organization' THEN p_entity_id END,
      CASE p_entity_type WHEN 'faction' THEN p_entity_id END,
      CASE p_entity_type WHEN 'alliance' THEN p_entity_id END,
      v_election_id, v_constituency_id, v_round, v_symbol, v_target.parent_nomination_id
    )
    RETURNING * INTO v_new;
    -- `confirmed` is not in the INSERT grant.
    IF v_confirmed THEN
      UPDATE public.nominations n SET confirmed = true WHERE n.id = v_new.id RETURNING n.* INTO v_new;
    END IF;
  ELSE
    UPDATE public.nominations n
    SET
      election_id = v_election_id,
      constituency_id = v_constituency_id,
      election_round = v_round,
      election_symbol = v_symbol,
      parent_nomination_id = v_target.parent_nomination_id,
      custom_data = v_target.custom_data,
      confirmed = COALESCE(v_confirmed, n.confirmed)
    WHERE n.id = p_id
    RETURNING n.* INTO v_new;
  END IF;
  IF v_new.id IS NULL THEN
    RAISE EXCEPTION 'admin_save_nomination: the nomination could not be written' USING ERRCODE = '42501';
  END IF;

  IF v_confirmed AND NOT v_new.confirmed THEN
    RAISE EXCEPTION 'admin_save_nomination: the nomination is under a parent that is not confirmed' USING ERRCODE = 'OV018';
  END IF;

  PERFORM private.audit_record(p_project_id, p_entity_type, p_entity_id, 'nominations.write', ARRAY[v_new.id::text]);
  IF v_new.confirmed IS DISTINCT FROM COALESCE(v_old.confirmed, false) THEN
    PERFORM private.audit_record(
      p_project_id, p_entity_type, p_entity_id,
      CASE WHEN v_new.confirmed THEN 'nomination.confirm' ELSE 'nomination.unconfirm' END,
      ARRAY[v_new.id::text]);
  END IF;
  RETURN jsonb_build_object('id', v_new.id, 'updated_at', v_new.updated_at, 'parents_created', v_parents_created);
END;
$$;

--------------------------------------------------------------------------------
-- admin_delete_nomination: remove one nomination
--
-- Refusals: 42501 without `project.edit_nominations`; P0002 for a nomination the project does not have; OV007 for one written since it was read; OV005 while other nominations are listed under it. Adds one `nominations.write` row to public.admin_audit_log naming the nomination.
--
-- SECURITY INVOKER: the delete policy of public.nominations decides.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_delete_nomination (
  p_project_id uuid,
  p_id uuid,
  p_expected_version timestamptz
) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_old public.nominations;
BEGIN
  PERFORM private.require_project_permission('admin_delete_nomination', p_project_id, 'project.edit_nominations');
  SELECT n.* INTO v_old FROM public.nominations n WHERE n.id = p_id AND n.project_id = p_project_id FOR UPDATE;
  IF v_old.id IS NULL THEN
    RAISE EXCEPTION 'admin_delete_nomination: no such nomination in the project' USING ERRCODE = 'P0002';
  END IF;
  IF v_old.updated_at IS DISTINCT FROM p_expected_version THEN
    RAISE EXCEPTION 'admin_delete_nomination: the nomination has changed since it was read' USING ERRCODE = 'OV007';
  END IF;
  IF private.nominations_listed_under(ARRAY[p_id]) THEN
    RAISE EXCEPTION 'admin_delete_nomination: other nominations are listed under the nomination' USING ERRCODE = 'OV005';
  END IF;

  DELETE FROM public.nominations n WHERE n.id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'admin_delete_nomination: the nomination could not be deleted' USING ERRCODE = '42501';
  END IF;
  PERFORM private.audit_record(
    p_project_id, v_old.entity_type,
    COALESCE(v_old.candidate_id, v_old.organization_id, v_old.faction_id, v_old.alliance_id),
    'nominations.write', ARRAY[p_id::text]);
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.admin_parent_nomination (
  uuid,
  public.entity_type,
  uuid,
  uuid,
  uuid,
  integer
),
public.admin_save_nomination (
  uuid,
  public.entity_type,
  uuid,
  jsonb,
  uuid,
  timestamptz
),
public.admin_delete_nomination (uuid, uuid, timestamptz)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

-- The private function is called by one that runs as its caller.
GRANT
EXECUTE ON FUNCTION private.admin_parent_nomination (
  uuid,
  public.entity_type,
  uuid,
  uuid,
  uuid,
  integer
),
public.admin_save_nomination (
  uuid,
  public.entity_type,
  uuid,
  jsonb,
  uuid,
  timestamptz
),
public.admin_delete_nomination (uuid, uuid, timestamptz) TO authenticated;
