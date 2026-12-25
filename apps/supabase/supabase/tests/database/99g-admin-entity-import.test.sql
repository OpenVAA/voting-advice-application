-- 99g-admin-entity-import.test.sql: imports of the entities, and of a whole project in one call
--
-- `admin_import_project` writes the structure, the questions and the entities together; `admin_import_entities` adds and edits entities with their answers, nominations and invitations, all or nothing. Every assertion's description begins with `ENTITY IMPORT: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_seed_fixture_grants, set_test_user, test_sqlstate_as, reset_role)
-- - 517-admin-entity-import-rpcs.sql
BEGIN;

SET
  search_path = public,
  extensions;

SELECT
  plan (36);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

UPDATE public.app_settings
SET
  settings = '{"access": {"contestantEditing": "open"}, "contestantApp": {"servedEntityTypes": {"candidate": {"registrationModes": ["email", "code"]}}}}'
WHERE
  project_id = test_id ('project_a');

-- The versions of the rows an import holds, as the application reads them.
CREATE FUNCTION pg_temp.versions (p_data jsonb) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_collection text;
  v_item jsonb;
  v_version timestamptz;
  v_out jsonb := '[]';
BEGIN
  FOR v_collection, v_item IN SELECT c.key, i.value FROM jsonb_each(p_data) AS c, jsonb_array_elements(c.value) AS i(value)
  LOOP
    EXECUTE format('SELECT r.updated_at FROM public.%I r WHERE r.project_id = $1 AND r.external_id = $2', v_collection)
      INTO v_version USING test_id('project_a'), v_item ->> 'external_id';
    v_out := v_out || jsonb_build_object(
      'kind', '{"elections":"election","constituency_groups":"constituencyGroup","constituencies":"constituency","question_categories":"category","questions":"question","organizations":"organization","alliances":"alliance","factions":"faction","candidates":"candidate"}'::jsonb ->> v_collection,
      'external_id', v_item -> 'external_id',
      'updated_at', v_version
    );
  END LOOP;
  RETURN v_out;
END;
$fn$;

CREATE TEMP TABLE answers (name text PRIMARY KEY, answer jsonb);

-- One import as a user: the SQLSTATE, 00000 when it was written, its answer kept under p_name.
CREATE FUNCTION pg_temp.import (
  p_name text,
  p_data jsonb,
  p_function text DEFAULT 'admin_import_entities',
  p_user text DEFAULT 'admin_a',
  p_versions jsonb DEFAULT NULL
) RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_versions jsonb := COALESCE(p_versions, pg_temp.versions(p_data));
  v_answer jsonb;
  v_state text := '00000';
BEGIN
  PERFORM set_test_user('authenticated', test_user_id(p_user), test_user_grants(p_user));
  BEGIN
    EXECUTE format('SELECT public.%I(%L, %L::jsonb, %L::jsonb)', p_function, test_id('project_a'), p_data, v_versions) INTO v_answer;
  EXCEPTION WHEN OTHERS THEN
    v_state := SQLSTATE;
  END;
  PERFORM reset_role();
  INSERT INTO answers VALUES (p_name, v_answer);
  RETURN v_state;
END;
$fn$;

CREATE FUNCTION pg_temp.reach (p_user text) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_answer jsonb;
BEGIN
  PERFORM set_test_user('authenticated', test_user_id(p_user), test_user_grants(p_user));
  v_answer := public.admin_entity_reach(test_id('project_a'));
  PERFORM reset_role();
  RETURN v_answer;
END;
$fn$;

CREATE FUNCTION pg_temp.candidate (p_external_id text) RETURNS public.candidates LANGUAGE sql AS $fn$
  SELECT c.* FROM public.candidates c WHERE c.project_id = test_id('project_a') AND c.external_id = p_external_id;
$fn$;

CREATE FUNCTION pg_temp.nomination (p_external_id text) RETURNS public.nominations LANGUAGE sql AS $fn$
  SELECT n.* FROM public.nominations n WHERE n.candidate_id = (pg_temp.candidate(p_external_id)).id;
$fn$;

