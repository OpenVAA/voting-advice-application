-- 99p-account-operations.test.sql: account limits, suspensions, the one-step set-up and the lists of accounts and projects
--
-- Section 1 asserts who may call the operator's functions and that no API role reaches the tables behind them. Section 2 asserts create_account and the limits: how many projects, which features, and what lowering a limit leaves. Section 3 asserts the suspensions: independent reasons, the status they give, `manual`, a project created in or moved between accounts, and the audit rows. Section 4 asserts set_up_account: what one call writes, its repeat, and that a refused one leaves nothing. Section 5 asserts add_project_subdomain, the two lists and which addresses a history shows.
--
-- `private.deployment_settings` and the three tables of 308-account-limits.sql and 524-account-rpcs.sql are closed to every API role, so the file reads and writes them as the owner. Every assertion's description begins with `ACCOUNT-OPS: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, set_test_user, reset_role, test_sqlstate_as)
-- - 308-account-limits.sql, 524-account-rpcs.sql
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (147);

SELECT
  create_test_data ();

UPDATE private.deployment_settings
SET
  tenant_zone = 'vaa.example.org',
  default_features = '{llm,beta}';

-- =====================================================================
-- Instruments
-- =====================================================================
CREATE FUNCTION pg_temp.status_of (p_project text) RETURNS text LANGUAGE sql AS $fn$
  SELECT status::text FROM public.projects WHERE id = test_id(p_project);
$fn$;

CREATE FUNCTION pg_temp.reasons_of (p_project text) RETURNS text LANGUAGE sql AS $fn$
  SELECT array_to_string(private.suspension_reasons(p.account_id, p.id), ',') FROM public.projects p WHERE p.id = test_id(p_project);
$fn$;

-- The SQLSTATE of one statement run with the service role's rights and claims, '00000' when it succeeds.
CREATE FUNCTION pg_temp.as_service (p_sql text) RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_state text := '00000';
BEGIN
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  PERFORM set_config('role', 'service_role', true);
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    v_state := SQLSTATE;
  END;
  PERFORM reset_role();
  RETURN v_state;
END;
$fn$;

CREATE FUNCTION pg_temp.set_up_sql (p_key text, p_name text, p_subdomain text) RETURNS text LANGUAGE sql AS $fn$
  SELECT format(
    'SELECT public.set_up_account(%L, %L, ''First'', ''en'', '' Owner@Example.org '', NULL, %L, ''{"max_projects": 1}'', ''{llm}'')',
    p_key, p_name, p_subdomain
  );
$fn$;

-- =====================================================================
-- Section 1: who may call
-- =====================================================================
SELECT
  is (
    test_sqlstate_as (u.name, f.call),
    CASE
      WHEN u.name = 'super_admin' THEN '00000'
      ELSE '42501'
    END,
    format('ACCOUNT-OPS: %s calling %s', u.name, f.name)
  )
FROM
  (
    VALUES
      ('super_admin'),
      ('account_admin_a'),
      ('admin_a'),
      ('candidate_a')
  ) AS u (name)
  CROSS JOIN LATERAL (
    VALUES
      (
        'set_account_limits',
        format(
          'SELECT public.set_account_limits(%L, ''{}'', NULL)',
          test_id ('account_a')
        )
      ),
      (
        'suspend_account',
        format(
          'SELECT public.suspend_account(%L, ''probe'')',
          test_id ('account_a')
        )
      ),
      (
        'resume_account',
        format(
          'SELECT public.resume_account(%L, ''probe'')',
          test_id ('account_a')
        )
      ),
      (
        'suspend_project',
        format(
          'SELECT public.suspend_project(%L, ''probe'')',
          test_id ('project_a')
        )
      ),
      (
        'resume_project',
        format(
          'SELECT public.resume_project(%L, ''probe'')',
          test_id ('project_a')
        )
      ),
      (
        'create_account',
        'SELECT public.create_account(''Who created'')'
      ),
      (
        'set_up_account',
        pg_temp.set_up_sql ('who-' || u.name, 'Who', NULL)
      )
  ) AS f (
    name,
    call
  );

