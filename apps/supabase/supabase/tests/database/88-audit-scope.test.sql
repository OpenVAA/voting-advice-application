-- 88-audit-scope.test.sql: the audit log's rows without an entity
--
-- Section 1 asserts the table's shape: the project and the entity pair are nullable, the account, the subject and the details columns exist, the entity actions are admitted only on rows with an entity and the access actions only on rows without one, and no API role writes the table.
--
-- Section 2 asserts the writer and the four audit trigger functions, which no API role executes, and who reads which row: an entity row whoever holds `project.edit_entities` on its project; a project row without an entity whoever holds `project.manage_editors` on it, so not a project editor; an account's row whoever holds `account.manage_admins` on it; a row with neither only a global admin.
--
-- Section 3 asserts one row per action, written by the write path itself: a project created, with a row of the project and one of its account that outlives it, its status changed and its openness to voters changed, a host inserted, promoted, deleted, verified, unverified and moved to another project, a project invitation created and deleted, a claim and a claim that writes no grant, a settings and a customization write, the owner's write with no actor; that no row holds an address; that a project with dependants is deleted; that a project's deletion leaves one row of its account and an account's deletion none; and that a project editor reads none of these rows.
--
-- Every assertion's description begins with `AUDIT-SCOPE: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 110-admin-audit-log.sql (public.admin_audit_log)
-- - 302-rls.sql (admin_select_admin_audit_log)
-- - 307-audit-triggers.sql (private.audit_append and the audit triggers)
-- - 507-admin-contestant-rpcs.sql (private.audit_record_as)
-- - 506-invitation-rpcs.sql (create_invitations, claim_invitations)
-- - 510-tenancy-rpcs.sql (create_project, set_project_status)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (103);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- =====================================================================
-- Section 1: shape and privileges
-- =====================================================================
SELECT
  col_is_null (
    'public',
    'admin_audit_log',
    'project_id',
    'AUDIT-SCOPE: project_id is nullable'
  );

SELECT
  col_is_null (
    'public',
    'admin_audit_log',
    'entity_type',
    'AUDIT-SCOPE: entity_type is nullable'
  );

SELECT
  col_is_null (
    'public',
    'admin_audit_log',
    'entity_id',
    'AUDIT-SCOPE: entity_id is nullable'
  );

SELECT
  has_column (
    'public',
    'admin_audit_log',
    'account_id',
    'AUDIT-SCOPE: account_id exists'
  );

SELECT
  has_column (
    'public',
    'admin_audit_log',
    'subject_user_id',
    'AUDIT-SCOPE: subject_user_id exists'
  );

SELECT
  has_column (
    'public',
    'admin_audit_log',
    'details',
    'AUDIT-SCOPE: details exists'
  );

SELECT
  col_not_null (
    'public',
    'admin_audit_log',
    'details',
    'AUDIT-SCOPE: details is NOT NULL'
  );

SELECT
  col_default_is (
    'public',
    'admin_audit_log',
    'details',
    '{}'::jsonb,
    'AUDIT-SCOPE: details defaults to an empty object'
  );

SELECT
  throws_ok (
    $$INSERT INTO public.admin_audit_log (project_id, action) VALUES (test_id ('project_a'), 'entity.update')$$,
    '23514',
    NULL,
    'AUDIT-SCOPE: an entity action on a row without an entity is refused'
  );

SELECT
  throws_ok (
    $$INSERT INTO public.admin_audit_log (project_id, entity_type, entity_id, action) VALUES (test_id ('project_a'), 'candidate', test_id ('candidate_a'), 'grant.claim')$$,
    '23514',
    NULL,
    'AUDIT-SCOPE: an access action on a row with an entity is refused'
  );

SELECT
  throws_ok (
    $$INSERT INTO public.admin_audit_log (project_id, entity_type, action) VALUES (test_id ('project_a'), 'candidate', 'grant.assign')$$,
    '23514',
    NULL,
    'AUDIT-SCOPE: an entity type without an entity id is refused'
  );

SELECT
  throws_ok (
    $$INSERT INTO public.admin_audit_log (entity_type, entity_id, action) VALUES ('candidate', test_id ('candidate_a'), 'entity.update')$$,
    '23514',
    NULL,
    'AUDIT-SCOPE: an entity row without a project is refused'
  );

SELECT
  throws_ok (
    $$INSERT INTO public.admin_audit_log (action, details) VALUES ('grant.assign', '[]'::jsonb)$$,
    '23514',
    NULL,
    'AUDIT-SCOPE: details that are not a JSON object are refused'
  );

