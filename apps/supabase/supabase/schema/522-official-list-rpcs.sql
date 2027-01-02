-- The official nomination list: what the Admin App compares a list with, and what it writes from the comparison
--
-- The list itself never reaches the database. The Admin App reads it in the browser, asks admin_match_identifiers whom its identifiers name, compares the rest with admin_official_list_data, and writes the administrator's choices with admin_apply_official_list.
--
-- - private.nomination_lines() - nominations and those above each
-- - private.require_official_list() - refuse a caller who may not confirm the project's nominations
-- - admin_official_list_data() - the candidates, nominations, constituencies and parties of one election
-- - private.birth_date_of() - the date of a stored birth date
-- - admin_match_identifiers() - the candidates that birth dates, ages on election day or other identifiers name
-- - private.nomination_publish() - confirm a nomination, its entity and everything they stand under
-- - admin_apply_official_list() - confirm, correct, add and unconfirm nominations, all or nothing
--
-- Depends on:
-- - 000-enums.sql (identity_identifier_kind), 104-nominations.sql, 307-audit-triggers.sql (private.audit_append)
-- - 506-invitation-rpcs.sql (private.identity_identifiers, private.identity_registrations, private.identifier_key)
-- - 507-admin-contestant-rpcs.sql (private.audit_record), 508-admin-contestant-service-rpcs.sql (private.admin_account_privileged)
-- - 510-tenancy-rpcs.sql (private.require_project_permission), 515-admin-entity-rpcs.sql (admin_save_entity), 516-admin-nomination-rpcs.sql (admin_save_nomination)
--------------------------------------------------------------------------------
-- nomination_lines: nominations and those above each
--
-- `start_id` is the nomination a line starts from, at `depth` 0. `ready`: the nomination and its entity are both confirmed. `waiting`: the nomination asks for a parent that is not in the system, so it cannot be confirmed.
--
-- SECURITY INVOKER: it is read inside functions that decide what the caller may see.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_lines (p_nomination_ids uuid[]) RETURNS TABLE (
  start_id uuid,
  id uuid,
  entity_type public.entity_type,
  entity_id uuid,
  depth integer,
  ready boolean,
  waiting boolean
) LANGUAGE sql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
  WITH RECURSIVE line AS (
    SELECT s.id AS start_id, s.id, 0 AS depth FROM unnest(p_nomination_ids) AS s (id)
    UNION ALL
    SELECT l.start_id, n.parent_nomination_id, l.depth + 1
    FROM line l
    JOIN public.nominations n ON n.id = l.id
    WHERE n.parent_nomination_id IS NOT NULL
  )
  SELECT
    l.start_id,
    n.id,
    n.entity_type,
    COALESCE(n.candidate_id, n.organization_id, n.faction_id, n.alliance_id),
    l.depth,
    n.confirmed AND COALESCE(c.confirmed, o.confirmed, f.confirmed, a.confirmed, false),
    public.nomination_requests_parent(n.custom_data)
  FROM line l
  JOIN public.nominations n ON n.id = l.id
  LEFT JOIN public.candidates c ON c.id = n.candidate_id
  LEFT JOIN public.organizations o ON o.id = n.organization_id
  LEFT JOIN public.factions f ON f.id = n.faction_id
  LEFT JOIN public.alliances a ON a.id = n.alliance_id;
$$;

--------------------------------------------------------------------------------
-- require_official_list: refuse a caller who may not confirm the project's nominations
--
-- Raises 42501 without `project.edit_entities`, `project.edit_nominations` and `nomination.confirm`.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.require_official_list (p_project_id uuid) RETURNS void LANGUAGE plpgsql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_project_permission('require_official_list', p_project_id, 'project.edit_entities');
  PERFORM private.require_project_permission('require_official_list', p_project_id, 'project.edit_nominations');
  PERFORM private.require_project_permission('require_official_list', p_project_id, 'nomination.confirm');
