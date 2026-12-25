-- 99f-admin-nominations.test.sql: nominations and invitations as an administrator sets them in advance
--
-- `admin_save_nomination` and `admin_delete_nomination` write one nomination of any type of entity under the election's shape; `admin_create_codes` and `admin_create_contestant` invite under the project's registration modes; `admin_announcement_start` mails each invited address once per request. Every assertion's description begins with `NOMINATIONS: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_seed_fixture_grants, set_test_user, test_sqlstate_as, reset_role)
-- - 516-admin-nomination-rpcs.sql, 523-admin-invitation-rpcs.sql, 509-admin-nomination-review-rpcs.sql (admin_get_nomination_panel)
BEGIN;

SET
  search_path = public,
  extensions;

SELECT
  plan (66);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

UPDATE public.app_settings
SET
  settings = '{"access": {"contestantEditing": "open"}, "contestantApp": {"servedEntityTypes": {"candidate": {"registrationModes": ["email", "code"]}}}}'
WHERE
  project_id = test_id ('project_a');

CREATE TEMP TABLE ids (name text PRIMARY KEY, id uuid);

GRANT ALL ON ids TO authenticated;

INSERT INTO
  ids
VALUES
  ('constituency', gen_random_uuid()),
  ('election_list', gen_random_uuid()),
  ('election_candidates', gen_random_uuid()),
  ('new', gen_random_uuid()),
  ('coded', gen_random_uuid()),
  ('mailed', gen_random_uuid()),
  ('free', gen_random_uuid());

CREATE FUNCTION pg_temp.id (p_name text) RETURNS uuid LANGUAGE sql AS $fn$
  SELECT COALESCE((SELECT i.id FROM pg_temp.ids i WHERE i.name = p_name), test_id(p_name));
$fn$;

INSERT INTO
  public.constituencies (id, project_id, name)
VALUES
  (
    pg_temp.id ('constituency'),
    test_id ('project_a'),
    '{"en":"Second"}'
  );

INSERT INTO
  public.constituency_group_constituencies (constituency_group_id, constituency_id)
VALUES
  (
    test_id ('constituency_group_a'),
    pg_temp.id ('constituency')
  );

INSERT INTO
  public.elections (id, project_id, name, nomination_shape)
VALUES
  (
    pg_temp.id ('election_list'),
    test_id ('project_a'),
    '{"en":"List"}',
    'organization_list'
  ),
  (
    pg_temp.id ('election_candidates'),
    test_id ('project_a'),
    '{"en":"Candidates"}',
    'candidate_only'
  );

INSERT INTO
  public.election_constituency_groups (election_id, constituency_group_id)
VALUES
  (
    pg_temp.id ('election_list'),
    test_id ('constituency_group_a')
  ),
  (
    pg_temp.id ('election_candidates'),
    test_id ('constituency_group_a')
  );

INSERT INTO
  public.candidates (id, project_id, first_name, last_name)
VALUES
  (
    pg_temp.id ('new'),
    test_id ('project_a'),
    'New',
    'One'
  ),
  (
    pg_temp.id ('coded'),
    test_id ('project_a'),
    'Coded',
    'Two'
  ),
  (
    pg_temp.id ('mailed'),
    test_id ('project_a'),
    'Mailed',
    'Three'
  ),
  (
    pg_temp.id ('free'),
    test_id ('project_a'),
    'Free',
    'Four'
  );

-- A nomination object by the names of its election, constituency and parent.
CREATE FUNCTION pg_temp.nomination (
  p_election text,
  p_constituency text,
  p_parent_type text DEFAULT NULL,
  p_parent text DEFAULT NULL,
  p_more jsonb DEFAULT '{}'
) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_build_object(
    'election_id', pg_temp.id(p_election),
    'constituency_id', pg_temp.id(p_constituency),
    'parent', CASE WHEN p_parent IS NULL THEN '{"kind":"none"}'::jsonb
      ELSE jsonb_build_object('kind', 'entity', 'entity_type', p_parent_type, 'entity_id', pg_temp.id(p_parent)) END
  ) || p_more;
$fn$;

