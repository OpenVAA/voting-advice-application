-- 99ze-short-ids.test.sql: the short ids an address names rows by
--
-- Each table an address can name a row of has a `short_id`, given on insert from one counter per project and never changed. Every assertion's description begins with `SHORT-IDS: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, set_test_user, reset_role)
-- - 501-bulk-operations.sql, 504-short-ids.sql
BEGIN;

SET
  search_path = public,
  extensions;

SELECT
  plan (39);

SELECT
  create_test_data ();

CREATE TEMP VIEW rows_of_projects AS
SELECT project_id, short_id, 'election' AS kind, id FROM public.elections
UNION ALL SELECT project_id, short_id, 'constituency', id FROM public.constituencies
UNION ALL SELECT project_id, short_id, 'question_category', id FROM public.question_categories
UNION ALL SELECT project_id, short_id, 'question', id FROM public.questions
UNION ALL SELECT project_id, short_id, 'organization', id FROM public.organizations
UNION ALL SELECT project_id, short_id, 'candidate', id FROM public.candidates
UNION ALL SELECT project_id, short_id, 'faction', id FROM public.factions
UNION ALL SELECT project_id, short_id, 'alliance', id FROM public.alliances
UNION ALL SELECT project_id, short_id, 'nomination', id FROM public.nominations;

-- =====================================================================
-- Section 1: how a number is written
-- =====================================================================
SELECT
  is (private.short_id_encode(1), '123', 'SHORT-IDS: the first row is 123');

SELECT
  is (private.short_id_encode(840), 'zzx', 'SHORT-IDS: row 840 is the last of three characters');

SELECT
  is (length(private.short_id_encode(841)), 4, 'SHORT-IDS: row 841 is the first of four');

SELECT
  is (length(private.short_id_encode(24388)), 4, 'SHORT-IDS: row 24 388 is the last of four');

SELECT
  is (length(private.short_id_encode(24389)), 5, 'SHORT-IDS: row 24 389 is the first of five');

SELECT
  throws_ok ('SELECT private.short_id_encode(0)', '22023', NULL, 'SHORT-IDS: there is no row 0');

CREATE TEMP TABLE written AS
SELECT private.short_id_encode(n) AS short_id FROM generate_series(1, 4000) n;

CREATE UNIQUE INDEX ON written (short_id);

ANALYZE written;

SELECT
  is ((SELECT count(*)::integer FROM written WHERE short_id !~ '^[1-9bcdfghjkmnpqrstvwxyz]{3,}$'), 0, 'SHORT-IDS: no vowel, zero or l is written');

SELECT
  is (
    (
      SELECT count(*)::integer
      FROM written w, generate_series(1, length(w.short_id)) p, regexp_split_to_table('123456789bcdfghjkmnpqrstvwxyz', '') c
      WHERE c <> substr(w.short_id, p, 1)
        AND EXISTS (SELECT 1 FROM written o WHERE o.short_id = overlay(w.short_id PLACING c FROM p FOR 1))
    ),
    0,
    'SHORT-IDS: one wrong character never makes another short id'
  );

SELECT
  is (
    (
      SELECT count(*)::integer
      FROM written w, generate_series(1, length(w.short_id) - 1) p
      WHERE substr(w.short_id, p, 1) <> substr(w.short_id, p + 1, 1)
        AND EXISTS (
          SELECT 1 FROM written o
          WHERE o.short_id = overlay(w.short_id PLACING substr(w.short_id, p + 1, 1) || substr(w.short_id, p, 1) FROM p FOR 2)
        )
    ),
    0,
    'SHORT-IDS: two swapped neighbours never make another short id'
  );

-- =====================================================================
-- Section 2: every row an address can name has one of its own
-- =====================================================================
SELECT
  is ((SELECT count(DISTINCT kind)::integer FROM rows_of_projects WHERE project_id = test_id('project_a')), 9, 'SHORT-IDS: the fixture holds a row of each of the nine kinds');

SELECT
  is ((SELECT count(*)::integer FROM rows_of_projects WHERE short_id !~ '^[1-9bcdfghjkmnpqrstvwxyz]{3,}$'), 0, 'SHORT-IDS: every row of every kind has one');

SELECT
  is (
    (SELECT count(*)::integer FROM (SELECT 1 FROM rows_of_projects GROUP BY project_id, short_id HAVING count(*) > 1) twice),
    0,
    'SHORT-IDS: no two rows of a project share one, whatever their kinds'
  );

SELECT
  ok (
    EXISTS (
      SELECT 1 FROM rows_of_projects a JOIN rows_of_projects b USING (short_id)
      WHERE a.project_id = test_id('project_a') AND b.project_id = test_id('project_b')
    ),
    'SHORT-IDS: each project counts from the start, so two projects share short ids'
  );

-- =====================================================================
-- Section 3: given once, by the database alone
-- =====================================================================
INSERT INTO public.elections (id, project_id, name, short_id)
VALUES ('5a000000-0000-4000-8000-000000000001', test_id('project_a'), '{"en": "Stated"}', 'zzzz');

