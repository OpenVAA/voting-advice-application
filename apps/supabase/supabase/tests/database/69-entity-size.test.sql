-- =====================================================================
-- Entity size limits: the most one row of an entity table may store
--
-- validate_entity_size bounds the names, info, custom data and answers of organizations, candidates, factions and alliances for every writer, judges only a column the write changes, and names the table, the column and the limit in its refusal. The limits of the names, the info, the custom data and one answer are asserted.
--
-- Schema under test: 011-validation-functions.sql (the function), 102-entities.sql (the four registrations).
-- =====================================================================
BEGIN;

SELECT
  plan (15);

SELECT
  create_test_data ();

INSERT INTO
  public.questions (id, project_id, type, category_id, name)
VALUES
  (
    'dddddddd-0000-0000-0000-000000000009',
    test_id ('project_a'),
    'text',
    test_id ('question_category_a'),
    '{"en": "Why"}'
  );

-- One answer to the text question, `p_length` characters long.
CREATE FUNCTION pg_temp.answer (p_length integer) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'dddddddd-0000-0000-0000-000000000009',
    jsonb_build_object('value', jsonb_build_object('en', repeat('a', p_length)))
  );
$$;

SELECT
  lives_ok (
    $$UPDATE public.candidates SET first_name = repeat('a', 398) WHERE id = test_id('candidate_a')$$,
    'a first name at the limit is stored'
  );

SELECT
  throws_ok (
    $$UPDATE public.candidates SET first_name = repeat('a', 399) WHERE id = test_id('candidate_a')$$,
    '22001',
    'entity_too_large: candidates.first_name is over 400 bytes',
    'a first name over the limit is refused, naming the column and the limit'
  );

SELECT
  throws_ok (
    $$UPDATE public.candidates SET last_name = repeat('a', 500) WHERE id = test_id('candidate_a')$$,
    '22001',
    'entity_too_large: candidates.last_name is over 400 bytes',
    'a last name over the limit is refused'
  );

SELECT
  throws_ok (
    $$UPDATE public.organizations SET name = jsonb_build_object('en', repeat('a', 5000)) WHERE id = test_id('org_a')$$,
    '22001',
    'entity_too_large: organizations.name is over 4096 bytes',
    'an organization name over the limit is refused'
  );

SELECT
  throws_ok (
    $$UPDATE public.alliances SET short_name = jsonb_build_object('en', repeat('a', 5000)) WHERE id = test_id('alliance_a')$$,
    '22001',
    'entity_too_large: alliances.short_name is over 4096 bytes',
    'an alliance short name over the limit is refused'
  );

SELECT
  lives_ok (
    $$UPDATE public.factions SET info = jsonb_build_object('en', repeat('a', 60000)) WHERE id = test_id('faction_a')$$,
    'info under the limit is stored'
  );

SELECT
  throws_ok (
    $$UPDATE public.factions SET info = jsonb_build_object('en', repeat('a', 70000)) WHERE id = test_id('faction_a')$$,
    '22001',
    'entity_too_large: factions.info is over 65536 bytes',
    'info over the limit is refused on a table with no answers column'
  );

SELECT
  throws_ok (
    $$UPDATE public.candidates SET custom_data = jsonb_build_object('x', repeat('a', 70000)) WHERE id = test_id('candidate_a')$$,
    '22001',
    'entity_too_large: candidates.custom_data is over 65536 bytes',
    'custom data over the limit is refused'
  );

SELECT
  lives_ok (
    $$UPDATE public.candidates SET answers = pg_temp.answer(60000) WHERE id = test_id('candidate_a')$$,
    'an answer under the limit is stored'
  );

SELECT
  throws_ok (
    $$UPDATE public.candidates SET answers = pg_temp.answer(70000) WHERE id = test_id('candidate_a')$$,
    '22001',
    'entity_too_large: candidates.answers.dddddddd-0000-0000-0000-000000000009 is over 65536 bytes',
    'one answer over the limit is refused, naming its question'
  );

SELECT
  throws_ok (
    $$INSERT INTO public.organizations (project_id, name, info) VALUES (test_id('project_a'), '{"en": "New"}', jsonb_build_object('en', repeat('a', 70000)))$$,
    '22001',
    'entity_too_large: organizations.info is over 65536 bytes',
    'an insert is held to the same limits'
  );

-- A row stored before the limits: the trigger is off for the one write that plants it.
ALTER TABLE public.candidates DISABLE TRIGGER validate_entity_size;

UPDATE public.candidates
SET
  custom_data = jsonb_build_object('x', repeat('a', 70000))
WHERE
  id = test_id ('candidate_a2');

ALTER TABLE public.candidates ENABLE TRIGGER validate_entity_size;

SELECT
  lives_ok (
    $$UPDATE public.candidates SET sort_order = 7 WHERE id = test_id('candidate_a2')$$,
    'a row already over a limit can be written where the write leaves that column alone'
  );

SELECT
  throws_ok (
    $$UPDATE public.candidates SET custom_data = jsonb_build_object('x', repeat('b', 70000)) WHERE id = test_id('candidate_a2')$$,
    '22001',
    'entity_too_large: candidates.custom_data is over 65536 bytes',
    'and is refused when the write changes that column to another oversized value'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('organization_a'),
    test_user_grants ('organization_a')
  );

SELECT
  throws_ok (
    $$UPDATE public.organizations SET info = jsonb_build_object('en', repeat('a', 70000)) WHERE id = test_id('org_a')$$,
    '22001',
    'entity_too_large: organizations.info is over 65536 bytes',
    'the entity''s own editor is refused through the API role'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)::int
      FROM
        pg_trigger t
        JOIN pg_class c ON c.oid = t.tgrelid
        JOIN pg_proc p ON p.oid = t.tgfoid
      WHERE
        p.proname = 'validate_entity_size'
        AND c.relname IN (
          'organizations',
          'candidates',
          'factions',
          'alliances'
        )
        AND (t.tgtype & 2) <> 0
        AND (t.tgtype & 4) <> 0
        AND (t.tgtype & 16) <> 0
    ),
    4,
    'the trigger is registered before insert and update on all four entity tables'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