-- One save as a user: the SQLSTATE, 00000 when it was written.
CREATE FUNCTION pg_temp.save (
  p_type text,
  p_entity text,
  p_nomination jsonb,
  p_id uuid DEFAULT NULL,
  p_user text DEFAULT 'admin_a',
  p_version timestamptz DEFAULT NULL
) RETURNS text LANGUAGE sql AS $fn$
  SELECT test_sqlstate_as(p_user, format(
    'SELECT public.admin_save_nomination(%L, %L, %L, %L::jsonb, %L, %L)',
    test_id('project_a'), p_type, pg_temp.id(p_entity), p_nomination, p_id,
    COALESCE(p_version, (SELECT n.updated_at FROM public.nominations n WHERE n.id = p_id))
  ));
$fn$;

-- Run a query that answers jsonb as the admin of project A.
CREATE FUNCTION pg_temp.answer (p_sql text) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_answer jsonb;
BEGIN
  PERFORM set_test_user('authenticated', test_user_id('admin_a'), test_user_grants('admin_a'));
  EXECUTE p_sql INTO v_answer;
  PERFORM reset_role();
  RETURN v_answer;
END;
$fn$;

CREATE FUNCTION pg_temp.nominated (
  p_entity text,
  p_election text,
  p_constituency text
) RETURNS public.nominations LANGUAGE sql AS $fn$
  SELECT n.* FROM public.nominations n
  WHERE pg_temp.id(p_entity) IN (n.candidate_id, n.organization_id, n.faction_id, n.alliance_id)
    AND n.election_id = pg_temp.id(p_election) AND n.constituency_id = pg_temp.id(p_constituency)
  ORDER BY n.created_at LIMIT 1;
$fn$;

--------------------------------------------------------------------------------
-- Adding a nomination
--------------------------------------------------------------------------------
SELECT
  is (
    pg_temp.save (
      'candidate',
      'new',
      pg_temp.nomination (
        'election_list',
        'constituency',
        'organization',
        'org_a',
        '{"election_symbol":" 12 ","confirmed":true}'
      )
    ),
    'OV018',
    'NOMINATIONS: a candidate is not confirmed under an organization whose nomination is not'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'new',
      pg_temp.nomination (
        'election_list',
        'constituency',
        'organization',
        'org_a',
        '{"election_symbol":" 12 ","confirmed":true,"confirm_parents":true}'
      )
    ),
    '00000',
    'NOMINATIONS: a candidate is nominated under an organization confirmed with it'
  );

SELECT
  is (
    (
      pg_temp.nominated ('new', 'election_list', 'constituency')
    ).election_symbol,
    '12',
    'NOMINATIONS: the symbol is stored trimmed'
  );

SELECT
  is (
    (
      pg_temp.nominated ('new', 'election_list', 'constituency')
    ).confirmed,
    true,
    'NOMINATIONS: a new nomination can be confirmed at once'
  );

SELECT
  is (
    (
      pg_temp.nominated ('new', 'election_list', 'constituency')
    ).parent_nomination_id,
    (
      pg_temp.nominated ('org_a', 'election_list', 'constituency')
    ).id,
    'NOMINATIONS: it stands under the organization''s nomination, made for it'
  );

SELECT
  is (
    (
      pg_temp.nominated ('org_a', 'election_list', 'constituency')
    ).confirmed,
    true,
    'NOMINATIONS: the nomination made for the parent is confirmed when the call says so'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'new',
      pg_temp.nomination (
        'election_list',
        'constituency',
        'organization',
        'org_a'
      )
    ),
    '23505',
    'NOMINATIONS: a second one under the same parent at the same contest is refused'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'new',
      pg_temp.nomination ('election_list', 'constituency_a')
    ),
    'OV008',
    'NOMINATIONS: an election that requires a parent refuses a candidate without one'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'new',
      pg_temp.nomination ('election_candidates', 'constituency_a')
    ),
    '00000',
    'NOMINATIONS: an election of candidates only takes one without a parent'
  );

