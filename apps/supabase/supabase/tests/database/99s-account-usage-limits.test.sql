-- 99s-account-usage-limits.test.sql: an account's limits on archived projects, stored files and daily mail, and the news of its projects
--
-- Section 1 asserts the limit on archived projects, section 2 the limit on stored files, section 3 the limit on mails to many and section 4 admin_project_news. In each, an account without the limit goes on as before. Every assertion's description begins with `ACCOUNT-USAGE: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, set_test_user, reset_role)
-- - 308-account-limits.sql, 400-storage.sql, 521-admin-mailing-rpcs.sql, 524-account-rpcs.sql
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (39);

SELECT
  create_test_data ();

-- =====================================================================
-- Instruments
-- =====================================================================
-- Account A holds project_a and this second one, so that what is counted over the account can be told from what is counted over a project.
INSERT INTO
  public.projects (id, account_id, name)
VALUES
  (
    '00000000-0000-4000-8000-0000000000a2',
    test_id ('account_a'),
    'Project A2'
  );

-- Sets the three limits of account A and leaves the other two unset.
CREATE FUNCTION pg_temp.limit_a (
  p_archived integer,
  p_bytes bigint,
  p_mails integer
) RETURNS void LANGUAGE plpgsql AS $fn$
BEGIN
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  PERFORM set_config('role', 'service_role', true);
  PERFORM public.set_account_limits(
    test_id('account_a'),
    jsonb_strip_nulls(jsonb_build_object('max_archived_projects', p_archived, 'max_storage_bytes', p_bytes, 'max_daily_mails', p_mails)),
    NULL
  );
  PERFORM reset_role();
END;
$fn$;

-- The SQLSTATE of one statement run as a user of 00-helpers, '00000' when it succeeds.
CREATE FUNCTION pg_temp.state_as (p_user text, p_sql text) RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_state text := '00000';
BEGIN
  PERFORM set_test_user('authenticated', test_user_id(p_user), test_user_grants(p_user));
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    v_state := SQLSTATE;
  END;
  PERFORM reset_role();
  RETURN v_state;
END;
$fn$;

-- The answer of storage_has_room to a signed-in user.
CREATE FUNCTION pg_temp.has_room (
  p_project text,
  p_bytes bigint,
  p_user text DEFAULT 'candidate_a'
) RETURNS boolean LANGUAGE plpgsql AS $fn$
DECLARE
  v_room boolean;
BEGIN
  PERFORM set_test_user('authenticated', test_user_id(p_user), test_user_grants(p_user));
  v_room := public.storage_has_room(p_project, p_bytes);
  PERFORM reset_role();
  RETURN v_room;
END;
$fn$;

-- The Storage API's question before it takes a file: an insert that states the file's size.
CREATE FUNCTION pg_temp.upload_sql (
  p_project text,
  p_entity text,
  p_file text,
  p_bytes bigint
) RETURNS text LANGUAGE sql AS $fn$
  SELECT format(
    'INSERT INTO storage.objects (bucket_id, name, metadata) VALUES (''public-assets'', %L, %L)',
    test_id(p_project)::text || '/candidates/' || test_id(p_entity)::text || '/' || p_file,
    jsonb_build_object('contentLength', p_bytes, 'mimetype', 'image/jpeg')
  );
$fn$;

-- An entity's own editor uploads only to a path a slot was opened for.
CREATE FUNCTION pg_temp.open_slot (p_project text, p_entity text, p_file text) RETURNS void LANGUAGE sql AS $fn$
  SELECT test_upload_slot(p_entity, test_id(p_project)::text || '/candidates/' || test_id(p_entity)::text || '/' || p_file, p_file);
$fn$;

CREATE FUNCTION pg_temp.archive_sql (p_project uuid) RETURNS text LANGUAGE sql AS $fn$
  SELECT format('UPDATE public.projects SET status = ''archived'' WHERE id = %L', p_project);
$fn$;

-- =====================================================================
-- Section 1: archived projects
-- =====================================================================
SELECT
  pg_temp.limit_a (1, NULL, NULL);

