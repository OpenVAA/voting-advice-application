-- 98-support-tickets.test.sql: the support ticket table and its one writer
--
-- Section 1 asserts the table: row-level security on with no policy, anon and authenticated refused both insert and select, the service role holding SELECT and no write; the category CHECK accepting every entry of private.support_ticket_categories.
--
-- Section 2 asserts the row version: an update of the notification bookkeeping alone leaves `updated_at` as it was, and an update of an admin-facing column moves it. It also asserts the two CHECKs that hold each state to its time: 23514 for an open ticket with a resolution time and for a sent notification without its claim time.
--
-- Sections 3 to 12 assert public.file_support_ticket: its rights; an anonymous and a signed-in filing, with the reporter, the entity kept only when the caller edits it and `reply_verified` decided by the server; the closed context vocabulary and its byte cap measured in its text form; the message, category and entity shape; one OV105 for a NULL, unknown or archived project while a suspended one takes tickets; the trap field and the fill time answered as a success with nothing written or taken; a repeated client token answered with the first reference, each filing holding the lock an overlapping retry waits on; the per-caller limit and the per-project ceiling, each OV107; and the retention purge each filing runs.
--
-- Section 13 asserts the feedback caps on insert: a rating outside 1 to 5 refused with 23514, a description over 4,000, a url over 256 and a user agent over 512 characters refused with 22023, a client date more than a day off stored as the time of the insert; the trigger fires on INSERT only, so a stored row is never rewritten.
--
-- Section 14 asserts the notification request a filing queues: exactly one pg_net POST to `<supabase_url>/functions/v1/support-notify` whose body is the ticket id alone, with a 60-second timeout and the secret key as a Bearer token (a legacy JWT) or as `apikey` (an `sb_` key); none for a filing answered as a bot, and none, with the ticket still filed, when `storage_config` lacks its URL.
--
-- Every assertion's description begins with `SUPPORT-TICKETS: `, `FEEDBACK-SHAPE: ` in section 13 or `SUPPORT-NOTIFY-QUEUE: ` in section 14. `now()` is frozen inside the transaction, so no throttle window ends during the file; the throttle rows of the support keys are deleted as the owner where a section needs a clean window. Client addresses use 198.51.100.0/24 (TEST-NET-2). The final ROLLBACK undoes every write.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 113-support-tickets.sql (public.support_tickets)
-- - 513-support-ticket-rpcs.sql (public.file_support_ticket, the support_ticket_notify trigger)
-- - 400-storage.sql (pg_net, public.storage_config)
-- - 506-invitation-rpcs.sql (private.access_throttle)
-- - 107-feedback.sql (public.feedback, enforce_feedback_shape)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (82);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- A suspended and an archived project beside the fixture's two.
INSERT INTO
  public.projects (id, account_id, name, status)
VALUES
  (
    'aaaaaaaa-0000-0000-0000-000000000981',
    test_id ('account_a'),
    'Project S',
    'suspended'
  ),
  (
    'aaaaaaaa-0000-0000-0000-000000000982',
    test_id ('account_a'),
    'Project X',
    'archived'
  );

UPDATE private.deployment_settings
SET
  behind_cloudflare = false;

DELETE FROM private.access_throttle
WHERE
  key LIKE 'support%';

-- The request's headers as PostgREST sets them, with one gateway-appended client address.
CREATE FUNCTION pg_temp.client (p_address text) RETURNS void LANGUAGE sql AS $fn$
  SELECT set_config('request.headers', json_build_object('x-forwarded-for', p_address)::text, true);
$fn$;

-- One filing with every argument but the varying ones fixed; it runs as the current role.
CREATE FUNCTION pg_temp.file (
  p_project_id uuid,
  p_token uuid,
  p_message text DEFAULT 'I cannot sign in',
  p_context jsonb DEFAULT '{}'::jsonb,
  p_entity_type public.entity_type DEFAULT NULL,
  p_entity_id uuid DEFAULT NULL,
  p_reply text DEFAULT NULL,
  p_trap text DEFAULT NULL,
  p_fill_ms integer DEFAULT 5000,
  p_category text DEFAULT 'sign-in'
) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT public.file_support_ticket (p_project_id, p_token, p_category, p_message, p_reply, p_entity_type, p_entity_id, 'Mozilla/5.0 (test)', p_context, p_trap, p_fill_ms);
$fn$;

-- What the table holds for a client token, read as the owner whatever the current role.
CREATE FUNCTION pg_temp.ticket (p_token uuid) RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $fn$
  SELECT jsonb_build_object(
    'project_id', t.project_id,
    'status', t.status,
    'reporter_user_id', t.reporter_user_id,
    'entity_type', t.entity_type,
    'entity_id', t.entity_id,
    'reply_verified', t.reply_verified
  )
  FROM public.support_tickets t
  WHERE t.client_token = p_token;