SELECT
  is (
    pg_temp.save (
      'organization',
      'org_a',
      pg_temp.nomination ('election_candidates', 'constituency_a')
    ),
    'OV016',
    'NOMINATIONS: an election of candidates only refuses an organization'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'coded',
      pg_temp.nomination (
        'election_candidates',
        'constituency_a',
        'organization',
        'org_a'
      )
    ),
    'OV016',
    'NOMINATIONS: and a candidate under an organization'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'coded',
      pg_temp.nomination (
        'election_list',
        'constituency',
        'faction',
        'faction_a'
      )
    ),
    '00000',
    'NOMINATIONS: a candidate is nominated under a faction'
  );

SELECT
  is (
    (
      pg_temp.nominated ('faction_a', 'election_list', 'constituency')
    ).parent_nomination_id,
    (
      pg_temp.nominated ('org_a', 'election_list', 'constituency')
    ).id,
    'NOMINATIONS: the faction''s nomination stands under its own organization''s'
  );

SELECT
  is (
    pg_temp.save (
      'faction',
      'faction_a',
      pg_temp.nomination ('election_list', 'constituency_a')
    ),
    '00000',
    'NOMINATIONS: a faction is nominated'
  );

SELECT
  is (
    (
      pg_temp.nominated ('faction_a', 'election_list', 'constituency_a')
    ).parent_nomination_id,
    (
      pg_temp.nominated ('org_a', 'election_list', 'constituency_a')
    ).id,
    'NOMINATIONS: under its own organization, which needs no naming'
  );

SELECT
  is (
    pg_temp.save (
      'alliance',
      'alliance_a',
      pg_temp.nomination ('election_list', 'constituency')
    ),
    '00000',
    'NOMINATIONS: an alliance is nominated'
  );

SELECT
  is (
    pg_temp.save (
      'organization',
      'org_a',
      pg_temp.nomination (
        'election_list',
        'constituency',
        'alliance',
        'alliance_a'
      )
    ),
    '00000',
    'NOMINATIONS: an organization is nominated under an alliance'
  );

SELECT
  is (
    pg_temp.save (
      'organization',
      'org_a',
      pg_temp.nomination (
        'election_list',
        'constituency',
        'organization',
        'org_a'
      )
    ),
    '22023',
    'NOMINATIONS: an organization is not nominated under an organization'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'free',
      pg_temp.nomination (
        'election_list',
        'constituency',
        'organization',
        'org_b'
      )
    ),
    '22023',
    'NOMINATIONS: a parent of another project is refused'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'free',
      pg_temp.nomination (
        'election_b',
        'constituency_b',
        'organization',
        'org_a'
      )
    ),
    '22023',
    'NOMINATIONS: an election of another project is refused'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'free',
      pg_temp.nomination (
        'election_list',
        'constituency_b',
        'organization',
        'org_a'
      )
    ),
    '23514',
    'NOMINATIONS: a constituency that is not the election''s is refused'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'candidate_b',
      pg_temp.nomination ('election_candidates', 'constituency_a')
    ),
    '22023',
    'NOMINATIONS: an entity of another project is refused'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'candidate_a',
      pg_temp.nomination ('election_candidates', 'constituency'),
      NULL,
      'candidate_a'
    ),
    '42501',
    'NOMINATIONS: a candidate cannot use the function'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'free',
      pg_temp.nomination ('election_candidates', 'constituency'),
      NULL,
      'admin_b'
    ),
    '42501',
    'NOMINATIONS: nor can another project''s admin'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log l
      WHERE
        l.entity_id = pg_temp.id ('new')
        AND l.action = 'nominations.write'
    ),
    2,
    'NOMINATIONS: each write is recorded'
  );

--------------------------------------------------------------------------------
-- Editing and removing
--------------------------------------------------------------------------------
CREATE TEMP TABLE before_edit AS
SELECT
  (
    pg_temp.nominated ('new', 'election_list', 'constituency')
  ).*;

SELECT
  is (
    pg_temp.save (
      'candidate',
      'new',
      pg_temp.nomination (
        'election_list',
        'constituency_a',
        NULL,
        NULL,
        '{"parent":{"kind":"keep"},"election_round":2}'
      ),
      (
        SELECT
          id
        FROM
          before_edit
      )
    ),
    '00000',
    'NOMINATIONS: a nomination is moved to another constituency and round'
  );

