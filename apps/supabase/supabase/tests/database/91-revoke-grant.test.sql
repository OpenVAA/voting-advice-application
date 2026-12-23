-- 91-revoke-grant.test.sql: admin_revoke_grant, taking a project's grant away
--
-- Asserts the map the function mirrors, the invitation insert map of 305-invitations.sql: an entity editor's grant is revoked with `project.edit_entities` on the project, a project editor's with `project.manage_editors`, a project admin's with `account.manage_admins` on the project's account, and any other shape of the project by nobody. Asserts that an account or global grant and a grant of another project are not revocable through it, that authority is asked before existence, the audit row of every revocation, the `editor.detach` row an entity grant's revocation also leaves on the entity, and the self rule: no caller revokes the grant that authorises the call, while a caller who also holds a wider grant may drop the narrower one.
--
-- The self rule cannot be reached with the matrix as it is, because no role may revoke its own level. Its last section therefore replaces public.grant_role_permissions inside this file's transaction, which the ROLLBACK at the end undoes.
--
-- Every assertion's description begins with `REVOKE-GRANT: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 301-auth-functions.sql (public.grant_role_permissions, public.user_can)
-- - 307-audit-triggers.sql (private.audit_append)
-- - 507-admin-contestant-rpcs.sql (private.audit_record)
-- - 511-access-rpcs.sql (public.admin_revoke_grant)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (51);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- Identities the fixture lacks: two project editors of project A, two more project admins of A, an admin of account B, a user with no grant, an entity admin on candidate_a, and a user holding both a project admin's and a project editor's grant on A.
CREATE FUNCTION pg_temp.local_user (p_id uuid, p_email text) RETURNS void LANGUAGE sql AS $fn$
  INSERT INTO auth.users (
    id, instance_id, email, encrypted_password, aud, role, email_confirmed_at,
    raw_user_meta_data, raw_app_meta_data, created_at, updated_at
  )
  VALUES (
    p_id, '00000000-0000-0000-0000-000000000000', p_email, '', 'authenticated', 'authenticated', now(),
    '{}'::jsonb, '{}'::jsonb, now(), now()
  );
$fn$;

