-- 68-entity-version-guard.test.sql: an entity editor's writes are guarded by the row's version
--
-- `upsert_answers` and `update_entity_properties` write only while the row still holds the `updated_at` the caller passes. A write over a newer row is refused with SQLSTATE OV007 and stores nothing; each write answers the version it produced, and the next write that passes it is admitted, so an editor's own consecutive writes chain. The contestant editing lock is asked first and refuses with OV002 whatever version is passed; OV007 is raised only for a row the caller reads with another version, and a row the caller reads with the same version that its policies refuse is 42501. `get_entity_user_data` answers the row's version. Every assertion's description begins with `VERSION-GUARD: `.
--
-- `updated_at` is set by a trigger to the transaction's start time, which is one value for the whole file. pg_temp.backdate moves a row's version an hour back with that trigger disabled, so a version read before a write is an older one than the write stores.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, test_seed_fixture_grants, set_test_user, reset_role)
-- - 503-entity-rpcs.sql (upsert_answers, update_entity_properties, get_entity_user_data)
-- - 507-admin-contestant-rpcs.sql (admin_update_entity)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (34);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- Moves one row's version an hour back, so the next write stores a newer one.
CREATE FUNCTION pg_temp.backdate (
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS timestamptz LANGUAGE plpgsql AS $fn$
DECLARE
  v_version timestamptz;
BEGIN
  IF p_entity_type = 'candidate' THEN
    ALTER TABLE public.candidates DISABLE TRIGGER set_updated_at;
    UPDATE public.candidates SET updated_at = now() - interval '1 hour' WHERE id = p_entity_id RETURNING updated_at INTO v_version;
    ALTER TABLE public.candidates ENABLE TRIGGER set_updated_at;
  ELSE
    ALTER TABLE public.organizations DISABLE TRIGGER set_updated_at;
    UPDATE public.organizations SET updated_at = now() - interval '1 hour' WHERE id = p_entity_id RETURNING updated_at INTO v_version;
    ALTER TABLE public.organizations ENABLE TRIGGER set_updated_at;
  END IF;
  RETURN v_version;
END;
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

-- Sets project A's `access.contestantEditing`, keeping every other member of the row.
CREATE FUNCTION pg_temp.set_editing (p_value text) RETURNS void LANGUAGE sql AS $fn$
  UPDATE public.app_settings
  SET settings = jsonb_recursive_merge(settings, jsonb_build_object('access', jsonb_build_object('contestantEditing', p_value)))
  WHERE project_id = public.test_id('project_a');
$fn$;

-- The versions this file reads, kept across role changes.
CREATE TEMP TABLE versions (name text PRIMARY KEY, version timestamptz);

GRANT ALL ON versions TO authenticated;

-- =====================================================================
-- upsert_answers: a write, a chained write, a stale write
-- =====================================================================
INSERT INTO
  versions
VALUES
  (
    'b0',
    pg_temp.backdate ('candidate', test_id ('candidate_b'))
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_b'),
    test_user_grants ('candidate_b')
  );

SELECT
  is (
    (
      SELECT
        r.updated_at
      FROM
        public.get_entity_user_data (
          test_id ('project_b'),
          'candidate',
          test_id ('candidate_b')
        ) AS r
    ),
    (
      SELECT
        version
      FROM
        versions
      WHERE
        name = 'b0'
    ),
    'VERSION-GUARD: get_entity_user_data answers the row''s updated_at'
  );

INSERT INTO
  versions
SELECT
  'b1',
  (
    public.upsert_answers (
      'candidate',
      test_id ('candidate_b'),
      jsonb_build_object(
        test_id ('question_b')::text,
        '{"value": 1}'::jsonb
      ),
      (
        SELECT
          version
        FROM
          versions
        WHERE
          name = 'b0'
      )
    ) ->> 'updated_at'
  )::timestamptz;

SELECT
  ok (
    (
      SELECT
        version
      FROM
        versions
      WHERE
        name = 'b1'
    ) > (
      SELECT
        version
      FROM
        versions
      WHERE
        name = 'b0'
    ),
    'VERSION-GUARD: an answer write with the current version is admitted and answers a newer updated_at'
  );

SELECT
  is (
    (
      SELECT
        public.upsert_answers (
          'candidate',
          test_id ('candidate_b'),
          jsonb_build_object(
            test_id ('question_b')::text,
            '{"value": 2}'::jsonb
          ),
          (
            SELECT
              version
            FROM
              versions
            WHERE
              name = 'b1'
          )
        ) -> 'answers'
    ),
    jsonb_build_object(
      test_id ('question_b')::text,
      '{"value": 2}'::jsonb
    ),
    'VERSION-GUARD: a second answer write with the version the first answered is admitted'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.upsert_answers ('candidate', %L, jsonb_build_object(%L, '{"value": 1}'::jsonb), %L::timestamptz)$$,
      test_id ('candidate_b'),
      test_id ('question_b'),
      (
        SELECT
          version
        FROM
          versions
        WHERE
          name = 'b0'
      )
    ),
    'OV007',
    'upsert_answers: the entity has changed since it was read',
    'VERSION-GUARD: an answer write with an older version is refused with OV007'
  );

