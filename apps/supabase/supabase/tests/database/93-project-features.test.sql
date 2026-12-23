-- 93-project-features.test.sql: a project's feature list, its deployment default, who writes it and who reads it
--
-- Section 1 asserts the shape: `public.projects.features` is nullable with no default, `private.deployment_settings.default_features` is NOT NULL with the default `{llm}`, both take a list of well-formed keywords with no NULL and no repeat and refuse anything else with 23514, and no API role writes the project's list through the table, neither by UPDATE nor in a new row.
--
-- Section 2 asserts the writer, `public.set_project_features`: an admin of the project's account and a global admin write the list, a NULL list resets it to the default, a project admin, a project editor, another account's admin and anon are refused with 42501 and change nothing, a NULL project is 22023, a project that does not exist is P0002 for a global admin and 42501 for anyone else, and a malformed list is 23514.
--
-- Section 3 asserts the reader, `public.project_features`: a project admin and a project editor read the stored list, else the deployment's `default_features`, else `{llm}` when the deployment has no settings row; a user with no grant on the project and anon are refused with 42501, a NULL project is 22023, and a project that does not exist is P0002 for a global admin and 42501 for anyone else.
--
-- Section 4 asserts the audit row: each change of the list writes one `project.features` row with the old and the new list, a write of the same list writes none, and a write that changes the status too writes both rows.
--
-- Every assertion's description begins with `FEATURES: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, test_seed_fixture_grants, set_test_user, reset_role)
-- - 100-tenancy.sql (public.projects.features, private.feature_keywords_valid)
-- - 109-deployment-settings.sql (private.deployment_settings.default_features)
-- - 110-admin-audit-log.sql (public.admin_audit_log)
-- - 307-audit-triggers.sql (record_project_audit)
-- - 512-project-settings-rpcs.sql (set_project_features, project_features)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (58);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- =====================================================================
-- Section 1: the two columns and the keyword rule
-- =====================================================================
SELECT
  has_column (
    'public',
    'projects',
    'features',
    'FEATURES: public.projects has a features column'
  );

SELECT
  col_is_null (
    'public',
    'projects',
    'features',
    'FEATURES: public.projects.features is nullable'
  );

SELECT
  col_hasnt_default (
    'public',
    'projects',
    'features',
    'FEATURES: public.projects.features has no default'
  );

SELECT
  has_column (
    'private',
    'deployment_settings',
    'default_features',
    'FEATURES: private.deployment_settings has a default_features column'
  );

SELECT
  col_not_null (
    'private',
    'deployment_settings',
    'default_features',
    'FEATURES: private.deployment_settings.default_features is NOT NULL'
  );

SELECT
  col_default_is (
    'private',
    'deployment_settings',
    'default_features',
    '{llm}'::text[],
    'FEATURES: private.deployment_settings.default_features defaults to {llm}'
  );

SELECT
  lives_ok (
    format(
      $$UPDATE public.projects SET features = %L WHERE id = %L$$,
      v.list,
      test_id ('project_a')
    ),
    format('FEATURES: the owner stores the list %s', v.list)
  )
FROM
  (
    VALUES
      (1, '{llm}'),
      (2, '{}'),
      (3, '{llm,x-y_1}')
  ) AS v (n, list)
ORDER BY
  v.n;

-- The refused lists: an upper-case letter, a leading digit, a repeat, a NULL entry and a keyword of 33 characters.
CREATE TEMP TABLE refused_lists (n integer, list text, what text);

INSERT INTO
  refused_lists
VALUES
  (1, 'ARRAY[''LLM'']', 'an upper-case keyword'),
  (
    2,
    'ARRAY[''1x'']',
    'a keyword starting with a digit'
  ),
  (
    3,
    'ARRAY[''llm'', ''llm'']',
    'a repeated keyword'
  ),
  (4, 'ARRAY[NULL]::text[]', 'a NULL entry'),
  (
    5,
    format('ARRAY[%L]', 'a' || repeat('b', 32)),
    'a keyword of 33 characters'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE public.projects SET features = %s WHERE id = %L$$,
      r.list,
      test_id ('project_a')
    ),
    '23514',
    NULL,
    format(
      'FEATURES: a project list with %s is refused',
      r.what
    )
  )