$fn$;

CREATE FUNCTION pg_temp.tickets_where (p_message text) RETURNS bigint LANGUAGE sql SECURITY DEFINER AS $fn$
  SELECT count(*) FROM public.support_tickets t WHERE t.message = p_message;
$fn$;

CREATE FUNCTION pg_temp.tickets_of (p_tokens uuid[]) RETURNS bigint LANGUAGE sql SECURITY DEFINER AS $fn$
  SELECT count(*) FROM public.support_tickets t WHERE t.client_token = ANY (p_tokens);
$fn$;

CREATE FUNCTION pg_temp.throttle (p_like text) RETURNS bigint LANGUAGE sql SECURITY DEFINER AS $fn$
  SELECT COALESCE(sum(t.count), 0)::bigint FROM private.access_throttle t WHERE t.key LIKE p_like;
$fn$;

-- A context whose text form is exactly p_bytes bytes long: one client error report padded to the length.
CREATE FUNCTION pg_temp.context_of (p_bytes integer) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $fn$
  SELECT jsonb_build_object(
    'client_errors',
    jsonb_build_array(jsonb_build_object('message', repeat('a', p_bytes - octet_length('{"client_errors": [{"message": ""}]}'))))
  );
$fn$;

-- Every key of the closed list, each with a value the database accepts.
CREATE FUNCTION pg_temp.full_context () RETURNS jsonb LANGUAGE sql IMMUTABLE AS $fn$
  SELECT jsonb_build_object(
    'app', 'contestant',
    'route_id', '/contestant/(protected)/profile',
    'locale', 'en',
    'build', 'abc123',
    'app_version', '2.0.0',
    'viewport', '390x844',
    'client_time', '2026-12-18T10:00:00Z',
    'election_ids', jsonb_build_array('dddddddd-dddd-dddd-dddd-000000000001'),
    'constituency_ids', jsonb_build_array('dddddddd-dddd-dddd-dddd-000000000009'),
    'error_status', 500,
    'failure', 'read-failure',
    'client_errors', jsonb_build_array(jsonb_build_object('kind', 'error', 'route_id', '/')),
    'signed_in', true,
    'has_password', true
  );
$fn$;

-- =====================================================================
-- Section 1: the table
-- =====================================================================
SELECT
  has_table (
    'public',
    'support_tickets',
    'SUPPORT-TICKETS: public.support_tickets exists'
  );

SELECT
  ok (
    (
      SELECT
        c.relrowsecurity
      FROM
        pg_class c
      WHERE
        c.oid = 'public.support_tickets'::regclass
    ),
    'SUPPORT-TICKETS: row-level security is enabled on public.support_tickets'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        pg_policies
      WHERE
        schemaname = 'public'
        AND tablename = 'support_tickets'
    ),
    0::bigint,
    'SUPPORT-TICKETS: public.support_tickets has no policy'
  );

SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.support_tickets (project_id, reference, client_token, category, message) VALUES (%L, 'ABCDEFGH', gen_random_uuid(), 'other', 'x')$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'SUPPORT-TICKETS: anon cannot insert into public.support_tickets'
  );

SELECT
  throws_ok (
    $$SELECT count(*) FROM public.support_tickets$$,
    '42501',
    NULL,
    'SUPPORT-TICKETS: anon cannot select from public.support_tickets'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('candidate_a'));

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.support_tickets (project_id, reference, client_token, category, message) VALUES (%L, 'ABCDEFGH', gen_random_uuid(), 'other', 'x')$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'SUPPORT-TICKETS: authenticated cannot insert into public.support_tickets'
  );

SELECT
  throws_ok (
    $$SELECT count(*) FROM public.support_tickets$$,
    '42501',
    NULL,
    'SUPPORT-TICKETS: authenticated cannot select from public.support_tickets'
  );

SELECT
  reset_role ();

SELECT
  ok (
    has_table_privilege(
      'service_role',
      'public.support_tickets',
      'SELECT'
    ),
    'SUPPORT-TICKETS: the service role can select from public.support_tickets'
  );

SELECT
  is (
    has_table_privilege('service_role', 'public.support_tickets', p.priv),
    false,
    format(
      'SUPPORT-TICKETS: the service role holds no %s on public.support_tickets',
      p.priv
    )
  )
FROM
  (
    VALUES
      (1, 'INSERT'),
      (2, 'UPDATE'),
      (3, 'DELETE'),
      (4, 'TRUNCATE')
  ) AS p (n, priv)
ORDER BY
  p.n;

