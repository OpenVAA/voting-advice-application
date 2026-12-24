-- 85-project-domains.test.sql: the project lifecycle status, the tenant-zone deployment settings, public.project_domains and public.project_for_host
--
-- Section 3 asserts public.project_for_host: its properties and rights, that it normalises its argument (case, port, trailing dot, surrounding spaces), and that an unknown host, an unverified host and an archived project all answer NULL while a suspended project still resolves.
--
-- Section 2 asserts public.project_domains: its privileges and four policies, who reads and who writes, the label, zone and reserved-label refusals (OV101, OV102, OV103) and the one-primary rules (OV104), the move of a primary host to another project among them.
--
-- Section 1 asserts the two enum types, `projects.status`, and the three `private.deployment_settings` columns the host rules read: their defaults, their checks and that no API role holds a privilege on them.
--
-- `private.deployment_settings` is closed to every API role, so the file writes the tenant zone and the reserved labels as the owner, inside its transaction. Every assertion's description begins with `PROJECT-DOMAINS: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, test_create_user, set_test_user, reset_role)
-- - 000-enums.sql (public.project_status, public.project_domain_kind)
-- - 100-tenancy.sql (public.projects.status)
-- - 109-deployment-settings.sql (tenant_zone, reserved_subdomains, default_served_entity_types)
-- - 306-project-domains.sql (public.project_domains, its triggers, policies and grants, and public.project_for_host)
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (94);

SELECT
  create_test_data ();

-- =====================================================================
-- Section 1: the enums, projects.status and the deployment settings
-- =====================================================================
SELECT
  enum_has_labels (
    'public',
    'project_status',
    ARRAY['active', 'suspended', 'archived'],
    'PROJECT-DOMAINS: project_status has exactly active, suspended and archived, in that order'
  );

SELECT
  enum_has_labels (
    'public',
    'project_domain_kind',
    ARRAY['subdomain', 'custom'],
    'PROJECT-DOMAINS: project_domain_kind has exactly subdomain and custom, in that order'
  );

SELECT
  col_not_null (
    'public',
    'projects',
    'status',
    'PROJECT-DOMAINS: projects.status is NOT NULL'
  );

-- The fixture inserts both projects without naming the column, so what they read is its default.
SELECT
  is (
    (
      SELECT
        array_agg(
          p.status::text
          ORDER BY
            p.id
        )
      FROM
        public.projects p
      WHERE
        p.id IN (test_id ('project_a'), test_id ('project_b'))
    ),
    ARRAY['active', 'active'],
    'PROJECT-DOMAINS: both fixture projects, inserted without a status, read active'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          a.attname || '=' || COALESCE(pg_get_expr(d.adbin, d.adrelid), '<none>'),
          '; '
          ORDER BY
            a.attnum
        )
      FROM
        pg_attribute a
        LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid
        AND d.adnum = a.attnum
      WHERE
        a.attrelid = 'private.deployment_settings'::regclass
        AND a.attname IN (
          'tenant_zone',
          'reserved_subdomains',
          'default_served_entity_types'
        )
    ),
    'tenant_zone=<none>; reserved_subdomains=''{}''::text[]; default_served_entity_types=''{"candidate": {"registrationModes": []}}''::jsonb',
    'PROJECT-DOMAINS: tenant_zone has no default, reserved_subdomains defaults to an empty array and default_served_entity_types to candidates with no mode, in that column order'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        unnest(ARRAY['anon', 'authenticated', 'service_role']) r (name),
        unnest(
          ARRAY[
            'tenant_zone',
            'reserved_subdomains',
            'default_served_entity_types'
          ]
        ) c (name),
        unnest(ARRAY['SELECT', 'UPDATE']) v (name)
      WHERE
        has_column_privilege(
          r.name,
          'private.deployment_settings',
          c.name,
          v.name
        )
    ),
    0::bigint,
    'PROJECT-DOMAINS: anon, authenticated and service_role hold neither SELECT nor UPDATE on the three deployment settings columns'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE private.deployment_settings SET tenant_zone = %L$$,
      bad.zone
    ),
    '23514',
    NULL,
    format(
      'PROJECT-DOMAINS: the tenant zone %s is refused',
      bad.zone
    )
  )
