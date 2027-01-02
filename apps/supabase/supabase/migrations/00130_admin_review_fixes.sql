-- Test contestants, preview links, the marks of getting started, the within-category rule and the deletion of one's own account: functions simplified, names changed, the opening of a link held to its project, one permission gate, test answers left out of a confirmation and the second factor asked before an administrator's account is deleted, one section each.
--
-- WHAT IT CHANGES. private.nomination_test_mark reads the entity's mark through private.entity_is_test. public.project_open_to_public is renamed to public.project_open_without_preview and answers through public.project_open_for_voters; public.get_nominations and public.start_voter_session ask it under the new name. The column public.projects.marked_steps, its check constraint and public.mark_project_step are renamed to getting_started_done, projects_getting_started_done_check and public.mark_getting_started_step. public.open_preview_link takes the project and counts an opening only for a link of that project; it answers `expires_at` alone. public.mark_getting_started_step judges a step's name through private.feature_keywords_valid. private.previewing answers through public.previewed_project. The two test-contestant functions and the three admin preview-link functions ask their permissions through private.require_project_permission, so a refusal names the permission, and a project that does not exist is reported (P0002) to a caller with the permission at global scope. private.question_stored_answers also returns `is_test`, and the confirmation of a change to an answered question or to the type of its category counts the answers of real contestants alone. private.test_mark_guard and private.nomination_test_mark, with their triggers, are renamed to enforce_test_mark and set_nomination_test_mark, and the triggers within_category_question and within_category_questions_held to enforce_question_within_category and enforce_questions_within_category, whose functions compare through the new private.question_outside_category. public.previewed_project, private.previewing, private.admit_preview and the setting `openvaa.preview_project` are renamed to public.preview_link_project, private.preview_link_admits, private.admit_preview_link and `openvaa.preview_link_project`, and a working link is admitted without asking how many times it was opened. public.delete_own_account refuses (42501) a caller who holds a grant wider than one entity and whose session owes a second factor. private.admin_contestant_matches and public.admin_contestant_page leave test contestants out, and with them the search for ids and a mailing's group. The plan feature `previews` is renamed to `try_apps`, in the two functions that ask it and in every stored list of features. public.admin_move_constituencies is added: it puts constituencies under another one in one version-checked call, all of them or none.
--
-- WHAT IT LEAVES. Every grant, every answer but those of open_preview_link, private.question_stored_answers and the two contestant-list functions, and, the refusals, the confirmation and the admission of a link named above aside, what each function admits and refuses.

--------------------------------------------------------------------------------
-- nomination_test_mark: the entity's mark is read through entity_is_test
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_test_mark () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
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

--------------------------------------------------------------------------------
-- project_open_without_preview: the new name of project_open_to_public, answered through project_open_for_voters
--------------------------------------------------------------------------------
ALTER FUNCTION public.project_open_to_public (uuid)
RENAME TO project_open_without_preview;