--------------------------------------------------------------------------------
-- A whole project
--------------------------------------------------------------------------------
SELECT
  is (
    pg_temp.import (
      'project',
      '{
        "candidates": [
          {"external_id": "c1", "first_name": "Ada", "last_name": "Aho", "confirmed": true,
            "answers": {"q1": {"value": "Yes", "info": {"en": "Because"}}},
            "nominations": [{"election": {"external_id": "e1"}, "constituency": {"external_id": "k1"}, "parent": {"type": "faction", "external_id": "f1"}, "election_symbol": "7", "confirmed": true}],
            "invitation": {"mode": "code"}},
          {"external_id": "c2", "first_name": "Ben", "last_name": "Berg",
            "nominations": [{"election": {"external_id": "e1"}, "constituency": {"external_id": "k1"}, "parent": {"type": "organization", "external_id": "o1"}}],
            "invitation": {"mode": "email", "email": "ben@example.org"}}
        ],
        "factions": [{"external_id": "f1", "name": {"en": "Left wing"}, "confirmed": true, "organization": {"external_id": "o1"},
          "nominations": [{"election": {"external_id": "e1"}, "constituency": {"external_id": "k1"}, "confirmed": true}]}],
        "organizations": [{"external_id": "o1", "name": {"en": "Party"}, "confirmed": true, "nominations": [{"election": {"external_id": "e1"}, "constituency": {"external_id": "k1"}, "confirmed": true}]}],
        "questions": [{"external_id": "q1", "name": {"en": "Why?"}, "type": "text", "category": {"external_id": "g1"}, "draft": false}],
        "question_categories": [{"external_id": "g1", "name": {"en": "Views"}, "category_type": "info"}],
        "constituencies": [{"external_id": "k1", "name": {"en": "North"}}],
        "constituency_groups": [{"external_id": "kg1", "name": {"en": "Regions"}, "constituencies": [{"external_id": "k1"}]}],
        "elections": [{"external_id": "e1", "name": {"en": "Vote"}, "nomination_shape": "organization_list", "constituency_groups": [{"external_id": "kg1"}]}]
      }',
      'admin_import_project'
    ),
    '00000',
    'ENTITY IMPORT: a whole project is imported in one call'
  );

SELECT
  is (
    (
      SELECT
        answer - 'codes'
      FROM
        answers
      WHERE
        name = 'project'
    ),
    '{"created": 9, "updated": 0, "nominations": 4, "invited": 1}'::jsonb,
    'ENTITY IMPORT: the answer counts the rows of every collection'
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(c.value - 'code')
      FROM
        answers,
        jsonb_array_elements(answer -> 'codes') AS c (value)
      WHERE
        name = 'project'
        AND length(c.value ->> 'code') = 14
    ),
    '[{"type": "candidate", "external_id": "c1"}]'::jsonb,
    'ENTITY IMPORT: a code is told once, with the candidate it is for'
  );

SELECT
  is (
    (pg_temp.candidate ('c1')).answers,
    (
      SELECT
        jsonb_build_object(
          q.id,
          '{"value": "Yes", "info": {"en": "Because"}}'::jsonb
        )
      FROM
        public.questions q
      WHERE
        q.external_id = 'q1'
        AND q.project_id = test_id ('project_a')
    ),
    'ENTITY IMPORT: an answer is stored under the question its external id names'
  );

SELECT
  is (
    (
      SELECT
        f.external_id
      FROM
        public.nominations p
        JOIN public.factions f ON f.id = p.faction_id
      WHERE
        p.id = (pg_temp.nomination ('c1')).parent_nomination_id
    ),
    'f1',
    'ENTITY IMPORT: a candidate is nominated under a faction of the same import'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.nominations n
        JOIN public.organizations o ON o.id = n.organization_id
      WHERE
        o.external_id = 'o1'
        AND n.confirmed
    ),
    1::bigint,
    'ENTITY IMPORT: a party has the one nomination the file gives it'
  );

SELECT
  ok (
    (pg_temp.nomination ('c1')).confirmed
    AND NOT (pg_temp.nomination ('c2')).confirmed
    AND (pg_temp.candidate ('c1')).confirmed,
    'ENTITY IMPORT: only what the file says is confirmed'
  );

SELECT
  is (
    (
      SELECT
        array_agg(i.email)
      FROM
        public.invitations i
      WHERE
        i.target_id IN (
          (pg_temp.candidate ('c1')).id,
          (pg_temp.candidate ('c2')).id
        )
        AND i.email IS NOT NULL
    ),
    ARRAY['ben@example.org'],
    'ENTITY IMPORT: an address is invited in the same call'
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(
          r.value
          ORDER BY
            r.value ->> 'external_id'
        )
      FROM
        jsonb_array_elements(pg_temp.reach ('admin_a') -> 'reached') AS r (value)
      WHERE
        r.value ->> 'external_id' IN ('c1', 'c2')
    ),
    '[
      {"type": "candidate", "external_id": "c1", "account": false, "email": null},
      {"type": "candidate", "external_id": "c2", "account": false, "email": "ben@example.org"}
    ]'::jsonb,
    'ENTITY IMPORT: the invited are told, an address where there is one and never a code'
  );

