--------------------------------------------------------------------------------
-- No personal identity codes
--
-- WHAT IT CHANGES. Deletes every personal identity code an identity provider's sign-in left in private.identity_identifiers, and makes the table refuse the kind. public.identity_identifiers_store accepts an `identity_code` and does not keep it, so a function deployed before this migration keeps working. public.admin_match_identifiers takes `birth_date` and `other` alone.
--
-- WHAT IT LEAVES. Birth dates and other identifiers. The enum value `identity_code` stays, unused.
--
-- AFTER IT. The deleted values cannot be restored from the database; an official list is matched by name, birth date or another identifier.
--------------------------------------------------------------------------------
DELETE FROM private.identity_identifiers
WHERE
  kind = 'identity_code';

ALTER TABLE private.identity_identifiers
ADD CONSTRAINT identity_identifiers_no_identity_code CHECK (kind <> 'identity_code');

CREATE OR REPLACE FUNCTION public.identity_identifiers_store (
  p_user_id uuid,
  p_match_value text,
  p_identifiers jsonb
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF jsonb_typeof(p_identifiers) IS DISTINCT FROM 'object' OR EXISTS (
    SELECT 1
    FROM jsonb_each(p_identifiers) AS i (kind, value)
    WHERE i.kind <> ALL (enum_range(NULL::public.identity_identifier_kind)::text[])
      OR jsonb_typeof(i.value) <> 'string'
      OR length(i.value #>> '{}') NOT BETWEEN 1 AND 64
  ) THEN
    RAISE EXCEPTION 'identity_identifiers_store: the identifiers have the wrong shape' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM private.identity_match_values m WHERE m.user_id = p_user_id AND m.match_value = p_match_value
  ) THEN
    RAISE EXCEPTION 'identity_identifiers_store: the account is not of the identity' USING ERRCODE = '42501';
  END IF;

  INSERT INTO private.identity_identifiers AS i (user_id, kind, value)
  SELECT p_user_id, g.kind::public.identity_identifier_kind, g.value FROM jsonb_each_text(p_identifiers) AS g (kind, value)
  WHERE g.kind <> 'identity_code'
  ON CONFLICT (user_id, kind) DO UPDATE
  SET value = EXCLUDED.value, updated_at = now()
  WHERE i.value <> EXCLUDED.value;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_match_identifiers (p_project_id uuid, p_kind text, p_values text[]) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_matches jsonb;
  v_unidentified jsonb;
BEGIN
  PERFORM private.require_official_list(p_project_id);
  IF p_kind IS NULL OR p_kind NOT IN ('birth_date', 'other') OR p_values IS NULL OR cardinality(p_values) > 5000 THEN
    RAISE EXCEPTION 'admin_match_identifiers: a kind of identifier and at most 5000 values are needed' USING ERRCODE = '22023';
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
