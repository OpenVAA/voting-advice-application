-- 82-project-status.test.sql: what a project's lifecycle status closes, and who may change it
--
-- A project whose `status` is not `active` is closed to voters and locked to contestants whatever `open_for_voters` and its settings say: `project_open_for_voters` answers false, so anon reads none of its rows and none of its stored files; `private.project_contestant_editing` answers `locked`, so the entity's own editor is refused by `upsert_answers`, `update_entity_properties`, `set_entity_nominations` and `request_entity_name_change` (OV002), by the self-update policy and by the entity-scope storage write; and `private.project_contestant_app_closed` answers true, so no invitation is honoured and the identity provider registers no one. A project admin and a project editor still write. Setting the status back to `active` restores each, and `open_for_voters` is never written by a status change.
--
-- The same checks run for `suspended` and for `archived` from one function, between two runs of the checks for an active project. Every assertion's description begins with `PROJECT-STATUS: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, set_test_user, reset_role)
-- - 100-tenancy.sql (public.projects.status)
-- - 301-auth-functions.sql (project_open_for_voters, private.project_contestant_editing, private.project_contestant_app_closed, identity_provider_entity_types)
-- - 400-storage.sql (storage_path_can, storage_path_is_public)
-- - 503-entity-rpcs.sql, 506-invitation-rpcs.sql, 509-admin-nomination-review-rpcs.sql (the contestant writes and private.invitation_mode_allowed)
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (58);

SELECT
  create_test_data ();

-- =====================================================================
-- Instruments and identities
-- =====================================================================
-- The number of rows one statement affected, as the calling session ran it.
CREATE FUNCTION pg_temp.affected (p_sql text) RETURNS integer LANGUAGE plpgsql AS $fn$
DECLARE
  v_rows integer;
BEGIN
  EXECUTE p_sql;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows;
END;
$fn$;

-- A candidate's stored `updated_at`, read with owner rights so that the version handed to a write never depends on what the caller may read.
CREATE FUNCTION pg_temp.version_of (p_candidate_id uuid) RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $fn$
  SELECT c.updated_at FROM public.candidates c WHERE c.id = p_candidate_id;
$fn$;

-- What the three project helpers answer for one project, read as the owner: open for voters, the contestant editing word, the Contestant App closed.
CREATE FUNCTION pg_temp.helper_answers (p_project_id uuid) RETURNS text LANGUAGE sql AS $fn$
  SELECT format(
    '%s %s %s',
    public.project_open_for_voters(p_project_id),
    private.project_contestant_editing(p_project_id),
    private.project_contestant_app_closed(p_project_id)
  );
$fn$;

-- The rows of project A the calling role reads, one count per table.
CREATE FUNCTION pg_temp.visible_rows () RETURNS text LANGUAGE sql AS $fn$
  SELECT format(
    'app_settings=%s elections=%s question_categories=%s questions=%s constituencies=%s nominations=%s candidates=%s organizations=%s',
    (SELECT count(*) FROM public.app_settings WHERE project_id = public.test_id('project_a')),
    (SELECT count(*) FROM public.elections WHERE project_id = public.test_id('project_a')),
    (SELECT count(*) FROM public.question_categories WHERE project_id = public.test_id('project_a')),
    (SELECT count(*) FROM public.questions WHERE project_id = public.test_id('project_a')),
    (SELECT count(*) FROM public.constituencies WHERE project_id = public.test_id('project_a')),
    (SELECT count(*) FROM public.nominations WHERE project_id = public.test_id('project_a')),
    (SELECT count(*) FROM public.candidates WHERE project_id = public.test_id('project_a')),
    (SELECT count(*) FROM public.organizations WHERE project_id = public.test_id('project_a'))
  );
$fn$;

-- An open entity-scope invitation of project A, addressed to an address, as a row value: what private.invitation_mode_allowed is asked of.
CREATE FUNCTION pg_temp.email_invitation () RETURNS public.invitations LANGUAGE sql AS $fn$
  SELECT jsonb_populate_record(
    NULL::public.invitations,
    jsonb_build_object(
      'project_id', public.test_id('project_a'),
      'scope', 'entity',
      'target_type', 'candidate',
      'target_id', public.test_id('candidate_a'),
      'role', 'editor',
      'email', 'invitee@test.com'
    )
  );
