-- 99o-left-over-accounts.test.sql: the sign-in accounts of a deleted project's people, removed after 30 days without access
--
-- Time is moved by setting `noted_at` back. Every assertion's description begins with `LEFT-OVER-ACCOUNTS: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_create_user, test_id, test_user_id, test_user_grants, set_test_user, reset_role)
-- - 309-account-removals.sql
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (12);

SELECT
  create_test_data ();

CREATE TEMP TABLE person (
  name text PRIMARY KEY,
  id uuid NOT NULL DEFAULT gen_random_uuid()
);

INSERT INTO
  person (name)
VALUES
  ('admin'),
  ('candidate'),
  ('organization'),
  ('faction'),
  ('alliance'),
  ('elsewhere'),
  ('invited'),
  ('expired'),
  ('returned'),
  ('stranger');

SELECT
  test_create_user (p.id, p.name || '@left-over.test')
FROM
  person p;

CREATE FUNCTION pg_temp.person (p_name text) RETURNS uuid LANGUAGE sql AS $fn$
  SELECT id FROM person WHERE name = p_name;
$fn$;

CREATE FUNCTION pg_temp.left_over () RETURNS text[] LANGUAGE sql AS $fn$
  SELECT array_agg(p.name ORDER BY p.name) FROM person p JOIN auth.users u ON u.id = p.id;
$fn$;

CREATE FUNCTION pg_temp.noted () RETURNS text[] LANGUAGE sql AS $fn$
  SELECT array_agg(p.name ORDER BY p.name) FROM person p JOIN private.account_removals r ON r.user_id = p.id;
$fn$;

INSERT INTO
  public.projects (id, account_id, name)
VALUES
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009911',
    test_id ('account_a'),
    'Left over'
  ),
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009912',
    test_id ('account_a'),
    'Kept'
  );

INSERT INTO
  public.candidates (id, project_id, first_name, last_name)
VALUES
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009913',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009911',
    'Left',
    'Over'
  );

INSERT INTO
  public.organizations (id, project_id, name)
VALUES
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009914',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009911',
    '{"en": "Left"}'
  );

INSERT INTO
  public.factions (id, project_id, organization_id, name)
VALUES
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009915',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009911',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009914',
    '{"en": "Left"}'
  );

INSERT INTO
  public.alliances (id, project_id, name)
VALUES
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009916',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009911',
    '{"en": "Left"}'
  );

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
SELECT
  pg_temp.person (v.name),
  'project',
  NULL,
  'aaaaaaaa-aaaa-aaaa-aaaa-000000009911',
  'admin'
FROM
  unnest(
    ARRAY[
      'admin',
      'elsewhere',
      'invited',
      'expired',
      'returned'
    ]
  ) AS v (name)
UNION ALL
VALUES
  (
    pg_temp.person ('candidate'),
    'entity'::grant_scope_type,
    'candidate'::entity_type,
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009913'::uuid,
    'editor'::grant_role_type
  ),
  (
    pg_temp.person ('organization'),
    'entity',
    'organization',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009914',
    'editor'
  ),
  (
    pg_temp.person ('faction'),
    'entity',
    'faction',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009915',
    'editor'
  ),
  (
    pg_temp.person ('alliance'),
    'entity',
    'alliance',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009916',
    'editor'
  ),
  (
    pg_temp.person ('elsewhere'),
    'project',
    NULL,
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009912',
    'editor'
  );

INSERT INTO
  public.invitations (
    project_id,
    scope,
    target_id,
    role,
    email,
    expires_at
  )
VALUES
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009912',
    'project',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009912',
    'editor',
    'invited@left-over.test',
    NULL
  ),
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009912',
    'project',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009912',
    'editor',
    'expired@left-over.test',
    now() - interval '1 day'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('account_admin_a'),
    test_user_grants ('account_admin_a')
  );

SELECT
  results_eq (
    $$DELETE FROM public.projects WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-000000009911' RETURNING name$$,
    ARRAY['Left over'],
    'LEFT-OVER-ACCOUNTS: an account admin deletes a project'
  );

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.noted (),
    ARRAY[
      'admin',
      'alliance',
      'candidate',
      'elsewhere',
      'expired',
      'faction',
      'invited',
      'organization',
      'returned'
    ],
    'LEFT-OVER-ACCOUNTS: everyone with access to the project or one of its entities is noted, and nobody else'
  );

SELECT
  is (
    private.remove_left_over_accounts (),
    0,
    'LEFT-OVER-ACCOUNTS: nobody is removed at once'
  );

SELECT
  ok (
    NOT 'elsewhere' = ANY (pg_temp.noted ()),
    'LEFT-OVER-ACCOUNTS: an account with access to another project loses its note'
  );

UPDATE private.account_removals
SET
  noted_at = now() - interval '29 days 23 hours'
WHERE
  true;

SELECT
  is (
    private.remove_left_over_accounts (),
    0,
    'LEFT-OVER-ACCOUNTS: nobody is removed before 30 days have passed'
  );

INSERT INTO
  public.grants (user_id, scope, target_id, role)
VALUES
  (
    pg_temp.person ('returned'),
    'project',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009912',
    'editor'
  );

UPDATE private.account_removals
SET
  noted_at = now() - interval '30 days'
WHERE
  true;

SELECT
  is (
    private.remove_left_over_accounts (),
    6,
    'LEFT-OVER-ACCOUNTS: after 30 days the accounts without access are removed'
  );

SELECT
  is (
    pg_temp.left_over (),
    ARRAY['elsewhere', 'invited', 'returned', 'stranger'],
    'LEFT-OVER-ACCOUNTS: an account with access elsewhere, with an open invitation, given access again or never in the project is kept'
  );

SELECT
  is (
    pg_temp.noted (),
    ARRAY['invited'],
    'LEFT-OVER-ACCOUNTS: only the account that waits on its invitation is still noted'
  );

UPDATE public.invitations
SET
  expires_at = now() - interval '1 minute'
WHERE
  email = 'invited@left-over.test';

SELECT
  is (
    private.remove_left_over_accounts (),
    1,
    'LEFT-OVER-ACCOUNTS: that account is removed once its invitation has expired'
  );

SELECT
  isnt_empty (
    $$SELECT 1 FROM public.admin_audit_log WHERE action = 'project.delete' AND details ->> 'project_id' = 'aaaaaaaa-aaaa-aaaa-aaaa-000000009911'$$,
    'LEFT-OVER-ACCOUNTS: the record of the deletion stays'
  );

SELECT
  ok (
    NOT EXISTS (
      SELECT
      FROM
        unnest(ARRAY['anon', 'authenticated', 'service_role']) AS r (name)
      WHERE
        has_function_privilege(
          r.name,
          'private.remove_left_over_accounts()',
          'execute'
        )
        OR has_function_privilege(
          r.name,
          'public.note_accounts_of_deleted_project()',
          'execute'
        )
    ),
    'LEFT-OVER-ACCOUNTS: no API role may run the functions'
  );

SELECT
  ok (
    NOT EXISTS (
      SELECT
      FROM
        unnest(ARRAY['anon', 'authenticated', 'service_role']) AS r (name)
      WHERE
        has_table_privilege(
          r.name,
          'private.account_removals',
          'select, insert, update, delete'
        )
    ),
    'LEFT-OVER-ACCOUNTS: no API role reaches the notes'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