SELECT
  isnt ((SELECT short_id FROM public.elections WHERE id = '5a000000-0000-4000-8000-000000000001'), 'zzzz', 'SHORT-IDS: a value an insert states is ignored');

CREATE TEMP TABLE before AS SELECT short_id FROM public.elections WHERE id = test_id('election_a');

UPDATE public.elections SET short_id = 'zzzz', name = '{"en": "Renamed"}' WHERE id = test_id('election_a');

SELECT
  is ((SELECT short_id FROM public.elections WHERE id = test_id('election_a')), (SELECT short_id FROM before), 'SHORT-IDS: a value an update states is ignored');

SELECT
  is ((SELECT name ->> 'en' FROM public.elections WHERE id = test_id('election_a')), 'Renamed', 'SHORT-IDS: the rest of that update is stored');

UPDATE public.elections SET project_id = test_id('project_b') WHERE id = '5a000000-0000-4000-8000-000000000001';

SELECT
  is (
    (
      SELECT count(*)::integer FROM rows_of_projects
      WHERE project_id = test_id('project_b')
        AND short_id = (SELECT short_id FROM public.elections WHERE id = '5a000000-0000-4000-8000-000000000001')
    ),
    1,
    'SHORT-IDS: a row that moves to another project gets a number of that project'
  );

-- =====================================================================
-- Section 4: many rows in one transaction, and a savepoint rolled back
-- =====================================================================
INSERT INTO public.candidates (project_id, first_name, last_name)
SELECT test_id('project_a'), 'Many', n::text FROM generate_series(1, 1000) n;

SELECT
  is ((SELECT count(DISTINCT short_id)::integer FROM public.candidates WHERE first_name = 'Many'), 1000, 'SHORT-IDS: a thousand rows of one insert get a thousand short ids');

SELECT
  cmp_ok (
    (SELECT last FROM private.short_id_counters WHERE project_id = test_id('project_a')),
    '<=',
    (SELECT count(*) + 1 + 256 FROM rows_of_projects WHERE project_id = test_id('project_a')),
    'SHORT-IDS: no more numbers than one block are left unused'
  );

SAVEPOINT undone;

INSERT INTO public.candidates (project_id, first_name, last_name)
SELECT test_id('project_a'), 'Undone', n::text FROM generate_series(1, 300) n;

ROLLBACK TO SAVEPOINT undone;

INSERT INTO public.candidates (project_id, first_name, last_name)
SELECT CASE WHEN n % 2 = 0 THEN test_id('project_a') ELSE test_id('project_b') END, 'Mixed', n::text FROM generate_series(1, 300) n;

SELECT
  is (
    (SELECT count(*)::integer FROM (SELECT 1 FROM rows_of_projects GROUP BY project_id, short_id HAVING count(*) > 1) twice),
    0,
    'SHORT-IDS: none is given twice after a savepoint is rolled back and two projects take turns'
  );

-- =====================================================================
-- Section 5: an import
-- =====================================================================
SELECT
  lives_ok (
    format(
      $sql$SELECT bulk_import(jsonb_build_object('elections', jsonb_build_array(jsonb_build_object('project_id', %L, 'external_id', 'short-1', 'name', '{"en": "Imported"}'::jsonb, 'short_id', 'zzzz'))))$sql$,
      test_id('project_a')
    ),
    'SHORT-IDS: an import that names a short id is taken'
  );

SELECT
  matches ((SELECT short_id FROM public.elections WHERE external_id = 'short-1'), '^[1-9bcdfghjkmnpqrstvwxyz]{4}$', 'SHORT-IDS: an imported row gets one');

SELECT
  isnt ((SELECT short_id FROM public.elections WHERE external_id = 'short-1'), 'zzzz', 'SHORT-IDS: and not the one the import names');

CREATE TEMP TABLE imported AS
SELECT e.short_id, current_setting('openvaa.short_id_block') AS block FROM public.elections e WHERE e.external_id = 'short-1';

SELECT
  bulk_import(
    jsonb_build_object('elections', jsonb_build_array(jsonb_build_object('project_id', test_id('project_a'), 'external_id', 'short-1', 'name', '{"en": "Again"}'::jsonb)))
  );

SELECT
  is (
    (SELECT (name ->> 'en') || ' ' || short_id FROM public.elections WHERE external_id = 'short-1'),
    (SELECT 'Again ' || short_id FROM imported),
    'SHORT-IDS: importing the row again changes the row and keeps its short id'
  );

SELECT
  is (current_setting('openvaa.short_id_block'), (SELECT block FROM imported), 'SHORT-IDS: and takes no number');

-- =====================================================================
-- Section 6: reading by short id follows the project and the row's own read rule
-- =====================================================================
CREATE TEMP TABLE asked AS
SELECT
  (SELECT short_id FROM public.elections WHERE id = test_id('election_a')) AS election_a,
  (SELECT short_id FROM public.candidates WHERE id = test_id('candidate_a')) AS candidate_a,
  (SELECT short_id FROM public.nominations WHERE id = test_id('nomination_cand_a')) AS nomination_a,
  (SELECT short_id FROM public.elections WHERE id = test_id('election_b')) AS election_b,
  (SELECT array_agg(short_id) FROM rows_of_projects WHERE project_id = test_id('project_a') AND id::text NOT IN (SELECT id::text FROM public.candidates WHERE first_name IN ('Many', 'Mixed'))) AS all_a;

