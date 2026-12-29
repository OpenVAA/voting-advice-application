--------------------------------------------------------------------------------
-- An entity's editor accepts the terms of use before storing anything
--
-- WHAT IT ADDS. The function private.terms_of_use_accepted and the trigger enforce_terms_of_use_accepted on the four entity tables and on nominations, which refuses with OV026 a write of a signed-in user who may only edit the entity and has not accepted the project's terms.
--
-- WHAT IT CHANGES. request_entity_name_change refuses the same caller with the same code, and storage_path_can denies them a file of the entity.
--
-- WHAT IT LEAVES. Administrators, the service role, the rows a registration writes, and the first names a party gives itself.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.terms_of_use_accepted (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.terms_of_use_acceptances t WHERE t.user_id = (SELECT auth.uid()) AND t.project_id = p_project_id
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.terms_of_use_accepted (uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION private.terms_of_use_accepted (uuid) TO authenticated;

CREATE OR REPLACE FUNCTION private.enforce_terms_of_use_accepted () RETURNS trigger LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_row jsonb := to_jsonb(COALESCE(NEW, OLD));
  v_project_id uuid := (v_row ->> 'project_id')::uuid;
  v_names constant text[] := ARRAY['name', 'short_name', 'updated_at'];
BEGIN
  -- Asked apart from the next question, whose function no other role may execute.
  IF current_user <> 'authenticated' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  IF private.terms_of_use_accepted(v_project_id) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_TABLE_NAME = 'organizations' AND TG_OP = 'UPDATE'
     AND v_row - v_names = to_jsonb(OLD) - v_names
     AND COALESCE(private.blank_trimmed(to_jsonb(OLD) -> 'name' ->> public.project_default_locale(v_project_id)), '') = '' THEN
    RETURN NEW;
  END IF;

  IF public.user_can('project', v_project_id, TG_ARGV[0]::public.grant_permission) IS NOT TRUE THEN
    RAISE EXCEPTION 'The terms of use of the project are not accepted' USING ERRCODE = 'OV026';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.enforce_terms_of_use_accepted ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE TRIGGER enforce_terms_of_use_accepted
BEFORE UPDATE ON public.candidates FOR EACH ROW
EXECUTE FUNCTION private.enforce_terms_of_use_accepted ('project.edit_entities');

CREATE TRIGGER enforce_terms_of_use_accepted
BEFORE UPDATE ON public.organizations FOR EACH ROW
EXECUTE FUNCTION private.enforce_terms_of_use_accepted ('project.edit_entities');

CREATE TRIGGER enforce_terms_of_use_accepted
BEFORE UPDATE ON public.factions FOR EACH ROW
EXECUTE FUNCTION private.enforce_terms_of_use_accepted ('project.edit_entities');

CREATE TRIGGER enforce_terms_of_use_accepted
BEFORE UPDATE ON public.alliances FOR EACH ROW
EXECUTE FUNCTION private.enforce_terms_of_use_accepted ('project.edit_entities');

CREATE TRIGGER enforce_terms_of_use_accepted
BEFORE INSERT OR UPDATE OR DELETE ON public.nominations FOR EACH ROW
EXECUTE FUNCTION private.enforce_terms_of_use_accepted ('project.edit_nominations');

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

  IF NOT private.terms_of_use_accepted(p_project_id) THEN
    RAISE EXCEPTION 'request_entity_name_change: the terms of use of the project are not accepted'
      USING ERRCODE = 'OV026';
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

CREATE OR REPLACE FUNCTION public.storage_path_can (
  p_scope public.grant_scope_type,
  p_project text,
  p_type text,
  p_id text,
  p_verb public.storage_verb
) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_permission public.grant_permission;
  v_project_id uuid;
  v_entity_id uuid;
  v_row_project uuid;
  v_entity_type public.entity_type;
BEGIN
  IF p_scope IS NULL OR p_type IS NULL OR p_verb IS NULL THEN
    RETURN false;
  END IF;

  -- The mapping. Each arm's two permissions are the ones that segment's own table policies ask: the four entity tables ask entity.read_answers / entity.edit_answers at entity scope and project.read_entities / project.edit_entities at project scope; elections, constituencies and constituency_groups ask project.read_structure / project.edit_structure; questions and question_categories ask project.read_structure / project.edit_questions, and project.edit_questions for a read of a draft; nominations ask project.read_entities / project.edit_nominations; and the project-level path is app_settings' own pair, project.read_structure / project.edit_app_settings.
  IF p_scope = 'entity' THEN
    -- Only the four entity tables have an entity-scope answer. The other seven segments are reachable at project scope only, so here they fall through and deny.
    v_permission := CASE
      WHEN p_type IN ('candidates', 'organizations', 'factions', 'alliances') THEN
        (CASE p_verb WHEN 'read' THEN 'entity.read_answers' ELSE 'entity.edit_answers' END)
      ELSE NULL
    END::public.grant_permission;
    v_entity_type := CASE p_type
      WHEN 'candidates' THEN 'candidate'
      WHEN 'organizations' THEN 'organization'
      WHEN 'factions' THEN 'faction'
      WHEN 'alliances' THEN 'alliance'
    END::public.entity_type;
  ELSIF p_scope = 'project' THEN
    v_permission := CASE
      WHEN p_type IN ('candidates', 'organizations', 'factions', 'alliances') THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_entities' ELSE 'project.edit_entities' END)
      WHEN p_type IN ('elections', 'constituencies', 'constituency_groups') THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_structure' ELSE 'project.edit_structure' END)
      WHEN p_type IN ('questions', 'question_categories') THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_structure' ELSE 'project.edit_questions' END)
      WHEN p_type = 'nominations' THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_entities' ELSE 'project.edit_nominations' END)
      WHEN p_type = 'project' THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_structure' ELSE 'project.edit_app_settings' END)
      ELSE NULL
    END::public.grant_permission;
  ELSE
    -- account and global are not scopes a path names. A grant held at either still counts, because user_can asked at project or entity scope reaches down from the scopes above.
    RETURN false;
  END IF;

  -- The fall-through: an unrecognised type segment denies.
  IF v_permission IS NULL THEN
    RETURN false;
  END IF;

  v_project_id := p_project::uuid;

  -- Files are counted and cleaned up under the folder written in this form alone.
  IF p_verb = 'write' AND p_project <> v_project_id::text THEN
    RETURN false;
  END IF;

  -- The project-level path names no row, so there is nothing to pair it against.
  IF p_scope = 'project' AND p_type = 'project' THEN
    RETURN public.user_can('project', v_project_id, v_permission);
  END IF;

  v_entity_id := p_id::uuid;

  EXECUTE format('SELECT project_id FROM public.%I WHERE id = $1', p_type)
  INTO v_row_project
  USING v_entity_id;

  -- No row in the table the segment names: the type/id pairing refusal.
  IF v_row_project IS NULL THEN
    RETURN false;
  END IF;

  -- The row exists but lives in another project: the path-forgery refusal.
  IF v_row_project <> v_project_id THEN
    RETURN false;
  END IF;

  IF p_scope = 'entity' THEN
    -- Contestant editing: an entity-scope write is refused while it is `locked` in the project. The setting is read through the invoker helper `private.contestant_editing_in` rather than `private.project_contestant_editing`, so no second definer call is nested in this one.
    IF p_verb = 'write' AND EXISTS (
      SELECT 1
      FROM public.app_settings s
      WHERE s.project_id = v_project_id
        AND private.contestant_editing_in(s.settings) = 'locked'
    ) THEN
      RETURN false;
    END IF;

    -- The lifecycle status: an entity-scope write is refused while the project is not `active`, and once the time its plan gives the Contestant App has run out. The status is read inline, like the setting above.
    IF p_verb = 'write' AND NOT EXISTS (
      SELECT 1
      FROM public.projects p
      WHERE p.id = v_project_id
        AND p.status = 'active'
        AND NOT private.contestant_time_over(p.id)
    ) THEN
      RETURN false;
    END IF;

    IF p_verb = 'write' AND NOT private.terms_of_use_accepted(v_project_id) THEN
      RETURN false;
    END IF;

    RETURN public.user_can('entity', v_entity_id, v_permission, v_entity_type);
  END IF;

  -- A draft category, a draft question and a question of a draft category are read, as their tables read them, under `project.edit_questions` alone. The draft states are read here rather than through private.question_category_is_draft, so no second definer call is nested in this one.
  IF p_verb = 'read'
     AND (
       (p_type = 'question_categories' AND EXISTS (
         SELECT 1 FROM public.question_categories c WHERE c.id = v_entity_id AND c.draft
       ))
       OR (p_type = 'questions' AND EXISTS (
         SELECT 1
         FROM public.questions q
         LEFT JOIN public.question_categories c ON c.id = q.category_id
         WHERE q.id = v_entity_id
           AND (q.draft OR COALESCE(c.draft, true))
       ))
     ) THEN
    v_permission := 'project.edit_questions';
  END IF;

  RETURN public.user_can('project', v_project_id, v_permission);
EXCEPTION
  WHEN OTHERS THEN
    RETURN false;
END;
$$;
