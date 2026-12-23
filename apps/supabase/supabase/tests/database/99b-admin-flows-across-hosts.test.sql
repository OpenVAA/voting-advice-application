-- 99b-admin-flows-across-hosts.test.sql: the Admin App's flows that cross hosts
--
-- The Admin App is served on the deployment's central host, which names no project:
-- - `claim_admin_invitations ()` turns the caller's open project-scope invitations in every project that is not archived into grants, and leaves an entity invitation open for `claim_invitations`, which its own project's host calls.
-- - `admin_recovery_link_request (p_email)` answers `sign-in` for an address that holds no Admin App grant and an open project-scope invitation in a project that is not archived.
-- - `admin_project_host (p_project_id)` answers a project's verified primary host to a caller holding an Admin App grant that reaches the project, and NULL to every other caller.
--
-- Every assertion's description begins with `AFH: `. The final ROLLBACK undoes every write.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 506-invitation-rpcs.sql (the claims, the central recovery and the throttle table)
-- - 510-tenancy-rpcs.sql (admin_project_host) and 306-project-domains.sql (the hosts)
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files in same session
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (33);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- An invited person, one an identity provider made, one whose address is unconfirmed, and a project editor of project A.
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
    '99b00000-0000-4000-8000-0000000000e1',
    '00000000-0000-0000-0000-000000000000',
    'afh_invited@test.com',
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
    '99b00000-0000-4000-8000-0000000000e2',
    '00000000-0000-0000-0000-000000000000',
    'afh_provider@test.com',
    '',
    'authenticated',
    'authenticated',
    now(),
    '{}'::jsonb,
    '{"identity_provider": "idura"}'::jsonb,
    now(),
    now()
  ),
  (
    '99b00000-0000-4000-8000-0000000000e3',
    '00000000-0000-0000-0000-000000000000',
    'afh_unconfirmed@test.com',
    '',
    'authenticated',
    'authenticated',
    NULL,
    '{}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  ),
  (
    '99b00000-0000-4000-8000-0000000000e4',
    '00000000-0000-0000-0000-000000000000',
    'afh_editor@test.com',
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
    '99b00000-0000-4000-8000-0000000000e4',
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  );

INSERT INTO
  public.projects (id, account_id, name, status)
VALUES
  (
    '99b00000-0000-4000-8000-00000000000c',
    test_id ('account_a'),
    'AFH archived',
    'archived'
  ),
  (
    '99b00000-0000-4000-8000-00000000000d',
    test_id ('account_a'),
    'AFH expired',
    'active'
  );

INSERT INTO
  public.invitations (
    project_id,
    scope,
    target_type,
    target_id,
    role,
    email,
    expires_at
  )
VALUES
  (
    test_id ('project_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'admin',
    'afh_invited@test.com',
    NULL
  ),
  (
    test_id ('project_b'),
    'project',
    NULL,
    test_id ('project_b'),
    'editor',
    'afh_invited@test.com',
    NULL
  ),
  (
    '99b00000-0000-4000-8000-00000000000c',
    'project',
    NULL,
    '99b00000-0000-4000-8000-00000000000c',
    'admin',
    'afh_invited@test.com',
    NULL
  ),
  (
    '99b00000-0000-4000-8000-00000000000d',
    'project',
    NULL,
    '99b00000-0000-4000-8000-00000000000d',
    'admin',
    'afh_invited@test.com',
    now() - interval '1 hour'
  ),
  (
    test_id ('project_a'),
    'entity',
    'candidate',
    test_id ('candidate_a'),
    'editor',
    'afh_invited@test.com',
    NULL
  ),
  (
    test_id ('project_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'admin',
    'afh_provider@test.com',
    NULL
  ),
  (
    test_id ('project_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'admin',
    'afh_unconfirmed@test.com',
    NULL
  ),
  (
    test_id ('project_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'admin',
    'afh_new@test.com',
    NULL
  ),
  (
    '99b00000-0000-4000-8000-00000000000c',
    'project',
    NULL,
    '99b00000-0000-4000-8000-00000000000c',
    'admin',
    'afh_archived_only@test.com',
    NULL
  ),
  (
    '99b00000-0000-4000-8000-00000000000d',
    'project',
    NULL,
    '99b00000-0000-4000-8000-00000000000d',
    'admin',
    'afh_expired_only@test.com',
    now() - interval '1 hour'
  ),
  (
    test_id ('project_a'),
    'entity',
    'candidate',
    test_id ('candidate_a'),
    'editor',
    'afh_candidate_only@test.com',
    NULL
  ),
  (
    test_id ('project_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'editor',
    'admin_b@test.com',
    NULL
  );

-- Both projects serve candidates and allow every registration mode, so that the candidate invitation is one the claim may honour.
UPDATE app_settings
SET
  settings = settings || jsonb_build_object(
    'contestantApp',
    COALESCE(settings -> 'contestantApp', '{}'::jsonb) || '{
      "servedEntityTypes": {
        "candidate": {"registrationModes": ["identity_provider", "email", "code"]},
        "organization": {"registrationModes": ["identity_provider", "email", "code"]}
      }
    }'::jsonb
  )
WHERE
  project_id IN (test_id ('project_a'), test_id ('project_b'));

-- The fixture candidate's own editor, whose grant would keep its invitation from being claimed.
DELETE FROM public.grants
WHERE
  scope = 'entity'
  AND target_id = test_id ('candidate_a');

DELETE FROM private.access_throttle
WHERE
  key LIKE 'link-central:%'
  OR key LIKE 'link-address:%';

-- =====================================================================
-- 1. Who is mailed on the central host
-- =====================================================================
SELECT
  is (
    public.admin_recovery_link_request ('  AFH_New@test.com '),
    '{"email": "afh_new@test.com", "mail": "sign-in"}'::jsonb,
    'AFH: an address with no account and an open project invitation is answered sign-in, trimmed and lower-cased'
  );

SELECT
  is (
    public.admin_recovery_link_request ('afh_new@test.com'),
    NULL::jsonb,
    'AFH: a second request inside the minute is answered null'
  );

SELECT
  is (
    public.admin_recovery_link_request ('afh_invited@test.com') ->> 'mail',
    'sign-in',
    'AFH: an account with no grant and an open project invitation is answered sign-in'
  );

SELECT
  is (
    public.admin_recovery_link_request ('admin_b@test.com') ->> 'mail',
    'recovery',
    'AFH: a holder of an Admin App grant who is also invited is answered recovery'
  );

SELECT
  is (
    public.admin_recovery_link_request ('afh_candidate_only@test.com'),
    NULL::jsonb,
    'AFH: an address invited to a candidate only is answered null'
  );

SELECT
  is (
    public.admin_recovery_link_request ('afh_archived_only@test.com'),
    NULL::jsonb,
    'AFH: an address invited to an archived project only is answered null'
  );

SELECT
  is (
    public.admin_recovery_link_request ('afh_expired_only@test.com'),
    NULL::jsonb,
    'AFH: an address whose one invitation has expired is answered null'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.access_throttle
      WHERE
        key LIKE 'link-%'
        AND key LIKE ANY (
          SELECT
            '%' || private.email_hash (a)
          FROM
            unnest(
              ARRAY[
                'afh_candidate_only@test.com',
                'afh_archived_only@test.com',
                'afh_expired_only@test.com'
              ]
            ) a
        )
    ),
    0::bigint,
    'AFH: no slot is taken for an address no mail would go to'
  );

-- =====================================================================
-- 2. The claim that names no project
-- =====================================================================
SELECT
  set_test_user (
    'authenticated',
    '99b00000-0000-4000-8000-0000000000e2'
  );

SELECT
  is (
    public.claim_admin_invitations (),
    '{"claimed": [], "skipped": []}'::jsonb,
    'AFH: an account an identity provider made claims nothing'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.grants
      WHERE
        user_id = '99b00000-0000-4000-8000-0000000000e2'
    ),
    0::bigint,
    'AFH: an account an identity provider made is given no grant'
  );

SELECT
  set_test_user (
    'authenticated',
    '99b00000-0000-4000-8000-0000000000e3'
  );

SELECT
  is (
    public.claim_admin_invitations (),
    '{"claimed": [], "skipped": []}'::jsonb,
    'AFH: an unconfirmed address claims nothing'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.grants
      WHERE
        user_id = '99b00000-0000-4000-8000-0000000000e3'
    ),
    0::bigint,
    'AFH: an unconfirmed address is given no grant'
  );

SELECT
  set_test_user (
    'authenticated',
    '99b00000-0000-4000-8000-0000000000e1'
  );

SELECT
  is (
    public.claim_invitations (NULL),
    '{"claimed": [], "skipped": []}'::jsonb,
    'AFH: claim_invitations with a null project claims nothing'
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(
          c ->> 'target_id'
          ORDER BY
            c ->> 'target_id'
        )
      FROM
        jsonb_array_elements(public.claim_admin_invitations () -> 'claimed') c
    ),
    jsonb_build_array(test_id ('project_a'), test_id ('project_b')),
    'AFH: the project invitations of every project that is not archived are claimed'
  );

SELECT
  is (
    public.claim_admin_invitations (),
    '{"claimed": [], "skipped": []}'::jsonb,
    'AFH: a second call claims nothing'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        jsonb_agg(
          jsonb_build_array(scope, target_type, target_id, role)
          ORDER BY
            target_id
        )
      FROM
        public.grants
      WHERE
        user_id = '99b00000-0000-4000-8000-0000000000e1'
    ),
    jsonb_build_array(
      jsonb_build_array('project', NULL, test_id ('project_a'), 'admin'),
      jsonb_build_array('project', NULL, test_id ('project_b'), 'editor')
    ),
    'AFH: exactly the promised project grants are written, the entity, archived and expired ones not'
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(
          jsonb_build_array(scope, project_id)
          ORDER BY
            scope,
            project_id
        )
      FROM
        public.invitations
      WHERE
        email = 'afh_invited@test.com'
        AND claimed_at IS NULL
    ),
    jsonb_build_array(
      jsonb_build_array('project', '99b00000-0000-4000-8000-00000000000c'),
      jsonb_build_array('project', '99b00000-0000-4000-8000-00000000000d'),
      jsonb_build_array('entity', test_id ('project_a'))
    ),
    'AFH: the archived, expired and entity invitations stay open'
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(
          project_id
          ORDER BY
            project_id
        )
      FROM
        public.admin_audit_log
      WHERE
        action = 'grant.claim'
        AND actor_id = '99b00000-0000-4000-8000-0000000000e1'
    ),
    jsonb_build_array(test_id ('project_a'), test_id ('project_b')),
    'AFH: one grant.claim audit row is written per grant, in its own project'
  );

