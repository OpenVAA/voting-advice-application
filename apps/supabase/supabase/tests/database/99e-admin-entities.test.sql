-- 99e-admin-entities.test.sql: the functions the Admin App creates, edits and deletes entities with
--
-- `admin_save_entity` writes every column of the four entity types over the version the row was read with, merges answers, and records what changed in the audit log; `admin_entity_deletion` counts what a delete does, and `admin_delete_entity` deletes only what was shown, leaving no grant and no invitation. Every assertion's description begins with `ENTITIES: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_seed_fixture_grants, set_test_user, test_sqlstate_as, reset_role)
-- - 515-admin-entity-rpcs.sql
BEGIN;

SET
  search_path = public,
  extensions;

SELECT
  plan (42);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- One call as a user, by default the admin of project A.
CREATE FUNCTION pg_temp.save (
  p_collection text,
  p_id uuid,
  p_values jsonb,
  p_user text DEFAULT 'admin_a'
) RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_version timestamptz;
BEGIN
  IF p_id IS NOT NULL THEN
    EXECUTE format('SELECT updated_at FROM public.%I WHERE id = $1', p_collection) INTO v_version USING p_id;
  END IF;
  RETURN test_sqlstate_as(p_user, format(
    'SELECT public.admin_save_entity(%L, %L, %L, %L::jsonb, %L)', test_id('project_a'), p_collection, p_id, p_values, v_version
  ));
END;
$fn$;

CREATE FUNCTION pg_temp.deletion (p_collection text, p_id uuid) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_answer jsonb;
BEGIN
  PERFORM set_test_user('authenticated', test_user_id('admin_a'), test_user_grants('admin_a'));
  v_answer := public.admin_entity_deletion(test_id('project_a'), p_collection, p_id);
  PERFORM reset_role();
  RETURN v_answer;
END;
$fn$;

CREATE FUNCTION pg_temp.remove (
  p_collection text,
  p_id uuid,
  p_expected jsonb,
  p_user text DEFAULT 'admin_a'
) RETURNS text LANGUAGE sql AS $fn$
  SELECT test_sqlstate_as(p_user, format(
    'SELECT public.admin_delete_entity(%L, %L, %L, %L::jsonb)', test_id('project_a'), p_collection, p_id, p_expected
  ));
$fn$;

-- What the audit log holds of an entity, oldest first: `<action>:<fields>` of each row.
CREATE FUNCTION pg_temp.audit (p_id uuid) RETURNS text[] LANGUAGE sql AS $fn$
  SELECT ARRAY(
    SELECT l.action || ':' || array_to_string(l.fields, ',') FROM public.admin_audit_log l WHERE l.entity_id = p_id ORDER BY l.id
  );
$fn$;

-- =====================================================================
-- Creating
-- =====================================================================
SELECT
  is (
    pg_temp.save (
      'organizations',
      NULL,
      '{"name":{"en":"New"},"external_id":"o-new","sort_order":3,"color":{"normal":"#112233"}}'
    ),
    '00000',
    'ENTITIES: an admin creates an organization'
  );

SELECT
  is (
    (
      SELECT
        pg_temp.audit (id)
      FROM
        organizations
      WHERE
        external_id = 'o-new'
    ),
    ARRAY['entity.create:color,external_id,name,sort_order'],
    'ENTITIES: a creation is recorded with the names of its columns'
  );

SELECT
  is (
    pg_temp.save (
      'candidates',
      NULL,
      '{"first_name":"Eve","last_name":"Echo"}'
    ),
    '00000',
    'ENTITIES: an admin creates a candidate'
  );

SELECT
  is (
    (
      SELECT
        confirmed
      FROM
        candidates
      WHERE
        first_name = 'Eve'
    ),
    false,
    'ENTITIES: a new entity is unconfirmed'
  );

SELECT
  is (
    pg_temp.save (
      'alliances',
      NULL,
      '{"name":{"en":"New alliance"}}'
    ),
    '00000',
    'ENTITIES: an admin creates an alliance'
  );

SELECT
  is (
    pg_temp.save (
      'factions',
      NULL,
      jsonb_build_object(
        'name',
        '{"en":"New faction"}'::jsonb,
        'organization_id',
        test_id ('org_a')
      )
    ),
    '00000',
    'ENTITIES: an admin creates a faction of an organization'
  );

SELECT
  is (
    pg_temp.save (
      'factions',
      NULL,
      jsonb_build_object('organization_id', test_id ('org_b'))
    ),
    '23514',
    'ENTITIES: a faction of another project''s organization is refused'
  );

SELECT
  is (
    pg_temp.save ('factions', NULL, '{"name":{"en":"Lost"}}'),
    '22023',
    'ENTITIES: a faction without an organization is refused'
  );

SELECT
  is (
    pg_temp.save (
      'candidates',
      NULL,
      '{"first_name":"Eve","last_name":" "}'
    ),
    '22023',
    'ENTITIES: a candidate with a blank name is refused'
  );