SELECT
  throws_ok (
    $$INSERT INTO public.admin_audit_log (project_id, action) VALUES (test_id ('project_a'), 'no.such.action')$$,
    '23514',
    NULL,
    'AUDIT-SCOPE: an unknown action on a row without an entity is refused'
  );

SELECT
  lives_ok (
    $$INSERT INTO public.admin_audit_log (action, subject_user_id) VALUES ('grant.assign', test_user_id ('super_admin'))$$,
    'AUDIT-SCOPE: the owner writes a row with neither a project nor an account'
  );

SELECT
  lives_ok (
    $$INSERT INTO public.admin_audit_log (account_id, action, subject_user_id) VALUES (test_id ('account_a'), 'grant.assign', test_user_id ('account_admin_a'))$$,
    'AUDIT-SCOPE: the owner writes a row with only an account'
  );

SELECT
  lives_ok (
    $$INSERT INTO public.admin_audit_log (project_id, action, fields) VALUES (test_id ('project_a'), 'project.features', '{features}')$$,
    'AUDIT-SCOPE: the owner writes a project.features row without an entity'
  );

SELECT
  lives_ok (
    $$INSERT INTO public.admin_audit_log (project_id, action, details, subject_user_id) VALUES (test_id ('project_a'), 'contact.opt_in', '{"opted_in": true}', test_user_id ('admin_a'))$$,
    'AUDIT-SCOPE: the owner writes a contact.opt_in row without an entity'
  );

SELECT
  is (
    has_table_privilege('service_role', 'public.admin_audit_log', p),
    false,
    format(
      'AUDIT-SCOPE: service_role holds no %s on the table',
      p
    )
  )