SELECT
  is (
    (
      SELECT
        p.organization_id
      FROM
        public.nominations n
        JOIN public.nominations p ON p.id = n.parent_nomination_id
        AND p.election_round = 2
        AND p.constituency_id = test_id ('constituency_a')
      WHERE
        n.id = (
          SELECT
            id
          FROM
            before_edit
        )
    ),
    test_id ('org_a'),
    'NOMINATIONS: and stands under the same parent there'
  );

SELECT
  is (
    (
      SELECT
        n.confirmed
      FROM
        public.nominations n
      WHERE
        n.id = (
          SELECT
            id
          FROM
            before_edit
        )
    ),
    false,
    'NOMINATIONS: moved under a parent nomination that is not confirmed, it loses its confirmation'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'new',
      pg_temp.nomination (
        'election_list',
        'constituency_a',
        NULL,
        NULL,
        '{"parent":{"kind":"keep"},"election_round":2,"confirmed":true,"confirm_parents":true}'
      ),
      (
        SELECT
          id
        FROM
          before_edit
      )
    ),
    '00000',
    'NOMINATIONS: an edit can confirm it with its parent'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'new',
      pg_temp.nomination (
        'election_list',
        'constituency_a',
        NULL,
        NULL,
        '{"parent":{"kind":"keep"},"election_round":2}'
      ),
      (
        SELECT
          id
        FROM
          before_edit
      )
    ),
    '00000',
    'NOMINATIONS: an edit can say nothing of the confirmation'
  );

SELECT
  is (
    (
      SELECT
        n.confirmed
      FROM
        public.nominations n
      WHERE
        n.id = (
          SELECT
            id
          FROM
            before_edit
        )
    ),
    true,
    'NOMINATIONS: which keeps it'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'new',
      pg_temp.nomination (
        'election_list',
        'constituency_a',
        NULL,
        NULL,
        '{"parent":{"kind":"keep"},"election_round":2,"confirmed":false}'
      ),
      (
        SELECT
          id
        FROM
          before_edit
      )
    ),
    '00000',
    'NOMINATIONS: an edit can take the confirmation back'
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(
          l.action || ' ' || (
            l.fields = ARRAY[
              (
                SELECT
                  id::text
                FROM
                  before_edit
              )
            ]
          )
          ORDER BY
            l.id
        )
      FROM
        public.admin_audit_log l
      WHERE
        l.entity_id = pg_temp.id ('new')
        AND l.action LIKE 'nomination.%'
    ),
    '["nomination.confirm true", "nomination.unconfirm true", "nomination.confirm true", "nomination.unconfirm true"]'::jsonb,
    'NOMINATIONS: a change of the confirmation is recorded with its nomination, and a save that keeps it is not'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'new',
      pg_temp.nomination (
        'election_list',
        'constituency_a',
        NULL,
        NULL,
        '{"parent":{"kind":"keep"}}'
      ),
      (
        SELECT
          id
        FROM
          before_edit
      ),
      'admin_a',
      now() - interval '1 day'
    ),
    'OV007',
    'NOMINATIONS: an edit of an older version is refused'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'coded',
      pg_temp.nomination (
        'election_list',
        'constituency_a',
        NULL,
        NULL,
        '{"parent":{"kind":"keep"}}'
      ),
      (
        SELECT
          id
        FROM
          before_edit
      )
    ),
    'P0002',
    'NOMINATIONS: a nomination is edited only as its own entity''s'
  );

SELECT
  is (
    pg_temp.save (
      'faction',
      'faction_a',
      pg_temp.nomination ('election_list', 'constituency_a'),
      (
        pg_temp.nominated ('faction_a', 'election_list', 'constituency')
      ).id
    ),
    'OV005',
    'NOMINATIONS: one that others are listed under is not moved'
  );

UPDATE public.nominations
SET
  custom_data = '{"requestedParentOrganization":"The Others","kept":1}',
  parent_nomination_id = NULL,
  confirmed = false
