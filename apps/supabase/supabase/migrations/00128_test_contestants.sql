-- Test contestants: invented candidates and organizations for trying the apps. They carry `is_test`, are public nowhere, count toward no limit and never stand under a real contestant, nor a real one under them.

ALTER TABLE public.organizations
ADD COLUMN is_test boolean NOT NULL DEFAULT false;

ALTER TABLE public.candidates
ADD COLUMN is_test boolean NOT NULL DEFAULT false;

ALTER TABLE public.nominations
ADD COLUMN is_test boolean NOT NULL DEFAULT false;

-- The two public-visibility helpers pass over test nominations.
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
      AND NOT n.is_test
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
        AND NOT n.is_test
    ),
    false
  );
$$;

-- get_nominations lists a test nomination only while the project is closed to voters.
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
    -- A test nomination is listed only while the project is closed to voters, so a caller who may read it sees an open project as its voters do. The sub-select is asked once, and only when a test row is met.
    AND (NOT n.is_test OR NOT (SELECT public.project_open_for_voters(p_project_id)))
  ORDER BY n.sort_order NULLS LAST, n.id;
$$;

-- get_nomination_parent_options offers a real contestant the real parents and a test one the test ones.
CREATE OR REPLACE FUNCTION public.get_nomination_parent_options (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_contests jsonb
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_is_test boolean;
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

  v_is_test := private.entity_is_test(p_entity_type, p_entity_id);

  IF jsonb_typeof(p_contests) IS DISTINCT FROM 'array' OR jsonb_array_length(p_contests) > 1000 THEN
    RETURN NULL;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_contests) AS m (contest)
    WHERE (
      jsonb_typeof(m.contest) = 'object'
      AND jsonb_typeof(m.contest -> 'election_id') = 'string'
      AND jsonb_typeof(m.contest -> 'constituency_id') = 'string'
      AND pg_input_is_valid(m.contest ->> 'election_id', 'uuid')
      AND pg_input_is_valid(m.contest ->> 'constituency_id', 'uuid')
    ) IS NOT TRUE
  ) THEN
    RETURN NULL;
  END IF;

  RETURN COALESCE(
    (
      WITH asked AS (
        SELECT k.election_id, k.constituency_id, e.current_round, min(k.ord) AS ord
        FROM (
          SELECT (m.contest ->> 'election_id')::uuid AS election_id,
                 (m.contest ->> 'constituency_id')::uuid AS constituency_id,
                 m.ord
          FROM jsonb_array_elements(p_contests) WITH ORDINALITY AS m (contest, ord)
        ) k
        JOIN public.elections e ON e.id = k.election_id AND e.project_id = p_project_id
        GROUP BY k.election_id, k.constituency_id, e.current_round
      ),
      listed AS (
        SELECT 'organization'::public.entity_type AS entity_type,
               o.id, o.name, o.short_name, o.color, o.image, o.sort_order
        FROM public.organizations o
        WHERE p_entity_type = 'candidate' AND o.project_id = p_project_id AND o.confirmed AND o.is_test = v_is_test
        UNION ALL
        SELECT 'alliance'::public.entity_type AS entity_type,
               a.id, a.name, a.short_name, a.color, a.image, a.sort_order
        FROM public.alliances a
        WHERE p_entity_type = 'organization' AND a.project_id = p_project_id AND NOT v_is_test
      )
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', l.id, 'entity_type', l.entity_type,
          'name', l.name, 'short_name', l.short_name, 'color', l.color, 'image', l.image,
          'nominated', COALESCE(
            (
              SELECT jsonb_agg(
                jsonb_build_object('election_id', k.election_id, 'constituency_id', k.constituency_id)
                ORDER BY k.ord)
              FROM asked k
              WHERE private.nomination_exists_in_contest(
                l.entity_type, l.id, k.election_id, k.constituency_id, k.current_round)
            ),
            '[]'::jsonb))
        ORDER BY l.sort_order NULLS LAST, l.id)
      FROM listed l
    ),
    '[]'::jsonb
  );
END;
$$;

-- Test contestants count toward no limit, no answer count and no comparison with an official list.
CREATE OR REPLACE FUNCTION private.contestants_held (p_project_id uuid) RETURNS bigint LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT CASE
      WHEN private.is_contestant_type(p_project_id, 'candidate')
        THEN (SELECT count(*) FROM public.candidates c WHERE c.project_id = p_project_id AND NOT c.is_test)
      ELSE 0
    END
    + CASE
      WHEN private.is_contestant_type(p_project_id, 'organization')
        THEN (SELECT count(*) FROM public.organizations o WHERE o.project_id = p_project_id AND NOT o.is_test)
      ELSE 0
    END;
$$;