SELECT
  set_test_user (
    'authenticated',
    '99b00000-0000-4000-8000-0000000000e1'
  );

SELECT
  is (
    jsonb_array_length(
      public.claim_invitations (test_id ('project_a')) -> 'claimed'
    ) + 0,
    1,
    'AFH: the entity invitation is still claimed by claim_invitations in its project'
  );

SELECT
  reset_role ();

-- =====================================================================
-- 3. A project's host, for its administrators
-- =====================================================================
INSERT INTO
  public.project_domains (host, project_id, kind)
VALUES
  (
    'afh-a.vaa.example.org',
    test_id ('project_a'),
    'custom'
  ),
  (
    'afh-b.vaa.example.org',
    test_id ('project_b'),
    'custom'
  ),
  (
    'afh-c.vaa.example.org',
    '99b00000-0000-4000-8000-00000000000c',
    'custom'
  ),
  (
    'afh-d.vaa.example.org',
    '99b00000-0000-4000-8000-00000000000d',
    'custom'
  );

UPDATE public.project_domains
SET
  verified_at = CASE
    WHEN host = 'afh-d.vaa.example.org' THEN NULL
    ELSE now()
  END,
  is_primary = true
WHERE
  host LIKE 'afh-%';

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  is (
    public.admin_project_host (test_id ('project_a')),
    'afh-a.vaa.example.org',
    'AFH: a project admin is answered the project''s primary host'
  );

