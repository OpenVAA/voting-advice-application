-- 99zb-terms-before-saves.test.sql: an entity's editor stores nothing before accepting the project's terms of use
--
-- A caller who may only edit the entity is refused with SQLSTATE OV026 on every path: a direct write, the three entity RPCs, a name request and a file. An administrator, the service role and the owner of a definer function are not. An acceptance for another project does not count, and one for the project lifts the refusal. An organization without a name in the project's default locale takes its names before the acceptance, and nothing else.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, set_test_user, test_id, test_user_id, test_user_grants, test_sqlstate_as, test_entity_version, reset_role)
-- - 304-terms-of-use-acceptances.sql (the trigger enforce_terms_of_use_accepted)
-- - 400-storage.sql (storage_path_can), 503-entity-rpcs.sql, 509-admin-nomination-review-rpcs.sql (request_entity_name_change)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (25);

-- set_test_user accepts for the user it names unless told not to, and this file writes each acceptance itself.
SET
  LOCAL test.terms_of_use = 'as stored';

SELECT
  create_test_data ();

SELECT
  reset_role ();

-- Everyone has accepted project B's terms, so each refusal below is asked for the entity's own project.
INSERT INTO
  terms_of_use_acceptances (user_id, project_id)
SELECT
  u.id,
  test_id ('project_b')
FROM
  auth.users u;

-- The statements of an editor's saves, each run as the user a test names.
CREATE FUNCTION pg_temp.save (p_what text, p_type text, p_entity text) RETURNS text LANGUAGE sql AS $$
  SELECT CASE p_what
    WHEN 'answers' THEN format(
      'SELECT upsert_answers(%L, %L, %L::jsonb, %L)', p_type, test_id(p_entity),
      jsonb_build_object(test_id('question_a'), '{"value": 1}'::jsonb), test_entity_version(p_type::public.entity_type, test_id(p_entity)))
    WHEN 'properties' THEN format(
      'SELECT update_entity_properties(%L, %L, %L::jsonb, %L)', p_type, test_id(p_entity),
      '{"color": {"normal": "#123456"}}', test_entity_version(p_type::public.entity_type, test_id(p_entity)))
    WHEN 'name' THEN format(
      'SELECT request_entity_name_change(%L, %L, %L, %L::jsonb)', test_id('project_a'), p_type, test_id(p_entity),
      '{"first_name": "New", "last_name": "Name"}')
    WHEN 'no nominations' THEN format('SELECT set_entity_nominations(%L, %L, ''[]''::jsonb, %L::jsonb)', p_type, test_id(p_entity), (
      SELECT jsonb_object_agg(n.id, n.updated_at) FROM nominations n WHERE COALESCE(n.candidate_id, n.organization_id) = test_id(p_entity)))
  END;
$$;

-- =====================================================================
-- Section 1: refused before the acceptance, on every path
-- =====================================================================
SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      pg_temp.save (s.what, 'candidate', 'candidate_a')
    ),
    'OV026',
    format(
      'a candidate who has not accepted is refused: %s',
      s.what
    )
  )
FROM
  unnest(
    ARRAY['answers', 'properties', 'name', 'no nominations']
  ) AS s (what);

SELECT
  is (
    test_sqlstate_as (
      'organization_a',
      pg_temp.save (s.what, 'organization', 'org_a')
    ),
    'OV026',
    format(
      'a party user who has not accepted is refused: %s',
      s.what
    )
  )