FROM
  unnest(ARRAY['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) AS p;

SELECT
  ok (
    has_table_privilege(
      'service_role',
      'public.admin_audit_log',
      'SELECT'
    ),
    'AUDIT-SCOPE: service_role reads the table'
  );

SELECT
  is (
    has_table_privilege(r, 'public.admin_audit_log', p),
    false,
    format('AUDIT-SCOPE: %s holds no %s on the table', r, p)
  )
FROM
  unnest(ARRAY['anon', 'authenticated']) AS r,
  unnest(ARRAY['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) AS p;

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  throws_ok (
    $$INSERT INTO public.admin_audit_log (project_id, action) VALUES (test_id ('project_a'), 'grant.assign')$$,
    '42501',
    NULL,
    'AUDIT-SCOPE: a project admin cannot insert a row'
  );

-- authenticated holds no UPDATE and no DELETE on the table, so both are refused with 42501 before row-level security is consulted.
SELECT
  throws_ok (
    $$UPDATE public.admin_audit_log SET details = '{}'$$,
    '42501',
    NULL,
    'AUDIT-SCOPE: a project admin cannot update a row (refused, not zero rows)'
  );

SELECT
  throws_ok (
    $$DELETE FROM public.admin_audit_log$$,
    '42501',
    NULL,
    'AUDIT-SCOPE: a project admin cannot delete a row (refused, not zero rows)'
  );

SELECT
  reset_role ();

-- =====================================================================
-- Section 2: the writer and who reads which row
-- =====================================================================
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
    'cccccccc-cccc-cccc-cccc-000000000831',
    '00000000-0000-0000-0000-000000000000',
    'project_editor_a@test.com',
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
    'cccccccc-cccc-cccc-cccc-000000000832',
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
    'cccccccc-cccc-cccc-cccc-000000000831',
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  ),
  (
    'cccccccc-cccc-cccc-cccc-000000000832',
    'account',
    NULL,
    test_id ('account_b'),
    'admin'
  );

SELECT
  is (
    has_function_privilege(
      r,
      'private.audit_append(uuid, uuid, uuid, text, text[], jsonb, uuid)',
      'EXECUTE'
    ),
    false,
    format(
      'AUDIT-SCOPE: %s cannot execute private.audit_append',
      r
    )
  )
FROM
  unnest(ARRAY['anon', 'authenticated', 'service_role']) AS r;

SELECT
  is (
    has_function_privilege(r, f, 'EXECUTE'),
    false,
    format('AUDIT-SCOPE: %s cannot execute %s', r, f)
  )
FROM
  unnest(ARRAY['anon', 'authenticated', 'service_role']) AS r,
  unnest(
    ARRAY[
      'public.record_project_audit()',
      'public.record_project_domain_audit()',
      'public.record_invitation_audit()',
      'public.record_app_settings_audit()'
    ]
  ) AS f;

-- The four rows the readers are counted against lie between these two ids.
SELECT
  set_config(
    'test.audit_floor',
    (
      SELECT
        coalesce(max(id), 0)::text
      FROM
        public.admin_audit_log
    ),
    false
  );

SELECT
  lives_ok (
    $$SELECT private.audit_append (NULL, NULL, NULL, 'grant.assign', NULL, NULL, test_user_id ('super_admin'))$$,
    'AUDIT-SCOPE: the writer records a row with neither a project nor an account'
  );

SELECT
  lives_ok (
    $$SELECT private.audit_append (NULL, NULL, test_id ('account_a'), 'grant.assign', NULL, NULL, test_user_id ('account_admin_a'))$$,
    'AUDIT-SCOPE: the writer records an account''s row'
  );

SELECT
  lives_ok (
    $$SELECT private.audit_append (NULL, test_id ('project_a'), NULL, 'grant.assign', NULL, NULL, test_user_id ('admin_a'))$$,
    'AUDIT-SCOPE: the writer records a project''s row'
  );

SELECT
  lives_ok (
    $$SELECT private.audit_record_as (test_user_id ('admin_a'), test_id ('project_a'), 'candidate', test_id ('candidate_a'), 'entity.update', ARRAY['first_name'])$$,
    'AUDIT-SCOPE: an entity row is recorded beside them'
  );

SELECT
  set_config(
    'test.audit_ceiling',
    (
      SELECT
        coalesce(max(id), 0)::text
      FROM
        public.admin_audit_log
    ),
    false
  );

-- The kinds of the four rows the signed-in user reads, sorted and joined.
CREATE FUNCTION pg_temp.kinds_read () RETURNS text LANGUAGE sql AS $fn$
  SELECT coalesce(string_agg(k.kind, ',' ORDER BY k.kind), '')
  FROM (
    SELECT
      CASE
        WHEN l.entity_id IS NOT NULL THEN 'entity'
        WHEN l.project_id IS NOT NULL THEN 'project'
        WHEN l.account_id IS NOT NULL THEN 'account'
        ELSE 'global'
      END AS kind
    FROM public.admin_audit_log l
    WHERE l.id > current_setting('test.audit_floor')::bigint
      AND l.id <= current_setting('test.audit_ceiling')::bigint
  ) k;
$fn$;

GRANT
EXECUTE ON FUNCTION pg_temp.kinds_read () TO authenticated;

SELECT
  set_test_user ('authenticated', test_user_id ('super_admin'));

SELECT
  is (
    pg_temp.kinds_read (),
    'account,entity,global,project',
    'AUDIT-SCOPE: a global admin reads every row'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

SELECT
  is (
    pg_temp.kinds_read (),
    'account,entity,project',
    'AUDIT-SCOPE: an account admin reads its account''s row and its projects'' rows, not the deployment''s'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  is (
    pg_temp.kinds_read (),
    'entity,project',
    'AUDIT-SCOPE: a project admin reads its project''s rows only'
  );

SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-000000000831'
  );

SELECT
  is (
    pg_temp.kinds_read (),
    'entity',
    'AUDIT-SCOPE: a project editor reads the entity row only'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        entity_id IS NULL
    ),
    0,
    'AUDIT-SCOPE: a project editor reads zero project rows'
  );

SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-000000000832'
  );

SELECT
  is (
    pg_temp.kinds_read (),
    '',
    'AUDIT-SCOPE: another account''s admin reads none of the rows'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_b'));

SELECT
  is (
    pg_temp.kinds_read (),
    '',
    'AUDIT-SCOPE: another project''s admin reads none of the rows'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('candidate_a'));

SELECT
  is (
    pg_temp.kinds_read (),
    '',
    'AUDIT-SCOPE: a candidate reads none of the rows'
  );

-- anon holds no privilege on the table, so its read is refused rather than empty.
SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    $$SELECT count(*) FROM public.admin_audit_log$$,
    '42501',
    NULL,
    'AUDIT-SCOPE: anon cannot read the table'
  );

SELECT
  reset_role ();

-- =====================================================================
-- Section 3: one row per action, from the write paths themselves
-- =====================================================================
-- The owner with no signed-in user: auth.uid() is NULL.
CREATE FUNCTION pg_temp.as_owner () RETURNS void LANGUAGE plpgsql AS $fn$
BEGIN
  PERFORM public.reset_role();
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
END;
$fn$;

-- Marks the newest row; the assertions below read only the rows written after the mark.
CREATE FUNCTION pg_temp.mark () RETURNS void LANGUAGE sql AS $fn$
  SELECT set_config('test.audit_mark', (SELECT coalesce(max(id), 0)::text FROM public.admin_audit_log), false);
$fn$;

-- The rows of one action written since the mark, each as its project, account, actor, subject, fields and details.
CREATE FUNCTION pg_temp.rows_since (p_action text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'project_id', l.project_id,
        'account_id', l.account_id,
        'actor_id', l.actor_id,
        'subject_user_id', l.subject_user_id,
        'fields', to_jsonb(l.fields),
        'details', l.details
      )
      ORDER BY l.id
    ),
    '[]'::jsonb
  )
  FROM public.admin_audit_log l
  WHERE l.id > current_setting('test.audit_mark')::bigint
    AND l.action = p_action;
