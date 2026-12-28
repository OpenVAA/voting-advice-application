-- 72-admin-nomination-actions.test.sql: the administrator's resolutions and corrections of nominations
--
-- `admin_nomination_actions` answers one outcome per action and writes each action on its own: a refused row writes nothing and the rows beside it stand. A holder of `project.edit_entities` on the project calls it, and every action but the two name decisions needs `nomination.confirm` too: a project editor's `confirm` answers `forbidden` and its `approve-name` lands. A candidate and another project's admin are refused the whole call with 42501, and a malformed argument with 22023. `link` resolves the chosen party's nomination at each member's own contest, `create` makes the party confirmed and links to it, `accept` links to the one party whose normalised name matches or creates one, and refuses the row `ambiguous` when several match, and `reject` leaves the nomination parentless, refused `parent-required` where the election needs a parent. None of them confirms. `confirm`, `unconfirm` and `symbol` correct one nomination. `merge` and `delete` act on a provisional parent alone, through the gated `private.nomination_provisional_checked`; a parent an administrator created is never one. `approve-name` and `reject-name` decide a pending name request, an approval writing the names through update_entity_properties and recording `name.approve`. A stale version answers `changed`. Each landed row writes its audit rows, with ids or column names only, and the decided notices carry the call's batch id, the reason being only in the notice. Every assertion's description begins with `ACTIONS: `.
--
-- `updated_at` is the transaction's start time for every row written here, so a version that differs from it is a stale one.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 111-contestant-requests.sql (public.contestant_requests)
-- - 503-entity-rpcs.sql (private.parent_nomination_resolved)
-- - 503-entity-rpcs.sql (update_entity_properties)
-- - 507-admin-contestant-rpcs.sql (private.audit_record)
-- - 509-admin-nomination-review-rpcs.sql (admin_nomination_actions, its private helpers, admin_get_nomination_panel, private.nomination_is_provisional)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (102);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- The project editor of project A.
INSERT INTO
  auth.users (
    id,
    instance_id,
    email,
    encrypted_password,
    aud,
    role,
    email_confirmed_at,
    raw_user_meta_data,
    raw_app_meta_data,
    created_at,
    updated_at
  )
VALUES
  (
    'cccccccc-cccc-cccc-cccc-0000000000e1',
    '00000000-0000-0000-0000-000000000000',
    'project_editor_a@test.com',
    crypt ('testpass', gen_salt ('bf')),
    'authenticated',
    'authenticated',
    now(),
    '{}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  );

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    'cccccccc-cccc-cccc-cccc-0000000000e1',
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  );

-- A second constituency of election A, and an election of project A whose candidates need a parent.
INSERT INTO
  public.constituencies (id, project_id, name)
VALUES
  (
    'ffffffff-0000-0000-0000-0000000000c2',
    test_id ('project_a'),
    '{"en": "Constituency A2"}'::jsonb
  );

INSERT INTO
  public.constituency_group_constituencies (constituency_group_id, constituency_id)
VALUES
  (
    test_id ('constituency_group_a'),
    'ffffffff-0000-0000-0000-0000000000c2'
  );

INSERT INTO
  public.elections (id, project_id, name, nomination_shape)
VALUES
  (
    'ffffffff-0000-0000-0000-0000000000e2',
    test_id ('project_a'),
    '{"en": "List Election"}'::jsonb,
    'organization_list'
  );

INSERT INTO
  public.election_constituency_groups (election_id, constituency_group_id)
VALUES
  (
    'ffffffff-0000-0000-0000-0000000000e2',
    test_id ('constituency_group_a')
  );

-- Organizations: a link target with a nomination in constituency A only, two whose names share one key, one with a Finnish name to match, a requesting organization, and five whose nominations are provisional parents.
INSERT INTO
  public.organizations (id, project_id, name, confirmed)
VALUES
  (
    'ffffffff-0000-0000-0000-000000000101',
    test_id ('project_a'),
    '{"en": "Linked Party"}'::jsonb,
    true
  ),
  (
    'ffffffff-0000-0000-0000-000000000102',
    test_id ('project_a'),
    '{"en": "Twin Party"}'::jsonb,
    true
  ),
  (
    'ffffffff-0000-0000-0000-000000000103',
    test_id ('project_a'),
    '{"fi": "TWIN  party"}'::jsonb,
    true
  ),
  (
    'ffffffff-0000-0000-0000-000000000104',
    test_id ('project_a'),
    '{"en": "Match Party", "fi": "Osuma Puolue"}'::jsonb,
    true
  ),
  (
    'ffffffff-0000-0000-0000-000000000105',
    test_id ('project_a'),
    '{"en": "Placeholder One"}'::jsonb,
    false
  ),
  (
    'ffffffff-0000-0000-0000-000000000106',
    test_id ('project_a'),
    '{"en": "Placeholder Two"}'::jsonb,
    false
  ),
  (
    'ffffffff-0000-0000-0000-000000000107',
    test_id ('project_a'),
    '{"en": "Placeholder Three"}'::jsonb,
    false
  ),
  (
    'ffffffff-0000-0000-0000-000000000108',
    test_id ('project_a'),
    '{"en": "Placeholder Four"}'::jsonb,
    false
  ),
  (
    'ffffffff-0000-0000-0000-000000000109',
    test_id ('project_a'),
    '{"en": "Placeholder Five"}'::jsonb,
    false
  ),
  (
    'ffffffff-0000-0000-0000-000000000110',
    test_id ('project_a'),
    '{"en": "Requesting Organization"}'::jsonb,
    true
  );

INSERT INTO
  public.candidates (id, project_id, first_name, last_name, confirmed)
SELECT
  format(
    'ffffffff-0000-0000-0000-0000000003%s',
    lpad(i::text, 2, '0')
  )::uuid,
  test_id ('project_a'),
  'Candidate',
  format('Number %s', i),
  i IN (15, 16)
FROM
  generate_series(1, 17) AS i;

-- The parent nominations: the link target's in constituency A, and the five provisional parents, created by candidate_a2, which holds no privileged grant. The fifth stands in the list election.
INSERT INTO
  public.nominations (
    id,
    project_id,
    organization_id,
    election_id,
    constituency_id,
    election_round,
    confirmed,
    created_by
  )
VALUES
  (
    'ffffffff-0000-0000-0000-000000000201',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000101',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    true,
    NULL
  ),
  (
    'ffffffff-0000-0000-0000-000000000205',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000105',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    false,
    test_user_id ('candidate_a2')
  ),
  (
    'ffffffff-0000-0000-0000-000000000206',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000106',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    false,
    test_user_id ('candidate_a2')
  ),
  (
    'ffffffff-0000-0000-0000-000000000207',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000107',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    false,
    test_user_id ('candidate_a2')
  ),
  (
    'ffffffff-0000-0000-0000-000000000208',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000108',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    false,
    test_user_id ('candidate_a2')
  ),
  (
    'ffffffff-0000-0000-0000-000000000209',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000109',
    'ffffffff-0000-0000-0000-0000000000e2',
    test_id ('constituency_a'),
    1,
    false,
    test_user_id ('candidate_a2')
  );

-- The requesting organization asks for an alliance.
INSERT INTO
  public.nominations (
    id,
    project_id,
    organization_id,
    election_id,
    constituency_id,
    election_round,
    custom_data,
    confirmed
  )
VALUES
  (
    'ffffffff-0000-0000-0000-000000000404',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000110',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    '{"requestedParentOrganization": "New Alliance"}'::jsonb,
    false
  );

