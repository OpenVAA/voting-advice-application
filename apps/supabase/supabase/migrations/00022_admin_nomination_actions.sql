--------------------------------------------------------------------------------
-- Admin nomination actions: the administrator's resolutions and corrections of nominations and name requests
--
-- WHAT IT ADDS. public.admin_nomination_actions(uuid, jsonb), SECURITY INVOKER, EXECUTE revoked from PUBLIC and anon and granted to authenticated: one call of 1 to 1000 actions (link, create, accept, reject, confirm, unconfirm, symbol, merge, delete, approve-name, reject-name), each written in its own sub-transaction with the version it was read at, audited, and answered with its own outcome. Two SQLSTATEs no other refusal raises: OV008, an action refused because the nomination's election requires a parent, and OV010, an accept whose requested name several parties of the project hold. Three private SECURITY DEFINER helpers, each refusing with 42501 a caller who does not hold `nomination.confirm` on the project, with EXECUTE revoked from PUBLIC and anon and granted to authenticated and service_role: private.contestant_notice_record(uuid, entity_type, uuid, uuid, text, jsonb, text, uuid), which records a decided parent notice; private.name_request_decided(uuid, uuid, timestamptz, text, text, uuid), which decides a pending name request; and private.nomination_placeholder_checked(uuid, uuid), which answers private.nomination_is_placeholder for a nomination of the project.
--
-- WHAT IT CHANGES. Nothing that exists.
--
-- WHAT IT LEAVES. Every table, policy, trigger and existing function, set_entity_nominations, the validation triggers and private.nomination_is_placeholder included.
--------------------------------------------------------------------------------

--------------------------------------------------------------------------------
-- contestant_notice_record: record one decided parent notice
--
-- Arguments: the project, the nominated entity's type and id, its nomination, the status (`approved`, `rejected` or `removed`), the `details` (`{ requested, outcome, parent_entity_type?, parent_entity_id? }`), the administrator's reason or NULL, and the batch the deciding call shares. Inserts one decided `parent` row of public.contestant_requests with the caller as `decided_by`.
--
-- Refusals: 42501 when the caller does not hold `nomination.confirm` on p_project_id; P0002 when the nomination is not that entity's nomination in the project; 22023 for another status.
--
-- The caller writes the nomination first and the notice after it, so the trigger that ends a notice when its nomination's parent changes does not end this one.
--
-- SECURITY DEFINER because no API role writes public.contestant_requests; the gate above is its own. admin_nomination_actions, which runs as its caller, calls it, so `authenticated` and `service_role` hold EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.contestant_notice_record (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_nomination_id uuid,
  p_status text,
  p_details jsonb,
  p_reason text,
  p_batch_id uuid
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'nomination.confirm'), false) THEN
    RAISE EXCEPTION 'contestant_notice_record: the caller may not decide requests in this project'
      USING ERRCODE = '42501';
  END IF;

  IF p_status IS NULL OR p_status NOT IN ('approved', 'rejected', 'removed') THEN
    RAISE EXCEPTION 'contestant_notice_record: the status of a parent notice is approved, rejected or removed'
      USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.nominations n
    WHERE n.id = p_nomination_id
      AND n.project_id = p_project_id
      AND n.entity_type = p_entity_type
      AND COALESCE(n.candidate_id, n.organization_id, n.faction_id, n.alliance_id) = p_entity_id
  ) THEN
    RAISE EXCEPTION 'contestant_notice_record: the nomination is not the entity''s nomination in the project'
      USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.contestant_requests (
    project_id, candidate_id, organization_id, faction_id, alliance_id, nomination_id,
    kind, status, details, reason, batch_id, decided_by, decided_at)
  VALUES (
    p_project_id,
    CASE WHEN p_entity_type = 'candidate' THEN p_entity_id END,
    CASE WHEN p_entity_type = 'organization' THEN p_entity_id END,
    CASE WHEN p_entity_type = 'faction' THEN p_entity_id END,
    CASE WHEN p_entity_type = 'alliance' THEN p_entity_id END,
    p_nomination_id,
    'parent',
    p_status,
    p_details,
    p_reason,
    p_batch_id,
    auth.uid(),
    now());
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.contestant_notice_record (
  uuid,
  public.entity_type,
  uuid,
  uuid,
  text,
  jsonb,
  text,
  uuid
)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.contestant_notice_record (
  uuid,
  public.entity_type,
  uuid,
  uuid,
  text,
  jsonb,
  text,
  uuid
) TO authenticated,
service_role;

