-- 64-admin-audit-log.test.sql: the administrators' audit log
--
-- `public.admin_audit_log` is append-only: no API role inserts, updates or deletes a row, and an entity row is written only through `private.audit_record`, whose actor is `auth.uid()`, and `private.audit_record_as`. A holder of `project.edit_entities` on the row's project reads it; a candidate reads nothing, and another project's admin reads no row but their own project's. The rows without an entity, written through `private.audit_append`, are asserted in 88-audit-scope.test.sql. Every assertion's description begins with `AUDIT-LOG: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 110-admin-audit-log.sql (public.admin_audit_log, private.audit_record)
-- - 302-rls.sql (admin_select_admin_audit_log)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (16);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

SELECT
  has_table (
    'public',
    'admin_audit_log',
    'AUDIT-LOG: the table exists'
  );

SELECT
  ok (
    (
      SELECT
        relrowsecurity
      FROM
        pg_class
      WHERE
        oid = 'public.admin_audit_log'::regclass
    ),
    'AUDIT-LOG: row-level security is enabled'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          cmd,
          ','
          ORDER BY
            cmd
        )
      FROM
        pg_policies
      WHERE
        schemaname = 'public'
        AND tablename = 'admin_audit_log'
    ),
    'SELECT',
    'AUDIT-LOG: the only policy is a SELECT policy'
  );

-- A row written for project A by its admin.
SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  lives_ok (
    $$SELECT private.audit_record (test_id ('project_a'), 'candidate', test_id ('candidate_a'), 'entity.update', ARRAY['first_name'])$$,
    'AUDIT-LOG: a project admin records an action in their project'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        entity_id = test_id ('candidate_a')
        AND actor_id = test_user_id ('admin_a')
        AND action = 'entity.update'
        AND fields = ARRAY['first_name']
    ),
    1,
    'AUDIT-LOG: the project admin reads the row, with themselves as the actor'
  );

SELECT
  throws_ok (
    $$SELECT private.audit_record (test_id ('project_b'), 'candidate', test_id ('candidate_b'), 'entity.update', '{}')$$,
    '42501',
    NULL,
    'AUDIT-LOG: an admin cannot record in another project'
  );

SELECT
  throws_ok (
    $$SELECT private.audit_record (test_id ('project_a'), 'candidate', test_id ('candidate_a'), 'entity.unknown', '{}')$$,
    '23514',
    NULL,
    'AUDIT-LOG: the action CHECK refuses an unknown action'
  );

SELECT
  throws_ok (
    $$INSERT INTO public.admin_audit_log (project_id, entity_type, entity_id, action) VALUES (test_id ('project_a'), 'candidate', test_id ('candidate_a'), 'entity.update')$$,
    '42501',
    NULL,
    'AUDIT-LOG: authenticated cannot insert into the table'
  );

SELECT
  throws_ok (
    $$UPDATE public.admin_audit_log SET fields = '{}'$$,
    '42501',
    NULL,
    'AUDIT-LOG: authenticated cannot update the table'
  );

SELECT
  throws_ok (
    $$DELETE FROM public.admin_audit_log$$,
    '42501',
    NULL,
    'AUDIT-LOG: authenticated cannot delete from the table'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('candidate_a'));

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
    ),
    0,
    'AUDIT-LOG: a candidate reads no row, their own entity''s included'
  );

SELECT
  throws_ok (
    $$SELECT private.audit_record (test_id ('project_a'), 'candidate', test_id ('candidate_a'), 'entity.update', '{}')$$,
    '42501',
    NULL,
    'AUDIT-LOG: a candidate cannot record an action'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_b'));

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        project_id = test_id ('project_a')
    ),
    0,
    'AUDIT-LOG: another project''s admin reads no row of project A'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        project_id IS DISTINCT FROM test_id ('project_b')
    ),
    0,
    'AUDIT-LOG: another project''s admin reads no row but their own project''s, none of another project, an account or the deployment'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('super_admin'));

SELECT
  ok (
    (
      SELECT
        count(*)
      FROM
        public.admin_audit_log
      WHERE
        project_id IS DISTINCT FROM test_id ('project_b')
    ) > 0,
    'AUDIT-LOG: the rows the project admin does not read exist, read by a global admin'
  );

-- No signed-in user: the claims are cleared and the definer helper is called as the owner.
SELECT
  reset_role ();

SELECT
  set_config('request.jwt.claims', '', true);

SELECT
  set_config('request.jwt.claim.sub', '', true);

SELECT
  throws_ok (
    $$SELECT private.audit_record (test_id ('project_a'), 'candidate', test_id ('candidate_a'), 'entity.update', '{}')$$,
    '42501',
    NULL,
    'AUDIT-LOG: audit_record refuses a call with no signed-in user'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
