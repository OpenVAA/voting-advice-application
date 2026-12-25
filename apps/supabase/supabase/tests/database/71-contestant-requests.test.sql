-- 71-contestant-requests.test.sql: name-change requests, outcome notices, their dismissal, the admin nomination panel and the requested-name key
--
-- An entity's own editor records a name-change request for its confirmed candidate or organization through `request_entity_name_change`; a second request replaces the first, so one is pending per entity, and it dismisses the entity's undismissed decided name notice. Under `locked` the request is refused OV002, for an unconfirmed entity OV009; `nominationsLocked` admits it; an admin, a project editor and another entity's editor are refused 42501. The entity's editor and every holder of `project.edit_entities` read the pending request and the undismissed decided notices with their reasons through `get_entity_notices`; everyone else reads the empty answer, anon is refused by privilege, and a direct SELECT of public.contestant_requests returns another entity's editor, a parent organization's editor included, no row. `dismiss_contestant_notice` ends a decided notice without bumping any entity or nomination version. A decided parent notice ends when its nomination's parent or requested parent changes, a decided name notice when the entity's names change, and a pending name request is deleted when the names change to others than it asks for. `admin_get_nomination_panel` answers a holder of `project.edit_nominations` each nomination with its parent status, a parent an unprivileged account created reading `provisional` and one an admin created `linked`. The audit CHECK admits the review actions. Every assertion's description begins with `REQUESTS: `.
--
-- `updated_at` is set by a trigger to the transaction's start time, so the versions an unchanged-version assertion compares are first moved into the past with that trigger disabled.
--
-- The project editor is an auth user of this transaction only, as in 12-user-can.test.sql.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 110-admin-audit-log.sql (the audit CHECK)
-- - 111-contestant-requests.sql (public.contestant_requests, its triggers, private.requested_name_key)
-- - 302-rls.sql (the two SELECT policies of public.contestant_requests)
-- - 509-admin-nomination-review-rpcs.sql (the request, notice and panel functions, private.nomination_is_provisional)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (77);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- The project editor of project A.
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
    'cccccccc-cccc-cccc-cccc-0000000000e1',
    '00000000-0000-0000-0000-000000000000',
    'project_editor_a@test.com',
    crypt ('testpass', gen_salt ('bf')),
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
    'cccccccc-cccc-cccc-cccc-0000000000e1',
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  );

-- Two organizations of project A with unconfirmed nominations, one made by candidate_a2, which holds no privileged grant, and one made by admin_a, and a third with a confirmed nomination for a nomination to move to. candidate_a is nominated under the first two, and once more with a requested parent and none in the system.
INSERT INTO
  public.organizations (id, project_id, name, confirmed)
VALUES
  (
    'eeeeeeee-eeee-eeee-eeee-000000000001',
    test_id ('project_a'),
    '{"en": "Placeholder Party"}'::jsonb,
    false
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000000002',
    test_id ('project_a'),
    '{"en": "Admin Party"}'::jsonb,
    false
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000000003',
    test_id ('project_a'),
    '{"en": "Other Party"}'::jsonb,
    true
  );

INSERT INTO
  public.nominations (
    id,
    project_id,
    organization_id,
    election_id,
    constituency_id,
    election_round,
    confirmed,
    created_by
  )
VALUES
  (
    'eeeeeeee-eeee-eeee-eeee-000000000011',
    test_id ('project_a'),
    'eeeeeeee-eeee-eeee-eeee-000000000001',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    false,
    test_user_id ('candidate_a2')
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000000012',
    test_id ('project_a'),
    'eeeeeeee-eeee-eeee-eeee-000000000002',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    false,
    test_user_id ('admin_a')
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000000013',
    test_id ('project_a'),
    'eeeeeeee-eeee-eeee-eeee-000000000003',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    true,
    NULL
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
    custom_data,
    confirmed
  )
