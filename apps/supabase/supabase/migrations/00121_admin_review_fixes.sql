-- Test contestants, preview links and the marks of getting started: two functions simplified, three names changed and the opening of a link held to its project, one section each.
--
-- WHAT IT CHANGES. private.nomination_test_mark reads the entity's mark through private.entity_is_test. public.project_open_to_public is renamed to public.project_open_without_preview and answers through public.project_open_for_voters; public.get_nominations and public.start_voter_session ask it under the new name. The column public.projects.marked_steps, its check constraint and public.mark_project_step are renamed to getting_started_done, projects_getting_started_done_check and public.mark_getting_started_step. public.open_preview_link takes the project and counts an opening only for a link of that project; it answers `expires_at` alone.
--
-- WHAT IT LEAVES. Every grant, every answer but open_preview_link's, and what each function admits and refuses.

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
  IF p_project_id IS NULL OR p_done IS NULL OR p_step IS NULL OR p_step !~ '^[a-z][a-z0-9_-]{0,31}$' THEN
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