SELECT
  lives_ok (
    pg_temp.archive_sql (test_id ('project_a')),
    'ACCOUNT-USAGE: an account archives projects up to its limit'
  );

SELECT
  throws_ok (
    pg_temp.archive_sql ('00000000-0000-4000-8000-0000000000a2'),
    'OV111',
    NULL,
    'ACCOUNT-USAGE: a project past the limit on archived projects is not archived'
  );

SELECT
  lives_ok (
    format(
      'UPDATE public.projects SET name = ''Renamed'' WHERE id = %L',
      test_id ('project_a')
    ),
    'ACCOUNT-USAGE: an archived project at the limit can still be changed'
  );

SELECT
  pg_temp.limit_a (0, NULL, NULL);

SELECT
  is (
    (
      SELECT
        status::text
      FROM
        public.projects
      WHERE
        id = test_id ('project_a')
    ),
    'archived',
    'ACCOUNT-USAGE: lowering the limit leaves the archived projects as they are'
  );

UPDATE public.projects
SET
  status = 'active'
WHERE
  id = test_id ('project_a');

SELECT
  throws_ok (
    pg_temp.archive_sql (test_id ('project_a')),
    'OV111',
    NULL,
    'ACCOUNT-USAGE: a project brought back needs room under the limit to be archived again'
  );

SELECT
  pg_temp.limit_a (NULL, NULL, NULL);

SELECT
  lives_ok (
    pg_temp.archive_sql ('00000000-0000-4000-8000-0000000000a2'),
    'ACCOUNT-USAGE: with no limit any number of projects is archived'
  );

-- =====================================================================
-- Section 2: stored files
-- =====================================================================
INSERT INTO
  storage.objects (bucket_id, name, metadata)
VALUES
  (
    'public-assets',
    test_id ('project_a')::text || '/candidates/old.jpg',
    '{"size": 300, "mimetype": "image/jpeg"}'
  ),
  (
    'private-assets',
    '00000000-0000-4000-8000-0000000000a2/project/old.pdf',
    '{"size": 500, "mimetype": "application/pdf"}'
  ),
  (
    'public-assets',
    test_id ('project_b')::text || '/candidates/old.jpg',
    '{"size": 7000, "mimetype": "image/jpeg"}'
  );

SELECT
  is (
    private.account_stored_bytes (test_id ('account_a')),
    800::bigint,
    'ACCOUNT-USAGE: the files of all the account''s projects count, in both buckets and of an archived project'
  );

SELECT
  ok (
    pg_temp.has_room (test_id ('project_a')::text, 1000000000),
    'ACCOUNT-USAGE: an account with no limit has room for any file'
  );

SELECT
  pg_temp.limit_a (NULL, 1000, NULL);

SELECT
  is (
    ARRAY[
      pg_temp.has_room (test_id ('project_a')::text, 200),
      pg_temp.has_room (test_id ('project_a')::text, 201),
      pg_temp.has_room (test_id ('project_a')::text, NULL),
      pg_temp.has_room (test_id ('project_b')::text, 9000),
      pg_temp.has_room ('no-project', 9000)
    ],
    ARRAY[TRUE, FALSE, TRUE, TRUE, TRUE],
    'ACCOUNT-USAGE: a file fits up to the limit exactly, and neither another account nor an unknown folder is held to it'
  );

SELECT
  is (
    ARRAY[
      pg_temp.has_room (test_id ('project_a')::text, 201, 'admin_a'),
      pg_temp.has_room (test_id ('project_a')::text, 201, 'candidate_b')
    ],
    ARRAY[FALSE, TRUE],
    'ACCOUNT-USAGE: a user of another account is told nothing of the limit'
  );

SELECT
  pg_temp.open_slot ('project_a', 'candidate_a', 'big.jpg'),
  pg_temp.open_slot ('project_a', 'candidate_a', 'fits.jpg'),
  pg_temp.open_slot ('project_b', 'candidate_b', 'big.jpg');

