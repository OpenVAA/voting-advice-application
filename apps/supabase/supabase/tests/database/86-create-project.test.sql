-- 86-create-project.test.sql: projects.locales, the one project seeding function and the create-project RPC
--
-- Section 1 asserts `projects.locales` and its check: NULL stores no subset, and a stored list has at least one entry, no NULL and no repeat, only well-formed locale codes, and the row's `default_locale` among them. It also asserts that the roles that write `public.projects` through the table still can with the check in place.
--
-- Section 2 asserts `private.project_create`, which no API role can execute: the three rows it writes, that a second call leaves existing rows as they are, and that a refused call leaves nothing behind.
--
-- Section 3 asserts `public.create_project`: who may call it, what one call writes, that a refused call writes nothing, that the owner's seeding call and the RPC write equal rows, and that the created project is usable by a voter and a contestant once its admin opens it.
--
-- `private.deployment_settings` is closed to every API role, so the file writes the tenant zone and the default served entity types as the owner, inside its transaction. Every assertion's description begins with `CREATE-PROJECT: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, set_test_user, reset_role)
-- - 100-tenancy.sql (public.projects.locales, private.project_locales_valid)
-- - 109-deployment-settings.sql (tenant_zone, default_served_entity_types)
-- - 306-project-domains.sql (public.project_domains and its rules)
-- - 510-tenancy-rpcs.sql (private.project_create, public.create_project)
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (76);

SELECT
  create_test_data ();

UPDATE private.deployment_settings
SET
  tenant_zone = 'vaa.example.org',
  default_served_entity_types = '{"candidate": {"registrationModes": ["email"]}}';

-- =====================================================================
-- Instruments
-- =====================================================================
-- The number of rows one statement affected, as the calling session ran it.
CREATE FUNCTION pg_temp.affected (p_sql text) RETURNS integer LANGUAGE plpgsql AS $fn$
DECLARE
  v_rows integer;
BEGIN
  EXECUTE p_sql;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows;
END;
$fn$;

-- The rows that name one project id, one count per table.
CREATE FUNCTION pg_temp.rows_of (p_project_id uuid) RETURNS text LANGUAGE sql AS $fn$
  SELECT format(
    'projects=%s app_settings=%s project_domains=%s',
    (SELECT count(*) FROM public.projects WHERE id = p_project_id),
    (SELECT count(*) FROM public.app_settings WHERE project_id = p_project_id),
    (SELECT count(*) FROM public.project_domains WHERE project_id = p_project_id)
  );
$fn$;

-- The three seeded rows of one project as one text, every column included.
CREATE FUNCTION pg_temp.snapshot_of (p_project_id uuid) RETURNS text LANGUAGE sql AS $fn$
  SELECT concat_ws(
    ' | ',
    (SELECT to_jsonb(p)::text FROM public.projects p WHERE p.id = p_project_id),
    (SELECT to_jsonb(s)::text FROM public.app_settings s WHERE s.project_id = p_project_id),
    (SELECT string_agg(to_jsonb(d)::text, ', ' ORDER BY d.host) FROM public.project_domains d WHERE d.project_id = p_project_id)
  );
$fn$;

-- One refused call of private.project_create: it raises the named code and leaves no row that names the project id.
CREATE FUNCTION pg_temp.refused_seed (
  p_project_id uuid,
  p_account_id uuid,
  p_name text,
  p_locales text[],
  p_subdomain text,
  p_code text,
  p_what text
) RETURNS SETOF text LANGUAGE plpgsql AS $fn$
BEGIN
  RETURN NEXT throws_ok(
    format(
      $sql$SELECT private.project_create (%L, %L, %L, 'en', %L, false, %L)$sql$,
      p_project_id, p_account_id, p_name, p_locales, p_subdomain
    ),
    p_code,
    NULL,
    format('CREATE-PROJECT: project_create with %s is refused with %s', p_what, p_code)
  );

  RETURN NEXT is(
    pg_temp.rows_of(p_project_id),
    'projects=0 app_settings=0 project_domains=0',
    format('CREATE-PROJECT: project_create with %s leaves no project, settings or host row behind', p_what)
  );
END;
$fn$;

