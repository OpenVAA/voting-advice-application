-- 73-admin-pending-tasks.test.sql: the administrators' queue of pending tasks and the claim of decided notices for mailing
--
-- `admin_pending_tasks` answers every holder of `project.edit_entities` on the project one page of its pending tasks, oldest first: requested parties and requested alliances grouped per election and requested-name key, with the members, `parent_required` and what an accept would do (link to the one matching party, create one, or ambiguous); provisional parent nominations a contestant created, each with its party's own confirmation; unconfirmed nominations that ask for no parent, an administrator's parent nomination among them; and pending name-change requests. Only nominations of an election's current round are listed. `may_resolve_nominations` is true for the project's, the account's and the global administrator and false for a project editor, and `may_resolve_names` true for all four; everyone else reads NULL. The kind, election and search filters narrow the rows and the total, and the page size is clamped to 1..50. `admin_request_notice_claim`, for the service role alone, marks the decided, unmailed notices of one batch that the actor decided as mailed and returns them per contestant, deduplicated, with the editors' real addresses and stored locales as stored, for at most the contestants a call asks for, answering how many remain; a second claim returns nothing. Every assertion's description begins with `QUEUE: `.
--
-- `created_at` is set explicitly on every listed row, because every row written in one transaction has the same `now()`.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 111-contestant-requests.sql (public.contestant_requests, private.requested_name_key)
-- - 508-admin-contestant-service-rpcs.sql (admin_request_notice_claim)
-- - 509-admin-nomination-review-rpcs.sql (admin_pending_tasks, admin_nomination_actions, private.nomination_is_provisional)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (94);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- The fixture id with this three-character suffix.
CREATE FUNCTION pg_temp.e (p_suffix text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $fn$
  SELECT format('eeeeeeee-0000-0000-0000-000000000%s', p_suffix)::uuid;
$fn$;

-- The project editor of project A, and the editor accounts of candidates 320, 319 and 321: one with a stored locale, one whose stored locale is malformed and one on the placeholder address domain.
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
  ),
  (
    pg_temp.e ('a01'),
    '00000000-0000-0000-0000-000000000000',
    'claimant@test.com',
    crypt ('testpass', gen_salt ('bf')),
    'authenticated',
    'authenticated',
    now(),
    '{"preferred_locale": "fi"}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  ),
  (
    pg_temp.e ('a02'),
    '00000000-0000-0000-0000-000000000000',
    'claimant-other@test.com',
    crypt ('testpass', gen_salt ('bf')),
    'authenticated',
    'authenticated',
    now(),
    '{"preferred_locale": "<b>fi</b>"}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  ),
  (
    pg_temp.e ('a03'),
    '00000000-0000-0000-0000-000000000000',
    'hidden-identifier@bank-auth.placeholder',
    crypt ('testpass', gen_salt ('bf')),
    'authenticated',
    'authenticated',
    now(),
    '{"preferred_locale": "sv"}'::jsonb,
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

-- A second constituency of the fixture's constituency group, a second election and a list election.
INSERT INTO
  public.constituencies (id, project_id, name)
VALUES
  (
    pg_temp.e ('c02'),
    test_id ('project_a'),
    '{"en": "Constituency A2"}'::jsonb
  );

INSERT INTO
  public.constituency_group_constituencies (constituency_group_id, constituency_id)
VALUES
  (
    test_id ('constituency_group_a'),
    pg_temp.e ('c02')
  );

INSERT INTO
  public.elections (id, project_id, name, nomination_shape)
VALUES
  (
    pg_temp.e ('e02'),
    test_id ('project_a'),
    '{"en": "Election Two"}'::jsonb,
    'organization_list_and_independents'
  ),
  (
    pg_temp.e ('e03'),
    test_id ('project_a'),
    '{"en": "List Election"}'::jsonb,
    'organization_list'
  );

INSERT INTO
  public.election_constituency_groups (election_id, constituency_group_id)
VALUES
  (
    pg_temp.e ('e02'),
    test_id ('constituency_group_a')
  ),
  (
    pg_temp.e ('e03'),
    test_id ('constituency_group_a')
  );

-- Organizations: a provisional parent's party, an administrator's party, a link target and an organization that asks for an alliance.
INSERT INTO
  public.organizations (id, project_id, name, confirmed)
VALUES
  (
    pg_temp.e ('105'),
    test_id ('project_a'),
    '{"en": "Placeholder Party"}'::jsonb,
    false
  ),
  (
    pg_temp.e ('106'),
    test_id ('project_a'),
    '{"en": "Admin Made Party"}'::jsonb,
    true
  ),
  (
    pg_temp.e ('107'),
    test_id ('project_a'),
    '{"en": "Link Target"}'::jsonb,
    true
  ),
  (
    pg_temp.e ('110'),
    test_id ('project_a'),
    '{"en": "Requesting Organization"}'::jsonb,
    true
  );

-- Candidates 3xx; 302, 307, 312 and 320 carry names the search finds.
INSERT INTO
  public.candidates (id, project_id, first_name, last_name, confirmed)
SELECT
  pg_temp.e (format('3%s', lpad(i::text, 2, '0'))),
  test_id ('project_a'),
  'Cand',
  CASE i
    WHEN 2 THEN 'Memberlast'
    WHEN 7 THEN 'Searchable'
    WHEN 12 THEN 'Twelve'
    WHEN 20 THEN 'Claimant'
    ELSE format('Number %s', i)
  END,
  i = 12
FROM
  generate_series(1, 21) AS i;

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    pg_temp.e ('a01'),
    'entity',
    'candidate',
    pg_temp.e ('320'),
    'editor'
  ),
  (
    pg_temp.e ('a02'),
    'entity',
    'candidate',
    pg_temp.e ('319'),
    'editor'
  ),
  (
    pg_temp.e ('a03'),
    'entity',
    'candidate',
    pg_temp.e ('321'),
    'editor'
  );

-- Parent nominations: the provisional parent 205 created by candidate_a2, which holds no privileged grant; 206 created by admin_a; and 404, the organization's nomination asking for an alliance.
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
    created_by,
    created_at
  )
VALUES
  (
    pg_temp.e ('205'),
    test_id ('project_a'),
    pg_temp.e ('105'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    NULL,
    false,
    test_user_id ('candidate_a2'),
    now() - interval '11 days'
  ),
  (
    pg_temp.e ('206'),
    test_id ('project_a'),
    pg_temp.e ('106'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    NULL,
    false,
    test_user_id ('admin_a'),
    now() - interval '12 days'
  ),
  (
    pg_temp.e ('404'),
    test_id ('project_a'),
    pg_temp.e ('110'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    '{"requestedParentOrganization": "Uusi Liitto"}'::jsonb,
    false,
    NULL,
    now() - interval '7 days'
  );

-- Candidate nominations, 4xx belonging to candidate 3xx. 401-403 ask for one party in election A under three spellings, 402 in the second constituency; 405 asks for it in election two, 406 in the list election; 407 is unconfirmed and asks for nothing, 408 is confirmed, 409 asks for another party, 410 stands in a round that is not the current one, 411 is the provisional parent's child, 412 is confirmed, 420 and 421 are the two nominations of candidate 320 that ask for one party, and 422 and 423 ask for it too, for candidates 321 and 319.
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
    election_symbol,
    confirmed,
    created_at
  )
VALUES
  (
    pg_temp.e ('401'),
    test_id ('project_a'),
    pg_temp.e ('301'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    NULL,
    '{"requestedParentOrganization": "Uusi  Puolue"}'::jsonb,
    NULL,
    false,
    now() - interval '10 days'
  ),
  (
    pg_temp.e ('402'),
    test_id ('project_a'),
    pg_temp.e ('302'),
    test_id ('election_a'),
    pg_temp.e ('c02'),
    1,
    NULL,
    '{"requestedParentOrganization": "uusi puolue"}'::jsonb,
    NULL,
    false,
    now() - interval '9 days'
  ),
  (
    pg_temp.e ('403'),
    test_id ('project_a'),
    pg_temp.e ('303'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    NULL,
    '{"requestedParentOrganization": " Uusi Puolue"}'::jsonb,
    NULL,
    false,
    now() - interval '8 days'
  ),
  (
    pg_temp.e ('405'),
    test_id ('project_a'),
    pg_temp.e ('305'),
    pg_temp.e ('e02'),
    test_id ('constituency_a'),
    1,
    NULL,
    '{"requestedParentOrganization": "Uusi Puolue"}'::jsonb,
    NULL,
    false,
    now() - interval '6 days'
  ),
  (
    pg_temp.e ('406'),
    test_id ('project_a'),
    pg_temp.e ('306'),
    pg_temp.e ('e03'),
    test_id ('constituency_a'),
    1,
    NULL,
    '{"requestedParentOrganization": "Pakollinen Puolue"}'::jsonb,
    NULL,
    false,
    now() - interval '5 days'
  ),
  (
    pg_temp.e ('407'),
    test_id ('project_a'),
    pg_temp.e ('307'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    NULL,
    NULL,
    '7',
    false,
    now() - interval '4 days'
  ),
  (
    pg_temp.e ('408'),
    test_id ('project_a'),
    pg_temp.e ('308'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    NULL,
    NULL,
    NULL,
    true,
    now() - interval '4 days'
  ),
  (
    pg_temp.e ('409'),
    test_id ('project_a'),
    pg_temp.e ('309'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    NULL,
    '{"requestedParentOrganization": "Toinen Puolue"}'::jsonb,
    NULL,
    false,
    now() - interval '3 days'
  ),
  (
    pg_temp.e ('410'),
    test_id ('project_a'),
    pg_temp.e ('310'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    2,
    NULL,
    NULL,
    NULL,
    false,
    now() - interval '3 days'
  ),
  (
    pg_temp.e ('411'),
    test_id ('project_a'),
    pg_temp.e ('311'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    pg_temp.e ('205'),
    NULL,
    NULL,
    false,
    now() - interval '2 days'
  ),
  (
    pg_temp.e ('412'),
    test_id ('project_a'),
    pg_temp.e ('312'),
    pg_temp.e ('e02'),
    test_id ('constituency_a'),
    1,
    NULL,
    NULL,
    NULL,
    true,
    now() - interval '2 days'
  ),
  (
    pg_temp.e ('420'),
    test_id ('project_a'),
    pg_temp.e ('320'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    NULL,
    '{"requestedParentOrganization": "Hylätty Puolue"}'::jsonb,
    NULL,
    false,
    now() - interval '1 day'
  ),
  (
    pg_temp.e ('421'),
    test_id ('project_a'),
    pg_temp.e ('320'),
    pg_temp.e ('e02'),
    test_id ('constituency_a'),
    1,
    NULL,
    '{"requestedParentOrganization": "Hylätty Puolue"}'::jsonb,
    NULL,
    false,
    now() - interval '1 day' + interval '1 minute'
  ),
  (
    pg_temp.e ('422'),
    test_id ('project_a'),
    pg_temp.e ('321'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    NULL,
    '{"requestedParentOrganization": "Hylätty Puolue"}'::jsonb,
    NULL,
    false,
    now() - interval '1 day' + interval '2 minutes'
  ),
  (
    pg_temp.e ('423'),
    test_id ('project_a'),
    pg_temp.e ('319'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    NULL,
    '{"requestedParentOrganization": "Hylätty Puolue"}'::jsonb,
    NULL,
    false,
    now() - interval '1 day' + interval '3 minutes'
  );

-- The pending name request of the confirmed candidate 312.
INSERT INTO
  public.contestant_requests (
    id,
    project_id,
    candidate_id,
    kind,
    status,
    details,
    created_at
  )
VALUES
  (
    pg_temp.e ('515'),
    test_id ('project_a'),
    pg_temp.e ('312'),
    'name',
    'pending',
    '{"first_name": "Renamed", "last_name": "Twelve"}'::jsonb,
    now() - interval '1 hour'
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

-- One page of the queue of a project as the named user.
CREATE FUNCTION pg_temp.queue (
  p_who text,
  p_project uuid,
  p_kind text,
  p_election uuid,
  p_search text,
  p_offset integer,
  p_limit integer
) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT pg_temp.run_as (
    p_who,
    format(
      'SELECT public.admin_pending_tasks (%L::uuid, %L::text, %L::uuid, %L::text, %L::integer, %L::integer)',
      p_project, p_kind, p_election, p_search, p_offset, p_limit
    )
  );
$fn$;

-- One page of project A's queue as admin_a.
CREATE FUNCTION pg_temp.q (
  p_kind text DEFAULT NULL,
  p_election uuid DEFAULT NULL,
  p_search text DEFAULT NULL,
  p_offset integer DEFAULT 0,
  p_limit integer DEFAULT 50
) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT pg_temp.queue ('admin_a', public.test_id ('project_a'), p_kind, p_election, p_search, p_offset, p_limit);
$fn$;

-- The first row of a page whose key holds the value.
CREATE FUNCTION pg_temp.row_by (p_page jsonb, p_key text, p_value text) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $fn$
  SELECT r FROM jsonb_array_elements(p_page -> 'rows') WITH ORDINALITY AS x (r, o) WHERE r ->> p_key = p_value ORDER BY o LIMIT 1;
$fn$;

-- The number of rows of a page whose key holds the value.
CREATE FUNCTION pg_temp.count_by (p_page jsonb, p_key text, p_value text) RETURNS integer LANGUAGE sql IMMUTABLE AS $fn$
  SELECT count(*)::integer FROM jsonb_array_elements(p_page -> 'rows') AS r WHERE r ->> p_key = p_value;
$fn$;

-- The group row of an election and a requested-name key.
CREATE FUNCTION pg_temp.grp (p_page jsonb, p_election uuid, p_key text) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $fn$
  SELECT r FROM jsonb_array_elements(p_page -> 'rows') AS r
  WHERE r -> 'election' ->> 'id' = p_election::text AND r ->> 'name_key' = p_key;
$fn$;

-- A row's version as the API sends it.
CREATE FUNCTION pg_temp.v (p_id uuid) RETURNS text LANGUAGE sql STABLE AS $fn$
  SELECT COALESCE(
    (SELECT to_jsonb(n.updated_at) #>> '{}' FROM public.nominations n WHERE n.id = p_id),
    (SELECT to_jsonb(r.updated_at) #>> '{}' FROM public.contestant_requests r WHERE r.id = p_id),
    (SELECT to_jsonb(c.updated_at) #>> '{}' FROM public.candidates c WHERE c.id = p_id)
  );
$fn$;

-- A members list of these nominations at their versions.
CREATE FUNCTION pg_temp.m (VARIADIC p_ids uuid[]) RETURNS jsonb LANGUAGE sql STABLE AS $fn$
  SELECT jsonb_agg(jsonb_build_object('id', i, 'version', pg_temp.v (i)) ORDER BY o)
  FROM unnest(p_ids) WITH ORDINALITY AS u (i, o);
$fn$;

-- Calls admin_nomination_actions on project A as admin_a.
CREATE FUNCTION pg_temp.act (p_actions jsonb) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT pg_temp.run_as (
    'admin_a',
    format('SELECT public.admin_nomination_actions (%L, %L::jsonb)', public.test_id ('project_a'), p_actions)
  );
$fn$;

-- Claims the notices of at most p_limit contestants of a batch as the service role, and returns to the owner with the whole answer.
CREATE FUNCTION pg_temp.claim_page (
  p_actor uuid,
  p_project uuid,
  p_batch uuid,
  p_limit integer
) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_answer jsonb;
BEGIN
  PERFORM set_config('role', 'service_role', true);
  EXECUTE format('SELECT public.admin_request_notice_claim (%L::uuid, %L::uuid, %L::uuid, %s)', p_actor, p_project, p_batch, p_limit)
    INTO v_answer;
  PERFORM reset_role ();
  RETURN v_answer;
END;
$fn$;

-- The contestants of one claim of up to 100 contestants, the most a call claims.
CREATE FUNCTION pg_temp.claim (p_actor uuid, p_project uuid, p_batch uuid) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT pg_temp.claim_page (p_actor, p_project, p_batch, 100) -> 'contestants';
$fn$;

-- The entry of a claim for one entity.
CREATE FUNCTION pg_temp.entry (p_claim jsonb, p_entity_id uuid) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $fn$
  SELECT x FROM jsonb_array_elements(p_claim) AS x WHERE x ->> 'entity_id' = p_entity_id::text;
$fn$;

-- Answers kept for later assertions.
CREATE TEMP TABLE reads (name text PRIMARY KEY, value jsonb);

GRANT ALL ON reads TO authenticated;

-- =====================================================================
-- Authority
-- =====================================================================
SELECT
  is (
    jsonb_typeof(pg_temp.q ()),
    'object',
    'QUEUE: the project admin reads the queue'
  );

SELECT
  is (
    jsonb_typeof(
      pg_temp.queue (
        'account_admin_a',
        test_id ('project_a'),
        NULL,
        NULL,
        NULL,
        0,
        50
      )
    ),
    'object',
    'QUEUE: the account admin reads the queue'
  );

SELECT
  is (
    jsonb_typeof(
      pg_temp.queue (
        'super_admin',
        test_id ('project_a'),
        NULL,
        NULL,
        NULL,
        0,
        50
      )
    ),
    'object',
    'QUEUE: the global admin reads the queue'
  );

SELECT
  is (
    jsonb_typeof(
      pg_temp.queue (
        'editor',
        test_id ('project_a'),
        NULL,
        NULL,
        NULL,
        0,
        50
      )
    ),
    'object',
    'QUEUE: the project editor reads the queue'
  );

SELECT
  is (
    pg_temp.q () -> 'may_resolve_nominations',
    'true'::jsonb,
    'QUEUE: the project admin may resolve nominations'
  );

SELECT
  is (
    pg_temp.queue (
      'account_admin_a',
      test_id ('project_a'),
      NULL,
      NULL,
      NULL,
      0,
      50
    ) -> 'may_resolve_nominations',
    'true'::jsonb,
    'QUEUE: the account admin may resolve nominations'
  );

SELECT
  is (
    pg_temp.queue (
      'super_admin',
      test_id ('project_a'),
      NULL,
      NULL,
      NULL,
      0,
      50
    ) -> 'may_resolve_nominations',
    'true'::jsonb,
    'QUEUE: the global admin may resolve nominations'
  );

SELECT
  is (
    pg_temp.queue (
      'editor',
      test_id ('project_a'),
      NULL,
      NULL,
      NULL,
      0,
      50
    ) -> 'may_resolve_nominations',
    'false'::jsonb,
    'QUEUE: the project editor may not resolve nominations'
  );

SELECT
  is (
    pg_temp.queue (
      'editor',
      test_id ('project_a'),
      NULL,
      NULL,
      NULL,
      0,
      50
    ) -> 'may_resolve_names',
    'true'::jsonb,
    'QUEUE: the project editor may resolve name requests'
  );

SELECT
  is (
    pg_temp.queue (
      'candidate_a',
      test_id ('project_a'),
      NULL,
      NULL,
      NULL,
      0,
      50
    ),
    NULL,
    'QUEUE: a candidate reads NULL'
  );

SELECT
  is (
    pg_temp.queue (
      'admin_b',
      test_id ('project_a'),
      NULL,
      NULL,
      NULL,
      0,
      50
    ),
    NULL,
    'QUEUE: another project''s admin reads NULL'
  );

SELECT
  is (
    pg_temp.queue (
      'admin_a',
      test_id ('project_b'),
      NULL,
      NULL,
      NULL,
      0,
      50
    ),
    NULL,
    'QUEUE: the project admin reads NULL for another project'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'public.admin_pending_tasks(uuid, text, uuid, text, integer, integer)',
      'EXECUTE'
    ),
    'QUEUE: anon may not execute admin_pending_tasks'
  );

SELECT
  ok (
    has_function_privilege(
      'authenticated',
      'public.admin_pending_tasks(uuid, text, uuid, text, integer, integer)',
      'EXECUTE'
    ),
    'QUEUE: authenticated may execute admin_pending_tasks'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.q ('bogus')$$,
    '22023',
    NULL,
    'QUEUE: an unknown kind raises 22023'
  );

-- =====================================================================
-- The envelope, the kinds and the order
-- =====================================================================
INSERT INTO
  reads (name, value)
VALUES
  ('all', pg_temp.q ());

SELECT
  is (
    (
      SELECT
        value ->> 'default_locale'
      FROM
        reads
      WHERE
        name = 'all'
    ),
    project_default_locale (test_id ('project_a')),
    'QUEUE: the answer carries the project''s default locale'
  );

SELECT
  is (
    (
      SELECT
        (
          SELECT
            string_agg(
              el ->> 'id',
              ','
              ORDER BY
                el ->> 'id'
            )
          FROM
            jsonb_array_elements(value -> 'elections') AS el
        )
      FROM
        reads
      WHERE
        name = 'all'
    ),
    concat_ws(
      ',',
      test_id ('election_a'),
      pg_temp.e ('e02'),
      pg_temp.e ('e03')
    ),
    'QUEUE: the answer lists the project''s elections for the filter'
  );

SELECT
  is (
    (
      SELECT
        value -> 'elections' -> 0 -> 'name'
      FROM
        reads
      WHERE
        name = 'all'
    ) IS NOT NULL,
    true,
    'QUEUE: each listed election carries its name'
  );

SELECT
  is (
    (
      SELECT
        (value ->> 'total')::integer
      FROM
        reads
      WHERE
        name = 'all'
    ),
    12,
    'QUEUE: the total counts every pending task of the project'
  );

SELECT
  is (
    (
      SELECT
        jsonb_array_length(value -> 'rows')
      FROM
        reads
      WHERE
        name = 'all'
    ),
    12,
    'QUEUE: one page holds them all'
  );

SELECT
  is (
    (
      SELECT
        (
          SELECT
            string_agg(
              r ->> 'kind',
              ','
              ORDER BY
                o
            )
          FROM
            jsonb_array_elements(value -> 'rows') WITH ORDINALITY AS x (r, o)
        )
      FROM
        reads
      WHERE
        name = 'all'
    ),
    'unconfirmed,provisional,requested-party,requested-alliance,requested-party,requested-party,unconfirmed,requested-party,unconfirmed,requested-party,requested-party,name-change',
    'QUEUE: the rows come oldest first, a group at its oldest member'
  );

SELECT
  ok (
    (
      SELECT
        bool_and(
          (r ->> 'sort_at')::timestamptz >= COALESCE((p ->> 'sort_at')::timestamptz, '-infinity')
        )
      FROM
        reads,
        LATERAL (
          SELECT
            r,
            lag(r) OVER (
              ORDER BY
                o
            ) AS p
          FROM
            jsonb_array_elements(value -> 'rows') WITH ORDINALITY AS x (r, o)
        ) AS s
      WHERE
        name = 'all'
    ),
    'QUEUE: sort_at never decreases down the page'
  );

SELECT
  is (
    (pg_temp.q ('requested-party') ->> 'total')::integer,
    6,
    'QUEUE: the requested-party filter keeps the six groups'
  );

SELECT
  is (
    (pg_temp.q ('requested-alliance') ->> 'total')::integer,
    1,
    'QUEUE: the requested-alliance filter keeps the one group'
  );

SELECT
  is (
    (pg_temp.q ('provisional') ->> 'total')::integer,
    1,
    'QUEUE: the provisional filter keeps the one provisional parent'
  );

SELECT
  is (
    (pg_temp.q ('unconfirmed') ->> 'total')::integer,
    3,
    'QUEUE: the unconfirmed filter keeps the three unconfirmed nominations'
  );

SELECT
  is (
    (pg_temp.q ('name-change') ->> 'total')::integer,
    1,
    'QUEUE: the name-change filter keeps the one request'
  );

-- =====================================================================
-- Requested parents, grouped
-- =====================================================================
SELECT
  is (
    jsonb_array_length(
      pg_temp.grp (
        pg_temp.q (),
        test_id ('election_a'),
        'uusi puolue'
      ) -> 'members'
    ),
    3,
    'QUEUE: three spellings of one name in one election are one group of three members'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          m ->> 'nomination_id',
          ','
          ORDER BY
            o
        )
      FROM
        jsonb_array_elements(
          pg_temp.grp (
            pg_temp.q (),
            test_id ('election_a'),
            'uusi puolue'
          ) -> 'members'
        ) WITH ORDINALITY AS x (m, o)
    ),
    concat_ws(
      ',',
      pg_temp.e ('401'),
      pg_temp.e ('402'),
      pg_temp.e ('403')
    ),
    'QUEUE: the members are the three nominations, oldest first'
  );

SELECT
  is (
    pg_temp.grp (
      pg_temp.q (),
      test_id ('election_a'),
      'uusi puolue'
    ) ->> 'requested_name',
    'Uusi  Puolue',
    'QUEUE: the group shows the earliest member''s spelling'
  );

SELECT
  is (
    pg_temp.grp (
      pg_temp.q (),
      test_id ('election_a'),
      'uusi puolue'
    ) ->> 'id',
    format(
      'group:%s:%s',
      test_id ('election_a'),
      md5('uusi puolue')
    ),
    'QUEUE: a requested-party group''s id is the election and the md5 of its name key'
  );

SELECT
  is (
    pg_temp.grp (
      pg_temp.q (),
      test_id ('election_a'),
      'uusi puolue'
    ) -> 'election',
    jsonb_build_object(
      'id',
      test_id ('election_a'),
      'name',
      '{"en": "Election A"}'::jsonb
    ),
    'QUEUE: the group names its election'
  );

SELECT
  is (
    (
      SELECT
        m
      FROM
        jsonb_array_elements(
          pg_temp.grp (
            pg_temp.q (),
            test_id ('election_a'),
            'uusi puolue'
          ) -> 'members'
        ) AS m
      WHERE
        m ->> 'nomination_id' = pg_temp.e ('402')::text
    ),
    jsonb_build_object(
      'nomination_id',
      pg_temp.e ('402'),
      'version',
      pg_temp.v (pg_temp.e ('402')),
      'entity_type',
      'candidate',
      'entity_id',
      pg_temp.e ('302'),
      'contestant_name',
      'Cand Memberlast',
      'constituency',
      jsonb_build_object(
        'id',
        pg_temp.e ('c02'),
        'name',
        '{"en": "Constituency A2"}'::jsonb
      )
    ),
    'QUEUE: a member carries its nomination, version, contestant and constituency'
  );

SELECT
  is (
    pg_temp.count_by (pg_temp.q (), 'name_key', 'uusi puolue'),
    2,
    'QUEUE: the same name in another election is a second group'
  );

SELECT
  is (
    pg_temp.grp (
      pg_temp.q (),
      test_id ('election_a'),
      'uusi puolue'
    ) -> 'parent_required',
    'false'::jsonb,
    'QUEUE: a group in an election that admits independents does not require a parent'
  );

SELECT
  is (
    pg_temp.grp (
      pg_temp.q (),
      pg_temp.e ('e03'),
      'pakollinen puolue'
    ) -> 'parent_required',
    'true'::jsonb,
    'QUEUE: a group in a list election requires a parent'
  );

SELECT
  is (
    (
      pg_temp.row_by (pg_temp.q (), 'kind', 'requested-alliance') -> 'members' -> 0
    ) - 'version' - 'constituency' - 'nomination_id',
    jsonb_build_object(
      'entity_type',
      'organization',
      'entity_id',
      pg_temp.e ('110'),
      'contestant_name',
      '{"en": "Requesting Organization"}'::jsonb
    ),
    'QUEUE: an organization''s request is a requested-alliance group with the organization as member'
  );

SELECT
  is (
    pg_temp.row_by (pg_temp.q (), 'kind', 'requested-alliance') ->> 'id',
    format(
      'group:%s:%s:alliance',
      test_id ('election_a'),
      md5('uusi liitto')
    ),
    'QUEUE: a requested-alliance group''s id is kept apart from a party group''s'
  );

SELECT
  is (
    pg_temp.row_by (pg_temp.q (), 'kind', 'requested-alliance') -> 'accept_effect',
    '{"type": "create"}'::jsonb,
    'QUEUE: an alliance name no alliance holds would be created'
  );

-- =====================================================================
-- What an accept would do
-- =====================================================================
SELECT
  is (
    pg_temp.grp (
      pg_temp.q (),
      test_id ('election_a'),
      'uusi puolue'
    ) -> 'accept_effect',
    '{"type": "create"}'::jsonb,
    'QUEUE: with no matching party an accept would create one'
  );

INSERT INTO
  public.organizations (id, project_id, name, confirmed)
VALUES
  (
    pg_temp.e ('101'),
    test_id ('project_a'),
    '{"sv": "UUSI PUOLUE"}'::jsonb,
    true
  );

SELECT
  is (
    pg_temp.grp (
      pg_temp.q (),
      test_id ('election_a'),
      'uusi puolue'
    ) -> 'accept_effect',
    jsonb_build_object(
      'type',
      'link',
      'entity_id',
      pg_temp.e ('101'),
      'name',
      '{"sv": "UUSI PUOLUE"}'::jsonb
    ),
    'QUEUE: with one party whose name in any locale matches, an accept would link to it'
  );

SELECT
  is (
    pg_temp.row_by (pg_temp.q (), 'kind', 'requested-alliance') -> 'accept_effect',
    '{"type": "create"}'::jsonb,
    'QUEUE: an organization does not match an alliance request'
  );

INSERT INTO
  public.organizations (id, project_id, name, confirmed)
VALUES
  (
    pg_temp.e ('102'),
    test_id ('project_a'),
    '{"en": " uusi  puolue"}'::jsonb,
    true
  );

SELECT
  is (
    pg_temp.grp (
      pg_temp.q (),
      test_id ('election_a'),
      'uusi puolue'
    ) -> 'accept_effect',
    '{"type": "ambiguous"}'::jsonb,
    'QUEUE: with two matching parties an accept is ambiguous'
  );

SELECT
  is (
    (pg_temp.q () ->> 'total')::integer,
    12,
    'QUEUE: a party without a nomination adds no task'
  );

-- =====================================================================
-- Provisional parents and unconfirmed nominations
-- =====================================================================
SELECT
  is (
    pg_temp.row_by (
      pg_temp.q (),
      'nomination_id',
      pg_temp.e ('205')::text
    ) - 'sort_at' - 'created_at' - 'version' - 'election' - 'constituency',
    jsonb_build_object(
      'kind',
      'provisional',
      'id',
      pg_temp.e ('205'),
      'nomination_id',
      pg_temp.e ('205'),
      'entity_type',
      'organization',
      'entity_id',
      pg_temp.e ('105'),
      'name',
      '{"en": "Placeholder Party"}'::jsonb,
      'entity_confirmed',
      false,
      'children_count',
      1,
      'parent_required',
      false
    ),
    'QUEUE: a contestant''s unconfirmed parent nomination is a provisional parent with its child count'
  );

SELECT
  is (
    pg_temp.row_by (
      pg_temp.q (),
      'nomination_id',
      pg_temp.e ('205')::text
    ) ->> 'version',
    pg_temp.v (pg_temp.e ('205')),
    'QUEUE: a provisional parent row carries the nomination''s version'
  );

SELECT
  is (
    pg_temp.count_by (
      pg_temp.q ('unconfirmed'),
      'nomination_id',
      pg_temp.e ('205')::text
    ),
    0,
    'QUEUE: a provisional parent is not also listed as unconfirmed'
  );

SELECT
  is (
    pg_temp.row_by (
      pg_temp.q (),
      'nomination_id',
      pg_temp.e ('206')::text
    ) ->> 'kind',
    'unconfirmed',
    'QUEUE: an unconfirmed parent nomination an admin created is unconfirmed'
  );

SELECT
  is (
    pg_temp.count_by (
      pg_temp.q ('provisional'),
      'nomination_id',
      pg_temp.e ('206')::text
    ),
    0,
    'QUEUE: an unconfirmed parent nomination an admin created is not a provisional parent'
  );

SELECT
  is (
    pg_temp.row_by (
      pg_temp.q (),
      'nomination_id',
      pg_temp.e ('407')::text
    ) - 'sort_at' - 'version',
    jsonb_build_object(
      'kind',
      'unconfirmed',
      'id',
      pg_temp.e ('407'),
      'nomination_id',
      pg_temp.e ('407'),
      'entity_type',
      'candidate',
      'entity_id',
      pg_temp.e ('307'),
      'contestant_name',
      'Cand Searchable',
      'entity_confirmed',
      false,
      'parent_confirmed',
      NULL::boolean,
      'election',
      jsonb_build_object(
        'id',
        test_id ('election_a'),
        'name',
        '{"en": "Election A"}'::jsonb
      ),
      'constituency',
      jsonb_build_object(
        'id',
        test_id ('constituency_a'),
        'name',
        '{"en": "Constituency A"}'::jsonb
      ),
      'election_symbol',
      '7'
    ),
    'QUEUE: an unconfirmed nomination with no request is listed with its contestant, contest and symbol'
  );

SELECT
  is (
    pg_temp.count_by (
      pg_temp.q ('unconfirmed'),
      'nomination_id',
      pg_temp.e ('409')::text
    ),
    0,
    'QUEUE: an unconfirmed nomination that asks for a parent is not listed as unconfirmed'
  );

SELECT
  is (
    pg_temp.count_by (
      pg_temp.q (),
      'nomination_id',
      pg_temp.e ('408')::text
    ),
    0,
    'QUEUE: a confirmed nomination is not listed'
  );

SELECT
  is (
    pg_temp.count_by (
      pg_temp.q (),
      'nomination_id',
      pg_temp.e ('410')::text
    ),
    0,
    'QUEUE: a nomination outside the election''s current round is not listed'
  );

-- =====================================================================
-- Name changes
-- =====================================================================
SELECT
  is (
    pg_temp.row_by (pg_temp.q (), 'kind', 'name-change') - 'sort_at',
    jsonb_build_object(
      'kind',
      'name-change',
      'id',
      pg_temp.e ('515'),
      'request_id',
      pg_temp.e ('515'),
      'request_version',
      pg_temp.v (pg_temp.e ('515')),
      'entity_type',
      'candidate',
      'entity_id',
      pg_temp.e ('312'),
      'entity_version',
      pg_temp.v (pg_temp.e ('312')),
      'current',
      '{"first_name": "Cand", "last_name": "Twelve"}'::jsonb,
      'requested',
      '{"first_name": "Renamed", "last_name": "Twelve"}'::jsonb
    ),
    'QUEUE: a pending name request is listed with the current and requested names and both versions'
  );

-- =====================================================================
-- Filters and paging
-- =====================================================================
SELECT
  is (
    (pg_temp.q (NULL, pg_temp.e ('e02')) ->> 'total')::integer,
    3,
    'QUEUE: the election filter keeps that election''s tasks and the name requests of its nominees'
  );

SELECT
  is (
    (
      pg_temp.q ('requested-party', pg_temp.e ('e02')) ->> 'total'
    )::integer,
    2,
    'QUEUE: the kind and election filters combine'
  );

SELECT
  is (
    (pg_temp.q (NULL, NULL, 'UUSI PUOLUE') ->> 'total')::integer,
    2,
    'QUEUE: the search finds a requested name whatever the case'
  );

SELECT
  is (
    (
      pg_temp.q (NULL, NULL, 'memberlast') -> 'rows' -> 0 ->> 'id'
    ),
    format(
      'group:%s:%s',
      test_id ('election_a'),
      md5('uusi puolue')
    ),
    'QUEUE: the search finds a group by a member''s name'
  );

SELECT
  is (
    (
      pg_temp.q (NULL, NULL, 'SEARCHABLE') -> 'rows' -> 0 ->> 'nomination_id'
    ),
    pg_temp.e ('407')::text,
    'QUEUE: the search finds an unconfirmed nomination by its contestant''s name'
  );

SELECT
  is (
    (
      pg_temp.q (NULL, NULL, 'placeholder party') ->> 'total'
    )::integer,
    2,
    'QUEUE: the search finds a provisional parent and its child by the party''s name'
  );

SELECT
  is (
    (
      pg_temp.q (NULL, NULL, 'renamed') -> 'rows' -> 0 ->> 'kind'
    ),
    'name-change',
    'QUEUE: the search finds a name request by the requested name'
  );

SELECT
  is (
    (pg_temp.q (NULL, NULL, '%') ->> 'total')::integer,
    0,
    'QUEUE: the search compares literally, so % matches nothing'
  );

SELECT
  is (
    (
      SELECT
        ARRAY[
          jsonb_array_length(p -> 'rows'),
          (p ->> 'total')::integer
        ]
      FROM
        pg_temp.q (NULL, NULL, NULL, 0, 5) AS p
    ),
    ARRAY[5, 12],
    'QUEUE: a page of five holds five rows and the whole total'
  );

SELECT
  is (
    pg_temp.q (NULL, NULL, NULL, 5, 5) -> 'rows' -> 0,
    (
      SELECT
        value -> 'rows' -> 5
      FROM
        reads
      WHERE
        name = 'all'
    ),
    'QUEUE: the offset starts the page at that row of the order'
  );

SELECT
  is (
    (
      SELECT
        ARRAY[
          jsonb_array_length(p -> 'rows'),
          (p ->> 'total')::integer
        ]
      FROM
        pg_temp.q (NULL, NULL, NULL, 100, 50) AS p
    ),
    ARRAY[0, 12],
    'QUEUE: an offset past the end returns no rows and the same total'
  );

SELECT
  is (
    jsonb_array_length(pg_temp.q (NULL, NULL, NULL, 0, 0) -> 'rows'),
    1,
    'QUEUE: a page size below one is read as one'
  );

-- =====================================================================
-- A parent nomination an admin action creates
-- =====================================================================
INSERT INTO
  reads (name, value)
VALUES
  (
    'link',
    pg_temp.act (
      jsonb_build_array(
        jsonb_build_object(
          'action',
          'link',
          'members',
          pg_temp.m (pg_temp.e ('405')),
          'parent_entity_id',
          pg_temp.e ('107')
        )
      )
    )
  );

SELECT
  is (
    (
      SELECT
        value -> 'results' -> 0 ->> 'outcome'
      FROM
        reads
      WHERE
        name = 'link'
    ),
    'done',
    'QUEUE: an admin links a requested nomination to a party'
  );

SELECT
  is (
    pg_temp.row_by (
      pg_temp.q (),
      'entity_id',
      pg_temp.e ('107')::text
    ) ->> 'kind',
    'unconfirmed',
    'QUEUE: the parent nomination the link created is listed as unconfirmed'
  );

SELECT
  is (
    pg_temp.count_by (
      pg_temp.q ('provisional'),
      'entity_id',
      pg_temp.e ('107')::text
    ),
    0,
    'QUEUE: the parent nomination the link created is not a provisional parent'
  );

SELECT
  is (
    pg_temp.row_by (
      pg_temp.q (),
      'nomination_id',
      pg_temp.e ('405')::text
    ) ->> 'kind',
    'unconfirmed',
    'QUEUE: the linked nomination, its request cleared, is listed as unconfirmed'
  );

SELECT
  is (
    pg_temp.count_by (pg_temp.q (), 'name_key', 'uusi puolue'),
    1,
    'QUEUE: the linked nomination leaves its group'
  );

-- =====================================================================
-- The notice claim
-- =====================================================================
SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'public.admin_request_notice_claim(uuid, uuid, uuid, integer)',
      'EXECUTE'
    ),
    'QUEUE: anon may not execute admin_request_notice_claim'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'authenticated',
      'public.admin_request_notice_claim(uuid, uuid, uuid, integer)',
      'EXECUTE'
    ),
    'QUEUE: authenticated may not execute admin_request_notice_claim'
  );

SELECT
  ok (
    has_function_privilege(
      'service_role',
      'public.admin_request_notice_claim(uuid, uuid, uuid, integer)',
      'EXECUTE'
    ),
    'QUEUE: the service role may execute admin_request_notice_claim'
  );

SELECT
  is (
    pg_temp.claim (
      test_user_id ('admin_a'),
      test_id ('project_a'),
      (
        SELECT
          (value ->> 'batch_id')::uuid
        FROM
          reads
        WHERE
          name = 'link'
      )
    ) -> 0 -> 'notices',
    jsonb_build_array(
      jsonb_build_object(
        'kind',
        'parent',
        'outcome',
        'linked',
        'requested',
        'Uusi Puolue',
        'parent_name',
        '{"en": "Link Target"}'::jsonb,
        'reason',
        NULL
      )
    ),
    'QUEUE: a linked notice carries the requested name and the party''s name'
  );

INSERT INTO
  reads (name, value)
VALUES
  (
    'reject',
    pg_temp.act (
      jsonb_build_array(
        jsonb_build_object(
          'action',
          'reject',
          'members',
          pg_temp.m (
            pg_temp.e ('420'),
            pg_temp.e ('421'),
            pg_temp.e ('422'),
            pg_temp.e ('423')
          ),
          'reason',
          'Not a registered party'
        )
      )
    )
  );

SELECT
  is (
    (
      SELECT
        value -> 'results' -> 0 ->> 'outcome'
      FROM
        reads
      WHERE
        name = 'reject'
    ),
    'done',
    'QUEUE: an admin rejects two nominations of one candidate'
  );

-- The batch's three contestants are claimed two at a time.
INSERT INTO
  reads (name, value)
VALUES
  (
    'claim_page',
    pg_temp.claim_page (
      test_user_id ('admin_a'),
      test_id ('project_a'),
      (
        SELECT
          (value ->> 'batch_id')::uuid
        FROM
          reads
        WHERE
          name = 'reject'
      ),
      2
    )
  );

SELECT
  is (
    (
      SELECT
        jsonb_build_array(
          jsonb_array_length(value -> 'contestants'),
          value -> 'remaining'
        )
      FROM
        reads
      WHERE
        name = 'claim_page'
    ),
    '[2, 1]'::jsonb,
    'QUEUE: a claim of two contestants at most answers two and the one that remains'
  );

INSERT INTO
  reads (name, value)
VALUES
  (
    'claim_rest',
    pg_temp.claim_page (
      test_user_id ('admin_a'),
      test_id ('project_a'),
      (
        SELECT
          (value ->> 'batch_id')::uuid
        FROM
          reads
        WHERE
          name = 'reject'
      ),
      2
    )
  );

SELECT
  is (
    (
      SELECT
        jsonb_build_array(
          jsonb_array_length(value -> 'contestants'),
          value -> 'remaining'
        )
      FROM
        reads
      WHERE
        name = 'claim_rest'
    ),
    '[1, 0]'::jsonb,
    'QUEUE: the next claim answers the last contestant and none remaining'
  );

INSERT INTO
  reads (name, value)
SELECT
  'claim',
  (
    SELECT
      value -> 'contestants'
    FROM
      reads
    WHERE
      name = 'claim_page'
  ) || (
    SELECT
      value -> 'contestants'
    FROM
      reads
    WHERE
      name = 'claim_rest'
  );

SELECT
  is (
    (
      SELECT
        jsonb_array_length(value)
      FROM
        reads
      WHERE
        name = 'claim'
    ),
    3,
    'QUEUE: the claim answers one entry per contestant'
  );

SELECT
  is (
    (
      SELECT
        pg_temp.entry (value, pg_temp.e ('320')) - 'recipients' - 'notices'
      FROM
        reads
      WHERE
        name = 'claim'
    ),
    jsonb_build_object(
      'entity_type',
      'candidate',
      'entity_id',
      pg_temp.e ('320')
    ),
    'QUEUE: the entry names the candidate'
  );

SELECT
  is (
    (
      SELECT
        pg_temp.entry (value, pg_temp.e ('320')) -> 'notices'
      FROM
        reads
      WHERE
        name = 'claim'
    ),
    jsonb_build_array(
      jsonb_build_object(
        'kind',
        'parent',
        'outcome',
        'rejected',
        'requested',
        'Hylätty Puolue',
        'parent_name',
        NULL,
        'reason',
        'Not a registered party'
      )
    ),
    'QUEUE: the two rejected nominations are one deduplicated notice with the reason'
  );

SELECT
  is (
    (
      SELECT
        pg_temp.entry (value, pg_temp.e ('321')) -> 'recipients'
      FROM
        reads
      WHERE
        name = 'claim'
    ),
    '[]'::jsonb,
    'QUEUE: a placeholder address is left out of the recipients'
  );

SELECT
  is (
    (
      SELECT
        pg_temp.entry (value, pg_temp.e ('320')) -> 'recipients'
      FROM
        reads
      WHERE
        name = 'claim'
    ),
    '[{"email": "claimant@test.com", "preferred_locale": "fi"}]'::jsonb,
    'QUEUE: a recipient carries the editor''s address and stored locale'
  );

SELECT
  is (
    (
      SELECT
        pg_temp.entry (value, pg_temp.e ('319')) -> 'recipients'
      FROM
        reads
      WHERE
        name = 'claim'
    ),
    '[{"email": "claimant-other@test.com", "preferred_locale": "<b>fi</b>"}]'::jsonb,
    'QUEUE: a stored locale is answered as stored, a malformed one included, for the mailer to judge'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.contestant_requests r
      WHERE
        r.batch_id = (
          SELECT
            (value ->> 'batch_id')::uuid
          FROM
            reads
          WHERE
            name = 'reject'
        )
        AND r.mailed_at IS NOT NULL
    ),
    4,
    'QUEUE: the claimed notices are marked mailed'
  );

SELECT
  is (
    pg_temp.claim (
      test_user_id ('admin_a'),
      test_id ('project_a'),
      (
        SELECT
          (value ->> 'batch_id')::uuid
        FROM
          reads
        WHERE
          name = 'reject'
      )
    ),
    '[]'::jsonb,
    'QUEUE: a second claim of the batch answers nothing'
  );

INSERT INTO
  reads (name, value)
VALUES
  (
    'reject-2',
    pg_temp.act (
      jsonb_build_array(
        jsonb_build_object(
          'action',
          'reject',
          'members',
          pg_temp.m (pg_temp.e ('409'))
        )
      )
    )
  );

SELECT
  is (
    pg_temp.claim (
      test_user_id ('super_admin'),
      test_id ('project_a'),
      (
        SELECT
          (value ->> 'batch_id')::uuid
        FROM
          reads
        WHERE
          name = 'reject-2'
      )
    ),
    '[]'::jsonb,
    'QUEUE: an actor who did not decide the notices claims nothing'
  );

SELECT
  is (
    pg_temp.claim (
      test_user_id ('admin_a'),
      test_id ('project_b'),
      (
        SELECT
          (value ->> 'batch_id')::uuid
        FROM
          reads
        WHERE
          name = 'reject-2'
      )
    ),
    '[]'::jsonb,
    'QUEUE: a claim naming another project claims nothing'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.contestant_requests r
      WHERE
        r.batch_id = (
          SELECT
            (value ->> 'batch_id')::uuid
          FROM
            reads
          WHERE
            name = 'reject-2'
        )
        AND r.mailed_at IS NULL
    ),
    1,
    'QUEUE: a refused claim leaves the notice unmailed'
  );

SELECT
  is (
    (
      pg_temp.claim (
        test_user_id ('admin_a'),
        test_id ('project_a'),
        (
          SELECT
            (value ->> 'batch_id')::uuid
          FROM
            reads
          WHERE
            name = 'reject-2'
        )
      ) -> 0
    ) - 'notices',
    jsonb_build_object(
      'entity_type',
      'candidate',
      'entity_id',
      pg_temp.e ('309'),
      'recipients',
      '[]'::jsonb
    ),
    'QUEUE: a contestant with no editor is claimed with no recipients'
  );

INSERT INTO
  reads (name, value)
VALUES
  (
    'reject-name',
    pg_temp.act (
      jsonb_build_array(
        jsonb_build_object(
          'action',
          'reject-name',
          'request_id',
          pg_temp.e ('515'),
          'request_version',
          pg_temp.v (pg_temp.e ('515')),
          'reason',
          'Use the registered name'
        )
      )
    )
  );

SELECT
  is (
    pg_temp.claim (
      test_user_id ('admin_a'),
      test_id ('project_a'),
      (
        SELECT
          (value ->> 'batch_id')::uuid
        FROM
          reads
        WHERE
          name = 'reject-name'
      )
    ) -> 0 -> 'notices',
    jsonb_build_array(
      jsonb_build_object(
        'kind',
        'name',
        'outcome',
        'rejected',
        'requested',
        NULL,
        'parent_name',
        NULL,
        'reason',
        'Use the registered name'
      )
    ),
    'QUEUE: a rejected name request is a name notice with the reason'
  );

SELECT
  is (
    (pg_temp.q ('name-change') ->> 'total')::integer,
    0,
    'QUEUE: a decided name request leaves the queue'
  );

-- =====================================================================
-- The page size
-- =====================================================================
INSERT INTO
  reads (name, value)
VALUES
  ('before-bulk', pg_temp.q ());

INSERT INTO
  public.candidates (id, project_id, first_name, last_name, confirmed)
SELECT
  format(
    'eeeeeeee-0000-0000-0001-%s',
    lpad(i::text, 12, '0')
  )::uuid,
  test_id ('project_a'),
  'Bulk',
  format('Candidate %s', i),
  false
FROM
  generate_series(1, 60) AS i;

INSERT INTO
  public.nominations (
    id,
    project_id,
    candidate_id,
    election_id,
    constituency_id,
    election_round,
    confirmed
  )
SELECT
  format(
    'eeeeeeee-0000-0000-0002-%s',
    lpad(i::text, 12, '0')
  )::uuid,
  test_id ('project_a'),
  format(
    'eeeeeeee-0000-0000-0001-%s',
    lpad(i::text, 12, '0')
  )::uuid,
  pg_temp.e ('e02'),
  test_id ('constituency_a'),
  1,
  false
FROM
  generate_series(1, 60) AS i;

SELECT
  is (
    jsonb_array_length(pg_temp.q (NULL, NULL, NULL, 0, 500) -> 'rows'),
    50,
    'QUEUE: a page size of 500 returns at most 50 rows'
  );

SELECT
  is (
    (pg_temp.q (NULL, NULL, NULL, 0, 500) ->> 'total')::integer,
    (
      SELECT
        (value ->> 'total')::integer + 60
      FROM
        reads
      WHERE
        name = 'before-bulk'
    ),
    'QUEUE: the total still counts every task'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
