-- 99d-admin-structure.test.sql: the electoral structure's rules and the functions the Admin App edits it with
--
-- The rules: no writer makes a constituency its own ancestor (OV014), and a signed-in user neither removes a link or a group a stored nomination depends on nor gives an election a nomination shape its stored nominations contradict (OV015), while the service role and the owner may. The functions: `admin_save_structure_row` writes a row and its links over the version it was read with, `admin_structure_deletion` counts what a delete does, `admin_delete_structure_row` deletes only what was shown, `admin_move_constituencies` puts several constituencies under another or none, and `admin_import_structure` writes an import of the three collections or nothing. Every assertion's description begins with `STRUCTURE: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_seed_fixture_grants, set_test_user, test_sqlstate_as, reset_role)
-- - 514-structure-rpcs.sql
BEGIN;

SET
  search_path = public,
  extensions;

SELECT
  plan (55);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

UPDATE elections
SET
  external_id = 'e-a'
WHERE
  id = test_id ('election_a');

UPDATE constituency_groups
SET
  external_id = 'g-a'
WHERE
  id = test_id ('constituency_group_a');

UPDATE constituencies
SET
  external_id = 'c-a'
WHERE
  id = test_id ('constituency_a');

-- One call as the admin of project A, whose answer is kept for the assertions after it.
CREATE FUNCTION pg_temp.save (p_collection text, p_id uuid, p_values jsonb) RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_version timestamptz;
BEGIN
  IF p_id IS NOT NULL THEN
    EXECUTE format('SELECT updated_at FROM public.%I WHERE id = $1', p_collection) INTO v_version USING p_id;
  END IF;
  RETURN test_sqlstate_as('admin_a', format(
    'SELECT public.admin_save_structure_row(%L, %L, %L, %L::jsonb, %L)', test_id('project_a'), p_collection, p_id, p_values, v_version
  ));
END;
$fn$;

CREATE FUNCTION pg_temp.id_of (p_table text, p_external_id text) RETURNS uuid LANGUAGE plpgsql AS $fn$
DECLARE
  v_id uuid;
BEGIN
  EXECUTE format('SELECT id FROM public.%I WHERE external_id = $1 AND project_id = $2', p_table) INTO v_id USING p_external_id, test_id('project_a');
  RETURN v_id;
END;
$fn$;

CREATE FUNCTION pg_temp.deletion (p_collection text, p_id uuid) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_answer jsonb;
BEGIN
  PERFORM set_test_user('authenticated', test_user_id('admin_a'), test_user_grants('admin_a'));
  v_answer := public.admin_structure_deletion(test_id('project_a'), p_collection, p_id);
  PERFORM reset_role();
  RETURN v_answer;
END;
$fn$;

CREATE FUNCTION pg_temp.remove (p_collection text, p_id uuid, p_expected jsonb) RETURNS text LANGUAGE sql AS $fn$
  SELECT test_sqlstate_as('admin_a', format(
    'SELECT public.admin_delete_structure_row(%L, %L, %L, %L::jsonb)', test_id('project_a'), p_collection, p_id, p_expected
  ));
$fn$;

-- The versions of the stored rows the import names and null for the others, as a preview records them.
CREATE FUNCTION pg_temp.versions (p_data jsonb) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_collection text;
  v_external_id text;
  v_version timestamptz;
  v_out jsonb := '[]'::jsonb;
BEGIN
  FOR v_collection, v_external_id IN
    SELECT c.key, i.value ->> 'external_id' FROM jsonb_each(p_data) c CROSS JOIN jsonb_array_elements(c.value) i
  LOOP
    EXECUTE format('SELECT updated_at FROM public.%I WHERE external_id = $1 AND project_id = $2', v_collection)
      INTO v_version USING v_external_id, test_id('project_a');
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'kind', CASE v_collection WHEN 'elections' THEN 'election' WHEN 'constituency_groups' THEN 'constituencyGroup' ELSE 'constituency' END,
      'external_id', v_external_id,
      'updated_at', v_version
    ));
  END LOOP;
  RETURN v_out;
END;
$fn$;