SELECT
  lives_ok (
    format(
      $$INSERT INTO public.support_tickets (project_id, reference, client_token, category, message)
        SELECT %L, 'CATEG' || lpad(c.n::text, 3, '0'), gen_random_uuid(), c.category, 'Category probe'
        FROM unnest(private.support_ticket_categories()) WITH ORDINALITY AS c (category, n)$$,
      test_id ('project_a')
    ),
    'SUPPORT-TICKETS: the table accepts every category of private.support_ticket_categories'
  );

DELETE FROM public.support_tickets
WHERE
  message = 'Category probe';

-- =====================================================================
-- Section 2: the row version
-- =====================================================================
INSERT INTO
  public.support_tickets (
    id,
    project_id,
    reference,
    client_token,
    category,
    message
  )
VALUES
  (
    'eeeeeeee-0000-0000-0000-000000000001',
    test_id ('project_a'),
    'VERS10N0',
    gen_random_uuid(),
    'other',
    'Version probe'
  );

UPDATE public.support_tickets
SET
  updated_at = now() - interval '1 minute'
WHERE
  id = 'eeeeeeee-0000-0000-0000-000000000001';

UPDATE public.support_tickets
SET
  notify_claimed_at = now(),
  notify_state = 'sent'
WHERE
  id = 'eeeeeeee-0000-0000-0000-000000000001';

SELECT
  is (
    (
      SELECT
        updated_at
      FROM
        public.support_tickets
      WHERE
        id = 'eeeeeeee-0000-0000-0000-000000000001'
    ),
    now() - interval '1 minute',
    'SUPPORT-TICKETS: an update of notify_claimed_at and notify_state alone leaves the row version as it was'
  );

UPDATE public.support_tickets
SET
  status = 'resolved',
  resolved_at = now()
WHERE
  id = 'eeeeeeee-0000-0000-0000-000000000001';

SELECT
  is (
    (
      SELECT
        updated_at
      FROM
        public.support_tickets
      WHERE
        id = 'eeeeeeee-0000-0000-0000-000000000001'
    ),
    now(),
    'SUPPORT-TICKETS: an update of the status moves the row version'
  );

SELECT
  throws_ok (
    $$UPDATE public.support_tickets SET status = 'open' WHERE id = 'eeeeeeee-0000-0000-0000-000000000001'$$,
    '23514',
    NULL,
    'SUPPORT-TICKETS: an open ticket with a resolution time is refused'
  );

SELECT
  throws_ok (
    $$UPDATE public.support_tickets SET notify_claimed_at = NULL WHERE id = 'eeeeeeee-0000-0000-0000-000000000001'$$,
    '23514',
    NULL,
    'SUPPORT-TICKETS: a sent notification without its claim time is refused'
  );

DELETE FROM public.support_tickets
WHERE
  id = 'eeeeeeee-0000-0000-0000-000000000001';

-- =====================================================================
-- Section 3: the writer's rights
-- =====================================================================
SELECT
  ok (
    has_function_privilege(
      'anon',
      'public.file_support_ticket(uuid, uuid, text, text, text, public.entity_type, uuid, text, jsonb, text, integer)',
      'EXECUTE'
    ),
    'SUPPORT-TICKETS: anon can execute file_support_ticket'
  );

SELECT
  ok (
    has_function_privilege(
      'authenticated',
      'public.file_support_ticket(uuid, uuid, text, text, text, public.entity_type, uuid, text, jsonb, text, integer)',
      'EXECUTE'
    ),
    'SUPPORT-TICKETS: authenticated can execute file_support_ticket'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'service_role',
      'public.file_support_ticket(uuid, uuid, text, text, text, public.entity_type, uuid, text, jsonb, text, integer)',
      'EXECUTE'
    ),
    'SUPPORT-TICKETS: the service role cannot execute file_support_ticket'
  );

SELECT
  ok (
    (
      SELECT
        p.prosecdef
        AND p.proconfig @> ARRAY['search_path=""']
      FROM
        pg_proc p
      WHERE
        p.oid = 'public.file_support_ticket(uuid, uuid, text, text, text, public.entity_type, uuid, text, jsonb, text, integer)'::regprocedure
    ),
    'SUPPORT-TICKETS: file_support_ticket is SECURITY DEFINER with an empty search_path'
  );

-- =====================================================================
-- Section 4: an anonymous filing
-- =====================================================================
SELECT
  set_test_user ('anon');

SELECT
  pg_temp.client ('198.51.100.1');

SELECT
  matches (
    pg_temp.file (
      test_id ('project_a'),
      'eeeeeeee-0000-0000-0001-000000000001',
      'I cannot sign in',
      pg_temp.full_context (),
      'candidate',
      test_id ('candidate_a')
    ) ->> 'reference',
    '^[0-9A-HJKMNP-TV-Z]{8}$',
    'SUPPORT-TICKETS: an anonymous filing answers an eight-character Crockford base32 reference'
  );