VALUES
  (
    'eeeeeeee-eeee-eeee-eeee-000000000021',
    test_id ('project_a'),
    test_id ('candidate_a'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    'eeeeeeee-eeee-eeee-eeee-000000000011',
    NULL,
    false
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000000022',
    test_id ('project_a'),
    test_id ('candidate_a'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    'eeeeeeee-eeee-eeee-eeee-000000000012',
    NULL,
    false
  ),
  (
    'eeeeeeee-eeee-eeee-eeee-000000000023',
    test_id ('project_a'),
    test_id ('candidate_a'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    NULL,
    '{"requestedParentOrganization": "Uusi Puolue"}'::jsonb,
    false
  );

-- Signs in one of the fixture's users, or the project editor as `editor`. Every grant is already in the table.
CREATE FUNCTION pg_temp.as_user (p_who text) RETURNS void LANGUAGE sql AS $fn$
  SELECT set_test_user (
    'authenticated',
    CASE WHEN p_who = 'editor' THEN 'cccccccc-cccc-cccc-cccc-0000000000e1'::uuid ELSE test_user_id (p_who) END,
    '[]'::jsonb
  );
$fn$;

-- Sets project A's `access.contestantEditing`, keeping every other member of the row.
CREATE FUNCTION pg_temp.set_editing (p_value text) RETURNS void LANGUAGE sql AS $fn$
  UPDATE public.app_settings
  SET settings = jsonb_recursive_merge(settings, jsonb_build_object('access', jsonb_build_object('contestantEditing', p_value)))
  WHERE project_id = public.test_id('project_a');
$fn$;

-- candidate_a's name request with these names.
CREATE FUNCTION pg_temp.request_names (p_first text, p_last text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT public.request_entity_name_change (
    public.test_id('project_a'),
    'candidate',
    public.test_id('candidate_a'),
    jsonb_build_object('first_name', p_first, 'last_name', p_last)
  );
$fn$;

-- A decided row, written as the fixture owner, since deciding is not this file's subject.
CREATE FUNCTION pg_temp.decided (
  p_kind text,
  p_status text,
  p_nomination_id uuid,
  p_reason text
) RETURNS uuid LANGUAGE sql AS $fn$
  INSERT INTO public.contestant_requests (project_id, candidate_id, nomination_id, kind, status, details, reason, decided_at)
  VALUES (
    public.test_id('project_a'),
    public.test_id('candidate_a'),
    p_nomination_id,
    p_kind,
    p_status,
    CASE p_kind
      WHEN 'name' THEN '{"first_name": "Old", "last_name": "Request"}'::jsonb
      ELSE '{"requested": "Uusi Puolue"}'::jsonb
    END,
    p_reason,
    now()
  )
  RETURNING id;
$fn$;

-- candidate_a's pending name requests, counted as the fixture owner.
CREATE FUNCTION pg_temp.pending_name_requests () RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $fn$
  SELECT count(*)::integer FROM public.contestant_requests r
  WHERE r.candidate_id = public.test_id('candidate_a') AND r.kind = 'name' AND r.status = 'pending';
$fn$;

-- Whether a row has been dismissed, read as the fixture owner.
CREATE FUNCTION pg_temp.dismissed (p_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $fn$
  SELECT r.dismissed_at IS NOT NULL FROM public.contestant_requests r WHERE r.id = p_id;
$fn$;

-- The parent status the panel reads for one nomination.
CREATE FUNCTION pg_temp.status_in (p_panel jsonb, p_id text) RETURNS text LANGUAGE sql IMMUTABLE AS $fn$
  SELECT x ->> 'parent_status' FROM jsonb_array_elements(p_panel) x WHERE x ->> 'id' = p_id;
$fn$;

-- Values this file reads under one role and compares under another.
CREATE TEMP TABLE reads (name text PRIMARY KEY, value jsonb);

GRANT ALL ON reads TO authenticated;

-- =====================================================================
-- The requested-name key
-- =====================================================================
SELECT
  is (
    private.requested_name_key ('  Uusi   Puolue '),
    'uusi puolue',
    'REQUESTS: requested_name_key trims, collapses inner white space and folds case'
  );

SELECT
  is (
    private.requested_name_key (E'Uusi\tPuolue'),
    private.requested_name_key ('uusi puolue'),
    'REQUESTS: requested_name_key treats a tab as a space'
  );

SELECT
  is (
    private.requested_name_key (E' Uusi\n Puolue'),
    'uusi puolue',
    'REQUESTS: requested_name_key folds a no-break space and a line break with the rest'
  );

SELECT
  ok (
    private.requested_name_key ('   ') IS NULL,
    'REQUESTS: requested_name_key of a blank name is NULL'
  );

SELECT
  ok (
    private.requested_name_key (NULL) IS NULL,
    'REQUESTS: requested_name_key of NULL is NULL'
  );

-- =====================================================================
-- The audit CHECK admits the review actions
-- =====================================================================
SELECT
  lives_ok (
    format(
      $$INSERT INTO public.admin_audit_log (project_id, actor_id, entity_type, entity_id, action) VALUES (%L, %L, 'candidate', %L, %L)$$,
      test_id ('project_a'),
      test_user_id ('admin_a'),
      test_id ('candidate_a'),
      a
    ),
    format('REQUESTS: the audit CHECK admits %s', a)
  )
FROM
  unnest(
    ARRAY[
      'nomination.confirm',
      'nomination.unconfirm',
      'nomination.symbol',
      'nomination.parent',
      'nomination.merge',
      'nomination.delete',
      'entity.create',
      'name.reject'
    ]
  ) AS a;

SELECT
  throws_ok (
    format(
      $$INSERT INTO public.admin_audit_log (project_id, actor_id, entity_type, entity_id, action) VALUES (%L, %L, 'candidate', %L, 'nomination.unknown')$$,
      test_id ('project_a'),
      test_user_id ('admin_a'),
      test_id ('candidate_a')
    ),
    '23514',
    NULL,
    'REQUESTS: the audit CHECK refuses an unknown action'
  );

-- =====================================================================
-- Recording a name request
-- =====================================================================
SELECT
  pg_temp.as_user ('candidate_a');

INSERT INTO
  reads
SELECT
  'first',
  pg_temp.request_names ('Alicia', 'Anders');

SELECT
  ok (
    (
      SELECT
        value ? 'id'
        AND value ? 'updated_at'
      FROM
        reads
      WHERE
        name = 'first'
    ),
    'REQUESTS: request_entity_name_change answers the candidate''s own editor the request''s id and version'
  );

INSERT INTO
  reads
SELECT
  'second',
  pg_temp.request_names ('  Alice ', 'Andersson');

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.contestant_requests r
      WHERE
        r.candidate_id = test_id ('candidate_a')
        AND r.kind = 'name'
        AND r.status = 'pending'
    ),
    1,
    'REQUESTS: a second request replaces the first, so one request is pending'
  );

SELECT
  is (
    (
      SELECT
        r.details
      FROM
        public.contestant_requests r
      WHERE
        r.candidate_id = test_id ('candidate_a')
        AND r.status = 'pending'
    ),
    '{"first_name": "Alice", "last_name": "Andersson"}'::jsonb,
    'REQUESTS: the pending request holds the second request''s names, trimmed'
  );

SELECT
  is (
    (
      SELECT
        r.id::text
      FROM
        public.contestant_requests r
      WHERE
        r.candidate_id = test_id ('candidate_a')
        AND r.status = 'pending'
    ),
    (
      SELECT
        value ->> 'id'
      FROM
        reads
      WHERE
        name = 'second'
    ),
    'REQUESTS: the id returned is the pending row''s'
  );

SELECT
  pg_temp.as_user ('candidate_a');

SELECT
  throws_ok (
    $$SELECT pg_temp.request_names ('  ', 'Andersson')$$,
    '22023',
    NULL,
    'REQUESTS: a blank first name is refused 22023'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.request_names ('Alice', repeat ('x', 201))$$,
    '22023',
    NULL,
    'REQUESTS: a last name over 200 characters is refused 22023'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.request_entity_name_change (%L, 'candidate', %L, '{"first_name": "A", "last_name": "B", "nickname": "C"}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('candidate_a')
    ),
    '22023',
    NULL,
    'REQUESTS: a key outside the candidate''s names is refused 22023'
  );

SELECT
  pg_temp.as_user ('organization_a');

SELECT
  throws_ok (
    format(
      $$SELECT public.request_entity_name_change (%L, 'organization', %L, '{"name": {"fi": "Uusi nimi"}}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('org_a')
    ),
    '22023',
    NULL,
    'REQUESTS: an organization name without the project default locale is refused 22023'
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.request_entity_name_change (%L, 'organization', %L, '{"name": {"en": "Party A Renamed", "fi": "Puolue A"}, "short_name": {"en": "PAR"}}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('org_a')
    ),
    'REQUESTS: an organization''s own editor records a request for its name and short name'
  );

-- =====================================================================
-- Who may record a request, and under which lock
-- =====================================================================
SELECT
  pg_temp.as_user ('candidate_b');

SELECT
  throws_ok (
    format(
      $$SELECT public.request_entity_name_change (%L, 'candidate', %L, '{"first_name": "Bob", "last_name": "Brown"}'::jsonb)$$,
      test_id ('project_b'),
      test_id ('candidate_b')
    ),
    'OV009',
    NULL,
    'REQUESTS: a request for an unconfirmed entity is refused OV009'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.request_names ('Not', 'Mine')$$,
    '42501',
    NULL,
    'REQUESTS: another entity''s editor is refused 42501'
  );

SELECT
  reset_role ();

SELECT
  pg_temp.set_editing ('locked');

SELECT
  pg_temp.as_user ('candidate_a');

SELECT
  throws_ok (
    $$SELECT pg_temp.request_names ('Alice', 'Locked')$$,
    'OV002',
    NULL,
    'REQUESTS: a request under `locked` is refused OV002'
  );

SELECT
  reset_role ();

SELECT
  pg_temp.set_editing ('nominationsLocked');

SELECT
  pg_temp.as_user ('candidate_a');

SELECT
  lives_ok (
    $$SELECT pg_temp.request_names ('Alice', 'Andersson')$$,
    'REQUESTS: a request under `nominationsLocked` is admitted'
  );

SELECT
  reset_role ();

SELECT
  pg_temp.set_editing ('open');

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  throws_ok (
    $$SELECT pg_temp.request_names ('Admin', 'Made')$$,
    '42501',
    NULL,
    'REQUESTS: a project admin is refused 42501'
  );

SELECT
  pg_temp.as_user ('editor');

SELECT
  throws_ok (
    $$SELECT pg_temp.request_names ('Editor', 'Made')$$,
    '42501',
    NULL,
    'REQUESTS: a project editor is refused 42501'
  );

-- =====================================================================
-- Reading the pending request
-- =====================================================================
SELECT
  pg_temp.as_user ('candidate_a');

INSERT INTO
  reads
SELECT
  'notices',
  public.get_entity_notices (
    test_id ('project_a'),
    'candidate',
    test_id ('candidate_a')
  );

SELECT
  is (
    (
      SELECT
        value -> 'pending' -> 'requested'
      FROM
        reads
      WHERE
        name = 'notices'
    ),
    '{"first_name": "Alice", "last_name": "Andersson"}'::jsonb,
    'REQUESTS: get_entity_notices answers the entity''s own editor its pending request'
  );

SELECT
  is (
    (
      SELECT
        jsonb_array_length(value -> 'notices')
      FROM
        reads
      WHERE
        name = 'notices'
    ),
    0,
    'REQUESTS: with nothing decided the notices are an empty array'
  );

SELECT
  ok (
    (
      SELECT
        count(*) >= 1
      FROM
        public.contestant_requests r
      WHERE
        r.candidate_id = test_id ('candidate_a')
    ),
    'REQUESTS: the entity''s own editor selects its rows of contestant_requests'
  );

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  is (
    public.get_entity_notices (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a')
    ),
    (
      SELECT
        value
      FROM
        reads
      WHERE
        name = 'notices'
    ),
    'REQUESTS: get_entity_notices answers a project admin what the entity''s editor reads'
  );

SELECT
  pg_temp.as_user ('account_admin_a');

SELECT
  is (
    public.get_entity_notices (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a')
    ),
    (
      SELECT
        value
      FROM
        reads
      WHERE
        name = 'notices'
    ),
    'REQUESTS: get_entity_notices answers an account admin'
  );

SELECT
  pg_temp.as_user ('super_admin');

SELECT
  is (
    public.get_entity_notices (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a')
    ),
    (
      SELECT
        value
      FROM
        reads
      WHERE
        name = 'notices'
    ),
    'REQUESTS: get_entity_notices answers a global admin'
  );

SELECT
  pg_temp.as_user ('editor');

SELECT
  is (
    public.get_entity_notices (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a')
    ),
    (
      SELECT
        value
      FROM
        reads
      WHERE
        name = 'notices'
    ),
    'REQUESTS: get_entity_notices answers a project editor'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.contestant_requests r
      WHERE
        r.candidate_id = test_id ('candidate_a')
    ),
    1,
    'REQUESTS: a project editor selects the project''s rows of contestant_requests'
  );

SELECT
  pg_temp.as_user ('admin_b');

SELECT
  ok (
    public.get_entity_notices (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a')
    ) = '{"pending": null, "notices": []}'::jsonb,
    'REQUESTS: get_entity_notices answers another project''s admin the empty answer'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.contestant_requests
    ),
    0,
    'REQUESTS: another project''s admin selects no row of contestant_requests'
  );

SELECT
  pg_temp.as_user ('candidate_b');

SELECT
  ok (
    public.get_entity_notices (NULL, 'candidate', test_id ('candidate_b')) = '{"pending": null, "notices": []}'::jsonb,
    'REQUESTS: get_entity_notices answers a NULL parameter the empty answer'
  );

SELECT
  ok (
    public.get_entity_notices (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a')
    ) = '{"pending": null, "notices": []}'::jsonb,
    'REQUESTS: get_entity_notices answers another entity''s editor the empty answer'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.contestant_requests
    ),
    0,
    'REQUESTS: another entity''s editor selects no row of contestant_requests'
  );

SELECT
  pg_temp.as_user ('organization_a');

SELECT
  ok (
    public.get_entity_notices (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a')
    ) = '{"pending": null, "notices": []}'::jsonb,
    'REQUESTS: get_entity_notices answers the editor of the candidate''s parent organization the empty answer'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.contestant_requests r
      WHERE
        r.candidate_id = test_id ('candidate_a')
    ),
    0,
    'REQUESTS: the editor of the candidate''s parent organization selects none of the candidate''s rows'
  );

