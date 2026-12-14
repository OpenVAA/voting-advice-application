-- 89-admin-contact.test.sql: a project admin's opt-in to the project's support notifications, and the project's public contact
--
-- Section 1 asserts the opt-in table and its writer: `private.admin_contact_opt_ins` is out of every API role's reach, and `public.set_admin_contact_opt_in` writes only the caller's own row, only for a holder of a direct project-admin grant on the project; a project editor, an account admin, a global admin, an admin of another project and anon are refused with 42501 and write nothing, and a NULL argument is 22023.
--
-- Section 2 asserts the audit row: each opt-in or opt-out that changes the state writes one `contact.opt_in` row naming the caller, with `{opted_in}` in its details and no address anywhere in the rows this file writes.
--
-- Every assertion's description begins with `CONTACT: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 110-admin-audit-log.sql (public.admin_audit_log)
-- - 112-admin-contact-opt-ins.sql (private.admin_contact_opt_ins)
-- - 512-project-settings-rpcs.sql (set_admin_contact_opt_in)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (33);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- Two identities beside the fixture's, both with confirmed addresses: a second project admin of project A and a project editor of project A.
CREATE FUNCTION pg_temp.uid (p_name text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $fn$
  SELECT CASE p_name
    WHEN 'admin_a2' THEN 'cccccccc-cccc-cccc-cccc-000000000891'::uuid
    WHEN 'project_editor_a' THEN 'cccccccc-cccc-cccc-cccc-000000000892'::uuid
    ELSE test_user_id (p_name)
  END;
$fn$;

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
SELECT
  pg_temp.uid (u.n),
  '00000000-0000-0000-0000-000000000000',
  u.e,
  '',
  'authenticated',
  'authenticated',
  now(),
  '{}'::jsonb,
  '{}'::jsonb,
  now(),
  now()
FROM
  (
    VALUES
      ('admin_a2', 'contact_admin_a2@test.com'),
      ('project_editor_a', 'contact_editor_a@test.com')
  ) AS u (n, e);

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    pg_temp.uid ('admin_a2'),
    'project',
    NULL,
    test_id ('project_a'),
    'admin'
  ),
  (
    pg_temp.uid ('project_editor_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  );

UPDATE auth.users
SET
  email_confirmed_at = now()
WHERE
  id IN (
    test_user_id ('admin_a'),
    pg_temp.uid ('admin_a2')
  );

-- The opt-in rows of a project, read as the owner.
CREATE FUNCTION pg_temp.opt_ins (p_project_id uuid, p_user_id uuid) RETURNS bigint LANGUAGE sql AS $fn$
  SELECT count(*) FROM private.admin_contact_opt_ins o WHERE o.project_id = p_project_id AND o.user_id = p_user_id;
$fn$;

-- =====================================================================
-- Section 1: the opt-in table and its writer
-- =====================================================================
SELECT
  has_table (
    'private',
    'admin_contact_opt_ins',
    'CONTACT: private.admin_contact_opt_ins exists'
  );

SELECT
  is (
    has_table_privilege(r.role, 'private.admin_contact_opt_ins', p.priv),
    false,
    format(
      'CONTACT: %s holds no %s on private.admin_contact_opt_ins',
      r.role,
      p.priv
    )
  )
FROM
  (
    VALUES
      (1, 'anon'),
      (2, 'authenticated'),
      (3, 'service_role')
  ) AS r (n, role)
  CROSS JOIN (
    VALUES
      (1, 'SELECT'),
      (2, 'INSERT'),
      (3, 'UPDATE'),
      (4, 'DELETE')
  ) AS p (n, priv)
ORDER BY
  r.n,
  p.n;

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  lives_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, true)$$,
      test_id ('project_a')
    ),
    'CONTACT: a project admin of project A opts in'
  );

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.opt_ins (test_id ('project_a'), test_user_id ('admin_a')),
    1::bigint,
    'CONTACT: the opt-in is one row of project A for that admin'
  );

