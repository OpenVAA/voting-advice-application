-- 69-admin-privileged-invitations.test.sql: an address an open invitation promises more than contestant editing is privileged
--
-- `private.admin_address_privileged` counts an open invitation of any project, addressed to the address as its `email` or as a code row's pending address, that promises anything other than an entity-scope editor grant on a candidate or an organization of the project. `admin_contestant_account`, `admin_identifier_reveal`, `admin_link_request` (both paths) and `admin_address_change_check` (the account and the new address) refuse or report such an address as `privileged`. A claimed or expired invitation, and an editor invitation on another contestant of the same project, do not count. Every assertion's description begins with `ADMIN-PRIVILEGED-INVITATIONS: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, reset_role)
-- - 506-invitation-rpcs.sql (private.access_throttle, private.email_link_slot_key)
-- - 508-admin-contestant-service-rpcs.sql (the functions under test)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (22);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- Project A allows candidates to register with email, so its candidate invitations are honoured and a link for one is refused only as privileged.
UPDATE app_settings
SET
  settings = settings || '{"contestantApp": {"servedEntityTypes": {"candidate": {"registrationModes": ["email", "code"]}}}}'::jsonb
WHERE
  project_id = test_id ('project_a');

CREATE TEMP TABLE ids (k text PRIMARY KEY, v uuid NOT NULL);

INSERT INTO
  ids (k, v)
VALUES
  ('cand_x', '69696969-0000-0000-0000-000000000001'),
  ('inv_x', '69696969-0000-0000-0000-000000000002'),
  ('inv_p', '69696969-0000-0000-0000-000000000003'),
  (
    'inv_code_b',
    '69696969-0000-0000-0000-000000000004'
  ),
  (
    'inv_a2_admin',
    '69696969-0000-0000-0000-000000000005'
  );

GRANT
SELECT
  ON ids TO service_role;

CREATE FUNCTION pg_temp.tid (p_key text) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT v FROM ids WHERE k = p_key;
$$;

GRANT
EXECUTE ON FUNCTION pg_temp.tid (text) TO service_role;

-- cand_x has no account. Its two open invitations go to an address that project B has also invited as its admin, and to an address that a code of project B is bound to.
INSERT INTO
  candidates (id, project_id, first_name, last_name)
VALUES
  (
    pg_temp.tid ('cand_x'),
    test_id ('project_a'),
    'Xavier',
    'Invited'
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
    pg_temp.tid ('inv_x'),
    test_id ('project_a'),
    'entity',
    'candidate',
    pg_temp.tid ('cand_x'),
    'editor',
    'outsider@example.org'
  ),
  (
    pg_temp.tid ('inv_p'),
    test_id ('project_a'),
    'entity',
    'candidate',
    pg_temp.tid ('cand_x'),
    'editor',
    'pending@example.org'
  ),
  (
    gen_random_uuid(),
    test_id ('project_b'),
    'project',
    NULL,
    test_id ('project_b'),
    'admin',
    'outsider@example.org'
  ),
  (
    pg_temp.tid ('inv_a2_admin'),
    test_id ('project_b'),
    'project',
    NULL,
    test_id ('project_b'),
    'admin',
    'candidate_a2@test.com'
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
    pg_temp.tid ('inv_code_b'),
    test_id ('project_b'),
    'entity',
    'candidate',
    test_id ('candidate_b'),
    'editor'
  );

UPDATE public.invitations
SET
  pending_email = 'pending@example.org',
  pending_email_at = now()
WHERE
  id = pg_temp.tid ('inv_code_b');

-- Controls: a claimed project-B admin invitation, an expired one, and a project-A editor invitation on another candidate.
INSERT INTO
  public.invitations (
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
    test_id ('project_b'),
    'project',
    NULL,
    test_id ('project_b'),
    'admin',
    'claimed@example.org',
    NULL,
    now()
  ),
  (
    test_id ('project_b'),
    'project',
    NULL,
    test_id ('project_b'),
    'admin',
    'expired@example.org',
    now() - interval '1 day',
    NULL
  ),
  (
    test_id ('project_a'),
    'entity',
    'candidate',
    test_id ('candidate_a2'),
    'editor',
    'samecontest@example.org',
    NULL,
    NULL
  ),
  (
    test_id ('project_a'),
    'entity',
    'faction',
    test_id ('faction_a'),
    'editor',
    'faction@example.org',
    NULL,
    NULL
  );

SELECT
  set_config('role', 'service_role', true);

-- =====================================================================
-- ACCOUNT: an account whose address another project invited as its admin
-- =====================================================================
SELECT
  is (
    public.admin_contestant_account (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a2'),
      NULL,
      10,
      test_user_id ('admin_a')
    ) -> 'accounts' -> 0 ->> 'privileged',
    'true',
    'ADMIN-PRIVILEGED-INVITATIONS: an account whose address holds another project''s open admin invitation reads privileged'
  );

SELECT
  is (
    public.admin_identifier_reveal (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a2'),
      test_user_id ('candidate_a2'),
      test_user_id ('admin_a')
    ),
    '{"refused":"privileged"}'::jsonb,
    'ADMIN-PRIVILEGED-INVITATIONS: a reveal for that account is refused privileged'
  );

SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a2'),
      test_user_id ('candidate_a2'),
      NULL,
      'copy'
    ),
    '{"refused":"privileged"}'::jsonb,
    'ADMIN-PRIVILEGED-INVITATIONS: a copied link for that account is refused privileged'
  );

SELECT
  is (
    public.admin_address_change_check (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a2'),
      test_user_id ('candidate_a2'),
      'fresh@example.org'
    ),
    '{"refused":"privileged"}'::jsonb,
    'ADMIN-PRIVILEGED-INVITATIONS: an address change for that account is refused privileged'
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
    ) -> 'accounts' -> 0 ->> 'privileged',
    'false',
    'ADMIN-PRIVILEGED-INVITATIONS: an account whose address holds no such invitation reads not privileged'
  );

-- =====================================================================
-- LINK: an invitation whose address another project invited
-- =====================================================================
SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_x'),
      NULL,
      pg_temp.tid ('inv_x'),
      'copy'
    ),
    '{"refused":"privileged"}'::jsonb,
    'ADMIN-PRIVILEGED-INVITATIONS: a copied link for an invitation whose address another project invited as admin is refused privileged'
  );

SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_x'),
      NULL,
      pg_temp.tid ('inv_x'),
      'send'
    ),
    '{"refused":"privileged"}'::jsonb,
    'ADMIN-PRIVILEGED-INVITATIONS: a sent link for that invitation is refused privileged'
  );

SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_x'),
      NULL,
      pg_temp.tid ('inv_p'),
      'copy'
    ),
    '{"refused":"privileged"}'::jsonb,
    'ADMIN-PRIVILEGED-INVITATIONS: a link for an invitation whose address is another project''s code''s pending address is refused privileged'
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
          private.email_link_slot_key (test_id ('project_a'), 'outsider@example.org'),
          private.email_link_slot_key (test_id ('project_a'), 'pending@example.org')
        )
    ),
    0,
    'ADMIN-PRIVILEGED-INVITATIONS: the refused links took no throttle slot'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        entity_id IN (pg_temp.tid ('cand_x'), test_id ('candidate_a2'))
    ),
    0,
    'ADMIN-PRIVILEGED-INVITATIONS: the refusals wrote no audit row'
  );

SELECT
  set_config('role', 'service_role', true);

-- =====================================================================
-- ADDRESS CHECK: the new address
-- =====================================================================
SELECT
  is (
    public.admin_address_change_check (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a'),
      test_user_id ('candidate_a'),
      ' Outsider@Example.org '
    ),
    '{"refused":"privileged"}'::jsonb,
    'ADMIN-PRIVILEGED-INVITATIONS: a new address another project invited as admin is refused privileged'
  );

SELECT
  is (
    public.admin_address_change_check (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a'),
      test_user_id ('candidate_a'),
      'pending@example.org'
    ),
    '{"refused":"privileged"}'::jsonb,
    'ADMIN-PRIVILEGED-INVITATIONS: a new address that is another project''s code''s pending address is refused privileged'
  );

SELECT
  is (
    public.admin_address_change_check (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a'),
      test_user_id ('candidate_a'),
      'faction@example.org'
    ),
    '{"refused":"privileged"}'::jsonb,
    'ADMIN-PRIVILEGED-INVITATIONS: a new address invited to edit a faction of the same project is refused privileged'
  );

SELECT
  is (
    public.admin_address_change_check (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a'),
      test_user_id ('candidate_a'),
      'claimed@example.org'
    ) ->> 'old_email',
    'candidate_a@test.com',
    'ADMIN-PRIVILEGED-INVITATIONS: a new address whose admin invitation was claimed is admitted'
  );

SELECT
  is (
    public.admin_address_change_check (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a'),
      test_user_id ('candidate_a'),
      'expired@example.org'
    ) ->> 'old_email',
    'candidate_a@test.com',
    'ADMIN-PRIVILEGED-INVITATIONS: a new address whose admin invitation expired is admitted'
  );

SELECT
  is (
    public.admin_address_change_check (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a'),
      test_user_id ('candidate_a'),
      'samecontest@example.org'
    ) ->> 'old_email',
    'candidate_a@test.com',
    'ADMIN-PRIVILEGED-INVITATIONS: a new address invited to edit another candidate of the same project is admitted'
  );

SELECT
  is (
    public.admin_address_change_check (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a'),
      test_user_id ('candidate_a'),
      'nobody@example.org'
    ) ->> 'old_email',
    'candidate_a@test.com',
    'ADMIN-PRIVILEGED-INVITATIONS: a new address no invitation names is admitted'
  );

-- =====================================================================
-- CONTROLS: the invitation is the cause
-- =====================================================================
SELECT
  reset_role ();

DELETE FROM public.invitations
WHERE
  project_id = test_id ('project_b')
  AND email = 'outsider@example.org';

UPDATE public.invitations
SET
  pending_email = NULL,
  pending_email_at = NULL
WHERE
  id = pg_temp.tid ('inv_code_b');

UPDATE public.invitations
SET
  expires_at = now() - interval '1 second'
WHERE
  id = pg_temp.tid ('inv_a2_admin');

SELECT
  set_config('role', 'service_role', true);

SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_x'),
      NULL,
      pg_temp.tid ('inv_x'),
      'copy'
    ),
    '{"email":"outsider@example.org","mail":"sign-in"}'::jsonb,
    'ADMIN-PRIVILEGED-INVITATIONS: once the other project''s invitation is gone the link for the invitation is admitted'
  );

SELECT
  is (
    public.admin_link_request (
      test_id ('project_a'),
      'candidate',
      pg_temp.tid ('cand_x'),
      NULL,
      pg_temp.tid ('inv_p'),
      'copy'
    ),
    '{"email":"pending@example.org","mail":"sign-in"}'::jsonb,
    'ADMIN-PRIVILEGED-INVITATIONS: once the code is unbound from the address the link for the invitation is admitted'
  );

SELECT
  is (
    public.admin_contestant_account (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a2'),
      NULL,
      10,
      test_user_id ('admin_a')
    ) -> 'accounts' -> 0 ->> 'privileged',
    'false',
    'ADMIN-PRIVILEGED-INVITATIONS: once the admin invitation expired the account reads not privileged'
  );

SELECT
  is (
    public.admin_address_change_check (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a2'),
      test_user_id ('candidate_a2'),
      'fresh@example.org'
    ) ->> 'old_email',
    'candidate_a2@test.com',
    'ADMIN-PRIVILEGED-INVITATIONS: once the admin invitation expired an address change for the account is admitted'
  );

-- =====================================================================
-- PRIVILEGES: no API role reaches the helper
-- =====================================================================
SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        unnest(ARRAY['anon', 'authenticated', 'service_role']) r
      WHERE
        has_function_privilege(
          r,
          'private.admin_address_privileged(uuid, text)',
          'EXECUTE'
        )
    ),
    0,
    'ADMIN-PRIVILEGED-INVITATIONS: no API role may execute private.admin_address_privileged'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