SELECT
  reset_role ();

SELECT
  ok (
    NOT has_table_privilege('anon', 'public.contestant_requests', 'SELECT')
    AND NOT has_table_privilege(
      'authenticated',
      'public.contestant_requests',
      'INSERT'
    )
    AND NOT has_table_privilege(
      'authenticated',
      'public.contestant_requests',
      'UPDATE'
    )
    AND NOT has_table_privilege(
      'authenticated',
      'public.contestant_requests',
      'DELETE'
    ),
    'REQUESTS: anon cannot select contestant_requests and authenticated cannot write it'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'public.request_entity_name_change(uuid, public.entity_type, uuid, jsonb)',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'anon',
      'public.dismiss_contestant_notice(uuid, uuid)',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'anon',
      'public.get_entity_notices(uuid, public.entity_type, uuid)',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'anon',
      'public.admin_get_nomination_panel(uuid, public.entity_type, uuid)',
      'EXECUTE'
    ),
    'REQUESTS: anon cannot execute the four request, notice and panel functions'
  );

-- =====================================================================
-- Decided notices and their dismissal
-- =====================================================================
-- The candidate's and its nomination's versions are moved into the past, so an unchanged version is told from one bumped in this transaction. The deferred parent rule is checked first: a table with pending trigger events cannot be altered.
SET CONSTRAINTS ALL IMMEDIATE;