FROM
  unnest(
    ARRAY[
      'Vaa.example.org',
      'vaa.example.org.',
      'vaa.example.org:443',
      ''
    ]
  ) WITH ORDINALITY AS bad (zone, n)
ORDER BY
  bad.n;

SELECT
  lives_ok (
    $$UPDATE private.deployment_settings SET tenant_zone = 'vaa.example.org'$$,
    'PROJECT-DOMAINS: a lower-case host is accepted as the tenant zone'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE private.deployment_settings SET reserved_subdomains = %L::text[]$$,
      bad.labels
    ),
    '23514',
    NULL,
    format(
      'PROJECT-DOMAINS: the reserved labels %s are refused',
      bad.labels
    )
  )
FROM
  unnest(
    ARRAY[
      '{central.vaa}',
      '{Central}',
      '{central,NULL}',
      '{-central}'
    ]
  ) WITH ORDINALITY AS bad (labels, n)
ORDER BY
  bad.n;

SELECT
  lives_ok (
    $$UPDATE private.deployment_settings SET reserved_subdomains = '{central,admin-2}'$$,
    'PROJECT-DOMAINS: a list of lower-case DNS labels is accepted as the reserved labels'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE private.deployment_settings SET default_served_entity_types = %L::jsonb$$,
      bad.served
    ),
    '23514',
    NULL,
    format(
      'PROJECT-DOMAINS: the default served entity types %s are refused',
      bad.served
    )
  )
FROM
  unnest(
    ARRAY[
      '{"alliance": {"registrationModes": []}}',
      '{"candidate": {"registrationModes": ["post"]}}',
      'null',
      '{}'
    ]
  ) WITH ORDINALITY AS bad (served, n)
ORDER BY
  bad.n;

SELECT
  lives_ok (
    $$UPDATE private.deployment_settings SET default_served_entity_types = '{"candidate": {"registrationModes": ["email", "code"]}, "organization": {"registrationModes": []}}'$$,
    'PROJECT-DOMAINS: candidates and organizations with known modes are accepted as the default served entity types'
  );

-- =====================================================================
-- Section 2: public.project_domains, its privileges, policies and rules
--
-- The zone is `vaa.example.org` and the deployment reserves `central`. Two identities the fixture lacks are built here with direct grant rows: a project editor of project A and an admin of account B.
-- =====================================================================
UPDATE private.deployment_settings
SET
  tenant_zone = 'vaa.example.org',
  reserved_subdomains = '{central}';

SELECT
  test_create_user (
    'cccccccc-cccc-cccc-cccc-000000000801',
    'editor_a@test.com'
  );

SELECT
  test_create_user (
    'cccccccc-cccc-cccc-cccc-000000000802',
    'account_admin_b@test.com'
  );

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    'cccccccc-cccc-cccc-cccc-000000000801',
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  ),
  (
    'cccccccc-cccc-cccc-cccc-000000000802',
    'account',
    NULL,
    test_id ('account_b'),
    'admin'
  );

