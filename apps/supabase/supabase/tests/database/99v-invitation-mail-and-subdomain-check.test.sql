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
  plan (37);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

INSERT INTO
  private.account_invitations (id, account_id, email)
VALUES
  ('99f00000-0000-4000-8000-000000000001', test_id ('account_a'), 'account@test.com');

INSERT INTO
  public.invitations (id, project_id, scope, target_id, role, email, expires_at)
VALUES
  ('99f00000-0000-4000-8000-000000000002', test_id ('project_a'), 'project', test_id ('project_a'), 'editor', 'editor@test.com', NULL),
  ('99f00000-0000-4000-8000-000000000003', test_id ('project_a'), 'project', test_id ('project_a'), 'admin', 'admin@test.com', NULL),
  (
    '99f00000-0000-4000-8000-000000000004',
    test_id ('project_a'),
    'project',
    test_id ('project_a'),
    'editor',
    'late@test.com',
    now() - interval '1 day'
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
      format('SELECT public.admin_invitation_mail_request(%L)', i.id)
    ),
    CASE
      WHEN i.name IN ('expired', 'missing') THEN '42501'
      WHEN u.name IN ('super_admin', 'account_admin_a') THEN '00000'
      WHEN u.name = 'admin_a'
      AND i.name = 'editor' THEN '00000'
      ELSE '42501'
    END,
    format('INVITATION-MAIL: %s asking for the mail of the %s invitation', u.name, i.name)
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
      format('SELECT public.subdomain_availability(%L, ''free'')', test_id ('account_a'))
    ),
    'no-zone',
    'SUBDOMAIN: a deployment without a tenant zone has none to give'
  );

UPDATE private.deployment_settings
SET
  tenant_zone = 'vaa.example.org',
  reserved_subdomains = ARRAY['demo'];

INSERT INTO
  public.project_domains (host, project_id, kind)
VALUES
  ('mine.vaa.example.org', test_id ('project_b'), 'subdomain');

SELECT
  is (
    pg_temp.as_user (
      'account_admin_a',
      format('SELECT public.subdomain_availability(%L, %L)', test_id ('account_a'), c.label)
    ),
    c.answer,
    format('SUBDOMAIN: %s is %s', c.label, c.answer)
  )
FROM
  (
    VALUES
      ('free', 'available'),
      ('mine', 'taken'),
      ('demo', 'reserved'),
      ('admin', 'reserved'),
      ('Not A Label', 'invalid')
  ) c (label, answer);

SELECT
  is (
    test_sqlstate_as (
      u.name,
      format('SELECT public.subdomain_availability(%L, ''free'')', test_id ('account_b'))
    ),
    '42501',
    format('SUBDOMAIN: %s may not ask for another account', u.name)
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