FROM
  refused_lists r
ORDER BY
  r.n;

SELECT
  throws_ok (
    format(
      $$UPDATE private.deployment_settings SET default_features = %s$$,
      r.list
    ),
    '23514',
    NULL,
    format(
      'FEATURES: a deployment default with %s is refused',
      r.what
    )
  )
FROM
  refused_lists r
ORDER BY
  r.n;

SELECT
  is (
    has_column_privilege(
      'authenticated',
      'public.projects',
      'features',
      'UPDATE'
    ),
    false,
    'FEATURES: authenticated holds no UPDATE on public.projects.features'
  );

UPDATE public.projects
SET
  features = NULL
WHERE
  id = test_id ('project_a');

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('account_admin_a'),
    test_user_grants ('account_admin_a')
  );

SELECT
  throws_ok (
    format(
      $$UPDATE public.projects SET features = '{}' WHERE id = %L$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'FEATURES: an admin of account A cannot write the list of project A through the table'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        p.features
      FROM
        public.projects p
      WHERE
        p.id = test_id ('project_a')
    ),
    NULL::text[],
    'FEATURES: the list of project A is still unset after the refused write'
  );

-- A new project's list is not written through the table either, so the list's every value is set by the audited function: an admin of account A inserts a project without a list and is refused one with a list.
SELECT
  is (
    has_column_privilege(
      'authenticated',
      'public.projects',
      'features',
      'INSERT'
    ),
    false,
    'FEATURES: authenticated holds no INSERT on public.projects.features'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('account_admin_a'),
    test_user_grants ('account_admin_a')
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.projects (id, account_id, name, features) VALUES ('88880000-0000-4000-8000-0000000000a1', %L, 'Project 8888', '{llm,other}')$$,
      test_id ('account_a')
    ),
    '42501',
    NULL,
    'FEATURES: an admin of account A cannot insert a project with a list'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO public.projects (id, account_id, name, default_locale, open_for_voters) VALUES ('88880000-0000-4000-8000-0000000000a2', %L, 'Project 8888', 'en', false)$$,
      test_id ('account_a')
    ),
    'FEATURES: an admin of account A still inserts a project without a list'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        p.features
      FROM
        public.projects p
      WHERE
        p.id = '88880000-0000-4000-8000-0000000000a2'
    ),
    NULL::text[],
    'FEATURES: the project inserted through the table follows the deployment''s default'
  );

-- =====================================================================
-- Section 2: public.set_project_features
--
-- Two identities beside the fixture's: a project editor of project A and an admin of account B.
-- =====================================================================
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
    'cccccccc-cccc-cccc-cccc-000000000881',
    '00000000-0000-0000-0000-000000000000',
    'features_editor_a@test.com',
    '',
    'authenticated',
    'authenticated',
    now(),
    '{}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  ),
  (
    'cccccccc-cccc-cccc-cccc-000000000882',
    '00000000-0000-0000-0000-000000000000',
    'features_account_admin_b@test.com',
    '',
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
    'cccccccc-cccc-cccc-cccc-000000000881',
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  ),
  (
    'cccccccc-cccc-cccc-cccc-000000000882',
    'account',
    NULL,
    test_id ('account_b'),
    'admin'
  );

SELECT
  ok (
    COALESCE(
      (
        SELECT
          bool_and(
            p.prosecdef
            AND p.proconfig = ARRAY['search_path=""']
          )
          AND count(*) = 2
        FROM
          pg_proc p
        WHERE
          p.oid IN (
            to_regprocedure('public.set_project_features(uuid, text[])'),
            to_regprocedure('public.project_features(uuid)')
          )
      ),
      false
    ),
    'FEATURES: set_project_features and project_features are SECURITY DEFINER and pin an empty search_path'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          format(
            '%s anon=%s authenticated=%s service_role=%s',
            f.name,
            has_function_privilege('anon', to_regprocedure(f.name), 'EXECUTE'),
            has_function_privilege(
              'authenticated',
              to_regprocedure(f.name),
              'EXECUTE'
            ),
            has_function_privilege(
              'service_role',
              to_regprocedure(f.name),
              'EXECUTE'
            )
          ),
          '; '
          ORDER BY
            f.name
        )
      FROM
        (
          VALUES
            ('public.project_features(uuid)'),
            ('public.set_project_features(uuid, text[])')
        ) AS f (name)
    ),
    'public.project_features(uuid) anon=f authenticated=t service_role=f; public.set_project_features(uuid, text[]) anon=f authenticated=t service_role=f',
    'FEATURES: authenticated alone executes set_project_features and project_features'
  );