-- ---------------------------------------------------------------------
-- Shape and privileges
-- ---------------------------------------------------------------------
SELECT
  ok (
    COALESCE(
      (
        SELECT
          c.relrowsecurity
        FROM
          pg_class c
        WHERE
          c.oid = to_regclass('public.project_domains')
      ),
      false
    ),
    'PROJECT-DOMAINS: project_domains has row-level security enabled'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          v.name,
          ','
          ORDER BY
            v.n
        )
      FROM
        unnest(
          ARRAY[
            'SELECT',
            'INSERT',
            'UPDATE',
            'DELETE',
            'TRUNCATE'
          ]
        ) WITH ORDINALITY AS v (name, n)
      WHERE
        has_table_privilege('anon', 'public.project_domains', v.name)
    ),
    NULL,
    'PROJECT-DOMAINS: anon holds no SELECT, INSERT, UPDATE, DELETE or TRUNCATE privilege on project_domains'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          c.name,
          ','
          ORDER BY
            c.n
        )
      FROM
        unnest(
          ARRAY[
            'host',
            'project_id',
            'kind',
            'is_primary',
            'verified_at',
            'created_at',
            'updated_at'
          ]
        ) WITH ORDINALITY AS c (name, n)
      WHERE
        has_column_privilege(
          'authenticated',
          'public.project_domains',
          c.name,
          'UPDATE'
        )
    ),
    'is_primary',
    'PROJECT-DOMAINS: authenticated may UPDATE is_primary and no other column'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          c.name,
          ','
          ORDER BY
            c.n
        )
      FROM
        unnest(
          ARRAY[
            'host',
            'project_id',
            'kind',
            'is_primary',
            'verified_at',
            'created_at',
            'updated_at'
          ]
        ) WITH ORDINALITY AS c (name, n)
      WHERE
        has_column_privilege(
          'authenticated',
          'public.project_domains',
          c.name,
          'INSERT'
        )
    ),
    'host,project_id,kind,is_primary',
    'PROJECT-DOMAINS: authenticated may INSERT host, project_id, kind and is_primary, and not verified_at, created_at or updated_at'
  );

SELECT
  ok (
    has_table_privilege(
      'authenticated',
      'public.project_domains',
      'SELECT'
    )
    AND has_table_privilege(
      'authenticated',
      'public.project_domains',
      'DELETE'
    )
    AND NOT has_table_privilege(
      'authenticated',
      'public.project_domains',
      'TRUNCATE'
    ),
    'PROJECT-DOMAINS: authenticated holds SELECT and DELETE and no TRUNCATE'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          v.name,
          ','
          ORDER BY
            v.n
        )
      FROM
        unnest(
          ARRAY[
            'SELECT',
            'INSERT',
            'UPDATE',
            'DELETE',
            'TRUNCATE'
          ]
        ) WITH ORDINALITY AS v (name, n)
      WHERE
        has_table_privilege('service_role', 'public.project_domains', v.name)
    ),
    'SELECT',
    'PROJECT-DOMAINS: service_role holds SELECT and no INSERT, UPDATE, DELETE or TRUNCATE'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          format('%s %s %s', pol.cmd, pol.policyname, pol.roles),
          '; '
          ORDER BY
            pol.policyname
        )
      FROM
        pg_policies pol
      WHERE
        pol.schemaname = 'public'
        AND pol.tablename = 'project_domains'
    ),
    'DELETE admin_delete_project_domains {authenticated}; INSERT admin_insert_project_domains {authenticated}; UPDATE admin_update_project_domains {authenticated}; SELECT authenticated_select_project_domains {authenticated}',
    'PROJECT-DOMAINS: the table has exactly four policies, each for authenticated alone'
  );

-- ---------------------------------------------------------------------
-- Reads
-- ---------------------------------------------------------------------
INSERT INTO
  public.project_domains (host, project_id, kind)
VALUES
  (
    'alpha.vaa.example.org',
    test_id ('project_a'),
    'subdomain'
  ),
  (
    'beta.vaa.example.org',
    test_id ('project_b'),
    'subdomain'
  );

SELECT
  set_test_user ('anon');

-- Every privilege of anon is revoked, so its read is refused with an error and not answered with zero rows.
SELECT
  throws_ok (
    $$SELECT count(*) FROM public.project_domains$$,
    '42501',
    NULL,
    'PROJECT-DOMAINS: anon cannot read project_domains'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_b'),
    '[]'::jsonb
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.project_domains
    ),
    0::bigint,
    'PROJECT-DOMAINS: a signed-in user with no grant in either project''s account reads no host'
  );

SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-000000000801'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.project_domains
    ),
    0::bigint,
    'PROJECT-DOMAINS: a project editor of project A reads no host'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          d.host,
          ','
          ORDER BY
            d.host
        )
      FROM
        public.project_domains d
    ),
    'alpha.vaa.example.org',
    'PROJECT-DOMAINS: a project admin of project A reads exactly project A''s hosts'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('account_admin_a'),
    test_user_grants ('account_admin_a')
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          d.host,
          ','
          ORDER BY
            d.host
        )
      FROM
        public.project_domains d
    ),
    'alpha.vaa.example.org',
    'PROJECT-DOMAINS: an admin of account A reads project A''s hosts and not account B''s'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('super_admin'),
    test_user_grants ('super_admin')
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          d.host,
          ','
          ORDER BY
            d.host
        )
      FROM
        public.project_domains d
    ),
    'alpha.vaa.example.org,beta.vaa.example.org',
    'PROJECT-DOMAINS: a global admin reads the hosts of every project'
  );

SELECT
  reset_role ();

DELETE FROM public.project_domains;

-- ---------------------------------------------------------------------
-- Writes
-- ---------------------------------------------------------------------
INSERT INTO
  public.project_domains (host, project_id, kind)
VALUES
  (
    'gamma.vaa.example.org',
    test_id ('project_a'),
    'subdomain'
  ),
  (
    'delta.vaa.example.org',
    test_id ('project_a'),
    'subdomain'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.project_domains (host, project_id, kind) VALUES ('mine.vaa.example.org', %L, 'subdomain')$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'PROJECT-DOMAINS: a project admin cannot insert a host for its own project'
  );

SELECT
  lives_ok (
    $$UPDATE public.project_domains SET is_primary = true WHERE host = 'delta.vaa.example.org'$$,
    'PROJECT-DOMAINS: a project admin''s promotion of a host raises nothing'
  );

SELECT
  lives_ok (
    $$DELETE FROM public.project_domains WHERE host = 'delta.vaa.example.org'$$,
    'PROJECT-DOMAINS: a project admin''s delete of a host raises nothing'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        string_agg(
          format('%s:%s', d.host, d.is_primary),
          ','
          ORDER BY
            d.host
        )
      FROM
        public.project_domains d
    ),
    'delta.vaa.example.org:f,gamma.vaa.example.org:t',
    'PROJECT-DOMAINS: the project admin''s update and delete changed no row'
  );

SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-000000000802'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.project_domains (host, project_id, kind) VALUES ('theirs.vaa.example.org', %L, 'subdomain')$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'PROJECT-DOMAINS: an admin of account B cannot insert a host for a project of account A'
  );

SELECT
  reset_role ();

-- The host that is not primary goes first: the primary cannot be deleted while another host remains.
DELETE FROM public.project_domains
WHERE
  NOT is_primary;

DELETE FROM public.project_domains;

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('account_admin_a'),
    test_user_grants ('account_admin_a')
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO public.project_domains (host, project_id, kind, is_primary) VALUES ('demo.vaa.example.org', %L, 'subdomain', false)$$,
      test_id ('project_a')
    ),
    'PROJECT-DOMAINS: an admin of account A inserts a subdomain host for project A'
  );

SELECT
  is (
    (
      SELECT
        format(
          '%s %s %s',
          d.kind,
          d.is_primary,
          d.verified_at IS NOT NULL
        )
      FROM
        public.project_domains d
      WHERE
        d.host = 'demo.vaa.example.org'
    ),
    'subdomain t t',
    'PROJECT-DOMAINS: a project''s first host is primary whatever is_primary said, and a subdomain host is verified on insert'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.project_domains (host, project_id, kind) VALUES ('vaa.example.com', %L, 'custom')$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'PROJECT-DOMAINS: an account admin cannot insert a custom host'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('super_admin'),
    test_user_grants ('super_admin')
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO public.project_domains (host, project_id, kind) VALUES ('second.vaa.example.org', %L, 'subdomain')$$,
      test_id ('project_a')
    ),
    'PROJECT-DOMAINS: a global admin inserts a second host for project A'
  );

SELECT
  is (
    (
      SELECT
        d.is_primary
      FROM
        public.project_domains d
      WHERE
        d.host = 'second.vaa.example.org'
    ),
    false,
    'PROJECT-DOMAINS: a project''s second host is not primary'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.project_domains (host, project_id, kind) VALUES ('demo.vaa.example.org', %L, 'subdomain')$$,
      test_id ('project_b')
    ),
    '23505',
    NULL,
    'PROJECT-DOMAINS: a host that is already taken is refused'
  );

