-- Admin nomination review RPC functions
--
-- Functions:
-- - private.nomination_is_provisional() - whether a parent nomination is a provisional parent a contestant created
-- - request_entity_name_change() - an entity's own editor asks for a change of the entity's names
-- - dismiss_contestant_notice() - an entity's own editor dismisses a decided notice
-- - get_entity_notices() - the pending request and the notices of ONE entity, for its editor and for a holder of `project.edit_entities` on its project
-- - admin_get_nomination_panel() - the nominations of ONE entity with each one's parent status, for a holder of `project.edit_nominations`
-- - private.contestant_notice_record() - record one decided parent notice, for a holder of `nomination.confirm`
-- - private.name_request_decided() - decide one pending name request, for a holder of `project.edit_entities`
-- - private.nomination_provisional_checked() - whether a nomination of the project is a provisional parent, for a holder of `nomination.confirm`
-- - private.nomination_write_refused() - the refusal of an admin_nomination_actions write that wrote no row: OV007 for a newer row, or 42501
-- - admin_nomination_actions() - an administrator's resolutions and corrections of nominations and name requests, each action written on its own
-- - private.pending_tasks_page() - one page of the pending tasks of a set of projects, for admin_pending_tasks and admin_pending_tasks_across
-- - admin_pending_tasks() - one page of a project's pending tasks: requested parents grouped by name, provisional parents, unconfirmed nominations and name requests
--
-- Depends on:
-- - 011-validation-functions.sql (public.is_localized_string, public.nomination_requests_parent, public.nomination_shape_rule, private.blank_trimmed, private.blank_collapsed)
-- - 111-contestant-requests.sql (public.contestant_requests, private.contestant_notice_field_changed, private.requested_name_key)
-- - 301-auth-functions.sql (user_can, private.caller_entity_ids, private.entity_project_id, private.project_contestant_editing, public.project_default_locale)
-- - 503-entity-rpcs.sql (get_entity_nominations, update_entity_properties, private.parent_nomination_resolved, private.nomination_parent_target, private.nomination_writable, private.nomination_symbol_checked)
-- - 507-admin-contestant-rpcs.sql (private.audit_record)
-- - 508-admin-contestant-service-rpcs.sql (private.admin_account_privileged, private.admin_entity_in_project)
--------------------------------------------------------------------------------
-- nomination_is_provisional: is this parent nomination a provisional parent a contestant created?
--
-- True for an unconfirmed organization or alliance nomination whose `created_by` is set, is an account holding no privileged grant on the nomination's project (private.admin_account_privileged) and holds no editor grant on the nominated organization or alliance itself: a parent a contestant created for its own nomination, which stands until an administrator confirms, merges or deletes it. A parent nomination an administrator created, through an admin action or acting as a contestant, carries the administrator's id in `created_by` and is not provisional; nor is the organization's or alliance's own nomination its own editor made, nor a row with no creator, which the service role or the owner wrote.
--
-- SECURITY DEFINER because it reads public.grants. It reveals whether an account holds a privileged grant, so no API role holds EXECUTE: the definer reads call it directly, and a SECURITY INVOKER caller reaches it only through a private definer helper that first checks the caller's `nomination.confirm` on the project.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_is_provisional (n public.nominations) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (n.organization_id IS NOT NULL OR n.alliance_id IS NOT NULL)
    AND NOT n.confirmed
    AND n.created_by IS NOT NULL
    AND NOT private.admin_account_privileged(n.project_id, n.created_by)
    AND NOT EXISTS (
      SELECT 1
      FROM public.grants g
      WHERE g.user_id = n.created_by
        AND g.scope = 'entity'
        AND g.role = 'editor'
        AND g.target_type = n.entity_type
        AND g.target_id = COALESCE(n.organization_id, n.alliance_id)
    ),
    false
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.nomination_is_provisional (public.nominations)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

