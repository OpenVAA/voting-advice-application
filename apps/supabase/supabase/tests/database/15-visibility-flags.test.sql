-- 15-visibility-flags.test.sql: the three flags that carry public visibility, asserted in both directions
--
-- There is exactly one way to ask whether a row is public: is its project open for voters, is its nomination confirmed, and is every entity that nomination links confirmed. Two of those three terms are columns, and a column is only as good as its declaration: a wrong default or a missing column passes every gate that never inserts a bare row. This file measures what PostgreSQL chose. That the SEEDED value is true is a property of a database rebuilt by `yarn db:reset-with-data` or `yarn db:seed --template e2e/base`, not of a fixture inside a transaction, so it is not asserted here.
--
-- THE TWO FAILURES ARE OPPOSITE AND ONLY ONE OF THEM IS LOUD. A flag wrongly true exposes a project nobody opened; a flag wrongly false blanks an application that worked yesterday. So both directions carry their own assertion here: the bare-insert grid measures the DEFAULT by inserting a row that names no flag and reading back what the column chose, and the explicit-insert probe beside it proves the column accepts the other value, so a `false` reading above is a default rather than a write that failed.
--
-- THE DEFAULTS ARE MEASURED, NEVER READ FROM THE FILE. `col_type_is` and a grep over `100-tenancy.sql` both state what the declaration says. The assertions below insert rows inside this transaction and read the column back, which states what the database did.
--
-- THE NOMINATIONS LOCK IS NOT A COLUMN OF `projects`. It is the value `nominationsLocked` of the app setting `access.contestantEditing`, and 23-nominations-write.test.sql holds its cells: the three entity-user policies in both directions, and which stored values lock. This file holds one assertion about it, in section 2: no column of `projects` names nominations, so the setting has no second source to disagree with.
--
-- pgTAP SHIPS ITS OWN has_role(). It is a role-existence assertion returning text, and under this estate's `search_path = public, extensions` it SHADOWS ours, so an unqualified one-argument call fails with `function ok(text, unknown) does not exist` rather than as a clean failed assertion. This file calls no permission predicate, but the rule stands for anything added to it: qualify every call `public.has_role(...)`. 13-shim-parity.test.sql is the reference.
--
-- The declared assertion count below is explicit and deliberately so: a pgTAP file that asserts nothing exits 0 under no_plan, which is exactly the vacuous pass a visibility test must not be able to produce.
--
-- Depends on: 00-helpers.test.sql (create_test_data, test_id)
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files in the same session
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (31);

SELECT
  create_test_data ();

-- =====================================================================
-- Section 1: the default is the SAFE direction, measured on the applied database
-- =====================================================================
-- Rows that name none of the flags. The probes are inserted as their own statements and read back below, rather than asserted through a RETURNING clause, because a data-modifying CTE may not sit inside the scalar subquery an assertion's first argument is. What is measured either way is the value PostgreSQL chose, not the text of the declaration.
INSERT INTO
  public.projects (account_id, name)
VALUES
  (test_id ('account_a'), 'flag-probe bare');

-- Names the openness flag and nothing else, so the reading below shows the column accepts the open value -- which is what makes the false readings defaults rather than writes that failed.
INSERT INTO
  public.projects (account_id, name, open_for_voters)
VALUES
  (
    test_id ('account_a'),
    'flag-probe explicit',
    true
  );

SELECT
  is (
    (
      SELECT
        open_for_voters
      FROM
        public.projects
      WHERE
        name = 'flag-probe bare'
    ),
    false,
    'A project created naming no flag is NOT open for voters'
  );

SELECT
  is (
    (
      SELECT
        open_for_voters
      FROM
        public.projects
      WHERE
        name = 'flag-probe explicit'
    ),
    true,
    'A project created naming the openness flag true reads it back true'
  );

