-- 83-audit-scope.test.sql: the audit log's rows without an entity
--
-- Section 1 asserts the table's shape: the project and the entity pair are nullable, the account, the subject and the details columns exist, the entity actions are admitted only on rows with an entity and the access actions only on rows without one, and no API role writes the table.
--
-- Every assertion's description begins with `AUDIT-SCOPE: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 110-admin-audit-log.sql (public.admin_audit_log)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (32);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- =====================================================================
-- Section 1: shape and privileges
-- =====================================================================
SELECT
  col_is_null (
    'public',
    'admin_audit_log',
    'project_id',
    'AUDIT-SCOPE: project_id is nullable'
  );

SELECT
  col_is_null (
    'public',
    'admin_audit_log',
    'entity_type',
    'AUDIT-SCOPE: entity_type is nullable'
  );

SELECT
  col_is_null (
    'public',
    'admin_audit_log',
    'entity_id',
    'AUDIT-SCOPE: entity_id is nullable'
  );

SELECT
  has_column (
    'public',
    'admin_audit_log',
    'account_id',
    'AUDIT-SCOPE: account_id exists'
  );

SELECT
  has_column (
    'public',
    'admin_audit_log',
    'subject_user_id',
    'AUDIT-SCOPE: subject_user_id exists'
  );

SELECT
  has_column (
    'public',
    'admin_audit_log',
    'details',
    'AUDIT-SCOPE: details exists'
  );

SELECT
  col_not_null (
    'public',
    'admin_audit_log',
    'details',
    'AUDIT-SCOPE: details is NOT NULL'
  );

SELECT
  col_default_is (
    'public',
    'admin_audit_log',
    'details',
    '{}'::jsonb,
    'AUDIT-SCOPE: details defaults to an empty object'
  );

SELECT
  throws_ok (
    $$INSERT INTO public.admin_audit_log (project_id, action) VALUES (test_id ('project_a'), 'entity.update')$$,
    '23514',
    NULL,
    'AUDIT-SCOPE: an entity action on a row without an entity is refused'
  );

SELECT
  throws_ok (
    $$INSERT INTO public.admin_audit_log (project_id, entity_type, entity_id, action) VALUES (test_id ('project_a'), 'candidate', test_id ('candidate_a'), 'grant.claim')$$,
    '23514',
    NULL,
    'AUDIT-SCOPE: an access action on a row with an entity is refused'
  );

SELECT
  throws_ok (
    $$INSERT INTO public.admin_audit_log (project_id, entity_type, action) VALUES (test_id ('project_a'), 'candidate', 'grant.assign')$$,
    '23514',
    NULL,
    'AUDIT-SCOPE: an entity type without an entity id is refused'
  );

SELECT
  throws_ok (
    $$INSERT INTO public.admin_audit_log (entity_type, entity_id, action) VALUES ('candidate', test_id ('candidate_a'), 'entity.update')$$,
    '23514',
    NULL,
    'AUDIT-SCOPE: an entity row without a project is refused'
  );

SELECT
  throws_ok (
    $$INSERT INTO public.admin_audit_log (action, details) VALUES ('grant.assign', '[]'::jsonb)$$,
    '23514',
    NULL,
    'AUDIT-SCOPE: details that are not a JSON object are refused'
  );

SELECT
  throws_ok (
    $$INSERT INTO public.admin_audit_log (project_id, action) VALUES (test_id ('project_a'), 'no.such.action')$$,
    '23514',
    NULL,
    'AUDIT-SCOPE: an unknown action on a row without an entity is refused'
  );

SELECT
  lives_ok (
    $$INSERT INTO public.admin_audit_log (action, subject_user_id) VALUES ('grant.assign', test_user_id ('super_admin'))$$,
    'AUDIT-SCOPE: the owner writes a row with neither a project nor an account'
  );

SELECT
  lives_ok (
    $$INSERT INTO public.admin_audit_log (account_id, action, subject_user_id) VALUES (test_id ('account_a'), 'grant.assign', test_user_id ('account_admin_a'))$$,
    'AUDIT-SCOPE: the owner writes a row with only an account'
  );

SELECT
  is (
    has_table_privilege('service_role', 'public.admin_audit_log', p),
    false,
    format(
      'AUDIT-SCOPE: service_role holds no %s on the table',
      p
    )
  )
FROM
  unnest(ARRAY['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) AS p;

SELECT
  ok (
    has_table_privilege(
      'service_role',
      'public.admin_audit_log',
      'SELECT'
    ),
    'AUDIT-SCOPE: service_role reads the table'
  );

SELECT
  is (
    has_table_privilege(r, 'public.admin_audit_log', p),
    false,
    format('AUDIT-SCOPE: %s holds no %s on the table', r, p)
  )
FROM
  unnest(ARRAY['anon', 'authenticated']) AS r,
  unnest(ARRAY['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) AS p;

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  throws_ok (
    $$INSERT INTO public.admin_audit_log (project_id, action) VALUES (test_id ('project_a'), 'grant.assign')$$,
    '42501',
    NULL,
    'AUDIT-SCOPE: a project admin cannot insert a row'
  );

-- authenticated holds no UPDATE and no DELETE on the table, so both are refused with 42501 before row-level security is consulted.
SELECT
  throws_ok (
    $$UPDATE public.admin_audit_log SET details = '{}'$$,
    '42501',
    NULL,
    'AUDIT-SCOPE: a project admin cannot update a row (refused, not zero rows)'
  );

SELECT
  throws_ok (
    $$DELETE FROM public.admin_audit_log$$,
    '42501',
    NULL,
    'AUDIT-SCOPE: a project admin cannot delete a row (refused, not zero rows)'
  );

SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
