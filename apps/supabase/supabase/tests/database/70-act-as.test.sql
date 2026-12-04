-- 70-act-as.test.sql: an administrator reads and writes a contestant's data in the Contestant App
--
-- The three admin reads `admin_get_entity_user_data`, `admin_get_entity_nominations` and `admin_get_nomination_parent_options` answer a global admin, an account admin, a project admin and a project editor of the entity's project with what the entity's own editor reads, and answer no row or NULL to everyone else, anon by privilege. The three writers `upsert_answers`, `update_entity_properties` and `set_entity_nominations` admit those four roles under each of the three locks: contestant editing `locked`, `nominationsLocked`, and the Contestant App switched off. A write that lands and changes something, by a caller who holds the admin permission and is not the entity's own editor, adds one row of public.admin_audit_log naming the changed question ids, column names or nomination ids; the entity's own editor, an unchanged write and a refused write add none. An admin's edit of a confirmed nomination keeps it confirmed; a project editor's turns it off. Every assertion's description begins with `ACT-AS: `.
--
-- `updated_at` is set by a trigger to the transaction's start time, which is one value for the whole file, so a stale version is the current one less a second.
--
-- The project editor is an auth user of this transaction only, as in 12-user-can.test.sql.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 110-admin-audit-log.sql (public.admin_audit_log)
-- - 503-entity-rpcs.sql (the editor and admin reads, upsert_answers, update_entity_properties, set_entity_nominations)
-- - 507-admin-contestant-rpcs.sql (private.audit_record)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (99);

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

-- Signs in one of the fixture's users, or the project editor as `editor`. Every grant is already in the table.
CREATE FUNCTION pg_temp.as_user (p_who text) RETURNS void LANGUAGE sql AS $fn$
  SELECT set_test_user (
    'authenticated',
    CASE WHEN p_who = 'editor' THEN 'cccccccc-cccc-cccc-cccc-0000000000e1'::uuid ELSE test_user_id (p_who) END,
    '[]'::jsonb
  );
$fn$;