-- The candidates' nominations, nomination 4xx belonging to candidate 3xx. 01 and 02 ask for one new party in two constituencies of election A, 01 keeping another custom key. 03 is created a party, 05 matches a Finnish name, 06 matches nothing and 07 matches two parties. 08 is rejected, and 09 asks for a party in the list election, where a reject is impossible. 11 is a child of provisional parent 205 (merged), 12 candidate_a's child of provisional parent 207 (a duplicate merge), 13 a child of provisional parent 208 (deleted) and 14 a child of provisional parent 209 in the list election. 17 stands alone.
INSERT INTO
  public.nominations (
    id,
    project_id,
    candidate_id,
    election_id,
    constituency_id,
    election_round,
    parent_nomination_id,
    custom_data,
    confirmed
  )
VALUES
  (
    'ffffffff-0000-0000-0000-000000000401',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000301',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    NULL,
    '{"requestedParentOrganization": "E2E Uusi Puolue", "keep": "me"}'::jsonb,
    false
  ),
  (
    'ffffffff-0000-0000-0000-000000000402',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000302',
    test_id ('election_a'),
    'ffffffff-0000-0000-0000-0000000000c2',
    1,
    NULL,
    '{"requestedParentOrganization": "e2e uusi  puolue"}'::jsonb,
    false
  ),
  (
    'ffffffff-0000-0000-0000-000000000403',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000303',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    NULL,
    '{"requestedParentOrganization": "Brand New Party"}'::jsonb,
    false
  ),
  (
    'ffffffff-0000-0000-0000-000000000405',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000305',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    NULL,
    '{"requestedParentOrganization": "  osuma   PUOLUE "}'::jsonb,
    false
  ),
  (
    'ffffffff-0000-0000-0000-000000000406',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000306',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    NULL,
    '{"requestedParentOrganization": " Never  Seen Party"}'::jsonb,
    false
  ),
  (
    'ffffffff-0000-0000-0000-000000000407',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000307',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    NULL,
    '{"requestedParentOrganization": "twin party"}'::jsonb,
    false
  ),
  (
    'ffffffff-0000-0000-0000-000000000408',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000308',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    NULL,
    '{"requestedParentOrganization": "Reject Me"}'::jsonb,
    false
  ),
  (
    'ffffffff-0000-0000-0000-000000000409',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000309',
    'ffffffff-0000-0000-0000-0000000000e2',
    test_id ('constituency_a'),
    1,
    NULL,
    '{"requestedParentOrganization": "Required Party"}'::jsonb,
    false
  ),
  (
    'ffffffff-0000-0000-0000-000000000411',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000311',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    'ffffffff-0000-0000-0000-000000000205',
    NULL,
    false
  ),
  (
    'ffffffff-0000-0000-0000-000000000412',
    test_id ('project_a'),
    test_id ('candidate_a'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    'ffffffff-0000-0000-0000-000000000207',
    NULL,
    false
  ),
  (
    'ffffffff-0000-0000-0000-000000000413',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000313',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    'ffffffff-0000-0000-0000-000000000208',
    NULL,
    false
  ),
  (
    'ffffffff-0000-0000-0000-000000000414',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000314',
    'ffffffff-0000-0000-0000-0000000000e2',
    test_id ('constituency_a'),
    1,
    'ffffffff-0000-0000-0000-000000000209',
    NULL,
    false
  ),
  (
    'ffffffff-0000-0000-0000-000000000417',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000317',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    NULL,
    NULL,
    false
  );

-- Pending name requests of the two confirmed candidates 15 and 16.
INSERT INTO
  public.contestant_requests (
    id,
    project_id,
    candidate_id,
    kind,
    status,
    details
  )
VALUES
  (
    'ffffffff-0000-0000-0000-000000000515',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000315',
    'name',
    'pending',
    '{"first_name": "Renamed", "last_name": "Fifteen"}'::jsonb
  ),
  (
    'ffffffff-0000-0000-0000-000000000516',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000316',
    'name',
    'pending',
    '{"first_name": "Renamed", "last_name": "Sixteen"}'::jsonb
  );

-- Signs in one of the fixture's users, or the project editor as `editor`. Every grant is already in the table.
CREATE FUNCTION pg_temp.as_user (p_who text) RETURNS void LANGUAGE sql AS $fn$
  SELECT set_test_user (
    'authenticated',
    CASE WHEN p_who = 'editor' THEN 'cccccccc-cccc-cccc-cccc-0000000000e1'::uuid ELSE test_user_id (p_who) END,
    '[]'::jsonb
  );
$fn$;

-- Runs one query answering a single jsonb value as the named user, and returns to the owner.
CREATE FUNCTION pg_temp.run_as (p_who text, p_sql text) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_answer jsonb;
BEGIN
  PERFORM pg_temp.as_user (p_who);
  EXECUTE p_sql INTO v_answer;
  PERFORM reset_role ();
  RETURN v_answer;
END;
$fn$;

-- Calls admin_nomination_actions on project A as the named user.
CREATE FUNCTION pg_temp.act (p_who text, p_actions jsonb) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT pg_temp.run_as (
    p_who,
    format('SELECT public.admin_nomination_actions (%L, %L::jsonb)', public.test_id ('project_a'), p_actions)
  );
$fn$;

-- The fixture id with this three-digit suffix.
CREATE FUNCTION pg_temp.f (p_suffix text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $fn$
  SELECT format('ffffffff-0000-0000-0000-000000000%s', p_suffix)::uuid;
$fn$;

-- A nomination's version as the API sends it.
CREATE FUNCTION pg_temp.v (p_id uuid) RETURNS text LANGUAGE sql STABLE AS $fn$
  SELECT to_jsonb(n.updated_at) #>> '{}' FROM public.nominations n WHERE n.id = p_id;
$fn$;

-- A version no row holds.
CREATE FUNCTION pg_temp.stale () RETURNS text LANGUAGE sql IMMUTABLE AS $fn$
  SELECT '2000-01-01T00:00:00+00:00';
$fn$;

-- A members list of these nominations at their versions.
CREATE FUNCTION pg_temp.m (VARIADIC p_ids uuid[]) RETURNS jsonb LANGUAGE sql STABLE AS $fn$
  SELECT jsonb_agg(jsonb_build_object('id', i, 'version', pg_temp.v (i)) ORDER BY o)
  FROM unnest(p_ids) WITH ORDINALITY AS u (i, o);
$fn$;

-- One single-nomination action at the nomination's version.
CREATE FUNCTION pg_temp.one (p_action text, p_id uuid) RETURNS jsonb LANGUAGE sql STABLE AS $fn$
  SELECT jsonb_build_object('action', p_action, 'id', p_id, 'version', pg_temp.v (p_id));
$fn$;

-- The outcome of the action at this index.
CREATE FUNCTION pg_temp.outcome (p_answer jsonb, p_index integer) RETURNS text LANGUAGE sql IMMUTABLE AS $fn$
  SELECT p_answer -> 'results' -> p_index ->> 'outcome';
$fn$;

-- A nomination row as the owner reads it.
CREATE FUNCTION pg_temp.n (p_id uuid) RETURNS public.nominations LANGUAGE sql STABLE AS $fn$
  SELECT n.* FROM public.nominations n WHERE n.id = p_id;
$fn$;

-- The audit rows of one entity and action, as `fields` arrays.
CREATE FUNCTION pg_temp.audits (p_entity_id uuid, p_action text) RETURNS jsonb LANGUAGE sql STABLE AS $fn$
  SELECT COALESCE(jsonb_agg(to_jsonb(a.fields) ORDER BY a.created_at, a.id), '[]'::jsonb)
  FROM public.admin_audit_log a
  WHERE a.entity_id = p_entity_id AND a.action = p_action;
$fn$;

-- The decided parent notices of one nomination.
CREATE FUNCTION pg_temp.notices (p_nomination_id uuid) RETURNS SETOF public.contestant_requests LANGUAGE sql STABLE AS $fn$
  SELECT r.* FROM public.contestant_requests r WHERE r.nomination_id = p_nomination_id AND r.kind = 'parent' ORDER BY r.created_at, r.id;
$fn$;

-- Answers kept for later assertions.
CREATE TEMP TABLE reads (name text PRIMARY KEY, value jsonb);

GRANT ALL ON reads TO authenticated;

-- =====================================================================
-- Authority and shape
-- =====================================================================
SELECT
  is (
    pg_temp.outcome (
      pg_temp.act (
        'editor',
        jsonb_build_array(pg_temp.one ('confirm', pg_temp.f ('417')))
      ),
      0
    ),
    'forbidden',
    'ACTIONS: a project editor''s confirm answers forbidden, since it needs nomination.confirm'
  );

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.act ('candidate_a', %L)$$,
      jsonb_build_array(pg_temp.one ('confirm', pg_temp.f ('417')))
    ),
    '42501',
    NULL,
    'ACTIONS: a candidate is refused the whole call'
  );

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.act ('admin_b', %L)$$,
      jsonb_build_array(pg_temp.one ('confirm', pg_temp.f ('417')))
    ),
    '42501',
    NULL,
    'ACTIONS: another project''s admin is refused the whole call'
  );