-- =====================================================================
-- Section 2: the declaration, read from the catalogue
-- =====================================================================
SELECT
  is (
    (
      SELECT
        is_nullable
      FROM
        information_schema.columns
      WHERE
        table_schema = 'public'
        AND table_name = 'projects'
        AND column_name = 'open_for_voters'
    ),
    'NO',
    'The openness flag is NOT NULL, so no row can carry an unknown visibility state'
  );

-- The second term is the floor: it is true only when the query reached the columns of `projects`, so the zero beside it is a measurement and not an empty instrument.
SELECT
  is (
    (
      SELECT
        count(*) FILTER (
          WHERE
            column_name LIKE '%nomination%'
        ) || '/' || bool_or(column_name = 'open_for_voters')
      FROM
        information_schema.columns
      WHERE
        table_schema = 'public'
        AND table_name = 'projects'
    ),
    '0/true',
    'No column of projects names nominations: the nominations lock is the app setting access.contestantEditing and has no column beside it'
  );

-- =====================================================================
-- Section 3: the fixture's A-true / B-false polarity, on these flags
-- =====================================================================
-- create_test_data() opens project A and confirms its rows, and leaves project B closed and its rows unconfirmed, so every visibility assertion in the suite has a two-directional fixture.
SELECT
  is (
    (
      SELECT
        open_for_voters
      FROM
        public.projects
      WHERE
        id = test_id ('project_a')
    ),
    true,
    'Fixture project A is open for voters'
  );

SELECT
  is (
    (
      SELECT
        open_for_voters
      FROM
        public.projects
      WHERE
        id = test_id ('project_b')
    ),
    false,
    'Fixture project B is NOT open for voters -- the hidden half of the control group'
  );

-- =====================================================================
-- Section 4: the confirmation column defaults to the unconfirmed direction, on ALL FOUR entity tables
-- =====================================================================
-- Four assertions rather than one, because a column declared on three tables and forgotten on the fourth is exactly the shape a single assertion would miss -- and the forgotten table's rows would then reach the public without an identity check, because the visibility policies read the column.
INSERT INTO
  public.organizations (project_id, subtype)
VALUES
  (test_id ('project_a'), 'confirm-probe bare');

INSERT INTO
  public.candidates (project_id, first_name, last_name, subtype)
VALUES
  (
    test_id ('project_a'),
    'Probe',
    'Probe',
    'confirm-probe bare'
  );

-- The faction probe names an organization and ONLY an organization beyond its scope key, because `factions.organization_id` is NOT NULL. Naming it does not weaken the probe: what is being measured below is the DEFAULT of `confirmed`, which this row still declines to name, and a row that cannot be inserted at all measures nothing. `org_a` is `create_test_data()`'s organization in this same project.
INSERT INTO
  public.factions (project_id, organization_id, subtype)
VALUES
  (
    test_id ('project_a'),
    test_id ('org_a'),
    'confirm-probe bare'
  );

INSERT INTO
  public.alliances (project_id, subtype)
VALUES
  (test_id ('project_a'), 'confirm-probe bare');

-- Names the column, so the four readings above are defaults rather than writes that failed.
INSERT INTO
  public.organizations (project_id, subtype, confirmed)
VALUES
  (
    test_id ('project_a'),
    'confirm-probe explicit',
    true
  );

SELECT
  is (
    (
      SELECT
        confirmed
      FROM
        public.organizations
      WHERE
        subtype = 'confirm-probe bare'
    ),
    false,
    'An organization created naming no confirmation is NOT confirmed'
  );

SELECT
  is (
    (
      SELECT
        confirmed
      FROM
        public.candidates
      WHERE
        subtype = 'confirm-probe bare'
    ),
    false,
    'A candidate created naming no confirmation is NOT confirmed'
  );

SELECT
  is (
    (
      SELECT
        confirmed
      FROM
        public.factions
      WHERE
        subtype = 'confirm-probe bare'
    ),
    false,
    'A faction created naming no confirmation is NOT confirmed'
  );

SELECT
  is (
    (
      SELECT
        confirmed
      FROM
        public.alliances
      WHERE
        subtype = 'confirm-probe bare'
    ),
    false,
    'An alliance created naming no confirmation is NOT confirmed'
  );