SELECT
  is (
    pg_temp.save ('organizations', NULL, '{"external_id":"o-new"}'),
    '23505',
    'ENTITIES: a taken external id is refused'
  );

SELECT
  is (
    pg_temp.save ('elections', NULL, '{"name":{"en":"E"}}'),
    '22023',
    'ENTITIES: a table of no entities is refused'
  );

SELECT
  is (
    pg_temp.save (
      'organizations',
      NULL,
      format('{"project_id":"%s"}', test_id ('project_b'))::jsonb
    ),
    '22023',
    'ENTITIES: a column the function does not set is refused'
  );

SELECT
  is (
    pg_temp.save (
      'organizations',
      NULL,
      '{"name":{"en":"New"}}',
      'admin_b'
    ),
    '42501',
    'ENTITIES: another project''s admin creates nothing'
  );

SELECT
  is (
    pg_temp.save (
      'organizations',
      NULL,
      '{"name":{"en":"New"}}',
      'organization_a'
    ),
    '42501',
    'ENTITIES: an organization''s own editor creates nothing'
  );

SELECT
  is (
    pg_temp.save (
      'organizations',
      NULL,
      '{"name":{"en":"New"}}',
      'anon'
    ),
    '42501',
    'ENTITIES: anon creates nothing'
  );

-- =====================================================================
-- Saving
-- =====================================================================
SELECT
  is (
    pg_temp.save (
      'organizations',
      test_id ('org_a'),
      jsonb_build_object(
        'name',
        '{"en":"Org A2"}'::jsonb,
        'sort_order',
        7,
        'color',
        '{"normal":"#abcdef"}'::jsonb,
        'image',
        '{"path":"p/organizations/x/y.png"}'::jsonb,
        'answers',
        jsonb_build_object(test_id ('question_a'), '{"value":1}'::jsonb)
      )
    ),
    '00000',
    'ENTITIES: an admin saves the names, the position, the colour, the image and an answer of a confirmed organization'
  );

SELECT
  is (
    (
      SELECT
        jsonb_build_array(
          name ->> 'en',
          sort_order,
          color ->> 'normal',
          image ->> 'path',
          answers -> test_id ('question_a')::text -> 'value',
          confirmed
        )
      FROM
        organizations
      WHERE
        id = test_id ('org_a')
    ),
    '["Org A2", 7, "#abcdef", "p/organizations/x/y.png", 1, true]'::jsonb,
    'ENTITIES: every value is stored, and the confirmation is kept'
  );

SELECT
  is (
    pg_temp.audit (test_id ('org_a')),
    ARRAY[
      'entity.update:name,sort_order',
      'entity.image:image',
      'profile.write:color',
      'answers.write:' || test_id ('question_a')
    ],
    'ENTITIES: each kind of change is recorded under its own action'
  );

SELECT
  is (
    pg_temp.save (
      'organizations',
      test_id ('org_a'),
      jsonb_build_object(
        'sort_order',
        7,
        'answers',
        jsonb_build_object(test_id ('question_a'), NULL)
      )
    ),
    '00000',
    'ENTITIES: an admin removes an answer'
  );

SELECT
  is (
    (
      SELECT
        answers
      FROM
        organizations
      WHERE
        id = test_id ('org_a')
    ),
    '{}'::jsonb,
    'ENTITIES: a removed answer is gone'
  );

SELECT
  is (
    cardinality(pg_temp.audit (test_id ('org_a'))),
    5,
    'ENTITIES: a column saved with the value it had is not recorded'
  );

SELECT
  is (
    pg_temp.save (
      'organizations',
      test_id ('org_a'),
      jsonb_build_object(
        'answers',
        jsonb_build_object(test_id ('question_a'), '{"value":99}'::jsonb)
      )
    ),
    'P0001',
    'ENTITIES: an answer the question does not take is refused'
  );

SELECT
  is (
    pg_temp.save (
      'alliances',
      test_id ('alliance_a'),
      jsonb_build_object('answers', '{}'::jsonb)
    ),
    '22023',
    'ENTITIES: an alliance takes no answers'
  );

SELECT
  is (
    pg_temp.save (
      'alliances',
      test_id ('alliance_a'),
      '{"confirmed":false}'
    ),
    '00000',
    'ENTITIES: an admin unconfirms an alliance'
  );

SELECT
  is (
    pg_temp.audit (test_id ('alliance_a')),
    ARRAY['entity.unconfirm:confirmed'],
    'ENTITIES: an unconfirmation is recorded'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'SELECT public.admin_save_entity(%L, %L, %L, %L, %L)',
        test_id ('project_a'),
        'alliances',
        test_id ('alliance_a'),
        '{"sort_order":1}',
        now() - interval '1 day'
      )
    ),
    'OV007',
    'ENTITIES: a save over a newer version is refused'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'SELECT public.admin_save_entity(%L, %L, %L, %L)',
        test_id ('project_a'),
        'alliances',
        test_id ('alliance_a'),
        '{"sort_order":1}'
      )
    ),
    '22023',
    'ENTITIES: a save without a version is refused'
  );