SELECT
  is (
    pg_temp.ticket ('eeeeeeee-0000-0000-0001-000000000001'),
    jsonb_build_object(
      'project_id',
      test_id ('project_a'),
      'status',
      'open',
      'reporter_user_id',
      NULL,
      'entity_type',
      NULL,
      'entity_id',
      NULL,
      'reply_verified',
      false
    ),
    'SUPPORT-TICKETS: an anonymous ticket is open in its project with no reporter, and the entity it named is dropped'
  );

-- =====================================================================
-- Section 5: a signed-in filing
-- =====================================================================
SELECT
  set_test_user ('authenticated', test_user_id ('candidate_a'));

SELECT
  pg_temp.client ('198.51.100.2');

SELECT
  pg_temp.file (
    test_id ('project_a'),
    'eeeeeeee-0000-0000-0002-000000000001',
    'My profile will not save',
    '{}'::jsonb,
    'candidate',
    test_id ('candidate_a'),
    'CANDIDATE_A@test.com'
  );

SELECT
  is (
    pg_temp.ticket ('eeeeeeee-0000-0000-0002-000000000001'),
    jsonb_build_object(
      'project_id',
      test_id ('project_a'),
      'status',
      'open',
      'reporter_user_id',
      test_user_id ('candidate_a'),
      'entity_type',
      'candidate',
      'entity_id',
      test_id ('candidate_a'),
      'reply_verified',
      true
    ),
    'SUPPORT-TICKETS: a contestant''s ticket names them, keeps the entity they edit, and their own confirmed address in another case is verified'
  );

SELECT
  pg_temp.file (
    test_id ('project_a'),
    'eeeeeeee-0000-0000-0002-000000000002',
    'Not my candidate',
    '{}'::jsonb,
    'candidate',
    test_id ('candidate_a2'),
    'someone@example.org'
  );

SELECT
  is (
    pg_temp.ticket ('eeeeeeee-0000-0000-0002-000000000002'),
    jsonb_build_object(
      'project_id',
      test_id ('project_a'),
      'status',
      'open',
      'reporter_user_id',
      test_user_id ('candidate_a'),
      'entity_type',
      NULL,
      'entity_id',
      NULL,
      'reply_verified',
      false
    ),
    'SUPPORT-TICKETS: an entity the caller does not edit is stored as NULL without a refusal, and another address is not verified'
  );

-- =====================================================================
-- Section 6: the context
-- =====================================================================
SELECT
  set_test_user ('anon');

SELECT
  pg_temp.client ('198.51.100.3');

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.file (%L, 'eeeeeeee-0000-0000-0003-000000000001', 'Help', '{"user_id": "cccccccc-cccc-cccc-cccc-000000000003"}'::jsonb)$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'SUPPORT-TICKETS: a context key outside the closed list, a user id, is refused'
  );

SELECT
  is (
    pg_temp.tickets_of (
      ARRAY['eeeeeeee-0000-0000-0003-000000000001'::uuid]
    ),
    0::bigint,
    'SUPPORT-TICKETS: the refused filing wrote no row'
  );

SELECT
  is (
    octet_length(pg_temp.context_of (4096)::text),
    4096,
    'SUPPORT-TICKETS: the boundary context is exactly 4,096 bytes in its text form'
  );

SELECT
  matches (
    pg_temp.file (
      test_id ('project_a'),
      'eeeeeeee-0000-0000-0003-000000000002',
      'Help',
      pg_temp.context_of (4096)
    ) ->> 'reference',
    '^[0-9A-HJKMNP-TV-Z]{8}$',
    'SUPPORT-TICKETS: a context of exactly 4,096 bytes is filed'
  );

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.file (%L, 'eeeeeeee-0000-0000-0003-000000000003', 'Help', pg_temp.context_of (4097))$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'SUPPORT-TICKETS: a context of 4,097 bytes is refused'
  );

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.file (%L, 'eeeeeeee-0000-0000-0003-000000000004', 'Help', pg_temp.context_of (5000))$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'SUPPORT-TICKETS: a context of 5,000 bytes is refused'
  );

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.file (%L, 'eeeeeeee-0000-0000-0003-000000000005', 'Help', '{"app": "robot"}'::jsonb)$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'SUPPORT-TICKETS: an app outside voter, contestant and admin is refused'
  );

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.file (%L, 'eeeeeeee-0000-0000-0003-000000000006', 'Help', jsonb_build_object('election_ids', (SELECT jsonb_agg(gen_random_uuid()) FROM generate_series(1, 6))))$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'SUPPORT-TICKETS: six election ids are refused'
  );

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.file (%L, 'eeeeeeee-0000-0000-0003-000000000007', 'Help', '{"error_status": 302}'::jsonb)$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'SUPPORT-TICKETS: an error status outside 400 to 599 is refused'
  );