SELECT
  is (
    pg_temp.as_service (
      format(
        'SELECT public.set_account_limits(%L, ''{}'', NULL)',
        test_id ('account_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: the service role sets an account''s limits'
  );

SELECT
  is (
    pg_temp.as_service (
      pg_temp.set_up_sql ('who-service', 'Service', NULL)
    ),
    '00000',
    'ACCOUNT-OPS: the service role sets an account up'
  );

SELECT
  ok (
    NOT has_table_privilege(r.name, t.name, 'SELECT, INSERT, UPDATE, DELETE'),
    format(
      'ACCOUNT-OPS: %s holds nothing on %s',
      r.name,
      t.name
    )
  )
FROM
  (
    VALUES
      ('anon'),
      ('authenticated'),
      ('service_role')
  ) AS r (name)
  CROSS JOIN (
    VALUES
      ('private.account_limits'),
      ('private.suspensions'),
      ('private.account_set_ups')
  ) AS t (name);

-- =====================================================================
-- Section 2: limits
-- =====================================================================
SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      $$SELECT public.set_account_limits('00000000-0000-4000-8000-0000000000ff', '{"max_projects": 1}', NULL)$$
    ),
    'P0002',
    'ACCOUNT-OPS: limits of an account that does not exist'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.set_account_limits(%L, ''{"max_projects": -1}'', NULL)',
        test_id ('account_a')
      )
    ),
    '23514',
    'ACCOUNT-OPS: a negative number of projects'
  );

-- One more than the account holds now.
SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.set_account_limits(%L, ''{"max_projects": %s}'', ''{llm}'')',
        test_id ('account_a'),
        (
          SELECT
            count(*) + 1
          FROM
            public.projects
          WHERE
            account_id = test_id ('account_a')
            AND status <> 'archived'
        )
      )
    ),
    '00000',
    'ACCOUNT-OPS: a global admin sets both limits'
  );

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.create_project(%L, ''Last'', ''en'')',
        test_id ('account_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: the last project within the limit'
  );

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.create_project(%L, ''Over'', ''en'')',
        test_id ('account_a')
      )
    ),
    'OV108',
    'ACCOUNT-OPS: one project over the limit'
  );

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.set_project_status(%L, ''archived'')',
        test_id ('project_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: archiving a project frees its place'
  );

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.create_project(%L, ''Replacement'', ''en'')',
        test_id ('account_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: the freed place is used'
  );

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.set_project_status(%L, ''active'')',
        test_id ('project_a')
      )
    ),
    'OV108',
    'ACCOUNT-OPS: an archived project does not come back over the limit'
  );

DELETE FROM public.projects
WHERE
  name IN ('Last', 'Replacement');

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.set_project_status(%L, ''active'')',
        test_id ('project_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: it comes back once there is room'
  );

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.set_project_features(%L, ''{llm,beta}'')',
        test_id ('project_a')
      )
    ),
    'OV109',
    'ACCOUNT-OPS: a feature the account may not use'
  );

SELECT
  is (
    private.effective_project_features (test_id ('project_a')),
    '{llm}'::text[],
    'ACCOUNT-OPS: the deployment''s default features without the one not allowed'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.set_account_limits(%L, ''{"max_projects": 0}'', NULL)',
        test_id ('account_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: a limit below what the account holds is stored'
  );

SELECT
  is (
    pg_temp.status_of ('project_a'),
    'active',
    'ACCOUNT-OPS: and leaves the projects as they are'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'UPDATE public.projects SET name = ''Renamed'' WHERE id = %L',
        test_id ('project_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: a project past the limit is still edited'
  );

SELECT
  is (
    (
      SELECT
        jsonb_build_array(details -> 'to', fields)
      FROM
        public.admin_audit_log
      WHERE
        account_id = test_id ('account_a')
        AND action = 'account.limits'
      ORDER BY
        id DESC
      LIMIT
        1
    ),
    '[{"max_projects": 0, "max_archived_projects": null, "max_storage_bytes": null, "max_daily_mails": null, "allowed_features": null}, ["allowed_features", "max_projects"]]'::jsonb,
    'ACCOUNT-OPS: a change of limits is recorded, and names the limits that changed'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.set_account_limits(%L, NULL, NULL)',
        test_id ('account_a')
      )
    ),
    '22023',
    'ACCOUNT-OPS: limits that are not stated'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      $$SELECT public.create_account(' Created ', '{"max_projects": 2, "max_storage_bytes": 5000000000000}', '{llm}')$$
    ),
    '00000',
    'ACCOUNT-OPS: an account is created with its limits'
  );

