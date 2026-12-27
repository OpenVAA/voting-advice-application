-- 99t-project-templates.test.sql: who publishes a project's template, who reads it, and that it opens nothing else
--
-- Every assertion's description begins with `TEMPLATES: `. The final ROLLBACK undoes every write.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role, test_sqlstate_as)
-- - 527-project-templates.sql
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (18);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

CREATE FUNCTION pg_temp.as_user (p_user text, p_sql text) RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_answer text;
BEGIN
  PERFORM set_test_user('authenticated', test_user_id(p_user));
  EXECUTE p_sql INTO v_answer;
  PERFORM reset_role();
  RETURN v_answer;
END;
$fn$;

CREATE FUNCTION pg_temp.publish (
  p_description text,
  p_content text DEFAULT '{"rows": {}}'
) RETURNS text LANGUAGE sql AS $fn$
  SELECT format('SELECT public.publish_project_template(%L, %L, 1, %L)', test_id('project_a'), p_description, p_content);
$fn$;

-- Who may call
SELECT
  is (
    test_sqlstate_as (u.name, pg_temp.publish ('Theirs')),
    '42501',
    format('TEMPLATES: %s publishes nothing', u.name)
  )
FROM
  unnest(
    ARRAY['account_admin_a', 'admin_a', 'candidate_a']
  ) AS u (name);

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.withdraw_project_template(%L)',
        test_id ('project_a')
      )
    ),
    '42501',
    'TEMPLATES: an account admin withdraws nothing'
  );

SELECT
  is (
    test_sqlstate_as ('super_admin', pg_temp.publish ('  ')),
    '23514',
    'TEMPLATES: a blank description is refused'
  );

SELECT
  is (
    test_sqlstate_as ('super_admin', pg_temp.publish ('List', '[]')),
    '23514',
    'TEMPLATES: content that is no object is refused'
  );

SELECT
  is (
    test_sqlstate_as (
      'super_admin',
      format(
        'SELECT public.publish_project_template(%L, %L, 1, %L)',
        gen_random_uuid(),
        'None',
        '{}'
      )
    ),
    'P0002',
    'TEMPLATES: a project that does not exist publishes nothing'
  );

SELECT
  is (
    pg_temp.as_user ('admin_b', 'SELECT public.project_templates()'),
    '[]',
    'TEMPLATES: a deployment that publishes none lists none'
  );

-- Publishing and reading
SELECT
  pg_temp.as_user ('super_admin', pg_temp.publish (' First '));

SELECT
  pg_temp.as_user (
    'super_admin',
    pg_temp.publish (
      'National election',
      '{"rows": {"elections": []}}'
    )
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(t - 'published_at')
      FROM
        jsonb_array_elements(
          pg_temp.as_user ('admin_b', 'SELECT public.project_templates()')::jsonb
        ) t
    ),
    jsonb_build_array(
      jsonb_build_object(
        'project_id',
        test_id ('project_a'),
        'name',
        (
          SELECT
            p.name
          FROM
            public.projects p
          WHERE
            p.id = test_id ('project_a')
        ),
        'description',
        'National election'
      )
    ),
    'TEMPLATES: an admin of another account sees the latest one, once'
  );

SELECT
  is (
    pg_temp.as_user (
      'admin_b',
      format(
        'SELECT public.project_template(%L)',
        test_id ('project_a')
      )
    )::jsonb,
    '{"version": 1, "content": {"rows": {"elections": []}}}'::jsonb,
    'TEMPLATES: and reads its content'
  );

UPDATE public.projects
SET
  name = 'Renamed since'
WHERE
  id = test_id ('project_a');

SELECT
  isnt (
    pg_temp.as_user ('admin_b', 'SELECT public.project_templates()')::jsonb #>> '{0,name}',
    'Renamed since',
    'TEMPLATES: a project renamed since keeps the name it was published under'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_b',
      format(
        'SELECT public.project_template(%L)',
        test_id ('project_b')
      )
    ),
    'P0002',
    'TEMPLATES: a project that publishes none has none to read'
  );

SELECT
  is (
    pg_temp.as_user (
      'admin_b',
      format(
        'SELECT public.user_can(''project'', %L, ''project.read_structure'')',
        test_id ('project_a')
      )
    ),
    'false',
    'TEMPLATES: a template gives its readers no access to its project'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      'SELECT public.project_templates()'
    ),
    '42501',
    'TEMPLATES: a candidate lists none'
  );

SELECT
  is (
    test_sqlstate_as (
      'candidate_a',
      format(
        'SELECT public.project_template(%L)',
        test_id ('project_a')
      )
    ),
    '42501',
    'TEMPLATES: a candidate reads none'
  );

-- Withdrawing
SELECT
  pg_temp.as_user (
    'super_admin',
    format(
      'SELECT public.withdraw_project_template(%L)',
      test_id ('project_a')
    )
  )
FROM
  generate_series(1, 2);

SELECT
  is (
    pg_temp.as_user ('admin_b', 'SELECT public.project_templates()'),
    '[]',
    'TEMPLATES: a withdrawn one is gone'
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
        l.project_id = test_id ('project_a')
        AND l.action LIKE 'template.%'
    ),
    ARRAY[
      'template.publish',
      'template.publish',
      'template.withdraw'
    ],
    'TEMPLATES: each publishing is recorded, and the one withdrawal'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        unnest(ARRAY['anon', 'authenticated', 'service_role']) AS r (name)
      WHERE
        has_table_privilege(
          r.name,
          'private.project_templates',
          'SELECT, INSERT, UPDATE, DELETE'
        )
    ),
    0::bigint,
    'TEMPLATES: no API role reaches the table'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