CREATE OR REPLACE FUNCTION public.project_open_without_preview (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT public.project_open_for_voters(p_project_id) AND COALESCE((SELECT p.open_for_voters FROM public.projects p WHERE p.id = p_project_id), false);
$$;

CREATE OR REPLACE FUNCTION public.get_nominations (
  p_project_id uuid,
  p_election_id uuid DEFAULT NULL,
  p_constituency_id uuid DEFAULT NULL,
  p_include_unconfirmed boolean DEFAULT false,
  p_election_round integer DEFAULT NULL
) RETURNS TABLE (
  id uuid,
  name jsonb,
  short_name jsonb,
  info jsonb,
  color jsonb,
  image jsonb,
  sort_order integer,
  subtype text,
  custom_data jsonb,
  entity_type public.entity_type,
  candidate_id uuid,
  organization_id uuid,
  faction_id uuid,
  alliance_id uuid,
  election_id uuid,
  constituency_id uuid,
  election_round integer,
  election_symbol text,
  parent_nomination_id uuid,
  entity_id uuid,
  entity_name jsonb,
  entity_short_name jsonb,
  entity_info jsonb,
  entity_color jsonb,
  entity_image jsonb,
  entity_sort_order integer,
  entity_subtype text,
  entity_custom_data jsonb,
  entity_answers jsonb,
  entity_first_name text,
  entity_last_name text
) LANGUAGE sql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
  SELECT
    n.id, n.name, n.short_name, n.info, n.color, n.image,
    n.sort_order, n.subtype, n.custom_data,
    n.entity_type,
    n.candidate_id, n.organization_id, n.faction_id, n.alliance_id,
    n.election_id, n.constituency_id, n.election_round, n.election_symbol,
    n.parent_nomination_id,
    COALESCE(n.candidate_id, n.organization_id, n.faction_id, n.alliance_id) AS entity_id,
    COALESCE(o.name, f.name, a.name) AS entity_name,
    COALESCE(c.short_name, o.short_name, f.short_name, a.short_name) AS entity_short_name,
    COALESCE(c.info, o.info, f.info, a.info) AS entity_info,
    COALESCE(c.color, o.color, f.color, a.color) AS entity_color,
    COALESCE(c.image, o.image, f.image, a.image) AS entity_image,
    COALESCE(c.sort_order, o.sort_order, f.sort_order, a.sort_order) AS entity_sort_order,
    COALESCE(c.subtype, o.subtype, f.subtype, a.subtype) AS entity_subtype,
    COALESCE(c.custom_data, o.custom_data, f.custom_data, a.custom_data) AS entity_custom_data,
    COALESCE(c.answers, o.answers) AS entity_answers,
    c.first_name AS entity_first_name,
    c.last_name AS entity_last_name
  FROM public.nominations n
  -- The project term belongs in the JOIN condition, not the WHERE clause. These are LEFT joins and three of the four aliases are NULL on any row, so a WHERE predicate on a right-hand table would discard every nomination whose entity is of another type. In the ON clause a non-matching entity resolves to NULL, which the trailing COALESCE filter handles.
  LEFT JOIN public.candidates c ON n.candidate_id = c.id AND c.project_id = p_project_id
  LEFT JOIN public.organizations o ON n.organization_id = o.id AND o.project_id = p_project_id
  LEFT JOIN public.factions f ON n.faction_id = f.id AND f.project_id = p_project_id
  LEFT JOIN public.alliances a ON n.alliance_id = a.id AND a.project_id = p_project_id
  -- The project predicate is an unconditional equality rather than the `IS NULL OR` shape the other filters use: there is no every-project case.
  WHERE n.project_id = p_project_id
    AND (p_election_id IS NULL OR n.election_id = p_election_id)
    AND (p_constituency_id IS NULL OR n.constituency_id = p_constituency_id)
    AND (p_include_unconfirmed OR n.confirmed)
    -- nominations.election_round is a scalar integer, so this is an equality rather than the array containment that get_questions uses against the JSONB election_rounds on questions and question categories.
    AND (p_election_round IS NULL OR n.election_round = p_election_round)
    -- SECURITY INVOKER means the LEFT JOINs run with the caller's permissions, so RLS-hidden entity rows return NULL on the entity-side columns. Drop rows where every entity-side join resolved to NULL. With the join predicates above, this filter also drops a nomination whose entity belongs to another project.
    AND COALESCE(c.id, o.id, f.id, a.id) IS NOT NULL
    -- A test nomination is listed only while the project is closed to the public, so a caller who may read it sees an open project as its voters do. The sub-select is asked once, and only when a test row is met.
    AND (NOT n.is_test OR NOT (SELECT public.project_open_without_preview(p_project_id)))
  ORDER BY n.sort_order NULLS LAST, n.id;
$$;

CREATE OR REPLACE FUNCTION public.start_voter_session (p_project_id uuid) RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_max bigint := private.project_limit(p_project_id, 'voter_sessions');
BEGIN
  IF v_max IS NULL OR NOT public.project_open_without_preview(p_project_id) THEN
    RETURN true;
  END IF;

  v_max := CASE
    WHEN private.elections_over(p_project_id)
      THEN v_max + v_max * COALESCE(private.project_limit(p_project_id, 'voter_session_grace'), 0) / 100
  END;

  -- Judged and counted in one statement, so visits that arrive together cannot share the last place.
  INSERT INTO private.project_usage AS u (project_id, key, used)
  SELECT p_project_id, 'voter_sessions', 1
  WHERE v_max IS NULL OR v_max > 0
  ON CONFLICT (project_id, key) DO UPDATE SET used = u.used + 1
  WHERE v_max IS NULL OR u.used < v_max;
  RETURN FOUND;
END;
$$;

--------------------------------------------------------------------------------
-- projects.getting_started_done and mark_getting_started_step: the new names of marked_steps and mark_project_step
--------------------------------------------------------------------------------
ALTER TABLE public.projects
RENAME COLUMN marked_steps TO getting_started_done;

ALTER TABLE public.projects
RENAME CONSTRAINT projects_marked_steps_check TO projects_getting_started_done_check;

ALTER FUNCTION public.mark_project_step (uuid, text, boolean)
RENAME TO mark_getting_started_step;

CREATE OR REPLACE FUNCTION public.mark_getting_started_step (p_project_id uuid, p_step text, p_done boolean) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_done IS NULL OR NOT private.feature_keywords_valid(ARRAY[p_step]) THEN
    RAISE EXCEPTION 'mark_getting_started_step: a project, a well-formed step and a state must be stated'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.require_project_permission('mark_getting_started_step', p_project_id, 'project.edit_app_settings');

  UPDATE public.projects p
  SET getting_started_done = CASE
    WHEN p_done THEN array_append(p.getting_started_done, p_step)
    ELSE array_remove(p.getting_started_done, p_step)
  END
  WHERE p.id = p_project_id AND p_done IS DISTINCT FROM (p_step = ANY (p.getting_started_done));
END;
$$;

--------------------------------------------------------------------------------
-- open_preview_link: names the project, and counts an opening only for a link of that project
--------------------------------------------------------------------------------
DROP FUNCTION public.open_preview_link (text);

CREATE OR REPLACE FUNCTION public.open_preview_link (p_project_id uuid, p_secret text) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_link private.preview_links;
BEGIN
  IF p_secret IS NULL OR char_length(p_secret) NOT BETWEEN 32 AND 128 THEN
    RETURN NULL;
  END IF;
  UPDATE private.preview_links l
  SET opened = l.opened + 1
  WHERE l.secret_hash = private.preview_secret_hash(p_secret)
    AND l.project_id = p_project_id
    AND l.expires_at > now()
    AND l.opened < 100
  RETURNING l.* INTO v_link;
  IF v_link.id IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object('expires_at', v_link.expires_at);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.open_preview_link (uuid, text)
FROM
  PUBLIC;

GRANT
EXECUTE ON FUNCTION public.open_preview_link (uuid, text) TO anon,
authenticated;

--------------------------------------------------------------------------------
-- previewing: the setting is read through previewed_project
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.previewing (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(public.previewed_project() = p_project_id, false);
$$;

--------------------------------------------------------------------------------
-- The test-contestant and preview-link functions: the permission is asked through require_project_permission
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

CREATE OR REPLACE FUNCTION public.admin_create_preview_link (p_project_id uuid, p_name text, p_days integer) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_secret text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_link private.preview_links;
BEGIN
  PERFORM private.require_project_permission('admin_create_preview_link', p_project_id, 'project.edit_entities');

  IF NOT private.feature_allowed(p_project_id, 'try_apps') THEN
    RAISE EXCEPTION 'admin_create_preview_link: the project''s plan does not include preview links'
      USING ERRCODE = 'OV109';
  END IF;

  IF p_days IS NULL OR p_days NOT IN (1, 7, 30) OR p_name IS NULL OR char_length(btrim(p_name)) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'admin_create_preview_link: a name of 1 to 80 characters and 1, 7 or 30 days are needed'
      USING ERRCODE = '22023';
  END IF;

  -- One project's links are made one at a time, so that two calls cannot both take the last place.
  PERFORM 1 FROM public.projects p WHERE p.id = p_project_id FOR UPDATE;

  DELETE FROM private.preview_links l
  WHERE l.project_id = p_project_id AND l.expires_at <= now();

  IF (SELECT count(*) FROM private.preview_links l WHERE l.project_id = p_project_id) >= 10 THEN
    RAISE EXCEPTION 'admin_create_preview_link: the project has 10 preview links'
      USING ERRCODE = 'OV031';
  END IF;

  INSERT INTO private.preview_links (project_id, name, secret_hash, expires_at)
  VALUES (p_project_id, btrim(p_name), private.preview_secret_hash(v_secret), now() + make_interval(days => p_days))
  RETURNING * INTO v_link;

  RETURN jsonb_build_object('id', v_link.id, 'secret', v_secret, 'expires_at', v_link.expires_at);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_preview_links (p_project_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_project_permission('admin_list_preview_links', p_project_id, 'project.edit_entities');

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', l.id,
          'name', l.name,
          'expires_at', l.expires_at,
          'opened', l.opened,
          'created_at', l.created_at
        )
        ORDER BY l.created_at DESC, l.id
      )
      FROM private.preview_links l
      WHERE l.project_id = p_project_id AND l.expires_at > now()
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_remove_preview_link (p_project_id uuid, p_link_id uuid) RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_project_permission('admin_remove_preview_link', p_project_id, 'project.edit_entities');

  DELETE FROM private.preview_links l
  WHERE l.project_id = p_project_id AND l.id = p_link_id;
  RETURN FOUND;
END;
$$;

--------------------------------------------------------------------------------
-- question_stored_answers: also tells whether the entity is a test contestant, and the content rules count real answers alone
--------------------------------------------------------------------------------
DROP FUNCTION private.question_stored_answers (uuid, uuid);

CREATE OR REPLACE FUNCTION private.question_stored_answers (p_project_id uuid, p_question_id uuid) RETURNS TABLE (entity_type text, entity_id uuid, answer jsonb, is_test boolean) LANGUAGE sql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
  SELECT 'candidate', c.id, c.answers -> p_question_id::text, c.is_test
  FROM public.candidates c
  WHERE c.project_id = p_project_id
    AND c.answers ? p_question_id::text
  UNION ALL
  SELECT 'organization', o.id, o.answers -> p_question_id::text, o.is_test
  FROM public.organizations o
  WHERE o.project_id = p_project_id
    AND o.answers ? p_question_id::text;
$$;

GRANT
EXECUTE ON FUNCTION private.question_stored_answers (uuid, uuid) TO anon,
authenticated,
service_role;

CREATE OR REPLACE FUNCTION private.content_rule_question () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_locales text[];
  v_lacks jsonb;
  v_changes_meaning boolean;
BEGIN
  PERFORM private.require_known_scope(NEW.project_id, OLD.election_ids, NEW.election_ids, OLD.constituency_ids, NEW.constituency_ids);

  IF NOT NEW.draft THEN
    v_locales := private.project_offered_locales(NEW.project_id);
    v_lacks := private.publish_lacks(to_jsonb(NEW), v_locales);
    IF private.added_lacks(
      CASE WHEN TG_OP = 'UPDATE' AND NOT OLD.draft THEN private.publish_lacks(to_jsonb(OLD), v_locales) ELSE '[]'::jsonb END,
      v_lacks
    ) THEN
      RAISE EXCEPTION 'The question is not complete enough to be published'
        USING ERRCODE = 'OV021', DETAIL = v_lacks::text;
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND current_setting('openvaa.scope_follows_delete', true) IS DISTINCT FROM 'true' THEN
    v_changes_meaning := private.question_meaning_changed(OLD, NEW);
    IF (v_changes_meaning OR private.question_reworded(OLD, NEW))
       AND EXISTS (SELECT 1 FROM private.question_stored_answers(OLD.project_id, OLD.id) a WHERE NOT a.is_test) THEN
      PERFORM private.require_answer_change_confirmed(v_changes_meaning);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION private.content_rule_category () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_publishes boolean := NOT NEW.draft AND (TG_OP = 'INSERT' OR OLD.draft);
  v_locales text[];
  v_lacks jsonb;
  v_questions jsonb;
BEGIN
  PERFORM private.require_known_scope(NEW.project_id, OLD.election_ids, NEW.election_ids, OLD.constituency_ids, NEW.constituency_ids);

  IF NOT NEW.draft THEN
    v_locales := private.project_offered_locales(NEW.project_id);
    v_lacks := private.publish_lacks(to_jsonb(NEW), v_locales);
    IF v_publishes THEN
      SELECT jsonb_agg(q.id ORDER BY q.sort_order NULLS LAST, q.id) INTO v_questions
      FROM public.questions q
      WHERE q.category_id = NEW.id
        AND NOT q.draft
        AND private.publish_lacks(to_jsonb(q), v_locales) <> '[]'::jsonb;
      IF v_questions IS NOT NULL THEN
        v_lacks := v_lacks || jsonb_build_object('code', 'questionsNotReady', 'questionIds', v_questions);
      END IF;
    END IF;
    IF private.added_lacks(CASE WHEN v_publishes THEN '[]'::jsonb ELSE private.publish_lacks(to_jsonb(OLD), v_locales) END, v_lacks) THEN
      RAISE EXCEPTION 'The category is not complete enough to be published'
        USING ERRCODE = 'OV021', DETAIL = v_lacks::text;
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.category_type <> OLD.category_type AND EXISTS (
    SELECT 1
    FROM public.questions q
    CROSS JOIN LATERAL private.question_stored_answers(q.project_id, q.id) a
    WHERE q.category_id = NEW.id AND NOT a.is_test
  ) THEN
    PERFORM private.require_answer_change_confirmed(true);
  END IF;
  RETURN NULL;
END;
$$;

--------------------------------------------------------------------------------
-- The test mark and the within-category rule: triggers named by what they do
--------------------------------------------------------------------------------
ALTER FUNCTION private.test_mark_guard ()
RENAME TO enforce_test_mark;

ALTER TRIGGER test_mark_guard ON public.candidates
RENAME TO enforce_test_mark;

ALTER TRIGGER test_mark_guard ON public.organizations
RENAME TO enforce_test_mark;

ALTER FUNCTION private.nomination_test_mark ()
RENAME TO set_nomination_test_mark;

ALTER TRIGGER nomination_test_mark ON public.nominations
RENAME TO set_nomination_test_mark;

ALTER TRIGGER within_category_question ON public.questions
RENAME TO enforce_question_within_category;

ALTER TRIGGER within_category_questions_held ON public.question_categories
RENAME TO enforce_questions_within_category;

--------------------------------------------------------------------------------
-- question_outside_category: the comparison of a question's four lists with its category's, asked by both triggers
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.question_outside_category (
  p_question public.questions,
  p_category public.question_categories
) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT private.list_outside(p_question.election_ids, p_category.election_ids)
    OR private.list_outside(p_question.election_rounds, p_category.election_rounds)
    OR private.list_outside(p_question.constituency_ids, p_category.constituency_ids)
    OR private.list_outside(p_question.entity_type, p_category.entity_type);
$$;

-- The grant the private schema's blanket grant gives the functions defined before it.
GRANT
EXECUTE ON FUNCTION private.question_outside_category (public.questions, public.question_categories) TO anon,
authenticated,
service_role;

CREATE OR REPLACE FUNCTION public.enforce_question_within_category () RETURNS TRIGGER SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_category public.question_categories%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.category_id = OLD.category_id
     AND NEW.election_ids IS NOT DISTINCT FROM OLD.election_ids
     AND NEW.election_rounds IS NOT DISTINCT FROM OLD.election_rounds
     AND NEW.constituency_ids IS NOT DISTINCT FROM OLD.constituency_ids
     AND NEW.entity_type IS NOT DISTINCT FROM OLD.entity_type THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_category FROM public.question_categories WHERE id = NEW.category_id;

  IF private.question_outside_category(NEW, v_category) THEN
    RAISE EXCEPTION 'A question applies only where its category does'
      USING ERRCODE = 'OV028';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.enforce_category_holds_questions () RETURNS TRIGGER SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.questions q
    WHERE q.category_id = NEW.id
      AND NOT private.question_outside_category(q, OLD)
      AND private.question_outside_category(q, NEW)
  ) THEN
    RAISE EXCEPTION 'A question of the category applies outside the category''s new lists'
      USING ERRCODE = 'OV028';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