-- Moved into the past, so a second opt-in that rewrote the time would show.
UPDATE private.admin_contact_opt_ins
SET
  opted_in_at = '2020-01-01T00:00:00Z'
WHERE
  project_id = test_id ('project_a')
  AND user_id = test_user_id ('admin_a');

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  lives_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, true)$$,
      test_id ('project_a')
    ),
    'CONTACT: opting in again lives'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        array_agg(o.opted_in_at)
      FROM
        private.admin_contact_opt_ins o
      WHERE
        o.project_id = test_id ('project_a')
        AND o.user_id = test_user_id ('admin_a')
    ),
    ARRAY['2020-01-01T00:00:00Z'::timestamptz],
    'CONTACT: opting in again leaves one row with the first opt-in time'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  lives_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, false)$$,
      test_id ('project_a')
    ),
    'CONTACT: the project admin opts out'
  );

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.opt_ins (test_id ('project_a'), test_user_id ('admin_a')),
    0::bigint,
    'CONTACT: opting out deletes the row'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  lives_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, false)$$,
      test_id ('project_a')
    ),
    'CONTACT: opting out again lives'
  );

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.opt_ins (test_id ('project_a'), test_user_id ('admin_a')),
    0::bigint,
    'CONTACT: opting out again changes nothing'
  );

-- The callers who hold no direct project-admin grant on project A, though each reaches it.
SELECT
  set_test_user ('authenticated', pg_temp.uid ('project_editor_a'));

SELECT
  throws_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, true)$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'CONTACT: a project editor of project A cannot opt in'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

SELECT
  throws_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, true)$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'CONTACT: an admin of project A''s account cannot opt in'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('super_admin'));

SELECT
  throws_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, true)$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'CONTACT: a global admin cannot opt in'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  throws_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, true)$$,
      test_id ('project_b')
    ),
    '42501',
    NULL,
    'CONTACT: a project admin of project A cannot opt in for project B'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (NULL, true)$$
    ),
    '22023',
    NULL,
    'CONTACT: a NULL project is refused with 22023'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, NULL)$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'CONTACT: a NULL choice is refused with 22023'
  );

SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, true)$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'CONTACT: anon cannot opt in'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.admin_contact_opt_ins
    ),
    0::bigint,
    'CONTACT: no refused call wrote a row'
  );

-- =====================================================================
-- Section 2: the audit row
-- =====================================================================
-- Section 1 opted admin_a in, repeated it, opted out and repeated that: two changes of the state.
SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'contact.opt_in'
    ),
    2::bigint,
    'CONTACT: the two changes wrote two contact.opt_in rows, the repeats and the refusals none'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'contact.opt_in'
        AND l.project_id = test_id ('project_a')
        AND l.subject_user_id = test_user_id ('admin_a')
        AND l.actor_id = test_user_id ('admin_a')
        AND l.fields = '{}'::text[]
        AND l.account_id IS NULL
        AND l.entity_id IS NULL
        AND l.details = '{"opted_in": true}'::jsonb
    ),
    1::bigint,
    'CONTACT: the opt-in wrote one row of project A naming the admin as actor and subject, with details {"opted_in": true}'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'contact.opt_in'
        AND l.project_id = test_id ('project_a')
        AND l.subject_user_id = test_user_id ('admin_a')
        AND l.actor_id = test_user_id ('admin_a')
        AND l.fields = '{}'::text[]
        AND l.details = '{"opted_in": false}'::jsonb
    ),
    1::bigint,
    'CONTACT: the opt-out wrote one row with details {"opted_in": false}'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_audit_log l
      WHERE
        l.created_at = now()
        AND (
          l.details::text LIKE '%@%'
          OR array_to_string(l.fields, ',') LIKE '%@%'
        )
    ),
    0::bigint,
    'CONTACT: no row of the log this file wrote holds an address'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