CREATE FUNCTION pg_temp.uid (p_name text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $fn$
  SELECT CASE p_name
    WHEN 'project_editor_a' THEN 'cccccccc-cccc-cccc-cccc-000000000861'::uuid
    WHEN 'admin_a2' THEN 'cccccccc-cccc-cccc-cccc-000000000862'::uuid
    WHEN 'account_admin_b' THEN 'cccccccc-cccc-cccc-cccc-000000000863'::uuid
    WHEN 'no_grant' THEN 'cccccccc-cccc-cccc-cccc-000000000864'::uuid
    WHEN 'entity_admin_a' THEN 'cccccccc-cccc-cccc-cccc-000000000865'::uuid
    WHEN 'admin_a_editor' THEN 'cccccccc-cccc-cccc-cccc-000000000866'::uuid
    WHEN 'project_editor_a2' THEN 'cccccccc-cccc-cccc-cccc-000000000867'::uuid
    WHEN 'admin_a3' THEN 'cccccccc-cccc-cccc-cccc-000000000868'::uuid
    ELSE test_user_id (p_name)
  END;
$fn$;

SELECT
  pg_temp.local_user (pg_temp.uid (n), n || '@test.com')
FROM
  unnest(
    ARRAY[
      'project_editor_a',
      'admin_a2',
      'account_admin_b',
      'no_grant',
      'entity_admin_a',
      'admin_a_editor',
      'project_editor_a2',
      'admin_a3'
    ]
  ) AS n;

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    pg_temp.uid ('project_editor_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  ),
  (
    pg_temp.uid ('project_editor_a2'),
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  ),
  (
    pg_temp.uid ('admin_a2'),
    'project',
    NULL,
    test_id ('project_a'),
    'admin'
  ),
  (
    pg_temp.uid ('admin_a3'),
    'project',
    NULL,
    test_id ('project_a'),
    'admin'
  ),
  (
    pg_temp.uid ('account_admin_b'),
    'account',
    NULL,
    test_id ('account_b'),
    'admin'
  ),
  (
    pg_temp.uid ('entity_admin_a'),
    'entity',
    'candidate',
    test_id ('candidate_a'),
    'admin'
  ),
  (
    pg_temp.uid ('admin_a_editor'),
    'project',
    NULL,
    test_id ('project_a'),
    'admin'
  ),
  (
    pg_temp.uid ('admin_a_editor'),
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  );

-- The id of one identity's grant of one scope and role.
CREATE FUNCTION pg_temp.gid (p_name text, p_scope text, p_role text) RETURNS uuid LANGUAGE sql AS $fn$
  SELECT g.id
  FROM public.grants g
  WHERE g.user_id = pg_temp.uid(p_name)
    AND g.scope = p_scope::public.grant_scope_type
    AND g.role = p_role::public.grant_role_type;
$fn$;

-- One refused call by one identity, then whether the grant is still there.
CREATE FUNCTION pg_temp.refused (
  p_name text,
  p_project_id uuid,
  p_grant_id uuid,
  p_code text,
  p_what text
) RETURNS SETOF text LANGUAGE plpgsql AS $fn$
DECLARE
  v_exists boolean := EXISTS (SELECT 1 FROM public.grants g WHERE g.id = p_grant_id);
BEGIN
  PERFORM public.set_test_user('authenticated', pg_temp.uid(p_name));

  RETURN NEXT throws_ok(
    format($sql$SELECT public.admin_revoke_grant (%L::uuid, %L::uuid)$sql$, p_project_id, p_grant_id),
    p_code,
    NULL,
    format('REVOKE-GRANT: %s is refused with %s', p_what, p_code)
  );

  PERFORM public.reset_role();

  IF v_exists THEN
    RETURN NEXT ok(
      EXISTS (SELECT 1 FROM public.grants g WHERE g.id = p_grant_id),
      format('REVOKE-GRANT: after %s is refused, the grant is still there', p_what)
    );
  END IF;
END;
$fn$;

-- One allowed call by one identity, then: the grant is gone, and one grant.revoke row names the actor, the project, the holder and the grant.
CREATE FUNCTION pg_temp.revoked (
  p_name text,
  p_project_id uuid,
  p_grant_id uuid,
  p_what text
) RETURNS SETOF text LANGUAGE plpgsql AS $fn$
DECLARE
  v_grant public.grants;
BEGIN
  SELECT g.* INTO v_grant FROM public.grants g WHERE g.id = p_grant_id;

  PERFORM public.set_test_user('authenticated', pg_temp.uid(p_name));

  RETURN NEXT lives_ok(
    format($sql$SELECT public.admin_revoke_grant (%L::uuid, %L::uuid)$sql$, p_project_id, p_grant_id),
    format('REVOKE-GRANT: %s', p_what)
  );

  PERFORM public.reset_role();

  RETURN NEXT ok(
    v_grant.id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.grants g WHERE g.id = p_grant_id),
    format('REVOKE-GRANT: after %s, the grant is gone', p_what)
  );

  RETURN NEXT is(
    (
      SELECT count(*)
      FROM public.admin_audit_log l
      WHERE l.action = 'grant.revoke'
        AND l.actor_id = pg_temp.uid(p_name)
        AND l.project_id = p_project_id
        AND l.account_id IS NULL
        AND l.entity_id IS NULL
        AND l.subject_user_id = v_grant.user_id
        AND l.details = jsonb_build_object(
          'scope', v_grant.scope,
          'role', v_grant.role,
          'target_type', v_grant.target_type,
          'target_id', v_grant.target_id
        )
    ),
    1::bigint,
    format('REVOKE-GRANT: after %s, one grant.revoke row names the actor, the project, the holder and the grant', p_what)
  );
END;
$fn$;

-- =====================================================================
-- Who may call it
-- =====================================================================
SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'public.admin_revoke_grant(uuid,uuid)',
      'EXECUTE'
    ),
    'REVOKE-GRANT: anon cannot execute admin_revoke_grant'
  );

SELECT
  pg_temp.refused (
    'admin_a',
    NULL,
    pg_temp.gid ('project_editor_a2', 'project', 'editor'),
    '22023',
    'a NULL project'
  );

SELECT
  pg_temp.refused (
    'admin_a',
    test_id ('project_a'),
    NULL,
    '22023',
    'a NULL grant'
  );

-- =====================================================================
-- Refusals: the map, other tenants, grants from above, no arm
-- =====================================================================
SELECT
  pg_temp.refused (
    'admin_a',
    test_id ('project_a'),
    pg_temp.gid ('admin_a2', 'project', 'admin'),
    '42501',
    'a project admin revoking another project admin''s grant'
  );

SELECT
  pg_temp.refused (
    'project_editor_a',
    test_id ('project_a'),
    pg_temp.gid ('project_editor_a2', 'project', 'editor'),
    '42501',
    'a project editor revoking another project editor''s grant'
  );

SELECT
  pg_temp.refused (
    'candidate_a',
    test_id ('project_a'),
    pg_temp.gid ('candidate_a2', 'entity', 'editor'),
    '42501',
    'a candidate revoking another candidate''s grant'
  );

