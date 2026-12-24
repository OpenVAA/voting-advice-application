-- 60-function-hardening.test.sql: every function of `public` pins its search path, and no API role holds EXECUTE on a definer trigger function
--
-- A function without a `search_path` of its own resolves every unqualified name on its caller's search path, so the schema pins `search_path = ''` on each one and qualifies every name. A SECURITY DEFINER trigger function keeps the EXECUTE that PostgreSQL gives PUBLIC and Supabase gives the API roles unless it is revoked, and a trigger fires whatever EXECUTE its function carries, so the schema revokes it from PUBLIC, anon and authenticated. Both are read from the catalogue, so a new function that misses either fails here and names itself. The last assertion shows a definer trigger without that EXECUTE still firing for an authenticated write.
--
-- Every assertion's description begins with `FH: `. Functions an extension installs, and the fixtures 00-helpers.test.sql installs (every `test_*` function and the five named below), are not the schema's and are left out.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, set_test_user, reset_role)
-- - 107-feedback.sql (check_feedback_rate_limit and its trigger)
-- - 506-invitation-rpcs.sql (private.access_throttle, where check_feedback_rate_limit counts)
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (5);

-- Create test fixture data
SELECT
  create_test_data ();

SELECT
  is (
    (
      SELECT
        string_agg(
          p.proname,
          ','
          ORDER BY
            p.proname
        )
      FROM
        pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE
        n.nspname = 'public'
        AND p.prokind = 'f'
        AND p.proname NOT LIKE 'test\_%'
        AND p.proname NOT IN (
          'create_test_data',
          'reset_role',
          'set_test_grants',
          'set_test_retired_claim',
          'set_test_user'
        )
        AND NOT EXISTS (
          SELECT
            1
          FROM
            pg_depend d
          WHERE
            d.classid = 'pg_proc'::regclass
            AND d.objid = p.oid
            AND d.deptype = 'e'
        )
        AND NOT (
          COALESCE(p.proconfig, '{}') @> ARRAY['search_path=""']
        )
    ),
    NULL,
    'FH: every function of public sets search_path to the empty path'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          p.proname,
          ','
          ORDER BY
            p.proname
        )
      FROM
        pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE
        n.nspname = 'public'
        AND p.prosecdef
        AND p.prorettype = 'trigger'::regtype
        AND has_function_privilege('anon', p.oid, 'EXECUTE')
    ),
    NULL,
    'FH: anon can execute no SECURITY DEFINER trigger function of public'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          p.proname,
          ','
          ORDER BY
            p.proname
        )
      FROM
        pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE
        n.nspname = 'public'
        AND p.prosecdef
        AND p.prorettype = 'trigger'::regtype
        AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
    ),
    NULL,
    'FH: authenticated can execute no SECURITY DEFINER trigger function of public'
  );

-- The default privilege of a new function is an EXECUTE for PUBLIC, the grantee 0 of an ACL entry; an absent ACL stands for that default.
SELECT
  is (
    (
      SELECT
        string_agg(
          p.proname,
          ','
          ORDER BY
            p.proname
        )
      FROM
        pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
      WHERE
        n.nspname = 'public'
        AND p.prosecdef
        AND p.prorettype = 'trigger'::regtype
        AND a.grantee = 0
        AND a.privilege_type = 'EXECUTE'
    ),
    NULL,
    'FH: PUBLIC holds EXECUTE on no SECURITY DEFINER trigger function of public'
  );

-- check_feedback_rate_limit is a definer trigger whose EXECUTE authenticated does not hold. The `feedback:` counter row it writes in private.access_throttle for the request's last x-forwarded-for hop, a table no API role can write, is the proof that it ran.
DELETE FROM private.access_throttle
WHERE
  key = 'feedback:198.51.100.60';

UPDATE private.deployment_settings
SET
  behind_cloudflare = false;

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    '[]'::jsonb
  );

SELECT
  set_config(
    'request.headers',
    '{"x-forwarded-for":"198.51.100.60"}',
    true
  );

INSERT INTO
  feedback (project_id, rating)
VALUES
  (test_id ('project_a'), 1);

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count
      FROM
        private.access_throttle
      WHERE
        key = 'feedback:198.51.100.60'
    ),
    1,
    'FH: an authenticated feedback insert fires the definer trigger check_feedback_rate_limit, whose EXECUTE it does not hold'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