SELECT
  is (
    (
      SELECT
        r.answers
      FROM
        public.get_entity_user_data (
          test_id ('project_b'),
          'candidate',
          test_id ('candidate_b')
        ) AS r
    ),
    jsonb_build_object(
      test_id ('question_b')::text,
      '{"value": 2}'::jsonb
    ),
    'VERSION-GUARD: the refused answer write stored nothing'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.upsert_answers ('candidate', %L, '{}'::jsonb, NULL)$$,
      test_id ('candidate_b')
    ),
    '22023',
    'upsert_answers: p_expected_version is required',
    'VERSION-GUARD: an answer write without a version is refused with 22023'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.upsert_answers ('candidate', %L, '{}'::jsonb, pg_temp.version_of ('candidate', %L))$$,
      test_id ('candidate_a'),
      test_id ('candidate_a')
    ),
    '42501',
    'upsert_answers: the entity cannot be edited by the caller',
    'VERSION-GUARD: an answer write of a readable entity the caller does not edit, with its current version, is 42501 and not OV007'
  );

SELECT
  is (
    (
      SELECT
        array_agg(
          k
          ORDER BY
            k
        )
      FROM
        jsonb_object_keys(
          public.upsert_answers (
            'candidate',
            test_id ('candidate_b'),
            '{}'::jsonb,
            pg_temp.version_of ('candidate', test_id ('candidate_b'))
          )
        ) AS k
    ),
    ARRAY['answers', 'updated_at'],
    'VERSION-GUARD: upsert_answers answers exactly the stored answers and the version'
  );

-- =====================================================================
-- update_entity_properties: a write, a chained write, a stale write
-- =====================================================================
SELECT
  reset_role ();

INSERT INTO
  versions
VALUES
  (
    'p0',
    pg_temp.backdate ('candidate', test_id ('candidate_b'))
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_b'),
    test_user_grants ('candidate_b')
  );

INSERT INTO
  versions
SELECT
  'p1',
  (
    public.update_entity_properties (
      'candidate',
      test_id ('candidate_b'),
      '{"first_name": "Bertha"}'::jsonb,
      (
        SELECT
          version
        FROM
          versions
        WHERE
          name = 'p0'
      )
    ) ->> 'updated_at'
  )::timestamptz;

SELECT
  ok (
    (
      SELECT
        version
      FROM
        versions
      WHERE
        name = 'p1'
    ) > (
      SELECT
        version
      FROM
        versions
      WHERE
        name = 'p0'
    ),
    'VERSION-GUARD: a property write with the current version is admitted and answers a newer updated_at'
  );

SELECT
  is (
    public.update_entity_properties (
      'candidate',
      test_id ('candidate_b'),
      '{"last_name": "Bravo"}'::jsonb,
      (
        SELECT
          version
        FROM
          versions
        WHERE
          name = 'p1'
      )
    ) - 'updated_at',
    '{"last_name": "Bravo"}'::jsonb,
    'VERSION-GUARD: a second property write with the version the first answered is admitted and answers the columns it was given'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.update_entity_properties ('candidate', %L, '{"first_name": "Stale"}'::jsonb, %L::timestamptz)$$,
      test_id ('candidate_b'),
      (
        SELECT
          version
        FROM
          versions
        WHERE
          name = 'p0'
      )
    ),
    'OV007',
    'update_entity_properties: the entity has changed since it was read',
    'VERSION-GUARD: a property write with an older version is refused with OV007'
  );

