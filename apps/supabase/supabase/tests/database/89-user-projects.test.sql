-- 89-user-projects.test.sql: get_user_projects, the projects a signed-in user reaches
--
-- Asserts who may call it, which projects each identity receives, the widest grant it reports as the role, by scope before role, and that the permissions it reports for each project are exactly the verbs `user_can('project', <id>, <verb>)` answers true for, asked as the same identity. That equality is asserted once per identity over every project in its reply, an entity admin's grant, whose own matrix row is empty, included.
--
-- Every assertion's description begins with `USER-PROJECTS: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, test_create_user, set_test_user, reset_role)
-- - 301-auth-functions.sql (public.user_can, public.grant_role_permissions, private.grant_reaches_project)
-- - 511-access-rpcs.sql (public.get_user_projects)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (26);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- Identities the fixture lacks: a project editor of project A, a second project admin of A, an admin of account B, a user with no grant, an entity admin on candidate_a, a user holding both an editor and an admin grant on A, a user holding an entity admin's grant on candidate_a and a project editor's on A, and a user holding a project admin's grant on A and an account admin's on account A.
CREATE FUNCTION pg_temp.uid (p_name text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $fn$
  SELECT CASE p_name
    WHEN 'project_editor_a' THEN 'cccccccc-cccc-cccc-cccc-000000000841'::uuid
    WHEN 'admin_a2' THEN 'cccccccc-cccc-cccc-cccc-000000000842'::uuid
    WHEN 'account_admin_b' THEN 'cccccccc-cccc-cccc-cccc-000000000843'::uuid
    WHEN 'no_grant' THEN 'cccccccc-cccc-cccc-cccc-000000000844'::uuid
    WHEN 'entity_admin_a' THEN 'cccccccc-cccc-cccc-cccc-000000000845'::uuid
    WHEN 'admin_editor_a' THEN 'cccccccc-cccc-cccc-cccc-000000000846'::uuid
    WHEN 'entity_admin_editor_a' THEN 'cccccccc-cccc-cccc-cccc-000000000847'::uuid
    WHEN 'admin_account_admin_a' THEN 'cccccccc-cccc-cccc-cccc-000000000848'::uuid
    ELSE test_user_id (p_name)
  END;
$fn$;

SELECT
  test_create_user (pg_temp.uid (n), n || '@test.com')
FROM
  unnest(
    ARRAY[
      'project_editor_a',
      'admin_a2',
      'account_admin_b',
      'no_grant',
      'entity_admin_a',
      'admin_editor_a',
      'entity_admin_editor_a',
      'admin_account_admin_a'
    ]
  ) AS n;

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
    pg_temp.uid ('admin_a2'),
    'project',
    NULL,
    test_id ('project_a'),
    'admin'
  ),
  (
    pg_temp.uid ('account_admin_b'),
    'account',
    NULL,
    test_id ('account_b'),
    'admin'
  ),
  (
    pg_temp.uid ('entity_admin_a'),
    'entity',
    'candidate',
    test_id ('candidate_a'),
    'admin'
  ),
  (
    pg_temp.uid ('admin_editor_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  ),
  (
    pg_temp.uid ('admin_editor_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'admin'
  ),
  (
    pg_temp.uid ('entity_admin_editor_a'),
    'entity',
    'candidate',
    test_id ('candidate_a'),
    'admin'
  ),
  (
    pg_temp.uid ('entity_admin_editor_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  ),
  (
    pg_temp.uid ('admin_account_admin_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'admin'
  ),
  (
    pg_temp.uid ('admin_account_admin_a'),
    'account',
    NULL,
    test_id ('account_a'),
    'admin'
  );

-- The reply of get_user_projects for one identity.
CREATE FUNCTION pg_temp.projects_of (p_name text) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_reply jsonb;
BEGIN
  PERFORM public.set_test_user('authenticated', pg_temp.uid(p_name));
  v_reply := public.get_user_projects();
  PERFORM public.reset_role();
  RETURN v_reply;
END;
$fn$;

-- One identity's reply reduced to project, role and permissions, in reply order.
CREATE FUNCTION pg_temp.summary_of (p_name text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object('project_id', e -> 'project_id', 'role', e -> 'role', 'permissions', e -> 'permissions')
      ORDER BY e.n
    ),
    '[]'::jsonb
  )
  FROM jsonb_array_elements(pg_temp.projects_of(p_name)) WITH ORDINALITY AS e (e, n);
$fn$;

-- The projects of one identity's reply whose permissions differ from the verbs user_can answers true for, asked as that identity; the empty string when none does.
CREATE FUNCTION pg_temp.permission_mismatches (p_name text) RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_result text;
BEGIN
  PERFORM public.set_test_user('authenticated', pg_temp.uid(p_name));

  SELECT COALESCE(string_agg(format('%s: reply %s, user_can %s', x.project_id, x.got, x.want), '; ' ORDER BY x.project_id), '')
  INTO v_result
  FROM (
    SELECT
      e ->> 'project_id' AS project_id,
      ARRAY(SELECT jsonb_array_elements_text(e -> 'permissions')) AS got,
      (
        SELECT COALESCE(array_agg(v::text ORDER BY v), '{}')
        FROM unnest(enum_range(NULL::public.grant_permission)) v
        WHERE public.user_can('project', (e ->> 'project_id')::uuid, v)
      ) AS want
    FROM jsonb_array_elements(public.get_user_projects()) e
  ) x
  WHERE x.got IS DISTINCT FROM x.want;

  PERFORM public.reset_role();
  RETURN v_result;
END;
$fn$;

-- =====================================================================
-- Who may call it
-- =====================================================================
SELECT
  ok (
    NOT has_function_privilege('anon', 'public.get_user_projects()', 'EXECUTE'),
    'USER-PROJECTS: anon cannot execute get_user_projects'
  );

SELECT
  ok (
    has_function_privilege(
      'authenticated',
      'public.get_user_projects()',
      'EXECUTE'
    ),
    'USER-PROJECTS: authenticated can execute get_user_projects'
  );

-- =====================================================================
-- Which projects, with which role
-- =====================================================================
SELECT
  is (
    pg_temp.projects_of ('no_grant'),
    '[]'::jsonb,
    'USER-PROJECTS: a user with no grant receives an empty array'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          k,
          ','
          ORDER BY
            k
        )
      FROM
        jsonb_object_keys(pg_temp.projects_of ('admin_a') -> 0) k
    ),
    'account_id,default_locale,name,permissions,project_id,role,status',
    'USER-PROJECTS: an entry has the keys project_id, account_id, name, status, default_locale, role and permissions'
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(
          jsonb_build_object(
            'project_id',
            e -> 'project_id',
            'role',
            e -> 'role'
          )
        )
      FROM
        jsonb_array_elements(pg_temp.projects_of ('admin_a')) e
    ),
    jsonb_build_array(
      jsonb_build_object(
        'project_id',
        test_id ('project_a'),
        'role',
        jsonb_build_object('scope', 'project', 'role', 'admin')
      )
    ),
    'USER-PROJECTS: a project admin receives exactly their project, as a project admin'
  );

SELECT
  is (
    pg_temp.summary_of ('candidate_a'),
    jsonb_build_array(
      jsonb_build_object(
        'project_id',
        test_id ('project_a'),
        'role',
        jsonb_build_object('scope', 'entity', 'role', 'editor'),
        'permissions',
        jsonb_build_array('project.read_structure')
      )
    ),
    'USER-PROJECTS: a candidate receives exactly their entity''s project, as an entity editor, with project.read_structure alone'
  );

SELECT
  is (
    pg_temp.summary_of ('entity_admin_a'),
    jsonb_build_array(
      jsonb_build_object(
        'project_id',
        test_id ('project_a'),
        'role',
        jsonb_build_object('scope', 'entity', 'role', 'admin'),
        'permissions',
        '[]'::jsonb
      )
    ),
    'USER-PROJECTS: an entity admin, whose grant confers nothing, receives their entity''s project with no permission'
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(
          e -> 'project_id'
          ORDER BY
            n
        )
      FROM
        jsonb_array_elements(pg_temp.projects_of ('account_admin_a')) WITH ORDINALITY AS x (e, n)
      WHERE
        e -> 'role' = jsonb_build_object('scope', 'account', 'role', 'admin')
    ),
    (
      SELECT
        jsonb_agg(
          to_jsonb(p.id)
          ORDER BY
            p.name,
            p.id
        )
      FROM
        public.projects p
      WHERE
        p.account_id = test_id ('account_a')
    ),
    'USER-PROJECTS: an account admin receives every project of the account, as an account admin, ordered by name'
  );

SELECT
  is (
    jsonb_array_length(pg_temp.projects_of ('account_admin_a')),
    (
      SELECT
        count(*)::integer
      FROM
        public.projects p
      WHERE
        p.account_id = test_id ('account_a')
    ),
    'USER-PROJECTS: an account admin receives no project of another account'
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(
          e -> 'project_id'
          ORDER BY
            n
        )
      FROM
        jsonb_array_elements(pg_temp.projects_of ('account_admin_b')) WITH ORDINALITY AS x (e, n)
    ),
    (
      SELECT
        jsonb_agg(
          to_jsonb(p.id)
          ORDER BY
            p.name,
            p.id
        )
      FROM
        public.projects p
      WHERE
        p.account_id = test_id ('account_b')
    ),
    'USER-PROJECTS: the admin of account B receives exactly the projects of account B'
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(
          e -> 'project_id'
          ORDER BY
            n
        )
      FROM
        jsonb_array_elements(pg_temp.projects_of ('super_admin')) WITH ORDINALITY AS x (e, n)
      WHERE
        e -> 'role' = jsonb_build_object('scope', 'global', 'role', 'admin')
    ),
    (
      SELECT
        jsonb_agg(
          to_jsonb(p.id)
          ORDER BY
            p.name,
            p.id
        )
      FROM
        public.projects p
    ),
    'USER-PROJECTS: a global admin receives every project, as a global admin, ordered by name then id'
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(e -> 'role')
      FROM
        jsonb_array_elements(pg_temp.projects_of ('admin_editor_a')) e
    ),
    jsonb_build_array(
      jsonb_build_object('scope', 'project', 'role', 'admin')
    ),
    'USER-PROJECTS: a user holding a project editor''s and a project admin''s grant is reported as the project admin'
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(e -> 'role')
      FROM
        jsonb_array_elements(pg_temp.projects_of ('entity_admin_editor_a')) e
      WHERE
        (e ->> 'project_id')::uuid = test_id ('project_a')
    ),
    jsonb_build_array(
      jsonb_build_object('scope', 'project', 'role', 'editor')
    ),
    'USER-PROJECTS: a user holding an entity admin''s and a project editor''s grant is reported as the project editor, the wider scope'
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(e -> 'role')
      FROM
        jsonb_array_elements(pg_temp.projects_of ('admin_account_admin_a')) e
      WHERE
        (e ->> 'project_id')::uuid = test_id ('project_a')
    ),
    jsonb_build_array(
      jsonb_build_object('scope', 'account', 'role', 'admin')
    ),
    'USER-PROJECTS: a user holding a project admin''s and an account admin''s grant is reported as the account admin'
  );