CREATE FUNCTION pg_temp.import (
  p_data jsonb,
  p_versions jsonb DEFAULT NULL,
  p_user text DEFAULT 'admin_a'
) RETURNS text LANGUAGE sql AS $fn$
  SELECT test_sqlstate_as(p_user, format(
    'SELECT public.admin_import_structure(%L, %L::jsonb, %L::jsonb)', test_id('project_a'), p_data, COALESCE(p_versions, pg_temp.versions(p_data))
  ));
$fn$;

-- =====================================================================
-- Saving
-- =====================================================================
SELECT
  is (
    pg_temp.save (
      'constituencies',
      NULL,
      '{"external_id":"c-1","name":{"en":"One"}}'
    ),
    '00000',
    'STRUCTURE: an admin creates a constituency'
  );

SELECT
  is (
    pg_temp.save (
      'constituencies',
      NULL,
      jsonb_build_object(
        'external_id',
        'c-2',
        'name',
        '{"en":"Two"}'::jsonb,
        'parent_id',
        pg_temp.id_of ('constituencies', 'c-1')
      )
    ),
    '00000',
    'STRUCTURE: an admin creates a constituency under another'
  );

SELECT
  is (
    pg_temp.save (
      'constituency_groups',
      NULL,
      jsonb_build_object(
        'external_id',
        'g-1',
        'constituency_ids',
        jsonb_build_array(
          pg_temp.id_of ('constituencies', 'c-1'),
          pg_temp.id_of ('constituencies', 'c-2')
        )
      )
    ),
    '00000',
    'STRUCTURE: an admin creates a group with its constituencies'
  );

SELECT
  is (
    (
      SELECT
        count(*)::int
      FROM
        constituency_group_constituencies
      WHERE
        constituency_group_id = pg_temp.id_of ('constituency_groups', 'g-1')
    ),
    2,
    'STRUCTURE: the group holds both constituencies'
  );

SELECT
  is (
    pg_temp.save (
      'elections',
      NULL,
      jsonb_build_object(
        'external_id',
        'e-1',
        'election_date',
        '2027-04-18',
        'constituency_group_ids',
        jsonb_build_array(pg_temp.id_of ('constituency_groups', 'g-1'))
      )
    ),
    '00000',
    'STRUCTURE: an admin creates an election with its groups'
  );

SELECT
  is (
    (
      SELECT
        ARRAY[
          election_date::text,
          nomination_shape::text,
          project_id::text
        ]
      FROM
        elections
      WHERE
        external_id = 'e-1'
    ),
    ARRAY[
      '2027-04-18',
      'organization_list_and_independents',
      test_id ('project_a')::text
    ],
    'STRUCTURE: a column left out of a new row takes its default'
  );

SELECT
  is (
    pg_temp.save (
      'constituency_groups',
      pg_temp.id_of ('constituency_groups', 'g-1'),
      jsonb_build_object(
        'name',
        '{"en":"Group"}'::jsonb,
        'constituency_ids',
        jsonb_build_array(pg_temp.id_of ('constituencies', 'c-2'))
      )
    ),
    '00000',
    'STRUCTURE: a save replaces the links'
  );

SELECT
  is (
    (
      SELECT
        array_agg(constituency_id)
      FROM
        constituency_group_constituencies
      WHERE
        constituency_group_id = pg_temp.id_of ('constituency_groups', 'g-1')
    ),
    ARRAY[pg_temp.id_of ('constituencies', 'c-2')],
    'STRUCTURE: the links are the given set'
  );

SELECT
  is (
    pg_temp.save (
      'constituency_groups',
      pg_temp.id_of ('constituency_groups', 'g-1'),
      '{"name":{"en":"Renamed"}}'
    ),
    '00000',
    'STRUCTURE: a save may leave the links out'
  );

