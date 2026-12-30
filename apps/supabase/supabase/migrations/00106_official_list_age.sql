-- The official list matched by age on election day
--
-- WHAT IT CHANGES. public.admin_match_identifiers takes a fourth argument, the election: among birth dates, a whole number of at most three digits is an age in full years on that election's date and names the candidates whose stored birth date gives that age then. The function of three arguments is dropped. private.birth_date_of reads the date of a stored birth date.
--
-- WHAT IT LEAVES. Every stored identifier, and a comparison by birth dates or other identifiers, which is as it was.
DROP FUNCTION IF EXISTS public.admin_match_identifiers (uuid, text, text[]);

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
      WHERE c.project_id = p_project_id AND c.id NOT IN (SELECT p.candidate_id FROM person p)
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

REVOKE
EXECUTE ON FUNCTION private.birth_date_of (text),
public.admin_match_identifiers (uuid, text, text[], uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION private.birth_date_of (text),
public.admin_match_identifiers (uuid, text, text[], uuid) TO authenticated;