ALTER TABLE public.candidates DISABLE TRIGGER set_updated_at;

ALTER TABLE public.candidates DISABLE TRIGGER enforce_row_version;

ALTER TABLE public.nominations DISABLE TRIGGER set_updated_at;

UPDATE public.candidates
SET
  updated_at = '2020-01-01T00:00:00Z'
WHERE
  id = test_id ('candidate_a');

UPDATE public.nominations
SET
  updated_at = '2020-01-01T00:00:00Z'
WHERE
  id = test_id ('nomination_cand_a');

ALTER TABLE public.candidates ENABLE TRIGGER set_updated_at;

ALTER TABLE public.candidates ENABLE TRIGGER enforce_row_version;

ALTER TABLE public.nominations ENABLE TRIGGER set_updated_at;

INSERT INTO
  reads
SELECT
  'name_notice',
  to_jsonb(
    pg_temp.decided ('name', 'rejected', NULL, 'Not a legal name')
  );

INSERT INTO
  reads
SELECT
  'parent_notice',
  to_jsonb(
    pg_temp.decided (
      'parent',
      'rejected',
      test_id ('nomination_cand_a'),
      'No such party'
    )
  );

SELECT
  pg_temp.as_user ('candidate_a');

SELECT
  is (
    (
      SELECT
        n ->> 'reason'
      FROM
        jsonb_array_elements(
          public.get_entity_notices (
            test_id ('project_a'),
            'candidate',
            test_id ('candidate_a')
          ) -> 'notices'
        ) n
      WHERE
        n ->> 'kind' = 'name'
    ),
    'Not a legal name',
    'REQUESTS: a decided name notice is read with its reason'
  );