-- =====================================================================
-- Section 1: projects.locales and its check
-- =====================================================================
SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.projects p
      WHERE
        p.id IN (test_id ('project_a'), test_id ('project_b'))
        AND p.locales IS NULL
    ),
    2::bigint,
    'CREATE-PROJECT: both fixture projects store no locale subset'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE public.projects SET locales = %L::text[] WHERE id = %L$$,
      bad.locales,
      test_id ('project_a')
    ),
    '23514',
    NULL,
    format(
      'CREATE-PROJECT: the locale list %s is refused for a project whose default is en',
      bad.locales
    )
  )
FROM
  unnest(
    ARRAY[
      '{}',
      '{en,NULL}',
      '{en,fi,en}',
      '{en,EN}',
      '{en,english}',
      '{en,en_GB}',
      '{fi,sv}'
    ]
  ) WITH ORDINALITY AS bad (locales, n)
ORDER BY
  bad.n;

SELECT
  lives_ok (
    format(
      $$UPDATE public.projects SET locales = '{en,fi,sv}' WHERE id = %L$$,
      test_id ('project_a')
    ),
    'CREATE-PROJECT: a list of well-formed codes that holds the default is accepted'
  );

SELECT
  lives_ok (
    format(
      $$UPDATE public.projects SET default_locale = 'en-GB', locales = '{en-GB}' WHERE id = %L$$,
      test_id ('project_a')
    ),
    'CREATE-PROJECT: a code with a region is accepted as the default and as the list''s one entry'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE public.projects SET default_locale = 'fi' WHERE id = %L$$,
      test_id ('project_a')
    ),
    '23514',
    NULL,
    'CREATE-PROJECT: changing the default to a code outside the stored list is refused'
  );

SELECT
  lives_ok (
    format(
      $$UPDATE public.projects SET locales = NULL, default_locale = 'fi' WHERE id = %L$$,
      test_id ('project_a')
    ),
    'CREATE-PROJECT: with no list stored, any default is accepted'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          r.name,
          ','
          ORDER BY
            r.n
        )
      FROM
        unnest(ARRAY['anon', 'authenticated', 'service_role']) WITH ORDINALITY AS r (name, n)
      WHERE
        has_function_privilege(
          r.name,
          to_regprocedure('private.project_locales_valid(text[], text)'),
          'EXECUTE'
        )
    ),
    'anon,authenticated,service_role',
    'CREATE-PROJECT: the roles that write public.projects can execute the check function'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  lives_ok (
    format(
      $$UPDATE public.projects SET name = 'Project A, renamed' WHERE id = %L$$,
      test_id ('project_a')
    ),
    'CREATE-PROJECT: with the check in place a project admin''s update of its project raises nothing'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        p.name
      FROM
        public.projects p
      WHERE
        p.id = test_id ('project_a')
    ),
    'Project A, renamed',
    'CREATE-PROJECT: and it changed the row'
  );

SELECT
  set_config('role', 'service_role', true);

SELECT
  lives_ok (
    format(
      $$INSERT INTO public.projects (id, account_id, name, default_locale) VALUES ('81810000-0000-4000-8000-000000000001', %L, 'Project 8181', 'en')$$,
      test_id ('account_a')
    ),
    'CREATE-PROJECT: with the check in place the service role still inserts a project row'
  );

SELECT
  lives_ok (
    $$UPDATE public.projects SET open_for_voters = true WHERE id = '81810000-0000-4000-8000-000000000001'$$,
    'CREATE-PROJECT: with the check in place the service role still updates a project row'
  );

SELECT
  reset_role ();

-- =====================================================================
-- Section 2: private.project_create
-- =====================================================================
SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        unnest(ARRAY['anon', 'authenticated', 'service_role']) AS r (name)
      WHERE
        COALESCE(
          has_function_privilege(
            r.name,
            to_regprocedure(
              'private.project_create(uuid, uuid, text, text, text[], boolean, text)'
            ),
            'EXECUTE'
          ),
          true
        )
    ),
    0::bigint,
    'CREATE-PROJECT: anon, authenticated and service_role cannot execute private.project_create'
  );

