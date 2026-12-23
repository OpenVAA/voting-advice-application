-- 99a-central-admin-recovery.test.sql: the deployment-scope Admin App recovery
--
-- An Admin App recovery asked on the central host names no project. Three service-role functions serve it:
-- - `admin_recovery_link_request (p_email)` answers `{"email": <trimmed, lower-cased>, "mail": "recovery"}` for a confirmed address whose account holds an Admin App grant shape (a `global` or `account` admin grant, or a `project` admin or editor grant on a project that is not archived), after taking the address's `link-central:` slot (one per 60 seconds) and its `link-address:` slot (twenty a day, shared with the project mails); `sign-in` for an address with an open project-scope invitation instead (99b-admin-flows-across-hosts.test.sql); null for everything else.
-- - `admin_recovery_link_release (p_email)` deletes the address's `link-central:` slot.
-- - `access_caller_take_central (p_address)` is the per-caller limit of a project-less request, keyed `caller:central:<caller>`, with `access_caller_take`'s maximum, window and trust rule.
--
-- Every assertion's description begins with `CAR: `. `now()` is frozen inside the transaction, so a second request is always inside the first one's minute. The final ROLLBACK undoes every write and settings change.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 109-deployment-settings.sql (private.deployment_settings, private.client_address_bucket)
-- - 506-invitation-rpcs.sql (the three functions, recovery_link_request and the throttle table)
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files in same session
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (44);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- A project editor of project A, a global admin whose address is unconfirmed, and an account with no grant.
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
    '99a00000-0000-4000-8000-0000000000e1',
    '00000000-0000-0000-0000-000000000000',
    'car_project_editor@test.com',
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
    '99a00000-0000-4000-8000-0000000000e2',
    '00000000-0000-0000-0000-000000000000',
    'car_unconfirmed_root@test.com',
    '',
    'authenticated',
    'authenticated',
    NULL,
    '{}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  ),
  (
    '99a00000-0000-4000-8000-0000000000e3',
    '00000000-0000-0000-0000-000000000000',
    'car_no_grant@test.com',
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
    '99a00000-0000-4000-8000-0000000000e1',
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  ),
  (
    '99a00000-0000-4000-8000-0000000000e2',
    'global',
    NULL,
    NULL,
    'admin'
  );

-- An open project-scope invitation for an address with no account, which a project recovery answers with `sign-in`.
INSERT INTO
  public.invitations (project_id, scope, target_id, role, email)
VALUES
  (
    test_id ('project_a'),
    'project',
    test_id ('project_a'),
    'admin',
    'car_invited@test.com'
  );

-- Project B is archived, so admin_b's only grant is on an archived project.
UPDATE public.projects
SET
  status = 'archived'
WHERE
  id = test_id ('project_b');

DELETE FROM private.access_throttle
WHERE
  key LIKE 'link-central:%'
  OR key LIKE 'link-address:%'
  OR key LIKE 'caller:%';

-- =====================================================================
-- 1. Who is mailed: the four Admin App grant shapes on live projects
-- =====================================================================
SELECT
  is (
    public.admin_recovery_link_request ('  Super_Admin@Test.com '),
    '{"email": "super_admin@test.com", "mail": "recovery"}'::jsonb,
    'CAR: a confirmed global admin is answered recovery with the trimmed, lower-cased address'
  );

SELECT
  is (
    public.admin_recovery_link_request ('account_admin_a@test.com'),
    '{"email": "account_admin_a@test.com", "mail": "recovery"}'::jsonb,
    'CAR: a confirmed account admin is answered recovery'
  );

SELECT
  is (
    public.admin_recovery_link_request ('admin_a@test.com'),
    '{"email": "admin_a@test.com", "mail": "recovery"}'::jsonb,
    'CAR: a confirmed project admin of a live project is answered recovery'
  );