FROM
  unnest(ARRAY['answers', 'properties']) AS s (what);

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      format(
        'UPDATE candidates SET answers = ''{}'' WHERE id = %L',
        test_id ('candidate_a')
      )
    ),
    'OV026',
    'a direct write of the entity meets the same refusal'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      format(
        'UPDATE nominations SET election_symbol = ''7'' WHERE id = %L',
        test_id ('nomination_cand_a')
      )
    ),
    'OV026',
    'a direct write of a nomination meets the same refusal'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      format(
        'DELETE FROM nominations WHERE id = %L',
        test_id ('nomination_cand_a')
      )
    ),
    'OV026',
    'a direct delete of a nomination meets the same refusal'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      format(
        'INSERT INTO nominations (project_id, candidate_id, election_id, constituency_id, election_round) VALUES (%L, %L, %L, %L, 2)',
        test_id ('project_a'),
        test_id ('candidate_a'),
        test_id ('election_a'),
        test_id ('constituency_a')
      )
    ),
    'OV026',
    'a direct insert of a nomination meets the same refusal'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  is (
    storage_path_can (
      'entity',
      test_id ('project_a')::text,
      'candidates',
      test_id ('candidate_a')::text,
      'write'
    ),
    false,
    'a candidate who has not accepted stores no file of the entity'
  );

SELECT
  is (
    storage_path_can (
      'entity',
      test_id ('project_a')::text,
      'candidates',
      test_id ('candidate_a')::text,
      'read'
    ),
    true,
    'and still reads the files the entity has'
  );

SELECT
  reset_role ();

-- =====================================================================
-- Section 2: who is not judged
-- =====================================================================
SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      pg_temp.save (s.what, 'candidate', 'candidate_a')
    ),
    '00000',
    format(
      'an administrator who has not accepted prefills the entity: %s',
      s.what
    )
  )
FROM
  unnest(ARRAY['answers', 'properties']) AS s (what);

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'UPDATE nominations SET election_symbol = ''9'' WHERE id = %L',
        test_id ('nomination_cand_a')
      )
    ),
    '00000',
    'an administrator who has not accepted writes a nomination'
  );

SET
  LOCAL ROLE service_role;

SELECT
  lives_ok (
    format(
      'UPDATE public.candidates SET answers = ''{}'' WHERE id = %L',
      test_id ('candidate_a')
    ),
    'the service role writes an entity'
  );

SELECT
  lives_ok (
    format(
      'UPDATE public.nominations SET election_symbol = ''8'' WHERE id = %L',
      test_id ('nomination_cand_a')
    ),
    'the service role writes a nomination'
  );

RESET ROLE;

-- =====================================================================
-- Section 3: the first names of an organization
-- =====================================================================
UPDATE organizations
SET
  name = '{}'::jsonb,
  confirmed = false
WHERE
  id = test_id ('org_a');

SELECT
  is (
    test_sqlstate_as (
      'organization_a',
      format(
        'UPDATE organizations SET name = ''{"en": "Party"}'', color = ''{"normal": "#123456"}'' WHERE id = %L',
        test_id ('org_a')
      )
    ),
    'OV026',
    'an unnamed organization takes nothing beside its names'
  );

SELECT
  is (
    test_sqlstate_as (
      'organization_a',
      format(
        'UPDATE organizations SET name = ''{"en": "Party"}'', short_name = ''{"en": "P"}'' WHERE id = %L',
        test_id ('org_a')
      )
    ),
    '00000',
    'an unnamed organization takes its names before the acceptance'
  );

SELECT
  is (
    test_sqlstate_as (
      'organization_a',
      format(
        'UPDATE organizations SET name = ''{"en": "Other"}'' WHERE id = %L',
        test_id ('org_a')
      )
    ),
    'OV026',
    'a named organization does not take another name'
  );

-- =====================================================================
-- Section 4: accepted
-- =====================================================================
SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      format(
        'INSERT INTO terms_of_use_acceptances (project_id) VALUES (%L)',
        test_id ('project_a')
      )
    ),
    '00000',
    'the candidate accepts'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      pg_temp.save (s.what, 'candidate', 'candidate_a')
    ),
    '00000',
    format('and then stores: %s', s.what)
  )
FROM
  unnest(
    ARRAY['answers', 'properties', 'name', 'no nominations']
  ) AS s (what);

SELECT
  *
FROM
  finish ();

ROLLBACK;
