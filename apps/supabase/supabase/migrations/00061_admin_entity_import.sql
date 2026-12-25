--------------------------------------------------------------------------------
-- Imports of the entities, and of a whole project in one call
--
-- WHAT IT ADDS. For `authenticated`: admin_entity_reach, which tells who has an account or an open invitation; admin_import_entities, which writes organizations, alliances, factions and candidates with their answers, nominations and invitations, and admin_import_project, which writes the structure, the questions and the entities together.
--
-- WHAT IT CHANGES. A candidate, organization, faction or alliance without an external id gets a generated one, and the column a default that gives one to every later row, and NOT NULL.
--
-- WHAT IT LEAVES. Every table, policy, every other stored value, and every function that was there.
--------------------------------------------------------------------------------
--------------------------------------------------------------------------------
-- A generated external id for an entity created without one
--
-- An invitation can create its candidate or organization, and a pending task its organization, with no external id. An export and an import name every row by its external id, so an entity gets one of the form the Admin App gives, and none may be without.
--------------------------------------------------------------------------------
ALTER TABLE public.candidates
ALTER COLUMN external_id
SET DEFAULT 'candidate-' || left(replace(gen_random_uuid()::text, '-', ''), 12);

ALTER TABLE public.organizations
ALTER COLUMN external_id
SET DEFAULT 'organization-' || left(replace(gen_random_uuid()::text, '-', ''), 12);

ALTER TABLE public.factions
ALTER COLUMN external_id
SET DEFAULT 'faction-' || left(replace(gen_random_uuid()::text, '-', ''), 12);

ALTER TABLE public.alliances
ALTER COLUMN external_id
SET DEFAULT 'alliance-' || left(replace(gen_random_uuid()::text, '-', ''), 12);

UPDATE public.candidates
SET
  external_id = DEFAULT
WHERE
  external_id IS NULL;

UPDATE public.organizations
SET
  external_id = DEFAULT
WHERE
  external_id IS NULL;

UPDATE public.factions
SET
  external_id = DEFAULT
WHERE
  external_id IS NULL;

UPDATE public.alliances
SET
  external_id = DEFAULT
WHERE
  external_id IS NULL;

ALTER TABLE public.candidates
ALTER COLUMN external_id
SET NOT NULL;

ALTER TABLE public.organizations
ALTER COLUMN external_id
SET NOT NULL;

ALTER TABLE public.factions
ALTER COLUMN external_id
SET NOT NULL;

ALTER TABLE public.alliances
ALTER COLUMN external_id
SET NOT NULL;