SELECT
  reset_role ();

SELECT
  lives_ok (
    format(
      $$INSERT INTO public.project_domains (host, project_id, kind, verified_at) VALUES ('vaa.example.com', %L, 'custom', now())$$,
      test_id ('project_a')
    ),
    'PROJECT-DOMAINS: the owner inserts a custom host'
  );

SELECT
  is (
    (
      SELECT
        d.verified_at
      FROM
        public.project_domains d
      WHERE
        d.host = 'vaa.example.com'
    ),
    NULL,
    'PROJECT-DOMAINS: a custom host is unverified on insert whatever verified_at said'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.project_domains (host, project_id, kind) VALUES (%L, %L, 'custom')$$,
      bad.host,
      test_id ('project_a')
    ),
    '23514',
    NULL,
    format(
      'PROJECT-DOMAINS: the custom host %s is refused by the shape check',
      bad.host
    )
  )
FROM
  unnest(ARRAY['Vaa.example.net', 'vaa.example.net:8443']) WITH ORDINALITY AS bad (host, n)
ORDER BY
  bad.n;

-- ---------------------------------------------------------------------
-- Label rules
-- ---------------------------------------------------------------------
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('account_admin_a'),
    test_user_grants ('account_admin_a')
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.project_domains (host, project_id, kind) VALUES (%L, %L, 'subdomain')$$,
      bad.host,
      test_id ('project_a')
    ),
    'OV101',
    NULL,
    format(
      'PROJECT-DOMAINS: the subdomain host %s is not one lower-case label under the zone',
      bad.host
    )
  )
FROM
  unnest(
    ARRAY[
      'Demo.vaa.example.org',
      'demo2.vaa.example.org:443',
      'a.b.vaa.example.org',
      'demo2.other.example.org',
      'vaa.example.org',
      '-demo.vaa.example.org'
    ]
  ) WITH ORDINALITY AS bad (host, n)
ORDER BY
  bad.n;

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.project_domains (host, project_id, kind) VALUES (%L, %L, 'subdomain')$$,
      reserved.label || '.vaa.example.org',
      test_id ('project_a')
    ),
    'OV102',
    NULL,
    format(
      'PROJECT-DOMAINS: the reserved label %s is refused',
      reserved.label
    )
  )
FROM
  unnest(
    ARRAY[
      'www',
      'admin',
      'auth',
      'api',
      'origin',
      'mail',
      'central'
    ]
  ) WITH ORDINALITY AS reserved (label, n)
ORDER BY
  reserved.n;

SELECT
  reset_role ();

UPDATE private.deployment_settings
SET
  tenant_zone = NULL;

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('account_admin_a'),
    test_user_grants ('account_admin_a')
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.project_domains (host, project_id, kind) VALUES ('third.vaa.example.org', %L, 'subdomain')$$,
      test_id ('project_a')
    ),
    'OV103',
    NULL,
    'PROJECT-DOMAINS: a subdomain host is refused while no tenant zone is set'
  );

SELECT
  reset_role ();

UPDATE private.deployment_settings
SET
  tenant_zone = 'vaa.example.org';

-- ---------------------------------------------------------------------
-- Primary rules: project A holds demo (primary), second and the custom host
-- ---------------------------------------------------------------------
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('account_admin_a'),
    test_user_grants ('account_admin_a')
  );

SELECT
  lives_ok (
    $$UPDATE public.project_domains SET is_primary = true WHERE host = 'second.vaa.example.org'$$,
    'PROJECT-DOMAINS: an account admin promotes the second host'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          d.host,
          ','
          ORDER BY
            d.host
        )
      FROM
        public.project_domains d
      WHERE
        d.is_primary
    ),
    'second.vaa.example.org',
    'PROJECT-DOMAINS: the promoted host is the project''s only primary'
  );

SELECT
  throws_ok (
    $$UPDATE public.project_domains SET is_primary = false WHERE host = 'second.vaa.example.org'$$,
    'OV104',
    NULL,
    'PROJECT-DOMAINS: the primary host cannot be demoted directly'
  );

