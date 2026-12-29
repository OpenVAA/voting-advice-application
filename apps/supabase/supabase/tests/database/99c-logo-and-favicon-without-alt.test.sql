-- 99c-logo-and-favicon-without-alt.test.sql: the migration that removes a leftover `alt` from a stored publisher logo and favicon
--
-- The rows are written with their leftovers, and the migration's own statements are run on them again, as the local migration history (supabase_migrations.schema_migrations) stores them. So the file under test is the applied migration and not a copy of its SQL.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id)
-- - 106-app-settings.sql (app_settings.customization)
-- - 307-audit-triggers.sql (record_app_settings_audit)
-- - migration 00056_logo_and_favicon_without_alt.sql
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (9);

SELECT
  create_test_data ();

-- The file stores settings the app cannot read, as a row older than the rule on their shape may hold them.
ALTER TABLE public.app_settings DISABLE TRIGGER enforce_app_settings_shape;

CREATE FUNCTION pg_temp.run_migration () RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_statement text;
BEGIN
  FOR v_statement IN
    SELECT unnest(m.statements) FROM supabase_migrations.schema_migrations m WHERE m.version = '00056'
  LOOP
    EXECUTE v_statement;
  END LOOP;
END;
$$;

CREATE FUNCTION pg_temp.store (p_project_id uuid, p_customization jsonb) RETURNS void LANGUAGE sql AS $$
  UPDATE public.app_settings SET customization = p_customization WHERE project_id = p_project_id;
$$;

CREATE FUNCTION pg_temp.stored (p_project_id uuid) RETURNS jsonb LANGUAGE sql AS $$
  SELECT customization FROM public.app_settings WHERE project_id = p_project_id;
$$;

SELECT
  is (
    (
      SELECT
        cardinality(statements)
      FROM
        supabase_migrations.schema_migrations
      WHERE
        version = '00056'
    ),
    1,
    'NO-ALT: the migration history holds the migration''s one statement'
  );

-- =====================================================================
-- Both images, beside images that keep their alt, and a project with no leftover
-- =====================================================================
SELECT
  pg_temp.store (
    test_id ('project_a'),
    '{
      "publisherLogo": {"path": "a/logo.png", "pathDark": "a/logo-dark.png", "alt": "Logo", "byLocale": {"fi": {"path": "a/fi.png"}}},
      "favicon": {"path": "a/favicon.png", "alt": {"en": "Icon"}},
      "poster": {"path": "a/poster.png", "alt": {"en": "The poster"}},
      "partnerLogos": [{"id": "1b4e28ba-2fa1-41d2-883f-0016d3cca427", "path": "a/partner.png", "alt": {"en": "Partner"}}],
      "publisherName": {"en": "Publisher"}
    }'::jsonb
  );

SELECT
  pg_temp.store (
    test_id ('project_b'),
    '{"publisherLogo": {"path": "b/logo.png"}, "favicon": null, "shareImage": {"path": "b/share.png", "alt": {"en": "Share"}}}'::jsonb
  );

CREATE TEMPORARY TABLE before_run AS
SELECT
  (
    SELECT
      xmin::text
    FROM
      public.app_settings
    WHERE
      project_id = test_id ('project_b')
  ) AS b_version,
  (
    SELECT
      count(*)
    FROM
      public.admin_audit_log
    WHERE
      project_id = test_id ('project_b')
  ) AS b_audit_rows;

DELETE FROM public.admin_audit_log
WHERE
  project_id = test_id ('project_a');

-- A savepoint's subtransaction gives the statements a row version of their own, so a rewritten row is told from an untouched one.
SAVEPOINT run;

SELECT
  pg_temp.run_migration ();

SELECT
  is (
    pg_temp.stored (test_id ('project_a')),
    '{
      "publisherLogo": {"path": "a/logo.png", "pathDark": "a/logo-dark.png", "byLocale": {"fi": {"path": "a/fi.png"}}},
      "favicon": {"path": "a/favicon.png"},
      "poster": {"path": "a/poster.png", "alt": {"en": "The poster"}},
      "partnerLogos": [{"id": "1b4e28ba-2fa1-41d2-883f-0016d3cca427", "path": "a/partner.png", "alt": {"en": "Partner"}}],
      "publisherName": {"en": "Publisher"}
    }'::jsonb,
    'NO-ALT: the alt of the logo and of the favicon is removed, and every other member is as it was'
  );

SELECT
  is (
    (
      SELECT
        array_agg(
          action || ':' || array_to_string(fields, ',') || ':' || coalesce(actor_id::text, 'none')
        )
      FROM
        public.admin_audit_log
      WHERE
        project_id = test_id ('project_a')
    ),
    ARRAY['customization.write:favicon,publisherLogo:none'],
    'NO-ALT: the change is recorded once, with no actor'
  );

SELECT
  is (
    (
      SELECT
        xmin::text
      FROM
        public.app_settings
      WHERE
        project_id = test_id ('project_b')
    ),
    (
      SELECT
        b_version
      FROM
        before_run
    ),
    'NO-ALT: a row with no leftover is not written'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_audit_log
      WHERE
        project_id = test_id ('project_b')
    ),
    (
      SELECT
        b_audit_rows
      FROM
        before_run
    ),
    'NO-ALT: a row with no leftover records nothing'
  );

-- =====================================================================
-- One image alone, and stored values of another shape
-- =====================================================================
SELECT
  pg_temp.store (
    test_id ('project_a'),
    '{"publisherLogo": {"path": "a/logo.png", "alt": null}, "favicon": null}'::jsonb
  );

SELECT
  pg_temp.store (
    test_id ('project_b'),
    '{"favicon": {"path": "b/favicon.png", "alt": "Icon"}, "publisherLogo": ["alt"]}'::jsonb
  );

SELECT
  pg_temp.run_migration ();

SELECT
  is (
    pg_temp.stored (test_id ('project_a')),
    '{"publisherLogo": {"path": "a/logo.png"}, "favicon": null}'::jsonb,
    'NO-ALT: a null alt of the logo is removed, and a null favicon stays'
  );

SELECT
  is (
    pg_temp.stored (test_id ('project_b')),
    '{"favicon": {"path": "b/favicon.png"}, "publisherLogo": ["alt"]}'::jsonb,
    'NO-ALT: the favicon''s alt is removed beside a logo that is not an object, which stays as stored'
  );

SELECT
  pg_temp.store (test_id ('project_a'), NULL);

SELECT
  pg_temp.store (test_id ('project_b'), '"alt"'::jsonb);

SELECT
  lives_ok (
    'SELECT pg_temp.run_migration ()',
    'NO-ALT: a customization that is NULL or not an object does not stop the migration'
  );

SELECT
  results_eq (
    $$SELECT pg_temp.stored (test_id ('project_a')), pg_temp.stored (test_id ('project_b'))$$,
    $$VALUES (NULL::jsonb, '"alt"'::jsonb)$$,
    'NO-ALT: a customization that is NULL or not an object stays as stored'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