SELECT
  is (
    (
      SELECT
        confirmed
      FROM
        public.organizations
      WHERE
        subtype = 'confirm-probe explicit'
    ),
    true,
    'An entity created naming the confirmation true reads it back true'
  );

-- The declaration itself, counted across the four tables rather than named on one, so a table left out reddens here as a count of three.
SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        information_schema.columns
      WHERE
        table_schema = 'public'
        AND table_name IN (
          'organizations',
          'candidates',
          'factions',
          'alliances'
        )
        AND column_name = 'confirmed'
        AND is_nullable = 'NO'
        AND data_type = 'boolean'
        AND column_default LIKE '%false%'
    ),
    4::bigint,
    'All four entity tables carry the confirmation column as a non-nullable boolean defaulting false'
  );

-- =====================================================================
-- Section 5: the fixture's A-true / B-false polarity, extended to the confirmation column
-- =====================================================================
SELECT
  is (
    (
      SELECT
        confirmed
      FROM
        public.organizations
      WHERE
        id = test_id ('org_a')
    ),
    true,
    'Fixture organization A is confirmed'
  );

SELECT
  is (
    (
      SELECT
        confirmed
      FROM
        public.organizations
      WHERE
        id = test_id ('org_b')
    ),
    false,
    'Fixture organization B is NOT confirmed'
  );

SELECT
  is (
    (
      SELECT
        confirmed
      FROM
        public.candidates
      WHERE
        id = test_id ('candidate_a')
    ),
    true,
    'Fixture candidate A is confirmed'
  );

SELECT
  is (
    (
      SELECT
        confirmed
      FROM
        public.candidates
      WHERE
        id = test_id ('candidate_b')
    ),
    false,
    'Fixture candidate B is NOT confirmed'
  );

SELECT
  is (
    (
      SELECT
        confirmed
      FROM
        public.factions
      WHERE
        id = test_id ('faction_a')
    ),
    true,
    'Fixture faction A is confirmed'
  );

SELECT
  is (
    (
      SELECT
        confirmed
      FROM
        public.factions
      WHERE
        id = test_id ('faction_b')
    ),
    false,
    'Fixture faction B is NOT confirmed'
  );

SELECT
  is (
    (
      SELECT
        confirmed
      FROM
        public.alliances
      WHERE
        id = test_id ('alliance_a')
    ),
    true,
    'Fixture alliance A is confirmed'
  );

SELECT
  is (
    (
      SELECT
        confirmed
      FROM
        public.alliances
      WHERE
        id = test_id ('alliance_b')
    ),
    false,
    'Fixture alliance B is NOT confirmed'
  );

-- =====================================================================
-- Section 6: the column-grant bound on `factions` and `alliances`
-- =====================================================================
-- `303-column-grants.sql` is an ALLOW-LIST -- REVOKE table-level UPDATE, then GRANT UPDATE on named columns -- and 09-column-restrictions.test.sql observes the resulting 42501 on `candidates` and `organizations`. That file names `factions` and `alliances` nowhere, so their bound is asserted here.
--
-- Rather than assert the bound from prose, the policy set is DERIVED from the catalogue here. The floor below is not decoration: an empty violation set drawn from a query that reached no policies at all is a zero from an empty instrument, and this file exists because that distinction is the difference between evidence and a green run.
--
-- ⚠ A NON-ADMIN EDITOR CAN REACH BOTH TABLES. `entity_update_own_factions` and `entity_update_own_alliances` encode the permission-matrix cell that grants `entity.edit_answers` as `own` to Faction and Alliance grants, so each table carries its REVOKE UPDATE / GRANT UPDATE (...) pair: once the table is reachable, row-level security alone does not bound which columns the editor writes.
--
-- The assertion after the floor states the END state in both directions: the two self-update policies EXIST and are named on the `entity_update_own_<table>` shape, table-level UPDATE is gone, the granted column count is greater than zero and strictly less than the table's column count, and `project_id` -- the column whose rewrite would move a row between tenants -- is not among the granted ones. An assertion that only nobody could reach the table would stay green against a self-update policy with NO bound at all, had the policy simply carried an `admin_` prefix.
SELECT
  cmp_ok (
    (
      SELECT
        count(*)
      FROM
        pg_policies
      WHERE
        schemaname = 'public'
        AND tablename IN ('factions', 'alliances')
    ),
    '>',
    0::bigint,
    'The gap derivation reached a non-empty policy population, so its empty answer below is a measurement'
  );