-- The row's version, read as the fixture owner.
CREATE FUNCTION pg_temp.version_of (
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $fn$
  SELECT CASE p_entity_type
    WHEN 'candidate' THEN (SELECT c.updated_at FROM public.candidates c WHERE c.id = p_entity_id)
    WHEN 'organization' THEN (SELECT o.updated_at FROM public.organizations o WHERE o.id = p_entity_id)
  END;
$fn$;

-- The writable nominations of an entity with their versions, read as the fixture owner.
CREATE FUNCTION pg_temp.versions_now (p_type text, p_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $fn$
  SELECT COALESCE(jsonb_object_agg(n.id, n.updated_at), '{}'::jsonb)
  FROM public.nominations n
  JOIN public.elections e ON e.id = n.election_id
  WHERE (
      (p_type = 'candidate' AND n.candidate_id = p_id)
      OR (p_type = 'organization' AND n.organization_id = p_id)
    )
    AND COALESCE(n.election_round, 1) = COALESCE(e.current_round, 1)
    AND public.nomination_shape_rule(e.nomination_shape, p_type::public.entity_type) IN ('admitted', 'parent_required');
$fn$;

-- Sets project A's `access.contestantEditing`, keeping every other member of the row.
CREATE FUNCTION pg_temp.set_editing (p_value text) RETURNS void LANGUAGE sql AS $fn$
  UPDATE public.app_settings
  SET settings = jsonb_recursive_merge(settings, jsonb_build_object('access', jsonb_build_object('contestantEditing', p_value)))
  WHERE project_id = public.test_id('project_a');
$fn$;

-- Sets project A's `access.contestantApp`, keeping every other member of the row.
CREATE FUNCTION pg_temp.set_app_open (p_open boolean) RETURNS void LANGUAGE sql AS $fn$
  UPDATE public.app_settings
  SET settings = jsonb_recursive_merge(settings, jsonb_build_object('access', jsonb_build_object('contestantApp', p_open)))
  WHERE project_id = public.test_id('project_a');
$fn$;

-- The audit rows of one action on one entity.
CREATE FUNCTION pg_temp.audit_count (p_action text, p_entity uuid) RETURNS integer LANGUAGE sql STABLE AS $fn$
  SELECT count(*)::integer FROM public.admin_audit_log l WHERE l.action = p_action AND l.entity_id = p_entity;
$fn$;

-- candidate_a's nomination, kept at its contest and parent, with a symbol.
CREATE FUNCTION pg_temp.kept_nomination (p_symbol text) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $fn$
  SELECT jsonb_build_object(
    'id', public.test_id('nomination_cand_a'),
    'election_id', public.test_id('election_a'),
    'constituency_id', public.test_id('constituency_a'),
    'election_symbol', p_symbol,
    'parent', jsonb_build_object('kind', 'keep'));
$fn$;

-- The three writes, as the signed-in caller, each at the row's current version.
CREATE FUNCTION pg_temp.write_answers (p_type text, p_id uuid, p_value integer) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT public.upsert_answers (
    p_type::public.entity_type,
    p_id,
    jsonb_build_object(public.test_id('question_a')::text, jsonb_build_object('value', p_value)),
    pg_temp.version_of (p_type::public.entity_type, p_id)
  );
$fn$;

CREATE FUNCTION pg_temp.write_last_name (p_name text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT public.update_entity_properties (
    'candidate',
    public.test_id('candidate_a'),
    jsonb_build_object('last_name', p_name),
    pg_temp.version_of ('candidate', public.test_id('candidate_a'))
  );
$fn$;

-- Writes candidate_a's set as its one nomination with this symbol, so any other nomination of the candidate is deleted.
CREATE FUNCTION pg_temp.write_symbol (p_symbol text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT public.set_entity_nominations (
    'candidate',
    public.test_id('candidate_a'),
    jsonb_build_array(pg_temp.kept_nomination (p_symbol)),
    pg_temp.versions_now ('candidate', public.test_id('candidate_a'))
  );
$fn$;

-- Values this file reads under one role and compares under another.
CREATE TEMP TABLE reads (name text PRIMARY KEY, value jsonb);

GRANT ALL ON reads TO authenticated;

-- =====================================================================
-- The admin reads: who they answer
-- =====================================================================
-- The entity's own editor reads first, so each admin's read can be compared with it.
SELECT
  pg_temp.as_user ('candidate_a');

INSERT INTO
  reads
SELECT
  'nominations',
  public.get_entity_nominations (
    test_id ('project_a'),
    'candidate',
    test_id ('candidate_a')
  );

INSERT INTO
  reads
SELECT
  'parents',
  public.get_nomination_parent_options (
    test_id ('project_a'),
    'candidate',
    test_id ('candidate_a'),
    '[]'::jsonb
  );

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  ok (
    (
      SELECT
        count(*) = 1
        AND bool_and(r.confirmed IS NOT NULL)
        AND bool_and(
          r.updated_at = pg_temp.version_of ('candidate', test_id ('candidate_a'))
        )
      FROM
        public.admin_get_entity_user_data (
          test_id ('project_a'),
          'candidate',
          test_id ('candidate_a')
        ) AS r
    ),
    'ACT-AS: admin_get_entity_user_data answers a project admin one row of the candidate, with its confirmation and version'
  );

SELECT
  is (
    public.admin_get_entity_nominations (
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
        name = 'nominations'
    ),
    'ACT-AS: admin_get_entity_nominations answers a project admin what get_entity_nominations answers the entity''s own editor'
  );

SELECT
  is (
    public.admin_get_nomination_parent_options (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a'),
      '[]'::jsonb
    ),
    (
      SELECT
        value
      FROM
        reads
      WHERE
        name = 'parents'
    ),
    'ACT-AS: admin_get_nomination_parent_options answers a project admin what get_nomination_parent_options answers the entity''s own editor'
  );

SELECT
  pg_temp.as_user ('account_admin_a');

SELECT
  ok (
    (
      SELECT
        count(*) = 1
        AND bool_and(r.confirmed IS NOT NULL)
        AND bool_and(
          r.updated_at = pg_temp.version_of ('candidate', test_id ('candidate_a'))
        )
      FROM
        public.admin_get_entity_user_data (
          test_id ('project_a'),
          'candidate',
          test_id ('candidate_a')
        ) AS r
    ),
    'ACT-AS: admin_get_entity_user_data answers an account admin one row of the candidate, with its confirmation and version'
  );

SELECT
  is (
    public.admin_get_entity_nominations (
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
        name = 'nominations'
    ),
    'ACT-AS: admin_get_entity_nominations answers an account admin what get_entity_nominations answers the entity''s own editor'
  );

SELECT
  is (
    public.admin_get_nomination_parent_options (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a'),
      '[]'::jsonb
    ),
    (
      SELECT
        value
      FROM
        reads
      WHERE
        name = 'parents'
    ),
    'ACT-AS: admin_get_nomination_parent_options answers an account admin what get_nomination_parent_options answers the entity''s own editor'
  );

SELECT
  pg_temp.as_user ('super_admin');

SELECT
  ok (
    (
      SELECT
        count(*) = 1
        AND bool_and(r.confirmed IS NOT NULL)
        AND bool_and(
          r.updated_at = pg_temp.version_of ('candidate', test_id ('candidate_a'))
        )
      FROM
        public.admin_get_entity_user_data (
          test_id ('project_a'),
          'candidate',
          test_id ('candidate_a')
        ) AS r
    ),
    'ACT-AS: admin_get_entity_user_data answers a global admin one row of the candidate, with its confirmation and version'
  );

SELECT
  is (
    public.admin_get_entity_nominations (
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
        name = 'nominations'
    ),
    'ACT-AS: admin_get_entity_nominations answers a global admin what get_entity_nominations answers the entity''s own editor'
  );

SELECT
  is (
    public.admin_get_nomination_parent_options (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a'),
      '[]'::jsonb
    ),
    (
      SELECT
        value
      FROM
        reads
      WHERE
        name = 'parents'
    ),
    'ACT-AS: admin_get_nomination_parent_options answers a global admin what get_nomination_parent_options answers the entity''s own editor'
  );

SELECT
  pg_temp.as_user ('editor');

SELECT
  ok (
    (
      SELECT
        count(*) = 1
        AND bool_and(r.confirmed IS NOT NULL)
        AND bool_and(
          r.updated_at = pg_temp.version_of ('candidate', test_id ('candidate_a'))
        )
      FROM
        public.admin_get_entity_user_data (
          test_id ('project_a'),
          'candidate',
          test_id ('candidate_a')
        ) AS r
    ),
    'ACT-AS: admin_get_entity_user_data answers a project editor one row of the candidate, with its confirmation and version'
  );

SELECT
  is (
    public.admin_get_entity_nominations (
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
        name = 'nominations'
    ),
    'ACT-AS: admin_get_entity_nominations answers a project editor what get_entity_nominations answers the entity''s own editor'
  );

SELECT
  is (
    public.admin_get_nomination_parent_options (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a'),
      '[]'::jsonb
    ),
    (
      SELECT
        value
      FROM
        reads
      WHERE
        name = 'parents'
    ),
    'ACT-AS: admin_get_nomination_parent_options answers a project editor what get_nomination_parent_options answers the entity''s own editor'
  );

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  ok (
    (
      SELECT
        jsonb_array_length(
          public.admin_get_entity_nominations (
            test_id ('project_a'),
            'candidate',
            test_id ('candidate_a')
          )
        ) = 1
    ),
    'ACT-AS: the nominations a project admin reads are the candidate''s one nomination'
  );

SELECT
  is (
    (
      SELECT
        r.name ->> 'en'
      FROM
        public.admin_get_entity_user_data (
          test_id ('project_a'),
          'organization',
          test_id ('org_a')
        ) AS r
    ),
    (
      SELECT
        o.name ->> 'en'
      FROM
        public.organizations o
      WHERE
        o.id = test_id ('org_a')
    ),
    'ACT-AS: admin_get_entity_user_data answers a project admin the row of an organization'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_get_entity_user_data (
          test_id ('project_b'),
          'candidate',
          test_id ('candidate_a')
        )
    ),
    0::bigint,
    'ACT-AS: admin_get_entity_user_data answers no row when the project named is not the entity''s'
  );

SELECT
  is (
    public.admin_get_entity_nominations (
      test_id ('project_b'),
      'candidate',
      test_id ('candidate_a')
    ),
    NULL,
    'ACT-AS: admin_get_entity_nominations answers NULL when the project named is not the entity''s'
  );

SELECT
  is (
    public.admin_get_nomination_parent_options (
      test_id ('project_b'),
      'candidate',
      test_id ('candidate_a'),
      '[]'::jsonb
    ),
    NULL,
    'ACT-AS: admin_get_nomination_parent_options answers NULL when the project named is not the entity''s'
  );

SELECT
  is (
    public.admin_get_entity_nominations (NULL, 'candidate', test_id ('candidate_a')),
    NULL,
    'ACT-AS: admin_get_entity_nominations answers NULL for a NULL argument'
  );

-- =====================================================================
-- The admin reads: who they refuse
-- =====================================================================
SELECT
  pg_temp.as_user ('candidate_a');

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_get_entity_user_data (
          test_id ('project_a'),
          'candidate',
          test_id ('candidate_a')
        )
    ),
    0::bigint,
    'ACT-AS: admin_get_entity_user_data answers the candidate''s own editor, who holds no admin grant no row'
  );

SELECT
  is (
    public.admin_get_entity_nominations (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a')
    ),
    NULL,
    'ACT-AS: admin_get_entity_nominations answers the candidate''s own editor, who holds no admin grant NULL'
  );

SELECT
  is (
    public.admin_get_nomination_parent_options (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a'),
      '[]'::jsonb
    ),
    NULL,
    'ACT-AS: admin_get_nomination_parent_options answers the candidate''s own editor, who holds no admin grant NULL'
  );

SELECT
  pg_temp.as_user ('candidate_b');

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_get_entity_user_data (
          test_id ('project_a'),
          'candidate',
          test_id ('candidate_a')
        )
    ),
    0::bigint,
    'ACT-AS: admin_get_entity_user_data answers a candidate of another project no row'
  );