SELECT
  is (
    (pg_temp.n (pg_temp.f ('417'))).confirmed,
    false,
    'ACTIONS: a refused action or call writes nothing'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.act ('admin_a', '{"action": "confirm"}')$$,
    '22023',
    NULL,
    'ACTIONS: an argument that is not an array is refused with 22023'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.act ('admin_a', '[]')$$,
    '22023',
    NULL,
    'ACTIONS: an empty array is refused with 22023'
  );

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.act ('admin_a', %L)$$,
      jsonb_build_array(pg_temp.one ('publish', pg_temp.f ('417')))
    ),
    '22023',
    NULL,
    'ACTIONS: an unknown action is refused with 22023'
  );

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.act ('admin_a', %L)$$,
      jsonb_build_array(
        jsonb_build_object(
          'action',
          'reject',
          'members',
          jsonb_build_array(jsonb_build_object('id', pg_temp.f ('408')))
        )
      )
    ),
    '22023',
    NULL,
    'ACTIONS: a member without a version is refused with 22023'
  );

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.act ('admin_a', %L)$$,
      jsonb_build_array(
        jsonb_build_object(
          'action',
          'reject',
          'members',
          pg_temp.m (pg_temp.f ('408')),
          'reason',
          repeat('x', 1001)
        )
      )
    ),
    '22023',
    NULL,
    'ACTIONS: a reason of 1001 characters is refused with 22023'
  );

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.act ('admin_a', %L)$$,
      jsonb_build_array(
        pg_temp.one ('symbol', test_id ('nomination_cand_a')) || jsonb_build_object('symbol', repeat('9', 51))
      )
    ),
    '22023',
    NULL,
    'ACTIONS: a symbol of 51 characters is refused with 22023'
  );

-- =====================================================================
-- A stale version answers `changed` for every action and writes nothing
-- =====================================================================
INSERT INTO
  reads
VALUES
  (
    'stale',
    pg_temp.act (
      'admin_a',
      jsonb_build_array(
        jsonb_build_object(
          'action',
          'link',
          'members',
          jsonb_build_array(
            jsonb_build_object(
              'id',
              pg_temp.f ('401'),
              'version',
              pg_temp.stale ()
            )
          ),
          'parent_entity_id',
          pg_temp.f ('101')
        ),
        jsonb_build_object(
          'action',
          'create',
          'members',
          jsonb_build_array(
            jsonb_build_object(
              'id',
              pg_temp.f ('403'),
              'version',
              pg_temp.stale ()
            )
          ),
          'entity',
          '{"name": {"en": "Stale Party"}}'::jsonb
        ),
        jsonb_build_object(
          'action',
          'accept',
          'members',
          jsonb_build_array(
            jsonb_build_object(
              'id',
              pg_temp.f ('406'),
              'version',
              pg_temp.stale ()
            )
          )
        ),
        jsonb_build_object(
          'action',
          'reject',
          'members',
          jsonb_build_array(
            jsonb_build_object(
              'id',
              pg_temp.f ('408'),
              'version',
              pg_temp.stale ()
            )
          )
        ),
        jsonb_build_object(
          'action',
          'confirm',
          'id',
          pg_temp.f ('417'),
          'version',
          pg_temp.stale ()
        ),
        jsonb_build_object(
          'action',
          'unconfirm',
          'id',
          test_id ('nomination_cand_a'),
          'version',
          pg_temp.stale ()
        ),
        jsonb_build_object(
          'action',
          'symbol',
          'id',
          pg_temp.f ('417'),
          'version',
          pg_temp.stale (),
          'symbol',
          '7'
        ),
        jsonb_build_object(
          'action',
          'merge',
          'id',
          pg_temp.f ('205'),
          'version',
          pg_temp.stale (),
          'parent_entity_id',
          test_id ('org_a')
        ),
        jsonb_build_object(
          'action',
          'delete',
          'id',
          pg_temp.f ('208'),
          'version',
          pg_temp.stale ()
        ),
        jsonb_build_object(
          'action',
          'approve-name',
          'request_id',
          pg_temp.f ('515'),
          'request_version',
          pg_temp.stale (),
          'entity_version',
          (
            SELECT
              to_jsonb(c.updated_at) #>> '{}'
            FROM
              public.candidates c
            WHERE
              c.id = pg_temp.f ('315')
          )
        ),
        jsonb_build_object(
          'action',
          'reject-name',
          'request_id',
          pg_temp.f ('516'),
          'request_version',
          pg_temp.stale ()
        )
      )
    )
  );

SELECT
  is (
    (
      SELECT
        array_agg(
          r ->> 'outcome'
          ORDER BY
            (r ->> 'index')::integer
        )
      FROM
        reads,
        jsonb_array_elements(value -> 'results') r
      WHERE
        name = 'stale'
    ),
    array_fill('changed'::text, ARRAY[11]),
    'ACTIONS: link, create, accept, reject, confirm, unconfirm, symbol, merge, delete, approve-name and reject-name on a stale version each answer changed'
  );

SELECT
  is (
    (
      SELECT
        value -> 'batch_id'
      FROM
        reads
      WHERE
        name = 'stale'
    ),
    'null'::jsonb,
    'ACTIONS: a call that lands no row answers a null batch id'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        project_id = test_id ('project_a')
        AND entity_id IS NOT NULL
    ),
    0,
    'ACTIONS: stale rows write no audit row'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.contestant_requests
      WHERE
        project_id = test_id ('project_a')
        AND status <> 'pending'
    ),
    0,
    'ACTIONS: stale rows write no notice and decide no request'
  );

SELECT
  ok (
    (pg_temp.n (pg_temp.f ('401'))).custom_data ? 'requestedParentOrganization'
    AND (pg_temp.n (pg_temp.f ('401'))).parent_nomination_id IS NULL
    AND NOT (pg_temp.n (pg_temp.f ('417'))).confirmed
    AND (pg_temp.n (test_id ('nomination_cand_a'))).confirmed
    AND (pg_temp.n (pg_temp.f ('205'))).id IS NOT NULL
    AND (pg_temp.n (pg_temp.f ('208'))).id IS NOT NULL,
    'ACTIONS: stale rows leave their nominations as they were'
  );

-- =====================================================================
-- Authority: the three admins of project A may call it
-- =====================================================================
SELECT
  lives_ok (
    format(
      $$SELECT pg_temp.act ('admin_a', %L)$$,
      jsonb_build_array(pg_temp.one ('confirm', pg_temp.f ('417')))
    ),
    'ACTIONS: a project admin may call it'
  );

