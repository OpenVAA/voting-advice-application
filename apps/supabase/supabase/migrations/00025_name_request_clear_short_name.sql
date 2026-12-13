--------------------------------------------------------------------------------
-- An organization's name request can ask for its short name to be cleared
--
-- WHAT IT ADDS. Nothing.
--
-- WHAT IT CHANGES. public.request_entity_name_change(uuid, entity_type, uuid, jsonb) accepts a JSON null for an organization's `short_name` and stores it in the request as a JSON null, so approving the request through admin_nomination_actions' `approve-name` clears the organization's short name. A short name that is neither a localized string nor null is still refused 22023. The function keeps its signature, security, search_path and grants.
--
-- WHAT IT LEAVES. Every table, policy, trigger and other function.
--------------------------------------------------------------------------------


--------------------------------------------------------------------------------
-- request_entity_name_change: an entity's own editor asks for a change of the entity's names
--
-- Arguments: the project, the entity's type and id, and p_names, the names asked for. A candidate's p_names is exactly `{ first_name, last_name }`, each a non-blank string of at most 200 characters. An organization's is `{ name, short_name? }`, each a localized string object whose values are at most 200 characters, `name` holding a non-blank entry in the project's default locale; `short_name` may instead be a JSON null, which asks for the short name to be cleared and is stored as a JSON null. The names are stored trimmed. Only candidates and organizations are served, though the table names all four entity types.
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
       OR btrim(p_names ->> 'first_name') = ''
       OR btrim(p_names ->> 'last_name') = ''
       OR char_length(btrim(p_names ->> 'first_name')) > 200
       OR char_length(btrim(p_names ->> 'last_name')) > 200 THEN
      RAISE EXCEPTION 'request_entity_name_change: a candidate asks for a non-blank first_name and last_name of at most 200 characters'
        USING ERRCODE = '22023';
    END IF;

    v_details := jsonb_build_object(
      'first_name', btrim(p_names ->> 'first_name'),
      'last_name', btrim(p_names ->> 'last_name'));
  ELSIF p_entity_type = 'organization' THEN
    v_locale := public.project_default_locale(p_project_id);

    IF NOT v_keys <@ ARRAY['name', 'short_name']
       OR NOT public.is_localized_string(p_names -> 'name')
       OR COALESCE(btrim(p_names -> 'name' ->> v_locale), '') = ''
       OR (
         p_names ? 'short_name'
         AND jsonb_typeof(p_names -> 'short_name') <> 'null'
         AND NOT public.is_localized_string(p_names -> 'short_name')
       )
       OR EXISTS (
         SELECT 1
         FROM jsonb_each_text(p_names -> 'name') v
         WHERE char_length(btrim(v.value)) > 200
       )
       OR EXISTS (
         SELECT 1
         FROM jsonb_each_text(CASE WHEN jsonb_typeof(p_names -> 'short_name') = 'object' THEN p_names -> 'short_name' ELSE '{}'::jsonb END) v
         WHERE char_length(btrim(v.value)) > 200
       ) THEN
      RAISE EXCEPTION 'request_entity_name_change: an organization asks for a localized name with an entry in the project default locale, and optionally a localized short_name or null, each value at most 200 characters'
        USING ERRCODE = '22023';
    END IF;

    v_details := jsonb_build_object(
      'name', (SELECT jsonb_object_agg(v.key, btrim(v.value)) FROM jsonb_each_text(p_names -> 'name') v));

    IF jsonb_typeof(p_names -> 'short_name') = 'null' THEN
      v_details := v_details || jsonb_build_object('short_name', 'null'::jsonb);
    ELSIF p_names ? 'short_name' THEN
      v_details := v_details || jsonb_build_object(
        'short_name', (SELECT jsonb_object_agg(v.key, btrim(v.value)) FROM jsonb_each_text(p_names -> 'short_name') v));
    END IF;
  ELSE
    RAISE EXCEPTION 'request_entity_name_change: the entity type must be candidate or organization'
      USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.contestant_requests r
  WHERE r.project_id = p_project_id
    AND r.entity_type = p_entity_type
    AND COALESCE(r.candidate_id, r.organization_id, r.faction_id, r.alliance_id) = p_entity_id
    AND r.kind = 'name'
    AND r.status = 'pending';

  UPDATE public.contestant_requests r
  SET dismissed_at = now()
  WHERE r.project_id = p_project_id
    AND r.entity_type = p_entity_type
    AND COALESCE(r.candidate_id, r.organization_id, r.faction_id, r.alliance_id) = p_entity_id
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