SELECT
  is (
    public.admin_get_entity_nominations (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a')
    ),
    NULL,
    'ACT-AS: admin_get_entity_nominations answers a candidate of another project NULL'
  );

SELECT
  is (
    public.admin_get_nomination_parent_options (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a'),
      '[]'::jsonb
    ),
    NULL,
    'ACT-AS: admin_get_nomination_parent_options answers a candidate of another project NULL'
  );

SELECT
  pg_temp.as_user ('admin_b');

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_get_entity_user_data (
          test_id ('project_a'),
          'candidate',
          test_id ('candidate_a')
        )
    ),
    0::bigint,
    'ACT-AS: admin_get_entity_user_data answers another project''s admin no row'
  );

SELECT
  is (
    public.admin_get_entity_nominations (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a')
    ),
    NULL,
    'ACT-AS: admin_get_entity_nominations answers another project''s admin NULL'
  );

SELECT
  is (
    public.admin_get_nomination_parent_options (
      test_id ('project_a'),
      'candidate',
      test_id ('candidate_a'),
      '[]'::jsonb
    ),
    NULL,
    'ACT-AS: admin_get_nomination_parent_options answers another project''s admin NULL'
  );

SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    format(
      $$SELECT * FROM public.admin_get_entity_user_data (%L, 'candidate', %L)$$,
      test_id ('project_a'),
      test_id ('candidate_a')
    ),
    '42501',
    NULL,
    'ACT-AS: anon cannot execute admin_get_entity_user_data'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_get_entity_nominations (%L, 'candidate', %L)$$,
      test_id ('project_a'),
      test_id ('candidate_a')
    ),
    '42501',
    NULL,
    'ACT-AS: anon cannot execute admin_get_entity_nominations'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_get_nomination_parent_options (%L, 'candidate', %L, '[]'::jsonb)$$,
      test_id ('project_a'),
      test_id ('candidate_a')
    ),
    '42501',
    NULL,
    'ACT-AS: anon cannot execute admin_get_nomination_parent_options'
  );

