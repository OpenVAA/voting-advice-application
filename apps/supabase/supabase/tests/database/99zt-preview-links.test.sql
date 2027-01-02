-- =====================================================================
-- Preview links
--
-- A link is made by a holder of project.edit_entities where the plan has `previews`, opens a project closed to voters to a request that carries its secret, for reading what voters would read with the test contestants, is opened and counted in its own project alone, counts as no voter session, and stops when it runs out or is withdrawn. After a hundred openings its address opens it no more, and that alone: a request that carries its secret is still admitted. A suspended project stays closed.
--
-- Project A is closed here, so each "not readable" assertion has the same read with the link beside it as its control.
--
-- Schema under test: 537-preview-links.sql, private.pre_request, and the preview terms of 301-auth-functions.sql, 503-entity-rpcs.sql and 114-entitlements.sql.
-- =====================================================================
BEGIN;

SELECT
  plan (30);

SELECT
  create_test_data ();

CREATE TEMP TABLE link (secret text, id uuid) ON
COMMIT
DROP;

GRANT ALL ON link TO authenticated,
anon;

-- The request's headers as PostgREST sets them, then what it runs before the request.
CREATE FUNCTION pg_temp.request_with (p_secret text) RETURNS void LANGUAGE plpgsql AS $fn$
BEGIN
  PERFORM set_config('openvaa.preview_link_project', '', true);
  PERFORM set_config(
    'request.headers',
    CASE WHEN p_secret IS NULL THEN '{}' ELSE jsonb_build_object('x-openvaa-preview', p_secret)::text END,
    true
  );
  PERFORM private.pre_request();
END;
$fn$;

-- ---------------------------------------------------------------------
-- Who may make one, and what is answered
-- ---------------------------------------------------------------------
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_create_preview_link(%L, 'For the board', 7)$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'a contestant may not make a preview link'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_create_preview_link(%L, 'For the board', 3)$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'a link lasts 1, 7 or 30 days'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO link
        SELECT made ->> 'secret', (made ->> 'id')::uuid
        FROM public.admin_create_preview_link(%L, '  For the board ', 7) AS made$$,
      test_id ('project_a')
    ),
    'an administrator makes a link'
  );

SELECT
  is (
    (
      SELECT
        char_length(secret)
      FROM
        link
    ),
    64,
    'its secret is 64 characters'
  );

SELECT
  is (
    public.admin_list_preview_links (test_id ('project_a')) -> 0 ->> 'name',
    'For the board',
    'the list names it, trimmed'
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.admin_add_test_contestants(
        %1$L,
        jsonb_build_array(jsonb_build_object(
          'key', 'o1',
          'name', jsonb_build_object('en', 'Test Party'),
          'contests', jsonb_build_array(jsonb_build_object('election_id', %2$L, 'constituency_id', %3$L))
        )),
        '[]'::jsonb
      )$$,
      test_id ('project_a'),
      test_id ('election_a'),
      test_id ('constituency_a')
    ),
    'and a test organization'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        private.preview_links
      WHERE
        secret_hash = sha256(
          convert_to(
            (
              SELECT
                secret
              FROM
                link
            ),
            'UTF8'
          )
        )
    ),
    1,
    'only the hash of the secret is stored'
  );

UPDATE public.projects
SET
  open_for_voters = false
WHERE
  id = test_id ('project_a');

-- ---------------------------------------------------------------------
-- What a request reads without the link, and with it
-- ---------------------------------------------------------------------
SELECT
  set_test_user ('anon');

SELECT
  pg_temp.request_with (NULL);

SELECT
  is (
    public.project_open_for_voters (test_id ('project_a')),
    false,
    'without the link the project is closed'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        public.organizations
      WHERE
        project_id = test_id ('project_a')
    ),
    0,
    'and a visitor reads none of its organizations'
  );

SELECT
  pg_temp.request_with (repeat('a', 64));

SELECT
  is (
    public.preview_link_project (),
    NULL,
    'a secret that names no link opens nothing'
  );

SELECT
  pg_temp.request_with (
    (
      SELECT
        secret
      FROM
        link
    )
  );

SELECT
  is (
    public.preview_link_project (),
    test_id ('project_a'),
    'with the link the request previews the project'
  );

SELECT
  is (
    public.project_open_for_voters (test_id ('project_a')),
    true,
    'which is then open to it'
  );

SELECT
  is (
    public.project_open_without_preview (test_id ('project_a')),
    false,
    'and still closed to the public'
  );

SELECT
  is (
    public.project_open_for_voters (test_id ('project_b')),
    false,
    'another closed project stays closed'
  );

SELECT
  ok (
    (
      SELECT
        count(*) FILTER (
          WHERE
            NOT is_test
        ) > 0
        AND count(*) FILTER (
          WHERE
            is_test
        ) = 1
      FROM
        public.organizations
      WHERE
        project_id = test_id ('project_a')
    ),
    'the visitor reads the confirmed organizations and the test one'
  );