SELECT
  is (
    (
      SELECT
        format('%s|%s|%s', a.name, l.limits, l.allowed_features)
      FROM
        public.accounts a
        JOIN private.account_limits l ON l.account_id = a.id
      WHERE
        a.name = 'Created'
    ),
    'Created|{"max_projects": 2, "max_storage_bytes": 5000000000000}|{llm}',
    'ACCOUNT-OPS: both are written'
  );

SELECT
  is (
    test_sqlstate_as ('super_admin', c.call),
    c.state,
    format('ACCOUNT-OPS: create_account refuses %s', c.label)
  )
FROM
  (
    VALUES
      (
        'SELECT public.create_account('' '')',
        '22023',
        'a blank name'
      ),
      (
        'SELECT public.create_account(''Unlimited'', ''{"max_projects": -1}'')',
        '23514',
        'a negative limit'
      )
  ) AS c (
    call,
    state,
    label
  );

SELECT
  is_empty (
    $$SELECT 1 FROM public.accounts WHERE name = 'Unlimited'$$,
    'ACCOUNT-OPS: and leaves no account without its limits'
  );

DELETE FROM private.account_limits;

-- =====================================================================
-- Section 3: suspensions
-- =====================================================================
SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.%s_project(%L, ''manual'')',
        f.name,
        test_id ('project_a')
      )
    ),
    '22023',
    format(
      'ACCOUNT-OPS: %s_project refuses the reason manual',
      f.name
    )
  )
FROM
  (
    VALUES
      ('suspend'),
      ('resume')
  ) AS f (name);

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.suspend_account(%L, ''billing'')',
        test_id ('account_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: an account is suspended'
  );

SELECT
  is (
    pg_temp.status_of ('project_a'),
    'suspended',
    'ACCOUNT-OPS: its project is suspended with it'
  );

SELECT
  is (
    pg_temp.status_of ('project_b'),
    'active',
    'ACCOUNT-OPS: another account''s project is not'
  );

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.set_project_status(%L, ''active'')',
        test_id ('project_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: the account''s admin asks for the project to be active'
  );