SELECT
  is (
    (
      SELECT
        count(*)::int
      FROM
        constituency_group_constituencies
      WHERE
        constituency_group_id = pg_temp.id_of ('constituency_groups', 'g-1')
    ),
    1,
    'STRUCTURE: links left out are kept'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'SELECT public.admin_save_structure_row(%L, ''elections'', %L, ''{}'', ''2020-01-01'')',
        test_id ('project_a'),
        test_id ('election_a')
      )
    ),
    'OV007',
    'STRUCTURE: a stale save is refused, links alone included'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'SELECT public.admin_save_structure_row(%L, ''elections'', %L, ''{}'')',
        test_id ('project_a'),
        test_id ('election_a')
      )
    ),
    '22023',
    'STRUCTURE: a save of a stored row needs its version'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'SELECT public.admin_save_structure_row(%L, ''elections'', NULL, ''{"name": {"en": "X"}, "keywords": {}}'')',
        test_id ('project_a')
      )
    ),
    '22023',
    'STRUCTURE: a column that is not one of the collection''s is refused'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_b',
      format(
        'SELECT public.admin_save_structure_row(%L, ''elections'', NULL, ''{}'')',
        test_id ('project_a')
      )
    ),
    '42501',
    'STRUCTURE: another project''s admin saves nothing'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'SELECT public.admin_save_structure_row(%L, ''candidates'', NULL, ''{}'')',
        test_id ('project_a')
      )
    ),
    '22023',
    'STRUCTURE: no other collection is saved'
  );

SELECT
  is (
    pg_temp.save (
      'elections',
      test_id ('election_a'),
      jsonb_build_object('project_id', test_id ('project_b'))
    ),
    '22023',
    'STRUCTURE: a save cannot name the project'
  );

SELECT
  is (
    pg_temp.save (
      'elections',
      test_id ('election_a'),
      jsonb_build_object(
        'constituency_group_ids',
        jsonb_build_array(
          test_id ('constituency_group_a'),
          test_id ('constituency_group_b')
        )
      )
    ),
    '23514',
    'STRUCTURE: a link to another project''s group is refused'
  );

SELECT
  is (
    pg_temp.save ('elections', test_id ('election_b'), '{}'),
    'P0002',
    'STRUCTURE: another project''s election is not found'
  );

-- =====================================================================
-- The rules
-- =====================================================================
SELECT
  is (
    pg_temp.save (
      'constituencies',
      pg_temp.id_of ('constituencies', 'c-1'),
      jsonb_build_object(
        'parent_id',
        pg_temp.id_of ('constituencies', 'c-2')
      )
    ),
    'OV014',
    'STRUCTURE: a parent that would close a cycle is refused'
  );

SELECT
  is (
    pg_temp.save (
      'constituencies',
      pg_temp.id_of ('constituencies', 'c-1'),
      jsonb_build_object(
        'parent_id',
        pg_temp.id_of ('constituencies', 'c-1')
      )
    ),
    'OV014',
    'STRUCTURE: a constituency is not its own parent'
  );

SELECT
  is (
    pg_temp.save (
      'constituencies',
      pg_temp.id_of ('constituencies', 'c-1'),
      jsonb_build_object('parent_id', test_id ('constituency_b'))
    ),
    '23514',
    'STRUCTURE: a parent of another project is refused'
  );

SELECT
  throws_ok (
    format(
      'UPDATE constituencies SET parent_id = %L WHERE id = %L; SET CONSTRAINTS validate_constituency_parent IMMEDIATE',
      pg_temp.id_of ('constituencies', 'c-2'),
      pg_temp.id_of ('constituencies', 'c-1')
    ),
    'OV014',
    NULL,
    'STRUCTURE: the owner closes no cycle either'
  );

SET CONSTRAINTS validate_constituency_parent DEFERRED;

SELECT
  is (
    pg_temp.save (
      'elections',
      test_id ('election_a'),
      '{"constituency_group_ids":[]}'
    ),
    'OV015',
    'STRUCTURE: a group stored nominations depend on is not taken from an election'
  );

SELECT
  is (
    pg_temp.save (
      'constituency_groups',
      test_id ('constituency_group_a'),
      '{"constituency_ids":null}'
    ),
    'OV015',
    'STRUCTURE: a constituency stored nominations depend on is not taken from a group'
  );

