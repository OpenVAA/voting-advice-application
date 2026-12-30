-- 99l-official-list.test.sql: an official nomination list, from a bank sign-in's identifiers to the nominations written
--
-- `identity_identifiers_store` keeps an identity's identifiers where no API role reads them; `admin_match_identifiers` answers whom a list's values name and records whom it named; `admin_official_list_data` answers what a list is compared with; `admin_apply_official_list` writes a batch of choices, all or nothing. Every assertion's description begins with `OFFICIAL-LIST: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, test_sqlstate_as, reset_role)
-- - 506-invitation-rpcs.sql, 508-admin-contestant-service-rpcs.sql, 522-official-list-rpcs.sql
BEGIN;

SET
  search_path = public,
  extensions;

SELECT
  plan (61);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

CREATE TEMP TABLE ids (name text PRIMARY KEY, id uuid);

GRANT ALL ON ids TO authenticated,
service_role;

INSERT INTO
  ids
SELECT
  n,
  gen_random_uuid()
FROM
  unnest(
    ARRAY[
      'second',
      'party',
      'dora',
      'eino',
      'waiting',
      'dora_nomination',
      'party_nomination',
      'waiting_nomination'
    ]
  ) AS n;

CREATE FUNCTION pg_temp.id (p_name text) RETURNS uuid LANGUAGE sql AS $fn$
  SELECT COALESCE((SELECT i.id FROM pg_temp.ids i WHERE i.name = p_name), test_id(p_name));
$fn$;

CREATE FUNCTION pg_temp.be (p_user text) RETURNS void LANGUAGE sql AS $fn$
  SELECT set_test_user('authenticated', test_user_id(p_user), test_user_grants(p_user));
$fn$;

CREATE FUNCTION pg_temp.version (p_nomination text) RETURNS text LANGUAGE sql AS $fn$
  SELECT to_jsonb(n.updated_at) #>> '{}' FROM public.nominations n WHERE n.id = pg_temp.id(p_nomination);
$fn$;

CREATE FUNCTION pg_temp.apply (VARIADIC p_changes jsonb[]) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT public.admin_apply_official_list(test_id('project_a'), to_jsonb(p_changes));
$fn$;

CREATE FUNCTION pg_temp.nomination (
  p_constituency text,
  p_party text,
  p_symbol text DEFAULT NULL
) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_build_object(
    'election_id', test_id('election_a'), 'constituency_id', pg_temp.id(p_constituency), 'election_symbol', p_symbol,
    'parent', CASE WHEN p_party IS NULL THEN '{"kind": "none"}'::jsonb
      ELSE jsonb_build_object('kind', 'entity', 'entity_type', 'organization', 'entity_id', pg_temp.id(p_party)) END);
$fn$;