-- =====================================================================
-- Section 7: the message, the category and the entity pair
-- =====================================================================
SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.file (%L, 'eeeeeeee-0000-0000-0004-000000000001', repeat('m', 4001))$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'SUPPORT-TICKETS: a message of 4,001 characters is refused'
  );

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.file (%L, 'eeeeeeee-0000-0000-0004-000000000002', E' \n\t ')$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'SUPPORT-TICKETS: a message of white space only is refused'
  );

SELECT
  pg_temp.file (
    test_id ('project_a'),
    'eeeeeeee-0000-0000-0004-000000000003',
    E'Line one\x07\nline two'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        message
      FROM
        public.support_tickets
      WHERE
        client_token = 'eeeeeeee-0000-0000-0004-000000000003'
    ),
    E'Line one\nline two',
    'SUPPORT-TICKETS: control characters other than newline and tab are removed from the message'
  );

SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.file (%L, 'eeeeeeee-0000-0000-0004-000000000004', 'Help', p_category => 'billing')$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'SUPPORT-TICKETS: a category outside the closed list is refused'
  );

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.file (%L, 'eeeeeeee-0000-0000-0004-000000000005', 'Help', p_entity_type => 'candidate')$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'SUPPORT-TICKETS: an entity type without an id is refused'
  );

-- =====================================================================
-- Section 8: the project
-- =====================================================================
SELECT
  throws_ok (
    $$SELECT pg_temp.file (NULL, 'eeeeeeee-0000-0000-0005-000000000001')$$,
    'OV105',
    NULL,
    'SUPPORT-TICKETS: a NULL project is refused with OV105'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.file ('aaaaaaaa-0000-0000-0000-00000000dead', 'eeeeeeee-0000-0000-0005-000000000002')$$,
    'OV105',
    NULL,
    'SUPPORT-TICKETS: an unknown project is refused with OV105'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.file ('aaaaaaaa-0000-0000-0000-000000000982', 'eeeeeeee-0000-0000-0005-000000000003')$$,
    'OV105',
    NULL,
    'SUPPORT-TICKETS: an archived project is refused with OV105'
  );

SELECT
  is (
    pg_temp.tickets_of (
      ARRAY[
        'eeeeeeee-0000-0000-0005-000000000001'::uuid,
        'eeeeeeee-0000-0000-0005-000000000002'::uuid,
        'eeeeeeee-0000-0000-0005-000000000003'::uuid
      ]
    ),
    0::bigint,
    'SUPPORT-TICKETS: the refused filings wrote no row'
  );

SELECT
  pg_temp.file (
    'aaaaaaaa-0000-0000-0000-000000000981',
    'eeeeeeee-0000-0000-0005-000000000004'
  );

SELECT
  is (
    pg_temp.ticket ('eeeeeeee-0000-0000-0005-000000000004') ->> 'project_id',
    'aaaaaaaa-0000-0000-0000-000000000981',
    'SUPPORT-TICKETS: a suspended project takes tickets'
  );

-- =====================================================================
-- Section 9: bots
-- =====================================================================
SELECT
  pg_temp.client ('198.51.100.30');

SELECT
  matches (
    pg_temp.file (
      test_id ('project_a'),
      'eeeeeeee-0000-0000-0006-000000000001',
      p_trap => 'x'
    ) ->> 'reference',
    '^[0-9A-HJKMNP-TV-Z]{8}$',
    'SUPPORT-TICKETS: a filled trap field answers a reference as a success does'
  );

SELECT
  is (
    pg_temp.tickets_of (
      ARRAY['eeeeeeee-0000-0000-0006-000000000001'::uuid]
    ) + pg_temp.throttle ('support%198.51.100.30'),
    0::bigint,
    'SUPPORT-TICKETS: a filled trap field writes no ticket and takes nothing'
  );

SELECT
  matches (
    pg_temp.file (
      test_id ('project_a'),
      'eeeeeeee-0000-0000-0006-000000000002',
      p_fill_ms => 1000
    ) ->> 'reference',
    '^[0-9A-HJKMNP-TV-Z]{8}$',
    'SUPPORT-TICKETS: a fill time under three seconds answers a reference as a success does'
  );

SELECT
  is (
    pg_temp.tickets_of (
      ARRAY['eeeeeeee-0000-0000-0006-000000000002'::uuid]
    ) + pg_temp.throttle ('support%198.51.100.30'),
    0::bigint,
    'SUPPORT-TICKETS: a fill time under three seconds writes no ticket and takes nothing'
  );