$fn$;

-- The checks of an active project: the control row of every check of pg_temp.closed_checks.
CREATE FUNCTION pg_temp.active_checks (p_when text) RETURNS SETOF text LANGUAGE plpgsql AS $fn$
DECLARE
  v_a constant uuid := public.test_id('project_a');
  v_candidate constant uuid := public.test_id('candidate_a');
BEGIN
  PERFORM public.reset_role();

  RETURN NEXT is(
    pg_temp.helper_answers(v_a),
    't open f',
    format('PROJECT-STATUS: %s, project A is open for voters, open to contestant editing and its Contestant App is not closed', p_when)
  );

  RETURN NEXT is(
    private.invitation_mode_allowed(pg_temp.email_invitation()),
    true,
    format('PROJECT-STATUS: %s, an email invitation of a candidate is honoured', p_when)
  );

  PERFORM set_config('role', 'service_role', true);

  RETURN NEXT is(
    public.identity_provider_entity_types(v_a),
    ARRAY['candidate'],
    format('PROJECT-STATUS: %s, the identity provider may register a candidate', p_when)
  );

  PERFORM public.set_test_user('anon');

  RETURN NEXT is(
    public.project_open_for_voters(v_a),
    true,
    format('PROJECT-STATUS: %s, anon is answered that project A is open for voters', p_when)
  );

  RETURN NEXT ok(
    (SELECT count(*) FROM public.app_settings WHERE project_id = v_a) = 1
      AND EXISTS (SELECT 1 FROM public.elections WHERE project_id = v_a)
      AND EXISTS (SELECT 1 FROM public.questions WHERE project_id = v_a)
      AND EXISTS (SELECT 1 FROM public.nominations WHERE project_id = v_a),
    format('PROJECT-STATUS: %s, anon reads project A''s settings row and rows of its elections, questions and nominations', p_when)
  );

  RETURN NEXT is(
    format(
      '%s %s',
      public.storage_path_is_public(v_a::text, 'project', NULL),
      public.storage_path_is_public(v_a::text, 'candidates', v_candidate::text)
    ),
    't t',
    format('PROJECT-STATUS: %s, project A''s project-level path and its candidate''s path are public', p_when)
  );

  PERFORM public.set_test_user('authenticated', public.test_user_id('candidate_a'), public.test_user_grants('candidate_a'));

  RETURN NEXT lives_ok(
    format(
      $sql$SELECT public.upsert_answers ('candidate', %L, '{}'::jsonb, pg_temp.version_of (%L))$sql$,
      v_candidate,
      v_candidate
    ),
    format('PROJECT-STATUS: %s, the candidate''s own editor saves answers', p_when)
  );

  RETURN NEXT is(
    pg_temp.affected(format($sql$UPDATE public.candidates SET info = '{"en":"own"}'::jsonb WHERE id = %L$sql$, v_candidate)),
    1,
    format('PROJECT-STATUS: %s, the candidate''s own editor updates its row', p_when)
  );

  RETURN NEXT is(
    public.storage_path_can('entity', v_a::text, 'candidates', v_candidate::text, 'write'),
    true,
    format('PROJECT-STATUS: %s, the candidate''s own editor may write to the candidate''s storage path', p_when)
  );

  PERFORM public.reset_role();
END;
$fn$;

-- The checks of a project whose status is not active. It sets the status of project A, as the owner, and leaves it set.
CREATE FUNCTION pg_temp.closed_checks (p_status text) RETURNS SETOF text LANGUAGE plpgsql AS $fn$
DECLARE
  v_a constant uuid := public.test_id('project_a');
  v_candidate constant uuid := public.test_id('candidate_a');