SELECT
  is (
    private.project_create (
      '81810000-0000-4000-8000-000000000002',
      test_id ('account_a'),
      'Seeded',
      'en',
      '{en,fi}',
      false,
      'demo'
    ),
    '81810000-0000-4000-8000-000000000002'::uuid,
    'CREATE-PROJECT: project_create returns the id it was given'
  );

SELECT
  is (
    (
      SELECT
        to_jsonb(p) - 'created_at' - 'updated_at'
      FROM
        public.projects p
      WHERE
        p.id = '81810000-0000-4000-8000-000000000002'
    ),
    jsonb_build_object(
      'id',
      '81810000-0000-4000-8000-000000000002',
      'account_id',
      test_id ('account_a'),
      'name',
      'Seeded',
      'default_locale',
      'en',
      'locales',
      ARRAY['en', 'fi'],
      'open_for_voters',
      false,
      'status',
      'active',
      'features',
      NULL::text[]
    ),
    'CREATE-PROJECT: the project row holds the given values, is active, is closed to voters and follows the deployment''s feature list'
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(s.settings)
      FROM
        public.app_settings s
      WHERE
        s.project_id = '81810000-0000-4000-8000-000000000002'
    ),
    '[{"contestantApp": {"servedEntityTypes": {"candidate": {"registrationModes": ["email"]}}}}]'::jsonb,
    'CREATE-PROJECT: the one settings row holds exactly the deployment''s default served entity types'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          format(
            '%s %s %s %s',
            d.host,
            d.kind,
            d.is_primary,
            d.verified_at IS NOT NULL
          ),
          ', '
        )
      FROM
        public.project_domains d
      WHERE
        d.project_id = '81810000-0000-4000-8000-000000000002'
    ),
    'demo.vaa.example.org subdomain t t',
    'CREATE-PROJECT: the one host is the label under the tenant zone, a subdomain, primary and verified'
  );

-- An administrator's change between two calls: the second call must leave it.
UPDATE public.projects
SET
  open_for_voters = true,
  name = 'Seeded, renamed'
WHERE
  id = '81810000-0000-4000-8000-000000000002';

SELECT
  set_config(
    'test.seeded_snapshot',
    pg_temp.snapshot_of ('81810000-0000-4000-8000-000000000002'),
    true
  );

SELECT
  is (
    private.project_create (
      '81810000-0000-4000-8000-000000000002',
      test_id ('account_a'),
      'Seeded',
      'en',
      '{en,fi}',
      false,
      'demo'
    ),
    '81810000-0000-4000-8000-000000000002'::uuid,
    'CREATE-PROJECT: a second identical call returns the id'
  );

SELECT
  is (
    pg_temp.snapshot_of ('81810000-0000-4000-8000-000000000002'),
    current_setting('test.seeded_snapshot'),
    'CREATE-PROJECT: the second call adds no row and leaves the three rows as they were, the administrator''s change included'
  );

SELECT
  is (
    private.project_create (
      '81810000-0000-4000-8000-000000000003',
      test_id ('account_a'),
      'No host',
      'fi',
      NULL,
      NULL,
      NULL
    ),
    '81810000-0000-4000-8000-000000000003'::uuid,
    'CREATE-PROJECT: project_create accepts a NULL locale list, a NULL open_for_voters and a NULL subdomain'
  );

SELECT
  is (
    (
      SELECT
        format(
          '%s %s %s | %s',
          p.locales IS NULL,
          p.open_for_voters,
          p.default_locale,
          pg_temp.rows_of (p.id)
        )
      FROM
        public.projects p
      WHERE
        p.id = '81810000-0000-4000-8000-000000000003'
    ),
    't f fi | projects=1 app_settings=1 project_domains=0',
    'CREATE-PROJECT: such a call stores no locale subset, a closed project and its settings row, and writes no host'
  );

SELECT
  checks.line