SELECT
  is (
    pg_temp.status_of ('project_a'),
    'suspended',
    'ACCOUNT-OPS: and it stays suspended'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.suspend_project(%L, ''abuse'')',
        test_id ('project_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: a second reason, on the project'
  );

SELECT
  is (
    pg_temp.reasons_of ('project_a'),
    'abuse,billing',
    'ACCOUNT-OPS: both reasons are listed'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.resume_account(%L, ''billing'')',
        test_id ('account_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: the first reason is lifted'
  );

SELECT
  is (
    pg_temp.status_of ('project_a'),
    'suspended',
    'ACCOUNT-OPS: the second still holds'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.resume_project(%L, ''abuse'')',
        test_id ('project_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: the second is lifted'
  );

SELECT
  is (
    pg_temp.status_of ('project_a'),
    'active',
    'ACCOUNT-OPS: no reason is left, so the project is active'
  );

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.set_project_status(%L, ''suspended'')',
        test_id ('project_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: the account''s admin suspends the project'
  );

SELECT
  is (
    pg_temp.reasons_of ('project_a'),
    'manual',
    'ACCOUNT-OPS: which records the reason manual'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.suspend_account(%1$L, ''billing''), public.resume_account(%1$L, ''billing'')',
        test_id ('account_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: another reason comes and goes'
  );

SELECT
  is (
    pg_temp.status_of ('project_a'),
    'suspended',
    'ACCOUNT-OPS: the manual suspension survives it'
  );

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.set_project_status(%L, ''active'')',
        test_id ('project_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: the account''s admin lifts it'
  );

SELECT
  is (
    pg_temp.status_of ('project_a') || ':' || pg_temp.reasons_of ('project_a'),
    'active:',
    'ACCOUNT-OPS: active with no reason left'
  );

UPDATE public.projects
SET
  status = 'archived'
WHERE
  id = test_id ('project_a');

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.suspend_account(%L, ''billing'')',
        test_id ('account_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: an account with an archived project is suspended'
  );

SELECT
  is (
    pg_temp.status_of ('project_a'),
    'archived',
    'ACCOUNT-OPS: the archived project stays archived'
  );

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.set_project_status(%L, ''active'')',
        test_id ('project_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: it is unarchived'
  );

SELECT
  is (
    pg_temp.status_of ('project_a'),
    'suspended',
    'ACCOUNT-OPS: into its account''s suspension'
  );

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.create_project(%L, ''Late'', ''en'')',
        test_id ('account_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: a project is created in the suspended account'
  );

SELECT
  is (
    (
      SELECT
        status::text
      FROM
        public.projects
      WHERE
        name = 'Late'
    ),
    'suspended',
    'ACCOUNT-OPS: and starts suspended'
  );

INSERT INTO
  private.account_limits (account_id, limits)
SELECT
  test_id ('account_b'),
  jsonb_build_object('max_projects', count(*))
FROM
  public.projects
WHERE
  account_id = test_id ('account_b')
  AND status <> 'archived';

SELECT
  throws_ok (
    format(
      'UPDATE public.projects SET account_id = %L WHERE name = ''Late''',
      test_id ('account_b')
    ),
    'OV108',
    NULL,
    'ACCOUNT-OPS: a project is not moved into a full account'
  );

UPDATE private.account_limits
SET
  limits = '{}',
  allowed_features = '{llm}'
WHERE
  account_id = test_id ('account_b');

UPDATE public.projects
SET
  features = '{beta}'
WHERE
  name = 'Late';

SELECT
  throws_ok (
    format(
      'UPDATE public.projects SET account_id = %L WHERE name = ''Late''',
      test_id ('account_b')
    ),
    'OV109',
    NULL,
    'ACCOUNT-OPS: nor into one that may not use its features'
  );

-- The narrower list is now that of the account the project leaves.
UPDATE private.account_limits
SET
  account_id = test_id ('account_a')
WHERE
  account_id = test_id ('account_b');

SELECT
  lives_ok (
    format(
      'UPDATE public.projects SET account_id = %L WHERE name = ''Late''',
      test_id ('account_b')
    ),
    'ACCOUNT-OPS: the list of the account a project leaves does not hold it back'
  );

DELETE FROM private.account_limits;

UPDATE public.projects
SET
  account_id = test_id ('account_a')
WHERE
  name = 'Late';

UPDATE public.projects
SET
  features = NULL
WHERE
  name = 'Late';

UPDATE public.projects
SET
  account_id = test_id ('account_b')
WHERE
  name = 'Late';

SELECT
  is (
    (
      SELECT
        status::text
      FROM
        public.projects
      WHERE
        name = 'Late'
    ),
    'active',
    'ACCOUNT-OPS: moved to an account that is not suspended, it is active'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          action || ':' || (details ->> 'reason'),
          ' '
          ORDER BY
            id
        )
      FROM
        public.admin_audit_log
      WHERE
        project_id = test_id ('project_a')
        AND action LIKE 'suspension.%'
        AND details ->> 'reason' <> 'probe'
    ),
    'suspension.add:abuse suspension.lift:abuse suspension.add:manual suspension.lift:manual',
    'ACCOUNT-OPS: each reason of the project added or lifted is recorded'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        account_id = test_id ('account_a')
        AND project_id IS NULL
        AND action LIKE 'suspension.%'
        AND details ->> 'reason' = 'billing'
    ),
    5,
    'ACCOUNT-OPS: and each of the account'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.resume_account(%L, ''billing'')',
        test_id ('account_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: the account is resumed for the sections below'
  );

-- Status and reasons of project A as admin_projects answers them to a user.
CREATE FUNCTION pg_temp.listed_as (p_user text) RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_row jsonb;
BEGIN
  PERFORM set_test_user('authenticated', test_user_id(p_user), test_user_grants(p_user));
  v_row := public.admin_projects(p_project_id => test_id('project_a')) -> 'rows' -> 0;
  PERFORM reset_role();
  RETURN concat_ws(' ', v_row ->> 'status', v_row ->> 'suspensions');
END;
$fn$;

INSERT INTO
  private.suspensions (account_id, reason)
VALUES
  (test_id ('account_a'), 'billing');

UPDATE public.projects
SET
  status = 'suspended'
WHERE
  id = test_id ('project_a');

SELECT
  is (
    pg_temp.listed_as (u.name),
    u.expected,
    format(
      'ACCOUNT-OPS: %s reads why the project is suspended',
      u.name
    )
  )
FROM
  (
    VALUES
      ('admin_a', 'suspended []'),
      ('account_admin_a', 'suspended ["billing"]')
  ) AS u (name, expected);

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.set_project_status(%L, ''suspended'')',
        test_id ('project_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: a project already suspended with its account is suspended by hand'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.resume_account(%L, ''billing'')',
        test_id ('account_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: and the account is resumed'
  );

SELECT
  is (
    pg_temp.status_of ('project_a') || ':' || pg_temp.reasons_of ('project_a'),
    'suspended:manual',
    'ACCOUNT-OPS: the suspension by hand stays'
  );

UPDATE public.projects
SET
  status = 'active'
WHERE
  id = test_id ('project_a');

-- An election today protects the project's voter app.
UPDATE public.elections
SET
  election_date = current_date
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.suspend_account(%L, ''billing'', true)',
        test_id ('account_a')
      )
    ),
    'OV114',
    'ACCOUNT-OPS: an account with a protected election is spared when asked'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.suspend_account(%L, ''billing'', NULL)',
        test_id ('account_a')
      )
    ),
    '22023',
    'ACCOUNT-OPS: whether to spare it must be stated'
  );