SELECT
  pg_temp.refused (
    'admin_b',
    test_id ('project_a'),
    pg_temp.gid ('project_editor_a2', 'project', 'editor'),
    '42501',
    'another project''s admin revoking a grant of project A'
  );

SELECT
  pg_temp.refused (
    'admin_b',
    test_id ('project_b'),
    pg_temp.gid ('project_editor_a2', 'project', 'editor'),
    'P0002',
    'another project''s admin naming their own project and a grant of project A'
  );

SELECT
  pg_temp.refused (
    'account_admin_b',
    test_id ('project_a'),
    pg_temp.gid ('project_editor_a2', 'project', 'editor'),
    '42501',
    'another account''s admin revoking a grant of project A'
  );

SELECT
  pg_temp.refused (
    'super_admin',
    test_id ('project_a'),
    pg_temp.gid ('account_admin_a', 'account', 'admin'),
    'P0002',
    'a global admin revoking an account grant through project A'
  );

SELECT
  pg_temp.refused (
    'super_admin',
    test_id ('project_a'),
    pg_temp.gid ('super_admin', 'global', 'admin'),
    'P0002',
    'a global admin revoking their own global grant through project A'
  );

SELECT
  pg_temp.refused (
    'admin_a',
    test_id ('project_a'),
    gen_random_uuid(),
    'P0002',
    'a grant id that names no grant, asked by a project admin,'
  );

SELECT
  pg_temp.refused (
    'project_editor_a',
    test_id ('project_a'),
    gen_random_uuid(),
    'P0002',
    'a grant id that names no grant, asked by a project editor, who may revoke entity editors'' grants,'
  );

SELECT
  pg_temp.refused (
    'candidate_a',
    test_id ('project_a'),
    gen_random_uuid(),
    '42501',
    'a grant id that names no grant, asked by a candidate, who may revoke no grant of the project,'
  );

SELECT
  pg_temp.refused (
    'admin_a',
    test_id ('project_a'),
    pg_temp.gid ('entity_admin_a', 'entity', 'admin'),
    '42501',
    'a project admin revoking an entity admin''s grant, which no arm admits,'
  );

SELECT
  pg_temp.refused (
    'super_admin',
    test_id ('project_a'),
    pg_temp.gid ('entity_admin_a', 'entity', 'admin'),
    '42501',
    'a global admin revoking an entity admin''s grant, which no arm admits,'
  );

-- =====================================================================
-- Allowed revocations
-- =====================================================================
SELECT
  pg_temp.revoked (
    'admin_a',
    test_id ('project_a'),
    pg_temp.gid ('project_editor_a', 'project', 'editor'),
    'a project admin revokes a project editor''s grant'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'editor.detach'
    ),
    0::bigint,
    'REVOKE-GRANT: the revocation of a project grant writes no editor.detach row'
  );

SELECT
  set_test_user ('authenticated', pg_temp.uid ('project_editor_a'));

SELECT
  ok (
    NOT user_can (
      'project',
      test_id ('project_a'),
      'project.edit_entities'
    ),
    'REVOKE-GRANT: the revoked project editor is refused at once, token unchanged'
  );

SELECT
  reset_role ();