SELECT
  is (
    pg_temp.state_as (
      'candidate_a',
      pg_temp.upload_sql ('project_a', 'candidate_a', 'big.jpg', 201)
    ),
    '42501',
    'ACCOUNT-USAGE: an upload past the limit is refused to an entity''s own editor'
  );

SELECT
  is (
    pg_temp.state_as (
      'admin_a',
      pg_temp.upload_sql ('project_a', 'candidate_a', 'big.jpg', 201)
    ),
    '42501',
    'ACCOUNT-USAGE: and to a project admin'
  );

SELECT
  is (
    pg_temp.state_as (
      'candidate_a',
      pg_temp.upload_sql ('project_a', 'candidate_a', 'fits.jpg', 200)
    ),
    '00000',
    'ACCOUNT-USAGE: an upload that fits is taken'
  );

SELECT
  is (
    pg_temp.state_as (
      'candidate_b',
      pg_temp.upload_sql ('project_b', 'candidate_b', 'big.jpg', 9000)
    ),
    '00000',
    'ACCOUNT-USAGE: another account''s upload is not affected'
  );

SELECT
  is (
    (
      SELECT
        string_agg(policyname || ' ' || cmd, ',')
      FROM
        pg_policies
      WHERE
        schemaname = 'storage'
        AND permissive = 'RESTRICTIVE'
    ),
    'account_storage_limit INSERT',
    'ACCOUNT-USAGE: the limit is the one restrictive policy of the storage, so no grant passes it'
  );

SELECT
  pg_temp.limit_a (NULL, 800, NULL);

SELECT
  is (
    pg_temp.has_room (test_id ('project_a')::text, 0),
    FALSE,
    'ACCOUNT-USAGE: an account at its limit takes no file, whatever its stated size'
  );

SELECT
  is (
    (
      SELECT
        array_agg(DISTINCT b.file_size_limit)
      FROM
        storage.buckets b
      WHERE
        b.id IN ('public-assets', 'private-assets')
    ),
    ARRAY[20971520]::bigint[],
    'ACCOUNT-USAGE: one stored file may be 20 MiB'
  );

SELECT
  pg_temp.limit_a (NULL, NULL, NULL);

-- =====================================================================
-- Section 3: mails to many
-- =====================================================================
SELECT
  is (
    public.mail_allowance (test_id ('project_a'), 100),
    '{"left": 100, "limit": 100, "shared": false}'::jsonb,
    'ACCOUNT-USAGE: with no limit of the account each project has the deployment''s'
  );

SELECT
  pg_temp.limit_a (NULL, NULL, 50);

SELECT
  is (
    public.mail_allowance (test_id ('project_a'), 100),
    '{"left": 50, "limit": 50, "shared": true}'::jsonb,
    'ACCOUNT-USAGE: the account''s limit counts where it is the tighter'
  );

SELECT
  is (
    public.mail_allowance (test_id ('project_a'), 20),
    '{"left": 20, "limit": 20, "shared": false}'::jsonb,
    'ACCOUNT-USAGE: and the project''s where that is'
  );

SELECT
  ok (
    public.mail_allowance_take (test_id ('project_a'), 40, 100),
    'ACCOUNT-USAGE: mails within the limit are taken'
  );

SELECT
  is (
    public.mail_allowance ('00000000-0000-4000-8000-0000000000a2', 100),
    '{"left": 10, "limit": 50, "shared": true}'::jsonb,
    'ACCOUNT-USAGE: what one project sent leaves the account''s other projects less'
  );

SELECT
  is (
    public.mail_allowance_take ('00000000-0000-4000-8000-0000000000a2', 11, 100),
    FALSE,
    'ACCOUNT-USAGE: another project of the account cannot send past the shared limit'
  );

SELECT
  ok (
    public.mail_allowance_take (test_id ('project_b'), 90, 100),
    'ACCOUNT-USAGE: another account sends as before'
  );

SELECT
  pg_temp.limit_a (NULL, NULL, 30);

SELECT
  is (
    public.mail_allowance (test_id ('project_a'), 100),
    '{"left": 0, "limit": 30, "shared": true}'::jsonb,
    'ACCOUNT-USAGE: nothing is left, never less, under a limit lowered below what was sent'
  );

