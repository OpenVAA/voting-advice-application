-- 92-pending-tasks-across.test.sql: admin_pending_tasks_across, one page of pending tasks over many projects
--
-- Asserts who reads which project's tasks (a project where the caller lacks `project.edit_entities` contributes nothing and raises nothing, listed or not), the `projects` list and its `may_resolve_nominations` and `may_resolve_names`, the order across projects and the paging, that the call asked for one project answers the same task rows, in the same order and with the same total, as admin_pending_tasks for every kind, a search term and two offsets, and that the call asked for both projects at once answers, for every kind with and without the search term, each project's own queue in order and the sum of their totals. Asserts too that a requested party or alliance is matched by name against those of the row's own project alone, and that two requests for one party are one task.
--
-- The fixture adds sixty tasks, six of each kind in each of projects A and B, with explicit `created_at` an hour apart and alternating between the two projects, so the oldest rows of a page interleave A, B, A, B. The first ten carry the search term `zebrafind`. Five more nominations, added after the paging assertions, request a party and an alliance whose names exist in project A alone.
--
-- Every assertion's description begins with `PENDING-ACROSS: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, test_create_user, set_test_user, reset_role)
-- - 509-admin-nomination-review-rpcs.sql (public.admin_pending_tasks)
-- - 511-access-rpcs.sql (public.admin_pending_tasks_across)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (52);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- Identities the fixture lacks: a project editor of project A and an admin of account B.
CREATE FUNCTION pg_temp.uid (p_name text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $fn$
  SELECT CASE p_name
    WHEN 'project_editor_a' THEN 'cccccccc-cccc-cccc-cccc-000000000871'::uuid
    WHEN 'account_admin_b' THEN 'cccccccc-cccc-cccc-cccc-000000000872'::uuid
    ELSE test_user_id (p_name)
  END;
$fn$;

SELECT
  test_create_user (pg_temp.uid (n), n || '@test.com')
FROM
  unnest(ARRAY['project_editor_a', 'account_admin_b']) AS n;

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    pg_temp.uid ('project_editor_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  ),
  (
    pg_temp.uid ('account_admin_b'),
    'account',
    NULL,
    test_id ('account_b'),
    'admin'
  );

-- The fixture id of the i-th task's row of one table: 1 candidates, 2 organizations, 3 nominations, 4 contestant requests.
CREATE FUNCTION pg_temp.x (p_table integer, p_i integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $fn$
  SELECT format('87000000-0000-0000-%s-%s', lpad(p_table::text, 4, '0'), lpad(p_i::text, 12, '0'))::uuid;
$fn$;

-- The sixty tasks: task i is in project A when i is odd and in B when it is even, of kind ((i - 1) / 2) % 5 (0 requested party, 1 requested alliance, 2 provisional, 3 unconfirmed, 4 name change), created i hours after a point thirty days ago.
CREATE TEMP TABLE task_plan AS
SELECT
  i,
  CASE
    WHEN i % 2 = 1 THEN test_id ('project_a')
    ELSE test_id ('project_b')
  END AS project_id,
  CASE
    WHEN i % 2 = 1 THEN test_id ('election_a')
    ELSE test_id ('election_b')
  END AS election_id,
  CASE
    WHEN i % 2 = 1 THEN test_id ('constituency_a')
    ELSE test_id ('constituency_b')
  END AS constituency_id,
  CASE
    WHEN i % 2 = 1 THEN test_user_id ('candidate_a2')
    ELSE test_user_id ('candidate_b')
  END AS contestant_user,
  ((i - 1) / 2) % 5 AS k,
  now() - interval '30 days' + i * interval '1 hour' AS at,
  CASE
    WHEN i <= 10 THEN format('Zebrafind %s', i)
    ELSE format('Plain %s', i)
  END AS label
FROM
  generate_series(1, 60) AS i;

INSERT INTO
  public.candidates (id, project_id, first_name, last_name, confirmed)
SELECT
  pg_temp.x (1, i),
  project_id,
  'Cand',
  label,
  k = 4
FROM
  task_plan
WHERE
  k IN (0, 3, 4);

INSERT INTO
  public.organizations (id, project_id, name, confirmed)
SELECT
  pg_temp.x (2, i),
  project_id,
  jsonb_build_object('en', label || ' Org'),
  false
FROM
  task_plan
WHERE
  k IN (1, 2);

INSERT INTO
  public.nominations (
    id,
    project_id,
    candidate_id,
    organization_id,
    election_id,
    constituency_id,
    election_round,
    custom_data,
    confirmed,
    created_by,
    created_at
  )
SELECT
  pg_temp.x (3, i),
  project_id,
  CASE
    WHEN k IN (0, 3) THEN pg_temp.x (1, i)
  END,
  CASE
    WHEN k IN (1, 2) THEN pg_temp.x (2, i)
  END,
  election_id,
  constituency_id,
  1,
  CASE k
    WHEN 0 THEN jsonb_build_object(
      'requestedParentOrganization',
      format('Haettu Puolue %s', i)
    )
    WHEN 1 THEN jsonb_build_object(
      'requestedParentOrganization',
      format('Haettu Liitto %s', i)
    )
  END,
  false,
  CASE
    WHEN k = 2 THEN contestant_user
  END,
  at
FROM
  task_plan
WHERE
  k IN (0, 1, 2, 3);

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
SELECT
  pg_temp.x (4, i),
  project_id,
  pg_temp.x (1, i),
  'name',
  'pending',
  jsonb_build_object('first_name', 'Renamed', 'last_name', label),
  at
FROM
  task_plan
WHERE
  k = 4;

-- Runs one query answering a single jsonb value as the named user, and returns to the owner.
CREATE FUNCTION pg_temp.run_as (p_who text, p_sql text) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_answer jsonb;
BEGIN
  PERFORM set_test_user ('authenticated', pg_temp.uid (p_who), '[]'::jsonb);
  EXECUTE p_sql INTO v_answer;
  PERFORM reset_role ();
  RETURN v_answer;
END;
$fn$;

-- One page of the combined queue as the named user.
CREATE FUNCTION pg_temp.across (
  p_who text,
  p_projects uuid[],
  p_kind text DEFAULT NULL,
  p_search text DEFAULT NULL,
  p_offset integer DEFAULT 0,
  p_limit integer DEFAULT 50
) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT pg_temp.run_as (
    p_who,
    format(
      'SELECT public.admin_pending_tasks_across (%L::uuid[], %L::text, %L::text, %L::integer, %L::integer)',
      p_projects, p_kind, p_search, p_offset, p_limit
    )
  );
$fn$;

-- One page of one project's queue as the named user.
CREATE FUNCTION pg_temp.single (
  p_who text,
  p_project uuid,
  p_kind text DEFAULT NULL,
  p_search text DEFAULT NULL,
  p_offset integer DEFAULT 0,
  p_limit integer DEFAULT 50
) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT pg_temp.run_as (
    p_who,
    format(
      'SELECT public.admin_pending_tasks (%L::uuid, %L::text, NULL::uuid, %L::text, %L::integer, %L::integer)',
      p_project, p_kind, p_search, p_offset, p_limit
    )
  );
$fn$;

-- The distinct project ids of a combined reply's rows, sorted.
CREATE FUNCTION pg_temp.row_projects (p_reply jsonb) RETURNS uuid[] LANGUAGE sql IMMUTABLE AS $fn$
  SELECT COALESCE(array_agg(DISTINCT (r ->> 'project_id')::uuid ORDER BY (r ->> 'project_id')::uuid), '{}')
  FROM jsonb_array_elements(p_reply -> 'rows') AS r;
$fn$;

-- The ids of a combined reply's `projects`, in reply order.
CREATE FUNCTION pg_temp.listed_projects (p_reply jsonb) RETURNS uuid[] LANGUAGE sql IMMUTABLE AS $fn$
  SELECT COALESCE(array_agg((e.p ->> 'id')::uuid ORDER BY e.ord), '{}')
  FROM jsonb_array_elements(p_reply -> 'projects') WITH ORDINALITY AS e (p, ord);
$fn$;

-- The task ids of a combined reply's rows, in reply order.
CREATE FUNCTION pg_temp.task_ids (p_reply jsonb) RETURNS text[] LANGUAGE sql IMMUTABLE AS $fn$
  SELECT COALESCE(array_agg(e.r -> 'task' ->> 'id' ORDER BY e.ord), '{}')
  FROM jsonb_array_elements(p_reply -> 'rows') WITH ORDINALITY AS e (r, ord);
$fn$;

-- The project ids of a combined reply's rows, in reply order.
CREATE FUNCTION pg_temp.project_seq (p_reply jsonb) RETURNS uuid[] LANGUAGE sql IMMUTABLE AS $fn$
  SELECT COALESCE(array_agg((e.r ->> 'project_id')::uuid ORDER BY e.ord), '{}')
  FROM jsonb_array_elements(p_reply -> 'rows') WITH ORDINALITY AS e (r, ord);
$fn$;

-- A combined reply reduced to the per-project reply's rows and total.
CREATE FUNCTION pg_temp.as_single (p_reply jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $fn$
  SELECT jsonb_build_object(
    'rows', COALESCE((
      SELECT jsonb_agg(e.r -> 'task' ORDER BY e.ord)
      FROM jsonb_array_elements(p_reply -> 'rows') WITH ORDINALITY AS e (r, ord)
    ), '[]'::jsonb),
    'total', p_reply -> 'total'
  );
$fn$;

-- Each page compared by the equality pins: every row, the first two, the second and third, and the same under the search term.
CREATE TEMP TABLE page_variant AS
SELECT
  *
FROM
  (
    VALUES
      (1, NULL::text, 0, 50),
      (2, NULL, 0, 2),
      (3, NULL, 1, 2),
      (4, 'zebrafind', 0, 50),
      (5, 'zebrafind', 1, 2)
  ) AS v (n, search, off, lim);

CREATE FUNCTION pg_temp.across_variants (p_who text, p_project uuid, p_kind text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_agg(pg_temp.as_single (pg_temp.across (p_who, ARRAY[p_project], p_kind, v.search, v.off, v.lim)) ORDER BY v.n)
  FROM page_variant v;
$fn$;

CREATE FUNCTION pg_temp.single_variants (p_who text, p_project uuid, p_kind text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_agg(
    jsonb_build_object('rows', r -> 'rows', 'total', r -> 'total') ORDER BY v.n
  )
  FROM page_variant v
  CROSS JOIN LATERAL (SELECT pg_temp.single (p_who, p_project, p_kind, v.search, v.off, v.lim) AS r) s;
$fn$;

-- ===== Authority =====
SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'public.admin_pending_tasks_across(uuid[], text, text, integer, integer)',
      'EXECUTE'
    ),
    'PENDING-ACROSS: anon cannot execute admin_pending_tasks_across'
  );

SELECT
  is (
    pg_temp.row_projects (pg_temp.across ('admin_a', NULL)),
    ARRAY[test_id ('project_a')],
    'PENDING-ACROSS: a project admin asking for every project reads rows of their project alone'
  );

SELECT
  is (
    pg_temp.listed_projects (pg_temp.across ('admin_a', NULL)),
    ARRAY[test_id ('project_a')],
    'PENDING-ACROSS: a project admin asking for every project has their project alone in projects'
  );

SELECT
  is (
    pg_temp.across ('admin_a', NULL) -> 'total',
    pg_temp.single ('admin_a', test_id ('project_a')) -> 'total',
    'PENDING-ACROSS: a project admin asking for every project has the total of their project''s queue'
  );

SELECT
  is (
    pg_temp.row_projects (
      pg_temp.across (
        'admin_a',
        ARRAY[test_id ('project_a'), test_id ('project_b')]
      )
    ),
    ARRAY[test_id ('project_a')],
    'PENDING-ACROSS: a project admin listing their project and another reads rows of their project alone'
  );

SELECT
  is (
    pg_temp.listed_projects (
      pg_temp.across (
        'admin_a',
        ARRAY[test_id ('project_a'), test_id ('project_b')]
      )
    ),
    ARRAY[test_id ('project_a')],
    'PENDING-ACROSS: a project admin listing their project and another has their project alone in projects'
  );

SELECT
  is (
    pg_temp.across (
      'admin_a',
      ARRAY[test_id ('project_a'), test_id ('project_b')]
    ) -> 'total',
    pg_temp.single ('admin_a', test_id ('project_a')) -> 'total',
    'PENDING-ACROSS: a project admin listing their project and another has the total of their project''s queue'
  );

SELECT
  is (
    pg_temp.across ('admin_b', ARRAY[test_id ('project_a')]),
    '{"rows": [], "total": 0, "projects": []}'::jsonb,
    'PENDING-ACROSS: a project admin listing only another project reads an empty page, without a raise'
  );

SELECT
  is (
    pg_temp.across ('candidate_a', NULL),
    '{"rows": [], "total": 0, "projects": []}'::jsonb,
    'PENDING-ACROSS: a candidate asking for every project reads an empty page, without a raise'
  );

SELECT
  is (
    pg_temp.row_projects (pg_temp.across ('project_editor_a', NULL)),
    ARRAY[test_id ('project_a')],
    'PENDING-ACROSS: a project editor asking for every project reads rows of their project alone'
  );

SELECT
  is (
    pg_temp.across ('project_editor_a', NULL) -> 'total',
    pg_temp.single ('project_editor_a', test_id ('project_a')) -> 'total',
    'PENDING-ACROSS: a project editor asking for every project has the total of their project''s queue'
  );

SELECT
  is (
    (
      pg_temp.across ('project_editor_a', NULL) -> 'projects' -> 0
    ) - 'id' - 'name' - 'default_locale',
    jsonb_build_object(
      'may_resolve_nominations',
      false,
      'may_resolve_names',
      true
    ),
    'PENDING-ACROSS: may_resolve_nominations is false and may_resolve_names true for a project editor'
  );

SELECT
  is (
    pg_temp.across ('admin_a', NULL) -> 'projects',
    jsonb_build_array(
      jsonb_build_object(
        'id',
        test_id ('project_a'),
        'name',
        'Project A',
        'default_locale',
        public.project_default_locale (test_id ('project_a')),
        'may_resolve_nominations',
        true,
        'may_resolve_names',
        true
      )
    ),
    'PENDING-ACROSS: a project admin''s projects entry has the id, name, default locale and both resolve flags true'
  );

SELECT
  is (
    pg_temp.row_projects (pg_temp.across ('account_admin_b', NULL)),
    ARRAY[test_id ('project_b')],
    'PENDING-ACROSS: an account admin asking for every project reads rows of their account''s project alone'
  );

SELECT
  ok (
    pg_temp.row_projects (pg_temp.across ('super_admin', NULL)) @> ARRAY[test_id ('project_a'), test_id ('project_b')],
    'PENDING-ACROSS: a global admin asking for every project reads rows of both projects'
  );

SELECT
  is (
    (pg_temp.across ('super_admin', NULL) ->> 'total')::integer,
    (
      SELECT
        sum(
          (pg_temp.single ('super_admin', p.id) ->> 'total')::integer
        )::integer
      FROM
        public.projects p
    ),
    'PENDING-ACROSS: a global admin''s total is the sum of every project''s queue total'
  );

SELECT
  is (
    pg_temp.across (
      'super_admin',
      ARRAY[
        test_id ('project_a'),
        NULL,
        test_id ('project_a')
      ]
    ),
    pg_temp.across ('super_admin', ARRAY[test_id ('project_a')]),
    'PENDING-ACROSS: a list with a NULL entry and a duplicate answers as the list of its distinct ids'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.across ('admin_a', NULL, 'bogus')$$,
    '22023',
    NULL,
    'PENDING-ACROSS: an unknown kind is refused with 22023'
  );

-- ===== Order and paging =====
SELECT
  is (
    pg_temp.task_ids (
      pg_temp.across (
        'super_admin',
        ARRAY[test_id ('project_a'), test_id ('project_b')]
      )
    ),
    (
      SELECT
        array_agg(
          r -> 'task' ->> 'id'
          ORDER BY
            (r -> 'task' ->> 'sort_at')::timestamptz,
            r -> 'task' ->> 'kind',
            r -> 'task' ->> 'id'
        )
      FROM
        jsonb_array_elements(
          pg_temp.across (
            'super_admin',
            ARRAY[test_id ('project_a'), test_id ('project_b')]
          ) -> 'rows'
        ) AS r
    ),
    'PENDING-ACROSS: a page is ordered by sort_at, kind and id across projects'
  );

SELECT
  is (
    (
      pg_temp.project_seq (
        pg_temp.across (
          'super_admin',
          ARRAY[test_id ('project_a'), test_id ('project_b')]
        )
      )
    ) [1:4],
    ARRAY[
      test_id ('project_a'),
      test_id ('project_b'),
      test_id ('project_a'),
      test_id ('project_b')
    ],
    'PENDING-ACROSS: the oldest rows of the page interleave the two projects'
  );

SELECT
  is (
    pg_temp.task_ids (
      pg_temp.across (
        'super_admin',
        ARRAY[test_id ('project_a'), test_id ('project_b')],
        NULL,
        NULL,
        1,
        2
      )
    ),
    (
      pg_temp.task_ids (
        pg_temp.across (
          'super_admin',
          ARRAY[test_id ('project_a'), test_id ('project_b')]
        )
      )
    ) [2:3],
    'PENDING-ACROSS: limit 2 at offset 1 returns the second and third rows of the full order'
  );

SELECT
  is (
    pg_temp.row_projects (
      pg_temp.across (
        'super_admin',
        ARRAY[test_id ('project_a'), test_id ('project_b')],
        NULL,
        NULL,
        1,
        2
      )
    ),
    ARRAY[test_id ('project_a'), test_id ('project_b')],
    'PENDING-ACROSS: those two rows come one from each project'
  );

SELECT
  ok (
    (
      pg_temp.across (
        'super_admin',
        ARRAY[test_id ('project_a'), test_id ('project_b')]
      ) ->> 'total'
    )::integer > 50,
    'PENDING-ACROSS: the two projects hold more than one page of tasks'
  );

SELECT
  is (
    jsonb_array_length(
      pg_temp.across (
        'super_admin',
        ARRAY[test_id ('project_a'), test_id ('project_b')],
        NULL,
        NULL,
        0,
        500
      ) -> 'rows'
    ),
    50,
    'PENDING-ACROSS: a limit of 500 returns 50 rows'
  );

SELECT
  is (
    pg_temp.across (
      'super_admin',
      ARRAY[test_id ('project_a'), test_id ('project_b')],
      NULL,
      NULL,
      -5,
      50
    ),
    pg_temp.across (
      'super_admin',
      ARRAY[test_id ('project_a'), test_id ('project_b')]
    ),
    'PENDING-ACROSS: a negative offset behaves as 0'
  );

-- The accept effect's project scope. One party and two alliances of one name exist in project A. Two candidates of A and one of B request the party, and one organization of each project requests the alliance.
INSERT INTO
  public.organizations (id, project_id, name, confirmed)
VALUES
  (
    pg_temp.x (2, 61),
    test_id ('project_a'),
    '{"en": "Yhteinen Puolue"}',
    true
  ),
  (
    pg_temp.x (2, 62),
    test_id ('project_a'),
    '{"en": "Liittoa hakeva A"}',
    true
  ),
  (
    pg_temp.x (2, 63),
    test_id ('project_b'),
    '{"en": "Liittoa hakeva B"}',
    true
  );

INSERT INTO
  public.alliances (id, project_id, name)
VALUES
  (
    pg_temp.x (5, 61),
    test_id ('project_a'),
    '{"en": "Yhteinen Liitto"}'
  ),
  (
    pg_temp.x (5, 62),
    test_id ('project_a'),
    '{"en": "Yhteinen Liitto"}'
  );

INSERT INTO
  public.candidates (id, project_id, first_name, last_name)
VALUES
  (
    pg_temp.x (1, 61),
    test_id ('project_a'),
    'Cand',
    'Same party 1'
  ),
  (
    pg_temp.x (1, 62),
    test_id ('project_a'),
    'Cand',
    'Same party 2'
  ),
  (
    pg_temp.x (1, 63),
    test_id ('project_b'),
    'Cand',
    'Same party 3'
  );

INSERT INTO
  public.nominations (
    id,
    project_id,
    candidate_id,
    organization_id,
    election_id,
    constituency_id,
    election_round,
    custom_data,
    confirmed,
    created_at
  )
SELECT
  pg_temp.x (3, v.i),
  test_id ('project_' || v.p),
  v.candidate_id,
  v.organization_id,
  test_id ('election_' || v.p),
  test_id ('constituency_' || v.p),
  1,
  jsonb_build_object('requestedParentOrganization', v.requested),
  false,
  now() - interval '20 days' + v.i * interval '1 hour'
FROM
  (
    VALUES
      (
        61,
        'a',
        pg_temp.x (1, 61),
        NULL::uuid,
        'Yhteinen Puolue'
      ),
      (
        62,
        'a',
        pg_temp.x (1, 62),
        NULL,
        'Yhteinen Puolue'
      ),
      (
        63,
        'b',
        pg_temp.x (1, 63),
        NULL,
        'Yhteinen Puolue'
      ),
      (
        64,
        'a',
        NULL,
        pg_temp.x (2, 62),
        'Yhteinen Liitto'
      ),
      (
        65,
        'b',
        NULL,
        pg_temp.x (2, 63),
        'Yhteinen Liitto'
      )
  ) AS v (i, p, candidate_id, organization_id, requested);

-- The groups of one kind and project that request a shared name, out of the reply for both projects: each one's accept effect, without the name it links to, and the number of its members.
CREATE FUNCTION pg_temp.requested (p_kind text, p_project uuid) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_agg(
    jsonb_build_object(
      'effect', (r -> 'task' -> 'accept_effect') - 'name',
      'members', jsonb_array_length(r -> 'task' -> 'members')
    )
  )
  FROM jsonb_array_elements(
    pg_temp.across ('super_admin', ARRAY[test_id ('project_a'), test_id ('project_b')], p_kind) -> 'rows'
  ) AS r
  WHERE (r ->> 'project_id')::uuid = p_project
    AND r -> 'task' ->> 'requested_name' LIKE 'Yhteinen %';
$fn$;

SELECT
  is (
    pg_temp.requested ('requested-party', test_id ('project_a')),
    jsonb_build_array(
      jsonb_build_object(
        'effect',
        jsonb_build_object('type', 'link', 'entity_id', pg_temp.x (2, 61)),
        'members',
        2
      )
    ),
    'PENDING-ACROSS: two requests for a party that exists in their project are one task of two members, answering link with its id'
  );

SELECT
  is (
    pg_temp.requested ('requested-party', test_id ('project_b')),
    '[{"effect": {"type": "create"}, "members": 1}]'::jsonb,
    'PENDING-ACROSS: a request for a party that exists in another project alone answers create'
  );

SELECT
  is (
    pg_temp.requested ('requested-alliance', test_id ('project_a')),
    '[{"effect": {"type": "ambiguous"}, "members": 1}]'::jsonb,
    'PENDING-ACROSS: a request for an alliance whose name two alliances of its project share answers ambiguous'
  );

SELECT
  is (
    pg_temp.requested ('requested-alliance', test_id ('project_b')),
    '[{"effect": {"type": "create"}, "members": 1}]'::jsonb,
    'PENDING-ACROSS: a request for an alliance whose name only another project''s alliances have answers create'
  );

-- ===== Equality with admin_pending_tasks =====
SELECT
  ok (
    (
      SELECT
        bool_and(
          (pg_temp.single (w.who, w.p, k.kind) ->> 'total')::integer > 1
          AND (
            pg_temp.single (w.who, w.p, k.kind, 'zebrafind') ->> 'total'
          )::integer > 0
        )
      FROM
        (
          VALUES
            ('admin_a', test_id ('project_a')),
            ('admin_b', test_id ('project_b'))
        ) AS w (who, p)
        CROSS JOIN (
          VALUES
            ('requested-party'),
            ('requested-alliance'),
            ('provisional'),
            ('unconfirmed'),
            ('name-change')
        ) AS k (kind)
    ),
    'PENDING-ACROSS: each project has more than one task of every kind and one of every kind the search term finds'
  );

SELECT
  is (
    pg_temp.across_variants (w.who, w.p, k.kind),
    pg_temp.single_variants (w.who, w.p, k.kind),
    format(
      'PENDING-ACROSS: asked for project %s alone, kind %s, the rows, order and total equal admin_pending_tasks at every page and with the search term',
      w.label,
      COALESCE(k.kind, 'any')
    )
  )
FROM
  (
    VALUES
      (1, 'admin_a', test_id ('project_a'), 'A'),
      (2, 'admin_b', test_id ('project_b'), 'B')
  ) AS w (n, who, p, label)
  CROSS JOIN (
    VALUES
      (1, NULL::text),
      (2, 'requested-party'),
      (3, 'requested-alliance'),
      (4, 'provisional'),
      (5, 'unconfirmed'),
      (6, 'name-change')
  ) AS k (n, kind)
ORDER BY
  w.n,
  k.n;

-- Asked for both projects at once, each project's rows of the combined reply, in reply order, are that project's own queue, and the total is the sum of the two.
CREATE FUNCTION pg_temp.split_across (p_kind text, p_search text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_build_object(
    'a', COALESCE((
      SELECT jsonb_agg(e.r -> 'task' ORDER BY e.ord)
      FROM jsonb_array_elements(c.reply -> 'rows') WITH ORDINALITY AS e (r, ord)
      WHERE (e.r ->> 'project_id')::uuid = test_id ('project_a')
    ), '[]'::jsonb),
    'b', COALESCE((
      SELECT jsonb_agg(e.r -> 'task' ORDER BY e.ord)
      FROM jsonb_array_elements(c.reply -> 'rows') WITH ORDINALITY AS e (r, ord)
      WHERE (e.r ->> 'project_id')::uuid = test_id ('project_b')
    ), '[]'::jsonb),
    'total', (c.reply ->> 'total')::integer
  )
  FROM (
    SELECT pg_temp.across ('super_admin', ARRAY[test_id ('project_a'), test_id ('project_b')], p_kind, p_search) AS reply
  ) c;
$fn$;

CREATE FUNCTION pg_temp.split_single (p_kind text, p_search text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_build_object(
    'a', a.reply -> 'rows',
    'b', b.reply -> 'rows',
    'total', (a.reply ->> 'total')::integer + (b.reply ->> 'total')::integer
  )
  FROM
    (SELECT pg_temp.single ('super_admin', test_id ('project_a'), p_kind, p_search) AS reply) a,
    (SELECT pg_temp.single ('super_admin', test_id ('project_b'), p_kind, p_search) AS reply) b;
$fn$;

SELECT
  is (
    pg_temp.split_across (k.kind, s.search),
    pg_temp.split_single (k.kind, s.search),
    format(
      'PENDING-ACROSS: asked for projects A and B together, kind %s, %s, each project''s rows in order and the summed total equal admin_pending_tasks of each project',
      k.kind,
      COALESCE('search ' || s.search, 'no search')
    )
  )
FROM
  (
    VALUES
      (1, 'requested-party'),
      (2, 'requested-alliance'),
      (3, 'provisional'),
      (4, 'unconfirmed'),
      (5, 'name-change')
  ) AS k (n, kind)
  CROSS JOIN (
    VALUES
      (1, NULL::text),
      (2, 'zebrafind')
  ) AS s (n, search)
ORDER BY
  k.n,
  s.n;

SELECT
  *
FROM
  finish ();

ROLLBACK;