CREATE OR REPLACE FUNCTION public.admin_question_answer_counts (p_project_id uuid) RETURNS TABLE (
  question_id uuid,
  candidate_count integer,
  organization_count integer
) LANGUAGE sql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
  WITH answered AS (
    SELECT k AS question_key, true AS is_candidate
    FROM public.candidates c, jsonb_object_keys(c.answers) AS k
    WHERE c.project_id = p_project_id
      AND NOT c.is_test
      AND jsonb_typeof(c.answers) = 'object'
    UNION ALL
    SELECT k AS question_key, false AS is_candidate
    FROM public.organizations o, jsonb_object_keys(o.answers) AS k
    WHERE o.project_id = p_project_id
      AND NOT o.is_test
      AND jsonb_typeof(o.answers) = 'object'
  )
  SELECT
    q.id,
    (count(a.question_key) FILTER (WHERE a.is_candidate))::integer,
    (count(a.question_key) FILTER (WHERE NOT a.is_candidate))::integer
  FROM public.questions q
  LEFT JOIN answered a ON a.question_key = q.id::text
  WHERE q.project_id = p_project_id
    AND (SELECT COALESCE(public.user_can('project', p_project_id, 'project.edit_questions'), false))
  GROUP BY q.id;
$$;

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
-- entity_is_test: whether the candidate or organization is a test one
--
-- False for a faction, an alliance and an entity that does not exist. SECURITY DEFINER so the answer does not depend on what the caller reads.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.entity_is_test (p_entity_type public.entity_type, p_entity_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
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
-- test_mark_guard: `is_test` is written by admin_add_test_contestants alone
--
-- An insert may carry the mark only inside admin_add_test_contestants, which says so in `openvaa.adding_test_contestants` for the length of its own inserts. No update changes the mark, whoever makes it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.test_mark_guard () RETURNS TRIGGER LANGUAGE plpgsql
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

CREATE TRIGGER test_mark_guard
BEFORE INSERT OR UPDATE OF is_test ON public.candidates FOR EACH ROW
EXECUTE FUNCTION private.test_mark_guard ();

CREATE TRIGGER test_mark_guard
BEFORE INSERT OR UPDATE OF is_test ON public.organizations FOR EACH ROW
EXECUTE FUNCTION private.test_mark_guard ();

--------------------------------------------------------------------------------
-- nomination_test_mark: a nomination carries its entity's mark
--
-- Writes the entity's own mark over whatever the row names, so no writer chooses it. A nomination under another must carry that one's mark: a real contestant never stands under a test one, nor a test one under a real one, whoever writes the row. A parent that does not exist is validate_nomination's to refuse.
--
-- SECURITY DEFINER so the two reads find their rows whatever the writer reads.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_test_mark () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_parent_is_test boolean;
BEGIN
  NEW.is_test := COALESCE(
    CASE
      WHEN NEW.candidate_id IS NOT NULL THEN (SELECT c.is_test FROM public.candidates c WHERE c.id = NEW.candidate_id)
      WHEN NEW.organization_id IS NOT NULL THEN (SELECT o.is_test FROM public.organizations o WHERE o.id = NEW.organization_id)
    END,
    false
  );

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

CREATE TRIGGER nomination_test_mark
BEFORE INSERT OR UPDATE OF is_test,
candidate_id,
organization_id,
faction_id,
alliance_id,
parent_nomination_id ON public.nominations FOR EACH ROW
EXECUTE FUNCTION private.nomination_test_mark ();

--------------------------------------------------------------------------------
-- admin_add_test_contestants: create test organizations and candidates, with their nominations
--
-- p_organizations is a JSON array of `{ "key", "name", "short_name", "color", "info", "answers", "contests" }` and p_candidates one of `{ "first_name", "last_name", "info", "answers", "organization_key", "organization_id", "contests" }`. `contests` is an array of `{ "election_id", "constituency_id" }`. A candidate stands under the organization its `organization_key` names among p_organizations, or under the test organization of the project its `organization_id` names, or under none.
--
-- Every entity is created confirmed and marked as a test one. At each of its contests an organization is nominated where the election's nomination shape admits one, and a candidate where it admits one: under its organization's nomination there, which is created when the organization has none, or alone where the shape lets a candidate stand alone. A contest whose shape has no place for the row is passed over. Every nomination is confirmed and at the election's current round.
--
-- All or none. Returns `{ "organizations": [<id>], "candidates": [<id>] }` in the order given.
--
-- Refusals: 42501 without `project.edit_entities` and `project.edit_nominations` on p_project_id; 22023 for an argument that is no array, a candidate without a name, or an organization that is not a test one of the project; OV030 when the project would hold more than 300 test contestants. A contest outside the project and a stored shape the tables refuse raise as for any writer.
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
  IF NOT COALESCE(
    public.user_can('project', p_project_id, 'project.edit_entities')
    AND public.user_can('project', p_project_id, 'project.edit_nominations'),
    false
  ) THEN
    RAISE EXCEPTION 'admin_remove_test_contestants: not allowed'
      USING ERRCODE = '42501';
  END IF;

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