SELECT
  reset_role ();

SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'private.entity_nominations_projection(uuid, public.entity_type, uuid)',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'authenticated',
      'private.entity_nominations_projection(uuid, public.entity_type, uuid)',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'service_role',
      'private.entity_nominations_projection(uuid, public.entity_type, uuid)',
      'EXECUTE'
    ),
    'ACT-AS: no API role may execute private.entity_nominations_projection'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'private.nomination_parent_options_projection(uuid, public.entity_type, uuid, jsonb)',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'authenticated',
      'private.nomination_parent_options_projection(uuid, public.entity_type, uuid, jsonb)',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'service_role',
      'private.nomination_parent_options_projection(uuid, public.entity_type, uuid, jsonb)',
      'EXECUTE'
    ),
    'ACT-AS: no API role may execute private.nomination_parent_options_projection'
  );

-- =====================================================================
-- The locks: every admin role writes under each of them
-- =====================================================================
SELECT
  reset_role ();

SELECT
  pg_temp.set_editing ('locked');

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  lives_ok (
    $$SELECT pg_temp.write_answers ('candidate', test_id ('candidate_a'), 2)$$,
    'ACT-AS: with editing locked, a project admin''s upsert_answers is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_last_name ('Alpha locked admin_a')$$,
    'ACT-AS: with editing locked, a project admin''s update_entity_properties is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_symbol ('loc-admin_')$$,
    'ACT-AS: with editing locked, a project admin''s set_entity_nominations is admitted'
  );

SELECT
  pg_temp.as_user ('account_admin_a');

SELECT
  lives_ok (
    $$SELECT pg_temp.write_answers ('candidate', test_id ('candidate_a'), 1)$$,
    'ACT-AS: with editing locked, an account admin''s upsert_answers is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_last_name ('Alpha locked account_admin_a')$$,
    'ACT-AS: with editing locked, an account admin''s update_entity_properties is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_symbol ('loc-accoun')$$,
    'ACT-AS: with editing locked, an account admin''s set_entity_nominations is admitted'
  );

SELECT
  pg_temp.as_user ('super_admin');

SELECT
  lives_ok (
    $$SELECT pg_temp.write_answers ('candidate', test_id ('candidate_a'), 2)$$,
    'ACT-AS: with editing locked, a global admin''s upsert_answers is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_last_name ('Alpha locked super_admin')$$,
    'ACT-AS: with editing locked, a global admin''s update_entity_properties is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_symbol ('loc-super_')$$,
    'ACT-AS: with editing locked, a global admin''s set_entity_nominations is admitted'
  );