SELECT
  reset_role ();

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

SELECT
  is (
    public.admin_project_host (test_id ('project_a')),
    'afh-a.vaa.example.org',
    'AFH: an account admin is answered the project''s primary host'
  );

SELECT
  reset_role ();

SELECT
  set_test_user ('authenticated', test_user_id ('super_admin'));

SELECT
  is (
    public.admin_project_host (test_id ('project_a')),
    'afh-a.vaa.example.org',
    'AFH: a global admin is answered the project''s primary host'
  );

SELECT
  reset_role ();

SELECT
  set_test_user (
    'authenticated',
    '99b00000-0000-4000-8000-0000000000e4'
  );

SELECT
  is (
    public.admin_project_host (test_id ('project_a')),
    'afh-a.vaa.example.org',
    'AFH: a project editor is answered the project''s primary host'
  );

SELECT
  is (
    public.admin_project_host (test_id ('project_b')),
    NULL::text,
    'AFH: a project editor of another project is answered NULL'
  );

SELECT
  reset_role ();

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

SELECT
  is (
    public.admin_project_host (test_id ('project_b')),
    NULL::text,
    'AFH: an account admin is answered NULL for another account''s project'
  );

SELECT
  reset_role ();

SELECT
  set_test_user ('authenticated', test_user_id ('candidate_a2'));

