-- 66-admin-entity-writes.test.sql: the administrator's writes on contestants
--
-- `update_entity_properties`, the one writer of an entity's properties, renames a confirmed candidate or organization, sets its image and sets its confirmation both ways for a holder of `project.edit_entities`, and refuses a save built on an older `updated_at` with SQLSTATE OV007, writing nothing. `admin_detach_entity_editor` removes one user's editor grant and nothing else, after which an identity provider's sign-in of that user finds the entity `gone`. `admin_replace_invitation` and `admin_create_invitation` replace and create entity-editor invitations. A candidate is refused a change of their own confirmation, and another project's admin every write. Each write by an administrator records its action in public.admin_audit_log with column names only. Every assertion's description begins with `ADMIN-WRITES: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 110-admin-audit-log.sql (public.admin_audit_log)
-- - 305-invitations.sql (public.invitations)
-- - 506-invitation-rpcs.sql (create_invitations, identity_entity_find_or_create, private.identity_registrations)
-- - 503-entity-rpcs.sql (update_entity_properties)
-- - 507-admin-contestant-rpcs.sql (admin_detach_entity_editor, admin_replace_invitation, admin_create_invitation, private.audit_acting_write)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (56);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- candidate_a2 registered through an identity provider, so its sign-in is answered from the registration.
INSERT INTO
  private.identity_registrations (user_id, project_id, entity_type, entity_id)
VALUES
  (
    test_user_id ('candidate_a2'),
    test_id ('project_a'),
    'candidate',
    test_id ('candidate_a2')
  );

-- Three invitations to edit candidate_a2: an open one by address, a claimed one and an open code.
INSERT INTO
  public.invitations (
    id,
    project_id,
    scope,
    target_type,
    target_id,
    role,
    email,
    claimed_at,
    claimed_by
  )
VALUES
  (
    'eeeeeeee-0000-0000-0000-000000000001',
    test_id ('project_a'),
    'entity',
    'candidate',
    test_id ('candidate_a2'),
    'editor',
    'old@example.org',
    NULL,
    NULL
  ),
  (
    'eeeeeeee-0000-0000-0000-000000000002',
    test_id ('project_a'),
    'entity',
    'candidate',
    test_id ('candidate_a2'),
    'editor',
    'claimed@example.org',
    now(),
    test_user_id ('candidate_a2')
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
    'eeeeeeee-0000-0000-0000-000000000003',
    test_id ('project_a'),
    'entity',
    'candidate',
    test_id ('candidate_a2'),
    'editor'
  );

-- An invitation made ten days ago for a week, now expired.
INSERT INTO
  public.invitations (
    id,
    project_id,
    scope,
    target_type,
    target_id,
    role,
    email,
    created_at,
    expires_at
  )
VALUES
  (
    'eeeeeeee-0000-0000-0000-000000000004',
    test_id ('project_a'),
    'entity',
    'candidate',
    test_id ('candidate_a2'),
    'editor',
    'expiring@example.org',
    now() - interval '10 days',
    now() - interval '3 days'
  );

CREATE TEMP TABLE answers_before AS
SELECT
  answers
FROM
  public.candidates
WHERE
  id = test_id ('candidate_a2');

-- =====================================================================
-- UPDATE: renames, confirmation and the version guard, as project A's admin
-- =====================================================================
SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  is (
    update_entity_properties (
      'candidate',
      test_id ('candidate_a'),
      '{"first_name": "Renamedfirst"}',
      (
        SELECT
          updated_at
        FROM
          public.candidates
        WHERE
          id = test_id ('candidate_a')
      )
    ) ->> 'first_name',
    'Renamedfirst',
    'ADMIN-WRITES: an admin renames a confirmed candidate and the answer holds the stored name'
  );

SELECT
  is (
    (
      SELECT
        first_name
      FROM
        public.candidates
      WHERE
        id = test_id ('candidate_a')
    ),
    'Renamedfirst',
    'ADMIN-WRITES: the new first name is stored'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        entity_type = 'candidate'
        AND entity_id = test_id ('candidate_a')
        AND action = 'entity.update'
        AND actor_id = test_user_id ('admin_a')
        AND fields = ARRAY['first_name']
    ),
    1,
    'ADMIN-WRITES: the rename records entity.update with the column name'
  );