-- =====================================================================
-- The permissions are the ones user_can answers
-- =====================================================================
SELECT
  is (
    pg_temp.permission_mismatches (n),
    '',
    format(
      'USER-PROJECTS: for every project in the reply of %s, permissions are exactly the verbs user_can answers true for',
      n
    )
  )
FROM
  unnest(
    ARRAY[
      'super_admin',
      'account_admin_a',
      'admin_a',
      'admin_b',
      'project_editor_a',
      'candidate_a',
      'organization_a',
      'entity_admin_a',
      'admin_editor_a',
      'entity_admin_editor_a',
      'admin_account_admin_a'
    ]
  ) WITH ORDINALITY AS i (n, k)
ORDER BY
  i.k;

-- =====================================================================
-- An archived project is listed with its status
-- =====================================================================
UPDATE public.projects
SET
  status = 'archived'
WHERE
  id = test_id ('project_b');

SELECT
  is (
    (
      SELECT
        jsonb_agg(
          jsonb_build_object(
            'project_id',
            e -> 'project_id',
            'status',
            e -> 'status'
          )
        )
      FROM
        jsonb_array_elements(pg_temp.projects_of ('admin_b')) e
    ),
    jsonb_build_array(
      jsonb_build_object(
        'project_id',
        test_id ('project_b'),
        'status',
        'archived'
      )
    ),
    'USER-PROJECTS: an archived project is still listed, with its status'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