SELECT
  is (
    public.admin_project_host (test_id ('project_a')),
    NULL::text,
    'AFH: an entity editor is answered NULL'
  );

SELECT
  reset_role ();

SELECT
  set_test_user ('authenticated', test_user_id ('super_admin'));

SELECT
  is (
    public.admin_project_host ('99b00000-0000-4000-8000-00000000000c'),
    NULL::text,
    'AFH: an archived project has no host to answer'
  );

SELECT
  is (
    public.admin_project_host ('99b00000-0000-4000-8000-00000000000d'),
    NULL::text,
    'AFH: an unverified primary host is not answered'
  );

SELECT
  is (
    public.admin_project_host (NULL),
    NULL::text,
    'AFH: a null project is answered NULL'
  );

SELECT
  reset_role ();

-- =====================================================================
-- 4. Who may execute the three functions
-- =====================================================================
SELECT
  is (
    (
      SELECT
        string_agg(
          r,
          ','
          ORDER BY
            r
        )
      FROM
        unnest(ARRAY['anon', 'authenticated', 'service_role']) r
      WHERE
        has_function_privilege(
          r,
          to_regprocedure('public.claim_admin_invitations()'),
          'EXECUTE'
        )
    ),
    'authenticated',
    'AFH: public.claim_admin_invitations() is executable by authenticated alone'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          r,
          ','
          ORDER BY
            r
        )
      FROM
        unnest(ARRAY['anon', 'authenticated', 'service_role']) r
      WHERE
        has_function_privilege(
          r,
          to_regprocedure('public.admin_project_host(uuid)'),
          'EXECUTE'
        )
    ),
    'authenticated',
    'AFH: public.admin_project_host(uuid) is executable by authenticated alone'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          r,
          ','
          ORDER BY
            r
        )
      FROM
        unnest(ARRAY['anon', 'authenticated', 'service_role']) r
      WHERE
        has_function_privilege(
          r,
          to_regprocedure('public.claim_invitations(uuid)'),
          'EXECUTE'
        )
    ),
    'authenticated',
    'AFH: public.claim_invitations(uuid) is executable by authenticated alone'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          r,
          ','
          ORDER BY
            r
        )
      FROM
        unnest(ARRAY['anon', 'authenticated', 'service_role']) r
      WHERE
        has_function_privilege(
          r,
          to_regprocedure('private.claim_open_invitations(uuid, boolean)'),
          'EXECUTE'
        )
    ),
    NULL::text,
    'AFH: private.claim_open_invitations(uuid, boolean) is executable by no API role'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