-- The trigger function of 111-contestant-requests.sql is defined before the blanket grant on the private schema in 301-auth-functions.sql, which reaches it; a trigger fires without EXECUTE, so it is revoked from every API role here.
REVOKE
EXECUTE ON FUNCTION private.contestant_notice_field_changed ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- request_entity_name_change: an entity's own editor asks for a change of the entity's names
--
-- Arguments: the project, the entity's type and id, and p_names, the names asked for. A candidate's p_names is exactly `{ first_name, last_name }`, each a non-blank string of at most 200 characters. An organization's is `{ name, short_name? }`, each a localized string object whose values are at most 200 characters, `name` holding a non-blank entry in the project's default locale; `short_name` may instead be a JSON null, which asks for the short name to be cleared and is stored as a JSON null. The names are stored trimmed of blanks of any kind (private.blank_trimmed), and the lengths are counted after the trim. Only candidates and organizations are served, though the table names all four entity types.
--
-- The request replaces the entity's pending one, if any, so one request is pending per entity, and dismisses the entity's undismissed decided name notices. No entity or nomination row is written, so no version changes.
--
-- Returns `{ "id", "updated_at" }` of the pending request.
--
-- Refusals, in this order: 42501 when the caller holds no editor grant on the entity in the project (private.caller_entity_ids), which covers an administrator, a project editor and another entity's editor; OV002 while the project's contestant editing is `locked`; OV009 when the entity is not confirmed, because an unconfirmed entity's editor changes its names directly; 22023 for p_names of another shape and for an entity type that is not served. `nominationsLocked` does not refuse.
--
-- Records nothing in public.admin_audit_log: the caller is the contestant.
--
-- SECURITY DEFINER because no API role writes public.contestant_requests; the gate above is the only way in. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_entity_name_change (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_names jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_confirmed boolean;
  v_details jsonb;
  v_keys text[];
  v_locale text;
  v_row public.contestant_requests;
BEGIN
  IF p_project_id IS NULL OR p_entity_type IS NULL OR p_entity_id IS NULL
     OR (p_entity_id IN (SELECT private.caller_entity_ids(p_project_id, p_entity_type))) IS NOT TRUE THEN
    RAISE EXCEPTION 'request_entity_name_change: the caller does not edit this entity'
      USING ERRCODE = '42501';
  END IF;

  IF private.project_contestant_editing(p_project_id) = 'locked' THEN
    RAISE EXCEPTION 'request_entity_name_change: editing is locked in this project'
      USING ERRCODE = 'OV002';
  END IF;

  v_confirmed := CASE p_entity_type
    WHEN 'candidate' THEN (SELECT c.confirmed FROM public.candidates c WHERE c.id = p_entity_id)
    WHEN 'organization' THEN (SELECT o.confirmed FROM public.organizations o WHERE o.id = p_entity_id)
    WHEN 'faction' THEN (SELECT f.confirmed FROM public.factions f WHERE f.id = p_entity_id)
    WHEN 'alliance' THEN (SELECT a.confirmed FROM public.alliances a WHERE a.id = p_entity_id)
  END;

  IF v_confirmed IS NOT TRUE THEN
    RAISE EXCEPTION 'request_entity_name_change: the entity is not confirmed, so its names are edited directly'
      USING ERRCODE = 'OV009';
  END IF;

  IF jsonb_typeof(p_names) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'request_entity_name_change: p_names must be an object'
      USING ERRCODE = '22023';
  END IF;

  SELECT array_agg(k ORDER BY k) INTO v_keys FROM jsonb_object_keys(p_names) k;

  IF p_entity_type = 'candidate' THEN
    IF v_keys IS DISTINCT FROM ARRAY['first_name', 'last_name']
       OR jsonb_typeof(p_names -> 'first_name') <> 'string'
       OR jsonb_typeof(p_names -> 'last_name') <> 'string'
       OR private.blank_trimmed(p_names ->> 'first_name') = ''
       OR private.blank_trimmed(p_names ->> 'last_name') = ''
       OR char_length(private.blank_trimmed(p_names ->> 'first_name')) > 200
       OR char_length(private.blank_trimmed(p_names ->> 'last_name')) > 200 THEN
      RAISE EXCEPTION 'request_entity_name_change: a candidate asks for a non-blank first_name and last_name of at most 200 characters'
        USING ERRCODE = '22023';
    END IF;

    v_details := jsonb_build_object(
      'first_name', private.blank_trimmed(p_names ->> 'first_name'),
      'last_name', private.blank_trimmed(p_names ->> 'last_name'));
  ELSIF p_entity_type = 'organization' THEN
    v_locale := public.project_default_locale(p_project_id);

    IF NOT v_keys <@ ARRAY['name', 'short_name']
       OR NOT public.is_localized_string(p_names -> 'name')
       OR COALESCE(private.blank_trimmed(p_names -> 'name' ->> v_locale), '') = ''
       OR (
         p_names ? 'short_name'
         AND jsonb_typeof(p_names -> 'short_name') <> 'null'
         AND NOT public.is_localized_string(p_names -> 'short_name')
       )
       OR EXISTS (
         SELECT 1
         FROM jsonb_each_text(p_names -> 'name') v
         WHERE char_length(private.blank_trimmed(v.value)) > 200
       )
       OR EXISTS (
         SELECT 1
         FROM jsonb_each_text(CASE WHEN jsonb_typeof(p_names -> 'short_name') = 'object' THEN p_names -> 'short_name' ELSE '{}'::jsonb END) v
         WHERE char_length(private.blank_trimmed(v.value)) > 200
       ) THEN
      RAISE EXCEPTION 'request_entity_name_change: an organization asks for a localized name with an entry in the project default locale, and optionally a localized short_name or null, each value at most 200 characters'
        USING ERRCODE = '22023';
    END IF;

    v_details := jsonb_build_object(
      'name', (SELECT jsonb_object_agg(v.key, private.blank_trimmed(v.value)) FROM jsonb_each_text(p_names -> 'name') v));

    IF jsonb_typeof(p_names -> 'short_name') = 'null' THEN
      v_details := v_details || jsonb_build_object('short_name', 'null'::jsonb);
    ELSIF p_names ? 'short_name' THEN
      v_details := v_details || jsonb_build_object(
        'short_name', (SELECT jsonb_object_agg(v.key, private.blank_trimmed(v.value)) FROM jsonb_each_text(p_names -> 'short_name') v));
    END IF;
  ELSE
    RAISE EXCEPTION 'request_entity_name_change: the entity type must be candidate or organization'
      USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.contestant_requests r
  WHERE r.project_id = p_project_id
    AND r.entity_type = p_entity_type
    AND r.entity_id = p_entity_id
    AND r.kind = 'name'
    AND r.status = 'pending';

  UPDATE public.contestant_requests r
  SET dismissed_at = now()
  WHERE r.project_id = p_project_id
    AND r.entity_type = p_entity_type
    AND r.entity_id = p_entity_id
    AND r.kind = 'name'
    AND r.status <> 'pending'
    AND r.dismissed_at IS NULL;

  INSERT INTO public.contestant_requests (project_id, candidate_id, organization_id, kind, status, details)
  VALUES (
    p_project_id,
    CASE WHEN p_entity_type = 'candidate' THEN p_entity_id END,
    CASE WHEN p_entity_type = 'organization' THEN p_entity_id END,
    'name',
    'pending',
    v_details)
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('id', v_row.id, 'updated_at', v_row.updated_at);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.request_entity_name_change (uuid, public.entity_type, uuid, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.request_entity_name_change (uuid, public.entity_type, uuid, jsonb) TO authenticated;

--------------------------------------------------------------------------------
-- dismiss_contestant_notice: an entity's own editor dismisses a decided notice
--
-- Arguments: the project and the id of a row of public.contestant_requests in it. Sets the row's `dismissed_at`, so it is no longer read as a notice; a row already dismissed keeps its time. No entity or nomination row is written, so no version changes and no confirmation is turned off.
--
-- Refusals: 42501 when the row does not exist in the project or the caller holds no editor grant on its entity, which covers an administrator; 22023 for a pending request, which is not a notice. No lock refuses.
--
-- SECURITY DEFINER because no API role writes public.contestant_requests. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.dismiss_contestant_notice (p_project_id uuid, p_request_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_row public.contestant_requests;
BEGIN
  SELECT r.* INTO v_row
  FROM public.contestant_requests r
  WHERE r.id = p_request_id
    AND r.project_id = p_project_id;

  IF v_row.id IS NULL
     OR (v_row.entity_id IN (SELECT private.caller_entity_ids(p_project_id, v_row.entity_type))) IS NOT TRUE THEN
    RAISE EXCEPTION 'dismiss_contestant_notice: the caller does not edit the entity of this notice'
      USING ERRCODE = '42501';
  END IF;

  IF v_row.status = 'pending' THEN
    RAISE EXCEPTION 'dismiss_contestant_notice: a pending request is not a notice'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.contestant_requests r
  SET dismissed_at = now()
  WHERE r.id = v_row.id
    AND r.dismissed_at IS NULL;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.dismiss_contestant_notice (uuid, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.dismiss_contestant_notice (uuid, uuid) TO authenticated;

--------------------------------------------------------------------------------
-- get_entity_notices: the pending name request and the notices of ONE entity
--
-- Returns `{ "pending", "notices" }` for the entity named by p_entity_type and p_entity_id in p_project_id. `pending` is `{ id, updated_at, requested }` of the entity's pending name request, `requested` being the names it asks for, or a JSON null. `notices` is an array, newest decision first, of `{ id, kind, status, nomination_id, details, reason, decided_at }` for every decided row of the entity that has not been dismissed: name outcomes and the parent outcomes of its nominations.
--
-- Who reads what is decided by the two SELECT policies of public.contestant_requests (302-rls.sql), and nowhere else: the entity's own editor, through the caller's editor grant (private.caller_entity_ids), and a holder of `project.edit_entities` on the row's project, an administrator acting as the contestant or reading the contestant's page. The editor of a parent organization is refused, because the entity policy does not ask `user_can`, whose child-nominee hop would admit it.
--
-- A caller the policies admit to no row, and a NULL parameter, get `{ "pending": null, "notices": [] }`, the answer for an entity with nothing pending and no notice; it never raises.
--
-- SECURITY INVOKER: the rows are read as the caller. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_entity_notices (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object(
    'pending', (
      SELECT jsonb_build_object('id', r.id, 'updated_at', r.updated_at, 'requested', r.details)
      FROM public.contestant_requests r
      WHERE r.project_id = p_project_id
        AND r.entity_type = p_entity_type
        AND r.entity_id = p_entity_id
        AND r.kind = 'name'
        AND r.status = 'pending'
    ),
    'notices', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', r.id,
            'kind', r.kind,
            'status', r.status,
            'nomination_id', r.nomination_id,
            'details', r.details,
            'reason', r.reason,
            'decided_at', r.decided_at)
          ORDER BY r.decided_at DESC, r.id)
        FROM public.contestant_requests r
        WHERE r.project_id = p_project_id
          AND r.entity_type = p_entity_type
          AND r.entity_id = p_entity_id
          AND r.status <> 'pending'
          AND r.dismissed_at IS NULL
      ),
      '[]'::jsonb
    )
  );
$$;

REVOKE
EXECUTE ON FUNCTION public.get_entity_notices (uuid, public.entity_type, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.get_entity_notices (uuid, public.entity_type, uuid) TO authenticated;

--------------------------------------------------------------------------------
-- admin_get_nomination_panel: the nominations of ONE entity of a project the caller administers, with each one's parent status
--
-- The array get_entity_nominations returns, in its order, each element extended with:
-- - `parent_status`: `requested` when the nomination names a requested parent (public.nomination_requests_parent), else `provisional` when its parent nomination is a provisional parent a contestant created (private.nomination_is_provisional), else `linked` when it has a parent nomination, else `none`;
-- - `parent_nomination_id` and `parent_confirmed`: the parent nomination's id, and whether it and its entity are both confirmed, without which the nomination cannot be; or JSON nulls;
-- - `parent_required`: whether the election's nomination shape requires the entity's nomination to have a parent;
-- - `listed_under`: how many nominations are listed under this one. A nomination with any is neither deleted nor moved to another contest.
--
-- For a caller who holds `project.edit_nominations` on p_project_id when the entity named, of any of the four types, lies in that project. Returns NULL -- never raises -- when a parameter is NULL, when the entity is not in the project or does not exist, and to a caller without the permission, which covers the entity's own editor.
--
-- SECURITY DEFINER because the provisional test reads public.grants and a parent is returned where the caller's own policies may refuse it. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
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
          'parent_confirmed', p.confirmed AND COALESCE(
            (SELECT o.confirmed FROM public.organizations o WHERE o.id = p.organization_id),
            (SELECT f.confirmed FROM public.factions f WHERE f.id = p.faction_id),
            (SELECT a.confirmed FROM public.alliances a WHERE a.id = p.alliance_id)),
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

REVOKE
EXECUTE ON FUNCTION public.admin_get_nomination_panel (uuid, public.entity_type, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_get_nomination_panel (uuid, public.entity_type, uuid) TO authenticated;

--------------------------------------------------------------------------------
-- contestant_notice_record: record one decided parent notice
--
-- Arguments: the project, the nominated entity's type and id, its nomination, the status (`approved`, `rejected` or `removed`), which is the notice's only outcome, the `details` (`{ requested, created?, parent_entity_type?, parent_entity_id? }`), the administrator's reason or NULL, and the batch the deciding call shares. Inserts one decided `parent` row of public.contestant_requests with the caller as `decided_by`.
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
-- Refusals: 42501 when the caller does not hold `project.edit_entities` on p_project_id, the permission that writes the names an approval writes; 22023 for another decision; P0002 when the id names no pending name request of the project; OV007 when the request's `updated_at` differs from p_request_version.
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
  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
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
    'entity_id', v_row.entity_id,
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
-- nomination_provisional_checked: whether one nomination of the project is a provisional parent a contestant created
--
-- Answers private.nomination_is_provisional for the nomination p_nomination_id names in p_project_id.
--
-- Refusals: 42501 when the caller does not hold `nomination.confirm` on p_project_id, asked before anything is read; P0002 when the id names no nomination of that project.
--
-- SECURITY DEFINER because the predicate reads public.grants and no API role may execute it. admin_nomination_actions, which runs as its caller, reaches it only through this function, so `authenticated` and `service_role` hold EXECUTE; the gate above keeps the answer to the holders of `nomination.confirm`.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_provisional_checked (p_project_id uuid, p_nomination_id uuid) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_row public.nominations;
BEGIN
  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'nomination.confirm'), false) THEN
    RAISE EXCEPTION 'nomination_provisional_checked: the caller may not review nominations in this project'
      USING ERRCODE = '42501';
  END IF;

  SELECT n.* INTO v_row
  FROM public.nominations n
  WHERE n.id = p_nomination_id
    AND n.project_id = p_project_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'nomination_provisional_checked: the id names no nomination of the project'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN private.nomination_is_provisional(v_row);
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.nomination_provisional_checked (uuid, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.nomination_provisional_checked (uuid, uuid) TO authenticated,
service_role;

--------------------------------------------------------------------------------
-- nomination_write_refused: the refusal of an admin_nomination_actions write that wrote no row
--
-- Called by admin_nomination_actions when a version-guarded UPDATE or DELETE of a nomination wrote nothing, and always raises. It reads the nomination's `updated_at` as the caller sees it: a row holding another version than p_expected_version raises SQLSTATE OV007 and `admin_nomination_actions: <p_label> names a nomination that has changed since it was read`; otherwise the row was refused by its policies, column grants or triggers, or the caller cannot see it, and the call raises 42501 and `admin_nomination_actions: <p_label> names a nomination the caller cannot <p_verb>`. The order of the two checks is stated here and nowhere else, as private.entity_write_refused states it for the entity writers.
--
-- SECURITY INVOKER, so it sees what the caller's policies let it see; admin_nomination_actions calls it as its caller, so `authenticated` holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_write_refused (
  p_label text,
  p_nomination_id uuid,
  p_expected_version timestamptz,
  p_verb text DEFAULT 'write'
) RETURNS void LANGUAGE plpgsql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.nominations n
    WHERE n.id = p_nomination_id
      AND n.updated_at <> p_expected_version
  ) THEN
    RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that has changed since it was read', p_label
      USING ERRCODE = 'OV007';
  END IF;

  RAISE EXCEPTION 'admin_nomination_actions: % names a nomination the caller cannot %', p_label, p_verb
    USING ERRCODE = '42501';
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.nomination_write_refused (text, uuid, timestamptz, text)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.nomination_write_refused (text, uuid, timestamptz, text) TO authenticated;

