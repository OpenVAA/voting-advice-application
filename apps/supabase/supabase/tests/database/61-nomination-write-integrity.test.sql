-- 61-nomination-write-integrity.test.sql: `set_entity_nominations` writes only what its own read saw, and refuses a foreign contest or parent before it writes anything
--
-- Each assertion's description begins with the tag of the rule it pins:
--   WINDOW   - every UPDATE and the DELETE of the call is conditional on the `updated_at` its comparison read. A row another writer changed after that read is not written over: the call is refused with SQLSTATE OV003 and the comparison's message. A row that row-level security hides from the statement while it stays readable unchanged (the nominations lock) is refused with SQLSTATE 42501, never OV003.
--   VERSIONS - `p_expected_versions` names at most 1000 nominations; more are refused with SQLSTATE 22023 before any key is read.
--   EARLY    - an object naming an election of another project, a new or moved object whose constituency is no constituency of its election or of the entity's project, and an `entity` parent of another project are each refused with SQLSTATE 22023 while the set is validated, before any row is deleted, updated or inserted. A kept object in its stored constituency is not judged.
--
-- Another writer's change inside the call is planted: a trigger made for one block, owned by the test's own role, fires on the call's first write and changes a row the call is about to write. A refused call rolls back everything it did, the planted change with it, so a cell asserts the raised code and that the caller's value was not stored. "Before any write" is observed the same way, with a planted trigger that raises a code of its own on the first delete.
--
-- A call that must live is made through `pg_temp.save`, which answers what the function answered or an object naming what it raised. Rows are read back as the owner.
--
-- Every impersonation passes an empty grant array, so each claim is projected from the rows this file writes. The user of the fixture's candidate_a edits every candidate of this file.
--
-- Depends on: 00-helpers.test.sql (set_test_user, reset_role, create_test_data, test_id, test_user_id, test_seed_identity_grants).
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files in same session
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (14);

SELECT
  create_test_data ();