SELECT
  is (
    pg_temp.status_of ('project_a') || ':' || pg_temp.reasons_of ('project_a'),
    'active:',
    'ACCOUNT-OPS: and nothing is suspended'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.suspend_account(%1$L, ''billing'', false), public.resume_account(%1$L, ''billing'')',
        test_id ('account_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: it is suspended when not'
  );

UPDATE public.elections
SET
  election_date = current_date - 30
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.suspend_account(%1$L, ''billing'', true), public.resume_account(%1$L, ''billing'')',
        test_id ('account_a')
      )
    ),
    '00000',
    'ACCOUNT-OPS: and with no election near, asked or not'
  );

-- =====================================================================
-- Section 4: set_up_account
-- =====================================================================
SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      pg_temp.set_up_sql ('order-1', ' Order One ', 'order-one')
    ),
    '00000',
    'ACCOUNT-OPS: a global admin sets an account up'
  );

SELECT
  is (
    (
      SELECT
        format(
          '%s|%s|%s|%s|%s|%s|%s|%s',
          a.name,
          l.limits,
          l.allowed_features,
          p.name,
          p.open_for_voters,
          d.host,
          i.email,
          i.role
        )
      FROM
        private.account_set_ups s
        JOIN public.accounts a ON a.id = s.account_id
        JOIN private.account_limits l ON l.account_id = a.id
        JOIN public.projects p ON p.id = s.project_id
        AND p.account_id = a.id
        JOIN public.project_domains d ON d.project_id = p.id
        JOIN public.invitations i ON i.id = s.invitation_id
        AND i.target_id = p.id
      WHERE
        s.key = 'order-1'
    ),
    'Order One|{"max_projects": 1}|{llm}|First|f|order-one.vaa.example.org|owner@example.org|admin',
    'ACCOUNT-OPS: one call writes the account, limits, project, host and invitation'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      pg_temp.set_up_sql ('order-1', 'Order One', 'order-one')
    ),
    '00000',
    'ACCOUNT-OPS: the same call again'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.accounts
      WHERE
        name = 'Order One'
    ),
    1,
    'ACCOUNT-OPS: creates nothing more'
  );

SELECT
  is (
    pg_temp.as_service (
      format(
        'DO $do$ BEGIN ASSERT (SELECT r = %L::jsonb FROM public.set_up_account(''order-1'', ''Order One'', ''First'', ''en'', ''owner@example.org'', NULL, ''order-one'', ''{"max_projects": 1}'', ''{llm}'') r); END $do$',
        (
          SELECT
            jsonb_build_object(
              'account_id',
              account_id,
              'project_id',
              project_id,
              'invitation_id',
              invitation_id,
              'account_invitation_id',
              account_invitation_id,
              'created',
              false
            )
          FROM
            private.account_set_ups
          WHERE
            key = 'order-1'
        )
      )
    ),
    '00000',
    'ACCOUNT-OPS: and answers the first call''s ids'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      pg_temp.set_up_sql ('order-1', 'Order Two', 'order-one')
    ),
    'OV110',
    'ACCOUNT-OPS: the key with other arguments'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      pg_temp.set_up_sql ('order-3', 'Order Three', 'order-one')
    ),
    '23505',
    'ACCOUNT-OPS: a host that is taken'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.accounts
      WHERE
        name = 'Order Three'
    ) + (
      SELECT
        count(*)
      FROM
        private.account_set_ups
      WHERE
        key = 'order-3'
    ),
    0::bigint,
    'ACCOUNT-OPS: leaves neither an account nor a used key'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      pg_temp.set_up_sql (k.key, k.name, NULL)
    ),
    '22023',
    format('ACCOUNT-OPS: %s', k.label)
  )