SELECT
  is (
    update_entity_properties (
      'organization',
      test_id ('org_a'),
      '{"name": {"en": "Renamed party"}}',
      (
        SELECT
          updated_at
        FROM
          public.organizations
        WHERE
          id = test_id ('org_a')
      )
    ) -> 'name',
    '{"en": "Renamed party"}'::jsonb,
    'ADMIN-WRITES: an admin renames a confirmed organization'
  );

SELECT
  is (
    (
      SELECT
        name ->> 'en'
      FROM
        public.organizations
      WHERE
        id = test_id ('org_a')
    ),
    'Renamed party',
    'ADMIN-WRITES: the organization''s new name is stored'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        entity_type = 'organization'
        AND entity_id = test_id ('org_a')
        AND action = 'entity.update'
        AND fields = ARRAY['name']
    ),
    1,
    'ADMIN-WRITES: the organization rename records entity.update with the column name'
  );

SELECT
  is (
    update_entity_properties (
      'candidate',
      test_id ('candidate_a'),
      '{"confirmed": false}',
      (
        SELECT
          updated_at
        FROM
          public.candidates
        WHERE
          id = test_id ('candidate_a')
      )
    ) -> 'confirmed',
    'false'::jsonb,
    'ADMIN-WRITES: an admin unconfirms a candidate'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        entity_id = test_id ('candidate_a')
        AND action = 'entity.unconfirm'
        AND fields = ARRAY['confirmed']
    ),
    1,
    'ADMIN-WRITES: unconfirming records entity.unconfirm'
  );

SELECT
  is (
    update_entity_properties (
      'candidate',
      test_id ('candidate_a'),
      '{"confirmed": true}',
      (
        SELECT
          updated_at
        FROM
          public.candidates
        WHERE
          id = test_id ('candidate_a')
      )
    ) -> 'confirmed',
    'true'::jsonb,
    'ADMIN-WRITES: an admin confirms a candidate'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        entity_id = test_id ('candidate_a')
        AND action = 'entity.confirm'
        AND fields = ARRAY['confirmed']
    ),
    1,
    'ADMIN-WRITES: confirming records entity.confirm'
  );

SELECT
  is (
    update_entity_properties (
      'candidate',
      test_id ('candidate_a'),
      '{"image": {"path": "a/b.png"}}',
      (
        SELECT
          updated_at
        FROM
          public.candidates
        WHERE
          id = test_id ('candidate_a')
      )
    ) -> 'image',
    '{"path": "a/b.png"}'::jsonb,
    'ADMIN-WRITES: an admin sets a candidate''s image'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        entity_id = test_id ('candidate_a')
        AND action = 'entity.image'
        AND fields = ARRAY['image']
    ),
    1,
    'ADMIN-WRITES: the image change records entity.image'
  );

SELECT
  update_entity_properties (
    'candidate',
    test_id ('candidate_a'),
    '{"first_name": "Renamedfirst"}',
    (
      SELECT
        updated_at
      FROM
        public.candidates
      WHERE
        id = test_id ('candidate_a')
    )
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        entity_id = test_id ('candidate_a')
        AND action = 'entity.update'
    ),
    1,
    'ADMIN-WRITES: a save that changes no value records nothing'
  );

SELECT
  throws_ok (
    $$SELECT update_entity_properties ('candidate', test_id ('candidate_a'), '{"first_name": "Stalefirst"}', (SELECT updated_at - interval '1 second' FROM public.candidates WHERE id = test_id ('candidate_a')))$$,
    'OV007',
    'update_entity_properties: the entity has changed since it was read',
    'ADMIN-WRITES: a save built on an older version is refused with OV007'
  );

SELECT
  is (
    (
      SELECT
        first_name
      FROM
        public.candidates
      WHERE
        id = test_id ('candidate_a')
    ),
    'Renamedfirst',
    'ADMIN-WRITES: the refused stale save wrote nothing'
  );

SELECT
  throws_ok (
    $$SELECT update_entity_properties ('candidate', test_id ('candidate_a'), '{"answers": {}}', now())$$,
    '22023',
    NULL,
    'ADMIN-WRITES: a key outside the candidate''s columns is refused with 22023'
  );

SELECT
  throws_ok (
    $$SELECT update_entity_properties ('organization', test_id ('org_a'), '{"first_name": "X"}', now())$$,
    '22023',
    NULL,
    'ADMIN-WRITES: a candidate column on an organization is refused with 22023'
  );