$fn$;

-- How many rows were written since the mark, whatever their action.
CREATE FUNCTION pg_temp.count_since () RETURNS integer LANGUAGE sql AS $fn$
  SELECT count(*)::integer FROM public.admin_audit_log l WHERE l.id > current_setting('test.audit_mark')::bigint;
$fn$;

-- One expected row.
CREATE FUNCTION pg_temp.expected (
  p_project_id uuid,
  p_account_id uuid,
  p_actor uuid,
  p_subject uuid,
  p_fields text[],
  p_details jsonb
) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_build_array(
    jsonb_build_object(
      'project_id', p_project_id,
      'account_id', p_account_id,
      'actor_id', p_actor,
      'subject_user_id', p_subject,
      'fields', to_jsonb(p_fields),
      'details', p_details
    )
  );
$fn$;

SELECT
  pg_temp.as_owner ();

SELECT
  set_config(
    'test.section3_floor',
    (
      SELECT
        coalesce(max(id), 0)::text
      FROM
        public.admin_audit_log
    ),
    false
  );

-- A project created by an account admin.
SELECT
  pg_temp.mark ();

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

SELECT
  set_config(
    'test.audit_project',
    public.create_project (
      test_id ('account_a'),
      'Audit P',
      'en',
      NULL,
      NULL
    )::text,
    false
  );

SELECT
  pg_temp.as_owner ();

SELECT
  is (
    pg_temp.rows_since ('project.create'),
    pg_temp.expected (
      current_setting('test.audit_project')::uuid,
      test_id ('account_a'),
      test_user_id ('account_admin_a'),
      NULL,
      '{}',
      '{}'
    ) || pg_temp.expected (
      NULL,
      test_id ('account_a'),
      test_user_id ('account_admin_a'),
      NULL,
      '{}',
      jsonb_build_object(
        'project_id',
        current_setting('test.audit_project')::uuid
      )
    ),
    'AUDIT-SCOPE: create_project writes a project.create row of the project and one of the account naming the project, the caller as actor of both'
  );

-- Its status changed by a global admin, then set to the same status again.
SELECT
  pg_temp.mark ();

SELECT
  set_test_user ('authenticated', test_user_id ('super_admin'));

SELECT
  public.set_project_status (
    current_setting('test.audit_project')::uuid,
    'suspended'
  );

SELECT
  pg_temp.as_owner ();

SELECT
  is (
    pg_temp.rows_since ('project.status'),
    pg_temp.expected (
      current_setting('test.audit_project')::uuid,
      NULL,
      test_user_id ('super_admin'),
      NULL,
      '{status}',
      '{"from": "active", "to": "suspended"}'
    ),
    'AUDIT-SCOPE: set_project_status writes one project.status row with the old and the new status'
  );

SELECT
  pg_temp.mark ();

SELECT
  set_test_user ('authenticated', test_user_id ('super_admin'));

SELECT
  public.set_project_status (
    current_setting('test.audit_project')::uuid,
    'suspended'
  );

SELECT
  pg_temp.as_owner ();

SELECT
  is (
    pg_temp.count_since (),
    0,
    'AUDIT-SCOPE: setting the same status again writes no row'
  );

-- The project opened to voters by an account admin, through the table.
SELECT
  pg_temp.mark ();

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

UPDATE public.projects
SET
  open_for_voters = true
WHERE
  id = current_setting('test.audit_project')::uuid;

SELECT
  pg_temp.as_owner ();

SELECT
  is (
    pg_temp.rows_since ('project.open'),
    pg_temp.expected (
      current_setting('test.audit_project')::uuid,
      NULL,
      test_user_id ('account_admin_a'),
      NULL,
      '{open_for_voters}',
      '{"from": false, "to": true}'
    ),
    'AUDIT-SCOPE: opening a project to voters writes one project.open row with the old and the new value'
  );