SELECT
  is (
    pg_temp.save (
      'elections',
      test_id ('election_a'),
      '{"nomination_shape":"organization_only"}'
    ),
    'OV015',
    'STRUCTURE: a shape the stored nominations contradict is refused'
  );

SELECT
  is (
    pg_temp.save (
      'elections',
      test_id ('election_a'),
      '{"nomination_shape":"organization_list"}'
    ),
    '00000',
    'STRUCTURE: a shape the stored nominations fit is saved'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'DO $do$ BEGIN DELETE FROM public.election_constituency_groups WHERE election_id = %L; SET CONSTRAINTS ALL IMMEDIATE; END $do$',
        test_id ('election_a')
      )
    ),
    'OV015',
    'STRUCTURE: an admin''s own delete of a link meets the rule too'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'DO $do$ BEGIN DELETE FROM public.constituency_groups WHERE id = %L; SET CONSTRAINTS ALL IMMEDIATE; END $do$',
        test_id ('constituency_group_a')
      )
    ),
    'OV015',
    'STRUCTURE: an admin''s own delete of a group meets the rule too'
  );

SAVEPOINT owner_writes;

DELETE FROM election_constituency_groups
WHERE
  election_id = test_id ('election_a');

UPDATE elections
SET
  nomination_shape = 'organization_only'
WHERE
  id = test_id ('election_a');

SELECT
  lives_ok (
    'SET CONSTRAINTS ALL IMMEDIATE',
    'STRUCTURE: the owner may leave nominations behind'
  );

ROLLBACK TO owner_writes;

-- =====================================================================
-- Deleting
-- =====================================================================
UPDATE questions
SET
  election_ids = jsonb_build_array(
    test_id ('election_a'),
    pg_temp.id_of ('elections', 'e-1')
  )
WHERE
  id = test_id ('question_a');

SELECT
  is (
    pg_temp.deletion ('elections', test_id ('election_a')),
    jsonb_build_object(
      'nominations',
      (
        SELECT
          count(*)
        FROM
          nominations
        WHERE
          election_id = test_id ('election_a')
      ),
      'links',
      1,
      'constituencies',
      0,
      'scopes',
      1,
      'stranded_nominations',
      0,
      'sole_scopes',
      0
    ),
    'STRUCTURE: the deletion of an election counts its nominations, links and scopes'
  );

SELECT
  ok (
    (
      pg_temp.deletion (
        'constituency_groups',
        test_id ('constituency_group_a')
      ) ->> 'stranded_nominations'
    )::int > 0,
    'STRUCTURE: the deletion of a group counts the nominations that depend on it'
  );

SELECT
  is (
    pg_temp.remove (
      'constituency_groups',
      test_id ('constituency_group_a'),
      pg_temp.deletion (
        'constituency_groups',
        test_id ('constituency_group_a')
      )
    ),
    '23503',
    'STRUCTURE: a group nominations depend on is not deleted'
  );

SELECT
  is (
    pg_temp.remove (
      'elections',
      test_id ('election_a'),
      '{"nominations":0}'
    ),
    'OV007',
    'STRUCTURE: a delete that does other than was shown is refused'
  );

SELECT
  is (
    pg_temp.remove (
      'elections',
      test_id ('election_a'),
      pg_temp.deletion ('elections', test_id ('election_a'))
    ),
    '00000',
    'STRUCTURE: an election is deleted as shown'
  );

SELECT
  is (
    (
      SELECT
        ARRAY[
          (
            SELECT
              count(*)
            FROM
              elections
            WHERE
              id = test_id ('election_a')
          ),
          (
            SELECT
              count(*)
            FROM
              nominations
            WHERE
              election_id = test_id ('election_a')
          )
        ]
    ),
    ARRAY[0, 0]::bigint[],
    'STRUCTURE: the election and its nominations are gone'
  );

SELECT
  is (
    (
      SELECT
        election_ids
      FROM
        questions
      WHERE
        id = test_id ('question_a')
    ),
    jsonb_build_array(pg_temp.id_of ('elections', 'e-1')),
    'STRUCTURE: the question applies to the other election still'
  );