--------------------------------------------------------------------------------
-- admin_nomination_actions: an administrator's resolutions and corrections of nominations and name requests
--
-- p_actions is an array of 1 to 1000 actions on p_project_id. A `members` list holds 1 to 1000 distinct `{ "id", "version" }` of nominations; every `version`, `request_version` and `entity_version` is the `updated_at` the caller read, as PostgREST returned it.
-- - `{ "action": "link", "members", "parent_entity_id" }`: each member is placed under the named party's nomination at the member's own election, constituency and round, found or created (private.parent_nomination_resolved), and its requested parent is cleared. A candidate's parent is an organization, an organization's an alliance.
-- - `{ "action": "create", "members", "entity": { "name", "short_name"?, "color"? } }`: inserts the party, an organization for candidate members and an alliance for organization members, confirmed, then links as `link` does.
-- - `{ "action": "accept", "members" }`: reads the requested name from the members, which must agree on it under private.requested_name_key, and links to the project's one party whose name in any locale has that key; with none, creates a confirmed party holding only the name, trimmed and with its inner blanks collapsed (private.blank_collapsed), in the project's default locale; with several, refuses the row `ambiguous`.
-- - `{ "action": "reject", "members", "reason"? }`: clears the requested parent and leaves each member without a parent.
-- - `{ "action": "confirm", "id", "version", "with_parents"? }`: confirms the nomination. One is confirmed only under a confirmed parent, so with `with_parents` true the nominations above it and their entities are confirmed first (private.nomination_publish). One that is confirmed already is not written.
-- - `{ "action": "unconfirm", "id", "version" }`: unconfirms the nomination, and with it every one under it (public.unconfirm_nominations_under).
-- - `{ "action": "symbol", "id", "version", "symbol" }`: writes the symbol as private.nomination_symbol_checked answers it: trimmed, a blank or null one as NULL, at most 50 characters.
-- - `{ "action": "merge", "id", "version", "parent_entity_id" }`: places every child of the provisional parent `id` under the named party's nomination at the provisional parent's contest, then deletes the provisional parent. A confirmed child stays confirmed only where that party and its nomination are.
-- - `{ "action": "delete", "id", "version", "reason"? }`: leaves every child of the provisional parent `id` without a parent and unconfirmed, then deletes the provisional parent.
-- - `{ "action": "approve-name", "request_id", "request_version", "entity_version" }`: writes the requested names through update_entity_properties and marks the request approved.
-- - `{ "action": "reject-name", "request_id", "request_version", "reason"? }`: marks the request rejected.
-- link, create, accept and reject act only on members that ask for a parent (public.nomination_requests_parent); merge and delete only on a provisional parent (private.nomination_provisional_checked), which a parent nomination an administrator created never is. No action but `confirm` sets a nomination confirmed.
--
-- Each action is written on its own: a refused action writes nothing and the actions beside it stand. A version that differs from the stored `updated_at` refuses its action, and every write also names the version, so a row written in between is refused too (private.nomination_write_refused). A nomination that an earlier action of the same call wrote, as one unconfirmed with its party, is no other writer's change and is not refused.
--
-- Returns `{ "batch_id", "results" }`. `results` holds one `{ "index", "outcome" }` per action, `index` counting from 0, with `outcome` one of: `done`; `changed` (OV007, a newer version); `parent-required` (OV008, or the end-of-transaction parent rule, where the election needs the nomination to have a parent); `parent-unconfirmed` (OV018, confirming under a parent that is not confirmed, or that waits for a parent of its own); `forbidden` (42501); `duplicate` (23505, the entity already stands under that parent at that contest); `ambiguous` (OV010, several parties match an accept); `not-found` (P0002: no such row in the project, no pending request, not a provisional parent); `failed` (anything else, such as confirming a nomination that still asks for a parent). A landed `link`, `create` or `accept` adds `parents_created`, the parent nominations it inserted; a landed `create`, and an `accept` that created its party, add `created_entity_id`, `created_entity_type` and `created_entity_version`. `batch_id` names the notices the call recorded, and is null when it recorded none.
--
-- Who may act: the whole call needs `project.edit_entities` on p_project_id, asked first, so a contestant and another project's administrator are refused whatever the policies would admit. That is the permission that decides a name request, because an approval writes the names a holder of it may write directly. Every other action also needs `nomination.confirm` on p_project_id, asked before the action reads anything: a holder of `project.edit_entities` without it, such as a project editor, has each such action refused `forbidden` and its name actions land.
--
-- Refusals of the whole call: 42501 for a caller without `project.edit_entities`; 22023 for an argument of another shape, a reason over 1000 characters and a symbol over 50 included, before anything is read.
--
-- Records, with each landed action: `nomination.parent` per member, child or removed parent naming the nomination; `entity.create` with the column names on a created party; `nomination.confirm`, `nomination.unconfirm` or `nomination.symbol` naming the nomination; `nomination.merge` or `nomination.delete` on the provisional parent's party naming it, and `nomination.unconfirm` for each nomination that loses its confirmation along the way; for an approved name request `entity.update` through update_entity_properties when the names changed, and `name.approve` with no fields; `name.reject` with no fields. A decided notice per member of a link, create, accept or reject, per child of a delete (`removed`) and for a decided name request, sharing one `batch_id`; a reason is stored in the notice alone.
--
-- SECURITY INVOKER: every write meets the policies, column grants and triggers of the rows it touches as a direct write would. The notices and the provisional test go through private definer helpers that ask the caller's permission themselves.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_nomination_actions (p_project_id uuid, p_actions jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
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
  v_may_confirm boolean;
