-- Preview links: a secret in a request's `x-openvaa-preview` header opens a project that is closed to voters to a visitor without an account, for reading alone. Test contestants and preview links need the plan feature `previews`.


CREATE OR REPLACE FUNCTION private.previewing (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(NULLIF(current_setting('openvaa.preview_project', true), '') = p_project_id::text, false);
$$;

GRANT
EXECUTE ON FUNCTION private.previewing (uuid) TO anon,
authenticated,
service_role;

CREATE OR REPLACE FUNCTION public.project_open_for_voters (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT (p.open_for_voters OR private.previewing(p.id))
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

CREATE OR REPLACE FUNCTION public.project_open_to_public (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT p.open_for_voters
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

GRANT
EXECUTE ON FUNCTION public.project_open_to_public (uuid) TO anon,
authenticated;

-- A test nomination counts for a request that carries a preview link of its project.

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
      AND (NOT n.is_test OR private.previewing(n.project_id))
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
        AND (NOT n.is_test OR private.previewing(n.project_id))
    ),
    false
  );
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
    AND (NOT n.is_test OR NOT (SELECT public.project_open_to_public(p_project_id)))
  ORDER BY n.sort_order NULLS LAST, n.id;
$$;

-- A visit through a preview link to a project closed to the public is not counted.

CREATE OR REPLACE FUNCTION public.start_voter_session (p_project_id uuid) RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_max bigint := private.project_limit(p_project_id, 'voter_sessions');
BEGIN
  IF v_max IS NULL OR NOT public.project_open_to_public(p_project_id) THEN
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

-- Closed to every API role: no policy, and no privilege on the schema's tables.
CREATE TABLE IF NOT EXISTS private.preview_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  name text NOT NULL CONSTRAINT preview_links_name_check CHECK (char_length(name) BETWEEN 1 AND 80),
  secret_hash bytea NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  opened integer NOT NULL DEFAULT 0,
  created_by uuid DEFAULT auth.uid () REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_preview_links_project ON private.preview_links (project_id);

CREATE INDEX IF NOT EXISTS idx_preview_links_created_by ON private.preview_links (created_by);

ALTER TABLE private.preview_links ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON private.preview_links
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION private.preview_secret_hash (p_secret text) RETURNS bytea LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT sha256(convert_to(p_secret, 'UTF8'));
$$;

--------------------------------------------------------------------------------
-- admit_preview: tell the transaction which project the request's preview link opens
--
-- Does nothing for a secret that names no link, and for a link that has run out or has been opened more than 100 times. Never raises, so a stale header fails no request.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admit_preview (p_secret text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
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
    AND l.expires_at > now()
    AND l.opened <= 100;
  IF v_project_id IS NOT NULL THEN
    PERFORM set_config('openvaa.preview_project', v_project_id::text, true);
  END IF;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.preview_secret_hash (text),
private.admit_preview (text)
FROM
  PUBLIC;

-- Every role a request can run as asks it from pre_request.
GRANT
EXECUTE ON FUNCTION private.admit_preview (text) TO anon,
authenticated,
service_role,
connected_program;

--------------------------------------------------------------------------------
-- previewed_project: the project the request's preview link opens, or NULL
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.previewed_project () RETURNS uuid LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT NULLIF(current_setting('openvaa.preview_project', true), '')::uuid;
$$;

REVOKE
EXECUTE ON FUNCTION public.previewed_project ()
FROM
  PUBLIC;

GRANT
EXECUTE ON FUNCTION public.previewed_project () TO anon,
authenticated;

--------------------------------------------------------------------------------
-- open_preview_link: count one opening of a link
--
-- Answers `{"project_id", "expires_at"}`, or NULL for a secret that names no link and for a link that has run out or has been opened 100 times.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.open_preview_link (p_secret text) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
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
    AND l.expires_at > now()
    AND l.opened < 100
  RETURNING l.* INTO v_link;
  IF v_link.id IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object('project_id', v_link.project_id, 'expires_at', v_link.expires_at);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.open_preview_link (text)
FROM
  PUBLIC;

GRANT
EXECUTE ON FUNCTION public.open_preview_link (text) TO anon,
authenticated;

--------------------------------------------------------------------------------
-- admin_create_preview_link: make a link to the project's closed apps
--
-- Needs `project.edit_entities` (42501) and the plan feature `previews` (OV109). `p_days` is 1, 7 or 30 (22023). A project holds at most 10 links that have not run out (OV031); those that have are deleted first.
--
-- Answers `{"id", "secret", "expires_at"}`. The secret is answered here alone.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_create_preview_link (p_project_id uuid, p_name text, p_days integer) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_secret text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_link private.preview_links;
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'admin_create_preview_link: not allowed'
      USING ERRCODE = '42501';
  END IF;

  IF NOT private.feature_allowed(p_project_id, 'previews') THEN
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

--------------------------------------------------------------------------------
-- admin_list_preview_links: the project's links that have not run out, newest first
--
-- Needs `project.edit_entities` (42501). A jsonb array of `{"id", "name", "expires_at", "opened", "created_at"}`.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_list_preview_links (p_project_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'admin_list_preview_links: not allowed'
      USING ERRCODE = '42501';
  END IF;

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

--------------------------------------------------------------------------------
-- admin_remove_preview_link: withdraw a link, which stops working with the next request
--
-- Needs `project.edit_entities` (42501). Answers whether there was such a link of the project.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_remove_preview_link (p_project_id uuid, p_link_id uuid) RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'admin_remove_preview_link: not allowed'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM private.preview_links l
  WHERE l.project_id = p_project_id AND l.id = p_link_id;
  RETURN FOUND;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_create_preview_link (uuid, text, integer),
public.admin_list_preview_links (uuid),
public.admin_remove_preview_link (uuid, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_create_preview_link (uuid, text, integer),
public.admin_list_preview_links (uuid),
public.admin_remove_preview_link (uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION private.pre_request () RETURNS void LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_preview text := NULLIF(current_setting('request.headers', true), '')::jsonb ->> 'x-openvaa-preview';
BEGIN
  IF v_preview IS NOT NULL THEN
    PERFORM private.admit_preview(v_preview);
  END IF;
  IF private.current_program() IS NULL THEN RETURN; END IF;
  IF private.admit_program_request() = 'read' THEN
    PERFORM set_config('transaction_read_only', 'on', true);
  END IF;
  PERFORM set_config('role', 'authenticated', true);
END;
$$;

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
  v_organization_ids uuid[] := '{}';
  v_candidate_ids uuid[] := '{}';
BEGIN
  IF NOT COALESCE(
    public.user_can('project', p_project_id, 'project.edit_entities')
    AND public.user_can('project', p_project_id, 'project.edit_nominations'),
    false
  ) THEN
    RAISE EXCEPTION 'admin_add_test_contestants: not allowed'
      USING ERRCODE = '42501';
  END IF;

  IF NOT private.feature_allowed(p_project_id, 'previews') THEN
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