SELECT
  is (
    pg_temp.save (
      'alliances',
      test_id ('alliance_b'),
      '{"sort_order":1}'
    ),
    'P0002',
    'ENTITIES: another project''s entity is not found'
  );

SELECT
  is (
    pg_temp.save (
      'candidates',
      test_id ('candidate_a'),
      '{"sort_order":1}',
      'candidate_a'
    ),
    '42501',
    'ENTITIES: a candidate does not save itself here'
  );

SELECT
  is (
    pg_temp.save (
      'factions',
      test_id ('faction_a'),
      jsonb_build_object(
        'organization_id',
        (
          SELECT
            id
          FROM
            organizations
          WHERE
            external_id = 'o-new'
        )
      )
    ),
    'OV015',
    'ENTITIES: a nominated faction is not moved to another organization'
  );

-- =====================================================================
-- Deleting
-- =====================================================================
INSERT INTO
  invitations (
    project_id,
    scope,
    target_type,
    target_id,
    role,
    email
  )
VALUES
  (
    test_id ('project_a'),
    'entity',
    'candidate',
    test_id ('candidate_a'),
    'editor',
    'invited@test.com'
  );

UPDATE candidates
SET
  answers = jsonb_build_object(test_id ('question_a'), '{"value":1}'::jsonb)
WHERE
  id = test_id ('candidate_a');

SELECT
  is (
    pg_temp.deletion ('candidates', test_id ('candidate_a')),
    '{"answers":1,"nominations":1,"factions":0,"accounts":1,"invitations":1,"listed_nominations":0}'::jsonb,
    'ENTITIES: the preview counts a candidate''s answers, nominations, accounts and invitations'
  );

SELECT
  is (
    pg_temp.deletion ('organizations', test_id ('org_a')),
    '{"answers":0,"nominations":2,"factions":2,"accounts":1,"invitations":0,"listed_nominations":1}'::jsonb,
    'ENTITIES: the preview counts an organization''s factions, their nominations with its own, and the nominations of others under them'
  );

SELECT
  is (
    pg_temp.remove (
      'organizations',
      test_id ('org_a'),
      pg_temp.deletion ('organizations', test_id ('org_a'))
    ),
    '23503',
    'ENTITIES: an organization others are nominated under is not deleted'
  );

SELECT
  is (
    pg_temp.remove (
      'candidates',
      test_id ('candidate_a'),
      '{"answers":0,"nominations":1,"factions":0,"accounts":1,"invitations":1,"listed_nominations":0}'
    ),
    'OV007',
    'ENTITIES: a delete that does anything else than was shown is refused'
  );

SELECT
  is (
    pg_temp.remove (
      'candidates',
      test_id ('candidate_a'),
      pg_temp.deletion ('candidates', test_id ('candidate_a')),
      'admin_b'
    ),
    '42501',
    'ENTITIES: another project''s admin deletes nothing'
  );

SELECT
  is (
    pg_temp.remove (
      'candidates',
      test_id ('candidate_a'),
      pg_temp.deletion ('candidates', test_id ('candidate_a'))
    ),
    '00000',
    'ENTITIES: an admin deletes a candidate as it was shown'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        (
          SELECT
            id
          FROM
            candidates
          WHERE
            id = test_id ('candidate_a')
          UNION ALL
          SELECT
            id
          FROM
            nominations
          WHERE
            candidate_id = test_id ('candidate_a')
          UNION ALL
          SELECT
            id
          FROM
            grants
          WHERE
            target_id = test_id ('candidate_a')
          UNION ALL
          SELECT
            id
          FROM
            invitations
          WHERE
            target_id = test_id ('candidate_a')
        ) AS left_behind
    ),
    0::bigint,
    'ENTITIES: the candidate leaves no nomination, grant or invitation'
  );

SELECT
  ok (
    EXISTS (
      SELECT
        1
      FROM
        auth.users
      WHERE
        id = test_user_id ('candidate_a')
    ),
    'ENTITIES: the account of the deleted candidate stays'
  );

SELECT
  is (
    pg_temp.audit (test_id ('candidate_a')),
    ARRAY['entity.delete:'],
    'ENTITIES: the delete is recorded and outlives the candidate'
  );

SELECT
  is (
    pg_temp.remove (
      'organizations',
      test_id ('org_a'),
      pg_temp.deletion ('organizations', test_id ('org_a'))
    ),
    '00000',
    'ENTITIES: an organization goes with its factions and their nominations once nobody else is listed under it'
  );

SELECT
  is (
    pg_temp.audit (test_id ('faction_a')),
    ARRAY['entity.delete:'],
    'ENTITIES: the delete of a faction that goes with its organization is recorded'
  );

SELECT
  is (
    pg_temp.remove ('alliances', test_id ('alliance_b'), '{}'),
    'P0002',
    'ENTITIES: another project''s entity is not deleted'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