CREATE FUNCTION pg_temp.change (p_action text, p_nomination text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_build_object('action', p_action, 'id', pg_temp.id(p_nomination), 'version', pg_temp.version(p_nomination));
$fn$;

INSERT INTO
  public.constituencies (id, project_id, name)
VALUES
  (
    pg_temp.id ('second'),
    test_id ('project_a'),
    '{"en":"Second"}'
  );

INSERT INTO
  public.constituency_group_constituencies (constituency_group_id, constituency_id)
VALUES
  (
    test_id ('constituency_group_a'),
    pg_temp.id ('second')
  );

INSERT INTO
  public.organizations (id, project_id, name)
VALUES
  (
    pg_temp.id ('party'),
    test_id ('project_a'),
    '{"en":"New party"}'
  );

INSERT INTO
  public.candidates (
    id,
    project_id,
    first_name,
    last_name,
    external_id
  )
VALUES
  (
    pg_temp.id ('dora'),
    test_id ('project_a'),
    'Dora',
    'Delta',
    'd-1'
  ),
  (
    pg_temp.id ('eino'),
    test_id ('project_a'),
    'Eino',
    'Echo',
    'e-1'
  ),
  (
    pg_temp.id ('waiting'),
    test_id ('project_a'),
    'Wade',
    'Waiting',
    'w-1'
  );

INSERT INTO
  public.nominations (
    id,
    project_id,
    organization_id,
    election_id,
    constituency_id,
    election_round
  )
VALUES
  (
    pg_temp.id ('party_nomination'),
    test_id ('project_a'),
    pg_temp.id ('party'),
    test_id ('election_a'),
    pg_temp.id ('second'),
    1
  );

INSERT INTO
  public.nominations (
    id,
    project_id,
    candidate_id,
    election_id,
    constituency_id,
    election_round,
    parent_nomination_id,
    election_symbol,
    custom_data
  )
VALUES
  (
    pg_temp.id ('dora_nomination'),
    test_id ('project_a'),
    pg_temp.id ('dora'),
    test_id ('election_a'),
    pg_temp.id ('second'),
    1,
    pg_temp.id ('party_nomination'),
    '12',
    NULL
  ),
  (
    pg_temp.id ('waiting_nomination'),
    test_id ('project_a'),
    pg_temp.id ('waiting'),
    test_id ('election_a'),
    pg_temp.id ('second'),
    1,
    NULL,
    NULL,
    '{"requestedParentOrganization": "Someone"}'
  );

-- =====================================================================
-- THE IDENTIFIERS
-- =====================================================================
UPDATE auth.users
SET
  raw_app_meta_data = jsonb_build_object(
    'identity_provider',
    'idura-ftn',
    'identity_match_prop',
    'sub',
    'identity_match_value',
    'sub-' || id
  )
WHERE
  id IN (
    test_user_id ('candidate_a'),
    test_user_id ('candidate_a2')
  );

SELECT
  is (
    private.identifier_key (' 150190–999x '),
    '150190999X',
    'OFFICIAL-LIST: spaces, any dash and case are notation'
  );

SELECT
  is (
    private.identifier_key ('1990-01-15'),
    '19900115',
    'OFFICIAL-LIST: a birth date is compared by its digits'
  );

SELECT
  is (
    private.identifier_key (' - '),
    NULL,
    'OFFICIAL-LIST: a value of notation alone matches nothing'
  );

SELECT
  lives_ok (
    $$SELECT public.identity_identifiers_store (test_user_id ('candidate_a'), 'sub-' || test_user_id ('candidate_a'), '{"other": "150190-999X", "birth_date": "1990-01-15"}')$$,
    'OFFICIAL-LIST: a sign-in keeps another identifier and the birth date'
  );

SELECT
  lives_ok (
    $$SELECT public.identity_identifiers_store (test_user_id ('candidate_a'), 'sub-' || test_user_id ('candidate_a'), '{"identity_code": "150190-999X"}')$$,
    'OFFICIAL-LIST: a sign-in that gives a personal identity code is accepted'
  );

SELECT
  is (
    (
      SELECT
        count(*)::int
      FROM
        private.identity_identifiers
      WHERE
        kind = 'identity_code'
    ),
    0,
    'OFFICIAL-LIST: and the identity code is not kept'
  );

SELECT
  throws_ok (
    $$INSERT INTO private.identity_identifiers (user_id, kind, value) VALUES (test_user_id ('candidate_a'), 'identity_code', '150190-999X')$$,
    '23514',
    NULL,
    'OFFICIAL-LIST: the table refuses a personal identity code'
  );

SELECT
  lives_ok (
    $$SELECT public.identity_identifiers_store (test_user_id ('candidate_a2'), 'sub-' || test_user_id ('candidate_a2'), '{"birth_date": "1990-01-15"}')$$,
    'OFFICIAL-LIST: a sign-in keeps what the provider gave'
  );

SELECT
  lives_ok (
    $$SELECT public.identity_identifiers_store (test_user_id ('candidate_a'), 'sub-' || test_user_id ('candidate_a'), '{"birth_date": "1990-01-15"}')$$,
    'OFFICIAL-LIST: a later sign-in stores the same again'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.identity_identifiers
    ),
    3::bigint,
    'OFFICIAL-LIST: a kind left out keeps its value and none is stored twice'
  );

SELECT
  throws_ok (
    $$SELECT public.identity_identifiers_store (test_user_id ('candidate_a'), 'sub-other', '{"birth_date": "1980-01-15"}')$$,
    '42501',
    NULL,
    'OFFICIAL-LIST: an account is given no other identity''s identifiers'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.identity_identifiers_store (test_user_id ('candidate_a'), 'sub-' || test_user_id ('candidate_a'), %L)$$,
      x.value
    ),
    '22023',
    'identity_identifiers_store: the identifiers have the wrong shape',
    'OFFICIAL-LIST: refused, with no value in the message: ' || x.value
  )