FROM
  (
    VALUES
      (
        1,
        test_id ('account_a'),
        'Refused',
        '{en}'::text[],
        'admin',
        'OV102',
        'the reserved label admin'
      ),
      (
        2,
        test_id ('account_a'),
        'Refused',
        '{en}',
        'a.b',
        'OV101',
        'a subdomain of two labels'
      ),
      (
        3,
        test_id ('account_a'),
        'Refused',
        '{en}',
        'demo',
        '23505',
        'a label another project holds'
      ),
      (
        4,
        test_id ('account_a'),
        'Refused',
        '{fi,sv}',
        'fresh',
        '23514',
        'a locale list that lacks the default'
      ),
      (
        5,
        '81810000-0000-4000-8000-0000000000aa'::uuid,
        'Refused',
        '{en}',
        'fresh',
        '23503',
        'an account that does not exist'
      ),
      (
        6,
        test_id ('account_a'),
        '   ',
        '{en}',
        'fresh',
        '22023',
        'a blank name'
      )
  ) AS refused (
    n,
    account_id,
    name,
    locales,
    subdomain,
    code,
    what
  )
  CROSS JOIN LATERAL pg_temp.refused_seed (
    '81810000-0000-4000-8000-000000000004',
    refused.account_id,
    refused.name,
    refused.locales,
    refused.subdomain,
    refused.code,
    refused.what
  ) AS checks (line)
ORDER BY
  refused.n;

SELECT
  reset_role ();

-- =====================================================================
-- Section 3: public.create_project
-- =====================================================================
-- Three identities the fixture lacks: a project editor of project A, an admin of account B and a user with no grant.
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
    'cccccccc-cccc-cccc-cccc-000000000811',
    '00000000-0000-0000-0000-000000000000',
    'editor_a@test.com',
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
    'cccccccc-cccc-cccc-cccc-000000000812',
    '00000000-0000-0000-0000-000000000000',
    'account_admin_b@test.com',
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
    'cccccccc-cccc-cccc-cccc-000000000813',
    '00000000-0000-0000-0000-000000000000',
    'no_grant@test.com',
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
    'cccccccc-cccc-cccc-cccc-000000000811',
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  ),
  (
    'cccccccc-cccc-cccc-cccc-000000000812',
    'account',
    NULL,
    test_id ('account_b'),
    'admin'
  );

-- The fixture's grant rows are written by the first set_test_user call that is handed an identity's grants.
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('account_admin_a'),
    test_user_grants ('account_admin_a')
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('super_admin'),
    test_user_grants ('super_admin')
  );

SELECT
  reset_role ();

-- One call of create_project by one identity, refused with the named code.
CREATE FUNCTION pg_temp.refused_call (
  p_user_id uuid,
  p_account_id uuid,
  p_default_locale text,
  p_locales text[],
  p_subdomain text,
  p_code text,
  p_what text
) RETURNS SETOF text LANGUAGE plpgsql AS $fn$
BEGIN
  PERFORM public.set_test_user('authenticated', p_user_id);

  RETURN NEXT throws_ok(
    format(
      $sql$SELECT public.create_project (%L, 'Refused', %L, %L, %L)$sql$,
      p_account_id, p_default_locale, p_locales, p_subdomain
    ),
    p_code,
    NULL,
    format('CREATE-PROJECT: create_project %s is refused with %s', p_what, p_code)
  );

  PERFORM public.reset_role();
END;
$fn$;

-- The seeded rows of one project without the columns that differ between any two projects.
CREATE FUNCTION pg_temp.project_shape (p_project_id uuid) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT to_jsonb(p) - 'id' - 'created_at' - 'updated_at' FROM public.projects p WHERE p.id = p_project_id;
$fn$;

CREATE FUNCTION pg_temp.domains_shape (p_project_id uuid) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_agg(to_jsonb(d) - 'host' - 'project_id' - 'verified_at' - 'created_at' - 'updated_at')
  FROM public.project_domains d
  WHERE d.project_id = p_project_id;
$fn$;

CREATE FUNCTION pg_temp.project_count () RETURNS bigint LANGUAGE sql AS $fn$
  SELECT count(*) FROM public.projects;
$fn$;

SELECT
  set_config(
    't81.projects',
    pg_temp.project_count ()::text,
    true
  );

SELECT
  ok (
    COALESCE(
      (
        SELECT
          p.prosecdef
          AND p.proconfig = ARRAY['search_path=""']
        FROM
          pg_proc p
        WHERE
          p.oid = to_regprocedure(
            'public.create_project(uuid, text, text, text[], text)'
          )
      ),
      false
    ),
    'CREATE-PROJECT: create_project is SECURITY DEFINER and pins an empty search_path'
  );

