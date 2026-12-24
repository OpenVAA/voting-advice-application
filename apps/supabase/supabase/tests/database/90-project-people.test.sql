-- 90-project-people.test.sql: admin_project_people, who holds or is promised access to one project
--
-- Asserts who may call it and who is refused, the codes of a bad argument and of a project that does not exist, the grants it lists (the project's own project-scope grants and its entities' editor grants, never an entity admin's grant nor one that reaches the project from an account or the deployment), the addresses it shows and hides, the unclaimed invitations it lists under the invitation read map, an expired one flagged, the columns it never returns, and its scope filter and paging.
--
-- Every assertion's description begins with `PROJECT-PEOPLE: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, test_create_user, set_test_user, reset_role)
-- - 305-invitations.sql (public.invitations)
-- - 511-access-rpcs.sql (public.admin_project_people)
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

-- Identities the fixture lacks: a project editor of project A, a second project admin of A, an admin of account B, a user with no grant, a user whose address is on the placeholder domain and who edits org_a, and an entity admin of candidate_a, a grant the matrix gives no permission.
CREATE FUNCTION pg_temp.uid (p_name text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $fn$
  SELECT CASE p_name
    WHEN 'project_editor_a' THEN 'cccccccc-cccc-cccc-cccc-000000000851'::uuid
    WHEN 'admin_a2' THEN 'cccccccc-cccc-cccc-cccc-000000000852'::uuid
    WHEN 'account_admin_b' THEN 'cccccccc-cccc-cccc-cccc-000000000853'::uuid
    WHEN 'no_grant' THEN 'cccccccc-cccc-cccc-cccc-000000000854'::uuid
    WHEN 'placeholder_editor' THEN 'cccccccc-cccc-cccc-cccc-000000000855'::uuid
    WHEN 'entity_admin_a' THEN 'cccccccc-cccc-cccc-cccc-000000000856'::uuid
    ELSE test_user_id (p_name)
  END;
$fn$;

SELECT
  test_create_user (pg_temp.uid (n), e)
FROM
  (
    VALUES
      ('project_editor_a', 'project_editor_a@test.com'),
      ('admin_a2', 'admin_a2@test.com'),
      ('account_admin_b', 'account_admin_b@test.com'),
      ('no_grant', 'no_grant@test.com'),
      ('entity_admin_a', 'entity_admin_a@test.com'),
      (
        'placeholder_editor',
        '010190-123x@bank-auth.placeholder'
      )
  ) AS u (n, e);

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
    pg_temp.uid ('admin_a2'),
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
    pg_temp.uid ('placeholder_editor'),
    'entity',
    'organization',
    test_id ('org_a'),
    'editor'
  ),
  (
    pg_temp.uid ('entity_admin_a'),
    'entity',
    'candidate',
    test_id ('candidate_a'),
    'admin'
  );

-- Invitations of project A, written as the owner: three open email invitations, one claimed, one expired, and an open code invitation with a pending address. The two open invitations of project B are the cross-project control: no exact list below may hold them.
INSERT INTO
  public.invitations (
    project_id,
    scope,
    target_type,
    target_id,
    role,
    email,
    code_hash,
    pending_email,
    pending_email_at,
    expires_at,
    claimed_at
  )
VALUES
  (
    test_id ('project_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'editor',
    'invited_editor@test.com',
    NULL,
    NULL,
    NULL,
    NULL,
    NULL
  ),
  (
    test_id ('project_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'admin',
    'invited_admin@test.com',
    NULL,
    NULL,
    NULL,
    NULL,
    NULL
  ),
  (
    test_id ('project_a'),
    'entity',
    'candidate',
    test_id ('candidate_a2'),
    'editor',
    'invited_candidate@test.com',
    NULL,
    NULL,
    NULL,
    NULL,
    NULL
  ),
  (
    test_id ('project_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'editor',
    'claimed@test.com',
    NULL,
    NULL,
    NULL,
    NULL,
    now()
  ),
  (
    test_id ('project_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'editor',
    'expired@test.com',
    NULL,
    NULL,
    NULL,
    now() - interval '1 day',
    NULL
  ),
  (
    test_id ('project_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'editor',
    NULL,
    repeat('a', 64),
    'pending_secret@test.com',
    now(),
    NULL,
    NULL
  ),
  (
    test_id ('project_b'),
    'entity',
    'candidate',
    test_id ('candidate_b'),
    'editor',
    'other_candidate@test.com',
    NULL,
    NULL,
    NULL,
    NULL,
    NULL
  ),
  (
    test_id ('project_b'),
    'project',
    NULL,
    test_id ('project_b'),
    'editor',
    'other_editor@test.com',
    NULL,
    NULL,
    NULL,
    NULL,
    NULL
  );

-- The reply of admin_project_people for one identity.
CREATE FUNCTION pg_temp.people_of (
  p_name text,
  p_scope public.grant_scope_type DEFAULT NULL,
  p_offset integer DEFAULT 0,
  p_limit integer DEFAULT 50
) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_reply jsonb;
BEGIN
  PERFORM public.set_test_user('authenticated', pg_temp.uid(p_name));
  v_reply := public.admin_project_people(test_id('project_a'), p_scope, p_offset, p_limit);
  PERFORM public.reset_role();
  RETURN v_reply;
END;
$fn$;

-- One refused call of admin_project_people by one identity.
CREATE FUNCTION pg_temp.refused (
  p_name text,
  p_project_id uuid,
  p_scope text,
  p_code text,
  p_what text
) RETURNS SETOF text LANGUAGE plpgsql AS $fn$
BEGIN
  PERFORM public.set_test_user('authenticated', pg_temp.uid(p_name));

  RETURN NEXT throws_ok(
    format(
      $sql$SELECT public.admin_project_people (%L::uuid, %L::public.grant_scope_type)$sql$,
      p_project_id, p_scope
    ),
    p_code,
    NULL,
    format('PROJECT-PEOPLE: %s is refused with %s', p_what, p_code)
  );

  PERFORM public.reset_role();
END;
$fn$;

-- The users of one list of a reply, sorted, for one scope.
CREATE FUNCTION pg_temp.grant_users (p_reply jsonb, p_scope text) RETURNS uuid[] LANGUAGE sql AS $fn$
  SELECT COALESCE(array_agg((r ->> 'user_id')::uuid ORDER BY (r ->> 'user_id')), '{}')
  FROM jsonb_array_elements(p_reply -> 'grants' -> 'rows') r
  WHERE r ->> 'scope' = p_scope;
$fn$;

-- The addresses of the invitations of a reply, sorted, a code invitation's as `(code)`.
CREATE FUNCTION pg_temp.invitation_emails (p_reply jsonb) RETURNS text[] LANGUAGE sql AS $fn$
  SELECT COALESCE(array_agg(COALESCE(r ->> 'email', '(code)') ORDER BY COALESCE(r ->> 'email', '(code)')), '{}')
  FROM jsonb_array_elements(p_reply -> 'invitations' -> 'rows') r;
$fn$;

-- =====================================================================
-- Who may call it
-- =====================================================================
SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'public.admin_project_people(uuid,public.grant_scope_type,integer,integer)',
      'EXECUTE'
    ),
    'PROJECT-PEOPLE: anon cannot execute admin_project_people'
  );

SELECT
  pg_temp.refused (r.n, test_id ('project_a'), NULL, '42501', r.what)
FROM
  (
    VALUES
      (1, 'project_editor_a', 'a project editor'),
      (2, 'candidate_a', 'an entity editor'),
      (3, 'admin_b', 'another project''s admin'),
      (4, 'account_admin_b', 'another account''s admin'),
      (5, 'no_grant', 'a caller with no grant')
  ) AS r (k, n, what)
ORDER BY
  r.k;

SELECT
  pg_temp.refused ('admin_a', NULL, NULL, '22023', 'a NULL project');

SELECT
  pg_temp.refused (
    'admin_a',
    test_id ('project_a'),
    'account',
    '22023',
    'the scope filter account'
  );

SELECT
  pg_temp.refused (
    'super_admin',
    gen_random_uuid(),
    NULL,
    'P0002',
    'a project that does not exist, asked by a global admin,'
  );

SELECT
  pg_temp.refused (
    'admin_a',
    gen_random_uuid(),
    NULL,
    '42501',
    'a project that does not exist, asked by a project admin,'
  );

-- =====================================================================
-- The grants of the project
-- =====================================================================
SELECT
  is (
    pg_temp.grant_users (pg_temp.people_of ('admin_a'), 'project'),
    (
      SELECT
        array_agg(
          u
          ORDER BY
            u::text
        )
      FROM
        unnest(
          ARRAY[
            test_user_id ('admin_a'),
            pg_temp.uid ('admin_a2'),
            pg_temp.uid ('project_editor_a')
          ]
        ) u
    ),
    'PROJECT-PEOPLE: a project admin sees every project-scope grant of the project, the other admin''s included'
  );

SELECT
  is (
    pg_temp.grant_users (pg_temp.people_of ('admin_a'), 'entity'),
    (
      SELECT
        array_agg(
          u
          ORDER BY
            u::text
        )
      FROM
        unnest(
          ARRAY[
            test_user_id ('candidate_a'),
            test_user_id ('candidate_a2'),
            test_user_id ('organization_a'),
            pg_temp.uid ('placeholder_editor')
          ]
        ) u
    ),
    'PROJECT-PEOPLE: a project admin sees the editor grants of the project''s entities, and none of another project'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        jsonb_array_elements(
          pg_temp.people_of ('admin_a') -> 'grants' -> 'rows'
        ) r
      WHERE
        r ->> 'scope' NOT IN ('project', 'entity')
        OR (r ->> 'user_id')::uuid IN (
          test_user_id ('account_admin_a'),
          test_user_id ('super_admin')
        )
    ),
    0::bigint,
    'PROJECT-PEOPLE: no grant that reaches the project from an account or the deployment is listed'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        jsonb_array_elements(
          pg_temp.people_of ('super_admin') -> 'grants' -> 'rows'
        ) r
      WHERE
        r ->> 'scope' = 'entity'
        AND r ->> 'role' = 'admin'
    ),
    0::bigint,
    'PROJECT-PEOPLE: an entity admin''s grant, which confers nothing and no one may revoke, is not listed'
  );

SELECT
  is (
    (
      SELECT
        jsonb_agg(
          jsonb_build_array(r ->> 'scope', r ->> 'role')
          ORDER BY
            n
        )
      FROM
        jsonb_array_elements(
          pg_temp.people_of ('admin_a') -> 'grants' -> 'rows'
        ) WITH ORDINALITY AS x (r, n)
    ),
    '[["project","admin"],["project","admin"],["project","editor"],["entity","editor"],["entity","editor"],["entity","editor"],["entity","editor"]]'::jsonb,
    'PROJECT-PEOPLE: the grants are ordered project before entity and admin before editor'
  );

SELECT
  is (
    (
      pg_temp.people_of ('admin_a') -> 'grants' ->> 'total'
    )::integer,
    7,
    'PROJECT-PEOPLE: the grant total counts the whole list'
  );

SELECT
  is (
    (
      SELECT
        r ->> 'email'
      FROM
        jsonb_array_elements(
          pg_temp.people_of ('admin_a') -> 'grants' -> 'rows'
        ) r
      WHERE
        (r ->> 'user_id')::uuid = pg_temp.uid ('admin_a2')
    ),
    'admin_a2@test.com',
    'PROJECT-PEOPLE: a grant row carries its holder''s address'
  );

SELECT
  ok (
    (
      SELECT
        (r ? 'email')
        AND r -> 'email' = 'null'::jsonb
      FROM
        jsonb_array_elements(
          pg_temp.people_of ('admin_a') -> 'grants' -> 'rows'
        ) r
      WHERE
        (r ->> 'user_id')::uuid = pg_temp.uid ('placeholder_editor')
    ),
    'PROJECT-PEOPLE: a holder whose address is on the placeholder domain is listed with a NULL address'
  );

SELECT
  is (
    position(
      'bank-auth.placeholder' IN pg_temp.people_of ('admin_a')::text
    ),
    0,
    'PROJECT-PEOPLE: no placeholder address appears anywhere in the reply'
  );

-- =====================================================================
-- The unclaimed invitations of the project
-- =====================================================================
SELECT
  is (
    pg_temp.invitation_emails (pg_temp.people_of ('admin_a')),
    ARRAY[
      '(code)',
      'expired@test.com',
      'invited_candidate@test.com',
      'invited_editor@test.com'
    ],
    'PROJECT-PEOPLE: a project admin sees the unclaimed editor, entity and code invitations, the expired one included, and not a claimed or a project admin''s one'
  );

SELECT
  is (
    pg_temp.invitation_emails (pg_temp.people_of ('account_admin_a')),
    ARRAY[
      '(code)',
      'expired@test.com',
      'invited_admin@test.com',
      'invited_candidate@test.com',
      'invited_editor@test.com'
    ],
    'PROJECT-PEOPLE: an account admin also sees the unclaimed project admin''s invitation'
  );

SELECT
  is (
    pg_temp.invitation_emails (pg_temp.people_of ('super_admin')),
    ARRAY[
      '(code)',
      'expired@test.com',
      'invited_admin@test.com',
      'invited_candidate@test.com',
      'invited_editor@test.com'
    ],
    'PROJECT-PEOPLE: a global admin also sees the unclaimed project admin''s invitation'
  );

SELECT
  is (
    (
      pg_temp.people_of ('account_admin_a') -> 'invitations' ->> 'total'
    )::integer,
    5,
    'PROJECT-PEOPLE: the invitation total counts the unclaimed invitations the caller may read'
  );

SELECT
  is (
    (
      SELECT
        jsonb_object_agg(COALESCE(r ->> 'email', '(code)'), r -> 'expired')
      FROM
        jsonb_array_elements(
          pg_temp.people_of ('super_admin') -> 'invitations' -> 'rows'
        ) r
    ),
    '{"(code)": false, "expired@test.com": true, "invited_admin@test.com": false, "invited_candidate@test.com": false, "invited_editor@test.com": false}'::jsonb,
    'PROJECT-PEOPLE: an invitation whose expiry has passed is flagged expired, and only that one'
  );

-- =====================================================================
-- The columns it returns, and the ones it never does
-- =====================================================================
SELECT
  is (
    (
      SELECT
        string_agg(
          DISTINCT k,
          ','
          ORDER BY
            k
        )
      FROM
        jsonb_array_elements(
          pg_temp.people_of ('super_admin') -> 'grants' -> 'rows'
        ) r,
        jsonb_object_keys(r) k
    ),
    'created_at,email,grant_id,role,scope,target_id,target_type,user_id',
    'PROJECT-PEOPLE: every grant row has exactly the eight named keys'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          DISTINCT k,
          ','
          ORDER BY
            k
        )
      FROM
        jsonb_array_elements(
          pg_temp.people_of ('super_admin') -> 'invitations' -> 'rows'
        ) r,
        jsonb_object_keys(r) k
    ),
    'created_at,email,expired,expires_at,id,role,scope,target_id,target_type',
    'PROJECT-PEOPLE: every invitation row has exactly the nine named keys'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        (
          SELECT
            pg_temp.people_of ('super_admin') AS reply
        ) p,
        LATERAL (
          SELECT
            r
          FROM
            jsonb_array_elements(p.reply -> 'grants' -> 'rows') r
          UNION ALL
          SELECT
            r
          FROM
            jsonb_array_elements(p.reply -> 'invitations' -> 'rows') r
        ) rows,
        jsonb_object_keys(rows.r) k
      WHERE
        k IN (
          'code_hash',
          'pending_email',
          'pending_email_at',
          'created_by',
          'claimed_by',
          'claimed_at'
        )
    ),
    0::bigint,
    'PROJECT-PEOPLE: no row of either list has a code hash, a pending address or a claimant'
  );

