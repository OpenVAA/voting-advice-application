-- Test contestants: invented candidates and organizations for trying the apps
--
-- A test contestant is a row of public.candidates or public.organizations whose `is_test` is true. It is public nowhere: private.entity_has_confirmed_nomination and private.nomination_entities_confirmed (301-auth-functions.sql) pass over test nominations, so only a caller with authority over the project or the entity reads one. It counts toward no limit of a plan, is in no mailing and is listed only on the Admin App's Try page, never in its contestant list, and a test contestant and a real one never stand under each other.
--
-- Provides:
-- - private.entity_is_test() - whether a candidate or an organization is a test one
-- - private.enforce_test_mark() - trigger: the mark is set at creation by admin_add_test_contestants alone, and never changed
-- - private.set_nomination_test_mark() - trigger: a nomination carries its entity's mark, and stands under a nomination of the same mark
-- - admin_add_test_contestants() - creates test organizations and candidates with their nominations
-- - admin_remove_test_contestants() - deletes every test contestant of a project
--
-- Depends on:
-- - 011-validation-functions.sql (nomination_shape_rule)
-- - 102-entities.sql, 104-nominations.sql (the `is_test` columns)
-- - 114-entitlements.sql (private.feature_allowed)
-- - 510-tenancy-rpcs.sql (private.require_project_permission)
--------------------------------------------------------------------------------
-- entity_is_test: whether the candidate or organization is a test one
--
-- False for a faction, an alliance and an entity that does not exist. SECURITY DEFINER so the answer does not depend on what the caller reads.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.entity_is_test (
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    CASE p_entity_type
      WHEN 'candidate' THEN (SELECT c.is_test FROM public.candidates c WHERE c.id = p_entity_id)
      WHEN 'organization' THEN (SELECT o.is_test FROM public.organizations o WHERE o.id = p_entity_id)
    END,
    false
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.entity_is_test (public.entity_type, uuid)
FROM
  PUBLIC,
  anon,
  authenticated;

--------------------------------------------------------------------------------
-- enforce_test_mark: `is_test` is written by admin_add_test_contestants alone
--
-- An insert may carry the mark only inside admin_add_test_contestants, which says so in `openvaa.adding_test_contestants` for the length of its own inserts. No update changes the mark, whoever makes it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.enforce_test_mark () RETURNS TRIGGER LANGUAGE plpgsql
SET
  search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.is_test AND current_setting('openvaa.adding_test_contestants', true) IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'is_test is set by admin_add_test_contestants alone'
        USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.is_test IS DISTINCT FROM OLD.is_test THEN
    RAISE EXCEPTION 'is_test is never changed'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_test_mark
BEFORE INSERT OR UPDATE OF is_test ON public.candidates FOR EACH ROW
EXECUTE FUNCTION private.enforce_test_mark ();

CREATE TRIGGER enforce_test_mark
BEFORE INSERT OR UPDATE OF is_test ON public.organizations FOR EACH ROW
EXECUTE FUNCTION private.enforce_test_mark ();

--------------------------------------------------------------------------------
-- set_nomination_test_mark: a nomination carries its entity's mark
--
-- Writes the entity's own mark over whatever the row names, so no writer chooses it. A nomination under another must carry that one's mark: a real contestant never stands under a test one, nor a test one under a real one, whoever writes the row. A parent that does not exist is validate_nomination's to refuse.
--
-- SECURITY DEFINER so the two reads find their rows whatever the writer reads.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.set_nomination_test_mark () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_parent_is_test boolean;
BEGIN
  NEW.is_test := private.entity_is_test('candidate', NEW.candidate_id) OR private.entity_is_test('organization', NEW.organization_id);

  IF NEW.parent_nomination_id IS NOT NULL THEN
    SELECT p.is_test INTO v_parent_is_test FROM public.nominations p WHERE p.id = NEW.parent_nomination_id;
    IF FOUND AND v_parent_is_test <> NEW.is_test THEN
      RAISE EXCEPTION 'A test contestant and a real one do not stand under each other (nomination %)', NEW.parent_nomination_id
        USING ERRCODE = 'OV029';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER set_nomination_test_mark
BEFORE INSERT OR UPDATE OF is_test,
candidate_id,
organization_id,
faction_id,
alliance_id,
parent_nomination_id ON public.nominations FOR EACH ROW
EXECUTE FUNCTION private.set_nomination_test_mark ();

--------------------------------------------------------------------------------
-- admin_add_test_contestants: create test organizations and candidates, with their nominations
--
-- p_organizations is a JSON array of `{ "key", "name", "short_name", "color", "info", "answers", "contests" }` and p_candidates one of `{ "first_name", "last_name", "info", "answers", "organization_key", "organization_id", "contests" }`. `contests` is an array of `{ "election_id", "constituency_id" }`. A candidate stands under the organization its `organization_key` names among p_organizations, or under the test organization of the project its `organization_id` names, or under none.
--
-- Every entity is created confirmed and marked as a test one. At each of its contests an organization is nominated where the election's nomination shape admits one, and a candidate where it admits one: under its organization's nomination there, which is created when the organization has none, or alone where the shape lets a candidate stand alone. A contest whose shape has no place for the row is passed over. Every nomination is confirmed and at the election's current round.
--
-- All or none. Returns `{ "organizations": [<id>], "candidates": [<id>] }` in the order given.
--
-- Refusals: 42501 without `project.edit_entities` and `project.edit_nominations` on p_project_id; `OV109` when the project's plan lacks the feature `try_apps`; 22023 for an argument that is no array, a candidate without a name, or an organization that is not a test one of the project; OV030 when the project would hold more than 300 test contestants. A contest outside the project and a stored shape the tables refuse raise as for any writer.
--
-- SECURITY DEFINER: confirming is an administrator's right, and an editor may create a confirmed test contestant and no other confirmed one.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_add_test_contestants (
  p_project_id uuid,
  p_organizations jsonb,
  p_candidates jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_item jsonb;
  v_contest jsonb;
  v_id uuid;
  v_organization_id uuid;
  v_election_id uuid;
  v_constituency_id uuid;
  v_shape public.nomination_shape;
  v_round integer;
  v_rule public.nomination_admission;
  v_parent_id uuid;
  v_keys jsonb := '{}'::jsonb;
  v_organization_ids uuid[] := ARRAY[]::uuid[];
  v_candidate_ids uuid[] := ARRAY[]::uuid[];
BEGIN
  PERFORM private.require_project_permission('admin_add_test_contestants', p_project_id, 'project.edit_entities');
  PERFORM private.require_project_permission('admin_add_test_contestants', p_project_id, 'project.edit_nominations');

  IF NOT private.feature_allowed(p_project_id, 'try_apps') THEN
    RAISE EXCEPTION 'admin_add_test_contestants: the project''s plan does not include test contestants'
      USING ERRCODE = 'OV109';
  END IF;

  IF jsonb_typeof(p_organizations) IS DISTINCT FROM 'array' OR jsonb_typeof(p_candidates) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'admin_add_test_contestants: the organizations and the candidates are each an array'
      USING ERRCODE = '22023';
  END IF;

  IF (SELECT count(*) FROM public.candidates c WHERE c.project_id = p_project_id AND c.is_test)
     + (SELECT count(*) FROM public.organizations o WHERE o.project_id = p_project_id AND o.is_test)
     + jsonb_array_length(p_organizations) + jsonb_array_length(p_candidates) > 300 THEN
    RAISE EXCEPTION 'admin_add_test_contestants: a project holds at most 300 test contestants'
      USING ERRCODE = 'OV030';
  END IF;

  PERFORM set_config('openvaa.adding_test_contestants', 'true', true);

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_organizations)
  LOOP
    INSERT INTO public.organizations (project_id, name, short_name, color, info, answers, confirmed, is_test)
    VALUES (
      p_project_id,
      v_item -> 'name',
      NULLIF(v_item -> 'short_name', 'null'::jsonb),
      NULLIF(v_item -> 'color', 'null'::jsonb),
      NULLIF(v_item -> 'info', 'null'::jsonb),
      COALESCE(NULLIF(v_item -> 'answers', 'null'::jsonb), '{}'::jsonb),
      true,
      true
    )
    RETURNING id INTO v_id;

    v_organization_ids := v_organization_ids || v_id;
    IF v_item ->> 'key' IS NOT NULL THEN
      v_keys := v_keys || jsonb_build_object(v_item ->> 'key', v_id);
    END IF;

    FOR v_contest IN SELECT * FROM jsonb_array_elements(COALESCE(NULLIF(v_item -> 'contests', 'null'::jsonb), '[]'::jsonb))
    LOOP
      v_election_id := (v_contest ->> 'election_id')::uuid;
      v_constituency_id := (v_contest ->> 'constituency_id')::uuid;
      SELECT e.nomination_shape, e.current_round INTO v_shape, v_round
      FROM public.elections e
      WHERE e.id = v_election_id AND e.project_id = p_project_id;

      IF public.nomination_shape_rule(v_shape, 'organization') = 'admitted' THEN
        INSERT INTO public.nominations (project_id, organization_id, election_id, constituency_id, election_round, confirmed)
        VALUES (p_project_id, v_id, v_election_id, v_constituency_id, v_round, true)
        ON CONFLICT DO NOTHING;
      END IF;
    END LOOP;
  END LOOP;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_candidates)
  LOOP
    IF NULLIF(v_item ->> 'first_name', '') IS NULL OR NULLIF(v_item ->> 'last_name', '') IS NULL THEN
      RAISE EXCEPTION 'admin_add_test_contestants: a candidate has a first and a last name'
        USING ERRCODE = '22023';
    END IF;

    v_organization_id := COALESCE((v_keys ->> (v_item ->> 'organization_key'))::uuid, (v_item ->> 'organization_id')::uuid);
    IF v_organization_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = v_organization_id AND o.project_id = p_project_id AND o.is_test
    ) THEN
      RAISE EXCEPTION 'admin_add_test_contestants: a test candidate stands under a test organization of the project'
        USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.candidates (project_id, first_name, last_name, info, answers, confirmed, is_test)
    VALUES (
      p_project_id,
      v_item ->> 'first_name',
      v_item ->> 'last_name',
      NULLIF(v_item -> 'info', 'null'::jsonb),
      COALESCE(NULLIF(v_item -> 'answers', 'null'::jsonb), '{}'::jsonb),
      true,
      true
    )
    RETURNING id INTO v_id;

    v_candidate_ids := v_candidate_ids || v_id;

    FOR v_contest IN SELECT * FROM jsonb_array_elements(COALESCE(NULLIF(v_item -> 'contests', 'null'::jsonb), '[]'::jsonb))
    LOOP
      v_election_id := (v_contest ->> 'election_id')::uuid;
      v_constituency_id := (v_contest ->> 'constituency_id')::uuid;
      SELECT e.nomination_shape, e.current_round INTO v_shape, v_round
      FROM public.elections e
      WHERE e.id = v_election_id AND e.project_id = p_project_id;

      v_rule := public.nomination_shape_rule(v_shape, 'candidate');
      v_parent_id := NULL;

      IF v_organization_id IS NOT NULL AND public.nomination_shape_rule(v_shape, 'organization') = 'admitted' THEN
        SELECT n.id INTO v_parent_id
        FROM public.nominations n
        WHERE n.organization_id = v_organization_id
          AND n.election_id = v_election_id
          AND n.constituency_id = v_constituency_id
          AND COALESCE(n.election_round, 1) = COALESCE(v_round, 1)
          AND n.parent_nomination_id IS NULL;

        IF v_parent_id IS NULL THEN
          INSERT INTO public.nominations (project_id, organization_id, election_id, constituency_id, election_round, confirmed)
          VALUES (p_project_id, v_organization_id, v_election_id, v_constituency_id, v_round, true)
          RETURNING id INTO v_parent_id;
        END IF;
      END IF;

      IF v_rule = 'admitted' OR (v_rule = 'parent_required' AND v_parent_id IS NOT NULL) THEN
        INSERT INTO public.nominations (
          project_id, candidate_id, election_id, constituency_id, election_round, parent_nomination_id, confirmed
        )
        VALUES (p_project_id, v_id, v_election_id, v_constituency_id, v_round, v_parent_id, true)
        ON CONFLICT DO NOTHING;
      END IF;
    END LOOP;
  END LOOP;

  PERFORM set_config('openvaa.adding_test_contestants', '', true);

  RETURN jsonb_build_object('organizations', to_jsonb(v_organization_ids), 'candidates', to_jsonb(v_candidate_ids));
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_add_test_contestants (uuid, jsonb, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_add_test_contestants (uuid, jsonb, jsonb) TO authenticated;

--------------------------------------------------------------------------------
-- admin_remove_test_contestants: delete every test contestant of a project
--
-- Deletes the project's test nominations, those under another first, and then its test candidates and organizations. Returns how many entities were deleted. Refuses with 42501 without `project.edit_entities` and `project.edit_nominations` on p_project_id.
--
-- SECURITY DEFINER so the deletion is whole whatever the caller's own policies admit row by row.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_remove_test_contestants (p_project_id uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_candidates integer;
  v_organizations integer;
BEGIN
  PERFORM private.require_project_permission('admin_remove_test_contestants', p_project_id, 'project.edit_entities');
  PERFORM private.require_project_permission('admin_remove_test_contestants', p_project_id, 'project.edit_nominations');

  DELETE FROM public.nominations n
  WHERE n.project_id = p_project_id AND n.is_test AND n.parent_nomination_id IS NOT NULL;

  DELETE FROM public.nominations n
  WHERE n.project_id = p_project_id AND n.is_test;

  DELETE FROM public.candidates c
  WHERE c.project_id = p_project_id AND c.is_test;
  GET DIAGNOSTICS v_candidates = ROW_COUNT;

  DELETE FROM public.organizations o
  WHERE o.project_id = p_project_id AND o.is_test;
  GET DIAGNOSTICS v_organizations = ROW_COUNT;

  RETURN v_candidates + v_organizations;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_remove_test_contestants (uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_remove_test_contestants (uuid) TO authenticated;
