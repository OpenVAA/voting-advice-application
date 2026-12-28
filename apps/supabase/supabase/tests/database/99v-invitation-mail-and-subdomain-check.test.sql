-- 99v-invitation-mail-and-subdomain-check.test.sql: what the Admin App asks before it mails an invitation, and whether a subdomain is free
--
-- Section 1 asserts who may have which invitation mailed, and what the answer holds. Section 2 asserts its slots. Section 3 asserts the answers of the subdomain check and who may ask.
--
-- Every assertion's description begins with `INVITATION-MAIL: ` or `SUBDOMAIN: `. The final ROLLBACK undoes every write.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role, test_sqlstate_as)
-- - 524-account-rpcs.sql, 529-admin-invitation-mail.sql
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (48);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

INSERT INTO
  private.account_invitations (id, account_id, email)
VALUES
  (
    '99f00000-0000-4000-8000-000000000001',
    test_id ('account_a'),
    'account@test.com'
  ),
  (
    '99f00000-0000-4000-8000-000000000006',
    test_id ('account_b'),
    'account_b@test.com'
  );

INSERT INTO
  public.invitations (
    id,
    project_id,
    scope,
    target_id,
    role,
    email,
    expires_at
  )
VALUES
  (
    '99f00000-0000-4000-8000-000000000002',
    test_id ('project_a'),
    'project',
    test_id ('project_a'),
    'editor',
    'editor@test.com',
    NULL
  ),
  (
    '99f00000-0000-4000-8000-000000000003',
    test_id ('project_a'),
    'project',
    test_id ('project_a'),
    'admin',
    'admin@test.com',
    NULL
  ),
  (
    '99f00000-0000-4000-8000-000000000004',
    test_id ('project_a'),
    'project',
    test_id ('project_a'),
    'editor',
    'late@test.com',
    now() - interval '1 day'
  ),
  (
    '99f00000-0000-4000-8000-000000000007',
    test_id ('project_b'),
    'project',
    test_id ('project_b'),
    'editor',
    'editor_b@test.com',
    NULL
  );

CREATE FUNCTION pg_temp.as_user (p_user text, p_sql text) RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_answer text;
BEGIN
  PERFORM set_test_user('authenticated', test_user_id(p_user));
  EXECUTE p_sql INTO v_answer;
  PERFORM reset_role();
  RETURN v_answer;
END;
$fn$;

-- =====================================================================
-- Section 1: who may have an invitation mailed
-- =====================================================================
SELECT
  is (
    test_sqlstate_as (
      u.name,
      format(
        'SELECT public.admin_invitation_mail_request(%L)',
        i.id
      )
    ),
    CASE
      WHEN i.name IN ('expired', 'missing') THEN '42501'
      WHEN u.name IN ('super_admin', 'account_admin_a') THEN '00000'
      WHEN u.name = 'admin_a'
      AND i.name = 'editor' THEN '00000'
      ELSE '42501'
    END,
    format(
      'INVITATION-MAIL: %s asking for the mail of the %s invitation',
      u.name,
      i.name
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
      ('account', '99f00000-0000-4000-8000-000000000001'),
      ('editor', '99f00000-0000-4000-8000-000000000002'),
      ('admin', '99f00000-0000-4000-8000-000000000003'),
      ('expired', '99f00000-0000-4000-8000-000000000004'),
      ('missing', '99f00000-0000-4000-8000-000000000005')
  ) i (name, id);

SELECT
  is (
    test_sqlstate_as (
      u.name,
      format(
        'SELECT public.admin_invitation_mail_request(%L)',
        i.id
      )
    ),
    '42501',
    format(
      'INVITATION-MAIL: %s may not have the invitation to another %s mailed',
      u.name,
      i.name
    )
  )
FROM
  (
    VALUES
      ('account_admin_a'),
      ('admin_a')
  ) u (name),
  (
    VALUES
      ('account', '99f00000-0000-4000-8000-000000000006'),
      ('project', '99f00000-0000-4000-8000-000000000007')
  ) i (name, id);

UPDATE public.projects
SET
  status = 'archived'
WHERE
  id = test_id ('project_a');

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      'SELECT public.admin_invitation_mail_request(''99f00000-0000-4000-8000-000000000002'')'
    ),
    '42501',
    'INVITATION-MAIL: an invitation to an archived project is not mailed'
  );

UPDATE public.projects
SET
  status = 'active'
WHERE
  id = test_id ('project_a');

-- =====================================================================
-- Section 2: the answer and its slots
-- =====================================================================
DELETE FROM private.access_throttle;

SELECT
  is (
    pg_temp.as_user (
      'account_admin_a',
      'SELECT public.admin_invitation_mail_request(''99f00000-0000-4000-8000-000000000001'')'
    )::jsonb,
    (
      SELECT
        jsonb_build_object('email', 'account@test.com', 'name', a.name)
      FROM
        public.accounts a
      WHERE
        a.id = test_id ('account_a')
    ),
    'INVITATION-MAIL: the answer is the address and the account''s name'
  );