FROM
  (
    VALUES
      (' ', 'Blank key', 'a blank key'),
      ('blank-name', ' ', 'a blank name')
  ) AS k (key, name, label);

SELECT
  is (
    pg_temp.as_service (
      format(
        'SELECT public.set_up_account(%L, ''Order Four'', ''First'', ''en'', p_account_admin_email => %L)',
        k.key,
        k.email
      )
    ),
    k.state,
    format('ACCOUNT-OPS: %s', k.label)
  )
FROM
  (
    VALUES
      ('order-4', ' ', '22023', 'no admin at all'),
      (
        'order-4',
        'not an address',
        '22023',
        'an account admin no invitation can go to'
      ),
      (
        'order-4',
        ' Boss@Example.org ',
        '00000',
        'the service role invites an account admin alone'
      ),
      (
        'order-4',
        'boss@example.org',
        '00000',
        'and repeats the call'
      ),
      (
        'order-4',
        'other@example.org',
        'OV110',
        'the key with another account admin'
      )
  ) AS k (key, email, state, label);

SELECT
  is (
    (
      SELECT
        format(
          '%s|%s|%s|%s',
          count(*),
          min(a.name),
          min(i.email),
          count(s.invitation_id)
        )
      FROM
        private.account_set_ups s
        JOIN public.accounts a ON a.id = s.account_id
        JOIN private.account_invitations i ON i.id = s.account_invitation_id
        AND i.account_id = a.id
      WHERE
        s.key = 'order-4'
    ),
    '1|Order Four|boss@example.org|0',
    'ACCOUNT-OPS: which leaves one invitation to the account and none to the project'
  );

-- The hash of a request with these arguments, by the layout the first keys were stored with.
CREATE FUNCTION pg_temp.stored_hash (
  p_name text,
  p_max_projects integer,
  p_features text[],
  p_further text
) RETURNS bytea LANGUAGE sql AS $fn$
  SELECT sha256(convert_to(
    jsonb_build_array(p_name, 'First', 'en', 'owner@example.org', NULL::text[], NULL::text, p_max_projects, p_features)::text || p_further, 'UTF8'
  ));
$fn$;

INSERT INTO
  private.account_set_ups (key, request_hash)
VALUES
  (
    'old-1',
    pg_temp.stored_hash ('Old', 1, '{llm}', '')
  ),
  (
    'old-2',
    pg_temp.stored_hash ('Old', NULL, NULL, '')
  ),
  (
    'old-3',
    pg_temp.stored_hash ('Old', 2, NULL, '[3, null, 50]')
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.set_up_account(%L, ''Old'', ''First'', ''en'', ''owner@example.org'', p_limits => %L, p_allowed_features => %L)',
        k.key,
        k.limits,
        k.features
      )
    ),
    k.state,
    format(
      'ACCOUNT-OPS: the stored key %s with the limits %s',
      k.key,
      k.limits
    )
  )
FROM
  (
    VALUES
      ('old-1', '{"max_projects": 1}', '{llm}', '00000'),
      ('old-2', '{}', NULL, '00000'),
      (
        'old-3',
        '{"max_projects": 2, "max_archived_projects": 3, "max_daily_mails": 50}',
        NULL,
        '00000'
      ),
      (
        'old-3',
        '{"max_projects": 2, "max_archived_projects": 3, "max_daily_mails": 50, "max_other": 1}',
        NULL,
        'OV110'
      )
  ) AS k (key, limits, features, state);