SELECT
  is (
    public.admin_recovery_link_request ('car_project_editor@test.com'),
    '{"email": "car_project_editor@test.com", "mail": "recovery"}'::jsonb,
    'CAR: a confirmed project editor of a live project is answered recovery'
  );

-- =====================================================================
-- 2. The slots: one a minute per address, the day slot shared with the project mails, the release
-- =====================================================================
SELECT
  is (
    public.admin_recovery_link_request ('super_admin@test.com'),
    NULL::jsonb,
    'CAR: a second request for the same address inside the minute is answered null'
  );

SELECT
  is (
    (
      SELECT
        count
      FROM
        private.access_throttle
      WHERE
        key = 'link-central:' || private.email_hash ('super_admin@test.com')
    ),
    2,
    'CAR: the address''s link-central: slot counts both requests'
  );

SELECT
  is (
    (
      SELECT
        count
      FROM
        private.access_throttle
      WHERE
        key = 'link-address:' || private.email_hash ('super_admin@test.com')
    ),
    1,
    'CAR: the refused request inside the minute spent nothing of the day slot'
  );

SELECT
  isnt (
    public.recovery_link_request (test_id ('project_a'), 'admin_a@test.com'),
    NULL::jsonb,
    'CAR: a project recovery for an address already mailed centrally is answered (its own minute slot)'
  );

SELECT
  is (
    (
      SELECT
        count
      FROM
        private.access_throttle
      WHERE
        key = 'link-address:' || private.email_hash ('admin_a@test.com')
    ),
    2,
    'CAR: the central and the project mail to one address count on one shared link-address: key'
  );

UPDATE private.access_throttle
SET
  count = 20
WHERE
  key = 'link-address:' || private.email_hash ('account_admin_a@test.com');

DELETE FROM private.access_throttle
WHERE
  key = 'link-central:' || private.email_hash ('account_admin_a@test.com');

SELECT
  is (
    public.admin_recovery_link_request ('account_admin_a@test.com'),
    NULL::jsonb,
    'CAR: an address that has spent its twenty mails of the day is answered null'
  );

SELECT
  lives_ok (
    $$SELECT public.admin_recovery_link_release('  SUPER_ADMIN@test.com')$$,
    'CAR: the release runs for an address in any case and white space'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.access_throttle
      WHERE
        key = 'link-central:' || private.email_hash ('super_admin@test.com')
    ),
    0::bigint,
    'CAR: the release deletes the address''s link-central: slot'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.access_throttle
      WHERE
        key IN (
          'link-central:' || private.email_hash ('admin_a@test.com'),
          'link-central:' || private.email_hash ('car_project_editor@test.com'),
          'link-address:' || private.email_hash ('super_admin@test.com'),
          'link:' || test_id ('project_a')::text || ':' || private.email_hash ('admin_a@test.com')
        )
    ),
    4::bigint,
    'CAR: the release leaves every other key, the address''s day slot and other addresses'' slots included'
  );

SELECT
  is (
    public.admin_recovery_link_request ('super_admin@test.com'),
    '{"email": "super_admin@test.com", "mail": "recovery"}'::jsonb,
    'CAR: after the release the next request for the address is answered again'
  );

SELECT
  lives_ok (
    $$SELECT public.admin_recovery_link_release(NULL), public.admin_recovery_link_release('   ')$$,
    'CAR: the release of a null or blank address does nothing and raises nothing'
  );

-- =====================================================================
-- 3. Who is not mailed
-- =====================================================================
SELECT
  is (
    public.admin_recovery_link_request ('candidate_a@test.com'),
    NULL::jsonb,
    'CAR: an address whose account holds only an entity editor grant is answered null'
  );

SELECT
  is (
    public.admin_recovery_link_request ('admin_b@test.com'),
    NULL::jsonb,
    'CAR: an address whose only grant is a project admin grant on an archived project is answered null'
  );