BEGIN
  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'admin_nomination_actions: the caller may not resolve requests in this project'
      USING ERRCODE = '42501';
  END IF;

  v_may_confirm := COALESCE(public.user_can('project', p_project_id, 'nomination.confirm'), false);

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
           WHERE private.blank_trimmed(v.value) <> ''
         )
         OR (jsonb_typeof(v_entity -> 'short_name') NOT IN ('null') AND NOT public.is_localized_string(v_entity -> 'short_name'))
         OR jsonb_typeof(v_entity -> 'color') NOT IN ('null', 'object')
         OR EXISTS (
           SELECT 1
           FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'name') = 'object' THEN v_entity -> 'name' ELSE '{}'::jsonb END) AS v
           WHERE char_length(private.blank_trimmed(v.value)) > 200
         )
         OR EXISTS (
           SELECT 1
           FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'short_name') = 'object' THEN v_entity -> 'short_name' ELSE '{}'::jsonb END) AS v
           WHERE char_length(private.blank_trimmed(v.value)) > 200
         ) THEN
        RAISE EXCEPTION 'admin_nomination_actions: % must hold an entity with a localized name, and optionally a localized short_name and a color, each name at most 200 characters', v_label
          USING ERRCODE = '22023';
      END IF;
    END IF;

    IF v_kind = 'confirm' AND COALESCE(jsonb_typeof(v_action -> 'with_parents'), 'boolean') <> 'boolean' THEN
      RAISE EXCEPTION 'admin_nomination_actions: % must hold with_parents as true or false', v_label
        USING ERRCODE = '22023';
    END IF;

    IF v_kind = 'symbol' THEN
      IF NOT v_action ? 'symbol' OR jsonb_typeof(v_action -> 'symbol') NOT IN ('string', 'null') THEN
        RAISE EXCEPTION 'admin_nomination_actions: % must hold a symbol that is a string or null', v_label
          USING ERRCODE = '22023';
      END IF;
      PERFORM private.nomination_symbol_checked(v_action ->> 'symbol', 'admin_nomination_actions', v_label);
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
      IF NOT v_may_confirm AND v_kind NOT IN ('approve-name', 'reject-name') THEN
        RAISE EXCEPTION 'admin_nomination_actions: % needs nomination.confirm, which the caller does not hold in this project', v_label
          USING ERRCODE = '42501';
      END IF;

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
              v_requested := private.blank_collapsed(v_nomination.custom_data ->> 'requestedParentOrganization');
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
              PERFORM private.nomination_write_refused(v_label, v_nomination.id, (v_member ->> 'version')::timestamptz);
            END IF;

            v_entity_id := COALESCE(v_nomination.candidate_id, v_nomination.organization_id);
            PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.parent', ARRAY[v_nomination.id::text]);
            PERFORM private.contestant_notice_record(
              p_project_id, v_nomination.entity_type, v_entity_id, v_nomination.id, 'rejected',
              jsonb_build_object('requested', v_nomination.custom_data ->> 'requestedParentOrganization'),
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
                SELECT jsonb_object_agg(v.key, private.blank_trimmed(v.value))
                FROM jsonb_each_text(v_entity -> 'name') AS v
                WHERE private.blank_trimmed(v.value) <> '');
              v_short_name := (
                SELECT jsonb_object_agg(v.key, private.blank_trimmed(v.value))
                FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'short_name') = 'object' THEN v_entity -> 'short_name' ELSE '{}'::jsonb END) AS v
                WHERE private.blank_trimmed(v.value) <> '');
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
              PERFORM private.nomination_write_refused(v_label, v_nomination.id, (v_member ->> 'version')::timestamptz);
            END IF;

            v_entity_id := COALESCE(v_nomination.candidate_id, v_nomination.organization_id);
            PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.parent', ARRAY[v_nomination.id::text]);
            PERFORM private.contestant_notice_record(
              p_project_id, v_nomination.entity_type, v_entity_id, v_nomination.id, 'approved',
              jsonb_build_object(
                'requested', v_nomination.custom_data ->> 'requestedParentOrganization',
                'parent_entity_type', v_parent_type,
                'parent_entity_id', v_parent_entity)
                || CASE WHEN v_outcome = 'created' THEN jsonb_build_object('created', true) ELSE '{}'::jsonb END,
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

        -- now() is this call's own time: a row that carries it was written by an earlier action.
        IF v_nomination.updated_at NOT IN (v_version, now()) THEN
          RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that has changed since it was read', v_label
            USING ERRCODE = 'OV007';
        END IF;
        v_version := v_nomination.updated_at;

        v_entity_id := COALESCE(v_nomination.candidate_id, v_nomination.organization_id, v_nomination.faction_id, v_nomination.alliance_id);
        v_written := v_nomination.id;

        IF v_kind IN ('confirm', 'unconfirm') THEN
          v_confirm := v_kind = 'confirm';
          IF v_nomination.confirmed IS DISTINCT FROM v_confirm THEN
            IF v_confirm AND (v_action ->> 'with_parents')::boolean AND v_nomination.parent_nomination_id IS NOT NULL THEN
              PERFORM private.nomination_publish(p_project_id, v_nomination.parent_nomination_id);
            END IF;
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
          v_symbol := private.nomination_symbol_checked(v_action ->> 'symbol', 'admin_nomination_actions', v_label);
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
          IF NOT private.nomination_provisional_checked(p_project_id, v_nomination.id) THEN
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that is not a provisional parent', v_label
              USING ERRCODE = 'P0002';
          END IF;

          IF v_kind = 'merge' THEN
            v_parent_entity := (v_action ->> 'parent_entity_id')::uuid;
            IF v_parent_entity = v_entity_id THEN
              RAISE EXCEPTION 'admin_nomination_actions: % merges a provisional parent into its own party', v_label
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
              RAISE EXCEPTION 'admin_nomination_actions: % names a provisional parent whose child''s election requires a parent', v_label
                USING ERRCODE = 'OV008';
            END IF;

            IF v_kind = 'merge' THEN
              UPDATE public.nominations n
              SET parent_nomination_id = v_parent_nomination
              WHERE n.id = v_child.id
                AND n.updated_at = v_child.updated_at
              RETURNING n.id, n.confirmed INTO v_written, v_confirm;
            ELSE
              UPDATE public.nominations n
              SET parent_nomination_id = NULL,
                  confirmed = false
              WHERE n.id = v_child.id
                AND n.updated_at = v_child.updated_at
              RETURNING n.id, n.confirmed INTO v_written, v_confirm;
            END IF;

            IF v_written IS NULL THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a provisional parent whose children have changed since they were read', v_label
                USING ERRCODE = 'OV007';
            END IF;

            PERFORM private.audit_record(
              p_project_id, v_child.entity_type,
              COALESCE(v_child.candidate_id, v_child.organization_id, v_child.faction_id, v_child.alliance_id),
              'nomination.parent', ARRAY[v_child.id::text]);

            IF v_child.confirmed AND NOT v_confirm THEN
              PERFORM private.audit_record(
                p_project_id, v_child.entity_type,
                COALESCE(v_child.candidate_id, v_child.organization_id, v_child.faction_id, v_child.alliance_id),
                'nomination.unconfirm', ARRAY[v_child.id::text]);
            END IF;

            IF v_kind = 'delete' THEN
              PERFORM private.contestant_notice_record(
                p_project_id, v_child.entity_type,
                COALESCE(v_child.candidate_id, v_child.organization_id, v_child.faction_id, v_child.alliance_id),
                v_child.id, 'removed',
                jsonb_build_object(
                  'requested', NULL,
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
            PERFORM private.nomination_write_refused(v_label, v_nomination.id, v_version, 'delete');
          END IF;

          PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.' || v_kind, ARRAY[v_nomination.id::text]);
        END IF;

        IF v_written IS NULL THEN
          PERFORM private.nomination_write_refused(v_label, v_nomination.id, v_version);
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

        v_entity_id := v_request.entity_id;

        IF v_kind = 'approve-name' THEN
          PERFORM public.update_entity_properties(
            v_request.entity_type, v_entity_id, v_request.details, (v_action ->> 'entity_version')::timestamptz);
          PERFORM private.name_request_decided(
            p_project_id, v_request.id, v_request.updated_at, 'approved', NULL, v_row_batch);
          PERFORM private.audit_record(p_project_id, v_request.entity_type, v_entity_id, 'name.approve', '{}'::text[]);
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
          WHEN v_state = 'OV018' THEN 'parent-unconfirmed'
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

--------------------------------------------------------------------------------
-- pending_tasks_page: one page of the pending tasks of a set of projects, oldest first
--
-- The one query behind admin_pending_tasks, which documents the kinds, the task objects, the search and the election filter, and admin_pending_tasks_across (511-access-rpcs.sql). Arguments: the projects; the kind and the election, null for every one; a free-text query; the offset, at least 0; and the page size, clamped to 1..50.
--
-- Returns `{ "rows", "total" }`: the page, ordered by `sort_at`, kind and id across the projects, each row `{ "project_id", "task" }`, and the number of rows that pass the filters. A requested parent's accept effect is matched against the parties and alliances of the row's own project.
--
-- It asks no authority and checks no kind: each caller does so first and passes only projects its own caller may read. Both callers are definer functions and run it as the owner, so no API role holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.pending_tasks_page (
  p_project_ids uuid[],
  p_kind text,
  p_election_id uuid,
  p_search text,
  p_offset integer,
  p_limit integer
) RETURNS jsonb LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 50);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_search text := NULLIF(lower(btrim(p_search)), '');
  v_result jsonb;
BEGIN
  WITH noms AS (
    SELECT
      n.id,
      n.project_id,
      n.entity_type,
      COALESCE(n.candidate_id, n.organization_id, n.faction_id, n.alliance_id) AS entity_id,
      n.election_id,
      n.custom_data ->> 'requestedParentOrganization' AS requested,
      n.election_symbol,
      n.created_at,
      to_jsonb(n.updated_at) AS version,
      public.nomination_requests_parent(n.custom_data) AS requests,
      private.nomination_is_provisional(n) AS provisional,
      n.confirmed,
      COALESCE(public.nomination_shape_rule(e.nomination_shape, n.entity_type) = 'parent_required', false) AS parent_required,
      jsonb_build_object('id', e.id, 'name', e.name) AS election,
      jsonb_build_object('id', co.id, 'name', co.name) AS constituency,
      CASE
        WHEN c.id IS NOT NULL THEN to_jsonb(concat_ws(' ', c.first_name, c.last_name))
        ELSE COALESCE(o.name, f.name, a.name)
      END AS contestant_name,
      COALESCE(c.confirmed, o.confirmed, f.confirmed, a.confirmed) AS entity_confirmed,
      pn.confirmed AND COALESCE(po.confirmed, pf.confirmed, pa.confirmed) AS parent_confirmed,
      CASE
        WHEN c.id IS NOT NULL THEN concat_ws(' ', c.first_name, c.last_name)
        ELSE (
          SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(
            CASE WHEN jsonb_typeof(COALESCE(o.name, f.name, a.name)) = 'object' THEN COALESCE(o.name, f.name, a.name) END
          ) t
        )
      END AS name_text,
      (
        SELECT string_agg(t.value, E'\n')
        FROM jsonb_each_text(
          CASE WHEN jsonb_typeof(COALESCE(po.name, pf.name, pa.name)) = 'object' THEN COALESCE(po.name, pf.name, pa.name) END
        ) t
      ) AS parent_text
    FROM public.nominations n
    JOIN public.elections e ON e.id = n.election_id
    JOIN public.constituencies co ON co.id = n.constituency_id
    LEFT JOIN public.candidates c ON c.id = n.candidate_id
    LEFT JOIN public.organizations o ON o.id = n.organization_id
    LEFT JOIN public.factions f ON f.id = n.faction_id
    LEFT JOIN public.alliances a ON a.id = n.alliance_id
    LEFT JOIN public.nominations pn ON pn.id = n.parent_nomination_id
    LEFT JOIN public.organizations po ON po.id = pn.organization_id
    LEFT JOIN public.factions pf ON pf.id = pn.faction_id
    LEFT JOIN public.alliances pa ON pa.id = pn.alliance_id
    WHERE n.project_id = ANY (p_project_ids)
      AND (p_election_id IS NULL OR n.election_id = p_election_id)
      AND private.nomination_writable(n, e, n.entity_type)
  ), grp AS (
    SELECT
      CASE WHEN noms.entity_type = 'candidate' THEN 'requested-party' ELSE 'requested-alliance' END AS kind,
      noms.election_id,
      noms.project_id,
      COALESCE(private.requested_name_key(noms.requested), '') AS name_key,
      min(noms.created_at) AS sort_at,
      (array_agg(noms.election))[1] AS election,
      (array_agg(noms.requested ORDER BY noms.created_at, noms.id))[1] AS requested_name,
      bool_or(noms.parent_required) AS parent_required,
      jsonb_agg(
        jsonb_build_object(
          'nomination_id', noms.id,
          'version', noms.version,
          'entity_type', noms.entity_type,
          'entity_id', noms.entity_id,
          'contestant_name', noms.contestant_name,
          'constituency', noms.constituency)
        ORDER BY noms.created_at, noms.id) AS members,
      string_agg(concat_ws(E'\n', noms.requested, noms.name_text), E'\n') AS haystack
    FROM noms
    WHERE noms.requests
      AND noms.entity_type IN ('candidate', 'organization')
    GROUP BY 1, 2, 3, 4
  ), tasks AS (
    SELECT
      grp.project_id,
      grp.kind,
      'group:' || grp.election_id || ':' || md5(grp.name_key)
        || CASE WHEN grp.kind = 'requested-alliance' THEN ':alliance' ELSE '' END AS id,
      grp.sort_at,
      jsonb_build_object(
        'election', grp.election,
        'requested_name', grp.requested_name,
        'name_key', grp.name_key,
        'parent_required', grp.parent_required,
        'accept_effect', CASE
          WHEN mt.matches = 0 THEN jsonb_build_object('type', 'create')
          WHEN mt.matches = 1 THEN jsonb_build_object('type', 'link', 'entity_id', mt.entity_id, 'name', mt.name)
          ELSE jsonb_build_object('type', 'ambiguous')
        END,
        'members', grp.members) AS body,
      concat_ws(E'\n', grp.haystack, grp.name_key) AS haystack
    FROM grp
    CROSS JOIN LATERAL (
      SELECT
        count(*) AS matches,
        (array_agg(m.id ORDER BY m.id))[1] AS entity_id,
        (array_agg(m.name ORDER BY m.id))[1] AS name
      FROM (
        SELECT o.id, o.name
        FROM public.organizations o
        WHERE grp.kind = 'requested-party'
          AND o.project_id = grp.project_id
          AND jsonb_typeof(o.name) = 'object'
          AND EXISTS (SELECT 1 FROM jsonb_each_text(o.name) AS v WHERE private.requested_name_key(v.value) = grp.name_key)
        UNION ALL
        SELECT a.id, a.name
        FROM public.alliances a
        WHERE grp.kind = 'requested-alliance'
          AND a.project_id = grp.project_id
          AND jsonb_typeof(a.name) = 'object'
          AND EXISTS (SELECT 1 FROM jsonb_each_text(a.name) AS v WHERE private.requested_name_key(v.value) = grp.name_key)
      ) m
    ) mt
    UNION ALL
    SELECT
      noms.project_id,
      'provisional',
      noms.id::text,
      noms.created_at,
      jsonb_build_object(
        'nomination_id', noms.id,
        'version', noms.version,
        'entity_type', noms.entity_type,
        'entity_id', noms.entity_id,
        'name', noms.contestant_name,
        'entity_confirmed', noms.entity_confirmed,
        'election', noms.election,
        'constituency', noms.constituency,
        'children_count', (
          SELECT count(*)
          FROM public.nominations ch
          WHERE ch.parent_nomination_id = noms.id
        ),
        'parent_required', EXISTS (
          SELECT 1
          FROM public.nominations ch
          JOIN public.elections ce ON ce.id = ch.election_id
          WHERE ch.parent_nomination_id = noms.id
            AND public.nomination_shape_rule(ce.nomination_shape, ch.entity_type) = 'parent_required'
        ),
        'created_at', noms.created_at),
      noms.name_text
    FROM noms
    WHERE noms.provisional
      AND NOT noms.requests
    UNION ALL
    SELECT
      noms.project_id,
      'unconfirmed',
      noms.id::text,
      noms.created_at,
      jsonb_build_object(
        'nomination_id', noms.id,
        'version', noms.version,
        'entity_type', noms.entity_type,
        'entity_id', noms.entity_id,
        'contestant_name', noms.contestant_name,
        'entity_confirmed', noms.entity_confirmed,
        'parent_confirmed', noms.parent_confirmed,
        'election', noms.election,
        'constituency', noms.constituency,
        'election_symbol', noms.election_symbol),
      concat_ws(E'\n', noms.name_text, noms.parent_text, noms.election_symbol)
    FROM noms
    WHERE NOT noms.confirmed
      AND NOT noms.requests
      AND NOT noms.provisional
    UNION ALL
    SELECT
      r.project_id,
      'name-change',
      r.id::text,
      r.created_at,
      jsonb_build_object(
        'request_id', r.id,
        'request_version', to_jsonb(r.updated_at),
        'entity_type', r.entity_type,
        'entity_id', r.entity_id,
        'entity_version', to_jsonb(COALESCE(c.updated_at, o.updated_at)),
        'current', CASE
          WHEN c.id IS NOT NULL THEN jsonb_build_object('first_name', c.first_name, 'last_name', c.last_name)
          ELSE jsonb_build_object('name', o.name)
            || CASE WHEN o.short_name IS NOT NULL THEN jsonb_build_object('short_name', o.short_name) ELSE '{}'::jsonb END
        END,
        'requested', r.details),
      concat_ws(
        E'\n',
        c.first_name || ' ' || c.last_name,
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(o.name) = 'object' THEN o.name END) t),
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(o.short_name) = 'object' THEN o.short_name END) t),
        concat_ws(' ', r.details ->> 'first_name', r.details ->> 'last_name'),
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(r.details -> 'name') = 'object' THEN r.details -> 'name' END) t),
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(r.details -> 'short_name') = 'object' THEN r.details -> 'short_name' END) t))
    FROM public.contestant_requests r
    LEFT JOIN public.candidates c ON c.id = r.candidate_id
    LEFT JOIN public.organizations o ON o.id = r.organization_id
    WHERE r.project_id = ANY (p_project_ids)
      AND r.kind = 'name'
      AND r.status = 'pending'
      AND (c.id IS NOT NULL OR o.id IS NOT NULL)
      AND (
        p_election_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.nominations n
          WHERE n.project_id = r.project_id
            AND n.election_id = p_election_id
            AND n.entity_type = r.entity_type
            AND COALESCE(n.candidate_id, n.organization_id) = r.entity_id
        )
      )
  ), matched AS (
    SELECT tasks.*
    FROM tasks
    WHERE (p_kind IS NULL OR tasks.kind = p_kind)
      AND (v_search IS NULL OR strpos(lower(COALESCE(tasks.haystack, '')), v_search) > 0)
  ), page AS (
    SELECT matched.*
    FROM matched
    ORDER BY matched.sort_at, matched.kind, matched.id
    LIMIT v_limit OFFSET v_offset
  )
  SELECT jsonb_build_object(
    'rows', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'project_id', page.project_id,
          'task', jsonb_build_object('kind', page.kind, 'id', page.id, 'sort_at', page.sort_at) || page.body)
        ORDER BY page.sort_at, page.kind, page.id)
      FROM page
    ), '[]'::jsonb),
    'total', (SELECT count(*) FROM matched)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.pending_tasks_page (uuid[], text, uuid, text, integer, integer)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- admin_pending_tasks: one page of a project's pending tasks, oldest first