-- Hosts of project A, written by an account admin.
UPDATE private.deployment_settings
SET
  tenant_zone = 'vaa.example.org';

SELECT
  pg_temp.mark ();

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

INSERT INTO
  public.project_domains (host, project_id, kind)
VALUES
  (
    'one.vaa.example.org',
    test_id ('project_a'),
    'subdomain'
  );

SELECT
  pg_temp.as_owner ();

SELECT
  is (
    pg_temp.rows_since ('domain.insert'),
    pg_temp.expected (
      test_id ('project_a'),
      NULL,
      test_user_id ('account_admin_a'),
      NULL,
      '{}',
      '{"host": "one.vaa.example.org", "kind": "subdomain", "is_primary": true}'
    ),
    'AUDIT-SCOPE: a project''s first host writes one domain.insert row, primary'
  );

SELECT
  pg_temp.mark ();

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

INSERT INTO
  public.project_domains (host, project_id, kind)
VALUES
  (
    'two.vaa.example.org',
    test_id ('project_a'),
    'subdomain'
  );

SELECT
  pg_temp.as_owner ();

SELECT
  is (
    pg_temp.rows_since ('domain.insert'),
    pg_temp.expected (
      test_id ('project_a'),
      NULL,
      test_user_id ('account_admin_a'),
      NULL,
      '{}',
      '{"host": "two.vaa.example.org", "kind": "subdomain", "is_primary": false}'
    ),
    'AUDIT-SCOPE: a second host writes one domain.insert row, not primary'
  );

SELECT
  pg_temp.mark ();

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

UPDATE public.project_domains
SET
  is_primary = true
WHERE
  host = 'two.vaa.example.org';

SELECT
  pg_temp.as_owner ();

SELECT
  is (
    pg_temp.rows_since ('domain.primary'),
    pg_temp.expected (
      test_id ('project_a'),
      NULL,
      test_user_id ('account_admin_a'),
      NULL,
      '{}',
      '{"host": "two.vaa.example.org", "kind": "subdomain", "is_primary": true}'
    ),
    'AUDIT-SCOPE: promoting a host writes one domain.primary row'
  );

SELECT
  is (
    pg_temp.count_since (),
    1,
    'AUDIT-SCOPE: the demotion of the old primary writes no row'
  );

SELECT
  pg_temp.mark ();

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

DELETE FROM public.project_domains
WHERE
  host = 'one.vaa.example.org';

SELECT
  pg_temp.as_owner ();

SELECT
  is (
    pg_temp.rows_since ('domain.delete'),
    pg_temp.expected (
      test_id ('project_a'),
      NULL,
      test_user_id ('account_admin_a'),
      NULL,
      '{}',
      '{"host": "one.vaa.example.org", "kind": "subdomain", "is_primary": false}'
    ),
    'AUDIT-SCOPE: deleting a host writes one domain.delete row'
  );

-- A custom host of project A, verified, given another verification time, unverified and moved to project B by the owner.
INSERT INTO
  public.project_domains (host, project_id, kind)
VALUES
  (
    'custom.example.net',
    test_id ('project_a'),
    'custom'
  );

SELECT
  pg_temp.mark ();

UPDATE public.project_domains
SET
  verified_at = now()
WHERE
  host = 'custom.example.net';

SELECT
  is (
    pg_temp.rows_since ('domain.verify'),
    pg_temp.expected (
      test_id ('project_a'),
      NULL,
      NULL,
      NULL,
      '{}',
      '{"host": "custom.example.net", "kind": "custom", "is_primary": false}'
    ),
    'AUDIT-SCOPE: verifying a host writes one domain.verify row'
  );

SELECT
  is (
    pg_temp.count_since (),
    1,
    'AUDIT-SCOPE: verifying a host writes no other row'
  );

SELECT
  pg_temp.mark ();

UPDATE public.project_domains
SET
  verified_at = now() - interval '1 hour'
WHERE
  host = 'custom.example.net';

SELECT
  is (
    pg_temp.count_since (),
    0,
    'AUDIT-SCOPE: changing one verification time to another writes no row'
  );

SELECT
  pg_temp.mark ();

UPDATE public.project_domains
SET
  verified_at = NULL
WHERE
  host = 'custom.example.net';

SELECT
  is (
    pg_temp.rows_since ('domain.unverify'),
    pg_temp.expected (
      test_id ('project_a'),
      NULL,
      NULL,
      NULL,
      '{}',
      '{"host": "custom.example.net", "kind": "custom", "is_primary": false}'
    ),
    'AUDIT-SCOPE: unverifying a host writes one domain.unverify row'
  );