SELECT
  lives_ok (
    format(
      $$SELECT pg_temp.act ('account_admin_a', %L)$$,
      jsonb_build_array(pg_temp.one ('confirm', pg_temp.f ('417')))
    ),
    'ACTIONS: an account admin may call it'
  );

SELECT
  lives_ok (
    format(
      $$SELECT pg_temp.act ('super_admin', %L)$$,
      jsonb_build_array(pg_temp.one ('confirm', pg_temp.f ('417')))
    ),
    'ACTIONS: a global admin may call it'
  );

SELECT
  is (
    (pg_temp.n (pg_temp.f ('417'))).confirmed,
    true,
    'ACTIONS: confirm confirms a nomination'
  );

SELECT
  is (
    pg_temp.audits (pg_temp.f ('317'), 'nomination.confirm'),
    jsonb_build_array(jsonb_build_array(pg_temp.f ('417'))),
    'ACTIONS: confirm records one nomination.confirm row naming the nomination; a repeated confirm records nothing'
  );

-- =====================================================================
-- link: a group across two constituencies
-- =====================================================================
INSERT INTO
  reads
VALUES
  (
    'link',
    pg_temp.act (
      'admin_a',
      jsonb_build_array(
        jsonb_build_object(
          'action',
          'link',
          'members',
          pg_temp.m (pg_temp.f ('401'), pg_temp.f ('402')),
          'parent_entity_id',
          pg_temp.f ('101')
        )
      )
    )
  );

INSERT INTO
  reads
VALUES
  (
    'link_parent',
    to_jsonb(
      (pg_temp.n (pg_temp.f ('402'))).parent_nomination_id
    )
  );

SELECT
  is (
    pg_temp.outcome (
      (
        SELECT
          value
        FROM
          reads
        WHERE
          name = 'link'
      ),
      0
    ),
    'done',
    'ACTIONS: link answers done'
  );

SELECT
  is (
    (
      SELECT
        value -> 'results' -> 0 -> 'parents_created'
      FROM
        reads
      WHERE
        name = 'link'
    ),
    '1'::jsonb,
    'ACTIONS: link creates the parent nomination missing from one constituency and counts it'
  );

SELECT
  is (
    (pg_temp.n (pg_temp.f ('401'))).parent_nomination_id,
    pg_temp.f ('201'),
    'ACTIONS: link points the member in constituency A at the party''s nomination there'
  );

SELECT
  ok (
    (pg_temp.n (pg_temp.f ('402'))).parent_nomination_id IS NOT NULL
    AND (
      pg_temp.n (
        (pg_temp.n (pg_temp.f ('402'))).parent_nomination_id
      )
    ).organization_id = pg_temp.f ('101')
    AND (
      pg_temp.n (
        (pg_temp.n (pg_temp.f ('402'))).parent_nomination_id
      )
    ).constituency_id = 'ffffffff-0000-0000-0000-0000000000c2',
    'ACTIONS: link points the member in constituency A2 at the party''s new nomination in A2'
  );

SELECT
  is (
    (pg_temp.n (pg_temp.f ('401'))).custom_data,
    '{"keep": "me"}'::jsonb,
    'ACTIONS: link clears the requested parent and keeps the other custom keys'
  );

SELECT
  ok (
    NOT (pg_temp.n (pg_temp.f ('401'))).confirmed
    AND NOT (pg_temp.n (pg_temp.f ('402'))).confirmed,
    'ACTIONS: link confirms nothing'
  );

SELECT
  ok (
    pg_temp.audits (pg_temp.f ('301'), 'nomination.parent') = jsonb_build_array(jsonb_build_array(pg_temp.f ('401')))
    AND pg_temp.audits (pg_temp.f ('302'), 'nomination.parent') = jsonb_build_array(jsonb_build_array(pg_temp.f ('402'))),
    'ACTIONS: link records one nomination.parent row per member, naming its nomination'
  );

SELECT
  is (
    (
      SELECT
        array_agg(
          COALESCE(r.details ->> 'created', 'false')
          ORDER BY
            r.nomination_id
        )
      FROM
        public.contestant_requests r
      WHERE
        r.nomination_id IN (pg_temp.f ('401'), pg_temp.f ('402'))
        AND r.status = 'approved'
        AND r.dismissed_at IS NULL
        AND r.batch_id = (
          SELECT
            (value ->> 'batch_id')::uuid
          FROM
            reads
          WHERE
            name = 'link'
        )
    ),
    ARRAY['false', 'false'],
    'ACTIONS: link records per member an undismissed approved notice, not marked created, with the call''s batch id'
  );

SELECT
  is (
    (
      SELECT
        r.details
      FROM
        pg_temp.notices (pg_temp.f ('401')) r
    ),
    jsonb_build_object(
      'requested',
      'E2E Uusi Puolue',
      'parent_entity_type',
      'organization',
      'parent_entity_id',
      pg_temp.f ('101')
    ),
    'ACTIONS: a linked notice names the request and the party'
  );

-- An admin-made parent is never a provisional parent.
SELECT
  is (
    (
      pg_temp.n (
        (pg_temp.n (pg_temp.f ('402'))).parent_nomination_id
      )
    ).created_by,
    test_user_id ('admin_a'),
    'ACTIONS: the parent nomination link creates carries the admin as its creator'
  );

SELECT
  is (
    private.nomination_is_provisional (
      pg_temp.n (
        (pg_temp.n (pg_temp.f ('402'))).parent_nomination_id
      )
    ),
    false,
    'ACTIONS: the parent nomination link creates is not a provisional parent'
  );

SELECT
  is (
    (
      SELECT
        x ->> 'parent_status'
      FROM
        jsonb_array_elements(
          pg_temp.run_as (
            'admin_a',
            format(
              'SELECT public.admin_get_nomination_panel (%L, %L, %L)',
              test_id ('project_a'),
              'candidate',
              pg_temp.f ('302')
            )
          )
        ) x
      WHERE
        x ->> 'id' = pg_temp.f ('402')::text
    ),
    'linked',
    'ACTIONS: the panel reads the member under an admin-made parent as linked'
  );

INSERT INTO
  reads
VALUES
  (
    'admin_parent',
    pg_temp.act (
      'admin_a',
      jsonb_build_array(
        pg_temp.one (
          'merge',
          (
            SELECT
              (value #>> '{}')::uuid
            FROM
              reads
            WHERE
              name = 'link_parent'
          )
        ) || jsonb_build_object('parent_entity_id', test_id ('org_a')),
        pg_temp.one (
          'delete',
          (
            SELECT
              (value #>> '{}')::uuid
            FROM
              reads
            WHERE
              name = 'link_parent'
          )
        )
      )
    )
  );

SELECT
  is (
    (
      SELECT
        pg_temp.outcome (value, 0) || ',' || pg_temp.outcome (value, 1)
      FROM
        reads
      WHERE
        name = 'admin_parent'
    ),
    'not-found,not-found',
    'ACTIONS: merge and delete answer not-found for an admin-made parent'
  );

SELECT
  ok (
    (
      pg_temp.n (
        (
          SELECT
            (value #>> '{}')::uuid
          FROM
            reads
          WHERE
            name = 'link_parent'
        )
      )
    ).id IS NOT NULL,
    'ACTIONS: the admin-made parent is still there'
  );

-- =====================================================================
-- The provisional check, called directly
-- =====================================================================
SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.run_as ('editor', %L)$$,
      format(
        'SELECT to_jsonb (private.nomination_provisional_checked (%L, %L))',
        test_id ('project_a'),
        pg_temp.f ('206')
      )
    ),
    '42501',
    NULL,
    'ACTIONS: nomination_provisional_checked refuses a project editor'
  );

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.run_as ('candidate_a2', %L)$$,
      format(
        'SELECT to_jsonb (private.nomination_provisional_checked (%L, %L))',
        test_id ('project_a'),
        pg_temp.f ('206')
      )
    ),
    '42501',
    NULL,
    'ACTIONS: nomination_provisional_checked refuses a candidate'
  );

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.run_as ('admin_b', %L)$$,
      format(
        'SELECT to_jsonb (private.nomination_provisional_checked (%L, %L))',
        test_id ('project_a'),
        pg_temp.f ('206')
      )
    ),
    '42501',
    NULL,
    'ACTIONS: nomination_provisional_checked refuses another project''s admin'
  );

