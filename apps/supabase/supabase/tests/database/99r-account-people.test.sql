-- 99r-account-people.test.sql: who administers an account
--
-- Section 1 asserts who may call the four functions and that no API role reaches the table. Section 2 asserts inviting, listing and withdrawing. Section 3 asserts the claim: whose invitations it turns into grants, with and without a project. Section 4 asserts the mails an invited address earns, and that the address is privileged. Section 5 asserts removal, and that an account's own admins never leave it without one. Section 6 asserts the account log and that a waiting account is not removed as left over.
--
-- Every assertion's description begins with `ACCOUNT-PEOPLE: `. The final ROLLBACK undoes every write.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, test_create_user, set_test_user, reset_role, test_sqlstate_as)
-- - 310-account-invitations.sql, 526-account-people-rpcs.sql, 506-invitation-rpcs.sql, 508-admin-contestant-service-rpcs.sql, 309-account-removals.sql
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (81);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

SELECT
  test_create_user (
    '99c70000-0000-4000-8000-0000000000e1',
    'ap_new@test.com'
  );

SELECT
  test_create_user (
    '99c70000-0000-4000-8000-0000000000e2',
    'ap_provider@test.com',
    p_app_meta => '{"identity_provider": "idura"}'
  );

SELECT
  test_create_user (
    '99c70000-0000-4000-8000-0000000000e3',
    'ap_unconfirmed@test.com',
    p_confirmed => false
  );

CREATE FUNCTION pg_temp.as_user (p_user_id uuid, p_sql text) RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_answer text;
BEGIN
  PERFORM set_test_user('authenticated', p_user_id);
  EXECUTE p_sql INTO v_answer;
  PERFORM reset_role();
  RETURN v_answer;
END;
$fn$;

CREATE FUNCTION pg_temp.invitation (p_email text, p_account text DEFAULT 'account_a') RETURNS uuid LANGUAGE sql AS $fn$
  SELECT id FROM private.account_invitations WHERE email = p_email AND account_id = test_id(p_account);
$fn$;

CREATE FUNCTION pg_temp.account_grant (p_user_id uuid) RETURNS uuid LANGUAGE sql AS $fn$
  SELECT id FROM public.grants WHERE user_id = p_user_id AND scope = 'account' AND target_id = test_id('account_a');
$fn$;

-- =====================================================================
-- Section 1: who may call
-- =====================================================================
SELECT
  is (
    test_sqlstate_as (u.name, format(f.call, test_id (a.name))),
    CASE
      WHEN u.name = 'super_admin'
      OR (
        u.name = 'account_admin_a'
        AND a.name = 'account_a'
      ) THEN f.allowed
      ELSE '42501'
    END,
    format(
      'ACCOUNT-PEOPLE: %s calling %s on %s',
      u.name,
      f.name,
      a.name
    )
  )
FROM
  (
    VALUES
      ('super_admin'),
      ('account_admin_a'),
      ('admin_a'),
      ('candidate_a'),
      ('anon')
  ) u (name),
  (
    VALUES
      ('account_a'),
      ('account_b')
  ) a (name),
  (
    VALUES
      (
        'admin_account_people',
        'SELECT public.admin_account_people(%L)',
        '00000'
      ),
      (
        'invite_account_admin',
        'SELECT public.invite_account_admin(%L, ''not an address'')',
        '22023'
      ),
      (
        'withdraw_account_invitation',
        'SELECT public.withdraw_account_invitation(%L, gen_random_uuid())',
        'P0002'
      ),
      (
        'revoke_account_admin',
        'SELECT public.revoke_account_admin(%L, gen_random_uuid())',
        'P0002'
      )
  ) f (
    name,
    call,
    allowed
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      'SELECT public.invite_account_admin(gen_random_uuid(), ''ap_new@test.com'')'
    ),
    'P0002',
    'ACCOUNT-PEOPLE: a global admin learns that an account does not exist'
  );

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      'SELECT public.invite_account_admin(gen_random_uuid(), ''ap_new@test.com'')'
    ),
    '42501',
    'ACCOUNT-PEOPLE: an account admin does not'
  );

SELECT
  ok (
    NOT has_table_privilege(
      r,
      'private.account_invitations',
      'SELECT, INSERT, UPDATE, DELETE'
    ),
    format(
      'ACCOUNT-PEOPLE: %s holds nothing on the table',
      r
    )
  )
FROM
  unnest(ARRAY['anon', 'authenticated', 'service_role']) r;

-- =====================================================================
-- Section 2: inviting, listing and withdrawing
-- =====================================================================
SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.invite_account_admin(%L, %L)',
        test_id ('account_a'),
        e.email
      )
    ),
    e.state,
    format('ACCOUNT-PEOPLE: inviting %s', e.what)
  )