--
-- Arguments: the project; the kind, null for every kind or one of `requested-party`, `requested-alliance`, `provisional`, `unconfirmed` and `name-change` (any other raises 22023); the election, null for every election; a free-text query; the offset, at least 0; and the page size, clamped to 1..50.
--
-- The kinds, over the nominations of the project at their election's current round in an election whose nomination shape admits them (private.nomination_writable):
-- - `requested-party` and `requested-alliance`: the nominations of candidates and of organizations that ask for a parent (public.nomination_requests_parent), one row per election and requested-name key (private.requested_name_key);
-- - `provisional`: a parent nomination a contestant created (private.nomination_is_provisional) that asks for no parent;
-- - `unconfirmed`: an unconfirmed nomination that asks for no parent and is not provisional, an administrator's parent nomination among them;
-- - `name-change`: a pending name request, with the election filter one whose entity is nominated in that election.
--
-- Returns `{ "rows", "total", "may_resolve_nominations", "may_resolve_names", "default_locale", "elections" }`: the page, ordered by `sort_at`, kind and id; the number of rows that pass the filters; whether the caller may resolve the nomination rows, holding `nomination.confirm` on the project, and the name-change rows, holding `project.edit_entities` there, as admin_nomination_actions asks them; the project's default locale; and every election of the project, `{ "id", "name" }`. Every row has `kind`, `id` and `sort_at`, plus:
-- - a group: `id` `group:<election id>:<md5 of the key>`, suffixed `:alliance` for an alliance group; `election` `{ id, name }`; `requested_name`, the earliest member's spelling; `name_key`; `parent_required`, whether the election requires the members to have a parent; `accept_effect`, `{ "type": "link", "entity_id", "name" }` when exactly one party of the project (an alliance for an alliance group) holds a name with the key in any locale, `{ "type": "ambiguous" }` when several do and `{ "type": "create" }` when none does; and `members`, oldest first, each `{ nomination_id, version, entity_type, entity_id, contestant_name, constituency: { id, name } }`. `sort_at` is the oldest member's `created_at`.
-- - a provisional parent: `nomination_id`, `version`, `entity_type`, `entity_id`, `name`, `entity_confirmed`, `election`, `constituency`, `children_count`, `parent_required` (whether a child stands where a parent is required) and `created_at`. `entity_confirmed` is the party's or alliance's own confirmation: confirming the nomination does not confirm the party, and voters see it only once both are.
-- - an unconfirmed nomination: `nomination_id`, `version`, `entity_type`, `entity_id`, `contestant_name`, `entity_confirmed`, `parent_confirmed`, whether its parent nomination and that one's entity are both confirmed, without which it cannot be, or null for a nomination under no other, `election`, `constituency` and `election_symbol`.
-- - a name change: `request_id`, `request_version`, `entity_type`, `entity_id`, `entity_version`, `current`, the entity's names in the shape of the request, and `requested`, the request's names.
-- `contestant_name` is a candidate's first and last name as one string, and another entity's localized name. A `version` is the `updated_at` admin_nomination_actions compares.
--
-- The query matches, case-insensitively and as a literal substring compared with strpos, the requested names and their key, the contestants' names, the parties' names (a provisional parent's own, an unconfirmed nomination's parent's) and a name request's current and requested names. No address and no reason is returned or searched.
--
-- For a caller who holds `project.edit_entities` on p_project_id; NULL, never a raise, for everyone else, asked before the kind is checked. It writes nothing.
--
-- The page comes from private.pending_tasks_page.
--
-- SECURITY DEFINER because the page's provisional test reads public.grants and a parent's name is returned where the caller's policies might refuse it. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_pending_tasks (
  p_project_id uuid,
  p_kind text,
  p_election_id uuid,
  p_search text,
  p_offset integer,
  p_limit integer
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_page jsonb;
BEGIN
  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RETURN NULL;
  END IF;

  IF p_kind IS NOT NULL AND p_kind NOT IN ('requested-party', 'requested-alliance', 'provisional', 'unconfirmed', 'name-change') THEN
    RAISE EXCEPTION 'admin_pending_tasks: unknown kind'
      USING ERRCODE = '22023';
  END IF;

  v_page := private.pending_tasks_page(ARRAY[p_project_id], p_kind, p_election_id, p_search, p_offset, p_limit);

  RETURN jsonb_build_object(
    'rows', COALESCE((
      SELECT jsonb_agg(r.value -> 'task' ORDER BY r.position)
      FROM jsonb_array_elements(v_page -> 'rows') WITH ORDINALITY AS r (value, position)
    ), '[]'::jsonb),
    'total', v_page -> 'total',
    'may_resolve_nominations', COALESCE(public.user_can('project', p_project_id, 'nomination.confirm'), false),
    'may_resolve_names', COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false),
    'default_locale', public.project_default_locale(p_project_id),
    'elections', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', el.id, 'name', el.name) ORDER BY el.sort_order NULLS LAST, el.id)
      FROM public.elections el
      WHERE el.project_id = p_project_id
    ), '[]'::jsonb)
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_pending_tasks (uuid, text, uuid, text, integer, integer)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_pending_tasks (uuid, text, uuid, text, integer, integer) TO authenticated;
