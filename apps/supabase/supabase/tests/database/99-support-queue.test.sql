-- 99-support-queue.test.sql: the support ticket queue, per project and across projects
--
-- Section 1 asserts public.admin_support_tickets: the page oldest first with its envelope for a project admin who opted in, a project editor and an account admin; the refusals (42501 for a caller without `feedback.read` and for anon, 22023 for an unknown status or category, asked before authority); the search over the reference, the message and the ticket id; the status and category filters; the paging and its clamps, an offset past the last row answering empty rows with the true total.
--
-- Section 2 asserts public.admin_support_tickets_across: its `ticket` objects equal to the per-project rows for one project; a project outside the working set contributes nothing and raises nothing; the `projects` list.
--
-- Section 3 asserts the two projects: a ticket of project A is in no answer an admin of project B gets, and the reverse; and that a global admin asking for both reads one queue, ordered by age, counted and paged across the two.
--
-- Section 4 asserts the page size's upper clamp.
--
-- Section 5 asserts public.admin_resolve_support_tickets: resolve, reopen and spam with each row's version compared (`changed` for a stale one, nothing written; `not-found` for another project's ticket), a ticket already closed keeping its resolution time and resolver, one address-free `support.update` audit row per changed ticket, and the refusals (22023 for a malformed argument, 42501 for a caller without `feedback.manage`).
--
-- Section 6 asserts public.admin_delete_support_tickets: a project's own tickets only, one `support.delete` audit row per ticket, 42501 without `feedback.manage` on the project, an admin of another project included, and 22023 for more than 50 ids.
--
-- Section 7 asserts the retention purge: public.purge_support_tickets erases the personal fields of the tickets resolved or marked as spam more than 180 days ago, the reporter's account, the entity and the resolution note among them, and keeps an open ticket and a younger resolution; a note added to a purged ticket is erased by the next purge, and the first purge time stays; the queue shows a purged ticket as purged.
--
-- Section 8 asserts the notification claim, public.support_ticket_claim_notification, with its sent mark and its release: for a project with two opted-in admins, one admin not opted in, one whose grant was revoked and an explicit contact equal to an opted-in address in another case, the claim answers `send` with exactly the two opted-in addresses and marks the ticket `sending`; a second claim answers `done`; the sent mark makes it `sent`; the release returns it to unnotified with `failed`; a ticket left `sending` for more than ten minutes is claimed again; none of these moves the version an admin listed; a project with a contact alone lists the contact, one with no recipient answers `no-recipient` and the ticket waits; every answer for a known ticket names its project and an unknown ticket answers `done` alone; the eleventh claim of an hour is `deferred`, and the next window's notice counts it as waiting; the three functions and the purge are the service role's alone; and nothing anon or a signed-in reporter can ask about the project holds an opted-in admin's address.
--
-- Every assertion's description begins with `SUPPORT-QUEUE: `, or `SUPPORT-NOTIFY: ` in section 8.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, test_create_user, set_test_user, reset_role)
-- - 112-admin-contact-opt-ins.sql (private.admin_contact_opt_ins)
-- - 113-support-tickets.sql (public.support_tickets)
-- - 110-admin-audit-log.sql (public.admin_audit_log)
-- - 513-support-ticket-rpcs.sql (the queue, resolve, delete and purge functions; the notification claim, sent mark and release)
-- - 512-project-settings-rpcs.sql (private.project_contact_recipients, public.project_admin_contact, the end_admin_contact_opt_in trigger)
-- - 506-invitation-rpcs.sql (private.access_throttle)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (95);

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

SELECT
  test_create_user (pg_temp.uid (n), 'queue_' || n || '@test.com')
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
      'notify_claimed_at',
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

SELECT
  set_test_user ('authenticated', test_user_id ('super_admin'));

SELECT
  is (
    (
      SELECT
        pg_temp.ids (r.reply) || ' of ' || (r.reply ->> 'total')
      FROM
        (
          SELECT
            public.admin_support_tickets_across (
              ARRAY[test_id ('project_a'), test_id ('project_b')],
              NULL,
              NULL,
              NULL,
              0,
              50
            ) AS reply
        ) AS r
    ),
    '5,1,2,3,4 of 5',
    'SUPPORT-QUEUE: a global admin reads the tickets of both projects oldest first, whichever project they are of, with their total'
  );

SELECT
  is (
    pg_temp.ids (
      public.admin_support_tickets_across (
        ARRAY[test_id ('project_a'), test_id ('project_b')],
        NULL,
        NULL,
        NULL,
        0,
        2
      )
    ),
    '5,1',
    'SUPPORT-QUEUE: a page of two holds the two oldest tickets of the two projects together'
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
        public.project_default_locale (test_id ('project_a')),
        'may_resolve',
        true
      ),
      jsonb_build_object(
        'id',
        test_id ('project_b'),
        'name',
        'Project B',
        'default_locale',
        public.project_default_locale (test_id ('project_b')),
        'may_resolve',
        true
      )
    ),
    'SUPPORT-QUEUE: the projects list of a global admin holds both projects by name, each with may_resolve'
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