SELECT
  pg_temp.as_user ('editor');

SELECT
  lives_ok (
    $$SELECT pg_temp.write_answers ('candidate', test_id ('candidate_a'), 1)$$,
    'ACT-AS: with editing locked, a project editor''s upsert_answers is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_last_name ('Alpha locked editor')$$,
    'ACT-AS: with editing locked, a project editor''s update_entity_properties is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_symbol ('loc-editor')$$,
    'ACT-AS: with editing locked, a project editor''s set_entity_nominations is admitted'
  );

SELECT
  pg_temp.as_user ('candidate_a');

SELECT
  throws_ok (
    $$SELECT pg_temp.write_answers ('candidate', test_id ('candidate_a'), 1)$$,
    'OV002',
    NULL,
    'ACT-AS: with editing locked, the candidate''s own upsert_answers is refused with OV002'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.write_last_name ('Alpha')$$,
    'OV002',
    NULL,
    'ACT-AS: with editing locked, the candidate''s own update_entity_properties is refused with OV002'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.write_symbol ('own')$$,
    'OV002',
    NULL,
    'ACT-AS: with editing locked, the candidate''s own set_entity_nominations is refused with OV002'
  );

SELECT
  reset_role ();

SELECT
  pg_temp.set_editing ('nominationsLocked');

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  lives_ok (
    $$SELECT pg_temp.write_answers ('candidate', test_id ('candidate_a'), 2)$$,
    'ACT-AS: with nominations locked, a project admin''s upsert_answers is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_last_name ('Alpha nominationsLocked admin_a')$$,
    'ACT-AS: with nominations locked, a project admin''s update_entity_properties is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_symbol ('nom-admin_')$$,
    'ACT-AS: with nominations locked, a project admin''s set_entity_nominations is admitted'
  );

SELECT
  pg_temp.as_user ('account_admin_a');

SELECT
  lives_ok (
    $$SELECT pg_temp.write_answers ('candidate', test_id ('candidate_a'), 1)$$,
    'ACT-AS: with nominations locked, an account admin''s upsert_answers is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_last_name ('Alpha nominationsLocked account_admin_a')$$,
    'ACT-AS: with nominations locked, an account admin''s update_entity_properties is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_symbol ('nom-accoun')$$,
    'ACT-AS: with nominations locked, an account admin''s set_entity_nominations is admitted'
  );

SELECT
  pg_temp.as_user ('super_admin');

SELECT
  lives_ok (
    $$SELECT pg_temp.write_answers ('candidate', test_id ('candidate_a'), 2)$$,
    'ACT-AS: with nominations locked, a global admin''s upsert_answers is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_last_name ('Alpha nominationsLocked super_admin')$$,
    'ACT-AS: with nominations locked, a global admin''s update_entity_properties is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_symbol ('nom-super_')$$,
    'ACT-AS: with nominations locked, a global admin''s set_entity_nominations is admitted'
  );

SELECT
  pg_temp.as_user ('editor');

SELECT
  lives_ok (
    $$SELECT pg_temp.write_answers ('candidate', test_id ('candidate_a'), 1)$$,
    'ACT-AS: with nominations locked, a project editor''s upsert_answers is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_last_name ('Alpha nominationsLocked editor')$$,
    'ACT-AS: with nominations locked, a project editor''s update_entity_properties is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_symbol ('nom-editor')$$,
    'ACT-AS: with nominations locked, a project editor''s set_entity_nominations is admitted'
  );

SELECT
  pg_temp.as_user ('candidate_a');

SELECT
  throws_ok (
    $$SELECT pg_temp.write_symbol ('own')$$,
    'OV006',
    NULL,
    'ACT-AS: with nominations locked, the candidate''s own set_entity_nominations is refused with OV006'
  );

SELECT
  reset_role ();

SELECT
  pg_temp.set_editing ('open');

SELECT
  pg_temp.set_app_open (false);

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  lives_ok (
    $$SELECT pg_temp.write_answers ('candidate', test_id ('candidate_a'), 2)$$,
    'ACT-AS: with the Contestant App closed (contestantApp false), a project admin''s upsert_answers is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_last_name ('Alpha closed admin_a')$$,
    'ACT-AS: with the Contestant App closed (contestantApp false), a project admin''s update_entity_properties is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_symbol ('clo-admin_')$$,
    'ACT-AS: with the Contestant App closed (contestantApp false), a project admin''s set_entity_nominations is admitted'
  );

SELECT
  pg_temp.as_user ('account_admin_a');