SELECT
  is (
    pg_temp.run_as (
      'admin_a',
      format(
        'SELECT to_jsonb (private.nomination_provisional_checked (%L, %L))',
        test_id ('project_a'),
        pg_temp.f ('206')
      )
    ),
    'true'::jsonb,
    'ACTIONS: nomination_provisional_checked answers true for a provisional parent'
  );

SELECT
  is (
    pg_temp.run_as (
      'admin_a',
      format(
        'SELECT to_jsonb (private.nomination_provisional_checked (%L, %L))',
        test_id ('project_a'),
        (
          SELECT
            value #>> '{}'
          FROM
            reads
          WHERE
            name = 'link_parent'
        )
      )
    ),
    'false'::jsonb,
    'ACTIONS: nomination_provisional_checked answers false for an admin-made parent'
  );

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.run_as ('admin_a', %L)$$,
      format(
        'SELECT to_jsonb (private.nomination_provisional_checked (%L, %L))',
        test_id ('project_a'),
        test_id ('nomination_org_b')
      )
    ),
    'P0002',
    NULL,
    'ACTIONS: nomination_provisional_checked reads only the named project''s nominations'
  );

-- =====================================================================
-- create: a confirmed party, organization or alliance by the member's type
-- =====================================================================
INSERT INTO
  reads
VALUES
  (
    'create',
    pg_temp.act (
      'admin_a',
      jsonb_build_array(
        jsonb_build_object(
          'action',
          'create',
          'members',
          pg_temp.m (pg_temp.f ('403')),
          'entity',
          '{"name": {"en": "Brand New Party", "fi": "Upouusi Puolue"}, "short_name": {"en": "BNP"}, "color": {"normal": "#123456"}}'::jsonb
        ),
        jsonb_build_object(
          'action',
          'create',
          'members',
          pg_temp.m (pg_temp.f ('404')),
          'entity',
          '{"name": {"en": "New Alliance"}}'::jsonb
        )
      )
    )
  );

INSERT INTO
  reads
VALUES
  (
    'created_org',
    (
      SELECT
        value -> 'results' -> 0 -> 'created_entity_id'
      FROM
        reads
      WHERE
        name = 'create'
    )
  ),
  (
    'created_alliance',
    (
      SELECT
        value -> 'results' -> 1 -> 'created_entity_id'
      FROM
        reads
      WHERE
        name = 'create'
    )
  );

SELECT
  is (
    pg_temp.outcome (
      (
        SELECT
          value
        FROM
          reads
        WHERE
          name = 'create'
      ),
      0
    ) || ',' || pg_temp.outcome (
      (
        SELECT
          value
        FROM
          reads
        WHERE
          name = 'create'
      ),
      1
    ),
    'done,done',
    'ACTIONS: create answers done for a candidate''s and an organization''s request'
  );