SELECT
  is (
    position(
      'pending_secret' IN pg_temp.people_of ('super_admin')::text
    ),
    0,
    'PROJECT-PEOPLE: the code invitation''s pending address appears nowhere in the reply'
  );

-- =====================================================================
-- Scope filter and paging
-- =====================================================================
SELECT
  is (
    (
      SELECT
        string_agg(DISTINCT r ->> 'scope', ',')
      FROM
        jsonb_array_elements(
          pg_temp.people_of ('super_admin', 'project') -> 'grants' -> 'rows'
        ) r
    ),
    'project',
    'PROJECT-PEOPLE: the scope filter project lists only project-scope grants'
  );

SELECT
  is (
    (
      SELECT
        string_agg(DISTINCT r ->> 'scope', ',')
      FROM
        jsonb_array_elements(
          pg_temp.people_of ('super_admin', 'project') -> 'invitations' -> 'rows'
        ) r
    ),
    'project',
    'PROJECT-PEOPLE: the scope filter project lists only project-scope invitations'
  );

SELECT
  is (
    (
      pg_temp.people_of ('super_admin', 'entity') -> 'grants' ->> 'total'
    )::integer,
    4,
    'PROJECT-PEOPLE: the total of a filtered list counts the filtered list'
  );

SELECT
  is (
    pg_temp.people_of ('admin_a', NULL, 1, 1) -> 'grants',
    jsonb_build_object(
      'rows',
      jsonb_build_array(
        pg_temp.people_of ('admin_a') -> 'grants' -> 'rows' -> 1
      ),
      'total',
      7
    ),
    'PROJECT-PEOPLE: limit 1 at offset 1 returns the second grant of the full order with the unchanged total'
  );

SELECT
  is (
    pg_temp.people_of ('admin_a', NULL, -5, 0) -> 'grants' -> 'rows',
    jsonb_build_array(
      pg_temp.people_of ('admin_a') -> 'grants' -> 'rows' -> 0
    ),
    'PROJECT-PEOPLE: a limit below 1 is read as 1 and a negative offset as 0'
  );

SELECT
  is (
    jsonb_array_length(
      pg_temp.people_of ('admin_a', NULL, NULL, NULL) -> 'grants' -> 'rows'
    ),
    7,
    'PROJECT-PEOPLE: a NULL limit and offset read as the defaults'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