-- The stored list of project A, read as the owner.
CREATE FUNCTION pg_temp.stored_features () RETURNS text[] LANGUAGE sql AS $fn$
  SELECT p.features FROM public.projects p WHERE p.id = public.test_id('project_a');
$fn$;

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('account_admin_a'),
    test_user_grants ('account_admin_a')
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.set_project_features (%L, '{}')$$,
      test_id ('project_a')
    ),
    'FEATURES: an admin of account A sets the empty list on project A'
  );

SELECT
  is (
    public.project_features (test_id ('project_a')),
    '{}'::text[],
    'FEATURES: project A then answers the empty list'
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.set_project_features (%L, NULL)$$,
      test_id ('project_a')
    ),
    'FEATURES: an admin of account A resets the list of project A'
  );

SELECT
  is (
    public.project_features (test_id ('project_a')),
    '{llm}'::text[],
    'FEATURES: project A then answers the deployment default {llm}'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('super_admin'));

SELECT
  lives_ok (
    format(
      $$SELECT public.set_project_features (%L, '{llm,x}')$$,
      test_id ('project_a')
    ),
    'FEATURES: a global admin sets {llm,x} on project A'
  );

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.stored_features (),
    '{llm,x}'::text[],
    'FEATURES: project A stores {llm,x}'
  );

-- One refused caller: the call raises 42501 and the list of project A is unchanged after it.
CREATE FUNCTION pg_temp.refused_writer (p_user_id uuid, p_who text) RETURNS SETOF text LANGUAGE plpgsql AS $fn$
BEGIN
  IF p_user_id IS NULL THEN
    PERFORM public.set_test_user('anon');
  ELSE
    PERFORM public.set_test_user('authenticated', p_user_id);
  END IF;

  RETURN NEXT throws_ok(
    format($sql$SELECT public.set_project_features (%L, '{}')$sql$, public.test_id('project_a')),
    '42501',
    NULL,
    format('FEATURES: %s cannot write the list of project A', p_who)
  );

  PERFORM public.reset_role();

  RETURN NEXT is(
    pg_temp.stored_features(),
    '{llm,x}'::text[],
    format('FEATURES: the list of project A is unchanged after the call of %s', p_who)
  );
END;
$fn$;

SELECT
  checks.line
FROM
  (
    VALUES
      (
        1,
        test_user_id ('admin_a'),
        'a project admin of project A'
      ),
      (
        2,
        'cccccccc-cccc-cccc-cccc-000000000881'::uuid,
        'a project editor of project A'
      ),
      (
        3,
        'cccccccc-cccc-cccc-cccc-000000000882'::uuid,
        'an admin of account B'
      ),
      (4, NULL::uuid, 'anon')
  ) AS callers (n, user_id, who)
  CROSS JOIN LATERAL pg_temp.refused_writer (callers.user_id, callers.who) AS checks (line)
ORDER BY
  callers.n;

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

SELECT
  throws_ok (
    $$SELECT public.set_project_features (NULL, '{}')$$,
    '22023',
    NULL,
    'FEATURES: set_project_features refuses a NULL project'
  );

SELECT
  throws_ok (
    $$SELECT public.set_project_features ('88880000-0000-4000-8000-000000000001', '{}')$$,
    '42501',
    NULL,
    'FEATURES: an admin of account A is refused a project that does not exist'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.set_project_features (%L, '{LLM}')$$,
      test_id ('project_a')
    ),
    '23514',
    NULL,
    'FEATURES: set_project_features refuses a malformed list'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('super_admin'));

SELECT
  throws_ok (
    $$SELECT public.set_project_features ('88880000-0000-4000-8000-000000000001', '{}')$$,
    'P0002',
    NULL,
    'FEATURES: a global admin is told that the project does not exist'
  );

-- =====================================================================
-- Section 3: public.project_features
-- =====================================================================
SELECT
  reset_role ();

UPDATE public.projects
SET
  features = NULL
