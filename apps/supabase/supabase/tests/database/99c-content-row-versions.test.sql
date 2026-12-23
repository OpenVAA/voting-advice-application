-- 99c-content-row-versions.test.sql: a stale save is refused on every content table
--
-- An UPDATE that names `updated_at` replaces only the version it names. For each of elections, constituency groups, constituencies, organizations, candidates, factions and alliances: a project admin's update naming an older version is refused with OV007 and one naming NULL with 22023, one naming the stored version is written and stores a newer version, and a write that names no version is not checked. The same guard on questions and question categories is covered by 81-question-integrity-guards.test.sql. Every assertion's description begins with `ROWVERSION: `.
--
-- `updated_at` is set by a trigger to the transaction's start time, so each row is first moved an hour back; a newer version is then told from the one that was read.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_seed_fixture_grants, test_sqlstate_as, test_backdate_version, reset_role)
-- - 010-utility-functions.sql (enforce_row_version)
BEGIN;

SET
  search_path = public,
  extensions;

SELECT
  plan (7);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- What a project admin's four updates of one row answer: naming an older version, NULL and the stored version, then whether that write stored a newer version, and then naming none.
CREATE FUNCTION pg_temp.guarded (p_table text, p_id uuid) RETURNS text[] LANGUAGE plpgsql AS $fn$
DECLARE
  v_read timestamptz;
  v_now timestamptz;
  v_out text[];
  v_update text := format($$UPDATE public.%I SET short_name = '{"en":"Edited"}'::jsonb%%s WHERE id = %L$$, p_table, p_id);
BEGIN
  PERFORM reset_role();
  PERFORM test_backdate_version(p_table, ARRAY[p_id]);
  EXECUTE format('SELECT updated_at FROM public.%I WHERE id = $1', p_table) INTO v_read USING p_id;
  v_out := ARRAY[
    test_sqlstate_as('admin_a', format(v_update, format(', updated_at = %L', v_read - interval '1 minute'))),
    test_sqlstate_as('admin_a', format(v_update, ', updated_at = NULL')),
    test_sqlstate_as('admin_a', format(v_update, format(', updated_at = %L', v_read)))
  ];
  PERFORM reset_role();
  EXECUTE format('SELECT updated_at FROM public.%I WHERE id = $1', p_table) INTO v_now USING p_id;
  v_out := v_out || (v_now > v_read)::text || test_sqlstate_as('admin_a', format(v_update, ''));
  PERFORM reset_role();
  RETURN v_out;
END;
$fn$;

SELECT
  is (
    pg_temp.guarded ('elections', test_id ('election_a')),
    ARRAY['OV007', '22023', '00000', 'true', '00000'],
    'ROWVERSION: elections refuses a stale and a missing version and stores a newer one over the stored'
  );

SELECT
  is (
    pg_temp.guarded (
      'constituency_groups',
      test_id ('constituency_group_a')
    ),
    ARRAY['OV007', '22023', '00000', 'true', '00000'],
    'ROWVERSION: constituency_groups refuses a stale and a missing version and stores a newer one over the stored'
  );

SELECT
  is (
    pg_temp.guarded ('constituencies', test_id ('constituency_a')),
    ARRAY['OV007', '22023', '00000', 'true', '00000'],
    'ROWVERSION: constituencies refuses a stale and a missing version and stores a newer one over the stored'
  );

SELECT
  is (
    pg_temp.guarded ('organizations', test_id ('org_a')),
    ARRAY['OV007', '22023', '00000', 'true', '00000'],
    'ROWVERSION: organizations refuses a stale and a missing version and stores a newer one over the stored'
  );

SELECT
  is (
    pg_temp.guarded ('candidates', test_id ('candidate_a')),
    ARRAY['OV007', '22023', '00000', 'true', '00000'],
    'ROWVERSION: candidates refuses a stale and a missing version and stores a newer one over the stored'
  );

SELECT
  is (
    pg_temp.guarded ('factions', test_id ('faction_a')),
    ARRAY['OV007', '22023', '00000', 'true', '00000'],
    'ROWVERSION: factions refuses a stale and a missing version and stores a newer one over the stored'
  );

SELECT
  is (
    pg_temp.guarded ('alliances', test_id ('alliance_a')),
    ARRAY['OV007', '22023', '00000', 'true', '00000'],
    'ROWVERSION: alliances refuses a stale and a missing version and stores a newer one over the stored'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