SELECT
  pg_temp.mark ();

UPDATE public.project_domains
SET
  project_id = test_id ('project_b')
WHERE
  host = 'custom.example.net';

SELECT
  is (
    pg_temp.rows_since ('domain.delete'),
    pg_temp.expected (
      test_id ('project_a'),
      NULL,
      NULL,
      NULL,
      '{}',
      '{"host": "custom.example.net", "kind": "custom", "is_primary": false}'
    ),
    'AUDIT-SCOPE: moving a host to another project writes one domain.delete row on the old project'
  );

SELECT
  is (
    pg_temp.rows_since ('domain.insert'),
    pg_temp.expected (
      test_id ('project_b'),
      NULL,
      NULL,
      NULL,
      '{}',
      '{"host": "custom.example.net", "kind": "custom", "is_primary": true}'
    ),
    'AUDIT-SCOPE: moving a host to another project writes one domain.insert row on the new project, where it is the first host and so primary'
  );

SELECT
  is (
    pg_temp.count_since (),
    2,
    'AUDIT-SCOPE: moving a host writes no other row'
  );

-- A project editor's invitation, created and deleted by the project's admin.
SELECT
  pg_temp.mark ();

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  set_config(
    'test.audit_invitation',
    public.create_invitations (
      test_id ('project_a'),
      '[{"scope": "project", "role": "editor", "email": "audit-invitee@example.org"}]',
      false
    ) -> 0 ->> 'id',
    false
  );

SELECT
  pg_temp.as_owner ();

SELECT
  is (
    pg_temp.rows_since ('invitation.insert'),
    pg_temp.expected (
      test_id ('project_a'),
      NULL,
      test_user_id ('admin_a'),
      NULL,
      '{}',
      jsonb_build_object(
        'invitation_id',
        current_setting('test.audit_invitation')::uuid,
        'scope',
        'project',
        'role',
        'editor',
        'target_type',
        NULL,
        'target_id',
        test_id ('project_a')
      )
    ),
    'AUDIT-SCOPE: create_invitations writes one invitation.insert row whose details are the id and the promised grant'
  );

SELECT
  pg_temp.mark ();

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

DELETE FROM public.invitations
WHERE
  id = current_setting('test.audit_invitation')::uuid;

SELECT
  pg_temp.as_owner ();

SELECT
  is (
    pg_temp.rows_since ('invitation.delete'),
    pg_temp.expected (
      test_id ('project_a'),
      NULL,
      test_user_id ('admin_a'),
      NULL,
      '{}',
      jsonb_build_object(
        'invitation_id',
        current_setting('test.audit_invitation')::uuid,
        'scope',
        'project',
        'role',
        'editor',
        'target_type',
        NULL,
        'target_id',
        test_id ('project_a')
      )
    ),
    'AUDIT-SCOPE: deleting an invitation through the table writes one invitation.delete row'
  );

-- An invitee who claims the promise.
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
    'cccccccc-cccc-cccc-cccc-000000000833',
    '00000000-0000-0000-0000-000000000000',
    'audit-invitee@example.org',
    '',
    'authenticated',
    'authenticated',
    now(),
    '{}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  set_config(
    'test.audit_claim_invitation',
    public.create_invitations (
      test_id ('project_a'),
      '[{"scope": "project", "role": "editor", "email": "audit-invitee@example.org"}]',
      false
    ) -> 0 ->> 'id',
    false
  );

SELECT
  pg_temp.as_owner ();

SELECT
  pg_temp.mark ();

SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-000000000833'
  );

SELECT
  public.claim_invitations (test_id ('project_a'));

SELECT
  pg_temp.as_owner ();

SELECT
  is (
    pg_temp.rows_since ('grant.claim'),
    pg_temp.expected (
      test_id ('project_a'),
      NULL,
      'cccccccc-cccc-cccc-cccc-000000000833',
      'cccccccc-cccc-cccc-cccc-000000000833',
      '{}',
      jsonb_build_object(
        'scope',
        'project',
        'target_type',
        NULL,
        'target_id',
        test_id ('project_a'),
        'role',
        'editor',
        'invitation_id',
        current_setting('test.audit_claim_invitation')::uuid,
        'grant_id',
        (
          SELECT
            g.id
          FROM
            public.grants g
          WHERE
            g.user_id = 'cccccccc-cccc-cccc-cccc-000000000833'
            AND g.scope = 'project'
            AND g.target_id = test_id ('project_a')
            AND g.role = 'editor'
        )
      )
    ),
    'AUDIT-SCOPE: claim_invitations writes one grant.claim row with the claimer as actor and subject, naming the invitation and the grant written'
  );