-- =====================================================================
-- Section 5: admin_resolve_support_tickets
-- =====================================================================
SELECT
  reset_role ();

-- A ticket's admin-facing state, read as the owner whatever the current role.
CREATE FUNCTION pg_temp.state (p_id uuid) RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $fn$
  SELECT jsonb_build_object(
    'status', t.status,
    'resolved_at', t.resolved_at,
    'resolved_by', t.resolved_by,
    'resolution_note', t.resolution_note
  )
  FROM public.support_tickets t
  WHERE t.id = p_id;
$fn$;

-- The audit rows of a support action in project A, read as the owner.
CREATE FUNCTION pg_temp.audit (p_action text) RETURNS bigint LANGUAGE sql SECURITY DEFINER AS $fn$
  SELECT count(*) FROM public.admin_audit_log l WHERE l.project_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' AND l.action = p_action;
$fn$;

-- An item of a resolve call: a ticket with its current version.
CREATE FUNCTION pg_temp.item (p_id uuid) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_build_object('id', p_id, 'version', pg_temp.version (p_id));
$fn$;

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  is (
    public.admin_resolve_support_tickets (
      test_id ('project_a'),
      jsonb_build_array(
        pg_temp.item (pg_temp.tid (1)),
        pg_temp.item (pg_temp.tid (2))
      ),
      'resolved',
      'Fixed it'
    ),
    jsonb_build_array(
      jsonb_build_object('id', pg_temp.tid (1), 'outcome', 'done'),
      jsonb_build_object('id', pg_temp.tid (2), 'outcome', 'done')
    ),
    'SUPPORT-QUEUE: a project admin resolves two open tickets with their versions'
  );

SELECT
  is (
    pg_temp.state (pg_temp.tid (1)),
    jsonb_build_object(
      'status',
      'resolved',
      'resolved_at',
      now(),
      'resolved_by',
      test_user_id ('admin_a'),
      'resolution_note',
      'Fixed it'
    ),
    'SUPPORT-QUEUE: a resolved ticket records when, by whom and the note'
  );

SELECT
  is (
    pg_temp.audit ('support.update'),
    2::bigint,
    'SUPPORT-QUEUE: each resolved ticket has one support.update audit row'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        jsonb_build_object(
          'actor_id',
          l.actor_id,
          'fields',
          l.fields,
          'details',
          l.details
        )
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'support.update'
        AND l.details ->> 'ticket_id' = pg_temp.tid (1)::text
    ),
    jsonb_build_object(
      'actor_id',
      test_user_id ('admin_a'),
      'fields',
      ARRAY[
        'status',
        'resolved_at',
        'resolved_by',
        'resolution_note'
      ],
      'details',
      jsonb_build_object(
        'ticket_id',
        pg_temp.tid (1),
        'status',
        'resolved'
      )
    ),
    'SUPPORT-QUEUE: the audit row names the actor, the changed columns, the ticket and the status'
  );