WHERE
  id = (
    SELECT
      id
    FROM
      before_edit
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'new',
      pg_temp.nomination (
        'election_list',
        'constituency_a',
        NULL,
        NULL,
        '{"parent":{"kind":"keep"},"confirmed":true}'
      ),
      (
        SELECT
          id
        FROM
          before_edit
      )
    ),
    '22023',
    'NOMINATIONS: one that asks for a parent is not confirmed'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'new',
      pg_temp.nomination (
        'election_list',
        'constituency_a',
        NULL,
        NULL,
        '{"parent":{"kind":"keep"},"election_symbol":"7"}'
      ),
      (
        SELECT
          id
        FROM
          before_edit
      )
    ),
    '00000',
    'NOMINATIONS: it can be edited and still ask'
  );

SELECT
  is (
    (
      SELECT
        n.custom_data ->> 'requestedParentOrganization'
      FROM
        public.nominations n
      WHERE
        n.id = (
          SELECT
            id
          FROM
            before_edit
        )
    ),
    'The Others',
    'NOMINATIONS: the requested name is kept'
  );

SELECT
  is (
    pg_temp.save (
      'candidate',
      'new',
      pg_temp.nomination (
        'election_list',
        'constituency_a',
        'organization',
        'org_a',
        '{"confirmed":true,"confirm_parents":true}'
      ),
      (
        SELECT
          id
        FROM
          before_edit
      )
    ),
    '00000',
    'NOMINATIONS: a named parent answers the request'
  );

SELECT
  is (
    (
      SELECT
        n.custom_data
      FROM
        public.nominations n
      WHERE
        n.id = (
          SELECT
            id
          FROM
            before_edit
        )
    ),
    '{"kept":1}'::jsonb,
    'NOMINATIONS: the request goes and other custom data stays'
  );

SELECT
  is (
    (
      SELECT
        array_agg(
          (x ->> 'listed_under')::integer
          ORDER BY
            (x ->> 'listed_under')::integer
        )
      FROM
        jsonb_array_elements(
          pg_temp.answer (
            format(
              'SELECT public.admin_get_nomination_panel(%L, %L, %L)',
              test_id ('project_a'),
              'faction',
              test_id ('faction_a')
            )
          )
        ) x
    ),
    ARRAY[0, 0, 1],
    'NOMINATIONS: the panel answers for a faction and counts who is listed under it'
  );

SELECT
  is (
    jsonb_array_length(
      pg_temp.answer (
        format(
          'SELECT public.admin_get_nomination_panel(%L, %L, %L)',
          test_id ('project_a'),
          'alliance',
          test_id ('alliance_a')
        )
      )
    ),
    2,
    'NOMINATIONS: the panel answers for an alliance'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'SELECT public.admin_delete_nomination(%L, %L, %L)',
        test_id ('project_a'),
        n.id,
        n.updated_at
      )
    ),
    'OV005',
    'NOMINATIONS: one that others are listed under is not removed'
  )
FROM
  pg_temp.nominated ('faction_a', 'election_list', 'constituency') n;

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'SELECT public.admin_delete_nomination(%L, %L, %L)',
        test_id ('project_a'),
        n.id,
        n.updated_at - interval '1 second'
      )
    ),
    'OV007',
    'NOMINATIONS: one that changed since it was read is not removed'
  )
FROM
  pg_temp.nominated ('coded', 'election_list', 'constituency') n;

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'SELECT public.admin_delete_nomination(%L, %L, %L)',
        test_id ('project_a'),
        n.id,
        n.updated_at
      )
    ),
    '00000',
    'NOMINATIONS: one is removed'
  )
FROM
  pg_temp.nominated ('coded', 'election_list', 'constituency') n;

SELECT
  is (
    (
      pg_temp.nominated ('coded', 'election_list', 'constituency')
    ).id,
    NULL,
    'NOMINATIONS: and is gone'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_b',
      format(
        'SELECT public.admin_delete_nomination(%L, %L, %L)',
        test_id ('project_a'),
        n.id,
        n.updated_at
      )
    ),
    '42501',
    'NOMINATIONS: another project''s admin removes none'
  )