-- =====================================================================
-- Names for the rows of this file
-- =====================================================================
CREATE FUNCTION pg_temp.eid (p_name text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $fn$
  SELECT ('61616161-6161-6161-6161-0000000000' || CASE p_name
    WHEN 'e_one' THEN 'e1'
    WHEN 'g_main' THEN 'f1'
    WHEN 'g_other' THEN 'f2'
    WHEN 'c_one' THEN 'c1'
    WHEN 'c_two' THEN 'c2'
    WHEN 'c_far' THEN 'c3'
    WHEN 'cand_w1' THEN 'a1'
    WHEN 'cand_w2' THEN 'a2'
    WHEN 'cand_w3' THEN 'a3'
    WHEN 'cand_v' THEN 'a4'
    WHEN 'cand_e' THEN 'a5'
    WHEN 'cand_e6' THEN 'a6'
    WHEN 'n_w1_m' THEN 'd1'
    WHEN 'n_w1_k' THEN 'd2'
    WHEN 'n_w2_a' THEN 'd3'
    WHEN 'n_w2_b' THEN 'd4'
    WHEN 'n_w3_m' THEN 'd5'
    WHEN 'n_w3_k' THEN 'd6'
    WHEN 'n_e_m' THEN 'd7'
    WHEN 'n_e_k' THEN 'd8'
    WHEN 'n_e6' THEN 'd9'
  END)::uuid;
$fn$;

-- =====================================================================
-- Fixture, inserted before the first impersonation
-- =====================================================================
INSERT INTO
  elections (
    id,
    project_id,
    name,
    nomination_shape,
    current_round
  )
VALUES
  (
    pg_temp.eid ('e_one'),
    test_id ('project_a'),
    '{"en":"Election one"}'::jsonb,
    'organization_list_and_independents',
    1
  );

INSERT INTO
  constituency_groups (id, project_id, name)
VALUES
  (
    pg_temp.eid ('g_main'),
    test_id ('project_a'),
    '{"en":"Main group"}'::jsonb
  ),
  (
    pg_temp.eid ('g_other'),
    test_id ('project_a'),
    '{"en":"Other group"}'::jsonb
  );

INSERT INTO
  constituencies (id, project_id, name)
VALUES
  (
    pg_temp.eid ('c_one'),
    test_id ('project_a'),
    '{"en":"Constituency one"}'::jsonb
  ),
  (
    pg_temp.eid ('c_two'),
    test_id ('project_a'),
    '{"en":"Constituency two"}'::jsonb
  ),
  (
    pg_temp.eid ('c_far'),
    test_id ('project_a'),
    '{"en":"Constituency of no group of election one"}'::jsonb
  );

INSERT INTO
  constituency_group_constituencies (constituency_group_id, constituency_id)
VALUES
  (pg_temp.eid ('g_main'), pg_temp.eid ('c_one')),
  (pg_temp.eid ('g_main'), pg_temp.eid ('c_two')),
  (pg_temp.eid ('g_other'), pg_temp.eid ('c_far'));

-- Election one is also held over the other group until the nominations below are stored: the link is removed after them, so `n_e6` is a nomination whose constituency was unlinked from its election after it was stored.
INSERT INTO
  election_constituency_groups (election_id, constituency_group_id)
VALUES
  (pg_temp.eid ('e_one'), pg_temp.eid ('g_main')),
  (pg_temp.eid ('e_one'), pg_temp.eid ('g_other'));

INSERT INTO
  candidates (id, project_id, first_name, last_name, confirmed)
SELECT
  pg_temp.eid (k.name),
  test_id ('project_a'),
  'Candidate',
  k.name,
  true
FROM
  unnest(
    ARRAY[
      'cand_w1',
      'cand_w2',
      'cand_w3',
      'cand_v',
      'cand_e',
      'cand_e6'
    ]
  ) AS k (name);

-- Every row is stored an hour before the transaction, so a write made inside it stamps an updated_at of its own.
INSERT INTO
  nominations (
    id,
    project_id,
    candidate_id,
    election_id,
    constituency_id,
    election_round,
    election_symbol,
    updated_at
  )
SELECT
  pg_temp.eid (r.id),
  test_id ('project_a'),
  pg_temp.eid (r.cand),
  pg_temp.eid ('e_one'),
  pg_temp.eid (r.constituency),
  1,
  r.symbol,
  now() - interval '1 hour'
FROM
  (
    VALUES
      ('n_w1_m', 'cand_w1', 'c_one', 'm'),
      ('n_w1_k', 'cand_w1', 'c_two', 'k'),
      ('n_w2_a', 'cand_w2', 'c_one', 'a'),
      ('n_w2_b', 'cand_w2', 'c_two', 'b'),
      ('n_w3_m', 'cand_w3', 'c_one', 'm'),
      ('n_w3_k', 'cand_w3', 'c_two', 'k'),
      ('n_e_m', 'cand_e', 'c_one', 'm'),
      ('n_e_k', 'cand_e', 'c_two', 'k'),
      ('n_e6', 'cand_e6', 'c_far', 'k')
  ) AS r (id, cand, constituency, symbol);

DELETE FROM election_constituency_groups
WHERE
  election_id = pg_temp.eid ('e_one')
  AND constituency_group_id = pg_temp.eid ('g_other');

-- Project B is open for voters, so a signed-in caller of project A can read its election.
UPDATE projects
SET
  open_for_voters = true
WHERE
  id = test_id ('project_b');

SELECT
  test_seed_identity_grants ('candidate_a');

INSERT INTO
  grants (user_id, scope, target_type, target_id, role)
SELECT
  test_user_id ('candidate_a'),
  'entity',
  'candidate',
  pg_temp.eid (k.name),
  'editor'
FROM
  unnest(
    ARRAY[
      'cand_w1',
      'cand_w2',
      'cand_w3',
      'cand_v',
      'cand_e',
      'cand_e6'
    ]
  ) AS k (name);

-- =====================================================================
-- Instruments
-- =====================================================================
CREATE FUNCTION pg_temp.item (
  p_id uuid,
  p_election uuid,
  p_constituency uuid,
  p_symbol text,
  p_parent jsonb
) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $fn$
  SELECT jsonb_strip_nulls(jsonb_build_object('id', p_id))
    || jsonb_build_object(
      'election_id', p_election,
      'constituency_id', p_constituency,
      'election_symbol', p_symbol,
      'parent', p_parent);
$fn$;

-- The writable nominations of a candidate as the calling session reads them, each id with its updated_at.
CREATE FUNCTION pg_temp.versions_now (p_id uuid) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT COALESCE(jsonb_object_agg(n.id, n.updated_at), '{}'::jsonb)
  FROM public.nominations n
  WHERE n.candidate_id = p_id;
$fn$;

CREATE FUNCTION pg_temp.call (p_id uuid, p_nominations jsonb, p_expected jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $fn$
  SELECT format(
    'SELECT public.set_entity_nominations(%L::public.entity_type, %L::uuid, %L::jsonb, %L::jsonb)',
    'candidate', p_id, p_nominations, p_expected);
$fn$;

-- What the function answers the calling session, or an object that says what it raised.
CREATE FUNCTION pg_temp.save (p_id uuid, p_nominations jsonb, p_expected jsonb) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_answer jsonb;
BEGIN
  EXECUTE pg_temp.call(p_id, p_nominations, p_expected) INTO v_answer;
  RETURN v_answer;
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('raised', SQLSTATE, 'message', SQLERRM);
END;
$fn$;

CREATE FUNCTION pg_temp.as_candidate () RETURNS void LANGUAGE sql AS $fn$
  SELECT set_test_user ('authenticated', test_user_id ('candidate_a'), '[]'::jsonb);
$fn$;

-- The set of the E cells: the object under test, and the kept row; the marker row is left out, so the call's first write deletes it.
CREATE FUNCTION pg_temp.e_set (p_object jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $fn$
  SELECT jsonb_build_array(
    p_object,
    pg_temp.item (pg_temp.eid ('n_e_k'), pg_temp.eid ('e_one'), pg_temp.eid ('c_two'), 'k', '{"kind":"keep"}'));
$fn$;

-- =====================================================================
-- WINDOW W1: a kept row changed by another writer after the read, while the call deletes
-- =====================================================================
CREATE FUNCTION pg_temp.planted_w1 () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $fn$
BEGIN
  IF OLD.id = '61616161-6161-6161-6161-0000000000d1'::uuid THEN
    UPDATE public.nominations SET election_symbol = 'W1' WHERE id = '61616161-6161-6161-6161-0000000000d2'::uuid;
  END IF;
  RETURN NULL;
END;
$fn$;

CREATE TRIGGER planted_w1
AFTER DELETE ON public.nominations FOR EACH ROW
EXECUTE FUNCTION pg_temp.planted_w1 ();

SELECT
  pg_temp.as_candidate ();

SELECT
  is (
    pg_temp.save (
      pg_temp.eid ('cand_w1'),
      jsonb_build_array(
        pg_temp.item (
          pg_temp.eid ('n_w1_k'),
          pg_temp.eid ('e_one'),
          pg_temp.eid ('c_two'),
          'mine',
          '{"kind":"keep"}'
        )
      ),
      pg_temp.versions_now (pg_temp.eid ('cand_w1'))
    ) - 'inserted' - 'updated' - 'deleted' - 'unchanged' - 'parents_created',
    jsonb_build_object(
      'raised',
      'OV003',
      'message',
      'set_entity_nominations: the nominations have changed since they were read'
    ),
    'WINDOW: W1 a kept row another writer changed after the read, during the call''s delete, refuses the call with OV003'
  );

SELECT
  reset_role ();

DROP TRIGGER planted_w1 ON public.nominations;

SELECT
  isnt (
    (
      SELECT
        election_symbol
      FROM
        nominations
      WHERE
        id = pg_temp.eid ('n_w1_k')
    ),
    'mine',
    'WINDOW: W1 the caller''s value is not written over the other writer''s'
  );

-- =====================================================================
-- WINDOW W2: a kept row changed by another writer after the read, while the call updates an earlier kept row
-- =====================================================================
CREATE FUNCTION pg_temp.planted_w2 () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $fn$
BEGIN
  IF OLD.id = '61616161-6161-6161-6161-0000000000d3'::uuid THEN
    UPDATE public.nominations SET election_symbol = 'W2' WHERE id = '61616161-6161-6161-6161-0000000000d4'::uuid;
  END IF;
  RETURN NULL;
END;
$fn$;

CREATE TRIGGER planted_w2
AFTER
UPDATE ON public.nominations FOR EACH ROW
EXECUTE FUNCTION pg_temp.planted_w2 ();

SELECT
  pg_temp.as_candidate ();

SELECT
  is (
    pg_temp.save (
      pg_temp.eid ('cand_w2'),
      jsonb_build_array(
        pg_temp.item (
          pg_temp.eid ('n_w2_a'),
          pg_temp.eid ('e_one'),
          pg_temp.eid ('c_one'),
          'a2',
          '{"kind":"keep"}'
        ),
        pg_temp.item (
          pg_temp.eid ('n_w2_b'),
          pg_temp.eid ('e_one'),
          pg_temp.eid ('c_two'),
          'mine',
          '{"kind":"keep"}'
        )
      ),
      pg_temp.versions_now (pg_temp.eid ('cand_w2'))
    ) - 'inserted' - 'updated' - 'deleted' - 'unchanged' - 'parents_created',
    jsonb_build_object(
      'raised',
      'OV003',
      'message',
      'set_entity_nominations: the nominations have changed since they were read'
    ),
    'WINDOW: W2 a kept row another writer changed after the read, during the call''s update of an earlier row, refuses the call with OV003'
  );

SELECT
  reset_role ();

DROP TRIGGER planted_w2 ON public.nominations;

SELECT
  isnt (
    (
      SELECT
        election_symbol
      FROM
        nominations
      WHERE
        id = pg_temp.eid ('n_w2_b')
    ),
    'mine',
    'WINDOW: W2 the caller''s value is not written over the other writer''s'
  );

-- =====================================================================
-- WINDOW W3: the nominations lock turned on after the read hides a kept row from the update: 42501, not OV003
-- =====================================================================
CREATE FUNCTION pg_temp.planted_w3 () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $fn$
BEGIN
  IF OLD.id = '61616161-6161-6161-6161-0000000000d5'::uuid THEN
    UPDATE public.app_settings
    SET settings = public.jsonb_recursive_merge(settings, '{"access":{"contestantEditing":"nominationsLocked"}}'::jsonb)
    WHERE project_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid;
  END IF;
  RETURN NULL;
END;
$fn$;

CREATE TRIGGER planted_w3
AFTER DELETE ON public.nominations FOR EACH ROW
EXECUTE FUNCTION pg_temp.planted_w3 ();

SELECT
  pg_temp.as_candidate ();

SELECT
  is (
    pg_temp.save (
      pg_temp.eid ('cand_w3'),
      jsonb_build_array(
        pg_temp.item (
          pg_temp.eid ('n_w3_k'),
          pg_temp.eid ('e_one'),
          pg_temp.eid ('c_two'),
          'mine',
          '{"kind":"keep"}'
        )
      ),
      pg_temp.versions_now (pg_temp.eid ('cand_w3'))
    ) - 'inserted' - 'updated' - 'deleted' - 'unchanged' - 'parents_created',
    jsonb_build_object(
      'raised',
      '42501',
      'message',
      'set_entity_nominations: a nomination could not be written; nominations are locked or the rows are no longer the caller''s'
    ),
    'WINDOW: W3 a kept row the lock hides from the update, readable as read, refuses the call with 42501, not OV003'
  );

SELECT
  reset_role ();

DROP TRIGGER planted_w3 ON public.nominations;

-- =====================================================================
-- VERSIONS
-- =====================================================================
SELECT
  pg_temp.as_candidate ();

SELECT
  throws_ok (
    pg_temp.call (
      pg_temp.eid ('cand_v'),
      '[]'::jsonb,
      (
        SELECT
          jsonb_object_agg(gen_random_uuid ()::text, to_jsonb(now()::text))
        FROM
          generate_series(1, 1001)
      )
    ),
    '22023',
    'set_entity_nominations: p_expected_versions names more than 1000 nominations',
    'VERSIONS: a version map of 1001 nominations is refused with 22023 before any key is read'
  );

SELECT
  throws_ok (
    pg_temp.call (
      pg_temp.eid ('cand_v'),
      '[]'::jsonb,
      (
        SELECT
          jsonb_object_agg(gen_random_uuid ()::text, to_jsonb(now()::text))
        FROM
          generate_series(1, 1000)
      )
    ),
    'OV003',
    'set_entity_nominations: the nominations have changed since they were read',
    'VERSIONS: a version map of 1000 nominations passes the bound and is refused only by the comparison'
  );

SELECT
  reset_role ();

-- =====================================================================
-- EARLY: each refusal precedes the call's first write, the delete of the marker row
-- =====================================================================
CREATE FUNCTION pg_temp.planted_first_write () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $fn$
BEGIN
  RAISE EXCEPTION 'a write ran before the refusal' USING ERRCODE = 'P0201';
END;
$fn$;

CREATE TRIGGER planted_first_write
AFTER DELETE ON public.nominations FOR EACH ROW
EXECUTE FUNCTION pg_temp.planted_first_write ();

SELECT
  pg_temp.as_candidate ();

SELECT
  throws_ok (
    pg_temp.call (
      pg_temp.eid ('cand_e'),
      pg_temp.e_set (
        pg_temp.item (
          NULL,
          test_id ('election_b'),
          test_id ('constituency_b'),
          NULL,
          '{"kind":"none"}'
        )
      ),
      pg_temp.versions_now (pg_temp.eid ('cand_e'))
    ),
    '22023',
    'set_entity_nominations: p_nominations[0] names an election_id that is no election of the entity''s project the caller can read',
    'EARLY: E1 an election of another project, readable by the caller, is refused with 22023 before any write'
  );

SELECT
  throws_ok (
    pg_temp.call (
      pg_temp.eid ('cand_e'),
      pg_temp.e_set (
        pg_temp.item (
          NULL,
          pg_temp.eid ('e_one'),
          pg_temp.eid ('c_far'),
          NULL,
          '{"kind":"none"}'
        )
      ),
      pg_temp.versions_now (pg_temp.eid ('cand_e'))
    ),
    '22023',
    'set_entity_nominations: p_nominations[0] names a constituency_id that is no constituency of its election',
    'EARLY: E2 a new object at a constituency of the project that its election is not held in is refused with 22023 before any write'
  );

SELECT
  throws_ok (
    pg_temp.call (
      pg_temp.eid ('cand_e'),
      pg_temp.e_set (
        pg_temp.item (
          NULL,
          pg_temp.eid ('e_one'),
          test_id ('constituency_b'),
          NULL,
          '{"kind":"none"}'
        )
      ),
      pg_temp.versions_now (pg_temp.eid ('cand_e'))
    ),
    '22023',
    'set_entity_nominations: p_nominations[0] names a constituency_id that is no constituency of its election',
    'EARLY: E3 a new object at a constituency of another project is refused with 22023 before any write'
  );

SELECT
  throws_ok (
    pg_temp.call (
      pg_temp.eid ('cand_e'),
      pg_temp.e_set (
        pg_temp.item (
          pg_temp.eid ('n_e_m'),
          pg_temp.eid ('e_one'),
          pg_temp.eid ('c_far'),
          'm',
          '{"kind":"none"}'
        )
      ),
      pg_temp.versions_now (pg_temp.eid ('cand_e'))
    ),
    '22023',
    'set_entity_nominations: p_nominations[0] names a constituency_id that is no constituency of its election',
    'EARLY: E4 a moved object whose new constituency is not of its election is refused with 22023 before any write'
  );

SELECT
  throws_ok (
    pg_temp.call (
      pg_temp.eid ('cand_e'),
      jsonb_build_array(
        pg_temp.item (
          NULL,
          pg_temp.eid ('e_one'),
          pg_temp.eid ('c_one'),
          NULL,
          jsonb_build_object(
            'kind',
            'entity',
            'entity_type',
            'organization',
            'entity_id',
            test_id ('org_b')
          )
        ),
        '{"election_id":"not a uuid"}'::jsonb
      ),
      pg_temp.versions_now (pg_temp.eid ('cand_e'))
    ),
    '22023',
    'set_entity_nominations: p_nominations[0] names a parent that is no entity of the nomination''s project',
    'EARLY: E5 an entity parent of another project is refused while its object is validated, before the next object and before any write'
  );

SELECT
  reset_role ();

DROP TRIGGER planted_first_write ON public.nominations;

-- E6, the twin: a kept object in a constituency since unlinked from its election is not judged.
SELECT
  pg_temp.as_candidate ();

SELECT
  is (
    pg_temp.save (
      pg_temp.eid ('cand_e6'),
      jsonb_build_array(
        pg_temp.item (
          pg_temp.eid ('n_e6'),
          pg_temp.eid ('e_one'),
          pg_temp.eid ('c_far'),
          'k2',
          '{"kind":"keep"}'
        )
      ),
      pg_temp.versions_now (pg_temp.eid ('cand_e6'))
    ) ->> 'updated',
    '1',
    'EARLY: E6 a kept object in a constituency since unlinked from its election is written'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        election_symbol
      FROM
        nominations
      WHERE
        id = pg_temp.eid ('n_e6')
    ),
    'k2',
    'EARLY: E6 and the kept row holds the new symbol'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