END;
$$;

--------------------------------------------------------------------------------
-- admin_official_list_data: what an official list of an election's candidates is compared with
--
-- p_election_id null reads the project's first election. Null when the project has no such election. Otherwise
-- - `elections`: `{ "id", "name" }` of every election; `election`: `{ "id", "round", "parent_required" }` of the one read, at its current round;
-- - `constituencies`: `{ "id", "name", "short_name", "external_id" }` of those the election is held in; `organizations`: the same of every party;
-- - `candidates`: `{ "id", "first_name", "last_name", "external_id" }` of the project;
-- - `nominations`: the candidates' nominations at the round, `{ "id", "candidate_id", "constituency_id", "organization_id", "election_symbol", "updated_at", "confirmed", "public", "waiting" }`. `organization_id` is the party the candidate stands under, through a faction too. `public`: the nomination, the candidate and everything they stand under are confirmed. `waiting`: something in that line does.
--
-- SECURITY DEFINER after private.require_official_list, so that no policy is evaluated for each of thousands of rows.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_official_list_data (
  p_project_id uuid,
  p_election_id uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_election public.elections;
  v_round integer;
BEGIN
  PERFORM private.require_official_list(p_project_id);

  SELECT e.* INTO v_election
  FROM public.elections e
  WHERE e.project_id = p_project_id AND (p_election_id IS NULL OR e.id = p_election_id)
  ORDER BY e.sort_order NULLS LAST, e.id
  LIMIT 1;
  IF v_election.id IS NULL THEN
    RETURN NULL;
  END IF;
  v_round := COALESCE(v_election.current_round, 1);

  RETURN jsonb_build_object(
    'elections', (
      SELECT jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name) ORDER BY e.sort_order NULLS LAST, e.id)
      FROM public.elections e
      WHERE e.project_id = p_project_id
    ),
    'election', jsonb_build_object(
      'id', v_election.id,
      'round', v_round,
      'parent_required', COALESCE(public.nomination_shape_rule(v_election.nomination_shape, 'candidate') = 'parent_required', false)
    ),
    'constituencies', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'short_name', c.short_name, 'external_id', c.external_id
      ) ORDER BY c.sort_order NULLS LAST, c.id), '[]'::jsonb)
      FROM public.constituencies c
      WHERE c.id IN (
        SELECT gc.constituency_id
        FROM public.election_constituency_groups eg
        JOIN public.constituency_group_constituencies gc ON gc.constituency_group_id = eg.constituency_group_id
        WHERE eg.election_id = v_election.id
      )
    ),
    'organizations', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', o.id, 'name', o.name, 'short_name', o.short_name, 'external_id', o.external_id
      ) ORDER BY o.sort_order NULLS LAST, o.id), '[]'::jsonb)
      FROM public.organizations o
      WHERE o.project_id = p_project_id AND NOT o.is_test
    ),
    'candidates', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', c.id, 'first_name', c.first_name, 'last_name', c.last_name, 'external_id', c.external_id
      ) ORDER BY c.last_name, c.first_name, c.id), '[]'::jsonb)
      FROM public.candidates c
      WHERE c.project_id = p_project_id AND NOT c.is_test
    ),
    'nominations', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', n.id,
        'candidate_id', n.candidate_id,
        'constituency_id', n.constituency_id,
        'organization_id', l.organization_id,
        'election_symbol', n.election_symbol,
        'updated_at', n.updated_at,
        'confirmed', n.confirmed,
        'public', l.is_public,
        'waiting', l.is_waiting
      ) ORDER BY n.created_at, n.id), '[]'::jsonb)
      FROM public.nominations n
      JOIN (
        SELECT
          a.start_id,
          (array_agg(a.entity_id) FILTER (WHERE a.entity_type = 'organization'))[1] AS organization_id,
          bool_and(a.ready) AS is_public,
          bool_or(a.waiting) AS is_waiting
        FROM private.nomination_lines(ARRAY(
          SELECT x.id FROM public.nominations x WHERE x.election_id = v_election.id AND x.candidate_id IS NOT NULL AND NOT x.is_test
        )) AS a
        GROUP BY a.start_id
      ) AS l ON l.start_id = n.id
      WHERE n.project_id = p_project_id
        AND n.election_id = v_election.id
        AND n.candidate_id IS NOT NULL
        AND COALESCE(n.election_round, 1) = v_round
    )
  );