SELECT
  ok (
    COALESCE(
      NOT has_function_privilege(
        'anon',
        to_regprocedure(
          'public.create_project(uuid, text, text, text[], text)'
        ),
        'EXECUTE'
      )
      AND NOT has_function_privilege(
        'service_role',
        to_regprocedure(
          'public.create_project(uuid, text, text, text[], text)'
        ),
        'EXECUTE'
      )
      AND has_function_privilege(
        'authenticated',
        to_regprocedure(
          'public.create_project(uuid, text, text, text[], text)'
        ),
        'EXECUTE'
      ),
      false
    ),
    'CREATE-PROJECT: neither anon nor the service role can EXECUTE create_project, and authenticated can'
  );

-- Authority: only a holder of account.manage_projects on the account creates a project in it.
SELECT
  checks.line
FROM
  (
    VALUES
      (
        1,
        test_user_id ('admin_a'),
        test_id ('account_a'),
        'by a project admin for its account'
      ),
      (
        2,
        'cccccccc-cccc-cccc-cccc-000000000811'::uuid,
        test_id ('account_a'),
        'by a project editor for its account'
      ),
      (
        3,
        'cccccccc-cccc-cccc-cccc-000000000812'::uuid,
        test_id ('account_a'),
        'by the admin of account B for account A'
      ),
      (
        4,
        test_user_id ('candidate_a'),
        test_id ('account_a'),
        'by a candidate for its account'
      ),
      (
        5,
        'cccccccc-cccc-cccc-cccc-000000000813'::uuid,
        test_id ('account_a'),
        'by a user with no grant'
      ),
      (
        6,
        test_user_id ('account_admin_a'),
        test_id ('account_b'),
        'by the admin of account A for account B'
      ),
      (
        7,
        test_user_id ('account_admin_a'),
        '81810000-0000-4000-8000-0000000000aa'::uuid,
        'by an account admin for an account that does not exist'
      )
  ) AS refused (n, user_id, account_id, what)
  CROSS JOIN LATERAL pg_temp.refused_call (
    refused.user_id,
    refused.account_id,
    'en',
    NULL,
    'refused',
    '42501',
    refused.what
  ) AS checks (line)
ORDER BY
  refused.n;

SELECT
  checks.line
FROM
  pg_temp.refused_call (
    test_user_id ('super_admin'),
    '81810000-0000-4000-8000-0000000000aa',
    'en',
    NULL,
    'refused',
    'P0002',
    'by a global admin for an account that does not exist'
  ) AS checks (line);

SELECT
  is (
    pg_temp.project_count ()::text,
    current_setting('t81.projects'),
    'CREATE-PROJECT: no project exists that did not before the refused calls'
  );

-- Creation.
SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

SELECT
  lives_ok (
    format(
      $$SELECT set_config('t81.north', public.create_project (%L, 'North', 'fi', '{fi,sv,en}', 'north')::text, true)$$,
      test_id ('account_a')
    ),
    'CREATE-PROJECT: an account admin creates a project in its account'
  );

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.project_shape (
      NULLIF(current_setting('t81.north', true), '')::uuid
    ),
    jsonb_build_object(
      'account_id',
      test_id ('account_a'),
      'name',
      'North',
      'default_locale',
      'fi',
      'locales',
      '["fi", "sv", "en"]'::jsonb,
      'status',
      'active',
      'open_for_voters',
      false,
      'features',
      NULL::text[]
    ),
    'CREATE-PROJECT: the created project is in the account with the given name and locales, active, closed to voters and follows the deployment''s feature list'
  );

SELECT
  is (
    pg_temp.rows_of (
      NULLIF(current_setting('t81.north', true), '')::uuid
    ),
    'projects=1 app_settings=1 project_domains=1',
    'CREATE-PROJECT: it has one settings row and one host'
  );

SELECT
  is (
    (
      SELECT
        format(
          '%s %s primary=%s verified=%s',
          d.host,
          d.kind,
          d.is_primary,
          d.verified_at IS NOT NULL
        )
      FROM
        public.project_domains d
      WHERE
        d.project_id = NULLIF(current_setting('t81.north', true), '')::uuid
    ),
    'north.vaa.example.org subdomain primary=t verified=t',
    'CREATE-PROJECT: the host is the label under the tenant zone, a verified primary subdomain'
  );