--------------------------------------------------------------------------------
-- admin_entity_reach: which candidates and organizations of a project can already be reached, and how others can be invited
--
-- Returns `{"modes", "reached"}`. `modes` holds for each of the two types the ways of inviting that the project allows, among `email` and `code`: none while its Contestant App is closed. `reached` is an array of `{"type", "external_id", "account", "email"}`, one per candidate and organization that has an editor's account or an open invitation: whether it has an account, and the address of the first account, or else of the first open invitation, null when neither shows one. A code is told nowhere and an address on the placeholder domain is left out.
--
-- 42501 without `project.edit_entities`. SECURITY DEFINER with an empty search_path, because no API role may read public.grants and auth.users.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_entity_reach (p_project_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_project_permission('admin_entity_reach', p_project_id, 'project.edit_entities');

  RETURN jsonb_build_object(
    'modes', (
      SELECT jsonb_object_agg(t.type, COALESCE((
        SELECT jsonb_agg(m.mode ORDER BY m.mode DESC)
        FROM unnest(ARRAY['email', 'code']) AS m(mode)
        WHERE NOT private.project_contestant_app_closed(p_project_id)
          AND private.registration_mode_allowed(p_project_id, t.type, m.mode)
      ), '[]'::jsonb))
      FROM unnest(ARRAY['candidate', 'organization']) AS t(type)
    ),
    'reached', (
      WITH entities AS (
        SELECT 'candidate'::public.entity_type AS type, c.id, c.external_id FROM public.candidates c WHERE c.project_id = p_project_id
        UNION ALL
        SELECT 'organization', o.id, o.external_id FROM public.organizations o WHERE o.project_id = p_project_id
      ),
      reached AS (
        SELECT g.target_type AS type, g.target_id AS id, true AS account, private.shown_email(u.email) AS email, g.created_at
        FROM public.grants g
        JOIN auth.users u ON u.id = g.user_id
        WHERE g.scope = 'entity' AND g.role = 'editor'
        UNION ALL
        SELECT i.target_type, i.target_id, false, private.shown_email(i.email), i.created_at
        FROM public.invitations i
        WHERE i.project_id = p_project_id AND i.scope = 'entity' AND private.invitation_is_open(i)
      )
      SELECT COALESCE(jsonb_agg(jsonb_build_object('type', x.type, 'external_id', x.external_id, 'account', x.account, 'email', x.email)), '[]'::jsonb)
      FROM (
        SELECT
          e.type, e.external_id, bool_or(r.account) AS account,
          (array_agg(r.email ORDER BY r.account DESC, r.created_at) FILTER (WHERE r.email IS NOT NULL))[1] AS email
        FROM entities e
        JOIN reached r ON r.type = e.type AND r.id = e.id
        GROUP BY e.type, e.id, e.external_id
      ) x
    )
  );
END;
$$;

--------------------------------------------------------------------------------
-- import_reference: the id of the row an import names by its external id
--
-- p_reference is `{"external_id"}`. 22023 for one that names no row of the collection in the project.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.import_reference (
  p_project_id uuid,
  p_collection text,
  p_reference jsonb
) RETURNS uuid LANGUAGE plpgsql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_id uuid;
BEGIN
  IF p_collection IS NULL OR p_collection NOT IN ('elections', 'constituencies', 'organizations', 'factions', 'alliances') THEN
    RAISE EXCEPTION 'No collection an import refers to: %', p_collection USING ERRCODE = '22023';
  END IF;
  EXECUTE format('SELECT r.id FROM public.%I r WHERE r.project_id = $1 AND r.external_id = $2', p_collection)
    INTO v_id USING p_project_id, p_reference ->> 'external_id';
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'The import refers to a row of % that the project does not have', p_collection USING ERRCODE = '22023';
  END IF;
  RETURN v_id;
END;
$$;

--------------------------------------------------------------------------------
-- admin_import_entities: write an import of organizations, alliances, factions and candidates in one version-checked call
--
-- p_data is `{"organizations": [<item>, …], "alliances": [<item>, …], "factions": [<item>, …], "candidates": [<item>, …]}`, any key optional. An item holds its text `external_id` and what admin_save_entity takes as p_values, a stored row's only the columns it changes, except that:
-- - `organization` of a faction is `{"external_id"}`, in place of `organization_id`.
-- - `answers` is keyed by the questions' external ids.
-- - `nominations` is an array of nominations to add or edit, each as admin_save_nomination takes one with `election` and `constituency` as `{"external_id"}` and `parent` as `{"type", "external_id"}`, or null for none. An edit names its nomination by `id` and `updated_at`, and keeps its parent when it states none. A nomination the array does not hold is left as it is.
-- - `invitation` is `{"mode": "email", "email"}` or `{"mode": "code"}`. A code goes only to an entity with neither an account nor an open invitation.
--
-- A reference may name another row of the import.
--
-- p_versions is as import_versions_checked takes it, with the kinds `organization`, `alliance`, `faction` and `candidate`.
--
-- Returns `{"created", "updated", "nominations", "invited", "codes"}`: how many entities were created and changed, the changed ones including those with only a nomination or an invitation; how many nominations were written; how many addresses were invited; and an array of `{"type", "external_id", "code"}`. The codes are told in this answer alone. Nothing is sent.
--
-- Refusals: 42501 without `project.edit_entities`; 22023 and OV007 as import_versions_checked gives them, and 22023 for a reference that names nothing; and whatever the functions it calls refuse. Every refusal undoes the whole import.
--
-- SECURITY INVOKER: each of the functions it calls decides what the caller may do. The time limit, which PostgREST applies to the call, lets the largest import the Admin App takes finish and ends before the frontend's own request does.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_import_entities (p_project_id uuid, p_data jsonb, p_versions jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = ''
SET
  statement_timeout = '50s' AS $$
DECLARE
  v_collection text;
  v_type public.entity_type;
  v_item jsonb;
  v_values jsonb;
  v_nomination jsonb;
  v_answers jsonb;
  v_id uuid;
  v_version timestamptz;
  v_coded uuid[];
  v_coded_keys text[];
  v_created integer := 0;
  v_updated integer := 0;
  v_nominations integer := 0;
  v_invited integer := 0;
  v_codes jsonb := '[]'::jsonb;
  v_mail_allowed boolean;
  v_question_ids jsonb := '{}'::jsonb;
BEGIN
  PERFORM private.require_project_permission('admin_import_entities', p_project_id, 'project.edit_entities');
  PERFORM private.import_versions_checked(
    p_project_id, p_data, p_versions,
    '{"organizations": "organization", "alliances": "alliance", "factions": "faction", "candidates": "candidate"}'::jsonb
  );
  IF EXISTS (
    SELECT 1
    FROM jsonb_each(p_data) AS c(key, value)
    CROSS JOIN jsonb_array_elements(c.value) AS i(value)
    WHERE i.value ?| ARRAY['image', 'organization_id']
      OR COALESCE(jsonb_typeof(i.value -> 'nominations'), 'array') <> 'array'
      OR COALESCE(jsonb_typeof(i.value -> 'answers'), 'object') <> 'object'
      OR COALESCE(jsonb_typeof(i.value -> 'invitation'), 'object') <> 'object'
      OR (i.value ? 'invitation' AND COALESCE(i.value -> 'invitation' ->> 'mode', '') NOT IN ('email', 'code'))
  ) THEN
    RAISE EXCEPTION 'admin_import_entities: an item holds something the import does not take' USING ERRCODE = '22023';
  END IF;

  -- Read once: the row-level security of the questions is too dear to run for every entity.
  IF jsonb_path_exists(p_data, '$.*[*].answers') THEN
    SELECT COALESCE(jsonb_object_agg(q.external_id, q.id), '{}'::jsonb) INTO v_question_ids
    FROM public.questions q
    WHERE q.project_id = p_project_id AND q.external_id IS NOT NULL;
  END IF;

  -- An organization comes before the faction that names it, and a parent before those nominated under it.
  FOR v_collection IN SELECT c.name FROM unnest(ARRAY['alliances', 'organizations', 'factions', 'candidates']) WITH ORDINALITY AS c(name, position) ORDER BY c.position
  LOOP
    v_type := left(v_collection, -1)::public.entity_type;
    v_coded := '{}';
    v_coded_keys := '{}';
    v_mail_allowed := false;
    FOR v_item IN SELECT i.value FROM jsonb_array_elements(COALESCE(p_data -> v_collection, '[]'::jsonb)) AS i(value)
    LOOP
      EXECUTE format('SELECT r.id, r.updated_at FROM public.%I r WHERE r.project_id = $1 AND r.external_id = $2', v_collection)
        INTO v_id, v_version USING p_project_id, v_item ->> 'external_id';
      v_values := v_item - ARRAY['nominations', 'invitation', 'organization'];
      IF v_item ? 'organization' THEN
        v_values := v_values || jsonb_build_object(
          'organization_id', private.import_reference(p_project_id, 'organizations', v_item -> 'organization'));
      END IF;
      IF v_item ? 'answers' THEN
        SELECT COALESCE(jsonb_object_agg(v_question_ids ->> a.key, a.value) FILTER (WHERE v_question_ids ? a.key), '{}'::jsonb)
        INTO v_answers
        FROM jsonb_each(v_item -> 'answers') AS a(key, value);
        IF (SELECT count(*) FROM jsonb_object_keys(v_answers)) <> (SELECT count(*) FROM jsonb_object_keys(v_item -> 'answers')) THEN
          RAISE EXCEPTION 'admin_import_entities: an answer is to a question the project does not have' USING ERRCODE = '22023';
        END IF;
        v_values := v_values || jsonb_build_object('answers', v_answers);
      END IF;
      IF v_id IS NULL THEN
        v_id := (public.admin_save_entity(p_project_id, v_collection, NULL, v_values) ->> 'id')::uuid;
        v_created := v_created + 1;
      ELSE
        IF v_values - 'external_id' <> '{}'::jsonb THEN
          PERFORM public.admin_save_entity(p_project_id, v_collection, v_id, v_values - 'external_id', v_version);
        END IF;
        v_updated := v_updated + 1;
      END IF;

      FOR v_nomination IN SELECT n.value FROM jsonb_array_elements(COALESCE(v_item -> 'nominations', '[]'::jsonb)) AS n(value)
      LOOP
        PERFORM public.admin_save_nomination(
          p_project_id, v_type, v_id,
          (v_nomination - ARRAY['id', 'updated_at', 'election', 'constituency', 'parent']) || jsonb_build_object(
            'election_id', private.import_reference(p_project_id, 'elections', v_nomination -> 'election'),
            'constituency_id', private.import_reference(p_project_id, 'constituencies', v_nomination -> 'constituency'),
            'parent', CASE
              WHEN jsonb_typeof(v_nomination -> 'parent') = 'object' THEN jsonb_build_object(
                'kind', 'entity',
                'entity_type', v_nomination -> 'parent' -> 'type',
                'entity_id', private.import_reference(p_project_id, (v_nomination -> 'parent' ->> 'type') || 's', v_nomination -> 'parent')
              )
              WHEN v_nomination ? 'id' AND NOT v_nomination ? 'parent' THEN '{"kind": "keep"}'::jsonb
              ELSE '{"kind": "none"}'::jsonb
            END
          ),
          (v_nomination ->> 'id')::uuid,
          (v_nomination ->> 'updated_at')::timestamptz
        );
        v_nominations := v_nominations + 1;
      END LOOP;

      IF v_item -> 'invitation' ->> 'mode' = 'code' THEN
        v_coded := v_coded || v_id;
        v_coded_keys := v_coded_keys || (v_item ->> 'external_id');
      ELSIF v_item ? 'invitation' THEN
        IF NOT v_mail_allowed THEN
          PERFORM private.require_inviting(p_project_id, v_type, 'email');
          v_mail_allowed := true;
        END IF;
        PERFORM public.admin_create_invitation(v_type, v_id, v_item -> 'invitation' ->> 'email');
        v_invited := v_invited + 1;
      END IF;
    END LOOP;

    -- admin_create_codes takes at most 1000 ids, and answers in their order.
    FOR v_start IN 1..cardinality(v_coded) BY 1000
    LOOP
      v_codes := v_codes || COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'type', v_type, 'external_id', v_coded_keys[v_start + c.position - 1], 'code', c.value -> 'code') ORDER BY c.position)
        FROM jsonb_array_elements(
          public.admin_create_codes(p_project_id, v_type, v_coded[v_start:v_start + 999], 'skip')
        ) WITH ORDINALITY AS c(value, position)
        WHERE jsonb_typeof(c.value -> 'code') = 'string'
      ), '[]'::jsonb);
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object(
    'created', v_created, 'updated', v_updated, 'nominations', v_nominations, 'invited', v_invited, 'codes', v_codes);