SELECT
  pg_temp.revoked (
    'admin_a',
    test_id ('project_a'),
    pg_temp.gid ('candidate_a', 'entity', 'editor'),
    'a project admin revokes a candidate''s editor grant'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'editor.detach'
        AND l.actor_id = pg_temp.uid ('admin_a')
        AND l.project_id = test_id ('project_a')
        AND l.entity_type = 'candidate'
        AND l.entity_id = test_id ('candidate_a')
        AND l.fields = '{}'
    ),
    1::bigint,
    'REVOKE-GRANT: the revocation of a candidate''s editor grant also writes one editor.detach row on the candidate'
  );

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    pg_temp.uid ('project_editor_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  );

SELECT
  pg_temp.revoked (
    'project_editor_a',
    test_id ('project_a'),
    pg_temp.gid ('candidate_a2', 'entity', 'editor'),
    'a project editor revokes a candidate''s editor grant'
  );

SELECT
  pg_temp.revoked (
    'account_admin_a',
    test_id ('project_a'),
    pg_temp.gid ('admin_a2', 'project', 'admin'),
    'an account admin revokes a project admin''s grant'
  );

SELECT
  pg_temp.revoked (
    'super_admin',
    test_id ('project_a'),
    pg_temp.gid ('admin_a3', 'project', 'admin'),
    'a global admin revokes a project admin''s grant'
  );

SELECT
  pg_temp.revoked (
    'admin_a_editor',
    test_id ('project_a'),
    pg_temp.gid ('admin_a_editor', 'project', 'editor'),
    'a project admin who is also a project editor revokes their own editor grant'
  );

-- =====================================================================
-- The self rule, under a matrix changed inside this transaction
-- =====================================================================
-- The body of public.grant_role_permissions from 301-auth-functions.sql, with `project.manage_editors` added to the project editor's row only, so a project editor's own grant authorises its own revocation. The file's ROLLBACK undoes the replacement.
CREATE OR REPLACE FUNCTION public.grant_role_permissions (
  p_scope public.grant_scope_type,
  p_role public.grant_role_type,
  p_target_type public.entity_type
) RETURNS public.grant_permission[] LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN (p_scope, p_role) = ('global', 'admin') THEN ARRAY[
      'feedback.read',
      'feedback.manage',
      'account.edit_settings',
      'account.manage_projects',
      'account.manage_admins',
      'project.manage_editors',
      'project.edit_project_settings',
      'project.edit_app_settings',
      'project.edit_structure',
      'project.edit_questions',
      'project.read_structure',
      'project.edit_entities',
      'project.edit_nominations',
      'project.read_entities',
      'entity.edit_answers',
      'entity.read_answers',
      'entity.edit_immutable',
      'entity.invite_children',
      'entity.confirm',
      'nomination.edit',
      'nomination.read',
      'nomination.confirm',
      'nomination.create_parent'
    ]::public.grant_permission[]
    WHEN (p_scope, p_role) = ('account', 'admin') THEN ARRAY[
      'feedback.read',
      'feedback.manage',
      'account.edit_settings',
      'account.manage_projects',
      'account.manage_admins',
      'project.manage_editors',
      'project.edit_project_settings',
      'project.edit_app_settings',
      'project.edit_structure',
      'project.edit_questions',
      'project.read_structure',
      'project.edit_entities',
      'project.edit_nominations',
      'project.read_entities',
      'entity.edit_answers',
      'entity.read_answers',
      'entity.edit_immutable',
      'entity.invite_children',
      'entity.confirm',
      'nomination.edit',
      'nomination.read',
      'nomination.confirm',
      'nomination.create_parent'
    ]::public.grant_permission[]
    WHEN (p_scope, p_role) = ('project', 'admin') THEN ARRAY[
      'feedback.read',
      'feedback.manage',
      'project.manage_editors',
      'project.edit_project_settings',
      'project.edit_app_settings',
      'project.edit_structure',
      'project.edit_questions',
      'project.read_structure',
      'project.edit_entities',
      'project.edit_nominations',
      'project.read_entities',
      'entity.edit_answers',
      'entity.read_answers',
      'entity.edit_immutable',
      'entity.invite_children',
      'entity.confirm',
      'nomination.edit',
      'nomination.read',
      'nomination.confirm',
      'nomination.create_parent'
    ]::public.grant_permission[]
    WHEN (p_scope, p_role) = ('project', 'editor') THEN ARRAY[
      'feedback.read',
      'feedback.manage',
      'project.manage_editors',
      'project.edit_app_settings',
      'project.edit_structure',
      'project.edit_questions',
      'project.read_structure',
      'project.edit_entities',
      'project.edit_nominations',
      'project.read_entities',
      'entity.edit_answers',
      'entity.read_answers',
      'entity.edit_immutable',
      'entity.invite_children',
      'entity.confirm',
      'nomination.edit',
      'nomination.read',
      'nomination.create_parent'
    ]::public.grant_permission[]
    WHEN (p_scope, p_role, p_target_type) = ('entity', 'editor', 'organization') THEN ARRAY[
      'project.read_structure',
      'entity.edit_answers',
      'entity.read_answers',
      'entity.invite_children',
      'nomination.edit',
      'nomination.read',
      'nomination.create_parent'
    ]::public.grant_permission[]
    WHEN p_scope = 'entity' AND p_role = 'editor'
      AND p_target_type IN ('candidate', 'faction', 'alliance') THEN ARRAY[
      'project.read_structure',
      'entity.edit_answers',
      'entity.read_answers',
      'nomination.edit',
      'nomination.read',
      'nomination.create_parent'
    ]::public.grant_permission[]
    ELSE ARRAY[]::public.grant_permission[]
  END;
$$;

SELECT
  pg_temp.refused (
    'project_editor_a',
    test_id ('project_a'),
    pg_temp.gid ('project_editor_a', 'project', 'editor'),
    'OV106',
    'a project editor revoking the editor grant that alone authorises the call'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'grant.revoke'
    ),
    6::bigint,
    'REVOKE-GRANT: only the six allowed revocations wrote a grant.revoke row'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