SELECT
  is (
    pg_temp.remove (
      'elections',
      pg_temp.id_of ('elections', 'e-1'),
      pg_temp.deletion ('elections', pg_temp.id_of ('elections', 'e-1'))
    ),
    '23503',
    'STRUCTURE: an election a question applies to alone is not deleted'
  );

SELECT
  is (
    pg_temp.remove (
      'constituencies',
      pg_temp.id_of ('constituencies', 'c-1'),
      pg_temp.deletion (
        'constituencies',
        pg_temp.id_of ('constituencies', 'c-1')
      )
    ),
    '00000',
    'STRUCTURE: a parent constituency is deleted'
  );

SELECT
  is (
    (
      SELECT
        parent_id
      FROM
        constituencies
      WHERE
        external_id = 'c-2'
    ),
    NULL,
    'STRUCTURE: a constituency nested in it is left without a parent'
  );

-- =====================================================================
-- Importing
-- =====================================================================
SELECT
  is (
    pg_temp.import (
      '{"elections":[{"external_id":"e-2","constituency_groups":[{"external_id":"g-2"}]}],"constituency_groups":[{"external_id":"g-2","constituencies":[{"external_id":"c-3"},{"external_id":"c-4"}]}],"constituencies":[{"external_id":"c-3","parent":{"external_id":"c-4"}},{"external_id":"c-4","parent":null}]}'
    ),
    '00000',
    'STRUCTURE: an import creates the three collections with their links, a parent after its child'
  );

SELECT
  is (
    (
      SELECT
        ARRAY[
          (
            SELECT
              count(*)
            FROM
              election_constituency_groups
            WHERE
              election_id = pg_temp.id_of ('elections', 'e-2')
          ),
          (
            SELECT
              count(*)
            FROM
              constituency_group_constituencies
            WHERE
              constituency_group_id = pg_temp.id_of ('constituency_groups', 'g-2')
          ),
          (
            SELECT
              count(*)
            FROM
              constituencies
            WHERE
              external_id = 'c-3'
              AND parent_id = pg_temp.id_of ('constituencies', 'c-4')
          )
        ]
    ),
    ARRAY[1, 2, 1]::bigint[],
    'STRUCTURE: every link and the parent are stored'
  );

SELECT
  is (
    pg_temp.import (
      '{"elections":[{"external_id":"e-2","constituency_groups":null}],"constituency_groups":[{"external_id":"g-2","constituencies":[{"external_id":"c-4"}]}],"constituencies":[{"external_id":"c-3","parent":null},{"external_id":"c-4","parent":{"external_id":"c-3"}}]}'
    ),
    '00000',
    'STRUCTURE: an import replaces links and turns a parent around'
  );

SELECT
  is (
    (
      SELECT
        ARRAY[
          (
            SELECT
              count(*)
            FROM
              election_constituency_groups
            WHERE
              election_id = pg_temp.id_of ('elections', 'e-2')
          ),
          (
            SELECT
              count(*)
            FROM
              constituency_group_constituencies
            WHERE
              constituency_group_id = pg_temp.id_of ('constituency_groups', 'g-2')
          ),
          (
            SELECT
              count(*)
            FROM
              constituencies
            WHERE
              external_id = 'c-4'
              AND parent_id = pg_temp.id_of ('constituencies', 'c-3')
          )
        ]
    ),
    ARRAY[0, 1, 1]::bigint[],
    'STRUCTURE: the links are the given sets and the parent is the given one'
  );

SELECT
  is (
    pg_temp.import (
      '{"constituencies":[{"external_id":"c-3","parent":{"external_id":"c-4"}}]}'
    ),
    'OV014',
    'STRUCTURE: an import closes no cycle'
  );

SELECT
  is (
    pg_temp.import (
      '{"constituencies":[{"external_id":"c-3"}]}',
      '[{"kind":"constituency","external_id":"c-3","updated_at":"2020-01-01"}]'
    ),
    'OV007',
    'STRUCTURE: an import planned on an older row is refused'
  );