SELECT
  lives_ok (
    $$SELECT pg_temp.write_answers ('candidate', test_id ('candidate_a'), 1)$$,
    'ACT-AS: with the Contestant App closed (contestantApp false), an account admin''s upsert_answers is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_last_name ('Alpha closed account_admin_a')$$,
    'ACT-AS: with the Contestant App closed (contestantApp false), an account admin''s update_entity_properties is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_symbol ('clo-accoun')$$,
    'ACT-AS: with the Contestant App closed (contestantApp false), an account admin''s set_entity_nominations is admitted'
  );

SELECT
  pg_temp.as_user ('super_admin');

SELECT
  lives_ok (
    $$SELECT pg_temp.write_answers ('candidate', test_id ('candidate_a'), 2)$$,
    'ACT-AS: with the Contestant App closed (contestantApp false), a global admin''s upsert_answers is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_last_name ('Alpha closed super_admin')$$,
    'ACT-AS: with the Contestant App closed (contestantApp false), a global admin''s update_entity_properties is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_symbol ('clo-super_')$$,
    'ACT-AS: with the Contestant App closed (contestantApp false), a global admin''s set_entity_nominations is admitted'
  );

SELECT
  pg_temp.as_user ('editor');

SELECT
  lives_ok (
    $$SELECT pg_temp.write_answers ('candidate', test_id ('candidate_a'), 1)$$,
    'ACT-AS: with the Contestant App closed (contestantApp false), a project editor''s upsert_answers is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_last_name ('Alpha closed editor')$$,
    'ACT-AS: with the Contestant App closed (contestantApp false), a project editor''s update_entity_properties is admitted'
  );

SELECT
  lives_ok (
    $$SELECT pg_temp.write_symbol ('clo-editor')$$,
    'ACT-AS: with the Contestant App closed (contestantApp false), a project editor''s set_entity_nominations is admitted'
  );

SELECT
  reset_role ();

SELECT
  pg_temp.set_app_open (true);

SELECT
  pg_temp.set_editing ('open');

-- =====================================================================
-- The audit: one row per changing save by an admin who does not edit the entity
-- =====================================================================
-- The log is emptied first, so each count below is the rows this section wrote.
DELETE FROM public.admin_audit_log;

UPDATE public.candidates
SET
  answers = jsonb_build_object(
    test_id ('question_a')::text,
    '{"value": 1}'::jsonb
  ),
  last_name = 'Alpha'
WHERE
  id = test_id ('candidate_a');

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  pg_temp.write_answers ('candidate', test_id ('candidate_a'), 2);

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.audit_count ('answers.write', test_id ('candidate_a')),
    1,
    'ACT-AS: a project admin''s changing answer write adds one answers.write row'
  );

SELECT
  is (
    (
      SELECT
        ROW (l.project_id, l.actor_id, l.entity_type, l.fields)::text
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'answers.write'
    ),
    ROW (
      test_id ('project_a'),
      test_user_id ('admin_a'),
      'candidate'::public.entity_type,
      ARRAY[test_id ('question_a')::text]
    )::text,
    'ACT-AS: the answers.write row names the project, the admin as actor, the entity type and the changed question id'
  );

SELECT
  ok (
    NOT EXISTS (
      SELECT
        1
      FROM
        public.admin_audit_log l,
        unnest(l.fields) AS f
      WHERE
        f IN ('1', '2', '{"value": 1}', '{"value": 2}')
    ),
    'ACT-AS: the answers.write row holds no written value'
  );

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  pg_temp.write_answers ('candidate', test_id ('candidate_a'), 2);

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.audit_count ('answers.write', test_id ('candidate_a')),
    1,
    'ACT-AS: an admin''s answer write that changes nothing adds no row'
  );

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  pg_temp.write_last_name ('Alphabet');

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.audit_count ('profile.write', test_id ('candidate_a')),
    1,
    'ACT-AS: a project admin''s changing property write adds one profile.write row'
  );

SELECT
  is (
    (
      SELECT
        l.fields
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'profile.write'
        AND l.actor_id = test_user_id ('admin_a')
    ),
    ARRAY['last_name'],
    'ACT-AS: the profile.write row names the changed column, never its value'
  );

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  public.update_entity_properties (
    'candidate',
    test_id ('candidate_a'),
    '{"first_name": "Alice", "last_name": "Alphabet"}'::jsonb,
    pg_temp.version_of ('candidate', test_id ('candidate_a'))
  );

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.audit_count ('profile.write', test_id ('candidate_a')),
    1,
    'ACT-AS: an admin''s property write that changes nothing adds no row'
  );

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  public.update_entity_properties (
    'candidate',
    test_id ('candidate_a'),
    '{"first_name": "Alice", "last_name": "Alpha"}'::jsonb,
    pg_temp.version_of ('candidate', test_id ('candidate_a'))
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        array_agg(
          l.fields
          ORDER BY
            l.id
        )
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'profile.write'
    ),
    ARRAY[ARRAY['last_name'], ARRAY['last_name']],
    'ACT-AS: a property write that sets an unchanged and a changed column names only the changed one'
  );

