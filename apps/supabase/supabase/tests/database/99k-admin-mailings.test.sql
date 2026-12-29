-- 99k-admin-mailings.test.sql: a mass mail from its draft to its last recipient
--
-- A draft names a group; `admin_mailing_audience` answers whom it reaches now; `admin_mailing_start` fixes those recipients within the project's daily limit and asks for a run; `mailing_claim` and `mailing_record` give each recipient at most one mail. `admin_announcement_start` makes and starts the one mailing that has no draft, to invited people alone. Every assertion's description begins with `MAILINGS: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, test_sqlstate_as, reset_role)
-- - 521-admin-mailing-rpcs.sql, 508-admin-contestant-service-rpcs.sql (admin_contestant_page, private.admin_contestant_matches)
BEGIN;

SET
  search_path = public,
  extensions;

SELECT
  plan (69);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

UPDATE public.app_settings
SET
  settings = '{"access": {"contestantEditing": "open"}, "contestantApp": {"servedEntityTypes": {"candidate": {"registrationModes": ["email", "code"]}}}}'
WHERE
  project_id = test_id ('project_a');

UPDATE public.projects
SET
  locales = ARRAY['en', 'fi'],
  default_locale = 'en'
WHERE
  id = test_id ('project_a');

UPDATE auth.users
SET
  raw_user_meta_data = '{"preferred_locale": "fi"}'
WHERE
  id = test_user_id ('candidate_a');

CREATE TEMP TABLE ids (name text PRIMARY KEY, id uuid);

GRANT ALL ON ids TO authenticated;

INSERT INTO
  ids
VALUES
  ('invited', gen_random_uuid()),
  ('placeholder', gen_random_uuid()),
  ('silent', gen_random_uuid());

CREATE FUNCTION pg_temp.id (p_name text) RETURNS uuid LANGUAGE sql AS $fn$
  SELECT COALESCE((SELECT i.id FROM pg_temp.ids i WHERE i.name = p_name), test_id(p_name));
$fn$;

CREATE FUNCTION pg_temp.audience (p_name text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT public.admin_mailing_audience(test_id('project_a'), pg_temp.id(p_name), NULL);
$fn$;

-- Starts the named mailing with the audience it has now, unless a digest is given.
CREATE FUNCTION pg_temp.start (
  p_name text,
  p_limit integer,
  p_digest text DEFAULT NULL,
  p_incomplete text[] DEFAULT '{}'
) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT public.admin_mailing_start(
    test_user_id('admin_a'), test_id('project_a'), pg_temp.id(p_name), NULL,
    COALESCE(p_digest, x.a ->> 'digest'), (x.a ->> 'updated_at')::timestamptz, p_incomplete, p_limit)
  FROM (SELECT pg_temp.audience(p_name) AS a) x;
$fn$;

CREATE FUNCTION pg_temp.status (p_name text) RETURNS text LANGUAGE sql AS $fn$
  SELECT m.status FROM private.mailings m WHERE m.id = pg_temp.id(p_name);
$fn$;

CREATE FUNCTION pg_temp.runs (p_name text) RETURNS bigint LANGUAGE sql AS $fn$
  SELECT count(*) FROM net.http_request_queue q
  WHERE q.url LIKE '%/functions/v1/mass-mail' AND convert_from(q.body, 'UTF8')::jsonb = jsonb_build_object('mailing_id', pg_temp.id(p_name));
$fn$;

INSERT INTO
  public.candidates (id, project_id, first_name, last_name)
VALUES
  (
    pg_temp.id ('invited'),
    test_id ('project_a'),
    'Inka',
    'Invited'
  ),
  (
    pg_temp.id ('placeholder'),
    test_id ('project_a'),
    'Pat',
    'Placeholder'
  ),
  (
    pg_temp.id ('silent'),
    test_id ('project_a'),
    'Sam',
    'Silent'
  );

UPDATE auth.users
SET
  email = 'x@bank-auth.placeholder'
WHERE
  id = test_user_id ('candidate_b');

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    test_user_id ('candidate_b'),
    'entity',
    'candidate',
    pg_temp.id ('placeholder'),
    'editor'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_grants_claim (test_user_id ('admin_a'))
  );

SELECT
  public.admin_create_invitation (
    'candidate',
    pg_temp.id ('invited'),
    'inka@example.com'
  );

-- Drafts
INSERT INTO
  ids
SELECT
  'everyone',
  public.admin_create_mailing (
    test_id ('project_a'),
    'candidate',
    NULL,
    NULL,
    '{}'
  );

INSERT INTO
  ids
SELECT
  'named',
  public.admin_create_mailing (
    test_id ('project_a'),
    'candidate',
    ARRAY[
      test_id ('candidate_a'),
      pg_temp.id ('invited'),
      pg_temp.id ('silent'),
      test_id ('candidate_b')
    ],
    NULL,
    NULL
  );

SELECT
  throws_ok (
    $$SELECT public.admin_create_mailing(test_id('project_a'), 'candidate', NULL, NULL, NULL)$$,
    '22023',
    NULL,
    'MAILINGS: a draft needs a group'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_create_mailing(test_id('project_a'), 'candidate', '{}', NULL, NULL)$$,
    '22023',
    NULL,
    'MAILINGS: a draft to nobody is refused'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_create_mailing(test_id('project_a'), 'candidate', ARRAY[gen_random_uuid()], NULL, '{}')$$,
    '22023',
    NULL,
    'MAILINGS: a draft names its group one way'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_create_mailing(test_id('project_a'), 'candidate', NULL, NULL, '{"unanswered": "some"}')$$,
    '22023',
    NULL,
    'MAILINGS: a malformed filter is refused'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_create_mailing(test_id('project_a'), 'candidate', NULL, NULL, '{"electionId": "x"}')$$,
    '22023',
    NULL,
    'MAILINGS: so is one the contestant list does not know'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_create_mailing(test_id('project_a'), 'faction', NULL, NULL, '{}')$$,
    '22023',
    NULL,
    'MAILINGS: only candidates and organizations are mailed'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_create_mailing(test_id('project_b'), 'candidate', NULL, NULL, '{}')$$,
    '42501',
    NULL,
    'MAILINGS: another project''s contestants are out of reach'
  );

SELECT
  ok (
    public.admin_save_mailing (
      test_id ('project_a'),
      pg_temp.id ('named'),
      '{"en": {"subject": "Hello", "body": "Hi {{candidate.first_name}}"}, "fi": {"subject": "Hei", "body": "Hei {{candidate.first_name}}"}}',
      (
        public.admin_get_mailing (test_id ('project_a'), pg_temp.id ('named')) ->> 'updated_at'
      )::timestamptz
    ) > now(),
    'MAILINGS: saving the texts answers a new version'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_save_mailing(test_id('project_a'), %L, '{}', %L)$$,
      pg_temp.id ('named'),
      now()
    ),
    'OV007',
    NULL,
    'MAILINGS: texts written over an older version are refused'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_save_mailing(test_id('project_a'), %L, '{"sv": {"subject": "", "body": ""}}', now())$$,
      pg_temp.id ('everyone')
    ),
    '22023',
    NULL,
    'MAILINGS: a language the project does not offer is refused'
  );

SELECT
  reset_role ();

UPDATE private.deployment_settings
SET
  supported_locales = '{en,fi}';

UPDATE public.projects
SET
  locales = NULL
WHERE
  id = test_id ('project_a');

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_grants_claim (test_user_id ('admin_a'))
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_save_mailing(test_id('project_a'), %L, '{"sv": {"subject": "", "body": ""}}', now())$$,
      pg_temp.id ('everyone')
    ),
    '22023',
    NULL,
    'MAILINGS: a project without a list of its own offers the deployment''s languages'
  );

SELECT
  reset_role ();

SELECT
  is (
    private.mailing_locale (test_id ('project_a'), 'sv'),
    'en',
    'MAILINGS: and a person whose language is not among them is written to in the project''s default'
  );

UPDATE public.projects
SET
  locales = '{en,fi}'
WHERE
  id = test_id ('project_a');

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_grants_claim (test_user_id ('admin_a'))
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_save_mailing(test_id('project_a'), %L, '{"en": {"subject": "a\r\nBcc: b", "body": ""}}', now())$$,
      pg_temp.id ('everyone')
    ),
    '22023',
    NULL,
    'MAILINGS: a line break in a subject is refused'
  );

SELECT
  is (
    public.admin_list_mailings (test_id ('project_a'), 50, 0) ->> 'total',
    '2',
    'MAILINGS: the project''s mailings are listed'
  );

SELECT
  is (
    public.admin_get_mailing (test_id ('project_a'), pg_temp.id ('named')) -> 'group',
    '{"ids": 4}'::jsonb,
    'MAILINGS: a named group is answered as its size'
  );

SELECT
  is (
    public.admin_get_mailing (test_id ('project_a'), pg_temp.id ('everyone')) -> 'group',
    '{"query": null, "filters": {}}'::jsonb,
    'MAILINGS: a search group is answered as its search'
  );

SELECT
  is (
    public.admin_get_mailing (test_id ('project_a'), gen_random_uuid()),
    NULL,
    'MAILINGS: an unknown mailing is null'
  );

SELECT
  throws_ok (
    $$SELECT * FROM private.mailings$$,
    '42501',
    NULL,
    'MAILINGS: the tables answer no signed-in user'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_mailing_audience(test_id('project_a'), %L, NULL)$$,
      pg_temp.id ('named')
    ),
    '42501',
    NULL,
    'MAILINGS: the audience, which holds addresses, is the service role''s alone'
  );

SELECT
  reset_role ();

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      format(
        'SELECT public.admin_get_mailing(%L, %L)',
        test_id ('project_a'),
        pg_temp.id ('named')
      )
    ),
    '42501',
    'MAILINGS: a contestant reads no mailing'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_b',
      format(
        'SELECT public.admin_stop_mailing(%L, %L)',
        test_id ('project_a'),
        pg_temp.id ('named')
      )
    ),
    '42501',
    'MAILINGS: another project''s administrator writes no mailing'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_b',
      format(
        'SELECT public.admin_delete_mailing(%L, %L)',
        test_id ('project_b'),
        pg_temp.id ('named')
      )
    ),
    'P0002',
    'MAILINGS: a mailing is found in its own project alone'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'public.admin_create_mailing(uuid, public.entity_type, uuid[], text, jsonb)',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'authenticated',
      'public.mailing_claim(uuid, integer)',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'authenticated',
      'public.mail_allowance_take(uuid, integer, integer, uuid)',
      'EXECUTE'
    ),
    'MAILINGS: anonymous callers write nothing and signed-in ones neither send nor count'
  );

-- Audience
SELECT
  is (
    (
      SELECT
        jsonb_object_agg(
          r ->> 'email',
          jsonb_build_array(r -> 'has_account', r -> 'preferred_locale')
        )
      FROM
        jsonb_array_elements(pg_temp.audience ('everyone') -> 'recipients') r
    ),
    '{"candidate_a@test.com": [true, "fi"], "candidate_a2@test.com": [true, "en"], "inka@example.com": [false, "en"]}'::jsonb,
    'MAILINGS: accounts and invited addresses are reached, a placeholder address is not'
  );

SELECT
  is (
    (pg_temp.audience ('everyone')) - 'recipients' - 'digest' - 'updated_at' - 'templates',
    '{"entity_type": "candidate", "default_locale": "en", "locales": ["en", "fi"], "contestants": 5, "unreached": 2}'::jsonb,
    'MAILINGS: contestants with no address to mail are counted'
  );

SELECT
  is (
    (pg_temp.audience ('named') ->> 'contestants')::integer,
    3,
    'MAILINGS: another project''s contestant is left out of a named group'
  );

SELECT
  is (
    (
      SELECT
        r -> 'variables'
      FROM
        jsonb_array_elements(pg_temp.audience ('named') -> 'recipients') r
      WHERE
        r ->> 'email' = 'candidate_a@test.com'
    ),
    '{"candidate.first_name": "Alice", "candidate.last_name": "Alpha", "organization.name": {"en": "Org A"}, "nomination.election.name": {"en": "Election A"}, "nomination.constituency.name": {"en": "Constituency A"}}'::jsonb,
    'MAILINGS: a nominated candidate has every variable'
  );

SELECT
  is (
    (
      SELECT
        r -> 'variables'
      FROM
        jsonb_array_elements(pg_temp.audience ('named') -> 'recipients') r
      WHERE
        r ->> 'email' = 'inka@example.com'
    ),
    '{"candidate.first_name": "Inka", "candidate.last_name": "Invited"}'::jsonb,
    'MAILINGS: a candidate with no nomination has their names alone'
  );

UPDATE public.nominations
SET
  parent_nomination_id = test_id ('nomination_faction_a')
WHERE
  id = test_id ('nomination_cand_a');

SELECT
  is (
    (
      SELECT
        v.variables -> 'organization.name'
      FROM
        private.mailing_variables (
          test_id ('project_a'),
          'candidate',
          ARRAY[test_id ('candidate_a')]
        ) v
    ),
    '{"en": "Org A"}'::jsonb,
    'MAILINGS: a faction''s candidate has the faction''s organization'
  );

SELECT
  is (
    (
      SELECT
        array_agg(
          m.id
          ORDER BY
            m.id
        )
      FROM
        private.admin_contestant_matches (
          test_id ('project_a'),
          'candidate',
          NULL,
          '{}',
          NULL,
          NULL
        ) m
    ),
    (
      SELECT
        array_agg(
          c.id
          ORDER BY
            c.id
        )
      FROM
        public.candidates c
      WHERE
        c.project_id = test_id ('project_a')
    ),
    'MAILINGS: a search with no query and no filter finds every contestant'
  );

SELECT
  is (
    jsonb_array_length(
      public.admin_contestant_page (
        test_id ('project_a'),
        'candidate',
        NULL,
        '{}',
        0,
        0,
        NULL,
        NULL
      ) -> 'rows'
    ),
    1,
    'MAILINGS: a page holds one contestant at the least'
  );

-- A candidate of two elections, and a party of two constituencies of one election.
INSERT INTO
  ids
VALUES
  ('later_election', gen_random_uuid()),
  ('other_constituency', gen_random_uuid());

INSERT INTO
  public.elections (id, project_id, name, sort_order)
VALUES
  (
    pg_temp.id ('later_election'),
    test_id ('project_a'),
    '{"en": "Later election"}',
    99
  );

UPDATE public.elections
SET
  sort_order = 1
WHERE
  id = test_id ('election_a');

INSERT INTO
  public.election_constituency_groups (election_id, constituency_group_id)
VALUES
  (
    pg_temp.id ('later_election'),
    test_id ('constituency_group_a')
  );

INSERT INTO
  public.constituencies (id, project_id, name)
VALUES
  (
    pg_temp.id ('other_constituency'),
    test_id ('project_a'),
    '{"en": "Other constituency"}'
  );

INSERT INTO
  public.constituency_group_constituencies (constituency_group_id, constituency_id)
VALUES
  (
    test_id ('constituency_group_a'),
    pg_temp.id ('other_constituency')
  );

INSERT INTO
  public.nominations (
    project_id,
    candidate_id,
    organization_id,
    election_id,
    constituency_id,
    election_round
  )
VALUES
  (
    test_id ('project_a'),
    test_id ('candidate_a'),
    NULL,
    pg_temp.id ('later_election'),
    test_id ('constituency_a'),
    1
  ),
  (
    test_id ('project_a'),
    NULL,
    test_id ('org_a'),
    test_id ('election_a'),
    pg_temp.id ('other_constituency'),
    1
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(
          v.variables -> 'nomination.election.name' ->> 'en'
          ORDER BY
            f.n
        )
      FROM
        (
          VALUES
            (1, NULL),
            (
              2,
              jsonb_build_object('election_id', pg_temp.id ('later_election'))
            ),
            (
              3,
              jsonb_build_object(
                'election_id',
                pg_temp.id ('later_election'),
                'organization_id',
                test_id ('org_a')
              )
            )
        ) AS f (n, filters)
        CROSS JOIN LATERAL private.mailing_variables (
          test_id ('project_a'),
          'candidate',
          ARRAY[test_id ('candidate_a')],
          f.filters
        ) v
    ),
    '["Election A", "Later election", "Election A"]'::jsonb,
    'MAILINGS: a mail names the nomination that all the group''s filters found, else the first'
  );

SELECT
  is (
    (
      SELECT
        v.variables -> 'nomination.constituency.name' ->> 'en'
      FROM
        private.mailing_variables (
          test_id ('project_a'),
          'organization',
          ARRAY[test_id ('org_a')],
          jsonb_build_object(
            'constituency_id',
            pg_temp.id ('other_constituency')
          )
        ) v
    ),
    'Other constituency',
    'MAILINGS: and a party the constituency it was found by'
  );

-- Start
SELECT
  is (
    pg_temp.start ('named', 1),
    '{"refused": "limit"}'::jsonb,
    'MAILINGS: a mailing over the daily limit is refused'
  );

SELECT
  is (
    pg_temp.start ('named', 100, 'other'),
    '{"refused": "changed"}'::jsonb,
    'MAILINGS: a group that changed since the preview is refused'
  );

SELECT
  is (
    pg_temp.start (
      'named',
      100,
      NULL,
      (
        SELECT
          array_agg(r ->> 'key')
        FROM
          jsonb_array_elements(pg_temp.audience ('named') -> 'recipients') r
      )
    ),
    '{"refused": "empty"}'::jsonb,
    'MAILINGS: a mailing nobody can be sent is refused'
  );

SELECT
  is (
    (
      SELECT
        jsonb_build_array(
          pg_temp.status ('named'),
          count(*),
          pg_temp.runs ('named'),
          public.mail_allowance_left (test_id ('project_a'), 10)
        )
      FROM
        private.mailing_recipients
    ),
    '["draft", 0, 0, 10]'::jsonb,
    'MAILINGS: a refused start leaves nothing behind'
  );

UPDATE public.projects
SET
  status = 'suspended'
WHERE
  id = test_id ('project_a');

SELECT
  is (
    jsonb_build_array(
      pg_temp.start ('named', 10),
      pg_temp.status ('named'),
      public.mail_allowance_left (test_id ('project_a'), 10)
    ),
    '[{"refused": "inactive"}, "draft", 10]'::jsonb,
    'MAILINGS: a suspended project starts no mailing'
  );

UPDATE public.projects
SET
  status = 'active'
WHERE
  id = test_id ('project_a');

SELECT
  is (
    pg_temp.start ('named', 10),
    '{"recipients": 2}'::jsonb,
    'MAILINGS: a start answers how many are sent to'
  );

SELECT
  is (
    jsonb_build_array(
      pg_temp.status ('named'),
      pg_temp.runs ('named'),
      public.mail_allowance_left (test_id ('project_a'), 10)
    ),
    '["sending", 1, 8]'::jsonb,
    'MAILINGS: a start asks for one run and counts against the limit'
  );

SELECT
  is (
    public.admin_mailing_start (
      test_user_id ('admin_a'),
      test_id ('project_a'),
      pg_temp.id ('named'),
      NULL,
      '',
      (
        SELECT
          m.updated_at
        FROM
          private.mailings m
        WHERE
          m.id = pg_temp.id ('named')
      ),
      '{}',
      10
    ),
    '{"refused": "changed"}'::jsonb,
    'MAILINGS: a mailing is started once'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'SELECT public.admin_delete_mailing(%L, %L)',
        test_id ('project_a'),
        pg_temp.id ('named')
      )
    ),
    'OV007',
    'MAILINGS: a started mailing is not deleted'
  );

-- Batches
UPDATE public.projects
SET
  status = 'suspended'
WHERE
  id = test_id ('project_a');

SELECT
  is (
    public.mailing_claim (pg_temp.id ('named'), 25),
    NULL,
    'MAILINGS: nobody is claimed while the project is suspended'
  );

UPDATE public.projects
SET
  status = 'active'
WHERE
  id = test_id ('project_a');

SELECT
  is (
    pg_temp.status ('named'),
    'sending',
    'MAILINGS: a mailing of a suspended project is left to be continued'
  );

CREATE TEMP TABLE batch AS
SELECT
  public.mailing_claim (pg_temp.id ('named'), 1) AS answer;

SELECT
  is (
    (
      SELECT
        jsonb_array_length(answer -> 'recipients')
      FROM
        batch
    ),
    1,
    'MAILINGS: a run claims a batch'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'mail.send'
        AND l.actor_id = test_user_id ('admin_a')
        AND l.fields = '{}'
        AND l.details = '{}'
    ),
    1::bigint,
    'MAILINGS: a claimed recipient''s contestant gets an audit row that holds no address'
  );

SELECT
  public.mailing_record (
    pg_temp.id ('named'),
    (
      SELECT
        jsonb_build_array(
          jsonb_build_object(
            'key',
            answer #>> '{recipients,0,key}',
            'status',
            'failed',
            'code',
            '550'
          )
        )
      FROM
        batch
    ),
    true
  );

SELECT
  is (
    pg_temp.runs ('named'),
    2::bigint,
    'MAILINGS: a recorded batch asks for the next run while recipients wait'
  );

SELECT
  isnt (
    (
      SELECT
        answer #>> '{recipients,0,key}'
      FROM
        batch
    ),
    public.mailing_claim (pg_temp.id ('named'), 25) #>> '{recipients,0,key}',
    'MAILINGS: the next run claims others'
  );

SELECT
  is (
    public.mailing_claim (pg_temp.id ('named'), 25),
    NULL,
    'MAILINGS: nobody is claimed twice'
  );

SELECT
  is (
    pg_temp.status ('named'),
    'sending',
    'MAILINGS: a mailing is under way while a batch is out'
  );

UPDATE private.mailing_recipients
SET
  claimed_at = now() - interval '6 minutes'
WHERE
  status = 'sending';

SELECT
  is (
    public.mailing_claim (pg_temp.id ('named'), 25),
    NULL,
    'MAILINGS: a recipient whose run ended without a report is not claimed again'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_grants_claim (test_user_id ('admin_a'))
  );

SELECT
  is (
    (
      SELECT
        jsonb_build_array(
          m -> 'status',
          m -> 'counts',
          jsonb_array_length(m -> 'problems'),
          position('@' IN (m -> 'problems')::text)
        )
      FROM
        (
          SELECT
            public.admin_get_mailing (test_id ('project_a'), pg_temp.id ('named')) AS m
        ) x
    ),
    '["sent", {"failed": 1, "unknown": 1}, 2, 0]'::jsonb,
    'MAILINGS: a finished mailing reports who was not sent it, with no address'
  );

SELECT
  reset_role ();

-- Stopping, going on and a changed address
SELECT
  pg_temp.start ('everyone', 100);

DELETE FROM public.grants
WHERE
  target_id = test_id ('candidate_a2');

-- The changed address is in the first batch, whatever order the start gave.
UPDATE private.mailing_recipients
SET
  position = -1
WHERE
  mailing_id = pg_temp.id ('everyone')
  AND entity_id = test_id ('candidate_a2');

CREATE TEMP TABLE changed_batch AS
SELECT
  public.mailing_claim (pg_temp.id ('everyone'), 2) AS answer;

SELECT
  is (
    (
      SELECT
        jsonb_build_array(
          jsonb_array_length(b.answer -> 'recipients'),
          (
            SELECT
              r.status
            FROM
              private.mailing_recipients r
            WHERE
              r.mailing_id = pg_temp.id ('everyone')
              AND r.entity_id = test_id ('candidate_a2')
          )
        )
      FROM
        changed_batch b
    ),
    '[1, "gone"]'::jsonb,
    'MAILINGS: a claimed address that is no longer the contestant''s is not mailed'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_grants_claim (test_user_id ('admin_a'))
  );

SELECT
  public.admin_continue_mailing (test_id ('project_a'), pg_temp.id ('everyone'));

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.runs ('everyone'),
    1::bigint,
    'MAILINGS: a mailing that moves is not given a second run'
  );

UPDATE private.mailings
SET
  active_at = now() - interval '6 minutes'
WHERE
  id = pg_temp.id ('everyone');

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_grants_claim (test_user_id ('admin_a'))
  );

SELECT
  ok (
    (
      public.admin_get_mailing (test_id ('project_a'), pg_temp.id ('everyone')) ->> 'stalled'
    )::boolean,
    'MAILINGS: a mailing that has not moved for five minutes is stalled'
  );

SELECT
  public.admin_continue_mailing (test_id ('project_a'), pg_temp.id ('everyone'));

SELECT
  public.admin_stop_mailing (test_id ('project_a'), pg_temp.id ('everyone'));

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.runs ('everyone'),
    2::bigint,
    'MAILINGS: a stalled mailing is given a run'
  );

SELECT
  is (
    public.mailing_claim (pg_temp.id ('everyone'), 25),
    NULL,
    'MAILINGS: a stopped mailing sends no more'
  );

SELECT
  is (
    public.mail_allowance_left (test_id ('project_a'), 10),
    6,
    'MAILINGS: the mails a stop leaves unsent are given back'
  );

-- Announcement
INSERT INTO
  ids
VALUES
  ('announced', gen_random_uuid());

CREATE FUNCTION pg_temp.announce (p_limit integer, VARIADIC p_ids uuid[]) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT public.admin_announcement_start(test_user_id('admin_a'), test_id('project_a'), pg_temp.id('announced'), 'candidate', p_ids, p_limit);
$fn$;

SELECT
  public.admin_create_invitation ('candidate', pg_temp.id ('silent'), v.email)
FROM
  (
    VALUES
      ('inka@example.com'),
      ('second@example.com')
  ) AS v (email);

SELECT
  is (
    pg_temp.announce (100, test_id ('candidate_a')),
    '{"refused": "empty"}'::jsonb,
    'MAILINGS: an announcement to people with accounts reaches nobody'
  );

SELECT
  is (
    pg_temp.announce (5, pg_temp.id ('invited'), pg_temp.id ('silent')),
    '{"refused": "limit"}'::jsonb,
    'MAILINGS: an announcement over the daily limit is refused'
  );

SELECT
  is (
    pg_temp.status ('announced'),
    NULL,
    'MAILINGS: a refused announcement leaves nothing behind'
  );

SELECT
  is (
    pg_temp.announce (
      10,
      test_id ('candidate_a'),
      pg_temp.id ('invited'),
      pg_temp.id ('silent')
    ),
    '{"recipients": 2}'::jsonb,
    'MAILINGS: an announcement goes to each invited address once, and to no account'
  );

SELECT
  is (
    jsonb_build_array(
      pg_temp.announce (10, pg_temp.id ('invited'), pg_temp.id ('silent')),
      pg_temp.runs ('announced'),
      public.mail_allowance_left (test_id ('project_a'), 10)
    ),
    '[{"recipients": 2}, 1, 4]'::jsonb,
    'MAILINGS: a repeated request is answered and starts nothing'
  );

SELECT
  is (
    public.admin_announcement_start (
      test_user_id ('admin_b'),
      test_id ('project_b'),
      pg_temp.id ('announced'),
      'candidate',
      ARRAY[test_id ('candidate_b')],
      10
    ),
    '{"refused": "changed"}'::jsonb,
    'MAILINGS: another project''s announcement is not answered'
  );

SELECT
  is (
    (
      SELECT
        jsonb_build_array(m ->> 'kind', m ->> 'status', m -> 'subject')
      FROM
        jsonb_array_elements(
          public.admin_list_mailings (test_id ('project_a'), 50, 0) -> 'rows'
        ) m
      WHERE
        m ->> 'id' = pg_temp.id ('announced')::text
    ),
    '["announcement", "sending", {}]'::jsonb,
    'MAILINGS: an announcement is listed as one'
  );

UPDATE public.invitations
SET
  email = 'moved@example.com'
WHERE
  email = 'second@example.com';

SELECT
  is (
    (
      SELECT
        jsonb_build_array(c.answer ->> 'kind', jsonb_agg(r ->> 'email'))
      FROM
        (
          SELECT
            public.mailing_claim (pg_temp.id ('announced'), 25) AS answer
        ) c
        CROSS JOIN LATERAL jsonb_array_elements(c.answer -> 'recipients') r
      GROUP BY
        c.answer
    ),
    '["announcement", ["inka@example.com"]]'::jsonb,
    'MAILINGS: an announcement is mailed to the addresses still invited'
  );

SELECT
  is (
    (
      SELECT
        array_agg(
          l.entity_id
          ORDER BY
            l.entity_id
        )
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'invitation.announce'
        AND l.actor_id = test_user_id ('admin_a')
        AND l.fields = '{}'
        AND l.details = '{}'
    ),
    (
      SELECT
        array_agg(
          i.id
          ORDER BY
            i.id
        )
      FROM
        ids i
      WHERE
        i.name IN ('invited', 'silent')
    ),
    'MAILINGS: every contestant an announced address is invited to edit gets an audit row that holds no address'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.mailing_recipients r
      WHERE
        r::text LIKE '%@%'
    ),
    0::bigint,
    'MAILINGS: the recipients are stored as hashes'
  );

SELECT
  throws_ok (
    format(
      'UPDATE private.mailings SET status = ''draft'' WHERE id = %L',
      pg_temp.id ('announced')
    ),
    '23514',
    NULL,
    'MAILINGS: an announcement is never a draft'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