SELECT
  ok (
    EXISTS (
      SELECT
        1
      FROM
        public.get_nominations (test_id ('project_a')) n
        JOIN public.organizations o ON o.id = n.organization_id
      WHERE
        o.is_test
    ),
    'and its nomination among the nominations'
  );

SELECT
  is (
    public.open_preview_link (
      test_id ('project_b'),
      (
        SELECT
          secret
        FROM
          link
      )
    ),
    NULL,
    'the link opens nothing in another project'
  );

SELECT
  is (
    (
      SELECT
        array_agg(k)
      FROM
        jsonb_object_keys(
          public.open_preview_link (
            test_id ('project_a'),
            (
              SELECT
                secret
              FROM
                link
            )
          )
        ) k
    ),
    ARRAY['expires_at'],
    'opening the link in its project answers when it runs out'
  );

SELECT
  is (
    public.open_preview_link (test_id ('project_a'), repeat('a', 64)),
    NULL,
    'and nothing for another secret'
  );

-- ---------------------------------------------------------------------
-- A visit through the link is no voter session
-- ---------------------------------------------------------------------
SELECT
  reset_role ();

INSERT INTO
  private.project_entitlements (project_id, plan_key, plan_name, limits)
VALUES
  (
    test_id ('project_a'),
    'small',
    'Small',
    '{"voter_sessions": 5}'
  )
ON CONFLICT (project_id) DO UPDATE
SET
  limits = EXCLUDED.limits;

SELECT
  is (
    public.start_voter_session (test_id ('project_a')),
    true,
    'a visit through the link goes on'
  );

SELECT
  is (
    jsonb_build_array(
      public.project_open_for_voters (test_id ('project_a')),
      private.project_limit (test_id ('project_a'), 'voter_sessions'),
      (
        SELECT
          count(*)
        FROM
          private.project_usage
        WHERE
          project_id = test_id ('project_a')
          AND key = 'voter_sessions'
      )
    ),
    '[true, 5, 0]'::jsonb,
    'and is not counted, though the project is open to it and its voter sessions are limited'
  );

-- ---------------------------------------------------------------------
-- When a link stops
-- ---------------------------------------------------------------------
SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        opened
      FROM
        private.preview_links
    ),
    1,
    'the opening in its own project alone was counted'
  );

UPDATE private.preview_links
SET
  opened = 100;

SELECT
  set_test_user ('anon');

SELECT
  is (
    public.open_preview_link (
      test_id ('project_a'),
      (
        SELECT
          secret
        FROM
          link
      )
    ),
    NULL,
    'a link opened 100 times is opened no more'
  );

SELECT
  pg_temp.request_with (
    (
      SELECT
        secret
      FROM
        link
    )
  );

SELECT
  is (
    public.preview_link_project (),
    test_id ('project_a'),
    'and a request that carries its secret is still admitted'
  );

SELECT
  reset_role ();

UPDATE public.projects
SET
  status = 'suspended'
WHERE
  id = test_id ('project_a');

SELECT
  set_test_user ('anon');

SELECT
  pg_temp.request_with (
    (
      SELECT
        secret
      FROM
        link
    )
  );

SELECT
  is (
    public.project_open_for_voters (test_id ('project_a')),
    false,
    'a suspended project stays closed to a link'
  );

SELECT
  reset_role ();

UPDATE public.projects
SET
  status = 'active'
WHERE
  id = test_id ('project_a');

UPDATE private.preview_links
SET
  expires_at = now() - interval '1 second';

SELECT
  set_test_user ('anon');

SELECT
  pg_temp.request_with (
    (
      SELECT
        secret
      FROM
        link
    )
  );

SELECT
  is (
    public.preview_link_project (),
    NULL,
    'a link that has run out opens nothing'
  );

-- ---------------------------------------------------------------------
-- The limits, the withdrawal and the plan
-- ---------------------------------------------------------------------
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.admin_create_preview_link(%L, 'Link ' || i, 1) FROM generate_series(1, 10) i$$,
      test_id ('project_a')
    ),
    'ten links fit, the one that ran out being deleted'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_create_preview_link(%L, 'One more', 1)$$,
      test_id ('project_a')
    ),
    'OV031',
    NULL,
    'and no eleventh'
  );

SELECT
  is (
    public.admin_remove_preview_link (
      test_id ('project_a'),
      (
        public.admin_list_preview_links (test_id ('project_a')) -> 0 ->> 'id'
      )::uuid
    ),
    true,
    'a link is withdrawn'
  );

SELECT
  reset_role ();

INSERT INTO
  private.project_entitlements (project_id, plan_key, plan_name, limits, features)
VALUES
  (
    test_id ('project_a'),
    'small',
    'Small',
    '{}',
    '{}'
  )
ON CONFLICT (project_id) DO UPDATE
SET
  features = EXCLUDED.features;

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_create_preview_link(%L, 'No plan', 1)$$,
      test_id ('project_a')
    ),
    'OV109',
    NULL,
    'a plan without previews makes no link'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