SELECT
  ok (
    NOT EXISTS (
      SELECT
        1
      FROM
        public.admin_audit_log l
      WHERE
        l.action LIKE 'support.%'
        AND (
          l.details::text LIKE '%@%'
          OR l.details::text LIKE '%Fixed it%'
          OR array_to_string(l.fields, ',') LIKE '%@%'
        )
    ),
    'SUPPORT-QUEUE: no support audit row holds an address or the note'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  is (
    public.admin_resolve_support_tickets (
      test_id ('project_a'),
      jsonb_build_array(
        jsonb_build_object(
          'id',
          pg_temp.tid (2),
          'version',
          '2000-01-01T00:00:00+00:00'
        )
      ),
      'spam',
      NULL
    ),
    jsonb_build_array(
      jsonb_build_object('id', pg_temp.tid (2), 'outcome', 'changed')
    ),
    'SUPPORT-QUEUE: a stale version answers changed'
  );

SELECT
  is (
    (pg_temp.state (pg_temp.tid (2)) ->> 'status') || ' ' || pg_temp.audit ('support.update'),
    'resolved 2',
    'SUPPORT-QUEUE: a stale version writes nothing and no audit row'
  );

SELECT
  is (
    public.admin_resolve_support_tickets (
      test_id ('project_a'),
      jsonb_build_array(pg_temp.item (pg_temp.tid (5))),
      'resolved',
      NULL
    ),
    jsonb_build_array(
      jsonb_build_object('id', pg_temp.tid (5), 'outcome', 'not-found')
    ),
    'SUPPORT-QUEUE: another project''s ticket answers not-found'
  );

SELECT
  is (
    pg_temp.state (pg_temp.tid (5)) ->> 'status',
    'open',
    'SUPPORT-QUEUE: another project''s ticket is left as it was'
  );

SELECT
  public.admin_resolve_support_tickets (
    test_id ('project_a'),
    jsonb_build_array(pg_temp.item (pg_temp.tid (1))),
    'open',
    NULL
  );

SELECT
  is (
    pg_temp.state (pg_temp.tid (1)),
    jsonb_build_object(
      'status',
      'open',
      'resolved_at',
      NULL,
      'resolved_by',
      NULL,
      'resolution_note',
      'Fixed it'
    ),
    'SUPPORT-QUEUE: reopening clears resolved_at and resolved_by and keeps the note'
  );

SELECT
  public.admin_resolve_support_tickets (
    test_id ('project_a'),
    jsonb_build_array(pg_temp.item (pg_temp.tid (1))),
    'spam',
    NULL
  );

SELECT
  is (
    (
      pg_temp.state (pg_temp.tid (1)) - 'resolution_note'
    ),
    jsonb_build_object(
      'status',
      'spam',
      'resolved_at',
      now(),
      'resolved_by',
      test_user_id ('admin_a')
    ),
    'SUPPORT-QUEUE: marking as spam sets resolved_at and resolved_by'
  );

-- A ticket another admin resolved 100 days ago; now() stands still in the transaction, so the owner sets the time back.
SELECT
  reset_role ();

UPDATE public.support_tickets
SET
  resolved_at = now() - interval '100 days',
  resolved_by = pg_temp.uid ('project_editor_a')
WHERE
  id = pg_temp.tid (3);

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  is (
    public.admin_resolve_support_tickets (
      test_id ('project_a'),
      jsonb_build_array(pg_temp.item (pg_temp.tid (3))),
      'resolved',
      'A later note'
    ),
    jsonb_build_array(
      jsonb_build_object('id', pg_temp.tid (3), 'outcome', 'done')
    ),
    'SUPPORT-QUEUE: a resolved ticket is resolved again with a note'
  );

SELECT
  is (
    pg_temp.state (pg_temp.tid (3)),
    jsonb_build_object(
      'status',
      'resolved',
      'resolved_at',
      now() - interval '100 days',
      'resolved_by',
      pg_temp.uid ('project_editor_a'),
      'resolution_note',
      'A later note'
    ),
    'SUPPORT-QUEUE: resolving a resolved ticket keeps its first resolution time and resolver'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        jsonb_agg(to_jsonb(l.fields))
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'support.update'
        AND l.details ->> 'ticket_id' = pg_temp.tid (3)::text
    ),
    '[["resolution_note"]]'::jsonb,
    'SUPPORT-QUEUE: its audit row names the note alone'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  public.admin_resolve_support_tickets (
    test_id ('project_a'),
    jsonb_build_array(pg_temp.item (pg_temp.tid (3))),
    'spam',
    NULL
  );

SELECT
  is (
    pg_temp.state (pg_temp.tid (3)) - 'resolution_note',
    jsonb_build_object(
      'status',
      'spam',
      'resolved_at',
      now() - interval '100 days',
      'resolved_by',
      pg_temp.uid ('project_editor_a')
    ),
    'SUPPORT-QUEUE: a change from resolved to spam keeps both too'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_resolve_support_tickets (%L, (SELECT jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'version', 'x')) FROM generate_series(1, 51)), 'resolved', NULL)$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'SUPPORT-QUEUE: fifty-one items are refused'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_resolve_support_tickets (%L, jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'version', 'x')), 'closed', NULL)$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'SUPPORT-QUEUE: an unknown status is refused'
  );

SELECT
  set_test_user ('authenticated', pg_temp.uid ('nobody'));

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_resolve_support_tickets (%L, jsonb_build_array(jsonb_build_object('id', %L, 'version', 'x')), 'resolved', NULL)$$,
      test_id ('project_a'),
      pg_temp.tid (2)
    ),
    '42501',
    NULL,
    'SUPPORT-QUEUE: a user without feedback.manage cannot resolve'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_b'));

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_resolve_support_tickets (%L, jsonb_build_array(jsonb_build_object('id', %L, 'version', 'x')), 'resolved', NULL)$$,
      test_id ('project_a'),
      pg_temp.tid (2)
    ),
    '42501',
    NULL,
    'SUPPORT-QUEUE: an admin of project B cannot resolve project A''s tickets'
  );

SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_resolve_support_tickets (%L, jsonb_build_array(jsonb_build_object('id', %L, 'version', 'x')), 'resolved', NULL)$$,
      test_id ('project_a'),
      pg_temp.tid (2)
    ),
    '42501',
    NULL,
    'SUPPORT-QUEUE: anon cannot resolve'
  );

-- =====================================================================
-- Section 6: admin_delete_support_tickets
-- =====================================================================
SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  is (
    public.admin_delete_support_tickets (test_id ('project_a'), ARRAY[pg_temp.tid (4)]),
    1,
    'SUPPORT-QUEUE: a project admin deletes a ticket of their project'
  );

SELECT
  is (
    pg_temp.audit ('support.delete'),
    1::bigint,
    'SUPPORT-QUEUE: the deletion has one support.delete audit row'
  );

SELECT
  is (
    public.admin_delete_support_tickets (test_id ('project_a'), ARRAY[pg_temp.tid (5)]),
    0,
    'SUPPORT-QUEUE: another project''s ticket is not deleted'
  );