SELECT
  is (
    pg_temp.reach ('admin_a') -> 'modes',
    '{"candidate": ["email", "code"], "organization": []}'::jsonb,
    'ENTITY IMPORT: the ways of inviting are those the project allows'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_b',
      format(
        'SELECT public.admin_entity_reach(%L)',
        test_id ('project_a')
      )
    ),
    '42501',
    'ENTITY IMPORT: the admin of another project may not ask who is invited'
  );

--------------------------------------------------------------------------------
-- Changes to stored rows
--------------------------------------------------------------------------------
SELECT
  test_backdate_version (
    'candidates',
    ARRAY[(pg_temp.candidate ('c1')).id]
  );

CREATE TEMP TABLE before AS
SELECT
  (pg_temp.candidate ('c1')).updated_at AS entity,
  (pg_temp.nomination ('c1')).id AS nomination;

SELECT
  is (
    pg_temp.import (
      'edit',
      jsonb_build_object(
        'candidates',
        jsonb_build_array(
          jsonb_build_object(
            'external_id',
            'c1',
            'nominations',
            jsonb_build_array(
              jsonb_build_object(
                'id',
                (pg_temp.nomination ('c1')).id,
                'updated_at',
                (pg_temp.nomination ('c1')).updated_at,
                'election',
                '{"external_id": "e1"}'::jsonb,
                'constituency',
                '{"external_id": "k1"}'::jsonb,
                'election_symbol',
                '8'
              )
            )
          )
        )
      )
    ),
    '00000',
    'ENTITY IMPORT: a stored nomination is edited'
  );

SELECT
  is (
    (
      SELECT
        answer
      FROM
        answers
      WHERE
        name = 'edit'
    ),
    '{"created": 0, "updated": 1, "nominations": 1, "invited": 0, "codes": []}'::jsonb,
    'ENTITY IMPORT: a candidate with only a changed nomination counts as updated'
  );

SELECT
  is (
    (pg_temp.nomination ('c1')).election_symbol,
    '8',
    'ENTITY IMPORT: the nomination takes its new symbol'
  );

SELECT
  is (
    (pg_temp.nomination ('c1')).id,
    (
      SELECT
        nomination
      FROM
        before
    ),
    'ENTITY IMPORT: the nomination stays the same one'
  );

SELECT
  ok (
    (pg_temp.nomination ('c1')).parent_nomination_id IS NOT NULL,
    'ENTITY IMPORT: a nomination that states no parent keeps the one it has'
  );

SELECT
  is (
    (pg_temp.candidate ('c1')).updated_at,
    (
      SELECT
        entity
      FROM
        before
    ),
    'ENTITY IMPORT: a candidate whose own columns do not change is not written'
  );

SELECT
  is (
    pg_temp.import (
      'again',
      '{"candidates": [{"external_id": "c1", "last_name": "Alho", "answers": {"q1": null}, "invitation": {"mode": "code"}}]}'
    ),
    '00000',
    'ENTITY IMPORT: a stored candidate is changed'
  );

SELECT
  is (
    (pg_temp.candidate ('c1')).last_name || (pg_temp.candidate ('c1')).answers::text,
    'Alho{}',
    'ENTITY IMPORT: a column is changed and an answer removed'
  );

SELECT
  is (
    (
      SELECT
        answer -> 'codes'
      FROM
        answers
      WHERE
        name = 'again'
    ),
    '[]'::jsonb,
    'ENTITY IMPORT: a candidate that has an invitation gets no second code'
  );

SELECT
  is (
    pg_temp.import (
      'unconfirmed party',
      jsonb_build_object(
        'organizations',
        '[{"external_id": "o1", "confirmed": false}]'::jsonb,
        'candidates',
        jsonb_build_array(
          jsonb_build_object(
            'external_id',
            'c1',
            'nominations',
            jsonb_build_array(
              jsonb_build_object(
                'id',
                (pg_temp.nomination ('c1')).id,
                'updated_at',
                (pg_temp.nomination ('c1')).updated_at,
                'election',
                '{"external_id": "e1"}'::jsonb,
                'constituency',
                '{"external_id": "k1"}'::jsonb,
                'election_symbol',
                '9'
              )
            )
          )
        )
      )
    ),
    '00000',
    'ENTITY IMPORT: a party is unconfirmed and a nomination under it edited in one import'
  );

SELECT
  is (
    (pg_temp.nomination ('c1')).election_symbol || (pg_temp.nomination ('c1')).confirmed,
    '9false',
    'ENTITY IMPORT: the nomination takes its symbol and loses its confirmation with the party'
  );

SELECT
  is (
    pg_temp.import (
      'confirmed under unconfirmed',
      '{"candidates": [{"external_id": "c3", "first_name": "Cy", "last_name": "Cole", "nominations": [{"election": {"external_id": "e1"}, "constituency": {"external_id": "k1"}, "parent": {"type": "organization", "external_id": "o1"}, "confirmed": true}]}]}'
    ),
    'OV018',
    'ENTITY IMPORT: a nomination is not imported confirmed under a party that is not'
  );