SELECT
  is (
    pg_temp.import (
      '{"constituencies":[{"external_id":"c-3"}]}',
      NULL,
      'admin_b'
    ),
    '42501',
    'STRUCTURE: another project''s admin imports nothing'
  );

-- =====================================================================
-- Moving constituencies
-- =====================================================================
INSERT INTO
  constituencies (project_id, external_id)
SELECT
  test_id ('project_a'),
  'm-' || n
FROM
  generate_series(1, 3) n;

-- The named constituencies with their stored versions, or with an older one for the one named in p_stale.
CREATE FUNCTION pg_temp.rows_of (p_external_ids text[], p_stale text DEFAULT NULL) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_agg(jsonb_build_object('id', c.id, 'updated_at', CASE WHEN c.external_id = p_stale THEN '2020-01-01'::timestamptz ELSE c.updated_at END))
  FROM public.constituencies c
  WHERE c.external_id = ANY (p_external_ids) AND c.project_id = test_id('project_a');
$fn$;

CREATE FUNCTION pg_temp.move (
  p_rows jsonb,
  p_parent_id uuid,
  p_user text DEFAULT 'admin_a'
) RETURNS text LANGUAGE sql AS $fn$
  SELECT test_sqlstate_as(p_user, format(
    'SELECT public.admin_move_constituencies(%L, %L, %L::jsonb)', test_id('project_a'), p_parent_id, p_rows
  ));
$fn$;

SELECT
  is (
    pg_temp.move (
      pg_temp.rows_of (ARRAY['m-2', 'm-3'], 'm-3'),
      pg_temp.id_of ('constituencies', 'm-1')
    ),
    'OV007',
    'STRUCTURE: a move that holds one stale row is refused'
  );

SELECT
  is (
    pg_temp.move (
      pg_temp.rows_of (ARRAY['m-2']),
      test_id ('constituency_b')
    ),
    '23514',
    'STRUCTURE: a move to another project''s constituency is refused'
  );

SELECT
  is (
    pg_temp.move (
      pg_temp.rows_of (ARRAY['m-2', 'm-1']),
      pg_temp.id_of ('constituencies', 'm-1')
    ),
    'OV014',
    'STRUCTURE: a move that puts a constituency inside itself is refused'
  );

SELECT
  is (
    pg_temp.move (
      pg_temp.rows_of (ARRAY['m-2', 'm-3']) || jsonb_build_array(
        jsonb_build_object(
          'id',
          test_id ('constituency_b'),
          'updated_at',
          now()
        )
      ),
      pg_temp.id_of ('constituencies', 'm-1')
    ),
    'P0002',
    'STRUCTURE: a move that names another project''s constituency is refused'
  );

SELECT
  is (
    pg_temp.move (
      pg_temp.rows_of (ARRAY['m-2']) || pg_temp.rows_of (ARRAY['m-2']),
      pg_temp.id_of ('constituencies', 'm-1')
    ),
    '22023',
    'STRUCTURE: a move names a constituency once'
  );

SELECT
  is (
    pg_temp.move (
      pg_temp.rows_of (ARRAY['m-2', 'm-3']),
      pg_temp.id_of ('constituencies', 'm-1'),
      'admin_b'
    ),
    '42501',
    'STRUCTURE: another project''s admin moves nothing'
  );

SELECT
  is (
    (
      SELECT
        count(*)::int
      FROM
        constituencies
      WHERE
        parent_id = pg_temp.id_of ('constituencies', 'm-1')
    ),
    0,
    'STRUCTURE: a refused move moves no row'
  );

SELECT
  is (
    pg_temp.move (
      pg_temp.rows_of (ARRAY['m-2', 'm-3']),
      pg_temp.id_of ('constituencies', 'm-1')
    ),
    '00000',
    'STRUCTURE: an admin moves several constituencies'
  );

SELECT
  is (
    (
      SELECT
        array_agg(
          external_id
          ORDER BY
            external_id
        )
      FROM
        constituencies
      WHERE
        parent_id = pg_temp.id_of ('constituencies', 'm-1')
    ),
    ARRAY['m-2', 'm-3'],
    'STRUCTURE: a move puts every named constituency under the parent'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