SELECT
  set_test_user ('authenticated', pg_temp.uid ('nobody'));

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_delete_support_tickets (%L, ARRAY[%L::uuid])$$,
      test_id ('project_a'),
      pg_temp.tid (2)
    ),
    '42501',
    NULL,
    'SUPPORT-QUEUE: a user without feedback.manage cannot delete'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_b'));

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_delete_support_tickets (%L, ARRAY[%L::uuid])$$,
      test_id ('project_a'),
      pg_temp.tid (2)
    ),
    '42501',
    NULL,
    'SUPPORT-QUEUE: an admin of project B cannot delete project A''s tickets'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_delete_support_tickets (%L, (SELECT array_agg(gen_random_uuid()) FROM generate_series(1, 51)))$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'SUPPORT-QUEUE: fifty-one ids are refused'
  );

-- =====================================================================
-- Section 7: the retention purge
-- =====================================================================
SELECT
  reset_role ();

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
    user_agent,
    context,
    resolved_at,
    resolution_note,
    reply_verified,
    reporter_user_id,
    entity_type,
    entity_id
  )
VALUES
  (
    pg_temp.tid (11),
    test_id ('project_a'),
    'PRGE0011',
    gen_random_uuid(),
    now() - interval '200 days',
    'resolved',
    'other',
    'Purge me',
    'purge_one@test.com',
    'UA',
    '{"app": "voter"}',
    now() - interval '181 days',
    'Answered purge_one@test.com',
    true,
    pg_temp.uid ('nobody'),
    'candidate',
    test_id ('candidate_a')
  ),
  (
    pg_temp.tid (12),
    test_id ('project_a'),
    'PRGE0012',
    gen_random_uuid(),
    now() - interval '300 days',
    'spam',
    'other',
    'Purge me too',
    NULL,
    'UA',
    '{"app": "voter"}',
    now() - interval '200 days',
    'Spam from a known sender',
    false,
    NULL,
    NULL,
    NULL
  ),
  (
    pg_temp.tid (13),
    test_id ('project_a'),
    'PRGE0013',
    gen_random_uuid(),
    now() - interval '200 days',
    'resolved',
    'other',
    'Keep me',
    NULL,
    'UA',
    '{"app": "voter"}',
    now() - interval '179 days',
    'Kept note',
    true,
    pg_temp.uid ('nobody'),
    'candidate',
    test_id ('candidate_a')
  ),
  (
    pg_temp.tid (14),
    test_id ('project_a'),
    'PRGE0014',
    gen_random_uuid(),
    now() - interval '400 days',
    'open',
    'other',
    'Keep me open',
    NULL,
    'UA',
    '{"app": "voter"}',
    NULL,
    'Reopened',
    false,
    NULL,
    NULL,
    NULL
  );

SELECT
  set_config('role', 'service_role', true);

SELECT
  is (
    public.purge_support_tickets (),
    2,
    'SUPPORT-QUEUE: the service role''s purge erases the two tickets resolved or marked as spam more than 180 days ago'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        jsonb_agg(
          jsonb_build_object(
            'message',
            t.message,
            'reply_email',
            t.reply_email,
            'user_agent',
            t.user_agent,
            'context',
            t.context,
            'resolution_note',
            t.resolution_note,
            'purged',
            t.purged_at IS NOT NULL
          )
          ORDER BY
            t.id
        )
      FROM
        public.support_tickets t
      WHERE
        t.id IN (pg_temp.tid (11), pg_temp.tid (12))
    ),
    jsonb_build_array(
      jsonb_build_object(
        'message',
        NULL,
        'reply_email',
        NULL,
        'user_agent',
        NULL,
        'context',
        '{}'::jsonb,
        'resolution_note',
        NULL,
        'purged',
        true
      ),
      jsonb_build_object(
        'message',
        NULL,
        'reply_email',
        NULL,
        'user_agent',
        NULL,
        'context',
        '{}'::jsonb,
        'resolution_note',
        NULL,
        'purged',
        true
      )
    ),
    'SUPPORT-QUEUE: a purged ticket has no message, reply address, user agent, context or resolution note, and its purge time'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          t.message || ' / ' || t.resolution_note,
          ','
          ORDER BY
            t.id
        )
      FROM
        public.support_tickets t
      WHERE
        t.id IN (pg_temp.tid (13), pg_temp.tid (14))
        AND t.purged_at IS NULL
    ),
    'Keep me / Kept note,Keep me open / Reopened',
    'SUPPORT-QUEUE: a ticket resolved 179 days ago and an open ticket created 400 days ago are kept, their notes with them'
  );

SELECT
  is (
    (
      SELECT
        jsonb_build_object(
          'reporter_user_id',
          t.reporter_user_id,
          'entity_type',
          t.entity_type,
          'entity_id',
          t.entity_id,
          'reply_verified',
          t.reply_verified
        )
      FROM
        public.support_tickets t
      WHERE
        t.id = pg_temp.tid (11)
    ),
    jsonb_build_object(
      'reporter_user_id',
      NULL,
      'entity_type',
      NULL,
      'entity_id',
      NULL,
      'reply_verified',
      true
    ),
    'SUPPORT-QUEUE: a purged ticket names no reporter account and no entity, and keeps only whether its reply address was verified'
  );