END;
$$;

--------------------------------------------------------------------------------
-- birth_date_of: the date a stored birth date's match key is of
--
-- A key of eight digits is read as year, month and day. Anything else, and a day there is not, is NULL.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.birth_date_of (p_match_key text) RETURNS date LANGUAGE plpgsql IMMUTABLE
SET
  search_path = '' AS $$
BEGIN
  IF p_match_key !~ '^[0-9]{8}$' THEN
    RETURN NULL;
  END IF;
  RETURN make_date(substr(p_match_key, 1, 4)::int, substr(p_match_key, 5, 2)::int, substr(p_match_key, 7, 2)::int);
EXCEPTION
  WHEN datetime_field_overflow OR invalid_datetime_format THEN
    RETURN NULL;
END;
$$;

--------------------------------------------------------------------------------
-- admin_match_identifiers: the project's candidates whom a list's personal identifiers name
--
-- p_kind is a kind private.identity_identifiers keeps, `birth_date` or `other`, and p_values the list's values, at most 5000, compared by private.identifier_key. A birth date is given as year, month and day. Among birth dates, a whole number of at most three digits is an age in full years on the date of the election p_election_id, and names the candidates whose birth date gives that age then.
--
-- Returns `{ "matches": [{ "index", "ids" }], "unidentified": [<candidate id>] }`: for each value that names anybody, its place in p_values from 0 and the candidates; and the candidates none of whose accounts has an identifier of the kind. An account stands for the candidate its identity registered in the project while it still edits it, and otherwise for every candidate it edits. A match confirms the value asked, so the audit row names the candidates matched.
--
-- A privileged account (private.admin_account_privileged) is matched only for the candidate its identity registered in this project, and is otherwise as one without an identifier. admin_identifier_reveal refuses such an account altogether: it shows every identifier the account has, while a match here says only that a value the administrator already holds is that of somebody who identified themselves for this project.
--
-- Records one `nominations.compare` row of the project in public.admin_audit_log, with the kind, how many values were asked and matched, and the ids of the candidates matched.
--
-- Refusals: 42501 as private.require_official_list; 22023 for another kind, for no list of at most 5000, or for an age when p_election_id is no election of the project with a date.
--
-- SECURITY DEFINER because no API role reads the identifiers or public.grants.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_match_identifiers (
  p_project_id uuid,
  p_kind text,
  p_values text[],
  p_election_id uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_matches jsonb;
  v_unidentified jsonb;
  v_election_date date;
BEGIN
  PERFORM private.require_official_list(p_project_id);
  IF p_kind IS NULL OR p_kind NOT IN ('birth_date', 'other') OR p_values IS NULL OR cardinality(p_values) > 5000 THEN
    RAISE EXCEPTION 'admin_match_identifiers: a kind of identifier and at most 5000 values are needed' USING ERRCODE = '22023';
  END IF;
  IF p_kind = 'birth_date' AND EXISTS (SELECT 1 FROM unnest(p_values) AS v (value) WHERE private.identifier_key(v.value) ~ '^[0-9]{1,3}$') THEN
    SELECT e.election_date INTO v_election_date FROM public.elections e WHERE e.id = p_election_id AND e.project_id = p_project_id;
    IF v_election_date IS NULL THEN
      RAISE EXCEPTION 'admin_match_identifiers: an age needs an election of the project with a date' USING ERRCODE = '22023';
    END IF;
  END IF;

  WITH held AS (
    SELECT i.user_id, i.match_key, c.id AS candidate_id, r.entity_id IS NOT NULL AS own
    FROM private.identity_identifiers i
    JOIN public.grants g ON g.user_id = i.user_id AND g.scope = 'entity' AND g.target_type = 'candidate' AND g.role = 'editor'
    JOIN public.candidates c ON c.id = g.target_id AND c.project_id = p_project_id
    LEFT JOIN private.identity_registrations r
      ON r.user_id = i.user_id AND r.project_id = p_project_id AND r.entity_type = 'candidate' AND r.entity_id = c.id
    WHERE i.kind = p_kind::public.identity_identifier_kind
  ), person AS (
    SELECT h.match_key, h.candidate_id
    FROM held h
    WHERE h.own OR (
      NOT EXISTS (SELECT 1 FROM held o WHERE o.user_id = h.user_id AND o.own)
      AND NOT private.admin_account_privileged(p_project_id, h.user_id)
    )
  ), asked AS (
    SELECT v.ord - 1 AS index, private.identifier_key(v.value) AS match_key
    FROM unnest(p_values) WITH ORDINALITY AS v (value, ord)
  ), matched AS (
    SELECT a.index, jsonb_agg(DISTINCT p.candidate_id) AS ids
    FROM asked a
    JOIN person p ON p.match_key = a.match_key
      OR (
        v_election_date IS NOT NULL
        AND a.match_key ~ '^[0-9]{1,3}$'
        AND date_part('year', age(v_election_date, private.birth_date_of(p.match_key))) = a.match_key::int
      )
    GROUP BY a.index
  )
  SELECT
    COALESCE((SELECT jsonb_agg(jsonb_build_object('index', m.index, 'ids', m.ids) ORDER BY m.index) FROM matched m), '[]'::jsonb),
    COALESCE((
      SELECT jsonb_agg(c.id ORDER BY c.last_name, c.first_name, c.id)
      FROM public.candidates c
      WHERE c.project_id = p_project_id AND NOT c.is_test AND c.id NOT IN (SELECT p.candidate_id FROM person p)
    ), '[]'::jsonb)
  INTO v_matches, v_unidentified;

  PERFORM private.audit_append(
    (SELECT auth.uid()), p_project_id, NULL, 'nominations.compare', '{}',
    jsonb_build_object(
      'kind', p_kind,
      'values', cardinality(p_values),
      'matched', jsonb_array_length(v_matches),
      'candidates', (
        SELECT COALESCE(jsonb_agg(DISTINCT i.id), '[]'::jsonb)
        FROM jsonb_array_elements(v_matches) AS m (value), jsonb_array_elements(m.value -> 'ids') AS i (id)
      )
    ),
    NULL);
  RETURN jsonb_build_object('matches', v_matches, 'unidentified', v_unidentified);
END;
$$;

--------------------------------------------------------------------------------
-- nomination_publish: confirm a nomination, its entity and everything they stand under
--
-- From the top down, because a nomination is confirmed only under a confirmed one. A nomination of the line that asks for a parent of its own cannot be confirmed before that request is decided among the pending tasks: SQLSTATE OV018, and nothing is written. Each row that changes is recorded as `nomination.confirm` or `entity.confirm`.
--
-- SECURITY INVOKER: the policies, the column grants and the triggers of each table decide every write.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_publish (p_project_id uuid, p_nomination_id uuid) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_row record;
BEGIN
  FOR v_row IN
    SELECT l.* FROM private.nomination_lines(ARRAY[p_nomination_id]) AS l
    WHERE NOT l.ready
    ORDER BY l.depth DESC
  LOOP
    IF v_row.waiting THEN
      RAISE EXCEPTION 'nomination_publish: nomination % asks for a parent that is not decided', v_row.id USING ERRCODE = 'OV018';
    END IF;
    UPDATE public.nominations n SET confirmed = true WHERE n.id = v_row.id AND NOT n.confirmed;
    IF FOUND THEN
      PERFORM private.audit_record(p_project_id, v_row.entity_type, v_row.entity_id, 'nomination.confirm', ARRAY[v_row.id::text]);
    END IF;
    CASE v_row.entity_type
      WHEN 'candidate' THEN UPDATE public.candidates e SET confirmed = true WHERE e.id = v_row.entity_id AND NOT e.confirmed;
      WHEN 'organization' THEN UPDATE public.organizations e SET confirmed = true WHERE e.id = v_row.entity_id AND NOT e.confirmed;
      WHEN 'faction' THEN UPDATE public.factions e SET confirmed = true WHERE e.id = v_row.entity_id AND NOT e.confirmed;
      ELSE UPDATE public.alliances e SET confirmed = true WHERE e.id = v_row.entity_id AND NOT e.confirmed;
    END CASE;
    IF FOUND THEN
      PERFORM private.audit_record(p_project_id, v_row.entity_type, v_row.entity_id, 'entity.confirm', ARRAY['confirmed']);
    END IF;
  END LOOP;
END;
$$;

--------------------------------------------------------------------------------
-- admin_apply_official_list: write what an administrator chose from the comparison with an official list, all or nothing
--
-- p_changes is an array of 1 to 500 changes, each of one `action`:
-- - `confirm`: `{ "id", "version" }`, a candidate's nomination as it stands, published (private.nomination_publish);
-- - `correct`: `{ "entity_id", "id", "version", "nomination" }`, written over by admin_save_nomination and published;
-- - `add`: `{ "entity_id", "nomination" }`, a new nomination of a candidate, published;
-- - `create`: `{ "values": { "first_name", "last_name" }, "nomination" }`, a new candidate with its nomination, both unconfirmed;
-- - `unconfirm`: `{ "id", "version" }`.
-- `version` is the `updated_at` the nomination was read with.
--
-- Returns `{ "written": <how many>, "created": [<candidate id>] }`, the created candidates in the order of their changes, or, with nothing written, `{ "refused": { "index", "code" } }`: the place of the change that could not be made, from 0, and its SQLSTATE, those of admin_save_nomination and admin_save_entity, OV007 for a nomination written since it was read, P0002 for one that is not a candidate's of the project and OV008 for one without the party its election requires.
--
-- Raises 42501 as private.require_official_list, and 22023 for anything but 1 to 500 changes of these shapes.
--
-- SECURITY INVOKER: every write meets the policies of its table.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_apply_official_list (p_project_id uuid, p_changes jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_change jsonb;
  v_index integer := 0;
  v_action text;
  v_id uuid;
  v_entity uuid;
  v_nomination public.nominations;
  v_created uuid[] := ARRAY[]::uuid[];
  v_state text;
BEGIN
  PERFORM private.require_official_list(p_project_id);
  IF jsonb_typeof(p_changes) IS DISTINCT FROM 'array' OR jsonb_array_length(p_changes) NOT BETWEEN 1 AND 500 OR EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_changes) AS c (value)
    WHERE COALESCE(c.value ->> 'action', '') NOT IN ('confirm', 'correct', 'add', 'create', 'unconfirm')
      OR (c.value ->> 'action' IN ('confirm', 'correct', 'unconfirm') AND NOT (
        COALESCE(pg_input_is_valid(c.value ->> 'id', 'uuid'), false)
        AND COALESCE(pg_input_is_valid(c.value ->> 'version', 'timestamptz'), false)))
      OR (c.value ->> 'action' IN ('correct', 'add') AND NOT COALESCE(pg_input_is_valid(c.value ->> 'entity_id', 'uuid'), false))
      OR (c.value ->> 'action' IN ('correct', 'add', 'create') AND jsonb_typeof(c.value -> 'nomination') IS DISTINCT FROM 'object')
      OR (c.value ->> 'action' = 'create' AND NOT (
        jsonb_typeof(c.value -> 'values' -> 'first_name') IS NOT DISTINCT FROM 'string'
        AND jsonb_typeof(c.value -> 'values' -> 'last_name') IS NOT DISTINCT FROM 'string'
        AND (c.value -> 'values') - ARRAY['first_name', 'last_name'] = '{}'::jsonb))
  ) THEN
    RAISE EXCEPTION 'admin_apply_official_list: 1 to 500 changes of a known shape are needed' USING ERRCODE = '22023';
  END IF;

  -- The block's exception handler undoes every change made in it.
  BEGIN
    SET CONSTRAINTS public.validate_nomination_parent_required IMMEDIATE;
    FOR v_change, v_index IN SELECT c.value, (c.ord - 1)::integer FROM jsonb_array_elements(p_changes) WITH ORDINALITY AS c (value, ord) LOOP
      v_action := v_change ->> 'action';
      v_id := (v_change ->> 'id')::uuid;
      v_entity := (v_change ->> 'entity_id')::uuid;

      IF v_action IN ('confirm', 'unconfirm') THEN
        SELECT n.* INTO v_nomination
        FROM public.nominations n
        WHERE n.id = v_id AND n.project_id = p_project_id AND n.candidate_id IS NOT NULL
        FOR UPDATE;
        IF v_nomination.id IS NULL THEN
          RAISE EXCEPTION 'no such nomination' USING ERRCODE = 'P0002';
        END IF;
        IF v_nomination.updated_at <> (v_change ->> 'version')::timestamptz THEN
          RAISE EXCEPTION 'the nomination has changed since it was read' USING ERRCODE = 'OV007';
        END IF;
      END IF;

      CASE v_action
        WHEN 'confirm' THEN
          PERFORM private.nomination_publish(p_project_id, v_id);
        WHEN 'unconfirm' THEN
          UPDATE public.nominations n SET confirmed = false WHERE n.id = v_id AND n.confirmed;
          IF FOUND THEN
            PERFORM private.audit_record(p_project_id, 'candidate', v_nomination.candidate_id, 'nomination.unconfirm', ARRAY[v_id::text]);
          END IF;
        WHEN 'create' THEN
          v_entity := (public.admin_save_entity(p_project_id, 'candidates', NULL, v_change -> 'values') ->> 'id')::uuid;
          PERFORM public.admin_save_nomination(p_project_id, 'candidate', v_entity, (v_change -> 'nomination') - 'confirmed');
          v_created := v_created || v_entity;
        ELSE
          v_id := (public.admin_save_nomination(
            p_project_id, 'candidate', v_entity, (v_change -> 'nomination') - 'confirmed', v_id, (v_change ->> 'version')::timestamptz
          ) ->> 'id')::uuid;
          PERFORM private.nomination_publish(p_project_id, v_id);
      END CASE;
    END LOOP;
    SET CONSTRAINTS public.validate_nomination_parent_required DEFERRED;
  EXCEPTION
    WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;
      RETURN jsonb_build_object('refused', jsonb_build_object('index', v_index, 'code', v_state));
  END;

  RETURN jsonb_build_object('written', jsonb_array_length(p_changes), 'created', to_jsonb(v_created));
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.nomination_lines (uuid[]),
private.require_official_list (uuid),
private.birth_date_of (text),
private.nomination_publish (uuid, uuid),
public.admin_official_list_data (uuid, uuid),
public.admin_match_identifiers (uuid, text, text[], uuid),
public.admin_apply_official_list (uuid, jsonb)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION private.nomination_lines (uuid[]),
private.require_official_list (uuid),
private.birth_date_of (text),
private.nomination_publish (uuid, uuid),
public.admin_official_list_data (uuid, uuid),
public.admin_match_identifiers (uuid, text, text[], uuid),
public.admin_apply_official_list (uuid, jsonb) TO authenticated;