--------------------------------------------------------------------------------
-- Preview links: names that say `preview_link`, and a request is admitted whatever number of openings was counted
--------------------------------------------------------------------------------
ALTER FUNCTION public.previewed_project ()
RENAME TO preview_link_project;

ALTER FUNCTION private.previewing (uuid)
RENAME TO preview_link_admits;

ALTER FUNCTION private.admit_preview (text)
RENAME TO admit_preview_link;

CREATE OR REPLACE FUNCTION public.preview_link_project () RETURNS uuid LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT NULLIF(current_setting('openvaa.preview_link_project', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION private.preview_link_admits (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(public.preview_link_project() = p_project_id, false);
$$;

CREATE OR REPLACE FUNCTION private.admit_preview_link (p_secret text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_project_id uuid;
BEGIN
  IF p_secret IS NULL OR char_length(p_secret) NOT BETWEEN 32 AND 128 THEN
    RETURN;
  END IF;
  SELECT l.project_id INTO v_project_id
  FROM private.preview_links l
  WHERE l.secret_hash = private.preview_secret_hash(p_secret)
    AND l.expires_at > now();
  IF v_project_id IS NOT NULL THEN
    PERFORM set_config('openvaa.preview_link_project', v_project_id::text, true);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.project_open_for_voters (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT (p.open_for_voters OR private.preview_link_admits(p.id))
        AND p.status = 'active'
        AND NOT EXISTS (
          SELECT 1 FROM private.project_entitlements e
          WHERE e.project_id = p.id
            AND e.voters_close_at <= now()
            AND NOT private.voter_app_protected(p.id)
        )
      FROM public.projects p
      WHERE p.id = p_project_id
    ),
    false
  );
$$;

CREATE OR REPLACE FUNCTION private.entity_has_confirmed_nomination (
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_project_id uuid
) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.nominations n
    WHERE n.project_id = p_project_id
      AND n.entity_type = p_entity_type
      AND (
        n.candidate_id = p_entity_id
        OR n.organization_id = p_entity_id
        OR n.faction_id = p_entity_id
        OR n.alliance_id = p_entity_id
      )
      AND n.confirmed
      AND (NOT n.is_test OR private.preview_link_admits(n.project_id))
  );
$$;

CREATE OR REPLACE FUNCTION private.nomination_entities_confirmed (p_nomination_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT CASE
        WHEN n.candidate_id IS NOT NULL THEN EXISTS (
          SELECT 1
          FROM public.candidates e
          WHERE e.id = n.candidate_id
            AND e.confirmed
            AND public.project_open_for_voters (e.project_id)
            AND ((n.confirmed AND n.project_id = e.project_id) OR private.entity_has_confirmed_nomination ('candidate'::public.entity_type, e.id, e.project_id))
        )
        WHEN n.organization_id IS NOT NULL THEN EXISTS (
          SELECT 1
          FROM public.organizations e
          WHERE e.id = n.organization_id
            AND e.confirmed
            AND public.project_open_for_voters (e.project_id)
            AND ((n.confirmed AND n.project_id = e.project_id) OR private.entity_has_confirmed_nomination ('organization'::public.entity_type, e.id, e.project_id))
        )
        WHEN n.faction_id IS NOT NULL THEN EXISTS (
          SELECT 1
          FROM public.factions e
          WHERE e.id = n.faction_id
            AND e.confirmed
            AND public.project_open_for_voters (e.project_id)
            AND ((n.confirmed AND n.project_id = e.project_id) OR private.entity_has_confirmed_nomination ('faction'::public.entity_type, e.id, e.project_id))
        )
        WHEN n.alliance_id IS NOT NULL THEN EXISTS (
          SELECT 1
          FROM public.alliances e
          WHERE e.id = n.alliance_id
            AND e.confirmed
            AND public.project_open_for_voters (e.project_id)
            AND ((n.confirmed AND n.project_id = e.project_id) OR private.entity_has_confirmed_nomination ('alliance'::public.entity_type, e.id, e.project_id))
        )
        ELSE false
      END
      FROM public.nominations n
      WHERE n.id = p_nomination_id
        AND (NOT n.is_test OR private.preview_link_admits(n.project_id))
    ),
    false
  );
$$;

CREATE OR REPLACE FUNCTION private.pre_request () RETURNS void LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_preview text := NULLIF(current_setting('request.headers', true), '')::jsonb ->> 'x-openvaa-preview';
BEGIN
  IF v_preview IS NOT NULL THEN
    PERFORM private.admit_preview_link(v_preview);
  END IF;
  IF private.current_program() IS NULL THEN RETURN; END IF;
  IF private.admit_program_request() = 'read' THEN
    PERFORM set_config('transaction_read_only', 'on', true);
  END IF;
  PERFORM set_config('role', 'authenticated', true);
END;
$$;

--------------------------------------------------------------------------------
-- delete_own_account: an administrator whose session owes a second factor is refused
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_own_account () RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_email text;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'delete_own_account: there is no signed-in user' USING ERRCODE = '42501';
  END IF;

  IF private.second_factor_owed()
     AND EXISTS (SELECT 1 FROM public.grants g WHERE g.user_id = v_user AND g.scope <> 'entity') THEN
    RAISE EXCEPTION 'delete_own_account: the session owes a second factor' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.grants g
    WHERE g.user_id = v_user
      AND g.scope <> 'entity'
      AND g.role = 'admin'
      AND NOT EXISTS (
        SELECT 1
        FROM public.grants o
        WHERE o.user_id <> v_user
          AND o.role = 'admin'
          AND (
            (o.scope = g.scope AND o.target_id IS NOT DISTINCT FROM g.target_id)
            OR (
              g.scope = 'project'
              AND o.scope = 'account'
              AND o.target_id = (SELECT p.account_id FROM public.projects p WHERE p.id = g.target_id)
            )
          )
      )
  ) THEN
    RAISE EXCEPTION 'delete_own_account: the last administrator''s account is not deleted' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.grants g
    WHERE g.user_id = v_user
      AND private.contestant_second_factor_owed(private.entity_project_id(g.target_type, g.target_id))
  ) THEN
    RAISE EXCEPTION 'delete_own_account: the session owes a second factor' USING ERRCODE = '42501';
  END IF;

  SELECT lower(u.email) INTO v_email FROM auth.users u WHERE u.id = v_user;

  DELETE FROM public.invitations i
  WHERE i.claimed_by = v_user
    OR (v_email IS NOT NULL AND v_email IN (i.email, i.pending_email));

  DELETE FROM private.account_invitations i WHERE i.email = v_email;

  DELETE FROM auth.users u WHERE u.id = v_user;