SELECT
  set_test_user ('anon');

SELECT
  is (
    public.project_for_host ('north.vaa.example.org'),
    NULLIF(current_setting('t81.north', true), '')::uuid,
    'CREATE-PROJECT: project_for_host answers the created project at its host'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('super_admin'));

SELECT
  lives_ok (
    format(
      $$SELECT set_config('t81.south', public.create_project (%L, 'South', 'en', NULL, 'south')::text, true)$$,
      test_id ('account_a')
    ),
    'CREATE-PROJECT: a global admin creates a project in account A'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        p.account_id
      FROM
        public.projects p
      WHERE
        p.id = NULLIF(current_setting('t81.south', true), '')::uuid
    ),
    test_id ('account_a'),
    'CREATE-PROJECT: and that project is in account A'
  );

SELECT
  set_config(
    't81.projects',
    pg_temp.project_count ()::text,
    true
  );

SELECT
  checks.line
FROM
  (
    VALUES
      (
        1,
        'fi',
        '{fi,sv}'::text[],
        'north',
        '23505',
        'with a label another project holds'
      ),
      (
        2,
        'fi',
        '{fi,sv}'::text[],
        'www',
        'OV102',
        'with a reserved label'
      ),
      (
        3,
        'fi',
        '{sv,en}'::text[],
        'east',
        '23514',
        'with a locale list that lacks the default'
      )
  ) AS refused (n, default_locale, locales, subdomain, code, what)
  CROSS JOIN LATERAL pg_temp.refused_call (
    test_user_id ('account_admin_a'),
    test_id ('account_a'),
    refused.default_locale,
    refused.locales,
    refused.subdomain,
    refused.code,
    refused.what
  ) AS checks (line)
ORDER BY
  refused.n;

SELECT
  is (
    pg_temp.project_count ()::text,
    current_setting('t81.projects'),
    'CREATE-PROJECT: no project exists that did not before the three refused calls'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

SELECT
  lives_ok (
    format(
      $$SELECT set_config('t81.plain', public.create_project (%L, 'Plain', 'en')::text, true)$$,
      test_id ('account_a')
    ),
    'CREATE-PROJECT: a call with no locale list and no subdomain is accepted'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        format(
          '%s locales_null=%s',
          pg_temp.rows_of (p.id),
          p.locales IS NULL
        )
      FROM
        public.projects p
      WHERE
        p.id = NULLIF(current_setting('t81.plain', true), '')::uuid
    ),
    'projects=1 app_settings=1 project_domains=0 locales_null=t',
    'CREATE-PROJECT: it stores no locale subset and writes no host'
  );

-- Bootstrap equality: the owner's seeding call and the RPC write the same rows.
SELECT
  is (
    private.project_create (
      '81810000-0000-4000-8000-000000000005',
      test_id ('account_a'),
      'North',
      'fi',
      '{fi,sv,en}',
      false,
      'north-twin'
    ),
    '81810000-0000-4000-8000-000000000005'::uuid,
    'CREATE-PROJECT: the owner seeds a project with a chosen id and the arguments of the RPC call'
  );

SELECT
  is (
    pg_temp.project_shape ('81810000-0000-4000-8000-000000000005'),
    pg_temp.project_shape (
      NULLIF(current_setting('t81.north', true), '')::uuid
    ),
    'CREATE-PROJECT: the seeded project row equals the row the RPC wrote, apart from id and timestamps'
  );

SELECT
  is (
    (
      SELECT
        s.settings
      FROM
        public.app_settings s
      WHERE
        s.project_id = '81810000-0000-4000-8000-000000000005'
    ),
    (
      SELECT
        s.settings
      FROM
        public.app_settings s
      WHERE
        s.project_id = NULLIF(current_setting('t81.north', true), '')::uuid
    ),
    'CREATE-PROJECT: the seeded settings equal the settings the RPC wrote'
  );

SELECT
  is (
    (
      SELECT
        s.settings
      FROM
        public.app_settings s
      WHERE
        s.project_id = NULLIF(current_setting('t81.north', true), '')::uuid
    ),
    '{"contestantApp": {"servedEntityTypes": {"candidate": {"registrationModes": ["email"]}}}}'::jsonb,
    'CREATE-PROJECT: and the settings the RPC wrote hold exactly the deployment''s default served entity types'
  );