-- =====================================================================
-- Section 5: hosts and lists
-- =====================================================================
SELECT
  is (
    test_sqlstate_as (
      h.caller,
      format(
        'SELECT public.add_project_subdomain(%L, %L)',
        test_id (h.project),
        h.label
      )
    ),
    h.expected,
    format(
      'ACCOUNT-OPS: %s adds the subdomain "%s" to %s',
      h.caller,
      h.label,
      h.project
    )
  )
FROM
  (
    VALUES
      ('admin_a', 'project_a', 'first', '42501'),
      ('account_admin_a', 'project_b', 'first', '42501'),
      ('account_admin_a', 'project_a', 'first', '00000'),
      ('account_admin_a', 'project_a', 'second', '00000'),
      ('account_admin_a', 'project_a', 'second', '23505'),
      (
        'account_admin_a',
        'project_a',
        'Not A Label',
        'OV101'
      )
  ) AS h (caller, project, label, expected);

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('account_admin_a'),
    test_user_grants ('account_admin_a')
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(r ->> 'id')
      FROM
        jsonb_array_elements(public.admin_accounts () -> 'rows') r
    ),
    jsonb_build_array(test_id ('account_a')),
    'ACCOUNT-OPS: an account admin lists their own account'
  );

SELECT
  is (
    (
      SELECT
        r -> 'hosts'
      FROM
        jsonb_array_elements(
          public.admin_projects (p_search => 'second.vaa') -> 'rows'
        ) r
    ),
    '[{"host": "first.vaa.example.org", "is_primary": true, "verified": true}, {"host": "second.vaa.example.org", "is_primary": false, "verified": true}]'::jsonb,
    'ACCOUNT-OPS: a project is found by a host and lists them all, the primary first'
  );

SELECT
  is (
    public.admin_projects (test_id ('account_b')) -> 'total',
    '0'::jsonb,
    'ACCOUNT-OPS: another account''s projects are not listed'
  );

SELECT
  is (
    (
      SELECT
        jsonb_build_array(
          a -> 'may_operate',
          a -> 'tenant_zone',
          a -> 'total',
          p -> 'rows' -> 0 -> 'may_manage'
        )
      FROM
        public.admin_accounts (p_account_id => test_id ('account_b')) a,
        public.admin_projects (p_project_id => test_id ('project_a')) p
    ),
    '[false, "vaa.example.org", 0, true]'::jsonb,
    'ACCOUNT-OPS: an account admin does not operate the deployment, reads its zone, manages their own project and finds no other account by id'
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(
          jsonb_build_array(
            r -> 'action',
            r -> 'details' -> 'host',
            r ->> 'actor_email' LIKE '%@%'
          )
          ORDER BY
            r ->> 'action',
            r -> 'details' ->> 'host'
        )
      FROM
        jsonb_array_elements(
          public.admin_project_history (test_id ('project_a')) -> 'rows'
        ) r
      WHERE
        r ->> 'action' = 'domain.insert'
    ),
    '[["domain.insert", "first.vaa.example.org", true], ["domain.insert", "second.vaa.example.org", true]]'::jsonb,
    'ACCOUNT-OPS: a project''s history says which hosts were added and by whom'
  );