SELECT
  pg_temp.mark ();

SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-000000000833'
  );

SELECT
  public.claim_invitations (test_id ('project_a'));

SELECT
  pg_temp.as_owner ();

SELECT
  is (
    pg_temp.count_since (),
    0,
    'AUDIT-SCOPE: a second claim writes no row'
  );

-- A second invitation promising the grant the invitee already holds: it is claimed, and no grant is written.
SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  set_config(
    'test.audit_held_invitation',
    public.create_invitations (
      test_id ('project_a'),
      '[{"scope": "project", "role": "editor", "email": "audit-invitee@example.org"}]',
      false
    ) -> 0 ->> 'id',
    false
  );

SELECT
  pg_temp.as_owner ();

SELECT
  pg_temp.mark ();

SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-000000000833'
  );

SELECT
  public.claim_invitations (test_id ('project_a'));

SELECT
  pg_temp.as_owner ();

SELECT
  ok (
    (
      SELECT
        i.claimed_at IS NOT NULL
      FROM
        public.invitations i
      WHERE
        i.id = current_setting('test.audit_held_invitation')::uuid
    ),
    'AUDIT-SCOPE: an invitation of a grant the invitee already holds is claimed'
  );

SELECT
  is (
    pg_temp.rows_since ('grant.claim'),
    '[]'::jsonb,
    'AUDIT-SCOPE: claiming a grant the invitee already holds writes no grant.claim row'
  );

-- Settings and customization of project A.
SELECT
  pg_temp.mark ();

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

UPDATE public.app_settings
SET
  settings = settings || '{"theme": "dark"}'
WHERE
  project_id = test_id ('project_a');

SELECT
  pg_temp.as_owner ();

SELECT
  is (
    pg_temp.rows_since ('settings.write'),
    pg_temp.expected (
      test_id ('project_a'),
      NULL,
      test_user_id ('admin_a'),
      NULL,
      '{theme}',
      '{}'
    ),
    'AUDIT-SCOPE: a settings write writes one settings.write row naming the changed key'
  );

SELECT
  pg_temp.mark ();

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

UPDATE public.app_settings
SET
  customization = coalesce(customization, '{}') || '{"publisherName": {"en": "Audit"}}'
WHERE
  project_id = test_id ('project_a');

SELECT
  pg_temp.as_owner ();

SELECT
  is (
    pg_temp.rows_since ('customization.write'),
    pg_temp.expected (
      test_id ('project_a'),
      NULL,
      test_user_id ('admin_a'),
      NULL,
      '{publisherName}',
      '{}'
    ),
    'AUDIT-SCOPE: a customization write writes one customization.write row naming the changed key'
  );

SELECT
  pg_temp.mark ();

UPDATE public.app_settings
SET
  external_id = 'audit-settings-a'
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    pg_temp.count_since (),
    0,
    'AUDIT-SCOPE: an update that changes neither settings nor customization writes no row'
  );

SELECT
  pg_temp.mark ();

UPDATE public.app_settings
SET
  settings = settings || '{"theme": "light"}'
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    pg_temp.rows_since ('settings.write'),
    pg_temp.expected (
      test_id ('project_a'),
      NULL,
      NULL,
      NULL,
      '{theme}',
      '{}'
    ),
    'AUDIT-SCOPE: the owner''s settings write is recorded with no actor'
  );

-- A session whose user does not exist: the write lands and its row has no actor.
SELECT
  pg_temp.mark ();

SELECT
  set_config(
    'request.jwt.claim.sub',
    'cccccccc-cccc-cccc-cccc-0000000008ff',
    true
  );

SELECT
  lives_ok (
    $$UPDATE public.app_settings SET settings = settings || '{"theme": "dark"}' WHERE project_id = test_id ('project_a')$$,
    'AUDIT-SCOPE: a write by a session whose user does not exist is not refused by the log'
  );

SELECT
  pg_temp.as_owner ();

SELECT
  is (
    pg_temp.rows_since ('settings.write'),
    pg_temp.expected (
      test_id ('project_a'),
      NULL,
      NULL,
      NULL,
      '{theme}',
      '{}'
    ),
    'AUDIT-SCOPE: that write is recorded with no actor'
  );

-- No row written in this transaction holds an address.
SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log l
      WHERE
        l.created_at = now()
        AND (
          strpos(l.details::text, '@') > 0
          OR strpos(array_to_string(l.fields, ','), '@') > 0
        )
    ),
    0,
    'AUDIT-SCOPE: no row written in this file holds an @ in its details or fields'
  );