SELECT
  throws_ok (
    $$DELETE FROM public.project_domains WHERE host = 'second.vaa.example.org'$$,
    'OV104',
    NULL,
    'PROJECT-DOMAINS: the primary host cannot be deleted while the project has another host'
  );

SELECT
  lives_ok (
    $$DELETE FROM public.project_domains WHERE host = 'demo.vaa.example.org'$$,
    'PROJECT-DOMAINS: an account admin deletes a host that is not primary'
  );

SELECT
  reset_role ();

DELETE FROM public.project_domains
WHERE
  host = 'vaa.example.com';

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('account_admin_a'),
    test_user_grants ('account_admin_a')
  );

SELECT
  lives_ok (
    $$DELETE FROM public.project_domains WHERE host = 'second.vaa.example.org'$$,
    'PROJECT-DOMAINS: the primary host is deleted once it is the project''s only host'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.project_domains
    ),
    0::bigint,
    'PROJECT-DOMAINS: project A holds no host after the three deletes'
  );

-- A primary host moved to another project: project A holds two hosts and project B one. Only the owner can move a host.
INSERT INTO
  public.project_domains (host, project_id, kind)
VALUES
  (
    'moving.vaa.example.org',
    test_id ('project_a'),
    'subdomain'
  ),
  (
    'staying.vaa.example.org',
    test_id ('project_a'),
    'subdomain'
  ),
  (
    'present.vaa.example.org',
    test_id ('project_b'),
    'subdomain'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE public.project_domains SET project_id = %L WHERE host = 'moving.vaa.example.org'$$,
      test_id ('project_b')
    ),
    'OV104',
    NULL,
    'PROJECT-DOMAINS: the primary host cannot move to another project while its project has another host'
  );

DELETE FROM public.project_domains
WHERE
  host = 'staying.vaa.example.org';

SELECT
  lives_ok (
    format(
      $$UPDATE public.project_domains SET project_id = %L WHERE host = 'moving.vaa.example.org'$$,
      test_id ('project_b')
    ),
    'PROJECT-DOMAINS: the primary host moves to another project once it is its project''s only host'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          d.host,
          ','
          ORDER BY
            d.host
        )
      FROM
        public.project_domains d
      WHERE
        d.project_id = test_id ('project_b')
        AND d.is_primary
    ),
    'moving.vaa.example.org',
    'PROJECT-DOMAINS: the primary host that arrives is the only primary of the project it moved to'
  );

DELETE FROM public.project_domains
WHERE
  host = 'present.vaa.example.org';

DELETE FROM public.project_domains
WHERE
  host = 'moving.vaa.example.org';

INSERT INTO
  public.project_domains (host, project_id, kind)
VALUES
  (
    'one.vaa.example.org',
    test_id ('project_b'),
    'subdomain'
  ),
  (
    'two.vaa.example.org',
    test_id ('project_b'),
    'subdomain'
  );

SELECT
  lives_ok (
    format(
      $$DELETE FROM public.projects WHERE id = %L$$,
      test_id ('project_b')
    ),
    'PROJECT-DOMAINS: deleting a project that has two hosts is not refused'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.project_domains
    ),
    0::bigint,
    'PROJECT-DOMAINS: the deleted project''s hosts went with it'
  );

-- =====================================================================
-- Section 3: public.project_for_host
--
-- Project A holds one verified subdomain host and one custom host, which is unverified until the owner verifies it.
-- =====================================================================
SELECT
  is_definer (
    'public',
    'project_for_host',
    ARRAY['text'],
    'PROJECT-DOMAINS: project_for_host is SECURITY DEFINER'
  );

SELECT
  volatility_is (
    'public',
    'project_for_host',
    ARRAY['text'],
    'stable',
    'PROJECT-DOMAINS: project_for_host is STABLE'
  );

SELECT
  ok (
    COALESCE(
      (
        SELECT
          p.proconfig = ARRAY['search_path=""']
        FROM
          pg_proc p
        WHERE
          p.oid = to_regprocedure('public.project_for_host(text)')
      ),
      false
    ),
    'PROJECT-DOMAINS: project_for_host pins an empty search_path'
  );