FROM
  (
    VALUES
      ('[]'),
      ('{"name": "150190-999X"}'),
      ('{"birth_date": 1990}'),
      ('{"birth_date": ""}')
  ) AS x (value);

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        unnest(ARRAY['anon', 'authenticated', 'service_role']) AS r (name),
        unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']) AS p (name)
      WHERE
        has_table_privilege(r.name, 'private.identity_identifiers', p.name)
    ),
    0::bigint,
    'OFFICIAL-LIST: no API role holds a privilege on the identifiers'
  );

SELECT
  is (
    (
      SELECT
        u.raw_app_meta_data::text || u.raw_user_meta_data::text
      FROM
        auth.users u
      WHERE
        u.id = test_user_id ('candidate_a')
    ) ~ '1990|999X',
    false,
    'OFFICIAL-LIST: neither is in the metadata an access token carries'
  );

SELECT
  is (
    public.admin_identifier_reveal (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a'),
      test_user_id ('candidate_a'),
      test_user_id ('admin_a')
    ) -> 'personal_identifiers',
    '{"other": "150190-999X", "birth_date": "1990-01-15"}'::jsonb,
    'OFFICIAL-LIST: the look-up of one account answers its identifiers'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'identifier.reveal'
        AND l.entity_id = test_id ('candidate_a')
        AND to_jsonb(l)::text !~ '1990-01|999X'
    ),
    1::bigint,
    'OFFICIAL-LIST: the look-up is recorded without a value'
  );

-- =====================================================================
-- MATCHING
-- =====================================================================
SELECT
  pg_temp.be ('admin_a');

SELECT
  is (
    public.admin_match_identifiers (
      test_id ('project_a'),
      'other',
      ARRAY['010101-0000', '150190 999x', '']
    ),
    jsonb_build_object(
      'matches',
      jsonb_build_array(
        jsonb_build_object(
          'index',
          1,
          'ids',
          jsonb_build_array(test_id ('candidate_a'))
        )
      ),
      'unidentified',
      jsonb_build_array(
        test_id ('candidate_a2'),
        pg_temp.id ('dora'),
        pg_temp.id ('eino'),
        pg_temp.id ('waiting')
      )
    ),
    'OFFICIAL-LIST: an identity code names its candidate, and those without one are listed'
  );

SELECT
  is (
    public.admin_match_identifiers (
      test_id ('project_a'),
      'birth_date',
      ARRAY['1990-01-15']
    ) -> 'matches' -> 0 -> 'ids',
    jsonb_build_array(test_id ('candidate_a'), test_id ('candidate_a2')),
    'OFFICIAL-LIST: a shared birth date names both candidates'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_match_identifiers (test_id ('project_a'), 'name', ARRAY['x'])$$,
    '22023',
    NULL,
    'OFFICIAL-LIST: another kind is refused'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_match_identifiers (test_id ('project_a'), 'identity_code', ARRAY['150190-999X'])$$,
    '22023',
    NULL,
    'OFFICIAL-LIST: a list is not matched by personal identity codes'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_match_identifiers (test_id ('project_a'), 'other', array_fill('x'::text, ARRAY[5001]))$$,
    '22023',
    NULL,
    'OFFICIAL-LIST: more than 5000 values are refused'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        jsonb_agg(
          l.details || jsonb_build_object(
            'candidates',
            (
              SELECT
                jsonb_agg(
                  c.id
                  ORDER BY
                    c.id
                )
              FROM
                jsonb_array_elements(l.details -> 'candidates') AS c (id)
            )
          )
          ORDER BY
            l.details ->> 'kind' DESC
        )
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'nominations.compare'
        AND l.entity_id IS NULL
        AND l.actor_id = test_user_id ('admin_a')
    ),
    jsonb_build_array(
      jsonb_build_object(
        'kind',
        'other',
        'values',
        3,
        'matched',
        1,
        'candidates',
        jsonb_build_array(test_id ('candidate_a'))
      ),
      jsonb_build_object(
        'kind',
        'birth_date',
        'values',
        1,
        'matched',
        1,
        'candidates',
        (
          SELECT
            jsonb_agg(
              c.id
              ORDER BY
                to_jsonb(c.id)
            )
          FROM
            unnest(
              ARRAY[test_id ('candidate_a'), test_id ('candidate_a2')]
            ) AS c (id)
        )
      )
    ),
    'OFFICIAL-LIST: each comparison is recorded with its counts and the candidates it named, and no value'
  );

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    test_user_id ('candidate_a'),
    'entity',
    'candidate',
    pg_temp.id ('eino'),
    'editor'
  );

SELECT
  pg_temp.be ('admin_a');