SELECT
  is (
    public.admin_recovery_link_request ('car_unconfirmed_root@test.com'),
    NULL::jsonb,
    'CAR: an unconfirmed address is answered null, even with a global admin grant'
  );

SELECT
  is (
    public.admin_recovery_link_request ('car_no_grant@test.com'),
    NULL::jsonb,
    'CAR: a confirmed address whose account holds no grant is answered null'
  );

SELECT
  is (
    public.admin_recovery_link_request ('nobody@test.com'),
    NULL::jsonb,
    'CAR: an address with no account is answered null'
  );

SELECT
  is (
    public.admin_recovery_link_request ('car_invited@test.com'),
    '{"email": "car_invited@test.com", "mail": "sign-in"}'::jsonb,
    'CAR: an address with only an open project invitation is answered sign-in'
  );

SELECT
  is (
    public.recovery_link_request (test_id ('project_a'), 'car_invited@test.com') ->> 'mail',
    'sign-in',
    'CAR: control: the same address is answered sign-in by the project recovery'
  );

SELECT
  is (
    public.admin_recovery_link_request (''),
    NULL::jsonb,
    'CAR: an empty address is answered null'
  );

SELECT
  is (
    public.admin_recovery_link_request ('   '),
    NULL::jsonb,
    'CAR: a blank address is answered null'
  );

SELECT
  is (
    public.admin_recovery_link_request (NULL),
    NULL::jsonb,
    'CAR: a null address is answered null'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.access_throttle
      WHERE
        key IN (
          'link-central:' || private.email_hash ('candidate_a@test.com'),
          'link-central:' || private.email_hash ('admin_b@test.com'),
          'link-central:' || private.email_hash ('car_unconfirmed_root@test.com'),
          'link-central:' || private.email_hash ('car_no_grant@test.com'),
          'link-central:' || private.email_hash ('nobody@test.com'),
          'link-address:' || private.email_hash ('candidate_a@test.com'),
          'link-address:' || private.email_hash ('admin_b@test.com'),
          'link-address:' || private.email_hash ('car_unconfirmed_root@test.com'),
          'link-address:' || private.email_hash ('car_no_grant@test.com'),
          'link-address:' || private.email_hash ('nobody@test.com')
        )
    ),
    0::bigint,
    'CAR: no slot is taken for an address no mail would go to'
  );

-- =====================================================================
-- 4. The per-caller limit of a project-less request
-- =====================================================================
DELETE FROM private.access_throttle
WHERE
  key LIKE 'caller:%';

UPDATE private.deployment_settings
SET
  behind_cloudflare = true,
  access_caller_max = 3;

SELECT
  is (
    (
      SELECT
        count(*) FILTER (
          WHERE
            s.r = 0
        )
      FROM
        (
          SELECT
            public.access_caller_take_central ('198.51.100.7') AS r
          FROM
            generate_series(1, 3)
        ) s
    ),
    3::bigint,
    'CAR: takes up to the maximum are admitted'
  );

SELECT
  ok (
    s.r BETWEEN 1 AND 600,
    'CAR: the take beyond the maximum is refused with the seconds until the window ends, between 1 and 600'
  )
FROM
  (
    SELECT
      public.access_caller_take_central ('198.51.100.7') AS r
  ) s;

SELECT
  is (
    (
      SELECT
        count
      FROM
        private.access_throttle
      WHERE
        key = 'caller:central:198.51.100.7'
    ),
    4,
    'CAR: the takes are counted under caller:central:<caller>'
  );

SELECT
  is (
    public.access_caller_take (test_id ('project_a'), '198.51.100.7'),
    0,
    'CAR: the caller refused centrally is admitted in a project, whose key is its own'
  );

SELECT
  is (
    public.access_caller_take_central ('2001:db8:1:2:3:4:5:6'),
    0,
    'CAR: an IPv6 caller is admitted'
  );