SELECT
  throws_ok (
    $$SELECT update_entity_properties ('candidate', test_id ('candidate_a'), '{"first_name": "X"}', NULL)$$,
    '22023',
    NULL,
    'ADMIN-WRITES: a missing version is refused with 22023'
  );

SELECT
  throws_ok (
    $$SELECT update_entity_properties ('alliance', test_id ('alliance_a'), '{}', now())$$,
    '22023',
    NULL,
    'ADMIN-WRITES: an alliance is refused with 22023'
  );

-- Contestant editing locked: the lock binds contestants, not administrators.
SELECT
  reset_role ();

UPDATE public.app_settings
SET
  settings = jsonb_set(
    COALESCE(settings, '{}'::jsonb),
    '{access}',
    '{"contestantEditing": "locked"}'
  )
WHERE
  project_id = test_id ('project_a');

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  is (
    update_entity_properties (
      'candidate',
      test_id ('candidate_a'),
      '{"last_name": "Lockedlast"}',
      (
        SELECT
          updated_at
        FROM
          public.candidates
        WHERE
          id = test_id ('candidate_a')
      )
    ) ->> 'last_name',
    'Lockedlast',
    'ADMIN-WRITES: under contestant editing locked an admin''s save still succeeds'
  );

-- Contestant editing open again, so each refusal below is the gate it names and not the lock, which update_entity_properties asks first of a caller without `project.edit_entities`.
SELECT
  reset_role ();

UPDATE public.app_settings
SET
  settings = jsonb_set(
    settings,
    '{access}',
    '{"contestantEditing": "open"}'
  )
WHERE
  project_id = test_id ('project_a');

-- =====================================================================
-- REFUSALS: a candidate and another project's admin
-- =====================================================================
SELECT
  set_test_user ('authenticated', test_user_id ('candidate_a'));

SELECT
  throws_like (
    $$SELECT update_entity_properties ('candidate', test_id ('candidate_a'), '{"confirmed": false}', (SELECT updated_at FROM public.candidates WHERE id = test_id ('candidate_a')))$$,
    'Entity confirmation requires the entity.confirm permission%',
    'ADMIN-WRITES: a candidate unconfirming their own row with the current version is refused by the confirmation gate, not OV007'
  );

SELECT
  throws_ok (
    $$SELECT admin_detach_entity_editor ('candidate', test_id ('candidate_a2'), test_user_id ('candidate_a2'))$$,
    '42501',
    NULL,
    'ADMIN-WRITES: a candidate cannot detach an editor'
  );

SELECT
  throws_ok (
    $$SELECT admin_replace_invitation (test_id ('project_a'), 'candidate', test_id ('candidate_a2'), 'eeeeeeee-0000-0000-0000-000000000001', 'other@example.org')$$,
    '42501',
    NULL,
    'ADMIN-WRITES: a candidate cannot replace an invitation'
  );