-- =====================================================================
-- Section 10: a retried filing of one draft
-- =====================================================================
SELECT
  pg_temp.client ('198.51.100.40');

SELECT
  is (
    pg_temp.file (
      test_id ('project_a'),
      'eeeeeeee-0000-0000-0007-000000000001'
    ) ->> 'reference',
    pg_temp.file (
      test_id ('project_a'),
      'eeeeeeee-0000-0000-0007-000000000001'
    ) ->> 'reference',
    'SUPPORT-TICKETS: a repeated client token answers the first ticket''s reference'
  );

-- A bigint advisory lock is listed as its high and low halves in classid and objid.
SELECT
  ok (
    EXISTS (
      SELECT
        1
      FROM
        pg_locks l
      WHERE
        l.locktype = 'advisory'
        AND l.pid = pg_backend_pid()
        AND l.objsubid = 1
        AND ((l.classid::bigint << 32) | l.objid::bigint) = hashtext (
          'support-token:' || test_id ('project_a')::text || ':eeeeeeee-0000-0000-0007-000000000001'
        )::bigint
    ),
    'SUPPORT-TICKETS: a filing holds the lock of its project and client token until its transaction ends'
  );

SELECT
  is (
    pg_temp.tickets_of (
      ARRAY['eeeeeeee-0000-0000-0007-000000000001'::uuid]
    ),
    1::bigint,
    'SUPPORT-TICKETS: a repeated client token writes no second ticket'
  );

SELECT
  is (
    pg_temp.throttle (
      'support:' || test_id ('project_a')::text || ':198.51.100.40'
    ),
    1::bigint,
    'SUPPORT-TICKETS: a repeated client token takes no second slot'
  );

-- =====================================================================
-- Section 11: the per-caller limit
-- =====================================================================
SELECT
  pg_temp.client ('198.51.100.50');

SELECT
  is (
    (
      SELECT
        count(
          pg_temp.file (
            test_id ('project_a'),
            gen_random_uuid(),
            'Limit probe'
          )
        )
      FROM
        generate_series(1, 3)
    ),
    3::bigint,
    'SUPPORT-TICKETS: three filings from one address in ten minutes are taken'
  );

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.file (%L, gen_random_uuid(), 'Limit probe')$$,
      test_id ('project_a')
    ),
    'OV107',
    NULL,
    'SUPPORT-TICKETS: the fourth filing from one address in ten minutes is refused with OV107'
  );

SELECT
  is (
    pg_temp.tickets_where ('Limit probe'),
    3::bigint,
    'SUPPORT-TICKETS: the refused fourth filing wrote no row'
  );

SELECT
  pg_temp.client ('198.51.100.51');

SELECT
  matches (
    pg_temp.file (
      test_id ('project_a'),
      gen_random_uuid(),
      'Limit probe'
    ) ->> 'reference',
    '^[0-9A-HJKMNP-TV-Z]{8}$',
    'SUPPORT-TICKETS: another address is still taken'
  );

-- =====================================================================
-- Section 12: the per-project ceiling
-- =====================================================================
SELECT
  reset_role ();

DELETE FROM private.access_throttle
WHERE
  key LIKE 'support%';

-- Thirty filings, each from its own address, as the current role.
CREATE FUNCTION pg_temp.file_from_many (p_count integer) RETURNS bigint LANGUAGE plpgsql AS $fn$
DECLARE
  v_filed bigint := 0;
BEGIN
  FOR i IN 1..p_count LOOP
    PERFORM pg_temp.client('198.51.100.' || (100 + i)::text);
    IF pg_temp.file('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', gen_random_uuid(), 'Ceiling probe') ? 'reference' THEN
      v_filed := v_filed + 1;
    END IF;
  END LOOP;
  RETURN v_filed;
END;
$fn$;

SELECT
  set_test_user ('anon');

SELECT
  is (
    pg_temp.file_from_many (30),
    30::bigint,
    'SUPPORT-TICKETS: thirty filings in a project in an hour are taken'
  );

SELECT
  pg_temp.client ('198.51.100.200');

SELECT
  throws_ok (
    format(
      $$SELECT pg_temp.file (%L, gen_random_uuid(), 'Ceiling probe')$$,
      test_id ('project_a')
    ),
    'OV107',
    NULL,
    'SUPPORT-TICKETS: the thirty-first filing in a project in an hour is refused with OV107'
  );

SELECT
  is (
    pg_temp.tickets_where ('Ceiling probe'),
    30::bigint,
    'SUPPORT-TICKETS: the refused thirty-first filing wrote no row'
  );

-- =====================================================================
-- Section 12b: the lazy retention purge
-- =====================================================================
SELECT
  reset_role ();

INSERT INTO
  public.support_tickets (
    id,
    project_id,
    reference,
    client_token,
    status,
    category,
    message,
    resolved_at
  )
