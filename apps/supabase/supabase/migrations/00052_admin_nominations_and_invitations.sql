--------------------------------------------------------------------------------
-- Nominations and invitations as an administrator sets them in advance
--
-- WHAT IT ADDS. For `authenticated`: admin_save_nomination, admin_delete_nomination, admin_create_codes, admin_create_contestant and admin_invitation_audience. For the service role: admin_announcement_claim, with the table private.announcement_recipients. The audit log takes a new action, `invitation.announce`.
--
-- WHAT IT CHANGES. admin_get_nomination_panel answers for factions and alliances too, and tells how many nominations are listed under each. The read it shares with get_entity_nominations becomes private.entity_nominations; get_entity_nominations answers as before.
--
-- WHAT IT LEAVES. The policies, the column grants and the triggers of nominations and invitations, and every stored row, are as they were.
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
    'invitation.announce',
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
-- entity_nominations: the nominations of ONE entity of any type, as get_entity_nominations answers them
--
-- It asks nothing about the caller: get_entity_nominations and admin_get_nomination_panel (509-admin-nomination-review-rpcs.sql) ask who may read before they call it, so no API role holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.entity_nominations (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', n.id,
          'election_id', n.election_id, 'election_name', e.name,
          'constituency_id', n.constituency_id, 'constituency_name', c.name,
          'election_round', n.election_round, 'election_symbol', n.election_symbol,
          'confirmed', n.confirmed, 'custom_data', n.custom_data, 'updated_at', n.updated_at,
          'writable', private.nomination_writable(n, e, p_entity_type),
          'parent', CASE WHEN p.id IS NULL THEN NULL ELSE jsonb_build_object(
            'entity_type', p.entity_type,
            'entity_id', COALESCE(p.organization_id, p.faction_id, p.alliance_id),
            'name', COALESCE(po.name, pf.name, pa.name),
            'short_name', COALESCE(po.short_name, pf.short_name, pa.short_name)) END)
        ORDER BY n.sort_order NULLS LAST, n.id)
      FROM public.nominations n
      JOIN public.elections e ON e.id = n.election_id
      JOIN public.constituencies c ON c.id = n.constituency_id
      LEFT JOIN public.nominations p ON p.id = n.parent_nomination_id
      LEFT JOIN public.organizations po ON po.id = p.organization_id
      LEFT JOIN public.factions pf ON pf.id = p.faction_id
      LEFT JOIN public.alliances pa ON pa.id = p.alliance_id
      WHERE n.project_id = p_project_id
        AND (
          (p_entity_type = 'candidate' AND n.candidate_id = p_entity_id)
          OR (p_entity_type = 'organization' AND n.organization_id = p_entity_id)
          OR (p_entity_type = 'faction' AND n.faction_id = p_entity_id)
          OR (p_entity_type = 'alliance' AND n.alliance_id = p_entity_id)
        )
    ),
    '[]'::jsonb
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.entity_nominations (uuid, public.entity_type, uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION public.get_entity_nominations (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_entity_type IS NULL OR p_entity_id IS NULL
     OR (
       p_entity_type IN ('candidate', 'organization')
       AND (
         p_entity_id IN (SELECT private.caller_entity_ids(p_project_id, p_entity_type))
         OR (
           private.entity_project_id(p_entity_type, p_entity_id) = p_project_id
           AND COALESCE(public.user_can('project', p_project_id, 'project.edit_nominations'), false)
         )
       )
     ) IS NOT TRUE THEN
    RETURN NULL;
  END IF;

  RETURN private.entity_nominations(p_project_id, p_entity_type, p_entity_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_get_nomination_panel (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_entity_type IS NULL OR p_entity_id IS NULL
     OR (
       private.entity_project_id(p_entity_type, p_entity_id) = p_project_id
       AND COALESCE(public.user_can('project', p_project_id, 'project.edit_nominations'), false)
     ) IS NOT TRUE THEN
    RETURN NULL;
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        x.value || jsonb_build_object(
          'parent_status', CASE
            WHEN public.nomination_requests_parent(n.custom_data) THEN 'requested'
            WHEN p.id IS NULL THEN 'none'
            WHEN private.nomination_is_provisional(p) THEN 'provisional'
            ELSE 'linked'
          END,
          'parent_nomination_id', p.id,
          'parent_confirmed', p.confirmed,
          'parent_required', COALESCE(public.nomination_shape_rule(e.nomination_shape, n.entity_type) = 'parent_required', false),
          'listed_under', (SELECT count(*) FROM public.nominations c WHERE c.parent_nomination_id = n.id))
        ORDER BY x.ordinality)
      FROM jsonb_array_elements(private.entity_nominations(p_project_id, p_entity_type, p_entity_id))
        WITH ORDINALITY AS x (value, ordinality)
      JOIN public.nominations n ON n.id = (x.value ->> 'id')::uuid
      JOIN public.elections e ON e.id = n.election_id
      LEFT JOIN public.nominations p ON p.id = n.parent_nomination_id
    ),
    '[]'::jsonb
  );
END;
$$;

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
-- - `confirmed`: a boolean, optional. A new nomination is unconfirmed unless it says otherwise.
--
-- p_id names a nomination of the entity to edit, with the `updated_at` it was read with in p_expected_version; null adds one.
--
-- Returns `{"id", "updated_at", "parents_created"}`.
--
-- Refusals: 42501 without `project.edit_nominations`, or without `nomination.confirm` when `confirmed` is true; 22023 for a value of another shape, an entity or a parent of another project, or confirming a nomination that asks for a parent; P0002 for a nomination that is not the entity's; OV007 for one written since it was read; OV016 when the election's nomination shape admits no nomination of the entity's or the parent's type; OV008 when it requires a parent and there is none; OV005 for a move to another contest while other nominations are listed under it; 23505 for a second nomination under the same parent at the same contest; and 23514 for a constituency that is not the election's.
--
-- Adds one `nominations.write` row to public.admin_audit_log naming the nomination.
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
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_nominations'), false) THEN
    RAISE EXCEPTION 'admin_save_nomination: editing the nominations of the project is not allowed' USING ERRCODE = '42501';
  END IF;
  IF private.entity_project_id(p_entity_type, p_entity_id) IS DISTINCT FROM p_project_id THEN
    RAISE EXCEPTION 'admin_save_nomination: the entity is not one of the project' USING ERRCODE = '22023';
  END IF;
  v_kind := p_nomination -> 'parent' ->> 'kind';
  IF jsonb_typeof(p_nomination) IS DISTINCT FROM 'object'
     OR NOT COALESCE(pg_input_is_valid(p_nomination ->> 'election_id', 'uuid'), false)
     OR NOT COALESCE(pg_input_is_valid(p_nomination ->> 'constituency_id', 'uuid'), false)
     OR COALESCE(jsonb_typeof(p_nomination -> 'election_symbol'), 'null') NOT IN ('string', 'null')
     OR COALESCE(jsonb_typeof(p_nomination -> 'confirmed'), 'boolean') <> 'boolean'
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
    IF v_old.updated_at <> p_expected_version THEN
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

  PERFORM private.audit_record(p_project_id, p_entity_type, p_entity_id, 'nominations.write', ARRAY[v_new.id::text]);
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
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_nominations'), false) THEN
    RAISE EXCEPTION 'admin_delete_nomination: editing the nominations of the project is not allowed' USING ERRCODE = '42501';
  END IF;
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

--------------------------------------------------------------------------------
-- admin_invitation_allowed: refuse a caller who may not invite, and a registration mode the project does not allow for the type
--
-- 42501 without `project.edit_entities`, 22023 for a type other than candidate and organization, and OV017 when private.registration_mode_allowed refuses the mode or the project's Contestant App is closed: an invitation of a mode that is not allowed is honoured nowhere.
--
-- SECURITY DEFINER because the settings are read of a project the caller may not read, after the permission is checked.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admin_invitation_allowed (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_mode text
) RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'Inviting to the project is not allowed' USING ERRCODE = '42501';
  END IF;
  IF p_entity_type IS NULL OR p_entity_type NOT IN ('candidate', 'organization') THEN
    RAISE EXCEPTION 'Only candidates and organizations are invited' USING ERRCODE = '22023';
  END IF;
  IF private.project_contestant_app_closed(p_project_id)
     OR NOT private.registration_mode_allowed(p_project_id, p_entity_type::text, p_mode) THEN
    RAISE EXCEPTION 'The project does not allow the registration mode for the entity type' USING ERRCODE = 'OV017';
  END IF;
END;
$$;

--------------------------------------------------------------------------------
-- admin_create_codes: give each of the named candidates or organizations an invitation with a registration code
--
-- p_ids holds 1 to 1000 ids of one entity type. p_existing says what an entity that can already be reached gets:
-- - `skip`: nothing, when it has an editor's account or an open invitation.
-- - `replace`: a new code in place of its open codes, which stop working. One with an account or an open invitation by email gets nothing.
-- - `add`: a further code, whatever it has.
--
-- Returns an array in the order given, one `{"id", "outcome", "invitation_id", "code"}` per id: `created` with the code, or `account`, `invited` or `missing` (no such entity in the project) with nulls. The code is in the answer alone: the table holds its hash.
--
-- Refusals as private.admin_invitation_allowed gives them for the mode `code`, and 22023 for an argument of another shape. Records `invitation.create` for each new code, or `invitation.reissue` for one that replaces another.
--
-- SECURITY DEFINER with an empty search_path, because no API role may read public.grants. The calls of one project wait for each other, so two of them never both find an entity without a code.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_create_codes (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_ids uuid[],
  p_existing text
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_reached jsonb;
  v_created jsonb;
  v_new uuid[];
  v_replaced uuid[];
BEGIN
  PERFORM private.admin_invitation_allowed(p_project_id, p_entity_type, 'code');
  IF p_ids IS NULL OR cardinality(p_ids) NOT BETWEEN 1 AND 1000 OR array_position(p_ids, NULL) IS NOT NULL
     OR cardinality(p_ids) <> (SELECT count(DISTINCT x.id) FROM unnest(p_ids) AS x(id))
     OR p_existing IS NULL OR p_existing NOT IN ('skip', 'replace', 'add') THEN
    RAISE EXCEPTION 'admin_create_codes: 1 to 1000 different ids and one of skip, replace and add are needed' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('admin_create_codes:' || p_project_id::text, 0));

  SELECT jsonb_object_agg(x.id, CASE
      WHEN private.entity_project_id(p_entity_type, x.id) IS DISTINCT FROM p_project_id THEN 'missing'
      WHEN p_existing = 'add' THEN NULL
      WHEN EXISTS (
        SELECT 1 FROM public.grants g
        WHERE g.scope = 'entity' AND g.target_type = p_entity_type AND g.target_id = x.id AND g.role = 'editor'
      ) THEN 'account'
      WHEN EXISTS (
        SELECT 1 FROM public.invitations i
        WHERE i.scope = 'entity' AND i.target_type = p_entity_type AND i.target_id = x.id
          AND private.invitation_is_open(i)
          AND (p_existing = 'skip' OR i.email IS NOT NULL)
      ) THEN 'invited'
    END)
  INTO v_reached
  FROM unnest(p_ids) AS x(id);
  v_new := ARRAY(SELECT x.id FROM unnest(p_ids) WITH ORDINALITY AS x(id, n) WHERE v_reached ->> x.id::text IS NULL ORDER BY x.n);

  IF p_existing = 'replace' THEN
    WITH deleted AS (
      DELETE FROM public.invitations i
      WHERE i.scope = 'entity' AND i.target_type = p_entity_type AND i.target_id = ANY (v_new)
        AND i.project_id = p_project_id
        AND i.code_hash IS NOT NULL
        AND i.claimed_at IS NULL
      RETURNING i.target_id
    )
    SELECT array_agg(DISTINCT d.target_id) INTO v_replaced FROM deleted d;
  END IF;

  IF cardinality(v_new) > 0 THEN
    v_created := public.create_invitations(p_project_id, (
      SELECT jsonb_agg(jsonb_build_object('target_type', p_entity_type, 'target_id', x.id) ORDER BY x.n)
      FROM unnest(v_new) WITH ORDINALITY AS x(id, n)
    ), false);
    PERFORM private.audit_record(
      p_project_id, p_entity_type, x.id,
      CASE WHEN x.id = ANY (COALESCE(v_replaced, '{}'::uuid[])) THEN 'invitation.reissue' ELSE 'invitation.create' END,
      '{}')
    FROM unnest(v_new) AS x(id);
  END IF;

  RETURN (
    SELECT jsonb_agg(jsonb_build_object(
      'id', x.id,
      'outcome', COALESCE(v_reached ->> x.id::text, 'created'),
      'invitation_id', c.value -> 'id',
      'code', c.value -> 'code'
    ) ORDER BY x.n)
    FROM unnest(p_ids) WITH ORDINALITY AS x(id, n)
    LEFT JOIN jsonb_array_elements(COALESCE(v_created, '[]'::jsonb)) AS c(value) ON (c.value ->> 'target_id')::uuid = x.id
  );
END;
$$;

--------------------------------------------------------------------------------
-- admin_create_contestant: create one candidate or organization, with its nomination and its invitation
--
-- p_values as admin_save_entity takes it for a new row. p_nomination as admin_save_nomination takes it, or null for none. p_invitation is `{"mode": "email", "email"}`, `{"mode": "code"}` or null for none. Everything is written or nothing is, and nothing is sent.
--
-- Returns `{"id", "updated_at", "code", "parents_created"}`, the code null but for an invitation by code, which is shown nowhere else.
--
-- Refusals as admin_save_entity, admin_save_nomination, private.admin_invitation_allowed and, for the address, admin_create_invitation give them, and 22023 for an invitation of another shape.
--
-- SECURITY INVOKER: each of the functions it calls decides what the caller may do.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_create_contestant (
  p_project_id uuid,
  p_collection text,
  p_values jsonb,
  p_nomination jsonb DEFAULT NULL,
  p_invitation jsonb DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_type public.entity_type;
  v_saved jsonb;
  v_id uuid;
  v_nomination jsonb;
  v_code jsonb := 'null'::jsonb;
BEGIN
  IF p_collection IS NULL OR p_collection NOT IN ('candidates', 'organizations')
     OR COALESCE(p_invitation ->> 'mode', 'code') NOT IN ('code', 'email')
     OR (jsonb_typeof(p_invitation) <> 'null' AND p_invitation ->> 'mode' IS NULL) THEN
    RAISE EXCEPTION 'admin_create_contestant: a contestant of a known type and mode of invitation is needed' USING ERRCODE = '22023';
  END IF;
  v_type := left(p_collection, -1)::public.entity_type;

  v_saved := public.admin_save_entity(p_project_id, p_collection, NULL, p_values);
  v_id := (v_saved ->> 'id')::uuid;
  IF jsonb_typeof(p_nomination) <> 'null' THEN
    v_nomination := public.admin_save_nomination(p_project_id, v_type, v_id, p_nomination);
  END IF;
  CASE p_invitation ->> 'mode'
    WHEN 'code' THEN
      v_code := public.admin_create_codes(p_project_id, v_type, ARRAY[v_id], 'skip') -> 0 -> 'code';
    WHEN 'email' THEN
      PERFORM private.admin_invitation_allowed(p_project_id, v_type, 'email');
      PERFORM public.admin_create_invitation(v_type, v_id, p_invitation ->> 'email');
    ELSE NULL;
  END CASE;

  RETURN v_saved || jsonb_build_object('code', v_code, 'parents_created', COALESCE(v_nomination -> 'parents_created', '0'::jsonb));
END;
$$;

--------------------------------------------------------------------------------
-- admin_invitation_audience: how the named candidates or organizations can be reached
--
-- Returns the counts `{"entities", "accounts", "codes", "emails", "addresses"}`: the entities of the project among p_ids; those with an editor's account; those of the rest with an open invitation by code; those of the rest with one by email; and the different addresses admin_announcement_claim would mail to.
--
-- Refusals: 42501 without `project.edit_entities`, 22023 for another type of entity or more than 5000 ids.
--
-- SECURITY DEFINER with an empty search_path, because no API role may read public.grants.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_invitation_audience (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_ids uuid[]
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'admin_invitation_audience: inviting to the project is not allowed' USING ERRCODE = '42501';
  END IF;
  IF p_entity_type IS NULL OR p_entity_type NOT IN ('candidate', 'organization') OR p_ids IS NULL OR cardinality(p_ids) > 5000 THEN
    RAISE EXCEPTION 'admin_invitation_audience: candidates or organizations are needed, at most 5000' USING ERRCODE = '22023';
  END IF;

  RETURN (
    WITH reach AS (
      SELECT
        EXISTS (
          SELECT 1 FROM public.grants g
          WHERE g.scope = 'entity' AND g.target_type = p_entity_type AND g.target_id = x.id AND g.role = 'editor'
        ) AS account,
        EXISTS (
          SELECT 1 FROM public.invitations i
          WHERE i.scope = 'entity' AND i.target_type = p_entity_type AND i.target_id = x.id AND i.code_hash IS NOT NULL
            AND private.invitation_is_open(i)
        ) AS code,
        EXISTS (
          SELECT 1 FROM public.invitations i
          WHERE i.scope = 'entity' AND i.target_type = p_entity_type AND i.target_id = x.id AND i.email IS NOT NULL
            AND private.invitation_is_open(i)
        ) AS email
      FROM (SELECT DISTINCT u.id FROM unnest(p_ids) AS u(id)) x
      WHERE private.entity_project_id(p_entity_type, x.id) = p_project_id
    )
    SELECT jsonb_build_object(
      'entities', count(*),
      'accounts', count(*) FILTER (WHERE r.account),
      'codes', count(*) FILTER (WHERE r.code AND NOT r.account),
      'emails', count(*) FILTER (WHERE r.email AND NOT r.account),
      'addresses', (SELECT count(DISTINCT a.email) FROM private.announcement_addresses(p_project_id, p_entity_type, p_ids) a)
    )
    FROM reach r
  );
END;
$$;

--------------------------------------------------------------------------------
-- announcement_recipients: which address each announcement has been mailed to
--
-- One row per address an announcement was claimed for, so nobody is mailed twice for one request. The address is hashed by private.email_hash. admin_announcement_claim deletes the project's rows a month after they were written.
--
-- Only the SECURITY DEFINER functions of this file read or write it: row-level security is enabled with no policy and every API role's privileges are revoked.
--------------------------------------------------------------------------------
CREATE TABLE private.announcement_recipients (
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  email_hash text NOT NULL,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, request_id, email_hash)
);

ALTER TABLE private.announcement_recipients ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.announcement_recipients
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- announcement_addresses: the invited addresses of candidates or organizations, each with the entity it is invited to edit
--
-- Those of the open invitations by email whose registration mode the project allows, so a mail that tells where to ask for a sign-in link is true. An address on the placeholder domain is no mailbox and is left out.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.announcement_addresses (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_ids uuid[]
) RETURNS TABLE (email text, entity_id uuid) LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT i.email, i.target_id
  FROM public.invitations i
  WHERE i.project_id = p_project_id
    AND i.scope = 'entity'
    AND i.target_type = p_entity_type
    AND i.target_id = ANY (p_ids)
    AND i.email IS NOT NULL
    AND NOT private.is_placeholder_email(i.email)
    AND private.invitation_is_open(i)
    AND private.invitation_mode_allowed(i);
$$;

--------------------------------------------------------------------------------
-- admin_announcement_claim: take the next invited addresses an announcement is mailed to
--
-- Arguments: the administrator the Edge Function verified, the project, an id of the request that the page makes once, the entity type and ids chosen, and the most addresses to answer, clamped to 1..100 and 1 when NULL. The addresses are those of private.announcement_addresses that this request has not been claimed for, in their order. The claim is made before a mail is sent and is not undone when a send fails, so a request repeated after any failure mails nobody twice.
--
-- Returns `{"recipients", "remaining"}`: each recipient `{"email", "preferred_locale"}`, the locale of an account that has the address, as it is stored, or null; and how many addresses of the request are still unclaimed.
--
-- Adds an `invitation.announce` row to public.admin_audit_log for each entity whose invited address was claimed. Nothing is claimed and nothing remains for a null argument.
--
-- SECURITY DEFINER; the service role alone calls it, after the Edge Function has checked the administrator.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_announcement_claim (
  p_actor uuid,
  p_project_id uuid,
  p_request_id uuid,
  p_entity_type public.entity_type,
  p_ids uuid[],
  p_limit integer
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_claimed text[];
  v_remaining integer;
BEGIN
  IF p_project_id IS NULL OR p_request_id IS NULL THEN
    RETURN jsonb_build_object('recipients', '[]'::jsonb, 'remaining', 0);
  END IF;
  DELETE FROM private.announcement_recipients r
  WHERE r.project_id = p_project_id AND r.claimed_at < now() - interval '30 days';

  WITH claimed AS (
    INSERT INTO private.announcement_recipients (project_id, request_id, email_hash)
    SELECT p_project_id, p_request_id, private.email_hash(a.email)
    FROM (SELECT DISTINCT x.email FROM private.announcement_addresses(p_project_id, p_entity_type, p_ids) x) a
    WHERE NOT EXISTS (
      SELECT 1 FROM private.announcement_recipients r
      WHERE r.project_id = p_project_id AND r.request_id = p_request_id AND r.email_hash = private.email_hash(a.email)
    )
    ORDER BY a.email
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 1), 1), 100)
    ON CONFLICT DO NOTHING
    RETURNING email_hash
  )
  SELECT array_agg(c.email_hash) INTO v_claimed FROM claimed c;

  SELECT count(DISTINCT a.email) INTO v_remaining
  FROM private.announcement_addresses(p_project_id, p_entity_type, p_ids) a
  WHERE NOT EXISTS (
    SELECT 1 FROM private.announcement_recipients r
    WHERE r.project_id = p_project_id AND r.request_id = p_request_id AND r.email_hash = private.email_hash(a.email)
  );

  PERFORM private.audit_record_as(p_actor, p_project_id, p_entity_type, x.entity_id, 'invitation.announce', '{}')
  FROM (
    SELECT DISTINCT a.entity_id
    FROM private.announcement_addresses(p_project_id, p_entity_type, p_ids) a
    WHERE private.email_hash(a.email) = ANY (v_claimed)
  ) x;

  RETURN jsonb_build_object(
    'recipients', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'email', a.email,
        'preferred_locale', (
          SELECT u.raw_user_meta_data ->> 'preferred_locale' FROM auth.users u WHERE u.email = a.email ORDER BY u.created_at LIMIT 1
        )
      ) ORDER BY a.email)
      FROM (SELECT DISTINCT x.email FROM private.announcement_addresses(p_project_id, p_entity_type, p_ids) x) a
      WHERE private.email_hash(a.email) = ANY (v_claimed)
    ), '[]'::jsonb),
    'remaining', v_remaining
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.admin_parent_nomination (uuid, public.entity_type, uuid, uuid, uuid, integer),
private.admin_invitation_allowed (uuid, public.entity_type, text),
private.announcement_addresses (uuid, public.entity_type, uuid[]),
public.admin_save_nomination (uuid, public.entity_type, uuid, jsonb, uuid, timestamptz),
public.admin_delete_nomination (uuid, uuid, timestamptz),
public.admin_create_codes (uuid, public.entity_type, uuid[], text),
public.admin_create_contestant (uuid, text, jsonb, jsonb, jsonb),
public.admin_invitation_audience (uuid, public.entity_type, uuid[]),
public.admin_announcement_claim (uuid, uuid, uuid, public.entity_type, uuid[], integer)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

-- The two private functions are called by functions that run as their caller.
GRANT
EXECUTE ON FUNCTION private.admin_parent_nomination (uuid, public.entity_type, uuid, uuid, uuid, integer),
private.admin_invitation_allowed (uuid, public.entity_type, text),
public.admin_save_nomination (uuid, public.entity_type, uuid, jsonb, uuid, timestamptz),
public.admin_delete_nomination (uuid, uuid, timestamptz),
public.admin_create_codes (uuid, public.entity_type, uuid[], text),
public.admin_create_contestant (uuid, text, jsonb, jsonb, jsonb),
public.admin_invitation_audience (uuid, public.entity_type, uuid[]) TO authenticated;

GRANT
EXECUTE ON FUNCTION public.admin_announcement_claim (uuid, uuid, uuid, public.entity_type, uuid[], integer) TO service_role;
