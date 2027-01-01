-- =====================================================================
-- Write limits: what an administrator uploads, the entity column left to administrators, and the gate over both
--
-- The trigger on storage.objects judges an object outside an upload slot by its declared type; an entity's own editor does not change `custom_data`; and every text or JSON column a signed-in caller may update on an entity table, or anyone may insert into feedback, is named by the function that bounds it. The last two tests are the gate: a column granted later without a limit fails them.
--
-- Schema under test: 400-storage.sql, 011-validation-functions.sql, 102-entities.sql, 107-feedback.sql.
-- =====================================================================
BEGIN;

SELECT
  plan (12);

SELECT
  create_test_data ();

-- An administrator's upload, written as Storage writes it.
CREATE FUNCTION pg_temp.store (p_type text, p_size bigint) RETURNS void LANGUAGE sql AS $$
  INSERT INTO storage.objects (id, bucket_id, name, metadata)
  VALUES (
    gen_random_uuid(),
    'public-assets',
    test_id('project_a') || '/project/' || gen_random_uuid(),
    jsonb_build_object('mimetype', p_type, 'size', p_size)
  );
$$;

SELECT
  lives_ok (
    $$SELECT pg_temp.store('image/png', 20971520)$$,
    'an image at the limit is stored'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.store('image/png', 20971521)$$,
    '22023',
    NULL,
    'an image over 20 MiB is refused'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.store('font/woff2', 2097152)$$,
    'a font at the limit is stored'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.store('image/svg+xml', 1048577)$$,
    '22023',
    NULL,
    'an SVG image over 1 MiB is refused'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.store('Video/MP4; codecs=avc1', 20971520)$$,
    'a video at the limit is stored, whatever its parameters'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.store('application/pdf', 20971521)$$,
    '22023',
    NULL,
    'a PDF over 20 MiB, the most a bucket takes, is refused'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.store('text/html', 10)$$,
    '22023',
    'The file is not of an allowed type',
    'a type outside the list is refused'
  );

-- A write that leaves the metadata alone is not judged, so an object stored before the limits can still be moved.
SELECT
  lives_ok (
    $$UPDATE storage.objects SET last_accessed_at = now() WHERE bucket_id = 'public-assets'$$,
    'a write that leaves the metadata alone is not judged'
  );

-- The column left to administrators
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  throws_ok (
    $$UPDATE public.candidates SET custom_data = '{"x": 1}' WHERE id = test_id('candidate_a')$$,
    '42501',
    NULL,
    'an entity''s own editor does not change its custom data'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  lives_ok (
    $$UPDATE public.candidates SET custom_data = '{"x": 1}' WHERE id = test_id('candidate_a')$$,
    'an administrator changes it'
  );

SELECT
  reset_role ();

-- The gate
SELECT
  is (
    (
      SELECT
        array_agg(
          DISTINCT p.table_name || '.' || p.column_name
          ORDER BY
            p.table_name || '.' || p.column_name
        )
      FROM
        information_schema.column_privileges p
        JOIN information_schema.columns c USING (table_schema, table_name, column_name)
      WHERE
        p.table_schema = 'public'
        AND p.grantee = 'authenticated'
        AND p.privilege_type = 'UPDATE'
        AND p.table_name IN (
          'organizations',
          'candidates',
          'factions',
          'alliances'
        )
        AND c.data_type IN (
          'text',
          'jsonb',
          'json',
          'character varying',
          'ARRAY'
        )
        AND position(
          format('(%L,', p.column_name) IN pg_get_functiondef('public.validate_entity_size()'::regprocedure)
        ) = 0
    ),
    NULL,
    'every text or JSON column a signed-in caller may update on an entity table has a size limit'
  );

SELECT
  is (
    (
      SELECT
        array_agg(
          p.column_name::text
          ORDER BY
            p.column_name
        )
      FROM
        information_schema.column_privileges p
        JOIN information_schema.columns c USING (table_schema, table_name, column_name)
      WHERE
        p.table_schema = 'public'
        AND p.grantee = 'anon'
        AND p.privilege_type = 'INSERT'
        AND p.table_name = 'feedback'
        AND c.data_type IN (
          'text',
          'jsonb',
          'json',
          'character varying',
          'ARRAY'
        )
        AND NOT EXISTS (
          SELECT
            1
          FROM
            pg_trigger t
            JOIN pg_proc f ON f.oid = t.tgfoid
          WHERE
            t.tgrelid = 'public.feedback'::regclass
            AND f.prosrc ~ format('length\(NEW\.%s\)', p.column_name)
        )
    ),
    NULL,
    'every text column anyone may insert into feedback has a length limit'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