UPDATE private.mail_allowance_takes
SET
  taken_at = now() - interval '25 hours'
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    public.mail_allowance_left (test_id ('project_a'), 100),
    30,
    'ACCOUNT-USAGE: mails older than a day no longer count'
  );

SELECT
  is (
    public.mail_allowance (gen_random_uuid(), 100),
    '{"left": 100, "limit": 100, "shared": false}'::jsonb,
    'ACCOUNT-USAGE: a project of no account has the deployment''s limit alone'
  );

-- A deleted project's mails still count.
DELETE FROM private.mail_allowance_takes;

INSERT INTO
  public.projects (id, account_id, name)
VALUES
  (
    '00000000-0000-4000-8000-0000000000a3',
    test_id ('account_a'),
    'Project A3'
  );

SELECT
  ok (
    public.mail_allowance_take ('00000000-0000-4000-8000-0000000000a3', 7, 100),
    'ACCOUNT-USAGE: a project sends seven mails'
  );

DELETE FROM public.projects
WHERE
  id = '00000000-0000-4000-8000-0000000000a3';

SELECT
  is (
    private.account_daily_mails (test_id ('account_a')),
    7::bigint,
    'ACCOUNT-USAGE: they count against the account once the project is deleted'
  );

-- A mailing that stands still, started 25 hours ago with five recipients, two of them sent to.
DELETE FROM private.mail_allowance_takes;

INSERT INTO
  private.mailings (
    id,
    project_id,
    entity_type,
    group_ids,
    status,
    active_at
  )
VALUES
  (
    '99500000-0000-4000-8000-000000000001',
    test_id ('project_a'),
    'candidate',
    '{}',
    'sending',
    now() - interval '25 hours'
  );

INSERT INTO
  private.mailing_recipients (
    mailing_id,
    email_hash,
    position,
    entity_id,
    status
  )
SELECT
  '99500000-0000-4000-8000-000000000001',
  'hash-' || n,
  n,
  test_id ('candidate_a'),
  CASE
    WHEN n <= 2 THEN 'sent'
    ELSE 'waiting'
  END
FROM
  generate_series(1, 5) n;

INSERT INTO
  private.mail_allowance_takes (
    account_id,
    project_id,
    mailing_id,
    mails,
    taken_at
  )
VALUES
  (
    test_id ('account_a'),
    test_id ('project_a'),
    '99500000-0000-4000-8000-000000000001',
    5,
    now() - interval '25 hours'
  );

-- Continues it; the state, and what the project may still send afterwards.
CREATE FUNCTION pg_temp.continue () RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_state text := pg_temp.state_as(
    'admin_a',
    format('SELECT public.admin_continue_mailing(%L, ''99500000-0000-4000-8000-000000000001'')', test_id('project_a'))
  );
BEGIN
  RETURN v_state || ' ' || public.mail_allowance_left(test_id('project_a'), 20);
END;
$fn$;

UPDATE public.projects
SET
  status = 'suspended'
WHERE
  id = test_id ('project_a');

SELECT
  is (
    pg_temp.continue (),
    '00000 20',
    'ACCOUNT-USAGE: a mailing continued in a suspended project, which sends nothing, counts nothing'
  );

UPDATE public.projects
SET
  status = 'active'
WHERE
  id = test_id ('project_a');

UPDATE private.mailings
SET
  active_at = now() - interval '1 hour'
WHERE
  id = '99500000-0000-4000-8000-000000000001';

SELECT
  is (
    pg_temp.continue (),
    '00000 17',
    'ACCOUNT-USAGE: a mailing continued after a day counts its waiting recipients on the new day'
  );

UPDATE private.mailings
SET
  active_at = now() - interval '1 hour'
WHERE
  id = '99500000-0000-4000-8000-000000000001';

UPDATE private.mailing_recipients
SET
  status = 'sent'
WHERE
  mailing_id = '99500000-0000-4000-8000-000000000001'
  AND position = 3;