FROM
  pg_temp.nominated ('new', 'election_list', 'constituency_a') n;

--------------------------------------------------------------------------------
-- Codes
--------------------------------------------------------------------------------
CREATE FUNCTION pg_temp.codes (p_existing text, VARIADIC p_names text[]) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT pg_temp.answer (format('SELECT public.admin_create_codes(%L, %L, %L, %L)', test_id('project_a'), 'candidate',
    ARRAY(SELECT pg_temp.id(x.name) FROM unnest(p_names) WITH ORDINALITY AS x(name, n) ORDER BY x.n), p_existing));
$fn$;

INSERT INTO
  public.invitations (
    project_id,
    scope,
    target_type,
    target_id,
    role,
    email
  )
VALUES
  (
    test_id ('project_a'),
    'entity',
    'candidate',
    pg_temp.id ('mailed'),
    'editor',
    'mailed@example.com'
  );

CREATE TEMP TABLE codes AS
SELECT
  x.value,
  x.n
FROM
  jsonb_array_elements(
    pg_temp.codes (
      'skip',
      'coded',
      'candidate_a',
      'mailed',
      'candidate_b'
    )
  ) WITH ORDINALITY AS x (value, n);

SELECT
  is (
    (
      SELECT
        array_agg(
          c.value ->> 'outcome'
          ORDER BY
            c.n
        )
      FROM
        codes c
    ),
    ARRAY['created', 'account', 'invited', 'missing'],
    'NOMINATIONS: only one who cannot be reached gets a code'
  );

SELECT
  matches (
    (
      SELECT
        c.value ->> 'code'
      FROM
        codes c
      WHERE
        c.n = 1
    ),
    '^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$',
    'NOMINATIONS: the code is in the answer'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.invitations i,
        codes c
      WHERE
        c.n = 1
        AND to_jsonb(i)::text LIKE '%' || (c.value ->> 'code') || '%'
    ),
    0,
    'NOMINATIONS: and nowhere in the table'
  );

SELECT
  is (
    (
      SELECT
        public.invitation_code_status (test_id ('project_a'), c.value ->> 'code')
      FROM
        codes c
      WHERE
        c.n = 1
    ),
    'valid',
    'NOMINATIONS: the code is honoured'
  );

SELECT
  is (
    (
      pg_temp.codes ('skip', 'coded') -> 0 ->> 'outcome'
    ),
    'invited',
    'NOMINATIONS: one with a code is skipped'
  );

CREATE TEMP TABLE replaced AS
SELECT
  pg_temp.codes ('replace', 'coded', 'mailed') AS value;

SELECT
  is (
    (
      SELECT
        ARRAY[
          r.value -> 0 ->> 'outcome',
          r.value -> 1 ->> 'outcome'
        ]
      FROM
        replaced r
    ),
    ARRAY['created', 'invited'],
    'NOMINATIONS: a code is replaced and an invited address is not'
  );

SELECT
  isnt (
    (
      SELECT
        public.invitation_code_status (test_id ('project_a'), c.value ->> 'code')
      FROM
        codes c
      WHERE
        c.n = 1
    ),
    'valid',
    'NOMINATIONS: a replaced code stops working'
  );

SELECT
  is (
    (
      pg_temp.codes ('add', 'coded', 'candidate_a') -> 1 ->> 'outcome'
    ),
    'created',
    'NOMINATIONS: a code can be added to one with an account'
  );

SELECT
  is (
    (
      SELECT
        array_agg(
          l.action
          ORDER BY
            l.id
        )
      FROM
        public.admin_audit_log l
      WHERE
        l.entity_id = pg_temp.id ('coded')
        AND l.action LIKE 'invitation%'
    ),
    ARRAY[
      'invitation.create',
      'invitation.reissue',
      'invitation.create'
    ],
    'NOMINATIONS: each code is recorded'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'SELECT public.admin_create_codes(%L, %L, %L, %L)',
        test_id ('project_a'),
        'organization',
        ARRAY[test_id ('org_a')],
        'add'
      )
    ),
    'OV017',
    'NOMINATIONS: a type the project does not register by code gets none'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      format(
        'SELECT public.admin_create_codes(%L, %L, %L, %L)',
        test_id ('project_a'),
        'candidate',
        ARRAY[test_id ('candidate_a')],
        'add'
      )
    ),
    '42501',
    'NOMINATIONS: a candidate makes no code'
  );

