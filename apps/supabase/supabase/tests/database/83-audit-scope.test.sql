-- 83-audit-scope.test.sql: the audit log's rows without an entity
--
-- Section 1 asserts the table's shape: the project and the entity pair are nullable, the account, the subject and the details columns exist, the entity actions are admitted only on rows with an entity and the access actions only on rows without one, and no API role writes the table.
--
-- Section 2 asserts the writer, which no API role executes, and who reads which row: an entity row whoever holds `project.edit_entities` on its project; a project row without an entity whoever holds `project.manage_editors` on it, so not a project editor; an account's row whoever holds `account.manage_admins` on it; a row with neither only a global admin.
--
-- Every assertion's description begins with `AUDIT-SCOPE: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 110-admin-audit-log.sql (public.admin_audit_log)
-- - 302-rls.sql (admin_select_admin_audit_log)
-- - 507-admin-contestant-rpcs.sql (private.audit_record_as)
-- - 511-access-rpcs.sql (private.audit_append)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (48);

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

-- =====================================================================
-- Section 2: the writer and who reads which row
-- =====================================================================
-- Two identities the fixture lacks: a project editor of project A and an admin of account B.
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
    'cccccccc-cccc-cccc-cccc-000000000831',
    '00000000-0000-0000-0000-000000000000',
    'project_editor_a@test.com',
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
    'cccccccc-cccc-cccc-cccc-000000000832',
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
  );

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    'cccccccc-cccc-cccc-cccc-000000000831',
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  ),
  (
    'cccccccc-cccc-cccc-cccc-000000000832',
    'account',
    NULL,
    test_id ('account_b'),
    'admin'
  );

SELECT
  is (
    has_function_privilege(
      r,
      'private.audit_append(uuid, uuid, uuid, text, text[], jsonb, uuid)',
      'EXECUTE'
    ),
    false,
    format(
      'AUDIT-SCOPE: %s cannot execute private.audit_append',
      r
    )
  )
FROM
  unnest(ARRAY['anon', 'authenticated', 'service_role']) AS r;

-- The four rows the readers are counted against lie between these two ids.
SELECT
  set_config(
    'test.audit_floor',
    (
      SELECT
        coalesce(max(id), 0)::text
      FROM
        public.admin_audit_log
    ),
    false
  );

SELECT
  lives_ok (
    $$SELECT private.audit_append (NULL, NULL, NULL, 'grant.assign', NULL, NULL, test_user_id ('super_admin'))$$,
    'AUDIT-SCOPE: the writer records a row with neither a project nor an account'
  );

SELECT
  lives_ok (
    $$SELECT private.audit_append (NULL, NULL, test_id ('account_a'), 'grant.assign', NULL, NULL, test_user_id ('account_admin_a'))$$,
    'AUDIT-SCOPE: the writer records an account''s row'
  );

SELECT
  lives_ok (
    $$SELECT private.audit_append (NULL, test_id ('project_a'), NULL, 'grant.assign', NULL, NULL, test_user_id ('admin_a'))$$,
    'AUDIT-SCOPE: the writer records a project''s row'
  );

SELECT
  lives_ok (
    $$SELECT private.audit_record_as (test_user_id ('admin_a'), test_id ('project_a'), 'candidate', test_id ('candidate_a'), 'entity.update', ARRAY['first_name'])$$,
    'AUDIT-SCOPE: an entity row is recorded beside them'
  );

SELECT
  set_config(
    'test.audit_ceiling',
    (
      SELECT
        coalesce(max(id), 0)::text
      FROM
        public.admin_audit_log
    ),
    false
  );

-- The kinds of the four rows the signed-in user reads, sorted and joined.
CREATE FUNCTION pg_temp.kinds_read () RETURNS text LANGUAGE sql AS $fn$
  SELECT coalesce(string_agg(k.kind, ',' ORDER BY k.kind), '')
  FROM (
    SELECT
      CASE
        WHEN l.entity_id IS NOT NULL THEN 'entity'
        WHEN l.project_id IS NOT NULL THEN 'project'
        WHEN l.account_id IS NOT NULL THEN 'account'
        ELSE 'global'
      END AS kind
    FROM public.admin_audit_log l
    WHERE l.id > current_setting('test.audit_floor')::bigint
      AND l.id <= current_setting('test.audit_ceiling')::bigint
  ) k;
$fn$;

GRANT
EXECUTE ON FUNCTION pg_temp.kinds_read () TO authenticated;

SELECT
  set_test_user ('authenticated', test_user_id ('super_admin'));

SELECT
  is (
    pg_temp.kinds_read (),
    'account,entity,global,project',
    'AUDIT-SCOPE: a global admin reads every row'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

SELECT
  is (
    pg_temp.kinds_read (),
    'account,entity,project',
    'AUDIT-SCOPE: an account admin reads its account''s row and its projects'' rows, not the deployment''s'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  is (
    pg_temp.kinds_read (),
    'entity,project',
    'AUDIT-SCOPE: a project admin reads its project''s rows only'
  );

SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-000000000831'
  );

SELECT
  is (
    pg_temp.kinds_read (),
    'entity',
    'AUDIT-SCOPE: a project editor reads the entity row only'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        entity_id IS NULL
    ),
    0,
    'AUDIT-SCOPE: a project editor reads zero project rows'
  );

SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-000000000832'
  );

SELECT
  is (
    pg_temp.kinds_read (),
    '',
    'AUDIT-SCOPE: another account''s admin reads none of the rows'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_b'));

SELECT
  is (
    pg_temp.kinds_read (),
    '',
    'AUDIT-SCOPE: another project''s admin reads none of the rows'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('candidate_a'));

SELECT
  is (
    pg_temp.kinds_read (),
    '',
    'AUDIT-SCOPE: a candidate reads none of the rows'
  );

-- anon holds no privilege on the table, so its read is refused rather than empty.
SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    $$SELECT count(*) FROM public.admin_audit_log$$,
    '42501',
    NULL,
    'AUDIT-SCOPE: anon cannot read the table'
  );

SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
