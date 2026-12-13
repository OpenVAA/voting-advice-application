-- 80-project-domains.test.sql: the project lifecycle status, the tenant-zone deployment settings, public.project_domains and public.project_for_host
--
-- Section 1 asserts the two enum types, `projects.status`, and the three `private.deployment_settings` columns the host rules read: their defaults, their checks and that no API role holds a privilege on them.
--
-- `private.deployment_settings` is closed to every API role, so the file writes the tenant zone and the reserved labels as the owner, inside its transaction. Every assertion's description begins with `PROJECT-DOMAINS: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, set_test_user, reset_role)
-- - 000-enums.sql (public.project_status, public.project_domain_kind)
-- - 100-tenancy.sql (public.projects.status)
-- - 109-deployment-settings.sql (tenant_zone, reserved_subdomains, default_served_entity_types)
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (21);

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

SELECT
  *
FROM
  finish ();

ROLLBACK;