END;
$$;

--------------------------------------------------------------------------------
-- The contestant list: test contestants are left out of the list, the search for ids and a mailing's group
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admin_contestant_matches (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_query text,
  p_filters jsonb,
  p_mask jsonb,
  p_locale text
) RETURNS TABLE (
  id uuid,
  first_name text,
  last_name text,
  name jsonb,
  short_name jsonb,
  confirmed boolean,
  external_id text,
  updated_at timestamptz,
  account_state text,
  account_count bigint,
  accounts jsonb,
  nominations jsonb,
  sort_a text,
  sort_b text
) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_filters jsonb := CASE WHEN jsonb_typeof(p_filters) = 'object' THEN p_filters ELSE '{}'::jsonb END;
  v_query text := NULLIF(lower(btrim(p_query)), '');
  v_state text;
  v_confirmed boolean;
  v_last_sign_in text;
  v_nominated boolean;
  v_info_missing boolean;
  v_unanswered text;
  v_election uuid;
  v_constituency uuid;
  v_organization uuid;
  v_default_locale text := public.project_default_locale(p_project_id);
BEGIN
  IF p_entity_type IS NULL OR p_entity_type NOT IN ('candidate', 'organization') THEN
    RAISE EXCEPTION 'admin_contestant_page: only candidates and organizations are listed'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.admin_contestant_filter_check(v_filters);
  v_state := v_filters ->> 'account_state';
  v_last_sign_in := v_filters ->> 'last_sign_in';
  v_confirmed := (v_filters ->> 'confirmed')::boolean;
  v_nominated := (v_filters ->> 'nominated')::boolean;
  v_info_missing := (v_filters ->> 'required_info_missing')::boolean;
  v_unanswered := v_filters ->> 'unanswered';
  v_election := (v_filters ->> 'election_id')::uuid;
  v_constituency := (v_filters ->> 'constituency_id')::uuid;
  v_organization := (v_filters ->> 'organization_id')::uuid;

  RETURN QUERY
  WITH ent AS (
    SELECT
      c.id,
      c.first_name,
      c.last_name,
      NULL::jsonb AS name,
      c.short_name,
      c.confirmed,
      c.external_id,
      c.updated_at,
      c.last_name AS sort_a,
      c.first_name AS sort_b
    FROM public.candidates c
    WHERE p_entity_type = 'candidate'
      AND c.project_id = p_project_id
      AND NOT c.is_test
    UNION ALL
    SELECT
      o.id,
      NULL::text,
      NULL::text,
      o.name,
      o.short_name,
      o.confirmed,
      o.external_id,
      o.updated_at,
      public.get_localized(CASE WHEN jsonb_typeof(o.name) = 'object' THEN o.name END, p_locale, v_default_locale),
      NULL::text
    FROM public.organizations o
    WHERE p_entity_type = 'organization'
      AND o.project_id = p_project_id
      AND NOT o.is_test
  ), acct AS (
    SELECT
      g.target_id AS entity_id,
      u.id AS user_id,
      private.shown_email(u.email) AS email,
      (COALESCE(u.raw_app_meta_data ? 'identity_provider', false) OR m.user_id IS NOT NULL) AS via_idp,
      NULLIF(private.mask_identity_value(m.match_value, p_mask), '') AS masked_identifier,
      u.last_sign_in_at,
      row_number() OVER (PARTITION BY g.target_id ORDER BY g.created_at, u.id) AS ord
    FROM public.grants g
    JOIN auth.users u ON u.id = g.user_id
    LEFT JOIN private.identity_match_values m ON m.user_id = u.id
    WHERE g.scope = 'entity'
      AND g.target_type = p_entity_type
      AND g.role = 'editor'
      AND g.target_id IN (SELECT ent.id FROM ent)
  ), noms AS (
    SELECT
      COALESCE(n.candidate_id, n.organization_id) AS entity_id,
      n.id AS nomination_id,
      n.election_id,
      n.election_symbol,
      n.constituency_id,
      n.confirmed,
      COALESCE(po.name, pf.name, pa.name) AS parent_name,
      co.name AS constituency_name,
      el.sort_order AS election_sort,
      (v_constituency IS NULL OR n.constituency_id = v_constituency)
        AND (v_organization IS NULL OR COALESCE(p.organization_id, pf.organization_id) IS NOT DISTINCT FROM v_organization) AS in_scope
    FROM public.nominations n
    JOIN public.elections el ON el.id = n.election_id
    JOIN public.constituencies co ON co.id = n.constituency_id
    LEFT JOIN public.nominations p ON p.id = n.parent_nomination_id
    LEFT JOIN public.organizations po ON po.id = p.organization_id
    LEFT JOIN public.factions pf ON pf.id = p.faction_id
    LEFT JOIN public.alliances pa ON pa.id = p.alliance_id
    WHERE n.project_id = p_project_id
      AND n.entity_type = p_entity_type
      AND (v_election IS NULL OR n.election_id = v_election)
  ), acct_agg AS (
    SELECT
      acct.entity_id,
      count(*) AS account_count,
      bool_or(acct.ord = 1 AND acct.via_idp) AS first_via_idp,
      max(acct.last_sign_in_at) AS last_sign_in_at,
      string_agg(concat_ws(E'\n', acct.email, acct.masked_identifier), E'\n') AS haystack,
      jsonb_agg(
        jsonb_build_object('user_id', acct.user_id, 'email', acct.email, 'masked_identifier', acct.masked_identifier)
        ORDER BY acct.ord
      ) AS accounts
    FROM acct
    GROUP BY acct.entity_id
  ), noms_agg AS (
    SELECT
      noms.entity_id,
      bool_or(noms.in_scope) AS in_scope,
      string_agg(noms.election_symbol, E'\n') AS haystack,
      jsonb_agg(
        jsonb_build_object(
          'election_id', noms.election_id,
          'election_symbol', noms.election_symbol,
          'parent_name', noms.parent_name,
          'constituency_name', noms.constituency_name,
          'confirmed', noms.confirmed
        )
        ORDER BY noms.election_sort NULLS LAST, noms.election_id, noms.nomination_id
      ) AS nominations
    FROM noms
    GROUP BY noms.entity_id
  ), invited AS (
    SELECT DISTINCT i.target_id AS entity_id
    FROM public.invitations i
    WHERE i.project_id = p_project_id
      AND i.scope = 'entity'
      AND i.target_type = p_entity_type
      AND i.role = 'editor'
      AND i.claimed_at IS NULL
  ), counts AS (
    SELECT qc.*
    FROM private.contestant_question_counts(p_project_id, p_entity_type) qc
    WHERE v_info_missing IS NOT NULL
      OR v_unanswered IS NOT NULL
  ), rowstate AS (
    SELECT
      ent.*,
      CASE
        WHEN aa.first_via_idp THEN 'identity-provider'
        WHEN aa.entity_id IS NOT NULL THEN 'email'
        WHEN iv.entity_id IS NOT NULL THEN 'invited'
        ELSE 'none'
      END AS account_state,
      COALESCE(aa.account_count, 0) AS account_count,
      COALESCE(aa.accounts, '[]'::jsonb) AS accounts,
      COALESCE(na.nominations, '[]'::jsonb) AS nominations,
      na.entity_id IS NOT NULL AS nominated,
      COALESCE(na.in_scope, false) AS in_scope,
      aa.last_sign_in_at,
      concat_ws(
        E'\n',
        ent.first_name || ' ' || ent.last_name,
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(ent.name) = 'object' THEN ent.name END) t),
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(ent.short_name) = 'object' THEN ent.short_name END) t),
        aa.haystack,
        ent.external_id,
        na.haystack
      ) AS haystack
    FROM ent
    LEFT JOIN acct_agg aa ON aa.entity_id = ent.id
    LEFT JOIN noms_agg na ON na.entity_id = ent.id
    LEFT JOIN invited iv ON iv.entity_id = ent.id
  )
  SELECT
    rs.id, rs.first_name, rs.last_name, rs.name, rs.short_name, rs.confirmed, rs.external_id, rs.updated_at,
    rs.account_state, rs.account_count, rs.accounts, rs.nominations, rs.sort_a, rs.sort_b
  FROM rowstate rs
  LEFT JOIN counts qc ON qc.entity_id = rs.id
  WHERE (v_state IS NULL OR rs.account_state = v_state)
    AND (v_confirmed IS NULL OR rs.confirmed = v_confirmed)
    AND (v_nominated IS NULL OR rs.nominated = v_nominated)
    AND (num_nonnulls(v_election, v_constituency, v_organization) = 0 OR rs.in_scope)
    AND CASE v_last_sign_in
      WHEN 'never' THEN rs.last_sign_in_at IS NULL
      WHEN 'last-7-days' THEN rs.last_sign_in_at >= now() - interval '7 days'
      WHEN 'over-7-days' THEN rs.last_sign_in_at < now() - interval '7 days'
      WHEN 'over-30-days' THEN rs.last_sign_in_at < now() - interval '30 days'
      ELSE true
    END
    AND (v_info_missing IS NULL
         OR v_info_missing = (
           COALESCE(qc.required_info_unanswered, 0) > 0
           OR (NOT rs.confirmed AND CASE p_entity_type
             WHEN 'candidate' THEN private.blank_trimmed(rs.first_name) = '' OR private.blank_trimmed(rs.last_name) = ''
             ELSE COALESCE(private.blank_trimmed(rs.name ->> v_default_locale), '') = ''
           END)
         ))
    AND CASE v_unanswered
      WHEN 'any' THEN qc.opinion_unanswered > 0
      WHEN 'all' THEN qc.opinion_asked > 0 AND qc.opinion_unanswered = qc.opinion_asked
      ELSE true
    END
    AND (v_query IS NULL OR strpos(lower(rs.haystack), v_query) > 0);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_contestant_page (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_query text,
  p_filters jsonb,
  p_limit integer,
  p_offset integer,
  p_mask jsonb,
  p_locale text
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_limit integer := least(greatest(COALESCE(p_limit, 50), 1), 50);
  v_offset integer := greatest(COALESCE(p_offset, 0), 0);
  v_default_locale text := public.project_default_locale(p_project_id);
  v_result jsonb;
BEGIN
  WITH matched AS MATERIALIZED (
    SELECT m.* FROM private.admin_contestant_matches(p_project_id, p_entity_type, p_query, p_filters, p_mask, p_locale) m
  ), page AS (
    SELECT matched.*
    FROM matched
    ORDER BY matched.sort_a, matched.sort_b, matched.id
    LIMIT v_limit OFFSET v_offset
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM matched),
    'rows', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', page.id,
          'first_name', page.first_name,
          'last_name', page.last_name,
          'name', page.name,
          'short_name', page.short_name,
          'image', CASE p_entity_type
            WHEN 'candidate' THEN (SELECT c.image FROM public.candidates c WHERE c.id = page.id)
            ELSE (SELECT o.image FROM public.organizations o WHERE o.id = page.id)
          END,
          'confirmed', page.confirmed,
          'external_id', page.external_id,
          'updated_at', page.updated_at,
          'account_state', page.account_state,
          'account_count', page.account_count,
          'accounts', page.accounts,
          'nominations', page.nominations
        )
        ORDER BY page.sort_a, page.sort_b, page.id
      )
      FROM page
    ), '[]'::jsonb),
    'elections', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object('id', el.id, 'name', el.name, 'sort_order', el.sort_order)
        ORDER BY el.sort_order NULLS LAST, el.id
      )
      FROM public.elections el
      WHERE el.project_id = p_project_id
    ), '[]'::jsonb),
    'constituencies', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', co.id,
          'name', co.name,
          'election_ids', COALESCE((
            SELECT jsonb_agg(DISTINCT ecg.election_id)
            FROM public.constituency_group_constituencies cgc
            JOIN public.election_constituency_groups ecg ON ecg.constituency_group_id = cgc.constituency_group_id
            WHERE cgc.constituency_id = co.id
          ), '[]'::jsonb)
        )
        ORDER BY co.sort_order NULLS LAST, co.id
      )
      FROM public.constituencies co
      WHERE co.project_id = p_project_id
    ), '[]'::jsonb),
    'organizations', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name) ORDER BY public.get_localized(CASE WHEN jsonb_typeof(o.name) = 'object' THEN o.name END, p_locale, v_default_locale), o.id)
      FROM public.organizations o
      WHERE p_entity_type = 'candidate'
        AND o.project_id = p_project_id
        AND NOT o.is_test
        AND EXISTS (SELECT 1 FROM public.nominations n WHERE n.organization_id = o.id AND n.project_id = p_project_id)
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

