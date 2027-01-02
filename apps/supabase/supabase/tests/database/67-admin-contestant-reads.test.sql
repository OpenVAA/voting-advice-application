-- 67-admin-contestant-reads.test.sql: the service-role reads, link requests and address checks of the admin contestant pages
--
-- `admin_contestant_page` searches names, real addresses, masked identifiers, external ids and election symbols, never party or constituency names, placeholder addresses or unmasked identifiers, filters by account state, confirmation, election and constituency, and pages at most 50 rows, ordering organizations by their name in the asked locale, else the project's default locale, else any name they hold. `admin_contestant_ids` answers the ids of every match of the same search and filters. Neither finds a test contestant. `admin_contestant_account` summarises an entity's accounts, invitations and history, an open invitation the project does not honour (its registration mode off, or the Contestant App closed) reading `suspended`, for which `admin_link_request` refuses a link. `admin_identifier_reveal`, `admin_link_request` and `admin_address_change_check` refuse a privileged account, and the link request shares the contestant's own link throttle and refuses an invitation addressed to a privileged account before it takes a slot. Only the service role executes the seven functions. Every assertion's description begins with `ADMIN-READS: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 506-invitation-rpcs.sql (recovery_link_request, private.access_throttle, private.email_link_slot_key, private.email_hash, private.invitation_mode_allowed)
-- - 507-admin-contestant-rpcs.sql (public.admin_audit_log through private.audit_record_as)
-- - 508-admin-contestant-service-rpcs.sql (the seven functions under test)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (128);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- Project A serves candidates and allows them to register with email and with a code, so its candidate invitations are honoured until the SUSPENDED section switches a mode off.
UPDATE app_settings
SET
  settings = settings || '{"contestantApp": {"servedEntityTypes": {"candidate": {"registrationModes": ["email", "code"]}}}}'::jsonb
WHERE
  project_id = test_id ('project_a');

CREATE TEMP TABLE ids (k text PRIMARY KEY, v uuid NOT NULL);

INSERT INTO
  ids (k, v)
VALUES
  (
    'election_a2',
    '67676767-0000-0000-0000-000000000001'
  ),
  ('cg_a2', '67676767-0000-0000-0000-000000000002'),
  (
    'constituency_a2',
    '67676767-0000-0000-0000-000000000003'
  ),
  ('party', '67676767-0000-0000-0000-000000000004'),
  (
    'nom_party',
    '67676767-0000-0000-0000-000000000005'
  ),
  ('cand_d', '67676767-0000-0000-0000-000000000010'),
  (
    'cand_idp',
    '67676767-0000-0000-0000-000000000011'
  ),
  (
    'cand_inv',
    '67676767-0000-0000-0000-000000000012'
  ),
  (
    'cand_none',
    '67676767-0000-0000-0000-000000000013'
  ),
  (
    'cand_pct',
    '67676767-0000-0000-0000-000000000014'
  ),
  (
    'cand_priv',
    '67676767-0000-0000-0000-000000000015'
  ),
  (
    'cand_inv2',
    '67676767-0000-0000-0000-000000000016'
  ),
  ('user_d', '67676767-0000-0000-0000-000000000020'),
  (
    'user_idp',
    '67676767-0000-0000-0000-000000000021'
  ),
  (
    'user_org2',
    '67676767-0000-0000-0000-000000000022'
  ),
  (
    'inv_open',
    '67676767-0000-0000-0000-000000000030'
  ),
  (
    'inv_expired',
    '67676767-0000-0000-0000-000000000031'
  ),
  (
    'inv_code',
    '67676767-0000-0000-0000-000000000032'
  ),
  (
    'inv_existing',
    '67676767-0000-0000-0000-000000000033'
  ),
  (
    'inv_claimed',
    '67676767-0000-0000-0000-000000000034'
  ),
  (
    'inv_privileged',
    '67676767-0000-0000-0000-000000000035'
  ),
  (
    'cand_susp',
    '67676767-0000-0000-0000-000000000017'
  ),
  (
    'inv_susp_email',
    '67676767-0000-0000-0000-000000000036'
  ),
  (
    'inv_susp_code',
    '67676767-0000-0000-0000-000000000037'
  ),
  (
    'org_default',
    '67676767-0000-0000-0000-000000000040'
  ),
  (
    'org_third',
    '67676767-0000-0000-0000-000000000041'
  ),
  (
    'org_both',
    '67676767-0000-0000-0000-000000000042'
  );

GRANT
SELECT
  ON ids TO service_role,
  anon,
  authenticated;

CREATE FUNCTION pg_temp.tid (p_key text) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT v FROM ids WHERE k = p_key;
$$;

-- A second election of project A, with its own constituency and a party whose name and constituency name are distinctive.
INSERT INTO
  elections (id, project_id, name, sort_order)
VALUES
  (
    pg_temp.tid ('election_a2'),
    test_id ('project_a'),
    '{"en":"Election Two"}',
    2
  );

INSERT INTO
  constituency_groups (id, project_id, name)
VALUES
  (
    pg_temp.tid ('cg_a2'),
    test_id ('project_a'),
    '{"en":"CG Two"}'
  );

INSERT INTO
  constituencies (id, project_id, name)
VALUES
  (
    pg_temp.tid ('constituency_a2'),
    test_id ('project_a'),
    '{"en":"Quokkaland"}'
  );

INSERT INTO
  constituency_group_constituencies (constituency_group_id, constituency_id)
VALUES
  (
    pg_temp.tid ('cg_a2'),
    pg_temp.tid ('constituency_a2')
  );

INSERT INTO
  election_constituency_groups (election_id, constituency_group_id)
VALUES
  (
    pg_temp.tid ('election_a2'),
    pg_temp.tid ('cg_a2')
  );

INSERT INTO
  organizations (id, project_id, name, confirmed)
VALUES
  (
    pg_temp.tid ('party'),
    test_id ('project_a'),
    '{"en":"Xylophone Party"}',
    true
  );

-- Accounts: a contestant with a real address, a stored locale and no password; an identity-provider account with a placeholder address; a second editor of org_a.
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
    pg_temp.tid ('user_d'),
    '00000000-0000-0000-0000-000000000000',
    'dz.support@example.org',
    '',
    'authenticated',
    'authenticated',
    now(),
    '{"preferred_locale":"fi"}',
    '{}',
    now(),
    now()
  ),
  (
    pg_temp.tid ('user_idp'),
    '00000000-0000-0000-0000-000000000000',
    '010190-123X@bank-auth.placeholder',
    '',
    'authenticated',
    'authenticated',
    now(),
    '{}',
    '{"identity_provider":"idura-ftn","identity_match_prop":"sub","identity_match_value":"010190-123X"}',
    now(),
    now()
  ),
  (
    pg_temp.tid ('user_org2'),
    '00000000-0000-0000-0000-000000000000',
    'second.org@example.org',
    crypt ('testpass', gen_salt ('bf')),
    'authenticated',
    'authenticated',
    now(),
    '{}',
    '{}',
    now(),
    now()
  );

INSERT INTO
  candidates (
    id,
    project_id,
    first_name,
    last_name,
    short_name,
    external_id
  )
VALUES
  (
    pg_temp.tid ('cand_d'),
    test_id ('project_a'),
    'Dorothea',
    'Zwicky',
    '{"en":"Dotty","fi":"Dottie"}',
    'EXT-RZO-77'
  ),
  (
    pg_temp.tid ('cand_idp'),
    test_id ('project_a'),
    'Ilmari',
    'Pankki',
    NULL,
    'EXT-1'
  ),
  (
    pg_temp.tid ('cand_inv'),
    test_id ('project_a'),
    'Ines',
    'Invited',
    NULL,
    'EXT-2'
  ),
  (
    pg_temp.tid ('cand_none'),
    test_id ('project_a'),
    'Nina',
    'Nobody',
    NULL,
    'EXT-3'
  ),
  (
    pg_temp.tid ('cand_pct'),
    test_id ('project_a'),
    'Per%cy',
    'Mar_o',
    NULL,
    'EXT-4'
  ),
  (
    pg_temp.tid ('cand_priv'),
    test_id ('project_a'),
    'Priscilla',
    'Priv',
    NULL,
    'EXT-5'
  ),
  (
    pg_temp.tid ('cand_inv2'),
    test_id ('project_a'),
    'Ivo',
    'Invitedtwo',
    NULL,
    'EXT-6'
  );

-- Editor grants. admin_a, a project admin, also edits cand_priv, which makes that account privileged. org_a's second editor is granted after the first.
INSERT INTO
  public.grants (
    user_id,
    scope,
    target_type,
    target_id,
    role,
    created_at
  )
VALUES
  (
    pg_temp.tid ('user_d'),
    'entity',
    'candidate',
    pg_temp.tid ('cand_d'),
    'editor',
    now()
  ),
  (
    pg_temp.tid ('user_idp'),
    'entity',
    'candidate',
    pg_temp.tid ('cand_idp'),
    'editor',
    now()
  ),
  (
    test_user_id ('admin_a'),
    'entity',
    'candidate',
    pg_temp.tid ('cand_priv'),
    'editor',
    now()
  ),
  (
    pg_temp.tid ('user_org2'),
    'entity',
    'organization',
    test_id ('org_a'),
    'editor',
    now() + interval '1 second'
  );

UPDATE organizations
SET
  image = '{"path": "reads/organizations/org-a/logo.png"}'::jsonb
WHERE
  id = test_id ('org_a');

-- cand_d is nominated in both elections: under org_a with symbol 801, and under the Xylophone Party in Quokkaland with symbol 4-17, which no generated external id can hold.
INSERT INTO
  nominations (
    id,
    project_id,
    organization_id,
    election_id,
    constituency_id,
    election_round,
    confirmed
  )
VALUES
  (
    pg_temp.tid ('nom_party'),
    test_id ('project_a'),
    pg_temp.tid ('party'),
    pg_temp.tid ('election_a2'),
    pg_temp.tid ('constituency_a2'),
    1,
    true
  );

INSERT INTO
  nominations (
    project_id,
    candidate_id,
    election_id,
    constituency_id,
    election_round,
    parent_nomination_id,
    election_symbol,
    confirmed
  )
VALUES
  (
    test_id ('project_a'),
    pg_temp.tid ('cand_d'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    test_id ('nomination_org_a'),
    '801',
    false
  ),
  (
    test_id ('project_a'),
    pg_temp.tid ('cand_d'),
    pg_temp.tid ('election_a2'),
    pg_temp.tid ('constituency_a2'),
    1,
    pg_temp.tid ('nom_party'),
    '4-17',
    true
  );

-- Invitations: on cand_inv an open one, an expired one, a code and one to the address of a non-privileged existing account; on cand_none a claimed one; on cand_inv2 one to a project admin's address.
INSERT INTO
  public.invitations (
    id,
    project_id,
    scope,
    target_type,
    target_id,
    role,
    email,
    expires_at,
    claimed_at
  )
VALUES
  (
    pg_temp.tid ('inv_open'),
    test_id ('project_a'),
    'entity',
    'candidate',
    pg_temp.tid ('cand_inv'),
    'editor',
    'invitee@example.org',
    NULL,
    NULL
  ),
  (
    pg_temp.tid ('inv_expired'),
    test_id ('project_a'),
    'entity',
    'candidate',
    pg_temp.tid ('cand_inv'),
    'editor',
    'expired@example.org',
    now() - interval '1 day',
    NULL
  ),
  (
    pg_temp.tid ('inv_existing'),
    test_id ('project_a'),
    'entity',
    'candidate',
    pg_temp.tid ('cand_inv'),
    'editor',
    'candidate_a2@test.com',
    NULL,
    NULL
  ),
  (
    pg_temp.tid ('inv_claimed'),
    test_id ('project_a'),
    'entity',
    'candidate',
    pg_temp.tid ('cand_none'),
    'editor',
    'gone@example.org',
    NULL,
    now()
  ),
  (
    pg_temp.tid ('inv_privileged'),
    test_id ('project_a'),
    'entity',
    'candidate',
    pg_temp.tid ('cand_inv2'),
    'editor',
    'admin_a@test.com',
    NULL,
    NULL
  );

INSERT INTO
  public.invitations (
    id,
    project_id,
    scope,
    target_type,
    target_id,
    role
  )
VALUES
  (
    pg_temp.tid ('inv_code'),
    test_id ('project_a'),
    'entity',
    'candidate',
    pg_temp.tid ('cand_inv'),
    'editor'
  );

CREATE FUNCTION pg_temp.page (
  p_entity_type public.entity_type,
  p_query text,
  p_filters jsonb,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.admin_contestant_page(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', p_entity_type, p_query, p_filters, p_limit, p_offset, NULL, 'en'
  );
$$;

CREATE FUNCTION pg_temp.page_ids (p_page jsonb) RETURNS text LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(r ->> 'id', ',' ORDER BY r ->> 'id'), '')
  FROM jsonb_array_elements(p_page -> 'rows') r;
$$;

CREATE FUNCTION pg_temp.row_of (p_page jsonb, p_id uuid) RETURNS jsonb LANGUAGE sql AS $$
  SELECT r FROM jsonb_array_elements(p_page -> 'rows') r WHERE r ->> 'id' = p_id::text;
$$;

GRANT
EXECUTE ON FUNCTION pg_temp.page (public.entity_type, text, jsonb, integer, integer),
pg_temp.page_ids (jsonb),
pg_temp.row_of (jsonb, uuid),
pg_temp.tid (text) TO service_role;

SELECT
  set_config('role', 'service_role', true);

-- =====================================================================
-- PAGE: search
-- =====================================================================
SELECT
  is (
    pg_temp.page_ids (pg_temp.page ('candidate', 'dorothea', NULL)),
    pg_temp.tid ('cand_d')::text,
    'ADMIN-READS: a search by first name finds the candidate'
  );

SELECT
  is (
    pg_temp.page_ids (pg_temp.page ('candidate', 'ZWICK', NULL)),
    pg_temp.tid ('cand_d')::text,
    'ADMIN-READS: a search by last name finds the candidate, whatever the case'
  );

SELECT
  is (
    pg_temp.page_ids (pg_temp.page ('candidate', 'dottie', NULL)),
    pg_temp.tid ('cand_d')::text,
    'ADMIN-READS: a search by a localized short name finds the candidate'
  );

SELECT
  is (
    pg_temp.page_ids (
      pg_temp.page ('candidate', '  dz.support@example ', NULL)
    ),
    pg_temp.tid ('cand_d')::text,
    'ADMIN-READS: a search by a real address finds the candidate'
  );

SELECT
  is (
    pg_temp.page_ids (pg_temp.page ('candidate', '010190-***X', NULL)),
    pg_temp.tid ('cand_idp')::text,
    'ADMIN-READS: a search by the masked identifier finds the identity-provider candidate'
  );

SELECT
  is (
    pg_temp.page_ids (pg_temp.page ('candidate', 'ext-rzo-77', NULL)),
    pg_temp.tid ('cand_d')::text,
    'ADMIN-READS: a search by external id finds the candidate'
  );

SELECT
  is (
    pg_temp.page_ids (pg_temp.page ('candidate', '4-17', NULL)),
    pg_temp.tid ('cand_d')::text,
    'ADMIN-READS: a search by an election symbol finds the candidate'
  );

SELECT
  is (
    (
      pg_temp.page ('candidate', 'Xylophone', NULL) ->> 'total'
    )::integer,
    0,
    'ADMIN-READS: a search by the parent party''s name finds nothing'
  );

SELECT
  is (
    (
      pg_temp.page ('candidate', 'Quokkaland', NULL) ->> 'total'
    )::integer,
    0,
    'ADMIN-READS: a search by the constituency''s name finds nothing'
  );

SELECT
  is (
    (
      pg_temp.page (
        'candidate',
        '010190-123X@bank-auth.placeholder',
        NULL
      ) ->> 'total'
    )::integer,
    0,
    'ADMIN-READS: a search by the placeholder address finds nothing'
  );

SELECT
  is (
    (
      pg_temp.page ('candidate', 'bank-auth.placeholder', NULL) ->> 'total'
    )::integer,
    0,
    'ADMIN-READS: a search by the placeholder domain finds nothing'
  );

SELECT
  is (
    (
      pg_temp.page ('candidate', '010190-123X', NULL) ->> 'total'
    )::integer,
    0,
    'ADMIN-READS: a search by the unmasked identifier finds nothing'
  );

SELECT
  is (
    pg_temp.page_ids (pg_temp.page ('candidate', '%', NULL)),
    pg_temp.tid ('cand_pct')::text,
    'ADMIN-READS: a `%` in the query matches only a literal `%`'
  );

SELECT
  is (
    pg_temp.page_ids (pg_temp.page ('candidate', 'r_o', NULL)),
    pg_temp.tid ('cand_pct')::text,
    'ADMIN-READS: a `_` in the query matches only a literal `_`, not the `RZO` of an external id'
  );

SELECT
  is (
    pg_temp.page_ids (
      pg_temp.page ('organization', 'second.org@', NULL)
    ),
    test_id ('org_a')::text,
    'ADMIN-READS: a search by an organization''s second account''s address finds the organization'
  );

-- =====================================================================
-- PAGE: rows, account state and filters
-- =====================================================================
SELECT
  is (
    (
      pg_temp.page ('candidate', NULL, NULL) ->> 'total'
    )::integer,
    9,
    'ADMIN-READS: the unfiltered total counts the project''s nine candidates'
  );

SELECT
  is (
    pg_temp.row_of (
      pg_temp.page ('candidate', NULL, NULL),
      pg_temp.tid ('cand_idp')
    ) ->> 'account_state',
    'identity-provider',
    'ADMIN-READS: an identity provider''s account gives the state identity-provider'
  );

SELECT
  is (
    pg_temp.row_of (
      pg_temp.page ('candidate', NULL, NULL),
      pg_temp.tid ('cand_idp')
    ) -> 'accounts' -> 0 ->> 'email',
    NULL,
    'ADMIN-READS: the identity-provider row shows no address for the placeholder'
  );

SELECT
  is (
    pg_temp.row_of (
      pg_temp.page ('candidate', NULL, NULL),
      pg_temp.tid ('cand_idp')
    ) -> 'accounts' -> 0 ->> 'masked_identifier',
    '010190-***X',
    'ADMIN-READS: the identity-provider row shows the masked identifier'
  );

SELECT
  is (
    pg_temp.row_of (
      pg_temp.page ('candidate', NULL, NULL),
      pg_temp.tid ('cand_d')
    ) ->> 'account_state',
    'email',
    'ADMIN-READS: an account made by address gives the state email'
  );

SELECT
  is (
    pg_temp.row_of (
      pg_temp.page ('candidate', NULL, NULL),
      pg_temp.tid ('cand_inv')
    ) ->> 'account_state',
    'invited',
    'ADMIN-READS: no account and an unclaimed invitation give the state invited'
  );

SELECT
  is (
    pg_temp.row_of (
      pg_temp.page ('candidate', NULL, NULL),
      pg_temp.tid ('cand_none')
    ) ->> 'account_state',
    'none',
    'ADMIN-READS: no account and only a claimed invitation give the state none'
  );

SELECT
  is (
    jsonb_array_length(
      pg_temp.row_of (
        pg_temp.page ('candidate', NULL, NULL),
        pg_temp.tid ('cand_d')
      ) -> 'nominations'
    ),
    2,
    'ADMIN-READS: an unfiltered row lists its nominations in every election'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          n ->> 'election_symbol' || '/' || (n -> 'parent_name' ->> 'en') || '/' || (n -> 'constituency_name' ->> 'en'),
          ','
          ORDER BY
            n ->> 'election_symbol'
        )
      FROM
        jsonb_array_elements(
          pg_temp.row_of (
            pg_temp.page ('candidate', NULL, NULL),
            pg_temp.tid ('cand_d')
          ) -> 'nominations'
        ) n
    ),
    '4-17/Xylophone Party/Quokkaland,801/Org A/Constituency A',
    'ADMIN-READS: each nomination carries its symbol, its parent''s name and its constituency''s name'
  );

SELECT
  is (
    pg_temp.page_ids (
      pg_temp.page (
        'candidate',
        NULL,
        '{"account_state":"identity-provider"}'
      )
    ),
    pg_temp.tid ('cand_idp')::text,
    'ADMIN-READS: the identity-provider filter narrows to that row'
  );

SELECT
  is (
    (
      pg_temp.page ('candidate', NULL, '{"account_state":"invited"}') ->> 'total'
    )::integer,
    2,
    'ADMIN-READS: the invited filter narrows the total'
  );

SELECT
  is (
    (
      pg_temp.page ('candidate', NULL, '{"account_state":"none"}') ->> 'total'
    )::integer,
    2,
    'ADMIN-READS: the none filter narrows the total'
  );

SELECT
  is (
    (
      pg_temp.page ('candidate', NULL, '{"account_state":"email"}') ->> 'total'
    )::integer,
    4,
    'ADMIN-READS: the email filter narrows the total'
  );

SELECT
  is (
    (
      pg_temp.page ('candidate', NULL, '{"confirmed":true}') ->> 'total'
    )::integer,
    2,
    'ADMIN-READS: the confirmed filter narrows the total'
  );

SELECT
  is (
    (
      pg_temp.page ('candidate', NULL, '{"confirmed":false}') ->> 'total'
    )::integer,
    7,
    'ADMIN-READS: the unconfirmed filter narrows the total'
  );

SELECT
  is (
    pg_temp.page_ids (
      pg_temp.page (
        'candidate',
        NULL,
        jsonb_build_object('election_id', pg_temp.tid ('election_a2'))
      )
    ),
    pg_temp.tid ('cand_d')::text,
    'ADMIN-READS: the election filter keeps the rows nominated in it'
  );

SELECT
  is (
    pg_temp.row_of (
      pg_temp.page (
        'candidate',
        NULL,
        jsonb_build_object('election_id', pg_temp.tid ('election_a2'))
      ),
      pg_temp.tid ('cand_d')
    ) -> 'nominations',
    jsonb_build_array(
      jsonb_build_object(
        'election_id',
        pg_temp.tid ('election_a2'),
        'election_symbol',
        '4-17',
        'parent_name',
        '{"en":"Xylophone Party"}'::jsonb,
        'constituency_name',
        '{"en":"Quokkaland"}'::jsonb,
        'confirmed',
        true
      )
    ),
    'ADMIN-READS: with an election filter a row lists only that election''s nominations'
  );

SELECT
  is (
    (
      pg_temp.page (
        'candidate',
        NULL,
        jsonb_build_object('constituency_id', test_id ('constituency_a'))
      ) ->> 'total'
    )::integer,
    2,
    'ADMIN-READS: the constituency filter keeps the rows nominated in it'
  );

SELECT
  is (
    (
      pg_temp.page (
        'candidate',
        NULL,
        jsonb_build_object(
          'constituency_id',
          test_id ('constituency_a'),
          'election_id',
          pg_temp.tid ('election_a2')
        )
      ) ->> 'total'
    )::integer,
    0,
    'ADMIN-READS: with both set, the constituency must be nominated within the election'
  );

SELECT
  is (
    (
      pg_temp.page (
        'candidate',
        '801',
        jsonb_build_object('election_id', pg_temp.tid ('election_a2'))
      ) ->> 'total'
    )::integer,
    0,
    'ADMIN-READS: with an election filter the symbols of other elections are not searched'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.page ('candidate', NULL, '{"account_state":"banned"}')$$,
    '22023',
    NULL,
    'ADMIN-READS: an unknown account-state filter raises 22023'
  );

SELECT
  throws_like (
    $$SELECT pg_temp.page ('candidate', NULL, '{"has_photo":null}')$$,
    '%has_photo%',
    'ADMIN-READS: a filter the list does not know is refused by its name, even when it is null'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.page ('alliance', NULL, NULL)$$,
    '22023',
    NULL,
    'ADMIN-READS: an entity type other than candidate or organization raises 22023'
  );

-- =====================================================================
-- PAGE: organizations, paging, elections and constituencies
-- =====================================================================
SELECT
  is (
    pg_temp.row_of (
      pg_temp.page ('organization', NULL, NULL),
      test_id ('org_a')
    ) ->> 'account_count',
    '2',
    'ADMIN-READS: an organization with two accounts counts both'
  );

SELECT
  is (
    pg_temp.row_of (
      pg_temp.page ('organization', NULL, NULL),
      test_id ('org_a')
    ) -> 'accounts' -> 0 ->> 'email',
    'organization_a@test.com',
    'ADMIN-READS: the organization row shows the first account''s address first'
  );

SELECT
  is (
    pg_temp.page ('organization', NULL, NULL) -> 'rows' -> 0 -> 'name' ->> 'en',
    'Org A',
    'ADMIN-READS: organizations are ordered by their name in the locale'
  );

SELECT
  is (
    pg_temp.row_of (
      pg_temp.page ('organization', NULL, NULL),
      test_id ('org_a')
    ) -> 'image' ->> 'path',
    'reads/organizations/org-a/logo.png',
    'ADMIN-READS: a row carries its stored image'
  );

SELECT
  is (
    pg_temp.page ('candidate', NULL, NULL, 1, 0) -> 'rows' -> 0 -> 'image',
    'null'::jsonb,
    'ADMIN-READS: a row without an image carries null'
  );

SELECT
  reset_role ();

-- Three organizations named after Xylophone Party in every locale, none of them in fi: one only in the default locale en, one only in sv, and one in da and en, whose da name is its first key and sorts first.
INSERT INTO
  organizations (id, project_id, name)
VALUES
  (
    pg_temp.tid ('org_default'),
    test_id ('project_a'),
    '{"en":"Ypsilon Default"}'
  ),
  (
    pg_temp.tid ('org_third'),
    test_id ('project_a'),
    '{"sv":"Yttrium Svensk"}'
  ),
  (
    pg_temp.tid ('org_both'),
    test_id ('project_a'),
    '{"da":"Aardvark Dansk","en":"Zulu Default"}'
  );

SELECT
  set_config('role', 'service_role', true);

SELECT
  is (
    (
      SELECT
        string_agg(
          CASE r ->> 'id'
            WHEN pg_temp.tid ('org_default')::text THEN 'default'
            WHEN pg_temp.tid ('org_third')::text THEN 'third'
            WHEN pg_temp.tid ('org_both')::text THEN 'both'
          END,
          ','
          ORDER BY
            x.ord
        )
      FROM
        jsonb_array_elements(
          public.admin_contestant_page (
            test_id ('project_a'),
            'organization',
            NULL,
            NULL,
            50,
            0,
            NULL,
            'fi'
          ) -> 'rows'
        ) WITH ORDINALITY AS x (r, ord)
      WHERE
        r ->> 'id' IN (
          pg_temp.tid ('org_default')::text,
          pg_temp.tid ('org_third')::text,
          pg_temp.tid ('org_both')::text
        )
    ),
    'default,third,both',
    'ADMIN-READS: an organization without a name in the locale sorts by its default-locale name before any other name it holds'
  );

SELECT
  is (
    pg_temp.page ('candidate', NULL, NULL, 1, 0) -> 'rows' -> 0 ->> 'id',
    test_id ('candidate_a')::text,
    'ADMIN-READS: candidates are ordered by last name, Alpha first'
  );

SELECT
  is (
    pg_temp.page ('candidate', NULL, NULL, 5, 8) -> 'rows',
    jsonb_build_array(
      pg_temp.row_of (
        pg_temp.page ('candidate', NULL, NULL),
        pg_temp.tid ('cand_d')
      )
    ),
    'ADMIN-READS: the ninth row, Zwicky, is the last page alone'
  );

SELECT
  is (
    (
      pg_temp.page ('candidate', NULL, NULL, 2, 2) ->> 'total'
    )::integer,
    9,
    'ADMIN-READS: a page past the first still reports the whole total'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        jsonb_array_elements(
          pg_temp.page ('candidate', NULL, NULL, 4, 0) -> 'rows'
        ) a
        JOIN jsonb_array_elements(
          pg_temp.page ('candidate', NULL, NULL, 4, 4) -> 'rows'
        ) b ON a ->> 'id' = b ->> 'id'
    ),
    0,
    'ADMIN-READS: consecutive pages share no row'
  );

SELECT
  is (
    jsonb_array_length(
      pg_temp.page ('candidate', NULL, NULL, 50, 50) -> 'rows'
    ),
    0,
    'ADMIN-READS: a page past the end is empty'
  );

SELECT
  is (
    (
      SELECT
        string_agg(e -> 'name' ->> 'en', ',')
      FROM
        jsonb_array_elements(
          pg_temp.page ('candidate', NULL, NULL) -> 'elections'
        ) e
    ),
    'Election Two,Election A',
    'ADMIN-READS: the page lists every election of the project, by sort order'
  );

SELECT
  is (
    (
      SELECT
        c -> 'election_ids'
      FROM
        jsonb_array_elements(
          pg_temp.page ('candidate', NULL, NULL) -> 'constituencies'
        ) c
      WHERE
        c ->> 'id' = pg_temp.tid ('constituency_a2')::text
    ),
    jsonb_build_array(pg_temp.tid ('election_a2')),
    'ADMIN-READS: each constituency names the elections it appears in'
  );

-- =====================================================================
-- ACCOUNT: the support summary
-- =====================================================================
SELECT
  is (
    public.admin_contestant_account (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_d'),
      NULL,
      10,
      test_user_id ('admin_a')
    ) -> 'accounts' -> 0,
    jsonb_build_object(
      'user_id',
      pg_temp.tid ('user_d'),
      'email',
      'dz.support@example.org',
      'email_confirmed',
      true,
      'password_set',
      false,
      'second_factor_enrolled',
      false,
      'second_factor_removable',
      false,
      'sign_in_method',
      'email',
      'last_sign_in_at',
      NULL,
      'preferred_locale',
      'fi',
      'masked_identifier',
      NULL,
      'privileged',
      false
    ),
    'ADMIN-READS: an address account''s summary carries its address, confirmation, password, method, locale and privilege'
  );

SELECT
  is (
    (
      public.admin_contestant_account (
        test_id ('project_a'),
        'candidate',
        pg_temp.tid ('cand_idp'),
        NULL,
        10,
        test_user_id ('admin_a')
      ) -> 'accounts' -> 0
    ) - 'user_id' - 'last_sign_in_at',
    jsonb_build_object(
      'email',
      NULL,
      'email_confirmed',
      false,
      'password_set',
      false,
      'second_factor_enrolled',
      false,
      'second_factor_removable',
      false,
      'sign_in_method',
      'identity-provider',
      'preferred_locale',
      NULL,
      'masked_identifier',
      '010190-***X',
      'privileged',
      false
    ),
    'ADMIN-READS: an identity-provider account shows no address, an unconfirmed placeholder and the masked identifier'
  );

SELECT
  is (
    public.admin_contestant_account (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a'),
      NULL,
      10,
      test_user_id ('admin_a')
    ) -> 'accounts' -> 0 ->> 'password_set',
    'true',
    'ADMIN-READS: an account with a password reads password_set true'
  );

SELECT
  is (
    public.admin_contestant_account (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_priv'),
      NULL,
      10,
      test_user_id ('admin_a')
    ) -> 'accounts' -> 0 ->> 'privileged',
    'true',
    'ADMIN-READS: an editor who is also a project admin reads privileged'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          i ->> 'kind' || ':' || COALESCE(i ->> 'email', '-') || ':' || (i ->> 'state'),
          ','
          ORDER BY
            i ->> 'id'
        )
      FROM
        jsonb_array_elements(
          public.admin_contestant_account (
            test_id ('project_a'),
            'candidate',
            pg_temp.tid ('cand_inv'),
            NULL,
            10,
            test_user_id ('admin_a')
          ) -> 'invitations'
        ) i
    ),
    'email:invitee@example.org:open,email:expired@example.org:expired,code:-:open,email:candidate_a2@test.com:open',
    'ADMIN-READS: the summary lists the invitations with kind, address and state'
  );

SELECT
  is (
    public.admin_contestant_account (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_none'),
      NULL,
      10,
      test_user_id ('admin_a')
    ) -> 'invitations' -> 0 ->> 'state',
    'claimed',
    'ADMIN-READS: a claimed invitation reads claimed'
  );

SELECT
  is (
    public.admin_contestant_account (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_b'),
      NULL,
      10,
      test_user_id ('admin_a')
    ),
    NULL,
    'ADMIN-READS: an entity of another project answers null'
  );

-- =====================================================================
-- REVEAL
-- =====================================================================
SELECT
  is (
    public.admin_identifier_reveal (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_idp'),
      pg_temp.tid ('user_idp'),
      test_user_id ('admin_a')
    ),
    '{"value":"010190-123X","personal_identifiers":{}}'::jsonb,
    'ADMIN-READS: the reveal answers the identifier in full'
  );

SELECT
  is (
    public.admin_identifier_reveal (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_d'),
      pg_temp.tid ('user_idp'),
      test_user_id ('admin_a')
    ),
    '{"refused":"not-found"}'::jsonb,
    'ADMIN-READS: a reveal for an account that does not edit the entity is refused not-found'
  );

SELECT
  is (
    public.admin_identifier_reveal (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_priv'),
      test_user_id ('admin_a'),
      test_user_id ('admin_a')
    ),
    '{"refused":"privileged"}'::jsonb,
    'ADMIN-READS: a reveal for a privileged account is refused privileged'
  );

SELECT
  is (
    (
      SELECT
        h ->> 'action' || ' by ' || (h ->> 'actor_email')
      FROM
        jsonb_array_elements(
          public.admin_contestant_account (
            test_id ('project_a'),
            'candidate',
            pg_temp.tid ('cand_idp'),
            NULL,
            10,
            test_user_id ('admin_a')
          ) -> 'history'
        ) h
    ),
    'identifier.reveal by admin_a@test.com',
    'ADMIN-READS: the reveal writes one audit row, shown in the history with the acting admin''s address'
  );

SELECT
  reset_role ();

INSERT INTO
  public.admin_audit_log (
    project_id,
    actor_id,
    entity_type,
    entity_id,
    action,
    program_name
  )
VALUES
  (
    test_id ('project_a'),
    test_user_id ('super_admin'),
    'candidate',
    pg_temp.tid ('cand_idp'),
    'link.copy',
    'Helper'
  );

SELECT
  set_config('role', 'service_role', true);

SELECT
  is (
    (
      SELECT
        h -> 'actor_email'
      FROM
        jsonb_array_elements(
          public.admin_contestant_account (
            test_id ('project_a'),
            'candidate',
            pg_temp.tid ('cand_idp'),
            NULL,
            10,
            test_user_id ('admin_a')
          ) -> 'history'
        ) h
      WHERE
        h ->> 'action' = 'link.copy'
    ),
    'null'::jsonb,
    'ADMIN-READS: a global admin''s address is not shown in the history to a project''s admin'
  );

SELECT
  is (
    (
      SELECT
        h ->> 'actor_email'
      FROM
        jsonb_array_elements(
          public.admin_contestant_account (
            test_id ('project_a'),
            'candidate',
            pg_temp.tid ('cand_idp'),
            NULL,
            10,
            test_user_id ('super_admin')
          ) -> 'history'
        ) h
      WHERE
        h ->> 'action' = 'link.copy'
    ),
    'super_admin@test.com',
    'ADMIN-READS: it is to a global admin'
  );

SELECT
  is (
    (
      SELECT
        jsonb_object_agg(h ->> 'action', h -> 'program_name')
      FROM
        jsonb_array_elements(
          public.admin_contestant_account (
            test_id ('project_a'),
            'candidate',
            pg_temp.tid ('cand_idp'),
            NULL,
            10,
            test_user_id ('admin_a')
          ) -> 'history'
        ) h
    ),
    '{"link.copy": "Helper", "identifier.reveal": null}'::jsonb,
    'ADMIN-READS: the history names the connected program that acted, and none where the admin did'
  );

SELECT
  reset_role ();

DELETE FROM public.admin_audit_log
WHERE
  action = 'link.copy';

SELECT
  set_config('role', 'service_role', true);

-- =====================================================================
-- LINK
-- =====================================================================
SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a'),
      test_user_id ('candidate_a'),
      NULL,
      'send'
    ),
    '{"email":"candidate_a@test.com","mail":"recovery"}'::jsonb,
    'ADMIN-READS: a link for an account is a recovery mail to its address'
  );

SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a'),
      test_user_id ('candidate_a'),
      NULL,
      'copy'
    ),
    '{"refused":"throttled"}'::jsonb,
    'ADMIN-READS: a second link within the minute is throttled'
  );

SELECT
  is (
    public.recovery_link_request (test_id ('project_a'), 'candidate_a@test.com'),
    NULL,
    'ADMIN-READS: the contestant''s own recovery request shares the slot the admin link took'
  );

SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_inv'),
      NULL,
      pg_temp.tid ('inv_open'),
      'send'
    ),
    '{"email":"invitee@example.org","mail":"sign-in"}'::jsonb,
    'ADMIN-READS: a link for an open invitation to an address with no account is a sign-in mail'
  );

SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_inv'),
      NULL,
      pg_temp.tid ('inv_existing'),
      'copy'
    ),
    '{"email":"candidate_a2@test.com","mail":"sign-in"}'::jsonb,
    'ADMIN-READS: a link for an invitation to a non-privileged existing account is a sign-in mail'
  );

SELECT
  is (
    public.recovery_link_request (test_id ('project_a'), 'candidate_a2@test.com'),
    NULL,
    'ADMIN-READS: an invitation link takes the slot the address''s own recovery request takes'
  );

SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_inv2'),
      NULL,
      pg_temp.tid ('inv_privileged'),
      'send'
    ),
    '{"refused":"privileged"}'::jsonb,
    'ADMIN-READS: a sent link for an invitation addressed to a project admin is refused privileged'
  );

SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_inv2'),
      NULL,
      pg_temp.tid ('inv_privileged'),
      'copy'
    ),
    '{"refused":"privileged"}'::jsonb,
    'ADMIN-READS: a copied link for an invitation addressed to a project admin is refused privileged'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        private.access_throttle t
      WHERE
        t.key IN (
          private.email_link_slot_key (test_id ('project_a'), 'admin_a@test.com'),
          'link-address:' || private.email_hash ('admin_a@test.com')
        )
    ),
    0,
    'ADMIN-READS: the privileged refusals took neither throttle slot of the address'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        entity_id = pg_temp.tid ('cand_inv2')
    ),
    0,
    'ADMIN-READS: the privileged refusals wrote no audit row'
  );

SELECT
  set_config('role', 'service_role', true);

SELECT
  is (
    public.recovery_link_request (test_id ('project_a'), 'admin_a@test.com') ->> 'mail',
    'recovery',
    'ADMIN-READS: after the privileged refusals the address''s own recovery request is not throttled'
  );

SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_inv'),
      NULL,
      pg_temp.tid ('inv_code'),
      'send'
    ),
    '{"refused":"no-address"}'::jsonb,
    'ADMIN-READS: a link for a code invitation is refused no-address'
  );

SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_inv'),
      NULL,
      pg_temp.tid ('inv_expired'),
      'send'
    ),
    '{"refused":"not-found"}'::jsonb,
    'ADMIN-READS: a link for an expired invitation is refused not-found'
  );

SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_none'),
      NULL,
      pg_temp.tid ('inv_claimed'),
      'send'
    ),
    '{"refused":"not-found"}'::jsonb,
    'ADMIN-READS: a link for a claimed invitation is refused not-found'
  );

SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_idp'),
      pg_temp.tid ('user_idp'),
      NULL,
      'send'
    ),
    '{"refused":"no-address"}'::jsonb,
    'ADMIN-READS: a link for an identity-provider account is refused no-address'
  );

SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_priv'),
      test_user_id ('admin_a'),
      NULL,
      'copy'
    ),
    '{"refused":"privileged"}'::jsonb,
    'ADMIN-READS: a link for a privileged account is refused privileged'
  );

SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_d'),
      test_user_id ('candidate_a'),
      NULL,
      'send'
    ),
    '{"refused":"not-found"}'::jsonb,
    'ADMIN-READS: a link for an account that does not edit the entity is refused not-found'
  );

SELECT
  throws_ok (
    format(
      'SELECT public.admin_link_request (%L, ''candidate'', %L, %L, NULL, ''mail'')',
      test_id ('project_a'),
      test_id ('candidate_a'),
      test_user_id ('candidate_a')
    ),
    '22023',
    NULL,
    'ADMIN-READS: a kind other than send or copy raises 22023'
  );

SELECT
  throws_ok (
    format(
      'SELECT public.admin_link_request (%L, ''candidate'', %L, %L, %L, ''send'')',
      test_id ('project_a'),
      pg_temp.tid ('cand_inv'),
      test_user_id ('candidate_a'),
      pg_temp.tid ('inv_open')
    ),
    '22023',
    NULL,
    'ADMIN-READS: naming both an account and an invitation raises 22023'
  );

SELECT
  reset_role ();

-- Another project's link row, so the count below holds whatever other projects the database records.
INSERT INTO
  public.admin_audit_log (project_id, entity_type, entity_id, action)
VALUES
  (
    test_id ('project_b'),
    'candidate',
    test_id ('candidate_b'),
    'link.copy'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        project_id = test_id ('project_a')
        AND action LIKE 'link.%'
    ),
    0,
    'ADMIN-READS: a link request writes no audit row: the Edge Function records the link once it exists'
  );

SELECT
  set_config('role', 'service_role', true);

-- =====================================================================
-- SUSPENDED: an open invitation the project does not honour
-- =====================================================================
SELECT
  reset_role ();

-- cand_susp has no account, an email invitation and a code invitation. Email registration is switched off for candidates, code registration stays on.
INSERT INTO
  candidates (id, project_id, first_name, last_name)
VALUES
  (
    pg_temp.tid ('cand_susp'),
    test_id ('project_a'),
    'Susanna',
    'Suspended'
  );

INSERT INTO
  public.invitations (
    id,
    project_id,
    scope,
    target_type,
    target_id,
    role,
    email
  )
VALUES
  (
    pg_temp.tid ('inv_susp_email'),
    test_id ('project_a'),
    'entity',
    'candidate',
    pg_temp.tid ('cand_susp'),
    'editor',
    'suspended@example.org'
  );

INSERT INTO
  public.invitations (
    id,
    project_id,
    scope,
    target_type,
    target_id,
    role
  )
VALUES
  (
    pg_temp.tid ('inv_susp_code'),
    test_id ('project_a'),
    'entity',
    'candidate',
    pg_temp.tid ('cand_susp'),
    'editor'
  );

CREATE FUNCTION pg_temp.susp_states () RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(i ->> 'kind' || ':' || (i ->> 'state'), ',' ORDER BY i ->> 'id')
  FROM jsonb_array_elements(
    public.admin_contestant_account(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'candidate', '67676767-0000-0000-0000-000000000017', NULL, 10,
 test_user_id('admin_a')
) -> 'invitations'
  ) i;
$$;

GRANT
EXECUTE ON FUNCTION pg_temp.susp_states () TO service_role;

UPDATE app_settings
SET
  settings = jsonb_set(
    settings,
    '{contestantApp,servedEntityTypes,candidate,registrationModes}',
    '["code"]'
  )
WHERE
  project_id = test_id ('project_a');

SELECT
  set_config('role', 'service_role', true);

SELECT
  is (
    pg_temp.susp_states (),
    'email:suspended,code:open',
    'ADMIN-READS: with email registration off the email invitation reads suspended and the code invitation open'
  );

SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_susp'),
      NULL,
      pg_temp.tid ('inv_susp_email'),
      'send'
    ),
    '{"refused":"suspended"}'::jsonb,
    'ADMIN-READS: a link for a suspended invitation is refused suspended'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        private.access_throttle t
      WHERE
        t.key IN (
          private.email_link_slot_key (test_id ('project_a'), 'suspended@example.org'),
          'link-address:' || private.email_hash ('suspended@example.org')
        )
    ),
    0,
    'ADMIN-READS: the suspended refusal took neither throttle slot of the address'
  );

-- Email registration on again, code registration off.
UPDATE app_settings
SET
  settings = jsonb_set(
    settings,
    '{contestantApp,servedEntityTypes,candidate,registrationModes}',
    '["email"]'
  )
WHERE
  project_id = test_id ('project_a');

SELECT
  set_config('role', 'service_role', true);

SELECT
  is (
    pg_temp.susp_states (),
    'email:open,code:suspended',
    'ADMIN-READS: with code registration off the code invitation reads suspended and the email invitation open again'
  );

SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_susp'),
      NULL,
      pg_temp.tid ('inv_susp_email'),
      'send'
    ),
    '{"email":"suspended@example.org","mail":"sign-in"}'::jsonb,
    'ADMIN-READS: once its mode is on again the invitation earns a sign-in link'
  );

SELECT
  reset_role ();

-- Both modes on, and the Contestant App closed.
UPDATE app_settings
SET
  settings = jsonb_set(
    jsonb_set(
      settings,
      '{contestantApp,servedEntityTypes,candidate,registrationModes}',
      '["email", "code"]'
    ),
    '{access}',
    COALESCE(settings -> 'access', '{}'::jsonb) || '{"contestantApp": false}'::jsonb
  )
WHERE
  project_id = test_id ('project_a');

SELECT
  set_config('role', 'service_role', true);

SELECT
  is (
    pg_temp.susp_states (),
    'email:suspended,code:suspended',
    'ADMIN-READS: with the Contestant App closed every open invitation reads suspended'
  );

SELECT
  reset_role ();

-- The Contestant App open again for the sections below.
UPDATE app_settings
SET
  settings = settings #- '{access,contestantApp}'
WHERE
  project_id = test_id ('project_a');

SELECT
  set_config('role', 'service_role', true);

-- =====================================================================
-- ADDRESS CHECK
-- =====================================================================
SELECT
  is (
    public.admin_address_change_check (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_d'),
      pg_temp.tid ('user_d'),
      ' Candidate_A@Test.com '
    ),
    '{"refused":"in-use"}'::jsonb,
    'ADMIN-READS: an address another account holds is refused in-use'
  );

SELECT
  is (
    public.admin_address_change_check (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_d'),
      pg_temp.tid ('user_d'),
      '999@bank-auth.placeholder'
    ),
    '{"refused":"placeholder"}'::jsonb,
    'ADMIN-READS: a placeholder address is refused placeholder'
  );

SELECT
  is (
    public.admin_address_change_check (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_priv'),
      test_user_id ('admin_a'),
      'fresh@example.org'
    ),
    '{"refused":"privileged"}'::jsonb,
    'ADMIN-READS: an account that also holds a project grant is refused privileged'
  );

SELECT
  is (
    public.admin_address_change_check (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_d'),
      pg_temp.tid ('user_idp'),
      'fresh@example.org'
    ),
    '{"refused":"not-found"}'::jsonb,
    'ADMIN-READS: an account that does not edit the entity is refused not-found'
  );

SELECT
  is (
    public.admin_address_change_check (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_b'),
      test_user_id ('candidate_b'),
      'fresh@example.org'
    ),
    '{"refused":"not-found"}'::jsonb,
    'ADMIN-READS: an entity of another project is refused not-found'
  );

SELECT
  is (
    public.admin_address_change_check (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_d'),
      pg_temp.tid ('user_d'),
      'fresh@example.org'
    ),
    '{"old_email":"dz.support@example.org","preferred_locale":"fi"}'::jsonb,
    'ADMIN-READS: an admitted change answers the old address and the stored locale'
  );

SELECT
  is (
    public.admin_address_change_check (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_d'),
      pg_temp.tid ('user_d'),
      'DZ.Support@example.org'
    ),
    '{"old_email":"dz.support@example.org","preferred_locale":"fi"}'::jsonb,
    'ADMIN-READS: the account''s own address is not in use'
  );

SELECT
  is (
    public.admin_address_change_check (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_idp'),
      pg_temp.tid ('user_idp'),
      'fresh@example.org'
    ),
    '{"old_email":null,"preferred_locale":null}'::jsonb,
    'ADMIN-READS: a placeholder old address is answered as null'
  );

-- =====================================================================
-- AUDIT RECORD
-- =====================================================================
SELECT
  lives_ok (
    format(
      'SELECT public.admin_audit_record (%L, %L, ''candidate'', %L, ''address.change'', ARRAY[''email''])',
      test_id ('project_a'),
      test_user_id ('admin_a'),
      pg_temp.tid ('cand_d')
    ),
    'ADMIN-READS: admin_audit_record writes for the service role'
  );

SELECT
  is (
    public.admin_contestant_account (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_d'),
      NULL,
      10,
      test_user_id ('admin_a')
    ) -> 'history' -> 0,
    jsonb_build_object(
      'action',
      'address.change',
      'fields',
      '["email"]'::jsonb,
      'details',
      '{}'::jsonb,
      'created_at',
      (
        SELECT
          to_jsonb(max(created_at))
        FROM
          public.admin_audit_log
        WHERE
          entity_id = pg_temp.tid ('cand_d')
      ),
      'actor_email',
      'admin_a@test.com',
      'program_name',
      NULL
    ),
    'ADMIN-READS: the recorded change is the newest history row with its field names'
  );

SELECT
  public.admin_audit_record (
    test_id ('project_a'),
    test_user_id ('admin_a'),
    'candidate',
    pg_temp.tid ('cand_d'),
    'link.send',
    '{}',
    '{"link":"recovery"}'
  );

SELECT
  ok (
    public.admin_contestant_account (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_d'),
      NULL,
      10,
      test_user_id ('admin_a')
    ) -> 'history' @> '[{"action":"link.send","fields":[],"details":{"link":"recovery"}}]'::jsonb,
    'ADMIN-READS: what an action concerned is recorded and answered as its details'
  );

-- =====================================================================
-- PAGE SIZE: at most 50 rows
-- =====================================================================
SELECT
  reset_role ();

INSERT INTO
  candidates (project_id, first_name, last_name)
SELECT
  test_id ('project_a'),
  'Bulk',
  'Bulk ' || lpad(g::text, 3, '0')
FROM
  generate_series(1, 60) g;

SELECT
  set_config('role', 'service_role', true);

SELECT
  is (
    jsonb_array_length(
      pg_temp.page ('candidate', NULL, NULL, 500, 0) -> 'rows'
    ),
    50,
    'ADMIN-READS: a page size of 500 is clamped to 50 rows'
  );

SELECT
  is (
    (
      pg_temp.page ('candidate', NULL, NULL, 500, 0) ->> 'total'
    )::integer,
    70,
    'ADMIN-READS: the clamped page still reports the whole total'
  );

SELECT
  is (
    jsonb_array_length(
      pg_temp.page ('candidate', NULL, NULL, -1, 0) -> 'rows'
    ),
    1,
    'ADMIN-READS: a page size below 1 is raised to 1'
  );

-- =====================================================================
-- IDS: every match of a search, whatever the page size
-- =====================================================================
SELECT
  is (
    public.admin_contestant_ids (
      test_id ('project_a'),
      'candidate',
      NULL,
      NULL,
      NULL
    ),
    (
      SELECT
        array_agg(
          (r ->> 'id')::uuid
          ORDER BY
            page_offset,
            ord
        )
      FROM
        (
          VALUES
            (0),
            (50)
        ) AS o (page_offset),
        jsonb_array_elements(
          pg_temp.page ('candidate', NULL, NULL, 50, page_offset) -> 'rows'
        ) WITH ORDINALITY AS x (r, ord)
    ),
    'ADMIN-READS: admin_contestant_ids answers the ids of every page, in the order of the list'
  );

SELECT
  is (
    cardinality(
      public.admin_contestant_ids (
        test_id ('project_a'),
        'candidate',
        'Bulk',
        NULL,
        NULL
      )
    ),
    60,
    'ADMIN-READS: admin_contestant_ids answers more matches than one page holds, and only those of the search'
  );

SELECT
  is (
    public.admin_contestant_ids (
      test_id ('project_a'),
      'candidate',
      'dorothea',
      '{"account_state":"email"}',
      NULL
    ),
    ARRAY[pg_temp.tid ('cand_d')],
    'ADMIN-READS: admin_contestant_ids applies the search and the filters together'
  );

SELECT
  is (
    public.admin_contestant_ids (
      test_id ('project_b'),
      'candidate',
      'dorothea',
      NULL,
      NULL
    ),
    '{}'::uuid[],
    'ADMIN-READS: admin_contestant_ids answers an empty array for a search only another project matches'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_contestant_ids ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'candidate', NULL, '{"account_state":"banned"}', NULL)$$,
    '22023',
    NULL,
    'ADMIN-READS: admin_contestant_ids refuses a malformed filter as the page does'
  );

-- =====================================================================
-- TEST CONTESTANTS: left out of the list, its ids and its party filter
-- =====================================================================
SELECT
  reset_role ();

SELECT
  set_config('openvaa.adding_test_contestants', 'true', true);

INSERT INTO
  organizations (id, project_id, name, confirmed, is_test)
VALUES
  (
    '67676767-0000-0000-0000-000000000050',
    test_id ('project_a'),
    '{"en":"Invented Party"}',
    true,
    true
  );

INSERT INTO
  candidates (
    project_id,
    first_name,
    last_name,
    confirmed,
    is_test
  )
VALUES
  (
    test_id ('project_a'),
    'Invented',
    'Candidate',
    true,
    true
  );

SELECT
  set_config('openvaa.adding_test_contestants', '', true);

INSERT INTO
  nominations (
    project_id,
    organization_id,
    election_id,
    constituency_id,
    election_round,
    confirmed
  )
VALUES
  (
    test_id ('project_a'),
    '67676767-0000-0000-0000-000000000050',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    true
  );

SELECT
  set_config('role', 'service_role', true);

SELECT
  is (
    pg_temp.page ('candidate', 'Invented', NULL) -> 'total',
    '0'::jsonb,
    'ADMIN-READS: admin_contestant_page lists no test candidate'
  );

SELECT
  is (
    pg_temp.page ('organization', 'Invented', NULL) -> 'total',
    '0'::jsonb,
    'ADMIN-READS: admin_contestant_page lists no test organization'
  );

SELECT
  ok (
    NOT pg_temp.page ('candidate', NULL, NULL) -> 'organizations' @> '[{"id":"67676767-0000-0000-0000-000000000050"}]'::jsonb,
    'ADMIN-READS: a nominated test organization is not among the organizations to filter by'
  );

SELECT
  is (
    public.admin_contestant_ids (
      test_id ('project_a'),
      'candidate',
      'Invented',
      NULL,
      NULL
    ),
    '{}'::uuid[],
    'ADMIN-READS: admin_contestant_ids finds no test candidate'
  );

-- =====================================================================
-- PRIVILEGES: the service role alone
-- =====================================================================
SELECT
  reset_role ();

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  throws_ok (
    $$SELECT public.admin_contestant_page ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'candidate', NULL, NULL, 50, 0, NULL, 'en')$$,
    '42501',
    NULL,
    'ADMIN-READS: authenticated cannot execute admin_contestant_page'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_contestant_ids ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'candidate', NULL, NULL, NULL)$$,
    '42501',
    NULL,
    'ADMIN-READS: authenticated cannot execute admin_contestant_ids'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_contestant_account ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'candidate', gen_random_uuid(), NULL, 10, NULL)$$,
    '42501',
    NULL,
    'ADMIN-READS: authenticated cannot execute admin_contestant_account'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_identifier_reveal ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'candidate', gen_random_uuid(), gen_random_uuid(), gen_random_uuid())$$,
    '42501',
    NULL,
    'ADMIN-READS: authenticated cannot execute admin_identifier_reveal'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_link_request ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'candidate', gen_random_uuid(), gen_random_uuid(), NULL, 'send')$$,
    '42501',
    NULL,
    'ADMIN-READS: authenticated cannot execute admin_link_request'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_address_change_check ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'candidate', gen_random_uuid(), gen_random_uuid(), 'x@example.org')$$,
    '42501',
    NULL,
    'ADMIN-READS: authenticated cannot execute admin_address_change_check'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_audit_record ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', gen_random_uuid(), 'candidate', gen_random_uuid(), 'link.send', '{}')$$,
    '42501',
    NULL,
    'ADMIN-READS: authenticated cannot execute admin_audit_record'
  );

SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    $$SELECT public.admin_contestant_page ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'candidate', NULL, NULL, 50, 0, NULL, 'en')$$,
    '42501',
    NULL,
    'ADMIN-READS: anon cannot execute admin_contestant_page'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_contestant_ids ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'candidate', NULL, NULL, NULL)$$,
    '42501',
    NULL,
    'ADMIN-READS: anon cannot execute admin_contestant_ids'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_contestant_account ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'candidate', gen_random_uuid(), NULL, 10, NULL)$$,
    '42501',
    NULL,
    'ADMIN-READS: anon cannot execute admin_contestant_account'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_identifier_reveal ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'candidate', gen_random_uuid(), gen_random_uuid(), gen_random_uuid())$$,
    '42501',
    NULL,
    'ADMIN-READS: anon cannot execute admin_identifier_reveal'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_link_request ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'candidate', gen_random_uuid(), gen_random_uuid(), NULL, 'send')$$,
    '42501',
    NULL,
    'ADMIN-READS: anon cannot execute admin_link_request'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_address_change_check ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'candidate', gen_random_uuid(), gen_random_uuid(), 'x@example.org')$$,
    '42501',
    NULL,
    'ADMIN-READS: anon cannot execute admin_address_change_check'
  );

SELECT
  throws_ok (
    $$SELECT public.admin_audit_record ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', gen_random_uuid(), 'candidate', gen_random_uuid(), 'link.send', '{}')$$,
    '42501',
    NULL,
    'ADMIN-READS: anon cannot execute admin_audit_record'
  );

SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