BEGIN
  PERFORM public.reset_role();

  UPDATE public.projects SET status = p_status::public.project_status WHERE id = v_a;

  RETURN NEXT is(
    (SELECT p.open_for_voters FROM public.projects p WHERE p.id = v_a),
    true,
    format('PROJECT-STATUS: %s: open_for_voters still reads true on the row', p_status)
  );

  RETURN NEXT is(
    pg_temp.helper_answers(v_a),
    'f locked t',
    format('PROJECT-STATUS: %s: project A is not open for voters, contestant editing reads locked and the Contestant App reads closed', p_status)
  );

  RETURN NEXT is(
    private.invitation_mode_allowed(pg_temp.email_invitation()),
    false,
    format('PROJECT-STATUS: %s: an email invitation of a candidate is not honoured, though the settings allow the mode', p_status)
  );

  RETURN NEXT is(
    pg_temp.helper_answers(public.test_id('project_b')),
    current_setting('test.project_b_answers'),
    format('PROJECT-STATUS: %s: project B, in another account, answers as before', p_status)
  );

  PERFORM set_config('role', 'service_role', true);

  RETURN NEXT is(
    public.identity_provider_entity_types(v_a),
    ARRAY[]::text[],
    format('PROJECT-STATUS: %s: the identity provider may register no entity type', p_status)
  );

  PERFORM public.set_test_user('anon');

  RETURN NEXT is(
    public.project_open_for_voters(v_a),
    false,
    format('PROJECT-STATUS: %s: anon is answered that project A is not open for voters', p_status)
  );

  RETURN NEXT is(
    pg_temp.visible_rows(),
    'app_settings=0 elections=0 question_categories=0 questions=0 constituencies=0 nominations=0 candidates=0 organizations=0',
    format('PROJECT-STATUS: %s: anon reads no row of project A''s settings, structure, nominations or entities', p_status)
  );

  RETURN NEXT is(
    format(
      '%s %s',
      public.storage_path_is_public(v_a::text, 'project', NULL),
      public.storage_path_is_public(v_a::text, 'candidates', v_candidate::text)
    ),
    'f f',
    format('PROJECT-STATUS: %s: neither project A''s project-level path nor its candidate''s path is public', p_status)
  );

  PERFORM public.set_test_user('authenticated', public.test_user_id('candidate_b'), '[]'::jsonb);

  RETURN NEXT is(
    public.project_open_for_voters(v_a),
    false,
    format('PROJECT-STATUS: %s: a signed-in caller is answered that project A is not open for voters', p_status)
  );

  PERFORM public.set_test_user('authenticated', public.test_user_id('candidate_a'), public.test_user_grants('candidate_a'));

  RETURN NEXT throws_ok(
    format(
      $sql$SELECT public.upsert_answers ('candidate', %L, '{}'::jsonb, pg_temp.version_of (%L))$sql$,
      v_candidate,
      v_candidate
    ),
    'OV002',
    NULL,
    format('PROJECT-STATUS: %s: upsert_answers refuses the candidate''s own editor', p_status)
  );

  RETURN NEXT throws_ok(
    format(
      $sql$SELECT public.update_entity_properties ('candidate', %L, '{}'::jsonb, pg_temp.version_of (%L))$sql$,
      v_candidate,
      v_candidate
    ),
    'OV002',
    NULL,
    format('PROJECT-STATUS: %s: update_entity_properties refuses the candidate''s own editor', p_status)
  );

  RETURN NEXT throws_ok(
    format(
      $sql$SELECT public.set_entity_nominations ('candidate', %L, '[]'::jsonb, '{}'::jsonb)$sql$,
      v_candidate
    ),
    'OV002',
    NULL,
    format('PROJECT-STATUS: %s: set_entity_nominations refuses the candidate''s own editor', p_status)
  );

  RETURN NEXT throws_ok(
    format(
      $sql$SELECT public.request_entity_name_change (%L, 'candidate', %L, '{"first_name": "A", "last_name": "B"}'::jsonb)$sql$,
      v_a,
      v_candidate
    ),
    'OV002',
    NULL,
    format('PROJECT-STATUS: %s: request_entity_name_change refuses the candidate''s own editor', p_status)
  );

  RETURN NEXT is(
    pg_temp.affected(format($sql$UPDATE public.candidates SET info = '{"en":"own"}'::jsonb WHERE id = %L$sql$, v_candidate)),
    0,
    format('PROJECT-STATUS: %s: the candidate''s own editor updates no row of the candidate', p_status)
  );

  RETURN NEXT is(
    public.storage_path_can('entity', v_a::text, 'candidates', v_candidate::text, 'write'),
    false,
    format('PROJECT-STATUS: %s: the candidate''s own editor may not write to the candidate''s storage path', p_status)
  );

  PERFORM public.set_test_user('authenticated', public.test_user_id('admin_a'), public.test_user_grants('admin_a'));

  RETURN NEXT is(
    pg_temp.affected(format($sql$UPDATE public.candidates SET info = '{"en":"admin"}'::jsonb WHERE id = %L$sql$, v_candidate)),
    1,
    format('PROJECT-STATUS: %s: a project admin still updates the candidate', p_status)
  );

  RETURN NEXT is(
    pg_temp.affected(format($sql$UPDATE public.app_settings SET settings = settings WHERE project_id = %L$sql$, v_a)),
    1,
    format('PROJECT-STATUS: %s: a project admin still updates the project''s settings', p_status)
  );

  RETURN NEXT is(
    public.storage_path_can('project', v_a::text, 'project', NULL, 'write'),
    true,
    format('PROJECT-STATUS: %s: a project admin may still write to the project-level storage path', p_status)
  );

  PERFORM public.set_test_user('authenticated', 'cccccccc-cccc-cccc-cccc-000000000821');

  RETURN NEXT is(
    pg_temp.affected(format($sql$UPDATE public.candidates SET info = '{"en":"editor"}'::jsonb WHERE id = %L$sql$, v_candidate)),
    1,
    format('PROJECT-STATUS: %s: a project editor still updates the candidate', p_status)
  );

  PERFORM public.reset_role();