END;
$$;

--------------------------------------------------------------------------------
-- admin_import_project: write an import of a project's structure, questions and entities in one call
--
-- p_data holds the collections admin_import_structure, admin_import_questions and admin_import_entities take, any of them optional, and p_versions the versions of all of them. The three are called in that order, one with none of its collections not at all, so a later one may refer to what an earlier one wrote.
--
-- Returns the answer of admin_import_entities, with the created and updated rows of all three counted together.
--
-- Refusals: 22023 for another collection, and whatever the three refuse. Every refusal undoes the whole import. SECURITY INVOKER, as they are.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_import_project (p_project_id uuid, p_data jsonb, p_versions jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = ''
SET
  statement_timeout = '50s' AS $$
DECLARE
  c_parts constant jsonb := '[
    {"collections": ["elections", "constituency_groups", "constituencies"], "kinds": ["election", "constituencyGroup", "constituency"]},
    {"collections": ["question_categories", "questions"], "kinds": ["category", "question"]},
    {"collections": ["organizations", "alliances", "factions", "candidates"], "kinds": ["organization", "alliance", "faction", "candidate"]}
  ]'::jsonb;
  v_part jsonb;
  v_position bigint;
  v_data jsonb;
  v_versions jsonb;
  v_answer jsonb;
  v_result jsonb := '{"created": 0, "updated": 0, "nominations": 0, "invited": 0, "codes": []}'::jsonb;
  v_created integer := 0;
  v_updated integer := 0;
