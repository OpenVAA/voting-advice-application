-- 74-own-nomination-not-placeholder.test.sql: an organization's own unconfirmed nomination is not a provisional parent
--
-- A provisional parent is a parent nomination a contestant created for its own nomination. An organization's editor who nominates the organization itself creates an unconfirmed organization nomination too, with its own account in `created_by`, and that row is the organization's real nomination, not a provisional parent. `private.nomination_is_provisional` answers false for it; `admin_pending_tasks` lists it as `unconfirmed` when it asks for nothing and only in its `requested-alliance` group when it asks for an alliance; and `admin_nomination_actions` refuses `delete` and `merge` on it as `not-found` and leaves it in place. A parent a candidate's editor created stays a provisional parent, which the same `delete` removes. Every assertion's description begins with `OWN: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 509-admin-nomination-review-rpcs.sql (private.nomination_is_provisional, admin_pending_tasks, admin_nomination_actions)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (14);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- The fixture id with this three-character suffix.
CREATE FUNCTION pg_temp.o (p_suffix text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $fn$
  SELECT format('abababab-0000-0000-0000-000000000%s', p_suffix)::uuid;
$fn$;

-- Runs one query answering a single jsonb value as admin_a, and returns to the owner.
CREATE FUNCTION pg_temp.as_admin (p_sql text) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_answer jsonb;
BEGIN
  PERFORM set_test_user ('authenticated', test_user_id ('admin_a'), '[]'::jsonb);
  EXECUTE p_sql INTO v_answer;
  PERFORM reset_role ();
  RETURN v_answer;
END;
$fn$;

-- One page of project A's queue as admin_a.
CREATE FUNCTION pg_temp.q (p_kind text, p_election uuid) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT pg_temp.as_admin (
    format(
      'SELECT public.admin_pending_tasks (%L::uuid, %L::text, %L::uuid, NULL, 0, 50)',
      public.test_id ('project_a'), p_kind, p_election
    )
  );
$fn$;

-- How many times a page lists the nomination: as a row of its own or as a group's member.
CREATE FUNCTION pg_temp.listed (p_page jsonb, p_id uuid) RETURNS integer LANGUAGE sql IMMUTABLE AS $fn$
  SELECT (
    SELECT count(*) FROM jsonb_array_elements(p_page -> 'rows') AS r WHERE r ->> 'nomination_id' = p_id::text
  )::integer + (
    SELECT count(*)
    FROM jsonb_array_elements(p_page -> 'rows') AS r
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(r -> 'members', '[]'::jsonb)) AS mm
    WHERE mm ->> 'nomination_id' = p_id::text
  )::integer;
$fn$;

-- Calls admin_nomination_actions on project A as admin_a with one action, and answers its outcome.
CREATE FUNCTION pg_temp.act (p_action jsonb) RETURNS text LANGUAGE sql AS $fn$
  SELECT pg_temp.as_admin (
    format('SELECT public.admin_nomination_actions (%L, %L::jsonb)', public.test_id ('project_a'), jsonb_build_array(p_action))
  ) -> 'results' -> 0 ->> 'outcome';
$fn$;

-- One single-nomination action at the nomination's version.
CREATE FUNCTION pg_temp.one (p_action text, p_id uuid) RETURNS jsonb LANGUAGE sql STABLE AS $fn$
  SELECT jsonb_build_object('action', p_action, 'id', p_id, 'version', to_jsonb(n.updated_at) #>> '{}')
  FROM public.nominations n
  WHERE n.id = p_id;
$fn$;

-- Two elections of project A over the fixture's constituency group.
INSERT INTO
  public.elections (id, project_id, name, nomination_shape)
VALUES
  (
    pg_temp.o ('e01'),
    test_id ('project_a'),
    '{"en": "Own Election One"}'::jsonb,
    'organization_list_and_independents'
  ),
  (
    pg_temp.o ('e02'),
    test_id ('project_a'),
    '{"en": "Own Election Two"}'::jsonb,
    'organization_list_and_independents'
  );

INSERT INTO
  public.election_constituency_groups (election_id, constituency_group_id)
VALUES
  (
    pg_temp.o ('e01'),
    test_id ('constituency_group_a')
  ),
  (
    pg_temp.o ('e02'),
    test_id ('constituency_group_a')
  );

-- A party a candidate's editor made for its own nomination, and a confirmed merge target.
INSERT INTO
  public.organizations (id, project_id, name, confirmed)
VALUES
  (
    pg_temp.o ('105'),
    test_id ('project_a'),
    '{"en": "Candidate Made Party"}'::jsonb,
    false
  ),
  (
    pg_temp.o ('107'),
    test_id ('project_a'),
    '{"en": "Merge Target"}'::jsonb,
    true
  );

-- 201 and 202: org_a's own nominations, made by its editor organization_a, the second asking for an alliance. 205: the provisional parent candidate_a2's editor made. 207: the merge target's nomination.
INSERT INTO
  public.nominations (
    id,
    project_id,
    organization_id,
    election_id,
    constituency_id,
    election_round,
    custom_data,
    confirmed,
    created_by
  )
VALUES
  (
    pg_temp.o ('201'),
    test_id ('project_a'),
    test_id ('org_a'),
    pg_temp.o ('e01'),
    test_id ('constituency_a'),
    1,
    NULL,
    false,
    test_user_id ('organization_a')
  ),
  (
    pg_temp.o ('202'),
    test_id ('project_a'),
    test_id ('org_a'),
    pg_temp.o ('e02'),
    test_id ('constituency_a'),
    1,
    '{"requestedParentOrganization": "Own Alliance"}'::jsonb,
    false,
    test_user_id ('organization_a')
  ),
  (
    pg_temp.o ('205'),
    test_id ('project_a'),
    pg_temp.o ('105'),
    pg_temp.o ('e01'),
    test_id ('constituency_a'),
    1,
    NULL,
    false,
    test_user_id ('candidate_a2')
  ),
  (
    pg_temp.o ('207'),
    test_id ('project_a'),
    pg_temp.o ('107'),
    pg_temp.o ('e01'),
    test_id ('constituency_a'),
    1,
    NULL,
    true,
    NULL
  );

-- The predicate.
SELECT
  ok (
    NOT private.nomination_is_provisional (
      (
        SELECT
          n
        FROM
          public.nominations n
        WHERE
          n.id = pg_temp.o ('201')
      )
    ),
    'OWN: an organization''s own unconfirmed nomination its editor made is not a provisional parent'
  );

SELECT
  ok (
    NOT private.nomination_is_provisional (
      (
        SELECT
          n
        FROM
          public.nominations n
        WHERE
          n.id = pg_temp.o ('202')
      )
    ),
    'OWN: an organization''s own nomination asking for an alliance is not a provisional parent'
  );

SELECT
  ok (
    private.nomination_is_provisional (
      (
        SELECT
          n
        FROM
          public.nominations n
        WHERE
          n.id = pg_temp.o ('205')
      )
    ),
    'OWN: a party nomination a candidate''s editor made is still a provisional parent'
  );

-- The queue.
SELECT
  is (
    pg_temp.listed (
      pg_temp.q ('provisional', NULL),
      pg_temp.o ('201')
    ),
    0,
    'OWN: the queue does not list the organization''s own nomination as a provisional parent'
  );

SELECT
  is (
    pg_temp.listed (
      pg_temp.q ('provisional', NULL),
      pg_temp.o ('202')
    ),
    0,
    'OWN: the queue does not list the organization''s own nomination asking for an alliance as a provisional parent'
  );

SELECT
  is (
    pg_temp.listed (
      pg_temp.q ('provisional', NULL),
      pg_temp.o ('205')
    ),
    1,
    'OWN: the queue lists the candidate-made party nomination as a provisional parent'
  );

SELECT
  is (
    pg_temp.listed (
      pg_temp.q ('unconfirmed', NULL),
      pg_temp.o ('201')
    ),
    1,
    'OWN: the queue lists the organization''s own nomination as unconfirmed'
  );

SELECT
  is (
    pg_temp.listed (
      pg_temp.q (NULL, pg_temp.o ('e02')),
      pg_temp.o ('202')
    ),
    1,
    'OWN: the queue lists the organization''s own nomination asking for an alliance once, in its requested-alliance group'
  );

-- The actions.
SELECT
  is (
    pg_temp.act (pg_temp.one ('delete', pg_temp.o ('201'))),
    'not-found',
    'OWN: delete refuses the organization''s own nomination as not-found'
  );

SELECT
  ok (
    EXISTS (
      SELECT
        1
      FROM
        public.nominations
      WHERE
        id = pg_temp.o ('201')
    ),
    'OWN: the organization''s own nomination stands after the refused delete'
  );

SELECT
  is (
    pg_temp.act (
      pg_temp.one ('merge', pg_temp.o ('201')) || jsonb_build_object('parent_entity_id', pg_temp.o ('107'))
    ),
    'not-found',
    'OWN: merge refuses the organization''s own nomination as not-found'
  );

SELECT
  is (
    pg_temp.act (pg_temp.one ('delete', pg_temp.o ('202'))),
    'not-found',
    'OWN: delete refuses the organization''s own nomination asking for an alliance as not-found'
  );

SELECT
  ok (
    EXISTS (
      SELECT
        1
      FROM
        public.nominations
      WHERE
        id = pg_temp.o ('202')
    ),
    'OWN: the organization''s own nomination asking for an alliance stands after the refused delete'
  );

SELECT
  is (
    pg_temp.act (pg_temp.one ('delete', pg_temp.o ('205'))),
    'done',
    'OWN: delete removes the candidate-made provisional parent'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