-- The nominations: one call updates the candidate's nomination and inserts a second one, the next deletes the second.
SELECT
  pg_temp.as_user ('admin_a');

SELECT
  public.set_entity_nominations (
    'candidate',
    test_id ('candidate_a'),
    jsonb_build_array(
      pg_temp.kept_nomination ('S7'),
      jsonb_build_object(
        'election_id',
        test_id ('election_a'),
        'constituency_id',
        test_id ('constituency_a'),
        'election_symbol',
        NULL,
        'parent',
        jsonb_build_object('kind', 'other', 'name', 'Independent list')
      )
    ),
    pg_temp.versions_now ('candidate', test_id ('candidate_a'))
  );

SELECT
  reset_role ();

INSERT INTO
  reads
SELECT
  'second',
  to_jsonb(n.id)
FROM
  public.nominations n
WHERE
  n.candidate_id = test_id ('candidate_a')
  AND n.id <> test_id ('nomination_cand_a');

SELECT
  is (
    pg_temp.audit_count ('nominations.write', test_id ('candidate_a')),
    1,
    'ACT-AS: a project admin''s nominations write that updates one and inserts one adds one nominations.write row'
  );

SELECT
  is (
    (
      SELECT
        array_agg(
          f
          ORDER BY
            f
        )
      FROM
        public.admin_audit_log l,
        unnest(l.fields) AS f
      WHERE
        l.action = 'nominations.write'
    ),
    (
      SELECT
        array_agg(
          i
          ORDER BY
            i
        )
      FROM
        unnest(
          ARRAY[
            test_id ('nomination_cand_a')::text,
            (
              SELECT
                value #>> '{}'
              FROM
                reads
              WHERE
                name = 'second'
            )
          ]
        ) AS i
    ),
    'ACT-AS: the nominations.write row names the updated and the inserted nomination'
  );

SELECT
  ok (
    NOT EXISTS (
      SELECT
        1
      FROM
        public.admin_audit_log l,
        unnest(l.fields) AS f
      WHERE
        f IN ('S7', 'Independent list')
    ),
    'ACT-AS: the nominations.write row holds no written value'
  );

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  pg_temp.write_symbol ('S7');

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        l.fields
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'nominations.write'
      ORDER BY
        l.id DESC
      LIMIT
        1
    ),
    ARRAY[
      (
        SELECT
          value #>> '{}'
        FROM
          reads
        WHERE
          name = 'second'
      )
    ],
    'ACT-AS: a nominations write that deletes one nomination adds a row naming the deleted one'
  );

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  pg_temp.write_symbol ('S7');

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.audit_count ('nominations.write', test_id ('candidate_a')),
    2,
    'ACT-AS: an admin''s nominations write that changes nothing adds no row'
  );

-- =====================================================================
-- The audit: writes that add no row
-- =====================================================================
INSERT INTO
  reads
SELECT
  'count',
  to_jsonb(
    (
      SELECT
        count(*)
      FROM
        public.admin_audit_log
    )
  );

SELECT
  pg_temp.as_user ('candidate_a');

SELECT
  pg_temp.write_answers ('candidate', test_id ('candidate_a'), 1);

SELECT
  pg_temp.write_symbol ('S8');

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_audit_log
    ),
    (
      SELECT
        (value #>> '{}')::bigint
      FROM
        reads
      WHERE
        name = 'count'
    ),
    'ACT-AS: the candidate''s own answer and nominations writes add no row'
  );

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  throws_ok (
    format(
      $$SELECT public.upsert_answers ('candidate', %L, jsonb_build_object(%L, '{"value": 2}'::jsonb), %L::timestamptz)$$,
      test_id ('candidate_a'),
      test_id ('question_a'),
      pg_temp.version_of ('candidate', test_id ('candidate_a')) - interval '1 second'
    ),
    'OV007',
    NULL,
    'ACT-AS: a project admin''s stale answer write is refused with OV007'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.update_entity_properties ('candidate', %L, '{"last_name": "Stale"}'::jsonb, %L::timestamptz)$$,
      test_id ('candidate_a'),
      pg_temp.version_of ('candidate', test_id ('candidate_a')) - interval '1 second'
    ),
    'OV007',
    NULL,
    'ACT-AS: a project admin''s stale property write is refused with OV007'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.set_entity_nominations ('candidate', %L, jsonb_build_array(pg_temp.kept_nomination ('Stale')), %L::jsonb)$$,
      test_id ('candidate_a'),
      jsonb_build_object(
        test_id ('nomination_cand_a'),
        pg_temp.version_of ('candidate', test_id ('candidate_a')) - interval '1 second'
      )
    ),
    'OV003',
    NULL,
    'ACT-AS: a project admin''s stale nominations write is refused with OV003'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_audit_log
    ),
    (
      SELECT
        (value #>> '{}')::bigint
      FROM
        reads
      WHERE
        name = 'count'
    ),
    'ACT-AS: the refused stale writes add no row'
  );