END;
$fn$;

-- Two identities the fixture lacks: a project editor of project A and an admin of account B.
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
    'cccccccc-cccc-cccc-cccc-000000000821',
    '00000000-0000-0000-0000-000000000000',
    'editor_a@test.com',
    '',
    'authenticated',
    'authenticated',
    now(),
    '{}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  ),
  (
    'cccccccc-cccc-cccc-cccc-000000000822',
    '00000000-0000-0000-0000-000000000000',
    'account_admin_b@test.com',
    '',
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
    'cccccccc-cccc-cccc-cccc-000000000821',
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  ),
  (
    'cccccccc-cccc-cccc-cccc-000000000822',
    'account',
    NULL,
    test_id ('account_b'),
    'admin'
  );

-- Project A's settings allow a candidate to register by email and through the identity provider, so every refusal below is the status's and not the settings'.
UPDATE public.app_settings
SET
  settings = settings || '{"contestantApp": {"servedEntityTypes": {"candidate": {"registrationModes": ["email", "identity_provider"]}}}}'::jsonb
WHERE
  project_id = test_id ('project_a');

SELECT
  set_config(
    'test.project_a_row',
    (
      SELECT
        (to_jsonb(p) - 'updated_at')::text
      FROM
        public.projects p
      WHERE
        p.id = test_id ('project_a')
    ),
    true
  ),
  set_config(
    'test.project_b_answers',
    pg_temp.helper_answers (test_id ('project_b')),
    true
  );

-- =====================================================================
-- Section 1: active, then suspended and archived, then active again
-- =====================================================================
SELECT
  pg_temp.active_checks ('while active');

SELECT
  checks.line
FROM
  unnest(ARRAY['suspended', 'archived']) WITH ORDINALITY AS wanted (status, n)
  CROSS JOIN LATERAL pg_temp.closed_checks (wanted.status) AS checks (line)
ORDER BY
  wanted.n;

UPDATE public.projects
SET
  status = 'active'
WHERE
  id = test_id ('project_a');

SELECT
  pg_temp.active_checks ('once active again');

SELECT
  is (
    (
      SELECT
        (to_jsonb(p) - 'updated_at')::text
      FROM
        public.projects p
      WHERE
        p.id = test_id ('project_a')
    ),
    current_setting('test.project_a_row'),
    'PROJECT-STATUS: after the round trip project A''s row is as it was, open_for_voters included'
  );

SELECT
  is (
    pg_temp.helper_answers (gen_random_uuid()),
    'f locked t',
    'PROJECT-STATUS: a project that does not exist is not open for voters, reads locked and reads closed'
  );

SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