SELECT
  throws_ok (
    $$SELECT admin_create_invitation ('candidate', test_id ('candidate_a'), 'other@example.org')$$,
    '42501',
    NULL,
    'ADMIN-WRITES: a candidate cannot create an invitation, not even for their own entity'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_b'));

SELECT
  throws_matching (
    $$SELECT update_entity_properties ('candidate', test_id ('candidate_a'), '{"first_name": "Foreign"}', now())$$,
    'cannot be edited by the caller|not found or access denied',
    'ADMIN-WRITES: another project''s admin cannot update the entity'
  );

SELECT
  throws_ok (
    $$SELECT admin_detach_entity_editor ('candidate', test_id ('candidate_a2'), test_user_id ('candidate_a2'))$$,
    '42501',
    NULL,
    'ADMIN-WRITES: another project''s admin cannot detach an editor'
  );

SELECT
  throws_ok (
    $$SELECT admin_replace_invitation (test_id ('project_a'), 'candidate', test_id ('candidate_a2'), 'eeeeeeee-0000-0000-0000-000000000001', 'other@example.org')$$,
    '42501',
    NULL,
    'ADMIN-WRITES: another project''s admin cannot replace an invitation'
  );

SELECT
  throws_ok (
    $$SELECT admin_create_invitation ('candidate', test_id ('candidate_a2'), 'other@example.org')$$,
    '42501',
    NULL,
    'ADMIN-WRITES: another project''s admin cannot create an invitation'
  );

-- =====================================================================
-- DETACH
-- =====================================================================
SELECT
  reset_role ();

SELECT
  set_config('role', 'service_role', true);

SELECT
  is (
    public.identity_entity_find_or_create (
      'cccccccc-cccc-cccc-cccc-000000000008',
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      'candidate',
      'A2',
      'Candidate',
      '{}'
    ) ->> 'result',
    'found',
    'ADMIN-WRITES: before the detach, the identity sign-in finds the entity'
  );

SELECT
  reset_role ();

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  lives_ok (
    $$SELECT admin_detach_entity_editor ('candidate', test_id ('candidate_a2'), test_user_id ('candidate_a2'))$$,
    'ADMIN-WRITES: an admin detaches the editor of a candidate'
  );

SELECT
  throws_ok (
    $$SELECT admin_detach_entity_editor ('candidate', test_id ('candidate_a2'), test_user_id ('candidate_a2'))$$,
    'P0002',
    NULL,
    'ADMIN-WRITES: detaching a user who is no editor is refused with P0002'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        entity_id = test_id ('candidate_a2')
        AND action = 'editor.detach'
        AND fields = '{}'
    ),
    1,
    'ADMIN-WRITES: the detach records editor.detach with no fields'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.grants
      WHERE
        user_id = test_user_id ('candidate_a2')
    ),
    0,
    'ADMIN-WRITES: the detached user''s editor grant is gone'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.grants
      WHERE
        scope = 'entity'
        AND role = 'editor'
        AND user_id IN (
          test_user_id ('candidate_a'),
          test_user_id ('candidate_b'),
          test_user_id ('organization_a')
        )
    ),
    3,
    'ADMIN-WRITES: every other editor grant stays'
  );

SELECT
  ok (
    EXISTS (
      SELECT
        1
      FROM
        auth.users
      WHERE
        id = test_user_id ('candidate_a2')
    )
    AND (
      SELECT
        answers
      FROM
        public.candidates
      WHERE
        id = test_id ('candidate_a2')
    ) IS NOT DISTINCT FROM (
      SELECT
        answers
      FROM
        answers_before
    ),
    'ADMIN-WRITES: the account, the candidate and its answers stay'
  );

SELECT
  set_config('role', 'service_role', true);

SELECT
  is (
    public.identity_entity_find_or_create (
      'cccccccc-cccc-cccc-cccc-000000000008',
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      'candidate',
      'A2',
      'Candidate',
      '{}'
    ) ->> 'result',
    'gone',
    'ADMIN-WRITES: after the detach, the identity sign-in answers gone'
  );

-- =====================================================================
-- INVITATIONS
-- =====================================================================
SELECT
  reset_role ();

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  lives_ok (
    $$SELECT admin_replace_invitation (test_id ('project_a'), 'candidate', test_id ('candidate_a2'), 'eeeeeeee-0000-0000-0000-000000000001', '  New@Example.org ')$$,
    'ADMIN-WRITES: an admin replaces an open invitation with a new address'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.invitations
      WHERE
        target_id = test_id ('candidate_a2')
        AND claimed_at IS NULL
        AND email IN ('old@example.org', 'new@example.org')
    ),
    1,
    'ADMIN-WRITES: the old invitation is gone and one open invitation holds the new address'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        entity_id = test_id ('candidate_a2')
        AND action = 'invitation.address'
    ),
    1,
    'ADMIN-WRITES: the address change records invitation.address'
  );

SELECT
  lives_ok (
    $$SELECT admin_replace_invitation (test_id ('project_a'), 'candidate', test_id ('candidate_a2'), (SELECT id FROM public.invitations WHERE email = 'new@example.org'))$$,
    'ADMIN-WRITES: an admin reissues an invitation to the same address'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        entity_id = test_id ('candidate_a2')
        AND action = 'invitation.reissue'
    ),
    1,
    'ADMIN-WRITES: the reissue records invitation.reissue'
  );

SELECT
  throws_ok (
    $$SELECT admin_replace_invitation (test_id ('project_a'), 'candidate', test_id ('candidate_a'), (SELECT id FROM public.invitations WHERE email = 'new@example.org'))$$,
    '42501',
    NULL,
    'ADMIN-WRITES: an invitation of another contestant than the one named is refused with 42501'
  );

