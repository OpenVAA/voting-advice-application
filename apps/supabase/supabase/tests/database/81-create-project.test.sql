-- 81-create-project.test.sql: projects.locales, the one project seeding function and the create-project RPC
--
-- Section 1 asserts `projects.locales` and its check: NULL stores no subset, and a stored list has at least one entry, no NULL and no repeat, only well-formed locale codes, and the row's `default_locale` among them. It also asserts that the roles that write `public.projects` through the table still can with the check in place.
--
-- Section 2 asserts `private.project_create`, which no API role can execute: the three rows it writes, that a second call leaves existing rows as they are, and that a refused call leaves nothing behind.
--
-- `private.deployment_settings` is closed to every API role, so the file writes the tenant zone and the default served entity types as the owner, inside its transaction. Every assertion's description begins with `CREATE-PROJECT: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, set_test_user, reset_role)
-- - 100-tenancy.sql (public.projects.locales, private.project_locales_valid)
-- - 109-deployment-settings.sql (tenant_zone, default_served_entity_types)
-- - 306-project-domains.sql (public.project_domains and its rules)
-- - 510-tenancy-rpcs.sql (private.project_create)
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (38);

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
      'active'
    ),
    'CREATE-PROJECT: the project row holds the given values, is active and is closed to voters'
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

SELECT
  *
FROM
  finish ();

ROLLBACK;