SELECT
  is (
    (
      SELECT
        n ->> 'nomination_id'
      FROM
        jsonb_array_elements(
          public.get_entity_notices (
            test_id ('project_a'),
            'candidate',
            test_id ('candidate_a')
          ) -> 'notices'
        ) n
      WHERE
        n ->> 'kind' = 'parent'
    ),
    test_id ('nomination_cand_a')::text,
    'REQUESTS: a decided parent notice is read with its nomination'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.dismiss_contestant_notice (%L, %L)$$,
      test_id ('project_a'),
      (
        SELECT
          r.id
        FROM
          public.contestant_requests r
        WHERE
          r.candidate_id = test_id ('candidate_a')
          AND r.status = 'pending'
      )
    ),
    '22023',
    NULL,
    'REQUESTS: a pending request cannot be dismissed'
  );

SELECT
  pg_temp.as_user ('candidate_b');

SELECT
  throws_ok (
    format(
      $$SELECT public.dismiss_contestant_notice (%L, %L)$$,
      test_id ('project_a'),
      (
        SELECT
          value #>> '{}'
        FROM
          reads
        WHERE
          name = 'name_notice'
      )
    ),
    '42501',
    NULL,
    'REQUESTS: another entity''s editor cannot dismiss a notice'
  );

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  throws_ok (
    format(
      $$SELECT public.dismiss_contestant_notice (%L, %L)$$,
      test_id ('project_a'),
      (
        SELECT
          value #>> '{}'
        FROM
          reads
        WHERE
          name = 'name_notice'
      )
    ),
    '42501',
    NULL,
    'REQUESTS: a project admin cannot dismiss the contestant''s notice'
  );