WHERE
  id = test_id ('project_a');

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  is (
    public.project_features (test_id ('project_a')),
    '{llm}'::text[],
    'FEATURES: a project admin of project A reads the deployment default {llm}'
  );

SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-000000000881'
  );

SELECT
  is (
    public.project_features (test_id ('project_a')),
    '{llm}'::text[],
    'FEATURES: a project editor of project A reads the deployment default {llm}'
  );

SELECT
  reset_role ();

UPDATE private.deployment_settings
SET
  default_features = '{}';

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  is (
    public.project_features (test_id ('project_a')),
    '{}'::text[],
    'FEATURES: with the deployment default set to the empty list, project A answers the empty list'
  );

SELECT
  reset_role ();

DELETE FROM private.deployment_settings;

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  is (
    public.project_features (test_id ('project_a')),
    '{llm}'::text[],
    'FEATURES: with no deployment settings row, project A answers {llm}'
  );

SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-000000000882'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.project_features (%L)$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'FEATURES: an admin of account B cannot read the list of project A'
  );

SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    format(
      $$SELECT public.project_features (%L)$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'FEATURES: anon cannot read the list of project A'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  throws_ok (
    $$SELECT public.project_features (NULL)$$,
    '22023',
    NULL,
    'FEATURES: project_features refuses a NULL project'
  );

SELECT
  throws_ok (
    $$SELECT public.project_features ('88880000-0000-4000-8000-000000000001')$$,
    '42501',
    NULL,
    'FEATURES: a project admin is refused a project that does not exist'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('super_admin'));

SELECT
  throws_ok (
    $$SELECT public.project_features ('88880000-0000-4000-8000-000000000001')$$,
    'P0002',
    NULL,
    'FEATURES: a global admin reading a project that does not exist is told so'
  );

-- =====================================================================
-- Section 4: the project.features audit row
-- =====================================================================
SELECT
  reset_role ();

-- The last audit row's id before an action, so that only the rows the action wrote are read.
CREATE FUNCTION pg_temp.mark () RETURNS void LANGUAGE sql AS $fn$
  SELECT set_config('test.audit_mark', COALESCE((SELECT max(l.id) FROM public.admin_audit_log l), 0)::text, true);
$fn$;

-- The rows of one action on project A written since the mark, without their ids and times.
CREATE FUNCTION pg_temp.rows_since (p_action text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'project_id', l.project_id,
        'account_id', l.account_id,
        'actor_id', l.actor_id,
        'subject_user_id', l.subject_user_id,
        'fields', l.fields,
        'details', l.details
      )
      ORDER BY l.id
    ),
    '[]'::jsonb
  )
  FROM public.admin_audit_log l
  WHERE l.id > current_setting('test.audit_mark')::bigint
    AND l.action = p_action
    AND l.entity_id IS NULL;
$fn$;

SELECT
  pg_temp.mark ();

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

SELECT
  public.set_project_features (test_id ('project_a'), '{}');

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.rows_since ('project.features'),
    jsonb_build_array(
      jsonb_build_object(
        'project_id',
        test_id ('project_a'),
        'account_id',
        NULL,
        'actor_id',
        test_user_id ('account_admin_a'),
        'subject_user_id',
        NULL,
        'fields',
        '{features}'::text[],
        'details',
        '{"from": null, "to": []}'::jsonb
      )
    ),
    'FEATURES: setting the list writes one project.features row with the old and the new list, the caller as actor'
  );

SELECT
  pg_temp.mark ();

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

SELECT
  public.set_project_features (test_id ('project_a'), '{}');

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.rows_since ('project.features'),
    '[]'::jsonb,
    'FEATURES: setting the same list again writes no row'
  );

SELECT
  pg_temp.mark ();

UPDATE public.projects
SET
  status = 'suspended',
  features = '{llm}'
WHERE
  id = test_id ('project_a');

SELECT
  is (
    format(
      '%s %s',
      pg_temp.rows_since ('project.status') -> 0 -> 'details',
      pg_temp.rows_since ('project.features') -> 0 -> 'details'
    ),
    '{"to": "suspended", "from": "active"} {"to": ["llm"], "from": []}',
    'FEATURES: a write changing the status and the list writes one project.status and one project.features row'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