FROM
  (
    VALUES
      (
        1,
        ' AP_New@Test.com ',
        '00000',
        'an address, which is normalised'
      ),
      (
        2,
        'ap_new@test.com',
        '23505',
        'an address invited already'
      ),
      (
        3,
        'ap_provider@test.com',
        '00000',
        'the address of an identity provider''s account'
      ),
      (
        4,
        'ap_unconfirmed@test.com',
        '00000',
        'an unconfirmed address'
      ),
      (
        5,
        'ap_gone@test.com',
        '00000',
        'an address nobody has'
      ),
      (
        6,
        (
          SELECT
            email
          FROM
            auth.users
          WHERE
            id = test_user_id ('account_admin_a')
        ),
        '23505',
        'an admin of the account'
      ),
      (7, NULL, '22023', 'nobody')
  ) e (n, email, state, what)
ORDER BY
  e.n;

SELECT
  is (
    pg_temp.as_user (
      test_user_id ('account_admin_a'),
      format(
        'SELECT (p #>> ''{admins,0,is_caller}'') || '' '' || jsonb_array_length(p -> ''admins'') || '' '' || (SELECT string_agg(i ->> ''email'', '','' ORDER BY i ->> ''email'') FROM jsonb_array_elements(p -> ''invitations'') i) FROM public.admin_account_people(%L) p',
        test_id ('account_a')
      )
    ),
    'true 1 ap_gone@test.com,ap_new@test.com,ap_provider@test.com,ap_unconfirmed@test.com',
    'ACCOUNT-PEOPLE: the list holds the account''s admins and invitations, and marks the caller'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.withdraw_account_invitation(%L, %L)',
        test_id ('account_b'),
        pg_temp.invitation ('ap_gone@test.com')
      )
    ),
    'P0002',
    'ACCOUNT-PEOPLE: an invitation is not withdrawn through another account'
  );

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.withdraw_account_invitation(%L, %L)',
        test_id ('account_a'),
        pg_temp.invitation ('ap_gone@test.com')
      )
    ),
    '00000',
    'ACCOUNT-PEOPLE: an invitation is withdrawn'
  );

SELECT
  ok (
    pg_temp.invitation ('ap_gone@test.com') IS NULL,
    'ACCOUNT-PEOPLE: and is gone'
  );

-- =====================================================================
-- Section 4: the mails and the privilege of an invited address, before anyone claims
-- =====================================================================
SELECT
  is (
    public.admin_recovery_link_request (' AP_New@test.com ') ->> 'mail',
    'sign-in',
    'ACCOUNT-PEOPLE: the central host mails an invited address a sign-in link'
  );

SELECT
  is (
    public.admin_recovery_link_request ('ap_gone@test.com'),
    NULL,
    'ACCOUNT-PEOPLE: and nothing to one whose invitation was withdrawn'
  );

DELETE FROM private.access_throttle;

SELECT
  is (
    public.recovery_link_request (test_id ('project_a'), 'ap_new@test.com') ->> 'mail',
    'sign-in',
    'ACCOUNT-PEOPLE: a project of the account mails it one too'
  );

SELECT
  is (
    public.recovery_link_request (test_id ('project_b'), 'ap_new@test.com'),
    NULL,
    'ACCOUNT-PEOPLE: a project of another account does not'
  );

SELECT
  ok (
    private.admin_address_privileged (test_id ('project_a'), ' AP_New@test.com '),
    'ACCOUNT-PEOPLE: an invited address is privileged'
  );

SELECT
  ok (
    NOT private.admin_address_privileged (test_id ('project_a'), 'ap_gone@test.com'),
    'ACCOUNT-PEOPLE: another is not'
  );

SELECT
  ok (
    NOT private.admin_address_privileged (test_id ('project_a'), NULL),
    'ACCOUNT-PEOPLE: and neither is a null one'
  );

-- =====================================================================
-- Section 6, first half: a waiting account is not removed as left over
-- =====================================================================
INSERT INTO
  private.account_removals (user_id, noted_at)
VALUES
  (
    '99c70000-0000-4000-8000-0000000000e1',
    now() - interval '31 days'
  );

SELECT
  lives_ok (
    'SELECT private.remove_left_over_accounts()',
    'ACCOUNT-PEOPLE: the daily removal runs'
  );

SELECT
  ok (
    EXISTS (
      SELECT
        1
      FROM
        auth.users
      WHERE
        id = '99c70000-0000-4000-8000-0000000000e1'
    ),
    'ACCOUNT-PEOPLE: and keeps an invited account'
  );

-- =====================================================================
-- Section 3: the claim
-- =====================================================================
SELECT
  is (
    pg_temp.as_user (
      u.id,
      'SELECT public.claim_admin_invitations() -> ''claimed'''
    ),
    '[]',
    format('ACCOUNT-PEOPLE: %s claims nothing', u.what)
  )
FROM
  (
    VALUES
      (
        '99c70000-0000-4000-8000-0000000000e2'::uuid,
        'an identity provider''s account'
      ),
      (
        '99c70000-0000-4000-8000-0000000000e3'::uuid,
        'an unconfirmed address'
      )
  ) u (id, what);