SELECT
  is (
    (
      SELECT
        jsonb_build_object(
          'rows',
          jsonb_array_length(h -> 'rows'),
          'more',
          (h ->> 'total')::integer > 1
        )
      FROM
        public.admin_project_history (test_id ('project_a'), 0, 1) h
    ),
    '{"rows": 1, "more": true}'::jsonb,
    'ACCOUNT-OPS: a page of the history is cut to its limit and counts every entry'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  is (
    jsonb_build_array(
      public.admin_accounts (),
      public.admin_projects ()
    ),
    '[{"total": 0, "rows": [], "may_operate": false, "tenant_zone": null}, {"total": 0, "rows": []}]'::jsonb,
    'ACCOUNT-OPS: a candidate lists nothing'
  );

SELECT
  is (
    test_sqlstate_as (
      h.caller,
      format(
        'SELECT public.admin_project_history(%L)',
        test_id (h.project)
      )
    ),
    h.expected,
    format(
      'ACCOUNT-OPS: %s reads the history of %s',
      h.caller,
      h.project
    )
  )
FROM
  (
    VALUES
      ('admin_a', 'project_a', '00000'),
      ('candidate_a', 'project_a', '42501'),
      ('admin_b', 'project_a', '42501'),
      ('account_admin_a', 'project_b', '42501')
  ) AS h (caller, project, expected);

SELECT
  reset_role ();

-- Who acted for more than project A in its history, as a user is shown it. The empty array keeps `set_test_user` from putting the fixture's grants back: the token carries what the table holds.
CREATE FUNCTION pg_temp.actors_as (p_user text) RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_rows jsonb;
BEGIN
  PERFORM set_test_user('authenticated', test_user_id(p_user), '[]');
  v_rows := public.admin_project_history(test_id('project_a'), 0, 100) -> 'rows';
  PERFORM reset_role();
  RETURN (
    SELECT string_agg(DISTINCT concat_ws(' ', r ->> 'actor_scope', COALESCE(r ->> 'actor_email', '-')), ', ')
    FROM jsonb_array_elements(v_rows) r
    WHERE r ->> 'actor_scope' IS NOT NULL
  );
END;
$fn$;

SELECT
  is (
    pg_temp.actors_as (u.name),
    u.expected,
    format(
      'ACCOUNT-OPS: which account and global admins the history names to %s',
      u.name
    )
  )
FROM
  (
    VALUES
      ('admin_a', 'account -, deployment -'),
      (
        'account_admin_a',
        'account account_admin_a@test.com, deployment -'
      ),
      (
        'super_admin',
        'account account_admin_a@test.com, deployment super_admin@test.com'
      )
  ) AS u (name, expected);

-- The same history once those who acted hold no grant any more.
CREATE TEMP TABLE ended_grants AS
SELECT
  *
FROM
  public.grants
WHERE
  (
    user_id = test_user_id ('super_admin')
    AND scope = 'global'
  )
  OR (
    user_id = test_user_id ('account_admin_a')
    AND scope = 'account'
  );

DELETE FROM public.grants g USING ended_grants e
WHERE
  g.id = e.id;

SELECT
  is (
    pg_temp.actors_as ('admin_a'),
    'account -, deployment -',
    'ACCOUNT-OPS: a project admin is not told who acted for the account or the deployment once their grants have ended'
  );

INSERT INTO
  public.grants
SELECT
  *
FROM
  ended_grants;

SELECT
  results_eq (
    format(
      $$SELECT DISTINCT actor_id IS NULL, actor_scope FROM public.admin_audit_log WHERE project_id = %L AND (actor_id IS NULL OR actor_id = %L) ORDER BY 1$$,
      test_id ('project_a'),
      test_user_id ('super_admin')
    ),
    $$VALUES (false, 'deployment'), (true, NULL)$$,
    'ACCOUNT-OPS: a row says for whom its actor acted, and nothing without an actor'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('super_admin'),
    test_user_grants ('super_admin')
  );

SELECT
  is (
    (
      SELECT
        r - 'id' - 'created_at'
      FROM
        jsonb_array_elements(public.admin_accounts ('order one') -> 'rows') r
    ),
    '{"name": "Order One", "max_projects": 1, "max_archived_projects": null, "max_storage_bytes": null, "max_daily_mails": null, "limits": {"max_projects": 1}, "allowed_features": ["llm"], "stored_bytes": 0, "daily_mails": 0, "suspensions": [], "projects": {"active": 1, "suspended": 0, "archived": 0}}'::jsonb,
    'ACCOUNT-OPS: a global admin reads an account with its limits and project counts'
  );

SELECT
  is (
    (
      SELECT
        jsonb_build_object(
          'rows',
          jsonb_array_length(p -> 'rows'),
          'more',
          (p ->> 'total')::integer > 1
        )
      FROM
        public.admin_projects (p_limit => 1) p
    ),
    '{"rows": 1, "more": true}'::jsonb,
    'ACCOUNT-OPS: a page is cut to its limit and counts every project'
  );

SELECT
  ok (
    bool_and(
      r -> 'pending_tasks' = public.admin_pending_tasks_across (ARRAY[(r ->> 'id')::uuid], NULL, NULL, 0, 1) -> 'total'
    )
    AND max((r ->> 'pending_tasks')::integer) > 0,
    'ACCOUNT-OPS: each project carries the number of pending tasks its own queue counts'
  )
FROM
  jsonb_array_elements(public.admin_projects () -> 'rows') r;

SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