VALUES
  (
    'eeeeeeee-0000-0000-0000-000000000002',
    'aaaaaaaa-0000-0000-0000-000000000981',
    'ZZZ00001',
    gen_random_uuid(),
    'resolved',
    'other',
    'Due for the purge',
    now() - interval '181 days'
  );

SELECT
  set_test_user ('anon');

SELECT
  pg_temp.client ('198.51.100.201');

SELECT
  pg_temp.file (
    'aaaaaaaa-0000-0000-0000-000000000981',
    gen_random_uuid()
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        jsonb_build_object(
          'message',
          message,
          'purged',
          purged_at IS NOT NULL
        )
      FROM
        public.support_tickets
      WHERE
        id = 'eeeeeeee-0000-0000-0000-000000000002'
    ),
    jsonb_build_object('message', NULL, 'purged', true),
    'SUPPORT-TICKETS: a filing purges a ticket resolved more than 180 days ago'
  );

-- =====================================================================
-- Section 13: the feedback caps on insert
-- =====================================================================
SELECT
  reset_role ();

SELECT
  trigger_is (
    'public',
    'feedback',
    'enforce_feedback_shape',
    'public',
    'enforce_feedback_shape',
    'FEEDBACK-SHAPE: public.feedback carries the enforce_feedback_shape trigger'
  );

SELECT
  is (
    (
      SELECT
        t.tgtype::integer
      FROM
        pg_trigger t
      WHERE
        t.tgrelid = 'public.feedback'::regclass
        AND t.tgname = 'enforce_feedback_shape'
    ),
    7,
    'FEEDBACK-SHAPE: the trigger is BEFORE INSERT FOR EACH ROW only, so a stored row is never rewritten'
  );

SELECT
  set_test_user ('anon');

SELECT
  pg_temp.client ('198.51.100.211');

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.feedback (project_id, rating) VALUES (%L, 0)$$,
      test_id ('project_a')
    ),
    '23514',
    NULL,
    'FEEDBACK-SHAPE: a rating of 0 is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.feedback (project_id, rating) VALUES (%L, 6)$$,
      test_id ('project_a')
    ),
    '23514',
    NULL,
    'FEEDBACK-SHAPE: a rating of 6 is refused'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO public.feedback (project_id, rating) VALUES (%L, 5)$$,
      test_id ('project_a')
    ),
    'FEEDBACK-SHAPE: a rating of 5 is stored'
  );

SELECT
  pg_temp.client ('198.51.100.212');

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.feedback (project_id, description) VALUES (%L, repeat('d', 4001))$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'FEEDBACK-SHAPE: a description of 4,001 characters is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.feedback (project_id, rating, url) VALUES (%L, 4, repeat('u', 257))$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'FEEDBACK-SHAPE: a url of 257 characters is refused'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.feedback (project_id, rating, user_agent) VALUES (%L, 4, repeat('a', 513))$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'FEEDBACK-SHAPE: a user agent of 513 characters is refused'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO public.feedback (project_id, description, date) VALUES (%L, 'Date probe ahead', now() + interval '2 days')$$,
      test_id ('project_a')
    ),
    'FEEDBACK-SHAPE: a client date two days ahead is stored'
  );

SELECT
  pg_temp.client ('198.51.100.213');

SELECT
  lives_ok (
    format(
      $$INSERT INTO public.feedback (project_id, description, date) VALUES (%L, 'Date probe near', now() - interval '1 hour')$$,
      test_id ('project_a')
    ),
    'FEEDBACK-SHAPE: a client date an hour back is stored'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO public.feedback (project_id, description) VALUES (%L, 'Description only')$$,
      test_id ('project_a')
    ),
    'FEEDBACK-SHAPE: a row with a description and no rating is stored'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        date
      FROM
        public.feedback
      WHERE
        description = 'Date probe ahead'
    ),
    now(),
    'FEEDBACK-SHAPE: a client date more than a day off is stored as the time of the insert'
  );

SELECT
  is (
    (
      SELECT
        date
      FROM
        public.feedback
      WHERE
        description = 'Date probe near'
    ),
    now() - interval '1 hour',
    'FEEDBACK-SHAPE: a client date within a day is stored as sent'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.feedback
      WHERE
        project_id = test_id ('project_a')
        AND rating = 5
        AND description IS NULL
    ),
    1::bigint,
    'FEEDBACK-SHAPE: the rating-only row is stored'
  );

-- =====================================================================
-- Section 14: a filed ticket asks support-notify once
-- =====================================================================
SELECT
  reset_role ();

DELETE FROM private.access_throttle
WHERE
  key LIKE 'support%';