SELECT
  is (
    jsonb_array_length(
      public.admin_match_identifiers (
        test_id ('project_a'),
        'other',
        ARRAY['150190-999X']
      ) -> 'matches' -> 0 -> 'ids'
    ),
    2,
    'OFFICIAL-LIST: an account that edits two candidates stands for both'
  );

-- An account that also administers the project is privileged.
SELECT
  reset_role ();

INSERT INTO
  public.grants (user_id, scope, target_id, role)
VALUES
  (
    test_user_id ('candidate_a'),
    'project',
    test_id ('project_a'),
    'admin'
  );

SELECT
  pg_temp.be ('admin_a');

SELECT
  is (
    public.admin_match_identifiers (
      test_id ('project_a'),
      'other',
      ARRAY['150190-999X']
    ) -> 'matches',
    '[]'::jsonb,
    'OFFICIAL-LIST: a privileged account is not matched for the candidates it edits'
  );

SELECT
  reset_role ();

INSERT INTO
  private.identity_registrations (user_id, project_id, entity_type, entity_id)
VALUES
  (
    test_user_id ('candidate_a'),
    test_id ('project_a'),
    'candidate',
    test_id ('candidate_a')
  );

SELECT
  pg_temp.be ('admin_a');

SELECT
  is (
    public.admin_match_identifiers (
      test_id ('project_a'),
      'other',
      ARRAY['150190-999X']
    ) -> 'matches' -> 0 -> 'ids',
    jsonb_build_array(test_id ('candidate_a')),
    'OFFICIAL-LIST: but is for the candidate its identity registered'
  );

SELECT
  reset_role ();

DELETE FROM public.grants
WHERE
  user_id = test_user_id ('candidate_a')
  AND scope = 'project';

SELECT
  pg_temp.be ('admin_a');

SELECT
  is (
    public.admin_match_identifiers (
      test_id ('project_a'),
      'other',
      ARRAY['150190-999X']
    ) -> 'matches' -> 0 -> 'ids',
    jsonb_build_array(test_id ('candidate_a')),
    'OFFICIAL-LIST: unless its identity registered one of them'
  );

SELECT
  reset_role ();

DELETE FROM public.grants
WHERE
  target_id = pg_temp.id ('eino');

-- =====================================================================
-- AGE ON ELECTION DAY
-- =====================================================================
UPDATE public.elections
SET
  election_date = '2027-01-15'
WHERE
  id = test_id ('election_a');

SELECT
  pg_temp.be ('admin_a');

SELECT
  is (
    public.admin_match_identifiers (
      test_id ('project_a'),
      'birth_date',
      ARRAY['36', '37', ' 37 '],
      test_id ('election_a')
    ) -> 'matches',
    jsonb_build_array(
      jsonb_build_object(
        'index',
        1,
        'ids',
        jsonb_build_array(test_id ('candidate_a'), test_id ('candidate_a2'))
      ),
      jsonb_build_object(
        'index',
        2,
        'ids',
        jsonb_build_array(test_id ('candidate_a'), test_id ('candidate_a2'))
      )
    ),
    'OFFICIAL-LIST: an age names the candidates of that age on their birthday'
  );

SELECT
  reset_role ();

UPDATE public.elections
SET
  election_date = '2027-01-14'
WHERE
  id = test_id ('election_a');

SELECT
  pg_temp.be ('admin_a');

SELECT
  is (
    public.admin_match_identifiers (
      test_id ('project_a'),
      'birth_date',
      ARRAY['36', '37', '1990-01-15'],
      test_id ('election_a')
    ) -> 'matches',
    jsonb_build_array(
      jsonb_build_object(
        'index',
        0,
        'ids',
        jsonb_build_array(test_id ('candidate_a'), test_id ('candidate_a2'))
      ),
      jsonb_build_object(
        'index',
        2,
        'ids',
        jsonb_build_array(test_id ('candidate_a'), test_id ('candidate_a2'))
      )
    ),
    'OFFICIAL-LIST: and one year less the day before, beside a birth date in the same list'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_match_identifiers (test_id ('project_a'), 'birth_date', ARRAY['36'])$$,
    '22023',
    NULL,
    'OFFICIAL-LIST: an age without an election is refused'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_match_identifiers (test_id ('project_a'), 'birth_date', ARRAY['36'], test_id ('election_b'))$$,
    '22023',
    NULL,
    'OFFICIAL-LIST: and with an election of another project'
  );

SELECT
  reset_role ();

UPDATE public.elections
SET
  election_date = NULL