SELECT
  throws_ok (
    $$SELECT admin_replace_invitation (test_id ('project_b'), 'candidate', test_id ('candidate_a2'), (SELECT id FROM public.invitations WHERE email = 'new@example.org'))$$,
    '42501',
    NULL,
    'ADMIN-WRITES: an invitation of another project than the one named is refused with 42501'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.invitations
      WHERE
        target_id = test_id ('candidate_a2')
        AND claimed_at IS NULL
        AND email = 'new@example.org'
    ),
    1,
    'ADMIN-WRITES: the refused replacements left the invitation in place'
  );

SELECT
  throws_ok (
    $$SELECT admin_replace_invitation (test_id ('project_a'), 'candidate', test_id ('candidate_a2'), 'eeeeeeee-0000-0000-0000-000000000003', 'code@example.org')$$,
    '22023',
    NULL,
    'ADMIN-WRITES: an address for a code invitation is refused with 22023'
  );

SELECT
  matches (
    admin_replace_invitation (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a2'),
      'eeeeeeee-0000-0000-0000-000000000003'
    ) ->> 'code',
    '^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$',
    'ADMIN-WRITES: a replaced code invitation answers its new code once'
  );

SELECT
  lives_ok (
    $$SELECT admin_replace_invitation (test_id ('project_a'), 'candidate', test_id ('candidate_a2'), 'eeeeeeee-0000-0000-0000-000000000004')$$,
    'ADMIN-WRITES: an admin reissues an expired invitation'
  );

SELECT
  is (
    (
      SELECT
        expires_at - now()
      FROM
        public.invitations
      WHERE
        email = 'expiring@example.org'
    ),
    interval '7 days',
    'ADMIN-WRITES: the reissued invitation expires as far from now as the old one did from its creation'
  );

SELECT
  is (
    (
      SELECT
        expires_at
      FROM
        public.invitations
      WHERE
        email = 'new@example.org'
    ),
    NULL,
    'ADMIN-WRITES: a reissued invitation that never expired still never expires'
  );

SELECT
  throws_ok (
    $$SELECT admin_replace_invitation (test_id ('project_a'), 'candidate', test_id ('candidate_a2'), 'eeeeeeee-0000-0000-0000-000000000002', 'other@example.org')$$,
    '22023',
    NULL,
    'ADMIN-WRITES: a claimed invitation is refused with 22023'
  );

SELECT
  throws_ok (
    $$SELECT admin_replace_invitation (test_id ('project_a'), 'candidate', test_id ('candidate_a2'), (SELECT id FROM public.invitations WHERE email = 'new@example.org'), 'abc@bank-auth.placeholder')$$,
    '22023',
    NULL,
    'ADMIN-WRITES: a placeholder address is refused with 22023 by the invitation''s insert trigger'
  );

SELECT
  throws_ok (
    $$SELECT admin_create_invitation ('candidate', test_id ('candidate_a2'), 'abc@BANK-AUTH.placeholder')$$,
    '22023',
    NULL,
    'ADMIN-WRITES: creating an invitation to a placeholder address is refused with 22023'
  );

SELECT
  lives_ok (
    $$SELECT admin_create_invitation ('candidate', test_id ('candidate_a2'), 'fresh@example.org')$$,
    'ADMIN-WRITES: an admin creates an invitation to a new address'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.invitations
      WHERE
        target_id = test_id ('candidate_a2')
        AND claimed_at IS NULL
        AND email = 'fresh@example.org'
    ),
    1,
    'ADMIN-WRITES: after the detach an admin invites a new address, and one open invitation holds it'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        entity_id = test_id ('candidate_a2')
        AND action = 'invitation.create'
        AND fields = '{}'
    ),
    1,
    'ADMIN-WRITES: the new invitation records invitation.create'
  );

-- No audit row holds anything but column names: none of the values written above.
SELECT
  reset_role ();

SELECT
  ok (
    NOT EXISTS (
      SELECT
        1
      FROM
        public.admin_audit_log,
        unnest(fields) AS f
      WHERE
        project_id IN (test_id ('project_a'), test_id ('project_b'))
        AND entity_id IS NOT NULL
        AND (
          f NOT IN (
            'first_name',
            'last_name',
            'name',
            'short_name',
            'image',
            'confirmed'
          )
          OR f IN (
            'Renamedfirst',
            'Lockedlast',
            'Renamed party',
            'new@example.org',
            'fresh@example.org'
          )
        )
    ),
    'ADMIN-WRITES: every audit field is a column name and none is a value written'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