GRANT SELECT ON asked, rows_of_projects TO anon,
authenticated;

SELECT
  results_eq (
    $sql$SELECT r.kind, r.id FROM asked a, resolve_short_ids(test_id('project_a'), a.all_a) r ORDER BY 1, 2$sql$,
    $sql$SELECT p.kind, p.id FROM asked a, rows_of_projects p WHERE p.project_id = test_id('project_a') AND p.short_id = ANY (a.all_a) ORDER BY 1, 2$sql$,
    'SHORT-IDS: each kind of row is named with its kind and its id'
  );

UPDATE public.candidates SET confirmed = false WHERE id = test_id('candidate_a2');

UPDATE public.questions SET draft = true WHERE id = test_id('question_a');

CREATE TEMP TABLE hidden AS
SELECT
  (SELECT short_id FROM public.candidates WHERE id = test_id('candidate_a2')) AS candidate_a2,
  (SELECT short_id FROM public.questions WHERE id = test_id('question_a')) AS question_a;

GRANT SELECT ON hidden TO anon,
authenticated;

SELECT
  set_test_user ('anon');

SELECT
  results_eq (
    $sql$SELECT r.short_id, r.kind, r.id FROM asked a, resolve_short_ids(test_id('project_a'), ARRAY[a.election_a, a.candidate_a, a.nomination_a]) r ORDER BY 2$sql$,
    $sql$SELECT candidate_a, 'candidate', test_id('candidate_a') FROM asked
         UNION ALL SELECT election_a, 'election', test_id('election_a') FROM asked
         UNION ALL SELECT nomination_a, 'nomination', test_id('nomination_cand_a') FROM asked$sql$,
    'SHORT-IDS: a voter reads the rows of one address in one call'
  );

SELECT
  results_eq (
    $sql$SELECT n.short_id, n.entity_short_id FROM get_nominations(test_id('project_a')) n WHERE n.id = test_id('nomination_cand_a')$sql$,
    $sql$SELECT nomination_a, candidate_a FROM asked$sql$,
    'SHORT-IDS: a nomination is read with its own short id and its entity''s'
  );

SELECT
  is (
    (SELECT count(*)::integer FROM get_nominations(test_id('project_a')) n WHERE n.short_id IS NULL OR n.entity_short_id IS NULL),
    0,
    'SHORT-IDS: and so is every nomination, whatever its entity''s type'
  );

SELECT
  is_empty ($sql$SELECT * FROM hidden h, resolve_short_ids(test_id('project_a'), ARRAY[h.candidate_a2]) r$sql$, 'SHORT-IDS: an unconfirmed candidate is not found');

SELECT
  is_empty ($sql$SELECT * FROM hidden h, resolve_short_ids(test_id('project_a'), ARRAY[h.question_a]) r$sql$, 'SHORT-IDS: a draft question is not found');

SELECT
  is_empty ($sql$SELECT * FROM asked a, resolve_short_ids(test_id('project_b'), ARRAY[a.election_b]) r$sql$, 'SHORT-IDS: a row of a closed project is not found');

SELECT
  is_empty ($sql$SELECT * FROM resolve_short_ids(test_id('project_a'), ARRAY['999z', '', NULL])$sql$, 'SHORT-IDS: an unknown one is not found');

SELECT
  is_empty ($sql$SELECT * FROM resolve_short_ids(test_id('project_a'), NULL)$sql$, 'SHORT-IDS: no short ids name no rows');

SELECT
  reset_role ();

SELECT
  set_test_user ('authenticated', test_user_id('admin_a'), test_user_grants('admin_a'));

SELECT
  results_eq (
    $sql$SELECT r.kind, r.id FROM hidden h, resolve_short_ids(test_id('project_a'), ARRAY[h.question_a]) r$sql$,
    $sql$SELECT 'question', test_id('question_a')$sql$,
    'SHORT-IDS: the project''s admin finds the draft question'
  );

SELECT
  throws_ok ('SELECT * FROM private.short_id_counters', '42501', NULL, 'SHORT-IDS: the counters are read by no signed-in user');

SELECT
  throws_ok (format('SELECT private.next_short_id(%L)', test_id('project_a')), '42501', NULL, 'SHORT-IDS: nor does one take a number');

SELECT
  reset_role ();

-- =====================================================================
-- Section 7: the project goes
-- =====================================================================
DELETE FROM public.nominations WHERE project_id = test_id('project_a');

DELETE FROM public.projects WHERE id = test_id('project_a');

SELECT
  is ((SELECT count(*)::integer FROM private.short_id_counters WHERE project_id = test_id('project_a')), 0, 'SHORT-IDS: a deleted project leaves no counter');

SELECT
  ok ((SELECT relrowsecurity FROM pg_class WHERE oid = 'private.short_id_counters'::regclass), 'SHORT-IDS: the counters have row-level security on');

SELECT
  *
FROM
  finish ();

ROLLBACK;