SELECT
  is (
    (
      SELECT
        r.first_name || ' ' || r.last_name
      FROM
        public.get_entity_user_data (
          test_id ('project_b'),
          'candidate',
          test_id ('candidate_b')
        ) AS r
    ),
    'Bertha Bravo',
    'VERSION-GUARD: the refused property write stored nothing'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.update_entity_properties ('candidate', %L, '{"first_name": "X"}'::jsonb, NULL)$$,
      test_id ('candidate_b')
    ),
    '22023',
    'update_entity_properties: p_expected_version is required',
    'VERSION-GUARD: a property write without a version is refused with 22023'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.update_entity_properties ('candidate', %L, '{"confirmed": true}'::jsonb, pg_temp.version_of ('candidate', %L))$$,
      test_id ('candidate_b'),
      test_id ('candidate_b')
    ),
    '22023',
    'update_entity_properties: confirmed is not a column this function sets',
    'VERSION-GUARD: a property the type does not take is refused with 22023'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.update_entity_properties ('candidate', %L, '{"short_name": {"en": "B"}}'::jsonb, pg_temp.version_of ('candidate', %L))$$,
      test_id ('candidate_b'),
      test_id ('candidate_b')
    ),
    '22023',
    'update_entity_properties: short_name is not a column this function sets',
    'VERSION-GUARD: a candidate''s short name, which the application does not write, is refused with 22023'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.update_entity_properties ('candidate', %L, '{"first_name": 1}'::jsonb, pg_temp.version_of ('candidate', %L))$$,
      test_id ('candidate_b'),
      test_id ('candidate_b')
    ),
    '22023',
    'update_entity_properties: the value of first_name has the wrong shape',
    'VERSION-GUARD: a value of another shape is refused with 22023'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.update_entity_properties ('faction', %L, '{}'::jsonb, now())$$,
      test_id ('faction_a')
    ),
    '22023',
    'update_entity_properties: the entity type must be candidate or organization',
    'VERSION-GUARD: an entity type other than candidate and organization is refused with 22023'
  );

-- The editor of candidate_b names candidate_a, a confirmed and nominated candidate of the open project A it can read and does not edit, with the row's current version.
SELECT
  throws_ok (
    format(
      $$SELECT public.update_entity_properties ('candidate', %L, '{"image": null}'::jsonb, pg_temp.version_of ('candidate', %L))$$,
      test_id ('candidate_a'),
      test_id ('candidate_a')
    ),
    '42501',
    'update_entity_properties: the entity cannot be edited by the caller',
    'VERSION-GUARD: a property write of a readable entity the caller does not edit, with its current version, is 42501 and not OV007'
  );

-- An editor of project A names candidate_b, a row of the closed project B it cannot read.
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.update_entity_properties ('candidate', %L, '{"image": null}'::jsonb, pg_temp.version_of ('candidate', %L))$$,
      test_id ('candidate_b'),
      test_id ('candidate_b')
    ),
    'P0001',
    'Entity not found or access denied: ' || test_id ('candidate_b')::text,
    'VERSION-GUARD: a property write of an entity the caller cannot read meets the not-found refusal'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.upsert_answers ('candidate', %L, '{}'::jsonb, pg_temp.version_of ('candidate', %L))$$,
      test_id ('candidate_b'),
      test_id ('candidate_b')
    ),
    'P0001',
    'Entity not found or access denied: ' || test_id ('candidate_b')::text,
    'VERSION-GUARD: an answer write of an entity the caller cannot read meets the not-found refusal'
  );

-- candidate_a is confirmed: its editor holds no entity.edit_immutable, so a changed name is refused by the immutability trigger.
SELECT
  throws_ok (
    format(
      $$SELECT public.update_entity_properties ('candidate', %L, '{"first_name": "Renamed"}'::jsonb, pg_temp.version_of ('candidate', %L))$$,
      test_id ('candidate_a'),
      test_id ('candidate_a')
    ),
    'OV001',
    NULL,
    'VERSION-GUARD: a changed name of a confirmed candidate is still refused with OV001'
  );

-- =====================================================================
-- An administrator's write makes the contestant's version stale
-- =====================================================================
SELECT
  reset_role ();

INSERT INTO
  versions