WHERE
  id = test_id ('election_a');

SELECT
  pg_temp.be ('admin_a');

SELECT
  throws_ok (
    $$SELECT public.admin_match_identifiers (test_id ('project_a'), 'birth_date', ARRAY['36'], test_id ('election_a'))$$,
    '22023',
    NULL,
    'OFFICIAL-LIST: and with an election that has no date'
  );

SELECT
  is (
    private.birth_date_of ('19900231'),
    NULL,
    'OFFICIAL-LIST: a stored birth date of a day there is not has no age'
  );

SELECT
  reset_role ();

-- =====================================================================
-- WHO MAY
-- =====================================================================
SELECT
  is (
    test_sqlstate_as (u.name, s.sql),
    '42501',
    format(
      'OFFICIAL-LIST: %s is refused %s',
      u.name,
      split_part(split_part(s.sql, '.', 2), ' ', 1)
    )
  )
FROM
  unnest(ARRAY['anon', 'candidate_a', 'admin_b']) AS u (name),
  (
    VALUES
      (
        $$SELECT public.admin_official_list_data ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$
      ),
      (
        $$SELECT public.admin_match_identifiers ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'birth_date', '{}')$$
      ),
      (
        $$SELECT public.admin_apply_official_list ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]')$$
      )
  ) AS s (sql);

-- =====================================================================
-- THE DATA A LIST IS COMPARED WITH
-- =====================================================================
SELECT
  pg_temp.be ('admin_a');

CREATE TEMP TABLE data AS
SELECT
  public.admin_official_list_data (test_id ('project_a')) AS d;

SELECT
  is (
    (
      SELECT
        jsonb_build_array(
          jsonb_array_length(d -> 'constituencies'),
          jsonb_array_length(d -> 'organizations'),
          jsonb_array_length(d -> 'candidates'),
          jsonb_array_length(d -> 'nominations')
        )
      FROM
        data
    ),
    '[2, 2, 5, 3]'::jsonb,
    'OFFICIAL-LIST: the election''s constituencies and the project''s parties, candidates and candidate nominations are answered'
  );

SELECT
  is (
    (
      SELECT
        jsonb_object_agg(
          c.last_name,
          jsonb_build_array(
            n ->> 'organization_id' IS NOT NULL,
            n -> 'confirmed',
            n -> 'public',
            n -> 'waiting'
          )
        )
      FROM
        data,
        jsonb_array_elements(d -> 'nominations') AS n
        JOIN public.candidates c ON c.id = (n ->> 'candidate_id')::uuid
    ),
    '{"Alpha": [true, true, true, false], "Delta": [true, false, false, false], "Waiting": [false, false, false, true]}'::jsonb,
    'OFFICIAL-LIST: each nomination has its party, and tells whether voters could see it and whether it waits for a party'
  );

-- The party of a confirmed candidate, itself waiting for its alliance.
SELECT
  reset_role ();

UPDATE public.nominations
SET
  confirmed = false,
  custom_data = '{"requestedParentOrganization": "An alliance"}'
WHERE
  organization_id = test_id ('org_a');

SELECT
  pg_temp.be ('admin_a');

SELECT
  is (
    (
      SELECT
        jsonb_build_array(n -> 'confirmed', n -> 'public', n -> 'waiting')
      FROM
        jsonb_array_elements(
          public.admin_official_list_data (test_id ('project_a')) -> 'nominations'
        ) AS n
      WHERE
        n ->> 'candidate_id' = test_id ('candidate_a')::text
    ),
    '[false, false, true]'::jsonb,
    'OFFICIAL-LIST: a nomination whose party begins to wait for its own parent is no longer confirmed'
  );

SELECT
  reset_role ();

UPDATE public.nominations
SET
  confirmed = true,
  custom_data = NULL
WHERE
  organization_id = test_id ('org_a');

SELECT
  pg_temp.be ('admin_a');

SELECT
  is (
    public.admin_official_list_data (test_id ('project_a'), test_id ('election_b')),
    NULL,
    'OFFICIAL-LIST: an election of another project answers null'
  );

-- =====================================================================
-- WRITING
-- =====================================================================
SELECT
  is (
    pg_temp.apply (
      pg_temp.change ('confirm', 'dora_nomination'),
      pg_temp.change ('confirm', 'dora_nomination') || '{"version": "2000-01-01T00:00:00Z"}'
    ),
    '{"refused": {"index": 1, "code": "OV007"}}'::jsonb,
    'OFFICIAL-LIST: a nomination written since it was read refuses the batch and names the change'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.nominations n
      WHERE
        n.id = pg_temp.id ('dora_nomination')
        AND n.confirmed
    ),
    0::bigint,
    'OFFICIAL-LIST: and the change before it is undone'
  );