-- The queue's last request id before this section, so earlier filings' requests are not counted.
CREATE TEMP TABLE notify_mark ON
COMMIT
DROP AS
SELECT
  COALESCE(max(q.id), 0) AS id
FROM
  net.http_request_queue q;

-- The support-notify requests queued since the mark, read as the owner whatever the current role.
CREATE FUNCTION pg_temp.notify_requests () RETURNS SETOF net.http_request_queue LANGUAGE sql SECURITY DEFINER AS $fn$
  SELECT q.*
  FROM net.http_request_queue q
  WHERE q.id > (SELECT m.id FROM notify_mark m)
    AND q.url LIKE '%/functions/v1/support-notify'
  ORDER BY q.id;
$fn$;

CREATE FUNCTION pg_temp.ticket_id (p_token uuid) RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $fn$
  SELECT t.id FROM public.support_tickets t WHERE t.client_token = p_token;
$fn$;

SELECT
  pg_temp.client ('198.51.100.90');

SELECT
  set_test_user ('anon');

SELECT
  pg_temp.file (
    test_id ('project_a'),
    'eeeeeeee-0000-0000-0014-000000000001'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        pg_temp.notify_requests ()
    ),
    1::bigint,
    'SUPPORT-NOTIFY-QUEUE: an anonymous filing queues exactly one request to /functions/v1/support-notify'
  );

SELECT
  is (
    (
      SELECT
        convert_from(r.body, 'UTF8')::jsonb
      FROM
        pg_temp.notify_requests () r
    ),
    jsonb_build_object(
      'ticket_id',
      pg_temp.ticket_id ('eeeeeeee-0000-0000-0014-000000000001')
    ),
    'SUPPORT-NOTIFY-QUEUE: the request''s body is the new ticket''s id and nothing else'
  );

SELECT
  is (
    (
      SELECT
        r.method::text || ' ' || r.url || ' ' || r.timeout_milliseconds::text
      FROM
        pg_temp.notify_requests () r
    ),
    'POST ' || (
      SELECT
        value
      FROM
        public.storage_config
      WHERE
        key = 'supabase_url'
    ) || '/functions/v1/support-notify 60000',
    'SUPPORT-NOTIFY-QUEUE: the request is a POST to the configured Supabase URL with a timeout of 60000 milliseconds'
  );

SELECT
  is (
    (
      SELECT
        r.headers
      FROM
        pg_temp.notify_requests () r
    ),
    jsonb_build_object(
      'Content-Type',
      'application/json',
      'Authorization',
      'Bearer ' || (
        SELECT
          value
        FROM
          public.storage_config
        WHERE
          key = 'secret_key'
      )
    ),
    'SUPPORT-NOTIFY-QUEUE: the seed''s legacy service-role key is sent as a Bearer token'
  );

SELECT
  set_test_user ('anon');

SELECT
  pg_temp.file (
    test_id ('project_a'),
    'eeeeeeee-0000-0000-0014-000000000002',
    p_trap => 'x'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        pg_temp.notify_requests ()
    ),
    1::bigint,
    'SUPPORT-NOTIFY-QUEUE: a filing answered as a bot queues no request'
  );

-- A secret key of the new kind goes in the apikey header.
UPDATE public.storage_config
SET
  value = 'sb_secret_support_notify_probe'
WHERE
  key = 'secret_key';

SELECT
  set_test_user ('anon');

SELECT
  pg_temp.file (
    test_id ('project_a'),
    'eeeeeeee-0000-0000-0014-000000000003'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        r.headers
      FROM
        pg_temp.notify_requests () r
      ORDER BY
        r.id DESC
      LIMIT
        1
    ),
    jsonb_build_object(
      'Content-Type',
      'application/json',
      'apikey',
      'sb_secret_support_notify_probe'
    ),
    'SUPPORT-NOTIFY-QUEUE: a secret key beginning sb_ is sent as apikey, with no Authorization header'
  );

-- Without the URL row the filing still succeeds and nothing is queued.
DELETE FROM public.storage_config
WHERE
  key = 'supabase_url';

SELECT
  set_test_user ('anon');

SELECT
  matches (
    pg_temp.file (
      test_id ('project_a'),
      'eeeeeeee-0000-0000-0014-000000000004'
    ) ->> 'reference',
    '^[0-9A-HJKMNP-TV-Z]{8}$',
    'SUPPORT-NOTIFY-QUEUE: with no supabase_url in storage_config a filing still answers its reference'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        pg_temp.notify_requests ()
    ) || ' ' || (
      pg_temp.ticket_id ('eeeeeeee-0000-0000-0014-000000000004') IS NOT NULL
    )::text,
    '2 true',
    'SUPPORT-NOTIFY-QUEUE: with no supabase_url the ticket is stored and no request is queued'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
