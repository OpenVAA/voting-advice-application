-- 62-project-default-locale.test.sql: public.project_default_locale answers a project's `default_locale` column to anon and to authenticated callers
--
-- The frontend reads the project's default locale through this one function, because public.projects has RLS and no anon policy. The file asserts the function's properties (definer, stable, empty search_path, text result), the EXECUTE right of both API roles, and its answers: the stored value, the value after each UPDATE of the column (the column is its only source), the same value once the project is closed to voters, and NULL for a project that does not exist.
--
-- The privilege checks resolve the function with `to_regprocedure`, so a missing function fails them instead of aborting the file. Every assertion's description begins with `PROJECT-DEFAULT-LOCALE: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, set_test_user, reset_role)
-- - 100-tenancy.sql (public.projects.default_locale)
-- - 301-auth-functions.sql (public.project_default_locale and its GRANT)
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (14);

SELECT
  create_test_data ();

-- =====================================================================
-- Section 1: the function's properties and rights
-- =====================================================================
SELECT
  has_function (
    'public',
    'project_default_locale',
    ARRAY['uuid'],
    'PROJECT-DEFAULT-LOCALE: public.project_default_locale(uuid) exists'
  );

SELECT
  function_returns (
    'public',
    'project_default_locale',
    ARRAY['uuid'],
    'text',
    'PROJECT-DEFAULT-LOCALE: project_default_locale returns text'
  );

SELECT
  is_definer (
    'public',
    'project_default_locale',
    ARRAY['uuid'],
    'PROJECT-DEFAULT-LOCALE: project_default_locale is SECURITY DEFINER'
  );

SELECT
  volatility_is (
    'public',
    'project_default_locale',
    ARRAY['uuid'],
    'stable',
    'PROJECT-DEFAULT-LOCALE: project_default_locale is STABLE'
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
          p.oid = to_regprocedure('public.project_default_locale(uuid)')
      ),
      false
    ),
    'PROJECT-DEFAULT-LOCALE: project_default_locale pins an empty search_path'
  );

SELECT
  ok (
    COALESCE(
      has_function_privilege(
        'anon',
        to_regprocedure('public.project_default_locale(uuid)'),
        'EXECUTE'
      ),
      false
    ),
    'PROJECT-DEFAULT-LOCALE: anon can EXECUTE project_default_locale'
  );

SELECT
  ok (
    COALESCE(
      has_function_privilege(
        'authenticated',
        to_regprocedure('public.project_default_locale(uuid)'),
        'EXECUTE'
      ),
      false
    ),
    'PROJECT-DEFAULT-LOCALE: authenticated can EXECUTE project_default_locale'
  );

-- =====================================================================
-- Section 2: the answers follow the column
-- =====================================================================
-- The stored value is read as postgres and carried across the role switch in a transaction-local setting, so the comparison does not depend on the fixture's choice of locale.
SELECT
  set_config(
    'test.stored_default_locale',
    (
      SELECT
        default_locale
      FROM
        public.projects
      WHERE
        id = test_id ('project_a')
    ),
    true
  );

SELECT
  set_test_user ('anon');

SELECT
  is (
    (
      SELECT
        public.project_default_locale (test_id ('project_a'))
    ),
    current_setting('test.stored_default_locale'),
    'PROJECT-DEFAULT-LOCALE: anon reads the stored default locale of project A'
  );

SELECT
  reset_role ();

UPDATE public.projects
SET
  default_locale = 'fi'
WHERE
  id = test_id ('project_a');

SELECT
  set_test_user ('anon');

SELECT
  is (
    (
      SELECT
        public.project_default_locale (test_id ('project_a'))
    ),
    'fi',
    'PROJECT-DEFAULT-LOCALE: anon reads fi after the column is set to fi'
  );

SELECT
  reset_role ();

UPDATE public.projects
SET
  default_locale = 'sv'
WHERE
  id = test_id ('project_a');

SELECT
  set_test_user ('anon');

SELECT
  is (
    (
      SELECT
        public.project_default_locale (test_id ('project_a'))
    ),
    'sv',
    'PROJECT-DEFAULT-LOCALE: anon reads sv after the column is set to sv'
  );

SELECT
  reset_role ();

SELECT
  set_test_user ('authenticated', test_user_id ('candidate_b'));

SELECT
  is (
    (
      SELECT
        public.project_default_locale (test_id ('project_a'))
    ),
    'sv',
    'PROJECT-DEFAULT-LOCALE: an authenticated caller with no grant reads sv after the column is set to sv'
  );

-- =====================================================================
-- Section 3: a closed project and a missing project
-- =====================================================================
SELECT
  reset_role ();

UPDATE public.projects
SET
  open_for_voters = false
WHERE
  id = test_id ('project_a');

SELECT
  set_test_user ('anon');

SELECT
  is (
    (
      SELECT
        public.project_default_locale (test_id ('project_a'))
    ),
    'sv',
    'PROJECT-DEFAULT-LOCALE: anon still reads the default locale once project A is closed to voters'
  );

SELECT
  reset_role ();

SELECT
  set_test_user ('authenticated', test_user_id ('candidate_b'));

SELECT
  is (
    (
      SELECT
        public.project_default_locale (test_id ('project_a'))
    ),
    'sv',
    'PROJECT-DEFAULT-LOCALE: an authenticated caller still reads the default locale once project A is closed to voters'
  );

SELECT
  reset_role ();

SELECT
  set_test_user ('anon');

SELECT
  is (
    (
      SELECT
        public.project_default_locale (gen_random_uuid())
    ),
    NULL::text,
    'PROJECT-DEFAULT-LOCALE: anon reads NULL for a project that does not exist'
  );

SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