SELECT
  ok (
    (
      SELECT
        o.confirmed
        AND o.name = '{"en": "Brand New Party", "fi": "Upouusi Puolue"}'::jsonb
        AND o.short_name = '{"en": "BNP"}'::jsonb
        AND o.color = '{"normal": "#123456"}'::jsonb
        AND o.project_id = test_id ('project_a')
      FROM
        public.organizations o
      WHERE
        o.id = (
          SELECT
            (value #>> '{}')::uuid
          FROM
            reads
          WHERE
            name = 'created_org'
        )
    ),
    'ACTIONS: create inserts a confirmed organization with the given name, short name and colour'
  );

SELECT
  ok (
    (
      SELECT
        value -> 'results' -> 0 ->> 'created_entity_type' = 'organization'
        AND value -> 'results' -> 1 ->> 'created_entity_type' = 'alliance'
        AND (
          value -> 'results' -> 0 ->> 'created_entity_version'
        )::timestamptz = (
          SELECT
            o.updated_at
          FROM
            public.organizations o
          WHERE
            o.id = (value -> 'results' -> 0 ->> 'created_entity_id')::uuid
        )
      FROM
        reads
      WHERE
        name = 'create'
    ),
    'ACTIONS: create answers the created entity''s type and version'
  );

SELECT
  is (
    (
      pg_temp.n (
        (pg_temp.n (pg_temp.f ('403'))).parent_nomination_id
      )
    ).organization_id,
    (
      SELECT
        (value #>> '{}')::uuid
      FROM
        reads
      WHERE
        name = 'created_org'
    ),
    'ACTIONS: create links the member to the created party''s nomination'
  );

SELECT
  ok (
    NOT (
      pg_temp.n (
        (pg_temp.n (pg_temp.f ('403'))).parent_nomination_id
      )
    ).confirmed
    AND NOT (pg_temp.n (pg_temp.f ('403'))).confirmed,
    'ACTIONS: create confirms neither the member nor the new parent nomination'
  );

SELECT
  is (
    pg_temp.audits (
      (
        SELECT
          (value #>> '{}')::uuid
        FROM
          reads
        WHERE
          name = 'created_org'
      ),
      'entity.create'
    ),
    '[["name", "short_name", "color", "confirmed"]]'::jsonb,
    'ACTIONS: create records entity.create on the party with the column names only'
  );

SELECT
  is (
    (
      SELECT
        r.status || ',' || COALESCE(r.details ->> 'created', 'false')
      FROM
        pg_temp.notices (pg_temp.f ('403')) r
    ),
    'approved,true',
    'ACTIONS: create records an approved notice marked created'
  );

SELECT
  ok (
    (
      SELECT
        a.confirmed
        AND a.name = '{"en": "New Alliance"}'::jsonb
      FROM
        public.alliances a
      WHERE
        a.id = (
          SELECT
            (value #>> '{}')::uuid
          FROM
            reads
          WHERE
            name = 'created_alliance'
        )
    )
    AND (
      pg_temp.n (
        (pg_temp.n (pg_temp.f ('404'))).parent_nomination_id
      )
    ).alliance_id = (
      SELECT
        (value #>> '{}')::uuid
      FROM
        reads
      WHERE
        name = 'created_alliance'
    ),
    'ACTIONS: an organization''s request creates a confirmed alliance and links to it'
  );

-- =====================================================================
-- accept: one match links, none creates, several refuse the row
-- =====================================================================
INSERT INTO
  reads
VALUES
  (
    'accept',
    pg_temp.act (
      'admin_a',
      jsonb_build_array(
        jsonb_build_object(
          'action',
          'accept',
          'members',
          pg_temp.m (pg_temp.f ('405'))
        ),
        jsonb_build_object(
          'action',
          'accept',
          'members',
          pg_temp.m (pg_temp.f ('406'))
        ),
        jsonb_build_object(
          'action',
          'accept',
          'members',
          pg_temp.m (pg_temp.f ('407'))
        )
      )
    )
  );

SELECT
  is (
    (
      SELECT
        pg_temp.outcome (value, 0) || ',' || pg_temp.outcome (value, 1) || ',' || pg_temp.outcome (value, 2)
      FROM
        reads
      WHERE
        name = 'accept'
    ),
    'done,done,ambiguous',
    'ACTIONS: accept answers done, done and ambiguous'
  );

SELECT
  is (
    (
      pg_temp.n (
        (pg_temp.n (pg_temp.f ('405'))).parent_nomination_id
      )
    ).organization_id,
    pg_temp.f ('104'),
    'ACTIONS: accept links to the one party whose name in another locale and casing matches'
  );

SELECT
  is (
    (
      SELECT
        r.status || ',' || COALESCE(r.details ->> 'created', 'false')
      FROM
        pg_temp.notices (pg_temp.f ('405')) r
    ),
    'approved,false',
    'ACTIONS: an accept that links records an approved notice not marked created'
  );

SELECT
  ok (
    (
      SELECT
        o.confirmed
        AND o.name = '{"en": "Never Seen Party"}'::jsonb
        AND o.short_name IS NULL
      FROM
        public.organizations o
      WHERE
        o.id = (
          SELECT
            (value -> 'results' -> 1 ->> 'created_entity_id')::uuid
          FROM
            reads
          WHERE
            name = 'accept'
        )
    )
    AND (
      pg_temp.n (
        (pg_temp.n (pg_temp.f ('406'))).parent_nomination_id
      )
    ).organization_id = (
      SELECT
        (value -> 'results' -> 1 ->> 'created_entity_id')::uuid
      FROM
        reads
      WHERE
        name = 'accept'
    ),
    'ACTIONS: an accept with no match creates a confirmed organization with only the default-locale name and links to it'
  );

SELECT
  is (
    (
      SELECT
        r.status || ',' || COALESCE(r.details ->> 'created', 'false')
      FROM
        pg_temp.notices (pg_temp.f ('406')) r
    ),
    'approved,true',
    'ACTIONS: an accept that creates records an approved notice marked created'
  );

SELECT
  ok (
    (pg_temp.n (pg_temp.f ('407'))).custom_data = '{"requestedParentOrganization": "twin party"}'::jsonb
    AND (pg_temp.n (pg_temp.f ('407'))).parent_nomination_id IS NULL
    AND pg_temp.audits (pg_temp.f ('307'), 'nomination.parent') = '[]'::jsonb
    AND NOT EXISTS (
      SELECT
        1
      FROM
        pg_temp.notices (pg_temp.f ('407'))
    ),
    'ACTIONS: an ambiguous accept writes nothing for its row'
  );

-- =====================================================================
-- reject, and the parent-required refusal beside a landed row
-- =====================================================================
SELECT
  lives_ok (
    format(
      $$INSERT INTO reads VALUES ('reject', pg_temp.act ('admin_a', %L))$$,
      jsonb_build_array(
        jsonb_build_object(
          'action',
          'reject',
          'members',
          pg_temp.m (pg_temp.f ('408')),
          'reason',
          'Not a registered party'
        ),
        jsonb_build_object(
          'action',
          'reject',
          'members',
          pg_temp.m (pg_temp.f ('409')),
          'reason',
          'Not a registered party'
        )
      )
    ),
    'ACTIONS: a two-row reject call with a refused row commits'
  );

SELECT
  is (
    (
      SELECT
        pg_temp.outcome (value, 0) || ',' || pg_temp.outcome (value, 1)
      FROM
        reads
      WHERE
        name = 'reject'
    ),
    'done,parent-required',
    'ACTIONS: reject answers done, and parent-required in an organization_list election'
  );

SELECT
  ok (
    NOT (pg_temp.n (pg_temp.f ('408'))).custom_data ? 'requestedParentOrganization'
    AND (pg_temp.n (pg_temp.f ('408'))).parent_nomination_id IS NULL
    AND NOT (pg_temp.n (pg_temp.f ('408'))).confirmed,
    'ACTIONS: reject clears the request and leaves the nomination parentless and unconfirmed'
  );

SELECT
  ok (
    (pg_temp.n (pg_temp.f ('409'))).custom_data = '{"requestedParentOrganization": "Required Party"}'::jsonb
    AND pg_temp.audits (pg_temp.f ('309'), 'nomination.parent') = '[]'::jsonb
    AND NOT EXISTS (
      SELECT
        1
      FROM
        pg_temp.notices (pg_temp.f ('409'))
    ),
    'ACTIONS: the parent-required row is left untouched'
  );

SELECT
  ok (
    (
      SELECT
        r.status = 'rejected'
        AND r.reason = 'Not a registered party'
        AND r.details = '{"requested": "Reject Me"}'::jsonb
        AND r.decided_by = test_user_id ('admin_a')
        AND r.batch_id = (
          SELECT
            (value ->> 'batch_id')::uuid
          FROM
            reads
          WHERE
            name = 'reject'
        )
      FROM
        pg_temp.notices (pg_temp.f ('408')) r
    ),
    'ACTIONS: reject records a rejected notice with the reason in its own column and the batch id'
  );

SELECT
  is (
    pg_temp.audits (pg_temp.f ('308'), 'nomination.parent'),
    jsonb_build_array(jsonb_build_array(pg_temp.f ('408'))),
    'ACTIONS: reject records one nomination.parent row naming the nomination'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log a
      WHERE
        a.project_id = test_id ('project_a')
        AND array_to_string(a.fields, ' ') LIKE '%registered%'
    ),
    0,
    'ACTIONS: no audit row carries the reason'
  );

-- =====================================================================
-- confirm and unconfirm
-- =====================================================================
SELECT
  is (
    pg_temp.outcome (
      pg_temp.act (
        'admin_a',
        jsonb_build_array(pg_temp.one ('confirm', pg_temp.f ('407')))
      ),
      0
    ),
    'failed',
    'ACTIONS: confirm on a nomination with a pending request answers failed'
  );

SELECT
  ok (
    NOT (pg_temp.n (pg_temp.f ('407'))).confirmed
    AND pg_temp.audits (pg_temp.f ('307'), 'nomination.confirm') = '[]'::jsonb,
    'ACTIONS: the refused confirm writes nothing'
  );

INSERT INTO
  reads
VALUES
  (
    'confirm',
    pg_temp.act (
      'admin_a',
      jsonb_build_array(pg_temp.one ('confirm', pg_temp.f ('408')))
    )
  );

SELECT
  ok (
    (pg_temp.n (pg_temp.f ('408'))).confirmed
    AND pg_temp.audits (pg_temp.f ('308'), 'nomination.confirm') = jsonb_build_array(jsonb_build_array(pg_temp.f ('408'))),
    'ACTIONS: confirm confirms a resolved nomination and records nomination.confirm'
  );

SELECT
  is (
    (
      SELECT
        value -> 'batch_id'
      FROM
        reads
      WHERE
        name = 'confirm'
    ),
    'null'::jsonb,
    'ACTIONS: a call that writes no notice answers a null batch id'
  );

SELECT
  is (
    pg_temp.outcome (
      pg_temp.act (
        'admin_a',
        jsonb_build_array(pg_temp.one ('unconfirm', pg_temp.f ('408')))
      ),
      0
    ),
    'done',
    'ACTIONS: unconfirm answers done'
  );

SELECT
  ok (
    NOT (pg_temp.n (pg_temp.f ('408'))).confirmed
    AND pg_temp.audits (pg_temp.f ('308'), 'nomination.unconfirm') = jsonb_build_array(jsonb_build_array(pg_temp.f ('408'))),
    'ACTIONS: unconfirm unconfirms and records nomination.unconfirm'
  );

-- =====================================================================
-- symbol
-- =====================================================================
INSERT INTO
  reads
VALUES
  (
    'symbol',
    pg_temp.act (
      'admin_a',
      jsonb_build_array(
        pg_temp.one ('symbol', test_id ('nomination_cand_a')) || jsonb_build_object('symbol', '  12 ')
      )
    )
  );

SELECT
  is (
    (pg_temp.n (test_id ('nomination_cand_a'))).election_symbol,
    '12',
    'ACTIONS: symbol writes the trimmed symbol'
  );

SELECT
  is (
    (pg_temp.n (test_id ('nomination_cand_a'))).confirmed,
    true,
    'ACTIONS: symbol keeps a confirmed nomination confirmed'
  );

SELECT
  is (
    pg_temp.audits (test_id ('candidate_a'), 'nomination.symbol'),
    jsonb_build_array(jsonb_build_array(test_id ('nomination_cand_a'))),
    'ACTIONS: symbol records nomination.symbol naming the nomination'
  );

SELECT
  is (
    (
      SELECT
        value -> 'batch_id'
      FROM
        reads
      WHERE
        name = 'symbol'
    ),
    'null'::jsonb,
    'ACTIONS: a symbol call answers a null batch id'
  );

SELECT
  is (
    pg_temp.outcome (
      pg_temp.act (
        'admin_a',
        jsonb_build_array(
          pg_temp.one ('symbol', test_id ('nomination_cand_a')) || jsonb_build_object('symbol', '')
        )
      ),
      0
    ),
    'done',
    'ACTIONS: a blank symbol answers done'
  );

SELECT
  is (
    (pg_temp.n (test_id ('nomination_cand_a'))).election_symbol,
    NULL,
    'ACTIONS: a blank symbol is stored as NULL'
  );

-- =====================================================================
-- Provisional parents: confirm, merge, delete
-- =====================================================================
SELECT
  is (
    pg_temp.outcome (
      pg_temp.act (
        'admin_a',
        jsonb_build_array(pg_temp.one ('confirm', pg_temp.f ('206')))
      ),
      0
    ),
    'done',
    'ACTIONS: confirm on a provisional parent answers done'
  );

SELECT
  ok (
    (pg_temp.n (pg_temp.f ('206'))).confirmed
    AND NOT EXISTS (
      SELECT
        1
      FROM
        public.contestant_requests r
      WHERE
        r.organization_id = pg_temp.f ('106')
    ),
    'ACTIONS: a confirmed provisional parent is a confirmed parent, and no notice is written'
  );

INSERT INTO
  reads
VALUES
  (
    'merge',
    pg_temp.act (
      'admin_a',
      jsonb_build_array(
        pg_temp.one ('merge', pg_temp.f ('205')) || jsonb_build_object('parent_entity_id', test_id ('org_a'))
      )
    )
  );

SELECT
  is (
    pg_temp.outcome (
      (
        SELECT
          value
        FROM
          reads
        WHERE
          name = 'merge'
      ),
      0
    ),
    'done',
    'ACTIONS: merge answers done for a real provisional parent'
  );

SELECT
  is (
    (pg_temp.n (pg_temp.f ('411'))).parent_nomination_id,
    test_id ('nomination_org_a'),
    'ACTIONS: merge repoints the child to the chosen party''s nomination at its contest'
  );

SELECT
  ok (
    (pg_temp.n (pg_temp.f ('205'))).id IS NULL,
    'ACTIONS: merge deletes the provisional parent'
  );

SELECT
  ok (
    pg_temp.audits (pg_temp.f ('105'), 'nomination.merge') = jsonb_build_array(jsonb_build_array(pg_temp.f ('205')))
    AND pg_temp.audits (pg_temp.f ('311'), 'nomination.parent') = jsonb_build_array(jsonb_build_array(pg_temp.f ('411'))),
    'ACTIONS: merge records nomination.merge on the provisional parent''s party and nomination.parent on the child'
  );

SELECT
  ok (
    NOT EXISTS (
      SELECT
        1
      FROM
        pg_temp.notices (pg_temp.f ('411'))
    )
    AND (
      SELECT
        value -> 'batch_id' = 'null'::jsonb
      FROM
        reads
      WHERE
        name = 'merge'
    ),
    'ACTIONS: merge writes no notice and answers a null batch id'
  );

SELECT
  is (
    pg_temp.outcome (
      pg_temp.act (
        'admin_a',
        jsonb_build_array(
          pg_temp.one ('merge', pg_temp.f ('207')) || jsonb_build_object('parent_entity_id', test_id ('org_a'))
        )
      ),
      0
    ),
    'duplicate',
    'ACTIONS: merge onto a party the child entity already stands under at that contest answers duplicate'
  );

SELECT
  ok (
    (pg_temp.n (pg_temp.f ('207'))).id IS NOT NULL
    AND (pg_temp.n (pg_temp.f ('412'))).parent_nomination_id = pg_temp.f ('207'),
    'ACTIONS: the duplicate merge writes nothing'
  );

INSERT INTO
  reads
VALUES
  (
    'delete',
    pg_temp.act (
      'admin_a',
      jsonb_build_array(
        pg_temp.one ('delete', pg_temp.f ('208')) || jsonb_build_object('reason', 'Party not standing')
      )
    )
  );

SELECT
  is (
    pg_temp.outcome (
      (
        SELECT
          value
        FROM
          reads
        WHERE
          name = 'delete'
      ),
      0
    ),
    'done',
    'ACTIONS: delete answers done for a real provisional parent'
  );

SELECT
  ok (
    (pg_temp.n (pg_temp.f ('208'))).id IS NULL
    AND (pg_temp.n (pg_temp.f ('413'))).parent_nomination_id IS NULL
    AND NOT (pg_temp.n (pg_temp.f ('413'))).confirmed,
    'ACTIONS: delete removes the provisional parent and leaves its child parentless and unconfirmed'
  );

SELECT
  ok (
    (
      SELECT
        r.status = 'removed'
        AND NOT r.details ? 'outcome'
        AND r.details ->> 'parent_entity_id' = pg_temp.f ('108')::text
        AND r.reason = 'Party not standing'
        AND r.batch_id = (
          SELECT
            (value ->> 'batch_id')::uuid
          FROM
            reads
          WHERE
            name = 'delete'
        )
      FROM
        pg_temp.notices (pg_temp.f ('413')) r
    ),
    'ACTIONS: delete records a removed notice for the child with the reason and the batch id'
  );

SELECT
  ok (
    pg_temp.audits (pg_temp.f ('108'), 'nomination.delete') = jsonb_build_array(jsonb_build_array(pg_temp.f ('208')))
    AND pg_temp.audits (pg_temp.f ('313'), 'nomination.parent') = jsonb_build_array(jsonb_build_array(pg_temp.f ('413'))),
    'ACTIONS: delete records nomination.delete, and nomination.parent on the child'
  );

SELECT
  is (
    pg_temp.outcome (
      pg_temp.act (
        'admin_a',
        jsonb_build_array(pg_temp.one ('delete', pg_temp.f ('209')))
      ),
      0
    ),
    'parent-required',
    'ACTIONS: delete of a provisional parent whose child needs a parent answers parent-required'
  );

SELECT
  ok (
    (pg_temp.n (pg_temp.f ('209'))).id IS NOT NULL
    AND (pg_temp.n (pg_temp.f ('414'))).parent_nomination_id = pg_temp.f ('209'),
    'ACTIONS: the parent-required delete writes nothing'
  );

-- =====================================================================
-- Name requests
-- =====================================================================
SELECT
  is (
    pg_temp.outcome (
      pg_temp.act (
        'admin_a',
        jsonb_build_array(
          jsonb_build_object(
            'action',
            'approve-name',
            'request_id',
            pg_temp.f ('515'),
            'request_version',
            (
              SELECT
                to_jsonb(r.updated_at) #>> '{}'
              FROM
                public.contestant_requests r
              WHERE
                r.id = pg_temp.f ('515')
            ),
            'entity_version',
            pg_temp.stale ()
          )
        )
      ),
      0
    ),
    'changed',
    'ACTIONS: approve-name on a stale entity version answers changed'
  );

SELECT
  ok (
    (
      SELECT
        r.status = 'pending'
      FROM
        public.contestant_requests r
      WHERE
        r.id = pg_temp.f ('515')
    )
    AND (
      SELECT
        c.first_name = 'Candidate'
      FROM
        public.candidates c
      WHERE
        c.id = pg_temp.f ('315')
    ),
    'ACTIONS: the stale approve-name leaves the request pending and the names as they were'
  );

INSERT INTO
  reads
VALUES
  (
    'approve',
    pg_temp.act (
      'admin_a',
      jsonb_build_array(
        jsonb_build_object(
          'action',
          'approve-name',
          'request_id',
          pg_temp.f ('515'),
          'request_version',
          (
            SELECT
              to_jsonb(r.updated_at) #>> '{}'
            FROM
              public.contestant_requests r
            WHERE
              r.id = pg_temp.f ('515')
          ),
          'entity_version',
          (
            SELECT
              to_jsonb(c.updated_at) #>> '{}'
            FROM
              public.candidates c
            WHERE
              c.id = pg_temp.f ('315')
          )
        ),
        jsonb_build_object(
          'action',
          'reject-name',
          'request_id',
          pg_temp.f ('516'),
          'request_version',
          (
            SELECT
              to_jsonb(r.updated_at) #>> '{}'
            FROM
              public.contestant_requests r
            WHERE
              r.id = pg_temp.f ('516')
          ),
          'reason',
          'Use the registered name'
        )
      )
    )
  );

SELECT
  is (
    (
      SELECT
        pg_temp.outcome (value, 0) || ',' || pg_temp.outcome (value, 1)
      FROM
        reads
      WHERE
        name = 'approve'
    ),
    'done,done',
    'ACTIONS: approve-name and reject-name answer done'
  );

SELECT
  ok (
    (
      SELECT
        c.first_name = 'Renamed'
        AND c.last_name = 'Fifteen'
      FROM
        public.candidates c
      WHERE
        c.id = pg_temp.f ('315')
    ),
    'ACTIONS: approve-name writes the requested names'
  );

SELECT
  ok (
    (
      SELECT
        r.status = 'approved'
        AND r.decided_by = test_user_id ('admin_a')
        AND r.dismissed_at IS NULL
        AND r.batch_id = (
          SELECT
            (value ->> 'batch_id')::uuid
          FROM
            reads
          WHERE
            name = 'approve'
        )
      FROM
        public.contestant_requests r
      WHERE
        r.id = pg_temp.f ('515')
    ),
    'ACTIONS: approve-name marks the request approved and undismissed, with the decider and the batch id'
  );

SELECT
  is (
    pg_temp.audits (pg_temp.f ('315'), 'entity.update'),
    '[["first_name", "last_name"]]'::jsonb,
    'ACTIONS: approve-name records entity.update with the column names'
  );

SELECT
  is (
    pg_temp.audits (pg_temp.f ('315'), 'name.approve'),
    '[[]]'::jsonb,
    'ACTIONS: approve-name records name.approve with no fields'
  );

SELECT
  ok (
    (
      SELECT
        r.status = 'rejected'
        AND r.reason = 'Use the registered name'
        AND r.decided_by = test_user_id ('admin_a')
      FROM
        public.contestant_requests r
      WHERE
        r.id = pg_temp.f ('516')
    )
    AND (
      SELECT
        c.last_name = 'Number 16'
      FROM
        public.candidates c
      WHERE
        c.id = pg_temp.f ('316')
    ),
    'ACTIONS: reject-name marks the request rejected with the reason and leaves the names'
  );

SELECT
  is (
    pg_temp.audits (pg_temp.f ('316'), 'name.reject'),
    '[[]]'::jsonb,
    'ACTIONS: reject-name records name.reject with no fields'
  );

SELECT
  is (
    pg_temp.outcome (
      pg_temp.act (
        'admin_a',
        jsonb_build_array(
          jsonb_build_object(
            'action',
            'reject-name',
            'request_id',
            pg_temp.f ('516'),
            'request_version',
            (
              SELECT
                to_jsonb(r.updated_at) #>> '{}'
              FROM
                public.contestant_requests r
              WHERE
                r.id = pg_temp.f ('516')
            )
          )
        )
      ),
      0
    ),
    'not-found',
    'ACTIONS: a decided name request answers not-found'
  );

-- A project editor, who holds project.edit_entities and not nomination.confirm, decides a name request.
INSERT INTO
  public.contestant_requests (
    id,
    project_id,
    candidate_id,
    kind,
    status,
    details
  )
VALUES
  (
    'ffffffff-0000-0000-0000-000000000517',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000315',
    'name',
    'pending',
    '{"first_name": "Editor", "last_name": "Approved"}'::jsonb
  );

SELECT
  is (
    pg_temp.outcome (
      pg_temp.act (
        'editor',
        jsonb_build_array(
          jsonb_build_object(
            'action',
            'approve-name',
            'request_id',
            pg_temp.f ('517'),
            'request_version',
            (
              SELECT
                to_jsonb(r.updated_at) #>> '{}'
              FROM
                public.contestant_requests r
              WHERE
                r.id = pg_temp.f ('517')
            ),
            'entity_version',
            (
              SELECT
                to_jsonb(c.updated_at) #>> '{}'
              FROM
                public.candidates c
              WHERE
                c.id = pg_temp.f ('315')
            )
          )
        )
      ),
      0
    ),
    'done',
    'ACTIONS: a project editor''s approve-name answers done'
  );

SELECT
  ok (
    (
      SELECT
        c.first_name = 'Editor'
        AND c.last_name = 'Approved'
      FROM
        public.candidates c
      WHERE
        c.id = pg_temp.f ('315')
    )
    AND (
      SELECT
        r.status = 'approved'
        AND r.decided_by = 'cccccccc-cccc-cccc-cccc-0000000000e1'::uuid
      FROM
        public.contestant_requests r
      WHERE
        r.id = pg_temp.f ('517')
    )
    AND pg_temp.audits (pg_temp.f ('315'), 'name.approve') = '[[], []]'::jsonb,
    'ACTIONS: the project editor''s approval writes the names, marks the request approved by the editor and records name.approve'
  );

-- =====================================================================
-- The contestant limit
-- =====================================================================
INSERT INTO
  public.nominations (
    id,
    project_id,
    candidate_id,
    election_id,
    constituency_id,
    election_round,
    custom_data
  )
VALUES
  (
    pg_temp.f ('410'),
    test_id ('project_a'),
    pg_temp.f ('310'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    '{"requestedParentOrganization": "One Party Too Many"}'
  );

UPDATE public.app_settings
SET
  settings = settings || '{"contestantApp": {"servedEntityTypes": {"organization": {"registrationModes": []}}}}'
WHERE
  project_id = test_id ('project_a');

INSERT INTO
  private.project_entitlements (project_id, plan_key, plan_name, limits)
VALUES
  (
    test_id ('project_a'),
    'full',
    'Full',
    jsonb_build_object(
      'contestants',
      private.contestants_held (test_id ('project_a'))
    )
  );

SELECT
  is (
    pg_temp.outcome (
      pg_temp.act (
        'admin_a',
        jsonb_build_array(
          jsonb_build_object(
            'action',
            'accept',
            'members',
            pg_temp.m (pg_temp.f ('410'))
          )
        )
      ),
      0
    ),
    'contestant-limit',
    'ACTIONS: an accept that would create a party past the contestant limit answers contestant-limit'
  );

SELECT
  ok (
    NOT EXISTS (
      SELECT
        1
      FROM
        public.organizations o
      WHERE
        o.name::text LIKE '%One Party Too Many%'
    ),
    'ACTIONS: and creates none'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
