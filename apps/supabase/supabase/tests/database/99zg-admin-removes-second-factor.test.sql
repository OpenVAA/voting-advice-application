-- 99zg-admin-removes-second-factor.test.sql: an administrator removes the second factor of a contestant who lost it
--
-- admin_remove_editor_second_factor is for a holder of `project.manage_editors` on the entity's project, which a project's editor is not, and for an account that holds nothing more than contestant editing, in that project or another. It deletes the account's factors and sessions, queues a notice to its owner and writes one audit row. admin_contestant_account says whether each account has a factor and whether it may be removed.
--
-- Depends on: 00-helpers.test.sql (set_test_user, test_set_aal, reset_role, create_test_data, test_id, test_user_id, test_seed_fixture_grants)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (19);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- A project editor of project A, who administers project B.
INSERT INTO
  public.grants (user_id, scope, role, target_type, target_id)
VALUES
  (
    test_user_id ('admin_b'),
    'project',
    'editor',
    NULL,
    test_id ('project_a')
  );

INSERT INTO
  auth.mfa_factors (
    id,
    user_id,
    friendly_name,
    factor_type,
    status,
    created_at,
    updated_at,
    secret
  )
VALUES
  (
    gen_random_uuid(),
    test_user_id ('candidate_a'),
    'app',
    'totp',
    'verified',
    now(),
    now(),
    'secret'
  );

INSERT INTO
  auth.sessions (id, user_id, created_at, updated_at)
VALUES
  (
    gen_random_uuid(),
    test_user_id ('candidate_a'),
    now(),
    now()
  );

CREATE FUNCTION pg_temp.account_sessions () RETURNS integer LANGUAGE sql AS $$
  SELECT count(*)::integer FROM auth.sessions WHERE user_id = test_user_id('candidate_a');
$$;

CREATE FUNCTION pg_temp.as_user (p_user text) RETURNS void LANGUAGE sql AS $$
  SELECT set_test_user('authenticated', test_user_id(p_user));
  SELECT test_set_aal('aal2');
$$;

CREATE FUNCTION pg_temp.account_fact (p_fact text) RETURNS boolean LANGUAGE sql AS $$
  SELECT (a ->> p_fact)::boolean
  FROM jsonb_array_elements(
    public.admin_contestant_account(test_id('project_a'), 'candidate', test_id('candidate_a'), NULL, 10, test_user_id('admin_a')) -> 'accounts'
  ) a
  WHERE (a ->> 'user_id')::uuid = test_user_id('candidate_a');
$$;

SELECT
  is (
    pg_temp.account_fact ('second_factor_enrolled'),
    true,
    'the account summary says the account has a second factor'
  );

SELECT
  is (
    pg_temp.account_fact ('second_factor_removable'),
    true,
    'and that it may be removed'
  );

SELECT
  pg_temp.as_user ('candidate_b');

SELECT
  throws_ok (
    $$SELECT public.admin_remove_editor_second_factor('candidate', test_id('candidate_a'), test_user_id('candidate_a'))$$,
    '42501',
    NULL,
    'a candidate removes nobody''s factor'
  );

SELECT
  pg_temp.as_user ('admin_b');

SELECT
  throws_ok (
    $$SELECT public.admin_remove_editor_second_factor('candidate', test_id('candidate_a'), test_user_id('candidate_a'))$$,
    '42501',
    NULL,
    'a project''s editor does not manage its accounts'
  );

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  throws_ok (
    $$SELECT public.admin_remove_editor_second_factor('alliance', test_id('alliance_a'), test_user_id('candidate_a'))$$,
    '22023',
    NULL,
    'only a candidate or an organization has editor accounts'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_remove_editor_second_factor('candidate', test_id('candidate_b'), test_user_id('candidate_b'))$$,
    '42501',
    NULL,
    'an administrator of one project reaches no entity of another'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_remove_editor_second_factor('organization', test_id('org_a'), test_user_id('candidate_a'))$$,
    'P0002',
    NULL,
    'the account must edit the entity named'
  );

-- The same account with a project grant as well: its factor guards more than contestant editing.
SELECT
  reset_role ();

INSERT INTO
  public.grants (user_id, scope, role, target_type, target_id)
VALUES
  (
    test_user_id ('candidate_a'),
    'project',
    'editor',
    NULL,
    test_id ('project_a')
  );

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  throws_ok (
    $$SELECT public.admin_remove_editor_second_factor('candidate', test_id('candidate_a'), test_user_id('candidate_a'))$$,
    '42501',
    NULL,
    'a privileged account keeps its factor'
  );

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.account_sessions (),
    1,
    'a refused removal signs nobody out'
  );

SELECT
  is (
    pg_temp.account_fact ('second_factor_removable'),
    false,
    'the account summary says a privileged account''s factor may not be removed'
  );

DELETE FROM public.grants
WHERE
  user_id = test_user_id ('candidate_a')
  AND scope = 'project';

-- An account that waits to administer another project, and then one that only edits there.
INSERT INTO
  public.invitations (project_id, email, scope, target_id, role)
SELECT
  test_id ('project_b'),
  lower(u.email),
  'project',
  test_id ('project_b'),
  'editor'
FROM
  auth.users u
WHERE
  u.id = test_user_id ('candidate_a');

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  throws_ok (
    $$SELECT public.admin_remove_editor_second_factor('candidate', test_id('candidate_a'), test_user_id('candidate_a'))$$,
    '42501',
    NULL,
    'an account invited to administer another project keeps its factor'
  );

SELECT
  reset_role ();

DELETE FROM public.invitations
WHERE
  project_id = test_id ('project_b')
  AND scope = 'project';

INSERT INTO
  public.grants (user_id, scope, role, target_type, target_id)
VALUES
  (
    test_user_id ('candidate_a'),
    'entity',
    'editor',
    'organization',
    test_id ('org_b')
  );

SELECT
  ok (
    private.admin_account_privileged (
      test_id ('project_a'),
      test_user_id ('candidate_a')
    ),
    'an account that edits in another project too is still privileged for links and address changes'
  );

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  lives_ok (
    $$SELECT public.admin_remove_editor_second_factor('candidate', test_id('candidate_a'), test_user_id('candidate_a'))$$,
    'a project''s administrator removes the factor of a contestant who edits in another project too'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_remove_editor_second_factor('candidate', test_id('candidate_a'), test_user_id('candidate_a'))$$,
    'P0002',
    NULL,
    'an account with no factor has none to remove'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)::int
      FROM
        auth.mfa_factors
      WHERE
        user_id = test_user_id ('candidate_a')
    ),
    0,
    'the account has no factor left'
  );

SELECT
  is (
    pg_temp.account_sessions (),
    0,
    'the account is signed out everywhere'
  );

SELECT
  is (
    pg_temp.account_fact ('second_factor_enrolled'),
    false,
    'the account summary says so'
  );

SELECT
  is (
    (
      SELECT
        count(*)::int
      FROM
        private.user_notices
      WHERE
        user_id = test_user_id ('candidate_a')
        AND kind = 'mfa_factor_unenrolled'
    ),
    1,
    'the account''s owner is told by one notice'
  );

SELECT
  is (
    (
      SELECT
        count(*)::int
      FROM
        public.admin_audit_log
      WHERE
        project_id = test_id ('project_a')
        AND entity_id = test_id ('candidate_a')
        AND action = 'editor.second_factor_remove'
        AND actor_id = test_user_id ('admin_a')
    ),
    1,
    'the audit log holds one row of the removal, by the administrator'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
