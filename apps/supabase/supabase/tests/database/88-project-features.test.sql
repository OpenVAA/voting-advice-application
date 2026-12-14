-- 88-project-features.test.sql: a project's feature list, its deployment default, who writes it and who reads it
--
-- Section 1 asserts the shape: `public.projects.features` is nullable with no default, `private.deployment_settings.default_features` is NOT NULL with the default `{llm}`, both take a list of well-formed keywords with no NULL and no repeat and refuse anything else with 23514, and no API role writes the project's list through the table.
--
-- Every assertion's description begins with `FEATURES: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, test_seed_fixture_grants, set_test_user, reset_role)
-- - 100-tenancy.sql (public.projects.features, private.feature_keywords_valid)
-- - 109-deployment-settings.sql (private.deployment_settings.default_features)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (22);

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

SELECT
  *
FROM
  finish ();

ROLLBACK;
