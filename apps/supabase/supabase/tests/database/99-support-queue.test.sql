-- 99-support-queue.test.sql: the support ticket queue, per project and across projects
--
-- Section 1 asserts public.admin_support_tickets: the page oldest first with its envelope for a project admin who opted in, a project editor and an account admin; the refusals (42501 for a caller without `feedback.read` and for anon, 22023 for an unknown status or category, asked before authority); the search over the reference, the message and the ticket id; the status and category filters; the paging and its clamps, an offset past the last row answering empty rows with the true total.
--
-- Section 2 asserts public.admin_support_tickets_across: its `ticket` objects equal to the per-project rows for one project; a project outside the working set contributes nothing and raises nothing; the `projects` list.
--
-- Section 3 asserts the two projects: a ticket of project A is in no answer an admin of project B gets, and the reverse.
--
-- Every assertion's description begins with `SUPPORT-QUEUE: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 112-admin-contact-opt-ins.sql (private.admin_contact_opt_ins)
-- - 113-support-tickets.sql (public.support_tickets)
-- - 513-support-ticket-rpcs.sql (the queue functions)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (32);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- Identities the fixture lacks: a project editor of project A and a user with no grant.
CREATE FUNCTION pg_temp.uid (p_name text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $fn$
  SELECT CASE p_name
    WHEN 'project_editor_a' THEN 'cccccccc-cccc-cccc-cccc-000000000991'::uuid
    WHEN 'nobody' THEN 'cccccccc-cccc-cccc-cccc-000000000992'::uuid
    ELSE test_user_id (p_name)
  END;
$fn$;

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
SELECT
  pg_temp.uid (n),
  '00000000-0000-0000-0000-000000000000',
  'queue_' || n || '@test.com',
  '',
  'authenticated',
  'authenticated',
  now(),
  '{}'::jsonb,
  '{}'::jsonb,
  now(),
  now()
FROM
  unnest(ARRAY['project_editor_a', 'nobody']) AS n;

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    pg_temp.uid ('project_editor_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  );

-- The project admin of A has opted in to the project's ticket notifications.
INSERT INTO
  private.admin_contact_opt_ins (project_id, user_id)
VALUES
  (test_id ('project_a'), test_user_id ('admin_a'));

-- Four tickets in A, an hour or less apart, and one in B.
CREATE FUNCTION pg_temp.tid (p_n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $fn$
  SELECT ('eeeeeeee-0000-0000-0099-' || lpad(p_n::text, 12, '0'))::uuid;
$fn$;

INSERT INTO
  public.support_tickets (
    id,
    project_id,
    reference,
    client_token,
    created_at,
    status,
    category,
    message,
    reply_email,
    entity_type,
    entity_id,
    resolved_at
  )
VALUES
  (
    pg_temp.tid (1),
    test_id ('project_a'),
    'AAAA0001',
    gen_random_uuid(),
    now() - interval '3 hours',
    'open',
    'sign-in',
    'Cannot sign in zebrafind',
    'reporter_one@test.com',
    'candidate',
    test_id ('candidate_a'),
    NULL
  ),
  (
    pg_temp.tid (2),
    test_id ('project_a'),
    'AAAA0002',
    gen_random_uuid(),
    now() - interval '2 hours',
    'open',
    'technical-error',
    'The page is blank',
    NULL,
    NULL,
    NULL,
    NULL
  ),
  (
    pg_temp.tid (3),
    test_id ('project_a'),
    'AAAA0003',
    gen_random_uuid(),
    now() - interval '1 hour',
    'resolved',
    'results',
    'Results look wrong',
    NULL,
    NULL,
    NULL,
    now()
  ),
  (
    pg_temp.tid (4),
    test_id ('project_a'),
    'AAAA0004',
    gen_random_uuid(),
    now() - interval '30 minutes',
    'spam',
    'other',
    'Buy now',
    NULL,
    NULL,
    NULL,
    now()
  ),
  (
    pg_temp.tid (5),
    test_id ('project_b'),
    'BBBB0001',
    gen_random_uuid(),
    now() - interval '4 hours',
    'open',
    'other',
    'Help in B',
    NULL,
    NULL,
    NULL,
    NULL
  );

-- A ticket's row version, read as the owner whatever the current role.
CREATE FUNCTION pg_temp.version (p_id uuid) RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $fn$
  SELECT to_jsonb(t.updated_at) FROM public.support_tickets t WHERE t.id = p_id;
$fn$;

-- One page of project A's queue as the current role.
CREATE FUNCTION pg_temp.q (
  p_status text DEFAULT 'open',
  p_category text DEFAULT NULL,
  p_search text DEFAULT NULL,
  p_offset integer DEFAULT 0,
  p_limit integer DEFAULT 50,
  p_project_id uuid DEFAULT 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT public.admin_support_tickets (p_project_id, p_status, p_category, p_search, p_offset, p_limit);
$fn$;

-- The ids of an answer's rows, in order, as a comma-separated list of ticket numbers; a per-project answer's rows are tickets, an across answer's rows hold one.
CREATE FUNCTION pg_temp.ids (p_answer jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $fn$
  SELECT COALESCE(
    string_agg(ltrim(right(COALESCE(r.value -> 'ticket', r.value) ->> 'id', 12), '0'), ',' ORDER BY r.ordinality),
    ''
  )
  FROM jsonb_array_elements(p_answer -> 'rows') WITH ORDINALITY AS r (value, ordinality);
$fn$;

-- =====================================================================
-- Section 1: admin_support_tickets
-- =====================================================================
SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  is (
    pg_temp.ids (pg_temp.q ()),
    '1,2',
    'SUPPORT-QUEUE: a project admin reads the open tickets of their project, oldest first'
  );

SELECT
  is (
    pg_temp.q () - 'rows',
    jsonb_build_object(
      'total',
      2,
      'may_resolve',
      true,
      'opted_in',
      true,
      'may_opt_in',
      true,
      'default_locale',
      (
        SELECT
          default_locale
        FROM
          public.projects
        WHERE
          id = test_id ('project_a')
      )
    ),
    'SUPPORT-QUEUE: the opted-in project admin''s envelope: the total, may_resolve, opted_in, may_opt_in and the default locale'
  );

SELECT
  is (
    (
      SELECT
        array_agg(
          k
          ORDER BY
            k
        )
      FROM
        jsonb_object_keys(pg_temp.q () -> 'rows' -> 0) AS k
    ),
    ARRAY[
      'category',
      'context',
      'created_at',
      'entity',
      'id',
      'message',
      'notified_at',
      'notify_state',
      'purged',
      'reference',
      'reply_email',
      'reply_verified',
      'reporter_signed_in',
      'resolution_note',
      'resolved_at',
      'status',
      'user_agent',
      'version'
    ],
    'SUPPORT-QUEUE: a row carries exactly the listed members, and no user id'
  );

SELECT
  is (
    pg_temp.q () -> 'rows' -> 0 -> 'entity',
    jsonb_build_object(
      'type',
      'candidate',
      'id',
      test_id ('candidate_a'),
      'name',
      'Alice Alpha'
    ),
    'SUPPORT-QUEUE: a row names its entity with the entity''s name'
  );

SELECT
  is (
    pg_temp.q () -> 'rows' -> 0 -> 'version',
    pg_temp.version (pg_temp.tid (1)),
    'SUPPORT-QUEUE: a row''s version is its updated_at as JSON'
  );

SELECT
  set_test_user ('authenticated', pg_temp.uid ('project_editor_a'));

SELECT
  is (
    pg_temp.ids (pg_temp.q ()) || ' ' || (
      pg_temp.q () - 'rows' - 'total' - 'default_locale'
    )::text,
    '1,2 {"opted_in": false, "may_opt_in": false, "may_resolve": true}',
    'SUPPORT-QUEUE: a project editor reads the same rows, may resolve, has not opted in and may not'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

SELECT
  is (
    pg_temp.ids (pg_temp.q ()) || ' ' || (pg_temp.q () ->> 'may_opt_in'),
    '1,2 false',
    'SUPPORT-QUEUE: an account admin reads the rows and may not opt in, holding no direct project-admin grant'
  );

SELECT
  set_test_user ('authenticated', pg_temp.uid ('nobody'));

SELECT
  throws_ok (
    $$SELECT pg_temp.q ()$$,
    '42501',
    NULL,
    'SUPPORT-QUEUE: a user without feedback.read is refused'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.q ('closed')$$,
    '22023',
    NULL,
    'SUPPORT-QUEUE: an unknown status is refused before authority is asked'
  );

SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    $$SELECT pg_temp.q ()$$,
    '42501',
    NULL,
    'SUPPORT-QUEUE: anon is refused'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  throws_ok (
    $$SELECT pg_temp.q ('open', 'billing')$$,
    '22023',
    NULL,
    'SUPPORT-QUEUE: an unknown category is refused'
  );

SELECT
  is (
    pg_temp.ids (pg_temp.q (NULL, NULL, 'aaaa0003')),
    '3',
    'SUPPORT-QUEUE: the search finds a ticket by its reference, in any case'
  );

SELECT
  is (
    pg_temp.ids (pg_temp.q (NULL, NULL, 'ZEBRAFIND')),
    '1',
    'SUPPORT-QUEUE: the search finds a ticket by part of its message'
  );

SELECT
  is (
    pg_temp.ids (pg_temp.q (NULL, NULL, pg_temp.tid (2)::text)),
    '2',
    'SUPPORT-QUEUE: the search finds a ticket by its id'
  );

SELECT
  is (
    pg_temp.ids (pg_temp.q (NULL)) || ' ' || (pg_temp.q (NULL) ->> 'total'),
    '1,2,3,4 4',
    'SUPPORT-QUEUE: a NULL status answers every status'
  );

SELECT
  is (
    pg_temp.ids (pg_temp.q (NULL, 'results')),
    '3',
    'SUPPORT-QUEUE: the category filter answers the category''s tickets'
  );

SELECT
  is (
    pg_temp.ids (pg_temp.q (NULL, NULL, NULL, 1, 1)),
    '2',
    'SUPPORT-QUEUE: limit 1 offset 1 answers the second ticket'
  );

SELECT
  is (
    pg_temp.ids (pg_temp.q (NULL, NULL, NULL, 0, 0)),
    '1',
    'SUPPORT-QUEUE: a page size of 0 is clamped to 1'
  );

SELECT
  is (
    (
      pg_temp.q (NULL, NULL, NULL, 10, 50) - 'may_resolve' - 'opted_in' - 'may_opt_in' - 'default_locale'
    )::text,
    '{"rows": [], "total": 4}',
    'SUPPORT-QUEUE: an offset past the last ticket answers empty rows with the true total'
  );

-- =====================================================================
-- Section 2: admin_support_tickets_across
-- =====================================================================
SELECT
  is (
    (
      SELECT
        jsonb_agg(
          r.value -> 'ticket'
          ORDER BY
            r.ordinality
        )
      FROM
        jsonb_array_elements(
          public.admin_support_tickets_across (
            ARRAY[test_id ('project_a')],
            NULL,
            NULL,
            NULL,
            0,
            50
          ) -> 'rows'
        ) WITH ORDINALITY AS r (value, ordinality)
    ),
    pg_temp.q (NULL) -> 'rows',
    'SUPPORT-QUEUE: for one project, admin_support_tickets_across answers the same ticket objects as admin_support_tickets'
  );

SELECT
  is (
    (
      SELECT
        string_agg(DISTINCT r.value ->> 'project_id', ',')
      FROM
        jsonb_array_elements(
          public.admin_support_tickets_across (
            ARRAY[test_id ('project_a'), test_id ('project_b')],
            NULL,
            NULL,
            NULL,
            0,
            50
          ) -> 'rows'
        ) AS r (value)
    ),
    test_id ('project_a')::text,
    'SUPPORT-QUEUE: a project the caller cannot read contributes no row, listed or not'
  );

SELECT
  is (
    public.admin_support_tickets_across (
      ARRAY[test_id ('project_a'), test_id ('project_b')],
      NULL,
      NULL,
      NULL,
      0,
      50
    ) -> 'projects',
    jsonb_build_array(
      jsonb_build_object(
        'id',
        test_id ('project_a'),
        'name',
        'Project A',
        'default_locale',
        (
          SELECT
            default_locale
          FROM
            public.projects
          WHERE
            id = test_id ('project_a')
        ),
        'may_resolve',
        true
      )
    ),
    'SUPPORT-QUEUE: the projects list is the working set, with may_resolve'
  );

SELECT
  is (
    pg_temp.ids (
      public.admin_support_tickets_across (NULL, NULL, NULL, NULL, 0, 50)
    ),
    '1,2,3,4',
    'SUPPORT-QUEUE: a NULL project list answers every project the caller reads'
  );

SELECT
  is (
    pg_temp.ids (
      public.admin_support_tickets_across (
        ARRAY[test_id ('project_a')],
        'open',
        NULL,
        NULL,
        1,
        1
      )
    ),
    '2',
    'SUPPORT-QUEUE: the across call filters and pages as the per-project call does'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_support_tickets_across (NULL, 'closed', NULL, NULL, 0, 50)$$,
    '22023',
    NULL,
    'SUPPORT-QUEUE: the across call refuses an unknown status'
  );

-- =====================================================================
-- Section 3: two projects
-- =====================================================================
SELECT
  is (
    public.admin_support_tickets_across (
      ARRAY[test_id ('project_b')],
      NULL,
      NULL,
      NULL,
      0,
      50
    )::text,
    '{"rows": [], "total": 0, "projects": []}',
    'SUPPORT-QUEUE: project B''s tickets are in no across answer an admin of project A gets'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_b'));

SELECT
  is (
    public.admin_support_tickets_across (
      ARRAY[test_id ('project_a')],
      NULL,
      NULL,
      NULL,
      0,
      50
    )::text,
    '{"rows": [], "total": 0, "projects": []}',
    'SUPPORT-QUEUE: an admin of project B asking for project A gets no row, no project and no error'
  );

SELECT
  is (
    pg_temp.ids (
      public.admin_support_tickets_across (NULL, NULL, NULL, NULL, 0, 50)
    ),
    '5',
    'SUPPORT-QUEUE: an admin of project B reads only project B''s ticket across their projects'
  );

SELECT
  is (
    pg_temp.ids (
      pg_temp.q (NULL, NULL, NULL, 0, 50, test_id ('project_b'))
    ),
    '5',
    'SUPPORT-QUEUE: an admin of project B reads only project B''s ticket in its queue'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.q (NULL)$$,
    '42501',
    NULL,
    'SUPPORT-QUEUE: an admin of project B is refused project A''s queue'
  );

-- =====================================================================
-- Section 4: the page size's upper clamp
-- =====================================================================
SELECT
  reset_role ();

INSERT INTO
  public.support_tickets (
    project_id,
    reference,
    client_token,
    category,
    message
  )
SELECT
  test_id ('project_a'),
  'C' || lpad(i::text, 7, '0'),
  gen_random_uuid(),
  'accessibility',
  'Clamp probe'
FROM
  generate_series(1, 55) AS i;

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  is (
    jsonb_array_length(
      pg_temp.q (NULL, 'accessibility', NULL, 0, 500) -> 'rows'
    ),
    50,
    'SUPPORT-QUEUE: a page size of 500 is clamped to 50'
  );

SELECT
  is (
    (
      pg_temp.q (NULL, 'accessibility', NULL, 0, 500) ->> 'total'
    )::integer,
    55,
    'SUPPORT-QUEUE: the total counts every matching ticket past the page'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