SELECT
  is (
    pg_temp.continue (),
    '00000 17',
    'ACCOUNT-USAGE: continued again the same day it counts nothing more'
  );

SELECT
  is (
    private.account_daily_mails (test_id ('account_a')),
    3::bigint,
    'ACCOUNT-USAGE: and the old count is gone'
  );

DELETE FROM private.mail_allowance_takes;

-- =====================================================================
-- Section 4: the news of projects
-- =====================================================================
DELETE FROM public.admin_audit_log;

INSERT INTO
  public.admin_audit_log (project_id, actor_id, action, details, created_at)
VALUES
  (
    test_id ('project_a'),
    test_user_id ('account_admin_a'),
    'project.create',
    '{}',
    now() - interval '3 days'
  ),
  (
    test_id ('project_a'),
    test_user_id ('admin_a'),
    'project.open',
    '{"from": false, "to": true}',
    now() - interval '2 days'
  ),
  (
    test_id ('project_a'),
    test_user_id ('admin_a'),
    'project.open',
    '{"from": true, "to": false}',
    now() - interval '1 day'
  ),
  (
    test_id ('project_a'),
    test_user_id ('admin_a'),
    'project.open',
    '{"from": false, "to": true}',
    now()
  ),
  (
    test_id ('project_b'),
    NULL,
    'project.create',
    '{}',
    now() - interval '1 hour'
  );

CREATE FUNCTION pg_temp.news_as (p_user text, p_offset integer, p_limit integer) RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_page jsonb;
BEGIN
  PERFORM set_test_user('authenticated', test_user_id(p_user), test_user_grants(p_user));
  v_page := public.admin_project_news(p_offset, p_limit);
  PERFORM reset_role();
  RETURN concat(v_page ->> 'total', ': ', (
    SELECT string_agg(concat_ws(' ', r.item ->> 'kind', r.item ->> 'name', r.item ->> 'account_name', r.item ->> 'actor_email', r.item ->> 'actor_scope'), ', ' ORDER BY r.position)
    FROM jsonb_array_elements(v_page -> 'rows') WITH ORDINALITY AS r (item, position)
  ));
END;
$fn$;

SELECT
  is (
    pg_temp.news_as ('super_admin', 0, 20),
    '3: created Project B Account B, opened Renamed Account A admin_a@test.com, created Renamed Account A account_admin_a@test.com account',
    'ACCOUNT-USAGE: a global admin reads each project''s creation and first opening, newest first'
  );

SELECT
  is (
    pg_temp.news_as ('super_admin', 1, 1),
    '3: opened Renamed Account A admin_a@test.com',
    'ACCOUNT-USAGE: a page of the news keeps the total'
  );

SELECT
  is (
    pg_temp.news_as ('account_admin_a', 0, 20),
    '2: opened Renamed Account A admin_a@test.com, created Renamed Account A account_admin_a@test.com account',
    'ACCOUNT-USAGE: an account''s admin reads the news of that account alone'
  );

SELECT
  is (
    pg_temp.news_as ('admin_a', 0, 20),
    '0: ',
    'ACCOUNT-USAGE: a project admin reads none'
  );

-- The list of accounts shows each limit beside what is used of it.
CREATE FUNCTION pg_temp.account_a_row () RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_row jsonb;
BEGIN
  PERFORM set_test_user('authenticated', test_user_id('account_admin_a'), test_user_grants('account_admin_a'));
  v_row := public.admin_accounts() -> 'rows' -> 0;
  PERFORM reset_role();
  RETURN v_row;
END;
$fn$;

SELECT
  pg_temp.limit_a (3, 9000, 60);

SELECT
  ok (
    public.mail_allowance_take (test_id ('project_a'), 5, 100),
    'ACCOUNT-USAGE: five mails for the list below'
  );

SELECT
  ok (
    pg_temp.account_a_row () @> '{"max_archived_projects": 3, "max_storage_bytes": 9000, "stored_bytes": 800, "max_daily_mails": 60, "daily_mails": 5}'::jsonb,
    'ACCOUNT-USAGE: an account''s admin reads the limits and what is used of them'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