SELECT
  is (
    pg_temp.as_user (
      'account_admin_a',
      'SELECT public.admin_invitation_mail_request(''99f00000-0000-4000-8000-000000000001'')'
    ),
    NULL,
    'INVITATION-MAIL: a second mail of the same invitation within the minute is refused'
  );

SELECT
  is (
    pg_temp.as_user (
      'account_admin_a',
      'SELECT public.admin_invitation_mail_request(''99f00000-0000-4000-8000-000000000003'')'
    )::jsonb,
    (
      SELECT
        jsonb_build_object('email', 'admin@test.com', 'name', p.name)
      FROM
        public.projects p
      WHERE
        p.id = test_id ('project_a')
    ),
    'INVITATION-MAIL: the answer about a project invitation holds the project''s name'
  );

UPDATE private.access_throttle
SET
  count = 100
WHERE
  key = 'invitation-mailer:' || test_user_id ('account_admin_a');

SELECT
  is (
    pg_temp.as_user (
      'account_admin_a',
      'SELECT public.admin_invitation_mail_request(''99f00000-0000-4000-8000-000000000002'')'
    ),
    NULL,
    'INVITATION-MAIL: a caller who has had a hundred sent in a day gets no more'
  );

-- The account's own slot, and its suspension.
DELETE FROM private.access_throttle;

INSERT INTO
  private.access_throttle (key, count, window_start)
VALUES
  (
    'invitation-mail-account:' || test_id ('account_a'),
    99,
    now()
  );

SELECT
  is (
    pg_temp.as_user (
      'admin_a',
      'SELECT public.admin_invitation_mail_request(''99f00000-0000-4000-8000-000000000002'')'
    )::jsonb ->> 'email',
    'editor@test.com',
    'INVITATION-MAIL: the hundredth mail of an account in a day goes'
  );

SELECT
  is (
    pg_temp.as_user (
      'account_admin_a',
      'SELECT public.admin_invitation_mail_request(''99f00000-0000-4000-8000-000000000001'')'
    ),
    NULL,
    'INVITATION-MAIL: and no more, whoever asks and for the account or a project of it'
  );

DELETE FROM private.access_throttle;

INSERT INTO
  private.suspensions (account_id, reason)
VALUES
  (test_id ('account_a'), 'probe');

SELECT
  is (
    pg_temp.as_user (
      u.name,
      format(
        'SELECT public.admin_invitation_mail_request(%L)',
        u.id
      )
    )::jsonb,
    '{"refused": "inactive"}'::jsonb,
    format(
      'INVITATION-MAIL: while the account is suspended, %s has none mailed, and is told so',
      u.name
    )
  )
FROM
  (
    VALUES
      (
        'account_admin_a',
        '99f00000-0000-4000-8000-000000000001'
      ),
      ('admin_a', '99f00000-0000-4000-8000-000000000002')
  ) u (name, id);

SELECT
  is_empty (
    'SELECT 1 FROM private.access_throttle',
    'INVITATION-MAIL: which takes no slot'
  );

SELECT
  is (
    pg_temp.as_user (
      'super_admin',
      'SELECT public.admin_invitation_mail_request(''99f00000-0000-4000-8000-000000000001'')'
    )::jsonb ->> 'email',
    'account@test.com',
    'INVITATION-MAIL: and whoever operates the deployment has one mailed'
  );

DELETE FROM private.suspensions;

-- =====================================================================
-- Section 3: whether a subdomain is free
-- =====================================================================
UPDATE private.deployment_settings
SET
  tenant_zone = NULL;

SELECT
  is (
    pg_temp.as_user (
      'account_admin_a',
      format(
        'SELECT public.subdomain_availability(%L, ''free'')',
        test_id ('account_a')
      )
    ),
    'no-tenant-zone',
    'SUBDOMAIN: a deployment without a tenant zone has none to give'
  );

UPDATE private.deployment_settings
SET
  tenant_zone = 'vaa.example.org',
  reserved_subdomains = ARRAY['demo'];

INSERT INTO
  public.project_domains (host, project_id, kind)
VALUES
  (
    'mine.vaa.example.org',
    test_id ('project_b'),
    'subdomain'
  );

SELECT
  is (
    pg_temp.as_user (
      'account_admin_a',
      format(
        'SELECT public.subdomain_availability(%L, %L)',
        test_id ('account_a'),
        c.label
      )
    ),
    c.answer,
    format('SUBDOMAIN: %s is %s', c.label, c.answer)
  )
FROM
  (
    VALUES
      ('free', 'available'),
      ('mine', 'host-taken'),
      ('demo', 'reserved-label'),
      ('admin', 'reserved-label'),
      ('Not A Label', 'invalid-label')
  ) c (label, answer);

SELECT
  is (
    test_sqlstate_as (
      u.name,
      format(
        'SELECT public.subdomain_availability(%L, ''free'')',
        test_id ('account_b')
      )
    ),
    '42501',
    format(
      'SUBDOMAIN: %s may not ask for another account',
      u.name
    )
  )
FROM
  (
    VALUES
      ('account_admin_a'),
      ('anon')
  ) u (name);

SELECT
  *
FROM
  finish ();

ROLLBACK;