SELECT
  ok (
    COALESCE(
      has_function_privilege(
        'anon',
        to_regprocedure('public.project_for_host(text)'),
        'EXECUTE'
      ),
      false
    )
    AND COALESCE(
      has_function_privilege(
        'authenticated',
        to_regprocedure('public.project_for_host(text)'),
        'EXECUTE'
      ),
      false
    ),
    'PROJECT-DOMAINS: anon and authenticated can EXECUTE project_for_host'
  );

INSERT INTO
  public.project_domains (host, project_id, kind)
VALUES
  (
    'lookup.vaa.example.org',
    test_id ('project_a'),
    'subdomain'
  ),
  (
    'vaa.example.net',
    test_id ('project_a'),
    'custom'
  );

SELECT
  set_test_user ('anon');

SELECT
  is (
    (
      SELECT
        public.project_for_host (asked.host)
    ),
    test_id ('project_a'),
    format(
      'PROJECT-DOMAINS: anon reads project A for the host written as "%s"',
      asked.host
    )
  )
FROM
  unnest(
    ARRAY[
      'lookup.vaa.example.org',
      'LOOKUP.Vaa.Example.ORG',
      'lookup.vaa.example.org:443',
      'lookup.vaa.example.org.',
      '  lookup.vaa.example.org  ',
      'Lookup.vaa.example.org.:8443'
    ]
  ) WITH ORDINALITY AS asked (host, n)
ORDER BY
  asked.n;

SELECT
  is (
    (
      SELECT
        public.project_for_host (asked.host)
    ),
    NULL::uuid,
    format(
      'PROJECT-DOMAINS: anon reads NULL for %s',
      asked.what
    )
  )
FROM
  (
    VALUES
      (1, 'unknown.vaa.example.org', 'an unknown host'),
      (2, 'vaa.example.net', 'an unverified custom host'),
      (3, '', 'the empty string'),
      (4, NULL, 'NULL')
  ) AS asked (n, host, what)
ORDER BY
  asked.n;

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_b'),
    '[]'::jsonb
  );

SELECT
  is (
    (
      SELECT
        public.project_for_host ('lookup.vaa.example.org')
    ),
    test_id ('project_a'),
    'PROJECT-DOMAINS: a signed-in user with no grant reads project A for its host'
  );

SELECT
  reset_role ();

UPDATE public.project_domains
SET
  verified_at = now()
WHERE
  host = 'vaa.example.net';

SELECT
  set_test_user ('anon');

SELECT
  is (
    (
      SELECT
        public.project_for_host ('vaa.example.net')
    ),
    test_id ('project_a'),
    'PROJECT-DOMAINS: the custom host resolves once the owner has verified it'
  );

SELECT
  reset_role ();

UPDATE public.projects
SET
  status = 'suspended'
WHERE
  id = test_id ('project_a');

SELECT
  set_test_user ('anon');

SELECT
  is (
    (
      SELECT
        public.project_for_host ('lookup.vaa.example.org')
    ),
    test_id ('project_a'),
    'PROJECT-DOMAINS: a suspended project still resolves at its host'
  );

SELECT
  reset_role ();

UPDATE public.projects
SET
  status = 'archived'
WHERE
  id = test_id ('project_a');

SELECT
  set_test_user ('anon');

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        unnest(
          ARRAY['lookup.vaa.example.org', 'vaa.example.net']
        ) AS asked (host)
      WHERE
        public.project_for_host (asked.host) IS NOT NULL
    ),
    0::bigint,
    'PROJECT-DOMAINS: an archived project resolves at none of its hosts'
  );

SELECT
  reset_role ();

UPDATE public.projects
SET
  status = 'active'
WHERE
  id = test_id ('project_a');

SELECT
  set_test_user ('anon');

SELECT
  is (
    (
      SELECT
        public.project_for_host ('lookup.vaa.example.org')
    ),
    test_id ('project_a'),
    'PROJECT-DOMAINS: the project resolves again once it is active'
  );

SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