SELECT
  is (
    pg_temp.domains_shape ('81810000-0000-4000-8000-000000000005'),
    pg_temp.domains_shape (
      NULLIF(current_setting('t81.north', true), '')::uuid
    ),
    'CREATE-PROJECT: the seeded host row equals the row the RPC wrote, apart from host, project and timestamps'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.project_domains d
      WHERE
        d.project_id IN (
          '81810000-0000-4000-8000-000000000005',
          NULLIF(current_setting('t81.north', true), '')::uuid
        )
        AND d.verified_at IS NOT NULL
    ),
    2::bigint,
    'CREATE-PROJECT: both hosts are verified'
  );

-- Usable with no further SQL.
SELECT
  set_test_user ('anon');

SELECT
  is (
    format(
      'open=%s settings=%s',
      public.project_open_for_voters (
        NULLIF(current_setting('t81.north', true), '')::uuid
      ),
      (
        SELECT
          count(*)
        FROM
          public.app_settings s
        WHERE
          s.project_id = NULLIF(current_setting('t81.north', true), '')::uuid
      )
    ),
    'open=f settings=0',
    'CREATE-PROJECT: before it is opened the created project is closed to anon and its settings are not visible'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

SELECT
  is (
    pg_temp.affected (
      format(
        $$UPDATE public.projects SET open_for_voters = true WHERE id = %L$$,
        NULLIF(current_setting('t81.north', true), '')
      )
    ),
    1,
    'CREATE-PROJECT: the account admin opens the created project through the table'
  );

SELECT
  set_test_user ('anon');

SELECT
  is (
    format(
      'open=%s served=%s',
      public.project_open_for_voters (
        NULLIF(current_setting('t81.north', true), '')::uuid
      ),
      (
        SELECT
          s.settings #> '{contestantApp,servedEntityTypes}'
        FROM
          public.app_settings s
        WHERE
          s.project_id = NULLIF(current_setting('t81.north', true), '')::uuid
      )
    ),
    'open=t served={"candidate": {"registrationModes": ["email"]}}',
    'CREATE-PROJECT: once opened anon reads the project as open and its settings with the deployment default inside'
  );

SELECT
  reset_role ();

SELECT
  is (
    format(
      'email=%s code=%s',
      private.registration_mode_allowed (
        NULLIF(current_setting('t81.north', true), '')::uuid,
        'candidate',
        'email'
      ),
      private.registration_mode_allowed (
        NULLIF(current_setting('t81.north', true), '')::uuid,
        'candidate',
        'code'
      )
    ),
    'email=t code=f',
    'CREATE-PROJECT: in the created project a candidate may register by email and not by code'
  );

SELECT
  is (
    format(
      'editing=%s closed=%s',
      private.project_contestant_editing (
        NULLIF(current_setting('t81.north', true), '')::uuid
      ),
      private.project_contestant_app_closed (
        NULLIF(current_setting('t81.north', true), '')::uuid
      )
    ),
    'editing=open closed=f',
    'CREATE-PROJECT: contestant editing is open in the created project and its contestant app is not closed'
  );

-- A deployment with no tenant zone.
UPDATE private.deployment_settings
SET
  tenant_zone = NULL;

SELECT
  set_config(
    't81.projects',
    pg_temp.project_count ()::text,
    true
  );

SELECT
  checks.line
FROM
  pg_temp.refused_call (
    test_user_id ('account_admin_a'),
    test_id ('account_a'),
    'en',
    NULL,
    'west',
    'OV103',
    'with a subdomain while the deployment has no tenant zone'
  ) AS checks (line);

SELECT
  is (
    pg_temp.project_count ()::text,
    current_setting('t81.projects'),
    'CREATE-PROJECT: and that call wrote no project'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

SELECT
  lives_ok (
    format(
      $$SELECT public.create_project (%L, 'Zoneless', 'en')$$,
      test_id ('account_a')
    ),
    'CREATE-PROJECT: with no tenant zone a call without a subdomain still creates a project'
  );

SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