SELECT
  pg_temp.as_user ('candidate_a');

SELECT
  lives_ok (
    format(
      $$SELECT public.dismiss_contestant_notice (%L, %L)$$,
      test_id ('project_a'),
      (
        SELECT
          value #>> '{}'
        FROM
          reads
        WHERE
          name = 'name_notice'
      )
    ),
    'REQUESTS: the entity''s own editor dismisses a decided name notice'
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.dismiss_contestant_notice (%L, %L)$$,
      test_id ('project_a'),
      (
        SELECT
          value #>> '{}'
        FROM
          reads
        WHERE
          name = 'parent_notice'
      )
    ),
    'REQUESTS: the entity''s own editor dismisses a decided parent notice'
  );

SELECT
  is (
    jsonb_array_length(
      public.get_entity_notices (
        test_id ('project_a'),
        'candidate',
        test_id ('candidate_a')
      ) -> 'notices'
    ),
    0,
    'REQUESTS: a dismissed notice is no longer read'
  );

SELECT
  reset_role ();

SELECT
  ok (
    pg_temp.dismissed (
      (
        SELECT
          (value #>> '{}')::uuid
        FROM
          reads
        WHERE
          name = 'name_notice'
      )
    ),
    'REQUESTS: dismissing sets dismissed_at'
  );

SELECT
  is (
    (
      SELECT
        updated_at
      FROM
        public.candidates
      WHERE
        id = test_id ('candidate_a')
    ),
    '2020-01-01T00:00:00Z'::timestamptz,
    'REQUESTS: dismissing leaves the candidate''s version unchanged'
  );

SELECT
  is (
    (
      SELECT
        updated_at
      FROM
        public.nominations
      WHERE
        id = test_id ('nomination_cand_a')
    ),
    '2020-01-01T00:00:00Z'::timestamptz,
    'REQUESTS: dismissing leaves the nomination''s version unchanged'
  );

-- A new request ends the entity's decided name notice.
INSERT INTO
  reads
SELECT
  'approved_notice',
  to_jsonb(pg_temp.decided ('name', 'approved', NULL, NULL));

SELECT
  pg_temp.as_user ('candidate_a');

SELECT
  pg_temp.request_names ('Alice', 'Again');

SELECT
  reset_role ();

SELECT
  ok (
    pg_temp.dismissed (
      (
        SELECT
          (value #>> '{}')::uuid
        FROM
          reads
        WHERE
          name = 'approved_notice'
      )
    ),
    'REQUESTS: a new request dismisses the entity''s decided name notice'
  );

-- =====================================================================
-- The admin nomination panel
-- =====================================================================
SELECT
  pg_temp.as_user ('admin_a');

INSERT INTO
  reads
SELECT
  'panel',
  public.admin_get_nomination_panel (
    test_id ('project_a'),
    'candidate',
    test_id ('candidate_a')
  );

SELECT
  is (
    (
      SELECT
        jsonb_array_length(value)
      FROM
        reads
      WHERE
        name = 'panel'
    ),
    4,
    'REQUESTS: admin_get_nomination_panel answers a project admin every nomination of the candidate'
  );

SELECT
  is (
    (
      SELECT
        pg_temp.status_in (value, test_id ('nomination_cand_a')::text)
      FROM
        reads
      WHERE
        name = 'panel'
    ),
    'linked',
    'REQUESTS: a nomination under a confirmed parent reads `linked`'
  );

SELECT
  is (
    (
      SELECT
        pg_temp.status_in (value, 'eeeeeeee-eeee-eeee-eeee-000000000023')
      FROM
        reads
      WHERE
        name = 'panel'
    ),
    'requested',
    'REQUESTS: a nomination with a requested parent reads `requested`'
  );

SELECT
  is (
    (
      SELECT
        pg_temp.status_in (value, 'eeeeeeee-eeee-eeee-eeee-000000000021')
      FROM
        reads
      WHERE
        name = 'panel'
    ),
    'provisional',
    'REQUESTS: a nomination under an unconfirmed parent an unprivileged account created reads `provisional`'
  );

SELECT
  is (
    (
      SELECT
        pg_temp.status_in (value, 'eeeeeeee-eeee-eeee-eeee-000000000022')
      FROM
        reads
      WHERE
        name = 'panel'
    ),
    'linked',
    'REQUESTS: a nomination under an unconfirmed parent an admin created reads `linked`'
  );

SELECT
  ok (
    (
      SELECT
        bool_and(
          x ? 'confirmed'
          AND x ? 'updated_at'
          AND x ? 'election_symbol'
          AND x ? 'parent_nomination_id'
          AND x ? 'parent_confirmed'
          AND x ? 'parent_required'
        )
      FROM
        reads,
        jsonb_array_elements(value) x
      WHERE
        name = 'panel'
    ),
    'REQUESTS: each panel element carries its confirmation, version, symbol and parent keys'
  );

SELECT
  pg_temp.as_user ('editor');

SELECT
  ok (
    public.admin_get_nomination_panel (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a')
    ) IS NOT NULL,
    'REQUESTS: admin_get_nomination_panel answers a project editor'
  );

SELECT
  pg_temp.as_user ('candidate_a');

SELECT
  ok (
    public.admin_get_nomination_panel (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a')
    ) IS NULL,
    'REQUESTS: admin_get_nomination_panel answers the entity''s own editor NULL'
  );

SELECT
  pg_temp.as_user ('admin_b');

SELECT
  ok (
    public.admin_get_nomination_panel (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a')
    ) IS NULL,
    'REQUESTS: admin_get_nomination_panel answers another project''s admin NULL'
  );

SELECT
  reset_role ();

SELECT
  ok (
    private.nomination_is_provisional (
      (
        SELECT
          n
        FROM
          public.nominations n
        WHERE
          n.id = 'eeeeeeee-eeee-eeee-eeee-000000000011'
      )
    ),
    'REQUESTS: nomination_is_provisional holds for an unconfirmed parent an unprivileged account created'
  );

SELECT
  ok (
    NOT private.nomination_is_provisional (
      (
        SELECT
          n
        FROM
          public.nominations n
        WHERE
          n.id = 'eeeeeeee-eeee-eeee-eeee-000000000012'
      )
    ),
    'REQUESTS: nomination_is_provisional does not hold for an unconfirmed parent an admin created'
  );

-- =====================================================================
-- A notice ends when the contestant changes the field
-- =====================================================================
INSERT INTO
  reads
SELECT
  'parent_a',
  to_jsonb(
    pg_temp.decided (
      'parent',
      'rejected',
      test_id ('nomination_cand_a'),
      NULL
    )
  );

INSERT INTO
  reads
SELECT
  'parent_req',
  to_jsonb(
    pg_temp.decided (
      'parent',
      'rejected',
      'eeeeeeee-eeee-eeee-eeee-000000000023',
      NULL
    )
  );

INSERT INTO
  reads
SELECT
  'name_b',
  to_jsonb(pg_temp.decided ('name', 'rejected', NULL, NULL));

UPDATE public.nominations
SET
  election_symbol = '42'
WHERE
  id = test_id ('nomination_cand_a');

SELECT
  ok (
    NOT pg_temp.dismissed (
      (
        SELECT
          (value #>> '{}')::uuid
        FROM
          reads
        WHERE
          name = 'parent_a'
      )
    ),
    'REQUESTS: a change of the symbol alone leaves the parent notice'
  );

UPDATE public.nominations
SET
  parent_nomination_id = 'eeeeeeee-eeee-eeee-eeee-000000000013'
WHERE
  id = test_id ('nomination_cand_a');

SELECT
  ok (
    pg_temp.dismissed (
      (
        SELECT
          (value #>> '{}')::uuid
        FROM
          reads
        WHERE
          name = 'parent_a'
      )
    ),
    'REQUESTS: a change of the parent nomination dismisses the parent notice'
  );

UPDATE public.nominations
SET
  custom_data = custom_data || '{"note": "unrelated"}'::jsonb
WHERE
  id = 'eeeeeeee-eeee-eeee-eeee-000000000023';

SELECT
  ok (
    NOT pg_temp.dismissed (
      (
        SELECT
          (value #>> '{}')::uuid
        FROM
          reads
        WHERE
          name = 'parent_req'
      )
    ),
    'REQUESTS: a change of another custom_data key leaves the parent notice'
  );

UPDATE public.nominations
SET
  custom_data = jsonb_set(
    custom_data,
    '{requestedParentOrganization}',
    '"Toinen Puolue"'
  )
WHERE
  id = 'eeeeeeee-eeee-eeee-eeee-000000000023';

SELECT
  ok (
    pg_temp.dismissed (
      (
        SELECT
          (value #>> '{}')::uuid
        FROM
          reads
        WHERE
          name = 'parent_req'
      )
    ),
    'REQUESTS: a change of the requested parent dismisses the parent notice'
  );

UPDATE public.candidates
SET
  answers = '{}'::jsonb
WHERE
  id = test_id ('candidate_a');

SELECT
  ok (
    NOT pg_temp.dismissed (
      (
        SELECT
          (value #>> '{}')::uuid
        FROM
          reads
        WHERE
          name = 'name_b'
      )
    ),
    'REQUESTS: a change of the answers alone leaves the name notice'
  );

UPDATE public.candidates
SET
  first_name = 'Alicia'
WHERE
  id = test_id ('candidate_a');

SELECT
  ok (
    pg_temp.dismissed (
      (
        SELECT
          (value #>> '{}')::uuid
        FROM
          reads
        WHERE
          name = 'name_b'
      )
    ),
    'REQUESTS: a change of the first name dismisses the name notice'
  );

SELECT
  is (
    pg_temp.pending_name_requests (),
    0,
    'REQUESTS: a change of the names to others than the pending request asks for deletes the request'
  );

-- A request whose names the entity then takes is left for the administrator to decide.
SELECT
  pg_temp.as_user ('candidate_a');

SELECT
  pg_temp.request_names ('Bea', 'Banner');

SELECT
  reset_role ();

UPDATE public.candidates
SET
  first_name = 'Bea',
  last_name = 'Banner'
WHERE
  id = test_id ('candidate_a');

SELECT
  is (
    pg_temp.pending_name_requests (),
    1,
    'REQUESTS: a change of the names to the ones the pending request asks for leaves the request'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