SELECT
  ok (
    EXISTS (
      SELECT
        1
      FROM
        private.access_throttle
      WHERE
        key = 'caller:central:2001:db8:1:2::/64'
    ),
    'CAR: an IPv6 caller is keyed by its /64, as access_caller_take keys it'
  );

UPDATE private.access_throttle
SET
  window_start = now() - interval '11 minutes'
WHERE
  key = 'caller:central:198.51.100.7';

SELECT
  is (
    public.access_caller_take_central ('198.51.100.7'),
    0,
    'CAR: after the ten-minute window has ended the caller is admitted again'
  );

DELETE FROM private.access_throttle
WHERE
  key LIKE 'caller:%';

SELECT
  is (
    public.access_caller_take_central ('   ')::text || public.access_caller_take_central (NULL)::text || public.access_caller_take_central ('not-an-address')::text,
    '000',
    'CAR: a blank, absent or unparseable address is admitted'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.access_throttle
      WHERE
        key LIKE 'caller:%'
    ),
    0::bigint,
    'CAR: a blank, absent or unparseable address writes no row'
  );

UPDATE private.deployment_settings
SET
  behind_cloudflare = false;

SELECT
  is (
    public.access_caller_take_central ('198.51.100.9'),
    0,
    'CAR: with behind_cloudflare false the take is admitted'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.access_throttle
      WHERE
        key LIKE 'caller:%'
    ),
    0::bigint,
    'CAR: with behind_cloudflare false no row is written'
  );

-- =====================================================================
-- 5. Who may execute, and how the three are declared
-- =====================================================================
SELECT
  is (
    (
      SELECT
        string_agg(
          p.proname || ' ' || has_function_privilege('anon', p.oid, 'EXECUTE')::text || '/' || has_function_privilege('authenticated', p.oid, 'EXECUTE')::text || '/' || has_function_privilege('service_role', p.oid, 'EXECUTE')::text || '/' || p.prosecdef::text || '/' || (p.proconfig::text = '{"search_path=\"\""}')::text,
          ', '
          ORDER BY
            p.proname
        )
      FROM
        pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE
        n.nspname = 'public'
        AND p.proname IN (
          'admin_recovery_link_request',
          'admin_recovery_link_release',
          'access_caller_take_central'
        )
    ),
    'access_caller_take_central false/false/true/true/true, admin_recovery_link_release false/false/true/true/true, admin_recovery_link_request false/false/true/true/true',
    'CAR: each of the three has one signature, is executable by service_role and by neither anon nor authenticated, is SECURITY DEFINER and pins search_path to empty'
  );

SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    $$SELECT public.admin_recovery_link_request('super_admin@test.com')$$,
    '42501',
    'permission denied for function admin_recovery_link_request',
    'CAR: anon calling admin_recovery_link_request is refused'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_recovery_link_release('super_admin@test.com')$$,
    '42501',
    'permission denied for function admin_recovery_link_release',
    'CAR: anon calling admin_recovery_link_release is refused'
  );

SELECT
  throws_ok (
    $$SELECT public.access_caller_take_central('198.51.100.7')$$,
    '42501',
    'permission denied for function access_caller_take_central',
    'CAR: anon calling access_caller_take_central is refused'
  );

SELECT
  reset_role ();

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('super_admin'),
    '[]'::jsonb
  );

SELECT
  throws_ok (
    $$SELECT public.admin_recovery_link_request('super_admin@test.com')$$,
    '42501',
    'permission denied for function admin_recovery_link_request',
    'CAR: a global admin calling admin_recovery_link_request as authenticated is refused'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_recovery_link_release('super_admin@test.com')$$,
    '42501',
    'permission denied for function admin_recovery_link_release',
    'CAR: authenticated calling admin_recovery_link_release is refused'
  );

SELECT
  throws_ok (
    $$SELECT public.access_caller_take_central('198.51.100.7')$$,
    '42501',
    'permission denied for function access_caller_take_central',
    'CAR: authenticated calling access_caller_take_central is refused'
  );

SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