SELECT
  is (
    pg_temp.as_user (
      '99c70000-0000-4000-8000-0000000000e1',
      format(
        'SELECT public.claim_invitations(%L) -> ''claimed''',
        test_id ('project_b')
      )
    ),
    '[]',
    'ACCOUNT-PEOPLE: a sign-in at a project of another account leaves the invitation open'
  );

SELECT
  is (
    pg_temp.as_user (
      '99c70000-0000-4000-8000-0000000000e1',
      'SELECT public.claim_admin_invitations() -> ''claimed'''
    )::jsonb,
    jsonb_build_array(
      jsonb_build_object(
        'scope',
        'account',
        'target_type',
        NULL,
        'target_id',
        test_id ('account_a'),
        'role',
        'admin'
      )
    ),
    'ACCOUNT-PEOPLE: a sign-in on the central host claims it'
  );

SELECT
  ok (
    pg_temp.account_grant ('99c70000-0000-4000-8000-0000000000e1') IS NOT NULL
    AND pg_temp.invitation ('ap_new@test.com') IS NULL,
    'ACCOUNT-PEOPLE: the grant is written and the invitation gone'
  );

SELECT
  is (
    pg_temp.as_user (
      '99c70000-0000-4000-8000-0000000000e1',
      'SELECT public.claim_admin_invitations() -> ''claimed'''
    ),
    '[]',
    'ACCOUNT-PEOPLE: a second claim finds nothing'
  );

INSERT INTO
  private.account_invitations (account_id, email)
VALUES
  (test_id ('account_b'), 'ap_new@test.com');

SELECT
  isnt (
    pg_temp.as_user (
      '99c70000-0000-4000-8000-0000000000e1',
      format(
        'SELECT public.claim_invitations(%L) -> ''claimed''',
        test_id ('project_b')
      )
    ),
    '[]',
    'ACCOUNT-PEOPLE: a sign-in at a project of the account claims it'
  );

SELECT
  is (
    pg_temp.as_user (
      '99c70000-0000-4000-8000-0000000000e1',
      format(
        'SELECT public.create_project(%L, ''AP first'', ''en'')',
        test_id ('account_a')
      )
    ) IS NOT NULL,
    true,
    'ACCOUNT-PEOPLE: the new admin creates a project for the account'
  );

-- =====================================================================
-- Section 5: removal
-- =====================================================================
CREATE TEMP TABLE ap_grant AS
SELECT
  pg_temp.account_grant (test_user_id ('account_admin_a')) AS first,
  pg_temp.account_grant ('99c70000-0000-4000-8000-0000000000e1') AS second;

GRANT
SELECT
  ON ap_grant TO authenticated;

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.revoke_account_admin(%L, %L)',
        test_id ('account_a'),
        first
      )
    ),
    'OV106',
    'ACCOUNT-PEOPLE: an account admin does not remove their own grant'
  )
FROM
  ap_grant;

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.revoke_account_admin(%L, %L)',
        test_id ('account_b'),
        second
      )
    ),
    'P0002',
    'ACCOUNT-PEOPLE: a grant is not removed through another account'
  )
FROM
  ap_grant;

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.revoke_account_admin(%L, %L)',
        test_id ('account_a'),
        second
      )
    ),
    '00000',
    'ACCOUNT-PEOPLE: an account admin removes another'
  )
FROM
  ap_grant;

SELECT
  is (
    pg_temp.account_grant ('99c70000-0000-4000-8000-0000000000e1'),
    NULL,
    'ACCOUNT-PEOPLE: whose grant is gone'
  );

SELECT
  ok (
    EXISTS (
      SELECT
        1
      FROM
        public.grants
      WHERE
        user_id = '99c70000-0000-4000-8000-0000000000e1'
        AND target_id = test_id ('account_b')
    ),
    'ACCOUNT-PEOPLE: and whose grant on another account stays'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.revoke_account_admin(%L, %L)',
        test_id ('account_a'),
        first
      )
    ),
    '00000',
    'ACCOUNT-PEOPLE: a global admin removes the last one'
  )
FROM
  ap_grant;

-- =====================================================================
-- Section 6, second half: the account's log
-- =====================================================================
SELECT
  is (
    (
      SELECT
        string_agg(
          DISTINCT l.action,
          ','
          ORDER BY
            l.action
        )
      FROM
        public.admin_audit_log l
      WHERE
        l.account_id = test_id ('account_a')
        AND l.project_id IS NULL
        AND l.details ->> 'scope' = 'account'
    ),
    'grant.claim,grant.revoke,invitation.delete,invitation.insert',
    'ACCOUNT-PEOPLE: every step is in the account''s log'
  );

SELECT
  ok (
    NOT EXISTS (
      SELECT
        1
      FROM
        public.admin_audit_log l
      WHERE
        l.account_id = test_id ('account_a')
        AND l.details::text LIKE '%@%'
    ),
    'ACCOUNT-PEOPLE: which holds no address'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