--------------------------------------------------------------------------------
-- name_request_decided: decide one pending name request
--
-- Arguments: the project, the request's id and the `updated_at` it was read with, the decision (`approved` or `rejected`), the administrator's reason or NULL, and the batch the deciding call shares. Sets the request's status, `decided_by` (the caller), `decided_at`, `reason` and `batch_id`, so the row becomes the decided notice the contestant reads.
--
-- Returns `{ "entity_type", "entity_id", "details" }` of the request.
--
-- Refusals: 42501 when the caller does not hold `nomination.confirm` on p_project_id; 22023 for another decision; P0002 when the id names no pending name request of the project; OV007 when the request's `updated_at` differs from p_request_version.
--
-- An approval's caller writes the names first and decides the request after, so the trigger that ends a name notice when the names change does not end this one.
--
-- SECURITY DEFINER because no API role writes public.contestant_requests; the gate above is its own. admin_nomination_actions, which runs as its caller, calls it, so `authenticated` and `service_role` hold EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.name_request_decided (
  p_project_id uuid,
  p_request_id uuid,
  p_request_version timestamptz,
  p_status text,
  p_reason text,
  p_batch_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_row public.contestant_requests;
BEGIN
  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'nomination.confirm'), false) THEN
    RAISE EXCEPTION 'name_request_decided: the caller may not decide requests in this project'
      USING ERRCODE = '42501';
  END IF;

  IF p_status IS NULL OR p_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'name_request_decided: a name request is approved or rejected'
      USING ERRCODE = '22023';
  END IF;

  SELECT r.* INTO v_row
  FROM public.contestant_requests r
  WHERE r.id = p_request_id
    AND r.project_id = p_project_id
    AND r.kind = 'name'
    AND r.status = 'pending'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'name_request_decided: the id names no pending name request of the project'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_row.updated_at IS DISTINCT FROM p_request_version THEN
    RAISE EXCEPTION 'name_request_decided: the request has changed since it was read'
      USING ERRCODE = 'OV007';
  END IF;

  UPDATE public.contestant_requests r
  SET status = p_status,
      decided_by = auth.uid(),
      decided_at = now(),
      reason = p_reason,
      batch_id = p_batch_id
  WHERE r.id = v_row.id;

  RETURN jsonb_build_object(
    'entity_type', v_row.entity_type,
    'entity_id', COALESCE(v_row.candidate_id, v_row.organization_id, v_row.faction_id, v_row.alliance_id),
    'details', v_row.details);
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.name_request_decided (uuid, uuid, timestamptz, text, text, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.name_request_decided (uuid, uuid, timestamptz, text, text, uuid) TO authenticated,
service_role;

--------------------------------------------------------------------------------
-- nomination_placeholder_checked: whether one nomination of the project is a placeholder a contestant created
--
-- Answers private.nomination_is_placeholder for the nomination p_nomination_id names in p_project_id.
--
-- Refusals: 42501 when the caller does not hold `nomination.confirm` on p_project_id, asked before anything is read; P0002 when the id names no nomination of that project.
--
-- SECURITY DEFINER because the predicate reads public.grants and no API role may execute it. admin_nomination_actions, which runs as its caller, reaches it only through this function, so `authenticated` and `service_role` hold EXECUTE; the gate above keeps the answer to the holders of `nomination.confirm`.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_placeholder_checked (p_project_id uuid, p_nomination_id uuid) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_row public.nominations;
BEGIN
  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'nomination.confirm'), false) THEN
    RAISE EXCEPTION 'nomination_placeholder_checked: the caller may not review nominations in this project'
      USING ERRCODE = '42501';
  END IF;

  SELECT n.* INTO v_row
  FROM public.nominations n
  WHERE n.id = p_nomination_id
    AND n.project_id = p_project_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'nomination_placeholder_checked: the id names no nomination of the project'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN private.nomination_is_placeholder(v_row);
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.nomination_placeholder_checked (uuid, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.nomination_placeholder_checked (uuid, uuid) TO authenticated,
service_role;

--------------------------------------------------------------------------------
-- admin_nomination_actions: an administrator's resolutions and corrections of nominations and name requests
--
-- p_actions is an array of 1 to 1000 actions on p_project_id. A `members` list holds 1 to 1000 distinct `{ "id", "version" }` of nominations; every `version`, `request_version` and `entity_version` is the `updated_at` the caller read, as PostgREST returned it.
-- - `{ "action": "link", "members", "parent_entity_id" }`: each member is placed under the named party's nomination at the member's own election, constituency and round, found or created (private.parent_nomination_resolved), and its requested parent is cleared. A candidate's parent is an organization, an organization's an alliance.
-- - `{ "action": "create", "members", "entity": { "name", "short_name"?, "color"? } }`: inserts the party, an organization for candidate members and an alliance for organization members, confirmed, then links as `link` does.
-- - `{ "action": "accept", "members" }`: reads the requested name from the members, which must agree on it under private.requested_name_key, and links to the project's one party whose name in any locale has that key; with none, creates a confirmed party holding only the name, trimmed, in the project's default locale; with several, refuses the row `ambiguous`.
-- - `{ "action": "reject", "members", "reason"? }`: clears the requested parent and leaves each member without a parent.
-- - `{ "action": "confirm" | "unconfirm", "id", "version" }`: sets the nomination's confirmation; a nomination that already holds it is not written.
-- - `{ "action": "symbol", "id", "version", "symbol" }`: writes the symbol trimmed, a blank or null one as NULL, at most 50 characters.
-- - `{ "action": "merge", "id", "version", "parent_entity_id" }`: places every child of the placeholder `id` under the named party's nomination at the placeholder's contest, then deletes the placeholder.
-- - `{ "action": "delete", "id", "version", "reason"? }`: leaves every child of the placeholder `id` without a parent and unconfirmed, then deletes the placeholder.
-- - `{ "action": "approve-name", "request_id", "request_version", "entity_version" }`: writes the requested names through admin_update_entity and marks the request approved.
-- - `{ "action": "reject-name", "request_id", "request_version", "reason"? }`: marks the request rejected.
-- link, create, accept and reject act only on members that ask for a parent (public.nomination_requests_parent); merge and delete only on a placeholder (private.nomination_placeholder_checked), which a parent nomination an administrator created never is. No action but `confirm` sets a nomination confirmed.
--
-- Each action is written on its own: a refused action writes nothing and the actions beside it stand. A version that differs from the stored `updated_at` refuses its action, and every write also names the version, so a row written in between is refused too.
--
-- Returns `{ "batch_id", "results" }`. `results` holds one `{ "index", "outcome" }` per action, `index` counting from 0, with `outcome` one of: `done`; `changed` (OV007, a newer version); `parent-required` (OV008, or the end-of-transaction parent rule, where the election needs the nomination to have a parent); `forbidden` (42501); `duplicate` (23505, the entity already stands under that parent at that contest); `ambiguous` (OV010, several parties match an accept); `not-found` (P0002: no such row in the project, no pending request, not a placeholder); `failed` (anything else, such as confirming a nomination that still asks for a parent). A landed `link`, `create` or `accept` adds `parents_created`, the parent nominations it inserted; a landed `create`, and an `accept` that created its party, add `created_entity_id`, `created_entity_type` and `created_entity_version`. `batch_id` names the notices the call recorded, and is null when it recorded none.
--
-- Refusals of the whole call: 42501 when the caller does not hold `nomination.confirm` on p_project_id, asked first, so a project editor, a contestant and another project's administrator are refused whatever the policies would admit; 22023 for an argument of another shape, a reason over 1000 characters and a symbol over 50 included, before anything is read.
--
-- Records, with each landed action: `nomination.parent` per member, child or removed parent naming the nomination; `entity.create` with the column names on a created party; `nomination.confirm`, `nomination.unconfirm` or `nomination.symbol` naming the nomination; `nomination.merge` or `nomination.delete` on the placeholder's party naming the placeholder, and `nomination.unconfirm` for each confirmed child a delete unconfirms; `entity.update` through admin_update_entity; `name.reject` with no fields. A decided notice per member of a link, create, accept or reject, per child of a delete (`removed`) and for a decided name request, sharing one `batch_id`; a reason is stored in the notice alone.
--
-- SECURITY INVOKER: every write meets the policies, column grants and triggers of the rows it touches as a direct write would. The notices and the placeholder test go through private definer helpers that ask `nomination.confirm` themselves.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_nomination_actions (p_project_id uuid, p_actions jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  -- White space of any kind: the Unicode white-space characters and the byte order mark.
  c_blank constant text := '[\u0009-\u000d \u0085   -     　﻿]';
  c_trim constant text := '^' || c_blank || '+|' || c_blank || '+$';
  c_kinds constant text[] := ARRAY[
    'link', 'create', 'accept', 'reject', 'confirm', 'unconfirm', 'symbol', 'merge', 'delete', 'approve-name', 'reject-name'];
  v_action jsonb;
  v_index integer;
  v_kind text;
  v_label text;
  v_members jsonb;
  v_member jsonb;
  v_entity jsonb;
  v_results jsonb := '[]'::jsonb;
  v_result jsonb;
  v_batch uuid;
  v_row_batch uuid;
  v_row_noticed boolean;
  v_state text;
  v_message text;
  v_nomination public.nominations;
  v_child public.nominations;
  v_request public.contestant_requests;
  v_version timestamptz;
  v_written uuid;
  v_entity_id uuid;
  v_member_type public.entity_type;
  v_parent_type public.entity_type;
  v_parent_entity uuid;
  v_parent_nomination uuid;
  v_created boolean;
  v_parents_created integer;
  v_requested text;
  v_key text;
  v_outcome text;
  v_matches uuid[];
  v_name jsonb;
  v_short_name jsonb;
  v_color jsonb;
  v_columns text[];
  v_created_version timestamptz;
  v_symbol text;
  v_reason text;
  v_confirm boolean;
BEGIN
  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'nomination.confirm'), false) THEN
    RAISE EXCEPTION 'admin_nomination_actions: the caller may not resolve nominations in this project'
      USING ERRCODE = '42501';
  END IF;

  -- The shape of the whole argument, before anything is read.
  IF jsonb_typeof(p_actions) IS DISTINCT FROM 'array' OR jsonb_array_length(p_actions) NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'admin_nomination_actions: p_actions must be an array of 1 to 1000 actions'
      USING ERRCODE = '22023';
  END IF;

  FOR v_action, v_index IN SELECT t.a, (t.o - 1)::integer FROM jsonb_array_elements(p_actions) WITH ORDINALITY AS t (a, o) LOOP
    v_label := format('p_actions[%s]', v_index);
    v_kind := v_action ->> 'action';

    IF jsonb_typeof(v_action) IS DISTINCT FROM 'object'
       OR jsonb_typeof(v_action -> 'action') IS DISTINCT FROM 'string'
       OR NOT v_kind = ANY (c_kinds) THEN
      RAISE EXCEPTION 'admin_nomination_actions: % is not an object naming one of the actions %', v_label, c_kinds
        USING ERRCODE = '22023';
    END IF;

    IF v_kind IN ('link', 'create', 'accept', 'reject') THEN
      v_members := v_action -> 'members';
      IF jsonb_typeof(v_members) IS DISTINCT FROM 'array'
         OR jsonb_array_length(v_members) NOT BETWEEN 1 AND 1000
         OR EXISTS (
           SELECT 1
           FROM jsonb_array_elements(v_members) AS m (value)
           WHERE jsonb_typeof(m.value) <> 'object'
             OR jsonb_typeof(m.value -> 'id') IS DISTINCT FROM 'string'
             OR NOT pg_input_is_valid(m.value ->> 'id', 'uuid')
             OR jsonb_typeof(m.value -> 'version') IS DISTINCT FROM 'string'
             OR NOT pg_input_is_valid(m.value ->> 'version', 'timestamptz')
         )
         OR (SELECT count(DISTINCT lower(m.value ->> 'id')) FROM jsonb_array_elements(v_members) AS m (value))
            <> jsonb_array_length(v_members) THEN
        RAISE EXCEPTION 'admin_nomination_actions: % must hold 1 to 1000 members, each a distinct nomination id with its version', v_label
          USING ERRCODE = '22023';
      END IF;
    ELSIF v_kind IN ('approve-name', 'reject-name') THEN
      IF jsonb_typeof(v_action -> 'request_id') IS DISTINCT FROM 'string'
         OR NOT pg_input_is_valid(v_action ->> 'request_id', 'uuid')
         OR jsonb_typeof(v_action -> 'request_version') IS DISTINCT FROM 'string'
         OR NOT pg_input_is_valid(v_action ->> 'request_version', 'timestamptz')
         OR (v_kind = 'approve-name' AND (
           jsonb_typeof(v_action -> 'entity_version') IS DISTINCT FROM 'string'
           OR NOT pg_input_is_valid(v_action ->> 'entity_version', 'timestamptz'))) THEN
        RAISE EXCEPTION 'admin_nomination_actions: % must name a request with its version, and an approval the entity''s version', v_label
          USING ERRCODE = '22023';
      END IF;
    ELSIF jsonb_typeof(v_action -> 'id') IS DISTINCT FROM 'string'
       OR NOT pg_input_is_valid(v_action ->> 'id', 'uuid')
       OR jsonb_typeof(v_action -> 'version') IS DISTINCT FROM 'string'
       OR NOT pg_input_is_valid(v_action ->> 'version', 'timestamptz') THEN
      RAISE EXCEPTION 'admin_nomination_actions: % must name a nomination id with its version', v_label
        USING ERRCODE = '22023';
    END IF;

    IF v_kind IN ('link', 'merge')
       AND (jsonb_typeof(v_action -> 'parent_entity_id') IS DISTINCT FROM 'string'
         OR NOT pg_input_is_valid(v_action ->> 'parent_entity_id', 'uuid')) THEN
      RAISE EXCEPTION 'admin_nomination_actions: % must name the parent_entity_id of a party', v_label
        USING ERRCODE = '22023';
    END IF;

    IF v_kind = 'create' THEN
      v_entity := v_action -> 'entity';
      IF jsonb_typeof(v_entity) IS DISTINCT FROM 'object'
         OR EXISTS (
           SELECT 1
           FROM jsonb_object_keys(CASE WHEN jsonb_typeof(v_entity) = 'object' THEN v_entity ELSE '{}'::jsonb END) AS k
           WHERE k NOT IN ('name', 'short_name', 'color')
         )
         OR NOT public.is_localized_string(v_entity -> 'name')
         OR NOT EXISTS (
           SELECT 1
           FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'name') = 'object' THEN v_entity -> 'name' ELSE '{}'::jsonb END) AS v
           WHERE regexp_replace(v.value, c_trim, '', 'g') <> ''
         )
         OR (jsonb_typeof(v_entity -> 'short_name') NOT IN ('null') AND NOT public.is_localized_string(v_entity -> 'short_name'))
         OR jsonb_typeof(v_entity -> 'color') NOT IN ('null', 'object')
         OR EXISTS (
           SELECT 1
           FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'name') = 'object' THEN v_entity -> 'name' ELSE '{}'::jsonb END) AS v
           WHERE char_length(regexp_replace(v.value, c_trim, '', 'g')) > 200
         )
         OR EXISTS (
           SELECT 1
           FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'short_name') = 'object' THEN v_entity -> 'short_name' ELSE '{}'::jsonb END) AS v
           WHERE char_length(regexp_replace(v.value, c_trim, '', 'g')) > 200
         ) THEN
        RAISE EXCEPTION 'admin_nomination_actions: % must hold an entity with a localized name, and optionally a localized short_name and a color, each name at most 200 characters', v_label
          USING ERRCODE = '22023';
      END IF;
    END IF;

    IF v_kind = 'symbol'
       AND (NOT v_action ? 'symbol'
         OR jsonb_typeof(v_action -> 'symbol') NOT IN ('string', 'null')
         OR char_length(regexp_replace(COALESCE(v_action ->> 'symbol', ''), c_trim, '', 'g')) > 50) THEN
      RAISE EXCEPTION 'admin_nomination_actions: % must hold a symbol that is a string of at most 50 characters after the trim, or null', v_label
        USING ERRCODE = '22023';
    END IF;

    IF v_kind IN ('reject', 'delete', 'reject-name')
       AND v_action ? 'reason'
       AND (jsonb_typeof(v_action -> 'reason') NOT IN ('string', 'null')
         OR char_length(v_action ->> 'reason') > 1000) THEN
      RAISE EXCEPTION 'admin_nomination_actions: % has a reason that is not a string of at most 1000 characters', v_label
        USING ERRCODE = '22023';
    END IF;
  END LOOP;

  -- Each action in its own sub-transaction: a refusal rolls back that action's writes, audit rows and notices, and the loop goes on.
  FOR v_action, v_index IN SELECT t.a, (t.o - 1)::integer FROM jsonb_array_elements(p_actions) WITH ORDINALITY AS t (a, o) LOOP
    v_label := format('p_actions[%s]', v_index);
    v_kind := v_action ->> 'action';
    v_result := jsonb_build_object('index', v_index);
    v_row_batch := COALESCE(v_batch, gen_random_uuid());
    v_row_noticed := false;
    v_reason := NULLIF(v_action ->> 'reason', '');

    BEGIN
      IF v_kind IN ('link', 'create', 'accept', 'reject') THEN
        -- Every member is read in the project at its version, and must ask for a parent.
        v_parent_type := NULL;
        v_key := NULL;
        v_requested := NULL;

        FOR v_member IN SELECT m.value FROM jsonb_array_elements(v_action -> 'members') AS m (value) LOOP
          SELECT n.* INTO v_nomination
          FROM public.nominations n
          WHERE n.id = (v_member ->> 'id')::uuid
            AND n.project_id = p_project_id;

          IF NOT FOUND THEN
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that is not in the project', v_label
              USING ERRCODE = 'P0002';
          END IF;

          IF v_nomination.updated_at IS DISTINCT FROM (v_member ->> 'version')::timestamptz THEN
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that has changed since it was read', v_label
              USING ERRCODE = 'OV007';
          END IF;

          IF NOT public.nomination_requests_parent(v_nomination.custom_data) THEN
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that asks for no parent', v_label
              USING ERRCODE = 'P0002';
          END IF;

          v_member_type := CASE v_nomination.entity_type
            WHEN 'candidate' THEN 'organization'::public.entity_type
            WHEN 'organization' THEN 'alliance'::public.entity_type
          END;

          IF v_member_type IS NULL OR v_member_type IS DISTINCT FROM COALESCE(v_parent_type, v_member_type) THEN
            RAISE EXCEPTION 'admin_nomination_actions: the members of % must all be candidates or all be organizations', v_label
              USING ERRCODE = '22023';
          END IF;
          v_parent_type := v_member_type;

          IF v_kind = 'accept' THEN
            IF v_key IS NULL THEN
              v_key := private.requested_name_key(v_nomination.custom_data ->> 'requestedParentOrganization');
              v_requested := regexp_replace(
                regexp_replace(v_nomination.custom_data ->> 'requestedParentOrganization', c_trim, '', 'g'),
                c_blank || '+', ' ', 'g');
            ELSIF private.requested_name_key(v_nomination.custom_data ->> 'requestedParentOrganization') IS DISTINCT FROM v_key THEN
              RAISE EXCEPTION 'admin_nomination_actions: the members of % ask for different parents', v_label
                USING ERRCODE = '22023';
            END IF;
          END IF;
        END LOOP;

        IF v_kind = 'reject' THEN
          FOR v_member IN SELECT m.value FROM jsonb_array_elements(v_action -> 'members') AS m (value) LOOP
            SELECT n.* INTO v_nomination FROM public.nominations n WHERE n.id = (v_member ->> 'id')::uuid;

            IF v_nomination.parent_nomination_id IS NULL
               AND COALESCE(public.nomination_shape_rule(
                 (SELECT e.nomination_shape FROM public.elections e WHERE e.id = v_nomination.election_id),
                 v_nomination.entity_type) = 'parent_required', false) THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a nomination whose election requires a parent', v_label
                USING ERRCODE = 'OV008';
            END IF;

            UPDATE public.nominations n
            SET custom_data = (private.nomination_parent_target('none', NULL, n.custom_data, NULL)).custom_data
            WHERE n.id = v_nomination.id
              AND n.updated_at = (v_member ->> 'version')::timestamptz
            RETURNING n.id INTO v_written;

            IF v_written IS NULL THEN
              IF EXISTS (SELECT 1 FROM public.nominations n WHERE n.id = v_nomination.id AND n.updated_at <> (v_member ->> 'version')::timestamptz) THEN
                RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that has changed since it was read', v_label
                  USING ERRCODE = 'OV007';
              END IF;
              RAISE EXCEPTION 'admin_nomination_actions: % names a nomination the caller cannot write', v_label
                USING ERRCODE = '42501';
            END IF;

            v_entity_id := COALESCE(v_nomination.candidate_id, v_nomination.organization_id);
            PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.parent', ARRAY[v_nomination.id::text]);
            PERFORM private.contestant_notice_record(
              p_project_id, v_nomination.entity_type, v_entity_id, v_nomination.id, 'rejected',
              jsonb_build_object('requested', v_nomination.custom_data ->> 'requestedParentOrganization', 'outcome', 'rejected'),
              v_reason, v_row_batch);
            v_row_noticed := true;
          END LOOP;
        ELSE
          -- The party: named, created, or found by the requested name.
          v_outcome := 'linked';
          v_parent_entity := NULL;

          IF v_kind = 'link' THEN
            v_parent_entity := (v_action ->> 'parent_entity_id')::uuid;
          ELSIF v_kind = 'accept' THEN
            IF v_parent_type = 'organization' THEN
              v_matches := ARRAY(
                SELECT o.id
                FROM public.organizations o
                WHERE o.project_id = p_project_id
                  AND jsonb_typeof(o.name) = 'object'
                  AND EXISTS (SELECT 1 FROM jsonb_each_text(o.name) AS v WHERE private.requested_name_key(v.value) = v_key)
                ORDER BY o.id);
            ELSE
              v_matches := ARRAY(
                SELECT a.id
                FROM public.alliances a
                WHERE a.project_id = p_project_id
                  AND jsonb_typeof(a.name) = 'object'
                  AND EXISTS (SELECT 1 FROM jsonb_each_text(a.name) AS v WHERE private.requested_name_key(v.value) = v_key)
                ORDER BY a.id);
            END IF;

            IF cardinality(v_matches) > 1 THEN
              RAISE EXCEPTION 'admin_nomination_actions: % asks for a name that % parties of the project hold', v_label, cardinality(v_matches)
                USING ERRCODE = 'OV010';
            END IF;
            v_parent_entity := v_matches[1];
          END IF;

          IF v_parent_entity IS NULL THEN
            v_outcome := 'created';

            IF v_kind = 'create' THEN
              v_entity := v_action -> 'entity';
              v_name := (
                SELECT jsonb_object_agg(v.key, regexp_replace(v.value, c_trim, '', 'g'))
                FROM jsonb_each_text(v_entity -> 'name') AS v
                WHERE regexp_replace(v.value, c_trim, '', 'g') <> '');
              v_short_name := (
                SELECT jsonb_object_agg(v.key, regexp_replace(v.value, c_trim, '', 'g'))
                FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'short_name') = 'object' THEN v_entity -> 'short_name' ELSE '{}'::jsonb END) AS v
                WHERE regexp_replace(v.value, c_trim, '', 'g') <> '');
              v_color := CASE WHEN jsonb_typeof(v_entity -> 'color') = 'object' THEN v_entity -> 'color' END;
            ELSE
              v_name := jsonb_build_object(public.project_default_locale(p_project_id), v_requested);
              v_short_name := NULL;
              v_color := NULL;
            END IF;

            IF v_parent_type = 'organization' THEN
              INSERT INTO public.organizations (project_id, name, short_name, color, confirmed)
              VALUES (p_project_id, v_name, v_short_name, v_color, true)
              RETURNING id, updated_at INTO v_parent_entity, v_created_version;
            ELSE
              INSERT INTO public.alliances (project_id, name, short_name, color, confirmed)
              VALUES (p_project_id, v_name, v_short_name, v_color, true)
              RETURNING id, updated_at INTO v_parent_entity, v_created_version;
            END IF;

            v_columns := ARRAY['name']
              || CASE WHEN v_short_name IS NOT NULL THEN ARRAY['short_name'] ELSE '{}'::text[] END
              || CASE WHEN v_color IS NOT NULL THEN ARRAY['color'] ELSE '{}'::text[] END
              || ARRAY['confirmed'];
            PERFORM private.audit_record(p_project_id, v_parent_type, v_parent_entity, 'entity.create', v_columns);

            v_result := v_result || jsonb_build_object(
              'created_entity_id', v_parent_entity,
              'created_entity_type', v_parent_type,
              'created_entity_version', v_created_version);
          END IF;

          -- Each member under the party's nomination at its own contest.
          v_parents_created := 0;
          FOR v_member IN SELECT m.value FROM jsonb_array_elements(v_action -> 'members') AS m (value) LOOP
            SELECT n.* INTO v_nomination FROM public.nominations n WHERE n.id = (v_member ->> 'id')::uuid;

            SELECT r.nomination_id, r.created INTO v_parent_nomination, v_created
            FROM private.parent_nomination_resolved(
              p_project_id, v_parent_type, v_parent_entity,
              v_nomination.election_id, v_nomination.constituency_id, v_nomination.election_round,
              'admin_nomination_actions', v_label) AS r;

            IF v_parent_nomination IS NULL THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a party whose nomination the caller cannot read or create', v_label
                USING ERRCODE = '42501';
            END IF;

            IF v_created THEN
              v_parents_created := v_parents_created + 1;
            END IF;

            UPDATE public.nominations n
            SET parent_nomination_id = v_parent_nomination,
                custom_data = (private.nomination_parent_target('entity', NULL, n.custom_data, NULL)).custom_data
            WHERE n.id = v_nomination.id
              AND n.updated_at = (v_member ->> 'version')::timestamptz
            RETURNING n.id INTO v_written;

            IF v_written IS NULL THEN
              IF EXISTS (SELECT 1 FROM public.nominations n WHERE n.id = v_nomination.id AND n.updated_at <> (v_member ->> 'version')::timestamptz) THEN
                RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that has changed since it was read', v_label
                  USING ERRCODE = 'OV007';
              END IF;
              RAISE EXCEPTION 'admin_nomination_actions: % names a nomination the caller cannot write', v_label
                USING ERRCODE = '42501';
            END IF;

            v_entity_id := COALESCE(v_nomination.candidate_id, v_nomination.organization_id);
            PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.parent', ARRAY[v_nomination.id::text]);
            PERFORM private.contestant_notice_record(
              p_project_id, v_nomination.entity_type, v_entity_id, v_nomination.id, 'approved',
              jsonb_build_object(
                'requested', v_nomination.custom_data ->> 'requestedParentOrganization',
                'outcome', v_outcome,
                'parent_entity_type', v_parent_type,
                'parent_entity_id', v_parent_entity),
              NULL, v_row_batch);
            v_row_noticed := true;
          END LOOP;

          v_result := v_result || jsonb_build_object('parents_created', v_parents_created);
        END IF;
      ELSIF v_kind IN ('confirm', 'unconfirm', 'symbol', 'merge', 'delete') THEN
        v_version := (v_action ->> 'version')::timestamptz;

        SELECT n.* INTO v_nomination
        FROM public.nominations n
        WHERE n.id = (v_action ->> 'id')::uuid
          AND n.project_id = p_project_id;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that is not in the project', v_label
            USING ERRCODE = 'P0002';
        END IF;

        IF v_nomination.updated_at IS DISTINCT FROM v_version THEN
          RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that has changed since it was read', v_label
            USING ERRCODE = 'OV007';
        END IF;

        v_entity_id := COALESCE(v_nomination.candidate_id, v_nomination.organization_id, v_nomination.faction_id, v_nomination.alliance_id);
        v_written := v_nomination.id;

        IF v_kind IN ('confirm', 'unconfirm') THEN
          v_confirm := v_kind = 'confirm';
          IF v_nomination.confirmed IS DISTINCT FROM v_confirm THEN
            UPDATE public.nominations n
            SET confirmed = v_confirm
            WHERE n.id = v_nomination.id
              AND n.updated_at = v_version
            RETURNING n.id INTO v_written;

            IF v_written IS NOT NULL THEN
              PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.' || v_kind, ARRAY[v_nomination.id::text]);
            END IF;
          END IF;
        ELSIF v_kind = 'symbol' THEN
          v_symbol := NULLIF(regexp_replace(COALESCE(v_action ->> 'symbol', ''), c_trim, '', 'g'), '');
          IF v_nomination.election_symbol IS DISTINCT FROM v_symbol THEN
            UPDATE public.nominations n
            SET election_symbol = v_symbol
            WHERE n.id = v_nomination.id
              AND n.updated_at = v_version
            RETURNING n.id INTO v_written;

            IF v_written IS NOT NULL THEN
              PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.symbol', ARRAY[v_nomination.id::text]);
            END IF;
          END IF;
        ELSE
          IF NOT private.nomination_placeholder_checked(p_project_id, v_nomination.id) THEN
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that is not a placeholder', v_label
              USING ERRCODE = 'P0002';
          END IF;

          IF v_kind = 'merge' THEN
            v_parent_entity := (v_action ->> 'parent_entity_id')::uuid;
            IF v_parent_entity = v_entity_id THEN
              RAISE EXCEPTION 'admin_nomination_actions: % merges a placeholder into its own party', v_label
                USING ERRCODE = '22023';
            END IF;

            SELECT r.nomination_id INTO v_parent_nomination
            FROM private.parent_nomination_resolved(
              p_project_id, v_nomination.entity_type, v_parent_entity,
              v_nomination.election_id, v_nomination.constituency_id, v_nomination.election_round,
              'admin_nomination_actions', v_label) AS r;

            IF v_parent_nomination IS NULL THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a party whose nomination the caller cannot read or create', v_label
                USING ERRCODE = '42501';
            END IF;
          END IF;

          FOR v_child IN
            SELECT n.* FROM public.nominations n WHERE n.parent_nomination_id = v_nomination.id ORDER BY n.id
          LOOP
            IF v_kind = 'delete'
               AND COALESCE(public.nomination_shape_rule(
                 (SELECT e.nomination_shape FROM public.elections e WHERE e.id = v_child.election_id),
                 v_child.entity_type) = 'parent_required', false) THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a placeholder whose child''s election requires a parent', v_label
                USING ERRCODE = 'OV008';
            END IF;

            IF v_kind = 'merge' THEN
              UPDATE public.nominations n
              SET parent_nomination_id = v_parent_nomination
              WHERE n.id = v_child.id
                AND n.updated_at = v_child.updated_at
              RETURNING n.id INTO v_written;
            ELSE
              UPDATE public.nominations n
              SET parent_nomination_id = NULL,
                  confirmed = false
              WHERE n.id = v_child.id
                AND n.updated_at = v_child.updated_at
              RETURNING n.id INTO v_written;
            END IF;

            IF v_written IS NULL THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a placeholder whose children have changed since they were read', v_label
                USING ERRCODE = 'OV007';
            END IF;

            PERFORM private.audit_record(
              p_project_id, v_child.entity_type,
              COALESCE(v_child.candidate_id, v_child.organization_id, v_child.faction_id, v_child.alliance_id),
              'nomination.parent', ARRAY[v_child.id::text]);

            IF v_kind = 'delete' THEN
              IF v_child.confirmed THEN
                PERFORM private.audit_record(
                  p_project_id, v_child.entity_type,
                  COALESCE(v_child.candidate_id, v_child.organization_id, v_child.faction_id, v_child.alliance_id),
                  'nomination.unconfirm', ARRAY[v_child.id::text]);
              END IF;

              PERFORM private.contestant_notice_record(
                p_project_id, v_child.entity_type,
                COALESCE(v_child.candidate_id, v_child.organization_id, v_child.faction_id, v_child.alliance_id),
                v_child.id, 'removed',
                jsonb_build_object(
                  'requested', NULL,
                  'outcome', 'removed',
                  'parent_entity_type', v_nomination.entity_type,
                  'parent_entity_id', v_entity_id),
                v_reason, v_row_batch);
              v_row_noticed := true;
            END IF;
          END LOOP;

          DELETE FROM public.nominations n
          WHERE n.id = v_nomination.id
            AND n.updated_at = v_version
          RETURNING n.id INTO v_written;

          IF v_written IS NULL THEN
            IF EXISTS (SELECT 1 FROM public.nominations n WHERE n.id = v_nomination.id AND n.updated_at <> v_version) THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that has changed since it was read', v_label
                USING ERRCODE = 'OV007';
            END IF;
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination the caller cannot delete', v_label
              USING ERRCODE = '42501';
          END IF;

          PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.' || v_kind, ARRAY[v_nomination.id::text]);
        END IF;

        IF v_written IS NULL THEN
          IF EXISTS (SELECT 1 FROM public.nominations n WHERE n.id = v_nomination.id AND n.updated_at <> v_version) THEN
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that has changed since it was read', v_label
              USING ERRCODE = 'OV007';
          END IF;
          RAISE EXCEPTION 'admin_nomination_actions: % names a nomination the caller cannot write', v_label
            USING ERRCODE = '42501';
        END IF;
      ELSE
        -- approve-name and reject-name.
        SELECT r.* INTO v_request
        FROM public.contestant_requests r
        WHERE r.id = (v_action ->> 'request_id')::uuid
          AND r.project_id = p_project_id
          AND r.kind = 'name'
          AND r.status = 'pending';

        IF NOT FOUND THEN
          RAISE EXCEPTION 'admin_nomination_actions: % names no pending name request of the project', v_label
            USING ERRCODE = 'P0002';
        END IF;

        IF v_request.updated_at IS DISTINCT FROM (v_action ->> 'request_version')::timestamptz THEN
          RAISE EXCEPTION 'admin_nomination_actions: % names a name request that has changed since it was read', v_label
            USING ERRCODE = 'OV007';
        END IF;

        v_entity_id := COALESCE(v_request.candidate_id, v_request.organization_id, v_request.faction_id, v_request.alliance_id);

        IF v_kind = 'approve-name' THEN
          PERFORM public.admin_update_entity(
            v_request.entity_type, v_entity_id, v_request.details, (v_action ->> 'entity_version')::timestamptz);
          PERFORM private.name_request_decided(
            p_project_id, v_request.id, v_request.updated_at, 'approved', NULL, v_row_batch);
        ELSE
          PERFORM private.name_request_decided(
            p_project_id, v_request.id, v_request.updated_at, 'rejected', v_reason, v_row_batch);
          PERFORM private.audit_record(p_project_id, v_request.entity_type, v_entity_id, 'name.reject', '{}'::text[]);
        END IF;
        v_row_noticed := true;
      END IF;

      -- Raise the end-of-transaction parent rule inside this action, and leave the constraint deferred.
      SET CONSTRAINTS public.validate_nomination_parent_required IMMEDIATE;
      SET CONSTRAINTS public.validate_nomination_parent_required DEFERRED;

      v_result := v_result || jsonb_build_object('outcome', 'done');
      IF v_row_noticed THEN
        v_batch := v_row_batch;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_message = MESSAGE_TEXT;
      v_result := jsonb_build_object(
        'index', v_index,
        'outcome', CASE
          WHEN v_state = 'OV007' THEN 'changed'
          WHEN v_state = 'OV008' OR (v_state = '23514' AND v_message LIKE 'Nomination parent required:%') THEN 'parent-required'
          WHEN v_state = '42501' THEN 'forbidden'
          WHEN v_state = '23505' THEN 'duplicate'
          WHEN v_state = 'OV010' THEN 'ambiguous'
          WHEN v_state = 'P0002' THEN 'not-found'
          ELSE 'failed'
        END);
    END;

    v_results := v_results || jsonb_build_array(v_result);
  END LOOP;

  RETURN jsonb_build_object('batch_id', v_batch, 'results', v_results);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_nomination_actions (uuid, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_nomination_actions (uuid, jsonb) TO authenticated;