BEGIN
  IF jsonb_typeof(p_data) IS DISTINCT FROM 'object' OR jsonb_typeof(p_versions) IS DISTINCT FROM 'array'
     OR EXISTS (
       SELECT 1 FROM jsonb_object_keys(p_data) AS k(key)
       WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(c_parts) AS p(value) WHERE p.value -> 'collections' ? k.key)
     ) THEN
    RAISE EXCEPTION 'admin_import_project: an object of the project''s collections and an array of versions are needed' USING ERRCODE = '22023';
  END IF;

  FOR v_part, v_position IN SELECT p.value, p.position FROM jsonb_array_elements(c_parts) WITH ORDINALITY AS p(value, position) ORDER BY p.position
  LOOP
    SELECT jsonb_object_agg(c.key, c.value) INTO v_data FROM jsonb_each(p_data) AS c(key, value) WHERE v_part -> 'collections' ? c.key;
    CONTINUE WHEN v_data IS NULL;
    SELECT COALESCE(jsonb_agg(e.value), '[]'::jsonb) INTO v_versions
    FROM jsonb_array_elements(p_versions) AS e(value)
    WHERE v_part -> 'kinds' ? (e.value ->> 'kind');
    CASE v_position
      WHEN 1 THEN v_answer := public.admin_import_structure(p_project_id, v_data, v_versions);
      WHEN 2 THEN v_answer := public.admin_import_questions(p_project_id, v_data, v_versions);
      ELSE v_answer := public.admin_import_entities(p_project_id, v_data, v_versions);
    END CASE;
    IF v_position = 3 THEN
      v_result := v_answer;
      v_created := v_created + (v_answer ->> 'created')::integer;
      v_updated := v_updated + (v_answer ->> 'updated')::integer;
    ELSE
      SELECT v_created + sum((c.value ->> 'created')::integer), v_updated + sum((c.value ->> 'updated')::integer)
      INTO v_created, v_updated
      FROM jsonb_each(v_answer) AS c(key, value);
    END IF;
  END LOOP;

  RETURN v_result || jsonb_build_object('created', v_created, 'updated', v_updated);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_entity_reach (uuid),
private.import_reference (uuid, text, jsonb),
public.admin_import_entities (uuid, jsonb, jsonb),
public.admin_import_project (uuid, jsonb, jsonb)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION public.admin_entity_reach (uuid),
private.import_reference (uuid, text, jsonb),
public.admin_import_entities (uuid, jsonb, jsonb),
public.admin_import_project (uuid, jsonb, jsonb) TO authenticated;