-- A project with an invitation, a host and a settings row is deleted.
INSERT INTO
  public.projects (id, account_id, name)
VALUES
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-000000000830',
    test_id ('account_a'),
    'Audit cascade'
  );

INSERT INTO
  public.app_settings (project_id, settings)
VALUES
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-000000000830',
    '{"theme": "light"}'
  );

INSERT INTO
  public.project_domains (host, project_id, kind)
VALUES
  (
    'cascade.vaa.example.org',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000000830',
    'subdomain'
  );

INSERT INTO
  public.invitations (project_id, scope, target_id, role, email)
VALUES
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-000000000830',
    'project',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000000830',
    'editor',
    'cascade@example.org'
  );

SELECT
  lives_ok (
    $$DELETE FROM public.projects WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-000000000830'$$,
    'AUDIT-SCOPE: a project with an invitation, a host and a settings row is deleted'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        project_id = 'aaaaaaaa-aaaa-aaaa-aaaa-000000000830'
    ),
    0,
    'AUDIT-SCOPE: no audit row names the deleted project'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        action = 'project.create'
        AND project_id IS NULL
        AND account_id = test_id ('account_a')
        AND details = '{"project_id": "aaaaaaaa-aaaa-aaaa-aaaa-000000000830"}'
    ),
    1,
    'AUDIT-SCOPE: the account''s project.create row outlives the deleted project'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        action = 'project.create'
        AND details ->> 'project_id' = 'aaaaaaaa-aaaa-aaaa-aaaa-000000000830'
    ),
    1,
    'AUDIT-SCOPE: the account''s admin reads that row'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        action = 'project.create'
        AND details ->> 'project_id' = 'aaaaaaaa-aaaa-aaaa-aaaa-000000000830'
    ),
    0,
    'AUDIT-SCOPE: a project admin of the account does not read that row'
  );

SELECT
  pg_temp.as_owner ();

-- A project deleted by an account admin.
INSERT INTO
  public.projects (id, account_id, name)
VALUES
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-000000000831',
    test_id ('account_a'),
    'Audit deletion'
  );

SELECT
  pg_temp.mark ();

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

SELECT
  lives_ok (
    $$DELETE FROM public.projects WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-000000000831'$$,
    'AUDIT-SCOPE: an account admin deletes a project of the account'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        action = 'project.delete'
        AND details ->> 'project_id' = 'aaaaaaaa-aaaa-aaaa-aaaa-000000000831'
    ),
    1,
    'AUDIT-SCOPE: the account''s admin reads the project.delete row'
  );

SELECT
  pg_temp.as_owner ();

SELECT
  is (
    pg_temp.rows_since ('project.delete'),
    pg_temp.expected (
      NULL,
      test_id ('account_a'),
      test_user_id ('account_admin_a'),
      NULL,
      '{}',
      '{"project_id": "aaaaaaaa-aaaa-aaaa-aaaa-000000000831"}'
    ),
    'AUDIT-SCOPE: deleting a project writes one project.delete row of its account, naming the project'
  );

-- An account deleted with its project.
INSERT INTO
  public.accounts (id, name)
VALUES
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-000000000832',
    'Audit account'
  );

INSERT INTO
  public.projects (id, account_id, name)
VALUES
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-000000000833',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000000832',
    'Audit account cascade'
  );

SELECT
  pg_temp.mark ();

SELECT
  lives_ok (
    $$DELETE FROM public.accounts WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-000000000832'$$,
    'AUDIT-SCOPE: an account with a project is deleted'
  );

SELECT
  is (
    pg_temp.rows_since ('project.delete'),
    '[]'::jsonb,
    'AUDIT-SCOPE: the project deleted by its account''s cascade writes no project.delete row'
  );

-- Who reads this section's rows.
SELECT
  set_config(
    'test.section3_project_a_rows',
    (
      SELECT
        count(*)::text
      FROM
        public.admin_audit_log
      WHERE
        id > current_setting('test.section3_floor')::bigint
        AND project_id = test_id ('project_a')
    ),
    false
  );

SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-000000000831'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        id > current_setting('test.section3_floor')::bigint
    ),
    0,
    'AUDIT-SCOPE: a project editor reads none of the rows of this section'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.admin_audit_log
      WHERE
        id > current_setting('test.section3_floor')::bigint
        AND project_id = test_id ('project_a')
    ),
    current_setting('test.section3_project_a_rows')::integer,
    'AUDIT-SCOPE: the project''s admin reads every row of this section in project A'
  );

SELECT
  pg_temp.as_owner ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