SELECT
  is (
    pg_temp.import (
      'stale nomination',
      jsonb_build_object(
        'candidates',
        jsonb_build_array(
          jsonb_build_object(
            'external_id',
            'c1',
            'nominations',
            jsonb_build_array(
              jsonb_build_object(
                'id',
                (pg_temp.nomination ('c1')).id,
                'updated_at',
                '2020-01-01T00:00:00Z',
                'election',
                '{"external_id": "e1"}'::jsonb,
                'constituency',
                '{"external_id": "k1"}'::jsonb
              )
            )
          )
        )
      )
    ),
    'OV007',
    'ENTITY IMPORT: a nomination changed since the preview refuses the import'
  );

--------------------------------------------------------------------------------
-- Refusals
--------------------------------------------------------------------------------
SELECT
  is (
    pg_temp.import (
      'stale',
      '{"candidates": [{"external_id": "c1", "last_name": "Late"}]}',
      p_versions => '[{"kind": "candidate", "external_id": "c1", "updated_at": "2020-01-01T00:00:00Z"}]'
    ),
    'OV007',
    'ENTITY IMPORT: a row changed since the preview refuses the import'
  );

SELECT
  is (
    pg_temp.import (
      'reference',
      '{"candidates": [{"external_id": "c3", "first_name": "C", "last_name": "C"}, {"external_id": "c4", "first_name": "D", "last_name": "D", "nominations": [{"election": {"external_id": "none"}, "constituency": {"external_id": "k1"}}]}]}'
    ),
    '22023',
    'ENTITY IMPORT: a reference that names nothing is refused'
  );

SELECT
  is (
    (pg_temp.candidate ('c3')).id,
    NULL,
    'ENTITY IMPORT: a refused import leaves no row behind'
  );

SELECT
  is (
    pg_temp.import (
      'parent',
      '{"candidates": [{"external_id": "c3", "first_name": "C", "last_name": "C", "nominations": [{"election": {"external_id": "e1"}, "constituency": {"external_id": "k1"}, "parent": null}]}]}'
    ),
    'OV008',
    'ENTITY IMPORT: a nomination without the parent its election needs is refused'
  );

SELECT
  is (
    pg_temp.import (
      'question',
      '{"candidates": [{"external_id": "c1", "answers": {"none": {"value": "x"}}}]}'
    ),
    '22023',
    'ENTITY IMPORT: an answer to an unknown question is refused'
  );

SELECT
  is (
    pg_temp.import (
      'mode',
      '{"organizations": [{"external_id": "o1", "invitation": {"mode": "code"}}]}'
    ),
    'OV017',
    'ENTITY IMPORT: a code for a type of entity that does not register is refused'
  );

SELECT
  is (
    pg_temp.import (
      'image',
      '{"candidates": [{"external_id": "c1", "image": null}]}'
    ),
    '22023',
    'ENTITY IMPORT: an image is not imported'
  );

SELECT
  is (
    pg_temp.import (
      'collection',
      '{"app_settings": []}',
      'admin_import_project'
    ),
    '22023',
    'ENTITY IMPORT: a project import takes no other collection'
  );

SELECT
  is (
    pg_temp.import (
      'other',
      '{"candidates": [{"external_id": "c5", "first_name": "E", "last_name": "E"}]}',
      p_user => 'admin_b'
    ),
    '42501',
    'ENTITY IMPORT: the admin of another project is refused'
  );

SELECT
  is (
    pg_temp.import (
      'candidate',
      '{"candidates": [{"external_id": "c5", "first_name": "E", "last_name": "E"}]}',
      p_user => 'candidate_a'
    ),
    '42501',
    'ENTITY IMPORT: a candidate is refused'
  );

SELECT
  is (
    test_sqlstate_as (
      'anon',
      format(
        'SELECT public.admin_import_project(%L, ''{}'', ''[]'')',
        test_id ('project_a')
      )
    ),
    '42501',
    'ENTITY IMPORT: anon may not call the import'
  );

-- An entity created without an external id
SELECT
  reset_role ();

INSERT INTO
  public.candidates (project_id, first_name, last_name)
VALUES
  (test_id ('project_a'), 'Without', 'Identifier');

SELECT
  matches (
    (
      SELECT
        c.external_id
      FROM
        public.candidates c
      WHERE
        c.first_name = 'Without'
        AND c.last_name = 'Identifier'
    ),
    '^candidate-[0-9a-f]{12}$',
    'an entity created without an external id gets a generated one'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