VALUES
  (
    'o0',
    pg_temp.backdate ('organization', test_id ('org_a'))
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.admin_update_entity ('organization', %L, '{"short_name": {"en": "OA"}}'::jsonb, %L::timestamptz)$$,
      test_id ('org_a'),
      (
        SELECT
          version
        FROM
          versions
        WHERE
          name = 'o0'
      )
    ),
    'VERSION-GUARD: an administrator renames the organization'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('organization_a'),
    test_user_grants ('organization_a')
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.update_entity_properties ('organization', %L, '{"color": {"normal": "#112233"}}'::jsonb, %L::timestamptz)$$,
      test_id ('org_a'),
      (
        SELECT
          version
        FROM
          versions
        WHERE
          name = 'o0'
      )
    ),
    'OV007',
    'update_entity_properties: the entity has changed since it was read',
    'VERSION-GUARD: the organization''s property write built on the version before the administrator''s rename is refused with OV007'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.upsert_answers ('organization', %L, '{}'::jsonb, %L::timestamptz)$$,
      test_id ('org_a'),
      (
        SELECT
          version
        FROM
          versions
        WHERE
          name = 'o0'
      )
    ),
    'OV007',
    'upsert_answers: the entity has changed since it was read',
    'VERSION-GUARD: the organization''s answer write built on the version before the administrator''s rename is refused with OV007'
  );

SELECT
  is (
    public.update_entity_properties (
      'organization',
      test_id ('org_a'),
      '{"color": {"normal": "#112233"}}'::jsonb,
      pg_temp.version_of ('organization', test_id ('org_a'))
    ) -> 'color',
    '{"normal": "#112233"}'::jsonb,
    'VERSION-GUARD: the organization''s write with the reloaded version is admitted'
  );

-- =====================================================================
-- The contestant editing lock is asked before the version
-- =====================================================================
SELECT
  reset_role ();

SELECT
  pg_temp.set_editing ('locked');

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('organization_a'),
    test_user_grants ('organization_a')
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.update_entity_properties ('organization', %L, '{"color": {"normal": "#445566"}}'::jsonb, pg_temp.version_of ('organization', %L))$$,
      test_id ('org_a'),
      test_id ('org_a')
    ),
    'OV002',
    'update_entity_properties: editing is locked in this project',
    'VERSION-GUARD: with editing locked, a property write with the current version is refused with OV002, not OV007'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.update_entity_properties ('organization', %L, '{"color": {"normal": "#445566"}}'::jsonb, %L::timestamptz)$$,
      test_id ('org_a'),
      (
        SELECT
          version
        FROM
          versions
        WHERE
          name = 'o0'
      )
    ),
    'OV002',
    'update_entity_properties: editing is locked in this project',
    'VERSION-GUARD: with editing locked, a property write with an older version is refused with OV002 too'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.upsert_answers ('organization', %L, '{}'::jsonb, %L::timestamptz)$$,
      test_id ('org_a'),
      (
        SELECT
          version
        FROM
          versions
        WHERE
          name = 'o0'
      )
    ),
    'OV002',
    'upsert_answers: answers are locked in this project',
    'VERSION-GUARD: with editing locked, an answer write with an older version is refused with OV002'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        color
      FROM
        public.organizations
      WHERE
        id = test_id ('org_a')
    ),
    '{"normal": "#112233"}'::jsonb,
    'VERSION-GUARD: the refused locked writes stored nothing'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  is (
    public.update_entity_properties (
      'organization',
      test_id ('org_a'),
      '{"color": {"normal": "#445566"}}'::jsonb,
      pg_temp.version_of ('organization', test_id ('org_a'))
    ) -> 'color',
    '{"normal": "#445566"}'::jsonb,
    'VERSION-GUARD: with editing locked, a project admin''s property write is admitted'
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.upsert_answers ('organization', %L, '{}'::jsonb, pg_temp.version_of ('organization', %L))$$,
      test_id ('org_a'),
      test_id ('org_a')
    ),
    'VERSION-GUARD: with editing locked, a project admin''s answer write is admitted'
  );

-- =====================================================================
-- Grants and the one signature
-- =====================================================================
SELECT
  reset_role ();

SELECT
  ok (
    has_function_privilege(
      'authenticated',
      'public.update_entity_properties(public.entity_type, uuid, jsonb, timestamptz)',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'anon',
      'public.update_entity_properties(public.entity_type, uuid, jsonb, timestamptz)',
      'EXECUTE'
    ),
    'VERSION-GUARD: update_entity_properties is executable by authenticated and not by anon'
  );

SELECT
  ok (
    NOT (
      SELECT
        prosecdef
      FROM
        pg_proc
      WHERE
        proname = 'update_entity_properties'
    ),
    'VERSION-GUARD: update_entity_properties runs with the caller''s rights'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        pg_proc
      WHERE
        proname IN ('upsert_answers', 'update_entity_properties')
    ),
    2,
    'VERSION-GUARD: each writer has one signature'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