-- An organization's editor reaches no writer for a member candidate, so no caller without an admin grant writes an entity it does not edit.
SELECT
  pg_temp.as_user ('organization_a');

SELECT
  throws_ok (
    $$SELECT pg_temp.write_answers ('candidate', test_id ('candidate_a'), 2)$$,
    'P0001',
    'Entity not found or access denied: dddddddd-dddd-dddd-dddd-000000000005',
    'ACT-AS: an organization''s editor cannot write the answers of its member candidate'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.write_symbol ('Org')$$,
    '42501',
    NULL,
    'ACT-AS: an organization''s editor cannot write the nominations of its member candidate'
  );

-- An admin who also edits the entity writes as its editor: org_a admits a second editor, a candidate does not.
SELECT
  pg_temp.as_user ('admin_a');

SELECT
  pg_temp.write_answers ('organization', test_id ('org_a'), 1);

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.audit_count ('answers.write', test_id ('org_a')),
    1,
    'ACT-AS: a project admin''s changing answer write of an organization adds one row'
  );

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    test_user_id ('admin_a'),
    'entity',
    'organization',
    test_id ('org_a'),
    'editor'
  );

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  pg_temp.write_answers ('organization', test_id ('org_a'), 2);

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.audit_count ('answers.write', test_id ('org_a')),
    1,
    'ACT-AS: the same admin''s changing write adds no row once it also edits the organization'
  );

SELECT
  is (
    (
      SELECT
        o.answers -> test_id ('question_a')::text ->> 'value'
      FROM
        public.organizations o
      WHERE
        o.id = test_id ('org_a')
    ),
    '2',
    'ACT-AS: the editing admin''s unaudited write is stored'
  );

DELETE FROM public.grants
WHERE
  user_id = test_user_id ('admin_a')
  AND scope = 'entity'
  AND target_id = test_id ('org_a');

-- =====================================================================
-- Confirmation: an admin's edit keeps a confirmed nomination confirmed, a project editor's does not
-- =====================================================================
SELECT
  reset_role ();

UPDATE public.nominations
SET
  confirmed = true
WHERE
  id = test_id ('nomination_cand_a');

SELECT
  pg_temp.as_user ('admin_a');

SELECT
  pg_temp.write_symbol ('C-admin_a');

SELECT
  reset_role ();

SELECT
  ok (
    (
      SELECT
        n.confirmed
        AND n.election_symbol = 'C-admin_a'
      FROM
        public.nominations n
      WHERE
        n.id = test_id ('nomination_cand_a')
    ),
    'ACT-AS: a project admin''s edit of a confirmed nomination leaves it confirmed'
  );

SELECT
  reset_role ();

UPDATE public.nominations
SET
  confirmed = true
WHERE
  id = test_id ('nomination_cand_a');

SELECT
  pg_temp.as_user ('account_admin_a');

SELECT
  pg_temp.write_symbol ('C-account_');

SELECT
  reset_role ();

SELECT
  ok (
    (
      SELECT
        n.confirmed
        AND n.election_symbol = 'C-account_'
      FROM
        public.nominations n
      WHERE
        n.id = test_id ('nomination_cand_a')
    ),
    'ACT-AS: an account admin''s edit of a confirmed nomination leaves it confirmed'
  );

SELECT
  reset_role ();

UPDATE public.nominations
SET
  confirmed = true
WHERE
  id = test_id ('nomination_cand_a');

SELECT
  pg_temp.as_user ('super_admin');

SELECT
  pg_temp.write_symbol ('C-super_ad');

SELECT
  reset_role ();

SELECT
  ok (
    (
      SELECT
        n.confirmed
        AND n.election_symbol = 'C-super_ad'
      FROM
        public.nominations n
      WHERE
        n.id = test_id ('nomination_cand_a')
    ),
    'ACT-AS: a global admin''s edit of a confirmed nomination leaves it confirmed'
  );

UPDATE public.nominations
SET
  confirmed = true
WHERE
  id = test_id ('nomination_cand_a');

SELECT
  pg_temp.as_user ('editor');

SELECT
  pg_temp.write_symbol ('C-editor');

SELECT
  reset_role ();

SELECT
  ok (
    (
      SELECT
        NOT n.confirmed
        AND n.election_symbol = 'C-editor'
      FROM
        public.nominations n
      WHERE
        n.id = test_id ('nomination_cand_a')
    ),
    'ACT-AS: a project editor''s edit of a confirmed nomination unconfirms it'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