--------------------------------------------------------------------------------
-- The plan feature `previews` is named `try_apps`: the stored lists of features follow the two functions above
--------------------------------------------------------------------------------
UPDATE private.plans
SET
  features = array_replace(features, 'previews', 'try_apps')
WHERE
  'previews' = ANY (features);

UPDATE private.project_entitlements
SET
  features = array_replace(features, 'previews', 'try_apps')
WHERE
  'previews' = ANY (features);

UPDATE private.project_extras
SET
  features = array_replace(features, 'previews', 'try_apps')
WHERE
  'previews' = ANY (features);

UPDATE private.account_limits
SET
  allowed_features = array_replace(allowed_features, 'previews', 'try_apps')
WHERE
  'previews' = ANY (allowed_features);

--------------------------------------------------------------------------------
-- admin_move_constituencies: put constituencies under another one, in one version-checked call, all of them or none
--
-- p_rows is `[{"id": "<uuid>", "updated_at": "<version>"}, …]`, each constituency once with the version it was read with. Each gets p_parent_id as its parent.
--
-- Refusals, each of which undoes the whole move: 42501 without `project.edit_structure`; 22023 when p_rows is not of the shape above or names a constituency twice; 23514 when p_parent_id names no constituency of the project; P0002 when a row does not; OV007 when one was written since it was read; OV014 when one would be its own ancestor.
--
-- Invoker rights, as admin_save_structure_row has.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_move_constituencies (p_project_id uuid, p_parent_id uuid, p_rows jsonb) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_moved integer;
BEGIN
  PERFORM private.require_structure_editing(p_project_id, 'constituencies');
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_rows) AS r(value)
    WHERE jsonb_typeof(r.value) <> 'object'
      OR jsonb_typeof(r.value -> 'id') IS DISTINCT FROM 'string'
      OR jsonb_typeof(r.value -> 'updated_at') IS DISTINCT FROM 'string'
      OR (r.value - 'id' - 'updated_at') <> '{}'::jsonb
  ) THEN
    RAISE EXCEPTION 'admin_move_constituencies: each element must be {"id", "updated_at"}' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_rows) <> (SELECT count(DISTINCT (r.value ->> 'id')::uuid) FROM jsonb_array_elements(p_rows) AS r(value)) THEN
    RAISE EXCEPTION 'admin_move_constituencies: a constituency is named once' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.constituencies c WHERE c.id = p_parent_id AND c.project_id = p_project_id) THEN
    RAISE EXCEPTION 'admin_move_constituencies: the parent is no constituency of the project' USING ERRCODE = 'check_violation';
  END IF;

  -- Naming the version makes enforce_row_version compare it and set_updated_at replace it.
  UPDATE public.constituencies c
  SET parent_id = p_parent_id,
      updated_at = (r.value ->> 'updated_at')::timestamptz
  FROM jsonb_array_elements(p_rows) AS r(value)
  WHERE c.id = (r.value ->> 'id')::uuid AND c.project_id = p_project_id;
  GET DIAGNOSTICS v_moved = ROW_COUNT;
  IF v_moved <> jsonb_array_length(p_rows) THEN
    RAISE EXCEPTION 'No such row in the project' USING ERRCODE = 'P0002';
  END IF;

  PERFORM private.settle_structure();
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_move_constituencies (uuid, uuid, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_move_constituencies (uuid, uuid, jsonb) TO authenticated;