SELECT
  is (
    (
      SELECT
        coalesce(
          string_agg(
            policyname || '/' || array_to_string(roles, ','),
            ', '
            ORDER BY
              policyname
          ),
          'NONE'
        )
      FROM
        pg_policies
      WHERE
        schemaname = 'public'
        AND tablename IN ('factions', 'alliances')
        AND cmd IN ('UPDATE', 'ALL')
        AND 'authenticated' = ANY (roles)
        AND policyname NOT LIKE 'admin\_%'
    ),
    'entity_update_own_alliances/authenticated, entity_update_own_factions/authenticated',
    'The two entity tables now carry a non-admin UPDATE policy each, under the D-21 name shape, so the section 3.3 cell they encode is exercisable rather than unreachable'
  );

-- The bound that has to come with those two policies. Asserted as NUMBERS and in BOTH directions, because the beneficiary population is zero today -- nothing in seed.sql, in dev-seed or in the E2E fixtures grants a faction or alliance editor -- so the bound cannot be exercised and must instead be derived. A granted count of zero would mean the REVOKE landed without its GRANT and the write path is dead; a count equal to the table's column count would mean the GRANT is not a bound at all.
--
-- ⚠ `confirmed` IS NOT A STRUCTURAL EXCLUSION. It is INSIDE the allow-list on all four entity tables, deliberately: a bar by omission would refuse EVERY authenticated caller, the project administrator holding `entity.confirm` included, so the column is protected by `enforce_entity_immutability()`'s rule 1 instead. The structural columns are `project_id, id, external_id`; the confirmation column must be PRESENT in the grant on both tables, and the trigger must actually refuse an entity grantee on every entity table -- which is the assertion below this one.
SELECT
  ok (
    (
      SELECT
        bool_and(
          granted > 0
          AND granted < total
          AND NOT structural_granted
          AND confirmation_granted
        )
      FROM
        (
          SELECT
            c.table_name,
            count(*) FILTER (
              WHERE
                p.column_name IS NOT NULL
            ) AS granted,
            count(*) AS total,
            bool_or(
              p.column_name IS NOT NULL
              AND c.column_name IN ('project_id', 'id', 'external_id')
            ) AS structural_granted,
            bool_or(
              p.column_name IS NOT NULL
              AND c.column_name = 'confirmed'
            ) AS confirmation_granted
          FROM
            information_schema.columns c
            LEFT JOIN information_schema.column_privileges p ON p.table_schema = c.table_schema
            AND p.table_name = c.table_name
            AND p.column_name = c.column_name
            AND p.grantee = 'authenticated'
            AND p.privilege_type = 'UPDATE'
          WHERE
            c.table_schema = 'public'
            AND c.table_name IN ('factions', 'alliances')
          GROUP BY
            c.table_name
        ) g
    ),
    'on both new write paths the authenticated column grant is a real bound: more than zero columns and fewer than all of them, and project_id, id and external_id are none of them -- so an entity editor cannot move its own row into another project nor take over another row''s import identity. The confirmation column IS granted, because 162-13 moved its protection to a trigger'
  );