--------------------------------------------------------------------------------
-- Creating with a nomination and an invitation
--------------------------------------------------------------------------------
CREATE FUNCTION pg_temp.create_sql (p_nomination jsonb, p_invitation jsonb) RETURNS text LANGUAGE sql AS $fn$
  SELECT format('SELECT public.admin_create_contestant(%L, %L, %L::jsonb, %L::jsonb, %L::jsonb)', test_id('project_a'), 'candidates', '{"first_name":"Made","last_name":"Whole"}', p_nomination, p_invitation);
$fn$;

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      pg_temp.create_sql (
        pg_temp.nomination ('election_list', 'constituency'),
        '{"mode":"code"}'
      )
    ),
    'OV008',
    'NOMINATIONS: a refused nomination refuses the creation'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.candidates c
      WHERE
        c.last_name = 'Whole'
    ),
    0,
    'NOMINATIONS: and nothing is created'
  );

CREATE TEMP TABLE made AS
SELECT
  pg_temp.answer (
    pg_temp.create_sql (
      pg_temp.nomination (
        'election_list',
        'constituency',
        'organization',
        'org_a'
      ),
      '{"mode":"code"}'
    )
  ) AS value;

SELECT
  is (
    (
      SELECT
        public.invitation_code_status (test_id ('project_a'), m.value ->> 'code')
      FROM
        made m
    ),
    'valid',
    'NOMINATIONS: a candidate is created with a nomination and a code'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.nominations n,
        made m
      WHERE
        n.candidate_id = (m.value ->> 'id')::uuid
    ),
    1,
    'NOMINATIONS: with one nomination'
  );

SELECT
  is (
    (
      pg_temp.answer (
        pg_temp.create_sql (
          NULL,
          '{"mode":"email","email":"Made@Example.com"}'
        )
      )
    ) -> 'code',
    'null'::jsonb,
    'NOMINATIONS: an invitation by email answers no code'
  );

UPDATE public.app_settings
SET
  settings = jsonb_set(
    settings,
    '{contestantApp,servedEntityTypes,candidate,registrationModes}',
    '["code"]'
  )
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      pg_temp.create_sql (
        NULL,
        '{"mode":"email","email":"other@example.com"}'
      )
    ),
    'OV017',
    'NOMINATIONS: a mode the project does not allow is refused'
  );

UPDATE public.app_settings
SET
  settings = jsonb_set(
    settings,
    '{contestantApp,servedEntityTypes,candidate,registrationModes}',
    '["code", "email"]'
  )
WHERE
  project_id = test_id ('project_a');

--------------------------------------------------------------------------------
-- The people a selection reaches
--------------------------------------------------------------------------------
INSERT INTO
  public.invitations (
    project_id,
    scope,
    target_type,
    target_id,
    role,
    email
  )
VALUES
  (
    test_id ('project_a'),
    'entity',
    'candidate',
    pg_temp.id ('free'),
    'editor',
    'mailed@example.com'
  ),
  (
    test_id ('project_a'),
    'entity',
    'candidate',
    pg_temp.id ('free'),
    'editor',
    'second@example.com'
  );

SELECT
  is (
    pg_temp.answer (
      format(
        'SELECT public.admin_invitation_counts(%L, %L, %L)',
        test_id ('project_a'),
        'candidate',
        ARRAY[
          pg_temp.id ('coded'),
          pg_temp.id ('mailed'),
          pg_temp.id ('free'),
          test_id ('candidate_a'),
          test_id ('candidate_b')
        ]
      )
    ),
    '{"entities": 4, "accounts": 1, "codes": 1, "emails": 2, "addresses": 2}'::jsonb,
    'NOMINATIONS: the audience of a selection is counted'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