SELECT
  is (
    pg_temp.apply (pg_temp.change ('confirm', 'waiting_nomination')) -> 'refused' ->> 'index',
    '0',
    'OFFICIAL-LIST: a nomination that waits for a party cannot be confirmed'
  );

SELECT
  is (
    pg_temp.apply (pg_temp.change ('unconfirm', 'nomination_org_a')),
    '{"refused": {"index": 0, "code": "P0002"}}'::jsonb,
    'OFFICIAL-LIST: a party''s nomination is not a candidate''s'
  );

SELECT
  is (
    (
      SELECT
        jsonb_set(
          x,
          '{created}',
          to_jsonb(jsonb_array_length(x -> 'created'))
        )
      FROM
        pg_temp.apply (
          pg_temp.change ('confirm', 'dora_nomination'),
          jsonb_build_object(
            'action',
            'add',
            'entity_id',
            test_id ('candidate_a2'),
            'nomination',
            pg_temp.nomination ('constituency_a', 'org_a', '7')
          ),
          pg_temp.change ('correct', 'nomination_cand_a') || jsonb_build_object(
            'entity_id',
            test_id ('candidate_a'),
            'nomination',
            pg_temp.nomination ('second', 'party', '9')
          ),
          jsonb_build_object(
            'action',
            'create',
            'values',
            '{"first_name": "Uma", "last_name": "Unknown"}'::jsonb,
            'nomination',
            pg_temp.nomination ('second', 'party')
          )
        ) AS x
    ),
    '{"written": 4, "created": 1}'::jsonb,
    'OFFICIAL-LIST: a batch confirms, adds, corrects and creates'
  );

SELECT
  is (
    (
      SELECT
        jsonb_object_agg(
          c.last_name,
          jsonb_build_array(
            c.confirmed,
            n.confirmed,
            n.election_symbol,
            p.organization_id = pg_temp.id ('party'),
            p.confirmed
          )
        )
      FROM
        public.nominations n
        JOIN public.candidates c ON c.id = n.candidate_id
        JOIN public.nominations p ON p.id = n.parent_nomination_id
      WHERE
        n.project_id = test_id ('project_a')
    ),
    '{"Delta": [true, true, "12", true, true], "Charlie": [true, true, "7", false, true], "Alpha": [true, true, "9", true, true], "Unknown": [false, false, null, true, true]}'::jsonb,
    'OFFICIAL-LIST: the candidates and what they stand under are confirmed, and a created candidate is not'
  );

SELECT
  is (
    (
      SELECT
        o.confirmed
      FROM
        public.organizations o
      WHERE
        o.id = pg_temp.id ('party')
    ),
    true,
    'OFFICIAL-LIST: the party of a confirmed nomination is confirmed'
  );

SELECT
  is (
    pg_temp.apply (pg_temp.change ('unconfirm', 'dora_nomination')),
    '{"written": 1, "created": []}'::jsonb,
    'OFFICIAL-LIST: a nomination the list does not have can be unconfirmed'
  );

SELECT
  throws_ok (
    format(
      'SELECT public.admin_apply_official_list (test_id (''project_a''), %L)',
      x.value
    ),
    '22023',
    NULL,
    'OFFICIAL-LIST: refused: ' || x.value
  )
FROM
  (
    VALUES
      ('[]'),
      ('[{"action": "delete"}]'),
      ('[{"action": "confirm", "id": "x"}]')
  ) AS x (value);

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        jsonb_object_agg(x.action, x.n)
      FROM
        (
          SELECT
            l.action,
            count(*) AS n
          FROM
            public.admin_audit_log l
          WHERE
            l.entity_id = pg_temp.id ('dora')
          GROUP BY
            l.action
        ) x
    ),
    '{"nomination.confirm": 1, "entity.confirm": 1, "nomination.unconfirm": 1}'::jsonb,
    'OFFICIAL-LIST: each write is recorded once, and an undone one is not'
  );

DELETE FROM auth.users
WHERE
  id = test_user_id ('candidate_a');

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.identity_identifiers
      WHERE
        user_id = test_user_id ('candidate_a')
    ),
    0::bigint,
    'OFFICIAL-LIST: the identifiers go with the account'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