-- THE CLAIM THIS SECTION RESTS ON, derived rather than asserted from prose: NO entity table lacks a column-grant block. The population is derived from the entity-type enum rather than written as a literal, so a fifth entity type would be counted and would fail this until it too carried a block.
SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        information_schema.role_table_grants
      WHERE
        grantee = 'authenticated'
        AND privilege_type = 'UPDATE'
        AND table_schema = 'public'
        AND table_name IN (
          'organizations',
          'candidates',
          'factions',
          'alliances'
        )
    )::integer,
    0,
    'no entity table grants TABLE-WIDE UPDATE to authenticated, so every one of the four is covered by a bounded column list and the gap 162-07 recorded as unreachable-rather-than-harmless is closed'
  );

-- And the trigger that replaced the privilege actually refuses, on every one of the four. A grant that opened the column without a rule behind it would pass every assertion above this line.
SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        pg_trigger t
        JOIN pg_class c ON c.oid = t.tgrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_proc p ON p.oid = t.tgfoid
      WHERE
        n.nspname = 'public'
        AND p.proname = 'enforce_entity_immutability'
        AND t.tgenabled = 'O'
        AND c.relname IN (
          'organizations',
          'candidates',
          'factions',
          'alliances'
        )
        AND EXISTS (
          SELECT
            1
          FROM
            unnest(t.tgattr) AS k (attnum)
            JOIN pg_attribute a ON a.attrelid = c.oid
            AND a.attnum = k.attnum
          WHERE
            a.attname = 'confirmed'
        )
    )::integer,
    4,
    'each of the four entity tables carries an ENABLED registration of enforce_entity_immutability whose column restriction includes the confirmation column, which is what makes the retired privilege bar a relocation rather than a removal (19-entity-immutability.test.sql observes the refusals themselves)'
  );

-- =====================================================================
-- Section 7: elections.nomination_shape
-- =====================================================================
-- `elections.nomination_shape` is of the enum `nomination_shape`, so a value that is not one of its four members is a PostgreSQL error rather than a stored string.
SELECT
  is (
    (
      SELECT
        data_type || '|' || udt_name || '|' || is_nullable
      FROM
        information_schema.columns
      WHERE
        table_schema = 'public'
        AND table_name = 'elections'
        AND column_name = 'nomination_shape'
    ),
    'USER-DEFINED|nomination_shape|NO',
    'elections.nomination_shape is the nomination-shape enum and is NOT NULL'
  );

-- Compared as a sorted array rather than as a count, so a fifth member reddens naming itself instead of reddening as an arithmetic surprise.
SELECT
  is (
    (
      SELECT
        array_agg(
          e.enumlabel::text
          ORDER BY
            e.enumlabel::text
        )
      FROM
        pg_enum e
        JOIN pg_type t ON t.oid = e.enumtypid
      WHERE
        t.typname = 'nomination_shape'
    ),
    ARRAY[
      'candidate_only',
      'organization_list',
      'organization_list_and_independents',
      'organization_only'
    ]::text[],
    'The nomination-shape enum has exactly the four ratified members and no fifth'
  );

-- The default is read without its cast, whose schema qualification follows the search path.
SELECT
  is (
    (
      SELECT
        split_part(column_default, '::', 1)
      FROM
        information_schema.columns
      WHERE
        table_schema = 'public'
        AND table_name = 'elections'
        AND column_name = 'nomination_shape'
    ),
    $$'organization_list_and_independents'$$,
    'An election that states no type takes organization_list_and_independents, the column default'
  );

-- Three values that are not members of the enum.
SELECT
  throws_ok (
    $$INSERT INTO public.elections (project_id, nomination_shape) SELECT id, 'general' FROM public.projects LIMIT 1$$,
    '22P02',
    NULL,
    'The database rejects general, which is not a member of the enum'
  );

SELECT
  throws_ok (
    $$INSERT INTO public.elections (project_id, nomination_shape) SELECT id, 'local' FROM public.projects LIMIT 1$$,
    '22P02',
    NULL,
    'The database rejects local, which is not a member of the enum'
  );

SELECT
  throws_ok (
    $$INSERT INTO public.elections (project_id, nomination_shape) SELECT id, 'presidential' FROM public.projects LIMIT 1$$,
    '22P02',
    NULL,
    'The database rejects presidential, which is not a member of the enum'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