SELECT
  is (
    (
      SELECT
        jsonb_build_object(
          'reporter_user_id',
          t.reporter_user_id,
          'entity_id',
          t.entity_id
        )
      FROM
        public.support_tickets t
      WHERE
        t.id = pg_temp.tid (13)
    ),
    jsonb_build_object(
      'reporter_user_id',
      pg_temp.uid ('nobody'),
      'entity_id',
      test_id ('candidate_a')
    ),
    'SUPPORT-QUEUE: a ticket resolved 179 days ago keeps its reporter account and its entity'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  is (
    (
      SELECT
        jsonb_build_object(
          'purged',
          r -> 'purged',
          'message',
          r -> 'message'
        )
      FROM
        jsonb_array_elements(
          pg_temp.q (NULL, NULL, pg_temp.tid (11)::text) -> 'rows'
        ) AS r
    ),
    jsonb_build_object('purged', true, 'message', NULL),
    'SUPPORT-QUEUE: the queue shows a purged ticket as purged, without its message'
  );

-- A note given to a purged ticket. The first purge is moved ten days back, so a purge time written again would show.
SELECT
  reset_role ();

UPDATE public.support_tickets
SET
  purged_at = now() - interval '10 days'
WHERE
  id = pg_temp.tid (11);

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  public.admin_resolve_support_tickets (
    test_id ('project_a'),
    jsonb_build_array(pg_temp.item (pg_temp.tid (11))),
    'resolved',
    'A note after the purge'
  );

SELECT
  reset_role ();

SELECT
  is (
    public.purge_support_tickets (),
    1,
    'SUPPORT-QUEUE: a purge erases a purged ticket that was given a note since, and no other'
  );

SELECT
  is (
    (
      SELECT
        jsonb_build_object(
          'resolution_note',
          t.resolution_note,
          'purged_at',
          t.purged_at
        )
      FROM
        public.support_tickets t
      WHERE
        t.id = pg_temp.tid (11)
    ),
    jsonb_build_object(
      'resolution_note',
      NULL,
      'purged_at',
      now() - interval '10 days'
    ),
    'SUPPORT-QUEUE: the note added to a purged ticket is erased, and the ticket keeps its first purge time'
  );

-- =====================================================================
-- Section 8: the notification claim
-- =====================================================================
SELECT
  reset_role ();

-- Project A of this section has two opted-in admins (O1, O2), an admin who did not opt in (M), an admin who opted in and lost the grant (R) and an editor (E); its explicit contact is O2's address in another case. Project B has no opt-in and no contact, project C a contact alone.
INSERT INTO
  public.projects (id, account_id, name, open_for_voters)
VALUES
  (
    'aaaaaaaa-0000-0000-0000-000000000991',
    test_id ('account_a'),
    'Notify A',
    true
  ),
  (
    'aaaaaaaa-0000-0000-0000-000000000992',
    test_id ('account_a'),
    'Notify B',
    true
  ),
  (
    'aaaaaaaa-0000-0000-0000-000000000993',
    test_id ('account_a'),
    'Notify C',
    true
  );

CREATE FUNCTION pg_temp.nuid (p_name text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $fn$
  SELECT CASE p_name
    WHEN 'o1' THEN 'cccccccc-cccc-cccc-cccc-000000000981'::uuid
    WHEN 'o2' THEN 'cccccccc-cccc-cccc-cccc-000000000982'::uuid
    WHEN 'm' THEN 'cccccccc-cccc-cccc-cccc-000000000983'::uuid
    WHEN 'r' THEN 'cccccccc-cccc-cccc-cccc-000000000984'::uuid
    WHEN 'e' THEN 'cccccccc-cccc-cccc-cccc-000000000985'::uuid
    WHEN 'reporter' THEN 'cccccccc-cccc-cccc-cccc-000000000986'::uuid
  END;
$fn$;

SELECT
  test_create_user (pg_temp.nuid (n), 'notify_' || n || '@test.com')
FROM
  unnest(ARRAY['o1', 'o2', 'm', 'r', 'e', 'reporter']) AS n;

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
SELECT
  pg_temp.nuid (n),
  'project',
  NULL,
  'aaaaaaaa-0000-0000-0000-000000000991'::uuid,
  (
    CASE
      WHEN n = 'e' THEN 'editor'
      ELSE 'admin'
    END
  )::public.grant_role_type
FROM
  unnest(ARRAY['o1', 'o2', 'm', 'r', 'e']) AS n;

INSERT INTO
  private.admin_contact_opt_ins (project_id, user_id)
SELECT
  'aaaaaaaa-0000-0000-0000-000000000991'::uuid,
  pg_temp.nuid (n)
FROM
  unnest(ARRAY['o1', 'o2', 'r']) AS n;

-- R loses the grant, and the revocation trigger ends the opt-in.
DELETE FROM public.grants
WHERE
  user_id = pg_temp.nuid ('r');

INSERT INTO
  public.app_settings (project_id, settings)
VALUES
  (
    'aaaaaaaa-0000-0000-0000-000000000991',
    '{"admin": {"email": "Notify_O2@Test.com"}}'
  ),
  (
    'aaaaaaaa-0000-0000-0000-000000000993',
    '{"admin": {"email": "contact_c@example.org"}}'
  );

-- A fresh open ticket, written as the owner; p_n numbers it.
CREATE FUNCTION pg_temp.nt (p_project_id uuid, p_n integer) RETURNS uuid LANGUAGE sql AS $fn$
  INSERT INTO public.support_tickets (id, project_id, reference, client_token, category, message, reply_email, context)
  VALUES (
    ('eeeeeeee-0000-0000-0199-' || lpad(p_n::text, 12, '0'))::uuid,
    p_project_id,
    'N' || lpad(p_n::text, 7, '0'),
    gen_random_uuid(),
    'sign-in',
    'Notify probe ' || p_n,
    'reporter_n@test.com',
    '{"app": "voter", "route_id": "/results", "locale": "en", "build": "b1"}'
  )
  RETURNING id;
$fn$;

CREATE FUNCTION pg_temp.ntid (p_n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $fn$
  SELECT ('eeeeeeee-0000-0000-0199-' || lpad(p_n::text, 12, '0'))::uuid;
$fn$;

-- The notification bookkeeping of a ticket, read as the owner whatever the current role.
CREATE FUNCTION pg_temp.nstate (p_id uuid) RETURNS text LANGUAGE sql SECURITY DEFINER AS $fn$
  SELECT concat_ws(' ', t.status, COALESCE(t.notify_state, 'pending'), CASE WHEN t.notify_claimed_at IS NULL THEN 'unnotified' ELSE 'notified' END)
  FROM public.support_tickets t
  WHERE t.id = p_id;
$fn$;

CREATE FUNCTION pg_temp.as_service () RETURNS void LANGUAGE plpgsql AS $fn$
BEGIN
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('role', 'service_role', true);
END;
$fn$;

-- The claims' answers, kept so one claim can be asserted more than once.
CREATE TEMP TABLE claim_answers (name text PRIMARY KEY, answer jsonb) ON
COMMIT
DROP;

GRANT ALL ON claim_answers TO anon,
authenticated,
service_role;

CREATE FUNCTION pg_temp.claim (p_name text, p_id uuid) RETURNS jsonb LANGUAGE sql AS $fn$
  INSERT INTO claim_answers (name, answer) VALUES (p_name, public.support_ticket_claim_notification (p_id)) RETURNING answer;
$fn$;

CREATE FUNCTION pg_temp.answer (p_name text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT c.answer FROM claim_answers c WHERE c.name = p_name;
$fn$;

SELECT
  pg_temp.nt ('aaaaaaaa-0000-0000-0000-000000000991', 1);

-- O1 lists A's open tickets before the claim and keeps the listed version.
SELECT
  set_test_user ('authenticated', pg_temp.nuid ('o1'));

CREATE TEMP TABLE kept_version ON
COMMIT
DROP AS
SELECT
  r -> 'version' AS version
FROM
  jsonb_array_elements(
    pg_temp.q (
      'open',
      NULL,
      NULL,
      0,
      50,
      'aaaaaaaa-0000-0000-0000-000000000991'
    ) -> 'rows'
  ) AS r
WHERE
  r ->> 'id' = pg_temp.ntid (1)::text;

SELECT
  pg_temp.as_service ();

SELECT
  pg_temp.claim ('first', pg_temp.ntid (1));

SELECT
  is (
    pg_temp.answer ('first') - 'ticket',
    jsonb_build_object(
      'state',
      'send',
      'project_id',
      'aaaaaaaa-0000-0000-0000-000000000991',
      'recipients',
      jsonb_build_array('notify_o1@test.com', 'notify_o2@test.com'),
      'waiting',
      0
    ),
    'SUPPORT-NOTIFY: the claim answers send with the project, exactly the two opted-in admins (O2 once, though also the contact) and nothing waiting'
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
        jsonb_object_keys(pg_temp.answer ('first') -> 'ticket') AS k
    )::text || ' ' || (
      pg_temp.answer ('first') -> 'ticket' ->> 'reference'
    ) || ' ' || (
      pg_temp.answer ('first') -> 'ticket' ->> 'route_id'
    ),
    '{app,build,category,created_at,entity_id,entity_type,id,locale,message,reference,reply_email,reply_verified,route_id} N0000001 /results',
    'SUPPORT-NOTIFY: the claimed ticket carries exactly the listed members, the context''s app, route id, locale and build among them'
  );

SELECT
  is (
    pg_temp.nstate (pg_temp.ntid (1)),
    'open sending notified',
    'SUPPORT-NOTIFY: the claim marks the ticket sending with the claim time'
  );

SELECT
  is (
    pg_temp.claim ('second', pg_temp.ntid (1)),
    jsonb_build_object(
      'state',
      'done',
      'project_id',
      'aaaaaaaa-0000-0000-0000-000000000991'
    ),
    'SUPPORT-NOTIFY: a second claim of a ticket being sent answers done with its project'
  );

SELECT
  public.support_ticket_notification_sent (pg_temp.ntid (1));

SELECT
  is (
    pg_temp.nstate (pg_temp.ntid (1)),
    'open sent notified',
    'SUPPORT-NOTIFY: the sent mark turns sending into sent'
  );

SELECT
  is (
    pg_temp.claim ('after sent', pg_temp.ntid (1)),
    jsonb_build_object(
      'state',
      'done',
      'project_id',
      'aaaaaaaa-0000-0000-0000-000000000991'
    ),
    'SUPPORT-NOTIFY: a claim of a sent ticket answers done'
  );

-- The claim and the sent mark left the version O1 listed.
SELECT
  set_test_user ('authenticated', pg_temp.nuid ('o1'));

SELECT
  is (
    public.admin_resolve_support_tickets (
      'aaaaaaaa-0000-0000-0000-000000000991',
      jsonb_build_array(
        jsonb_build_object(
          'id',
          pg_temp.ntid (1),
          'version',
          (
            SELECT
              version
            FROM
              kept_version
          )
        )
      ),
      'resolved',
      NULL
    ),
    jsonb_build_array(
      jsonb_build_object('id', pg_temp.ntid (1), 'outcome', 'done')
    ),
    'SUPPORT-NOTIFY: the version listed before the claim still resolves the ticket, done and not changed'
  );

-- A release: failed returns the ticket to unnotified, and it is claimed again.
SELECT
  reset_role ();

SELECT
  pg_temp.nt ('aaaaaaaa-0000-0000-0000-000000000991', 2);

SELECT
  pg_temp.as_service ();

SELECT
  pg_temp.claim ('release', pg_temp.ntid (2));

SELECT
  public.support_ticket_notification_failed (pg_temp.ntid (2));

SELECT
  is (
    pg_temp.nstate (pg_temp.ntid (2)),
    'open failed unnotified',
    'SUPPORT-NOTIFY: the failed mark returns a claimed ticket to unnotified with notify_state failed'
  );

SELECT
  is (
    pg_temp.claim ('after failed', pg_temp.ntid (2)) ->> 'state',
    'send',
    'SUPPORT-NOTIFY: a released ticket is claimed again'
  );

SELECT
  public.support_ticket_notification_sent (pg_temp.ntid (2));

-- A claim cut off: a ticket left sending for more than ten minutes is claimed again.
SELECT
  reset_role ();

SELECT
  pg_temp.nt ('aaaaaaaa-0000-0000-0000-000000000991', 3);

SELECT
  pg_temp.as_service ();

SELECT
  pg_temp.claim ('cut off', pg_temp.ntid (3));

SELECT
  reset_role ();

UPDATE public.support_tickets
SET
  notify_claimed_at = now() - interval '11 minutes'
WHERE
  id = pg_temp.ntid (3);

SELECT
  pg_temp.as_service ();

SELECT
  is (
    pg_temp.claim ('retaken', pg_temp.ntid (3)) ->> 'state',
    'send',
    'SUPPORT-NOTIFY: a ticket left sending for more than ten minutes is claimed again'
  );

SELECT
  public.support_ticket_notification_sent (pg_temp.ntid (3));

-- Project C: the contact alone. Project B: no recipient.
SELECT
  reset_role ();

SELECT
  pg_temp.nt ('aaaaaaaa-0000-0000-0000-000000000993', 4);

SELECT
  pg_temp.nt ('aaaaaaaa-0000-0000-0000-000000000992', 5);

SELECT
  pg_temp.as_service ();

SELECT
  is (
    pg_temp.claim ('contact only', pg_temp.ntid (4)) -> 'recipients',
    jsonb_build_array('contact_c@example.org'),
    'SUPPORT-NOTIFY: a project with a contact and no opt-in lists the contact alone'
  );

SELECT
  is (
    pg_temp.claim ('no recipient', pg_temp.ntid (5)),
    jsonb_build_object(
      'state',
      'no-recipient',
      'project_id',
      'aaaaaaaa-0000-0000-0000-000000000992'
    ),
    'SUPPORT-NOTIFY: a project with no recipient answers no-recipient with its project'
  );

SELECT
  is (
    pg_temp.nstate (pg_temp.ntid (5)),
    'open no-recipient unnotified',
    'SUPPORT-NOTIFY: a ticket with no recipient stays open and unnotified'
  );

SELECT
  is (
    public.support_ticket_claim_notification ('eeeeeeee-0000-0000-0199-00000000dead'),
    jsonb_build_object('state', 'done'),
    'SUPPORT-NOTIFY: an unknown ticket answers done and no project'
  );

SELECT
  reset_role ();

SELECT
  pg_temp.nt ('aaaaaaaa-0000-0000-0000-000000000991', 6);

UPDATE public.support_tickets
SET
  status = 'resolved',
  resolved_at = now()
WHERE
  id = pg_temp.ntid (6);

SELECT
  pg_temp.as_service ();

SELECT
  is (
    pg_temp.claim ('resolved', pg_temp.ntid (6)),
    jsonb_build_object(
      'state',
      'done',
      'project_id',
      'aaaaaaaa-0000-0000-0000-000000000991'
    ),
    'SUPPORT-NOTIFY: a resolved ticket answers done with its project'
  );

-- The ceiling: ten notifications per project per hour.
SELECT
  reset_role ();

DELETE FROM private.access_throttle
WHERE
  key LIKE 'support-mail:%';

SELECT
  pg_temp.nt ('aaaaaaaa-0000-0000-0000-000000000991', n)
FROM
  generate_series(21, 31) AS n;

SELECT
  pg_temp.as_service ();

SELECT
  pg_temp.claim ('ceiling ' || n, pg_temp.ntid (n))
FROM
  generate_series(21, 30) AS n;

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        claim_answers
      WHERE
        name LIKE 'ceiling %'
        AND answer ->> 'state' = 'send'
    ),
    10::bigint,
    'SUPPORT-NOTIFY: ten claims of ten fresh tickets in an hour each answer send'
  );

SELECT
  is (
    pg_temp.claim ('eleventh', pg_temp.ntid (31)),
    jsonb_build_object(
      'state',
      'deferred',
      'project_id',
      'aaaaaaaa-0000-0000-0000-000000000991'
    ),
    'SUPPORT-NOTIFY: the eleventh claim in the hour answers deferred with its project'
  );

SELECT
  is (
    pg_temp.nstate (pg_temp.ntid (31)),
    'open deferred unnotified',
    'SUPPORT-NOTIFY: a deferred ticket is marked deferred and stays unnotified'
  );

-- The next window: a later ticket's notice counts the deferred one as waiting.
SELECT
  reset_role ();

UPDATE private.access_throttle
SET
  window_start = now() - interval '61 minutes'
WHERE
  key = 'support-mail:aaaaaaaa-0000-0000-0000-000000000991';

SELECT
  pg_temp.nt ('aaaaaaaa-0000-0000-0000-000000000991', 32);

UPDATE public.support_tickets
SET
  created_at = now() + interval '1 minute'
WHERE
  id = pg_temp.ntid (32);

SELECT
  pg_temp.as_service ();

SELECT
  is (
    pg_temp.claim ('next window', pg_temp.ntid (32)) - 'ticket' - 'recipients',
    jsonb_build_object(
      'state',
      'send',
      'project_id',
      'aaaaaaaa-0000-0000-0000-000000000991',
      'waiting',
      1
    ),
    'SUPPORT-NOTIFY: in the next window a claim answers send and counts the deferred ticket as waiting'
  );

-- Rights: the service role alone.
SELECT
  ok (
    (
      SELECT
        bool_and(
          has_function_privilege('service_role', p.oid, 'EXECUTE')
          AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
          AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        )
        AND count(*) = 4
      FROM
        pg_proc p
      WHERE
        p.oid IN (
          'public.support_ticket_claim_notification(uuid)'::regprocedure,
          'public.support_ticket_notification_sent(uuid)'::regprocedure,
          'public.support_ticket_notification_failed(uuid)'::regprocedure,
          'public.purge_support_tickets()'::regprocedure
        )
    ),
    'SUPPORT-NOTIFY: the claim, the sent mark, the release and the purge are executable by the service role and by neither anon nor authenticated'
  );

-- The leak query: what anon and a signed-in reporter can ask about project A does not hold the local part of O1's address, and so not the address either.
SELECT
  reset_role ();

UPDATE private.deployment_settings
SET
  behind_cloudflare = false;

DELETE FROM private.access_throttle
WHERE
  key LIKE 'support%';

CREATE FUNCTION pg_temp.leak_checks (p_user_id uuid, p_who text, p_client text) RETURNS SETOF text LANGUAGE plpgsql AS $fn$
DECLARE
  v_project constant uuid := 'aaaaaaaa-0000-0000-0000-000000000991';
  v_needle constant text := 'notify_o1';
  v_answer text;
BEGIN
  PERFORM set_config('request.headers', json_build_object('x-forwarded-for', p_client)::text, true);
  IF p_user_id IS NULL THEN
    PERFORM set_test_user ('anon');
  ELSE
    PERFORM set_test_user ('authenticated', p_user_id);
  END IF;

  v_answer := COALESCE(
    public.file_support_ticket (v_project, gen_random_uuid(), 'other', 'Who reads this?', NULL, NULL, NULL, 'UA', '{}'::jsonb, NULL, 5000)::text,
    ''
  );
  RETURN NEXT ok (
    v_answer <> '' AND strpos(lower(v_answer), v_needle) = 0,
    format('SUPPORT-NOTIFY: file_support_ticket answers %s without O1''s address or its local part', p_who)
  );

  v_answer := COALESCE(public.project_admin_contact (v_project)::text, '');
  RETURN NEXT ok (
    v_answer <> '' AND strpos(lower(v_answer), v_needle) = 0,
    format('SUPPORT-NOTIFY: project_admin_contact answers %s without O1''s address or its local part', p_who)
  );

  v_answer := COALESCE(public.get_public_app_settings (v_project)::text, '');
  RETURN NEXT ok (
    strpos(lower(v_answer), v_needle) = 0,
    format('SUPPORT-NOTIFY: get_public_app_settings answers %s without O1''s address or its local part', p_who)
  );

  PERFORM reset_role ();
END;
$fn$;

SELECT
  pg_temp.leak_checks (NULL, 'anon', '198.51.100.91');

SELECT
  pg_temp.leak_checks (
    pg_temp.nuid ('reporter'),
    'a signed-in reporter',
    '198.51.100.92'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
