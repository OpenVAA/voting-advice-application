-- 99x-connected-programs.test.sql: what a program that a user allows to act for them can reach
--
-- `account_admin_a` allows a program in project_c, one of the two projects of account_a, and the file asks what the program's token reaches there, in project_a, which was not chosen, and outside the listed requests. Every assertion's description begins with `PROGRAMS: `.
--
-- The refusals the API itself makes, of a token with the role `connected_program`, are asserted here as privileges the role does not hold.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, test_seed_fixture_grants, set_test_user, test_sqlstate_as, reset_role)
-- - 109-deployment-settings.sql, 110-admin-audit-log.sql, 115-connected-programs.sql, 301-auth-functions.sql, 511-access-rpcs.sql, 531-connected-program-rpcs.sql
BEGIN;

SET
  search_path = public,
  extensions;

SELECT
  no_plan ();

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

INSERT INTO
  public.projects (id, account_id, name)
VALUES
  (
    'ffffffff-0000-0000-0000-00000000000c',
    test_id ('account_a'),
    'Project C'
  );

INSERT INTO
  public.candidates (id, project_id, first_name, last_name)
VALUES
  (
    'ffffffff-0000-0000-0000-0000000000c1',
    'ffffffff-0000-0000-0000-00000000000c',
    'Cee',
    'One'
  );

INSERT INTO
  auth.oauth_clients (
    id,
    registration_type,
    redirect_uris,
    grant_types,
    client_name,
    token_endpoint_auth_method,
    deleted_at
  )
VALUES
  (
    'ffffffff-0000-0000-0000-0000000000f1',
    'dynamic',
    'https://program.example.com',
    'authorization_code',
    'Helper',
    'none',
    NULL
  ),
  (
    'ffffffff-0000-0000-0000-0000000000f2',
    'dynamic',
    'https://program.example.com',
    'authorization_code',
    'Gone',
    'none',
    now()
  );

UPDATE private.deployment_settings
SET
  program_secret_hash = encode(sha256('the-secret'), 'hex');

-- The program's token of a user, with the role the hook gives it; NULL for the user's own token.
CREATE FUNCTION pg_temp.act_as (p_user text, p_program uuid DEFAULT NULL) RETURNS void LANGUAGE plpgsql AS $fn$
BEGIN
  PERFORM reset_role();
  PERFORM set_test_user('authenticated', test_user_id(p_user));
  IF p_program IS NOT NULL THEN
    PERFORM set_config(
      'request.jwt.claims',
      (current_setting('request.jwt.claims')::jsonb || jsonb_build_object('client_id', p_program))::text,
      true
    );
  END IF;
END;
$fn$;

-- What becomes of one API request: the SQLSTATE of a refusal, or the role and the read-only state it goes on with. The transaction's own state is put back.
CREATE FUNCTION pg_temp.request (
  p_user text,
  p_program uuid,
  p_method text,
  p_path text,
  p_secret text DEFAULT 'the-secret'
) RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_answer text;
BEGIN
  PERFORM pg_temp.act_as(p_user, p_program);
  PERFORM set_config('request.method', p_method, true);
  PERFORM set_config('request.path', p_path, true);
  PERFORM set_config(
    'request.headers',
    jsonb_strip_nulls(jsonb_build_object('x-openvaa-program-secret', p_secret))::text,
    true
  );
  IF p_program IS NOT NULL THEN PERFORM set_config('role', 'connected_program', true); END IF;
  BEGIN
    PERFORM private.pre_request();
    v_answer := current_setting('role') || ' ' || current_setting('transaction_read_only');
    -- Undoes what the request set: a transaction cannot be made writable again otherwise.
    RAISE EXCEPTION USING ERRCODE = 'XX999', MESSAGE = v_answer;
  EXCEPTION
    WHEN SQLSTATE 'XX999' THEN v_answer := SQLERRM;
    WHEN OTHERS THEN v_answer := SQLSTATE;
  END;
  PERFORM reset_role();
  RETURN v_answer;
END;
$fn$;

CREATE FUNCTION pg_temp.program () RETURNS uuid LANGUAGE sql AS $fn$
  SELECT 'ffffffff-0000-0000-0000-0000000000f1'::uuid;
$fn$;

CREATE FUNCTION pg_temp.project_c () RETURNS uuid LANGUAGE sql AS $fn$
  SELECT 'ffffffff-0000-0000-0000-00000000000c'::uuid;
$fn$;

-- =====================================================================
-- Section 1: the role and the token
-- =====================================================================
SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE
        n.nspname IN (
          'public',
          'private',
          'storage',
          'auth',
          'realtime'
        )
        AND c.relkind IN ('r', 'v', 'p')
        AND has_table_privilege(
          'connected_program',
          c.oid,
          'SELECT, INSERT, UPDATE, DELETE'
        )
        AND has_schema_privilege('connected_program', n.oid, 'USAGE')
    ),
    0::bigint,
    'PROGRAMS: the role holds no privilege on a table it could reach'
  );

SELECT
  is (
    (
      SELECT
        array_agg(
          r.rolname::text
          ORDER BY
            r.rolname
        )
      FROM
        pg_auth_members m
        JOIN pg_roles r ON r.oid = m.roleid
      WHERE
        m.member = 'connected_program'::regrole
    ),
    NULL,
    'PROGRAMS: the role is a member of no other role'
  );

SELECT
  is (
    (
      SELECT
        public.custom_access_token_hook (
          jsonb_build_object(
            'user_id',
            test_user_id ('admin_a'),
            'claims',
            jsonb_build_object(
              'sub',
              test_user_id ('admin_a'),
              'role',
              'authenticated',
              'aud',
              'authenticated',
              'client_id',
              pg_temp.program ()
            )
          )
        ) -> 'claims'
    ),
    jsonb_build_object(
      'sub',
      test_user_id ('admin_a'),
      'role',
      'connected_program',
      'aud',
      'connected_program',
      'client_id',
      pg_temp.program (),
      'grants',
      '[]'::jsonb
    ),
    'PROGRAMS: a token issued to a program carries the role with no rights and no grants'
  );

SELECT
  is (
    (
      SELECT
        public.custom_access_token_hook (
          jsonb_build_object(
            'user_id',
            test_user_id ('admin_a'),
            'claims',
            '{"role": "authenticated"}'::jsonb
          )
        ) -> 'claims' ->> 'role'
    ),
    'authenticated',
    'PROGRAMS: a token of the user''s own sign-in keeps its role'
  );

-- =====================================================================
-- Section 2: who may allow a program, and where
-- =====================================================================
SELECT
  is (
    test_sqlstate_as (
      x.who,
      format(
        'SELECT public.allow_program(%L, %L::uuid[], false)',
        x.program,
        x.projects
      )
    ),
    x.answer,
    'PROGRAMS: ' || x.what
  )
FROM
  (
    VALUES
      (
        'account_admin_a',
        pg_temp.program (),
        ARRAY[pg_temp.project_c (), test_id ('project_b')],
        '42501',
        'a project the caller does not reach is refused'
      ),
      (
        'account_admin_a',
        pg_temp.program (),
        ARRAY[gen_random_uuid()],
        '42501',
        'a project that does not exist is refused alike'
      ),
      (
        'candidate_a',
        pg_temp.program (),
        ARRAY[test_id ('project_a')],
        '42501',
        'an entity''s editor cannot allow one'
      ),
      (
        'super_admin',
        pg_temp.program (),
        ARRAY[pg_temp.project_c ()],
        '42501',
        'a holder of a global grant cannot allow one'
      ),
      (
        'anon',
        pg_temp.program (),
        ARRAY[pg_temp.project_c ()],
        '42501',
        'a visitor cannot allow one'
      ),
      (
        'account_admin_a',
        pg_temp.program (),
        '{}'::uuid[],
        '22023',
        'at least one project is needed'
      ),
      (
        'account_admin_a',
        pg_temp.program (),
        ARRAY[pg_temp.project_c (), pg_temp.project_c ()],
        '22023',
        'a project is named once'
      ),
      (
        'account_admin_a',
        'ffffffff-0000-0000-0000-0000000000f2',
        ARRAY[pg_temp.project_c ()],
        'P0002',
        'a program the auth service has deleted is refused'
      )
  ) AS x (who, program, projects, answer, what);

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.allow_program(%L, ARRAY[%L, %L]::uuid[], true)',
        pg_temp.program (),
        pg_temp.project_c (),
        test_id ('project_a')
      )
    ),
    '00000',
    'PROGRAMS: an administrator allows one in projects they reach'
  );

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.allow_program(%L, ARRAY[%L]::uuid[], false)',
        pg_temp.program (),
        pg_temp.project_c ()
      )
    ),
    '00000',
    'PROGRAMS: allowing it again is no error'
  );

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  is (
    public.list_allowed_programs (),
    jsonb_build_array(
      jsonb_build_object(
        'client_id',
        pg_temp.program (),
        'name',
        'Helper',
        'can_change',
        false,
        'must_allow_again',
        false,
        'projects',
        jsonb_build_array(
          jsonb_build_object(
            'id',
            pg_temp.project_c (),
            'name',
            'Project C',
            'programs_on',
            true
          )
        )
      )
    ),
    'PROGRAMS: the later choice replaces the earlier one'
  );

SELECT
  pg_temp.act_as ('admin_a');

SELECT
  is (
    public.list_allowed_programs (),
    '[]'::jsonb,
    'PROGRAMS: another user''s list does not hold it'
  );

-- =====================================================================
-- Section 3: which requests are admitted
-- =====================================================================
SELECT
  is (
    pg_temp.request (x.who, x.program, x.method, x.path, x.secret),
    x.answer,
    'PROGRAMS: ' || x.what
  )
FROM
  (
    VALUES
      (
        'account_admin_a',
        pg_temp.program (),
        'GET',
        '/candidates',
        'the-secret',
        'authenticated on',
        'a listed read goes on as the user, in a read-only transaction'
      ),
      (
        'account_admin_a',
        pg_temp.program (),
        'POST',
        '/rpc/get_user_projects',
        'the-secret',
        'authenticated on',
        'so does a listed function'
      ),
      (
        'account_admin_a',
        pg_temp.program (),
        'GET',
        '/app_settings',
        'the-secret',
        'authenticated on',
        'the stored settings are read alike'
      ),
      (
        'account_admin_a',
        pg_temp.program (),
        'GET',
        '/candidates',
        'another-secret',
        '42501',
        'a request with a wrong secret is refused'
      ),
      (
        'account_admin_a',
        pg_temp.program (),
        'GET',
        '/candidates',
        NULL,
        '42501',
        'a request without the secret is refused'
      ),
      (
        'account_admin_a',
        pg_temp.program (),
        'PATCH',
        '/candidates',
        'the-secret',
        '42501',
        'a write to a table is refused'
      ),
      (
        'account_admin_a',
        pg_temp.program (),
        'GET',
        '/admin_audit_log',
        'the-secret',
        '42501',
        'a table that is not listed is refused'
      ),
      (
        'account_admin_a',
        pg_temp.program (),
        'POST',
        '/rpc/allow_program',
        'the-secret',
        '42501',
        'a program cannot widen its own access'
      ),
      (
        'account_admin_a',
        pg_temp.program (),
        'POST',
        '/rpc/save_program_preview',
        'the-secret',
        '42501',
        'a program allowed only to read cannot preview a change'
      ),
      (
        'account_admin_a',
        pg_temp.program (),
        'POST',
        '/rpc/count_program_call',
        'the-secret',
        'authenticated off',
        'the count of its calls is written, whatever it may do'
      ),
      (
        'admin_a',
        pg_temp.program (),
        'GET',
        '/candidates',
        'the-secret',
        '42501',
        'a user who has not allowed the program is refused'
      ),
      (
        'account_admin_a',
        NULL,
        'PATCH',
        '/candidates',
        NULL,
        'authenticated off',
        'a request of the user''s own is left as it is'
      )
  ) AS x (who, program, method, path, secret, answer, what);

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.allow_program(%L, ARRAY[%L]::uuid[], true)',
        pg_temp.program (),
        pg_temp.project_c ()
      )
    ),
    '00000',
    'PROGRAMS: the program is allowed to change content'
  );

SELECT
  is (
    pg_temp.request (
      'account_admin_a',
      pg_temp.program (),
      'POST',
      '/rpc/save_program_preview'
    ),
    'authenticated off',
    'PROGRAMS: it can then preview a change'
  );

SELECT
  is (
    pg_temp.request (
      'account_admin_a',
      pg_temp.program (),
      'POST',
      '/rpc/admin_import_project'
    ),
    '42501',
    'PROGRAMS: but not import at once'
  );

SELECT
  is (
    pg_temp.request (
      'account_admin_a',
      pg_temp.program (),
      'GET',
      '/candidates'
    ),
    'authenticated on',
    'PROGRAMS: and its reads stay read only'
  );

UPDATE private.deployment_settings
SET
  program_secret_hash = NULL;

SELECT
  is (
    pg_temp.request (
      'account_admin_a',
      pg_temp.program (),
      'GET',
      '/candidates'
    ),
    '42501',
    'PROGRAMS: with no stored hash every program is refused'
  );

UPDATE private.deployment_settings
SET
  program_secret_hash = encode(sha256('the-secret'), 'hex');

INSERT INTO
  public.grants (user_id, scope, role)
VALUES
  (
    test_user_id ('account_admin_a'),
    'global',
    'admin'
  );

SELECT
  is (
    pg_temp.request (
      'account_admin_a',
      pg_temp.program (),
      'GET',
      '/candidates'
    ),
    '42501',
    'PROGRAMS: a global grant given later refuses it'
  );

DELETE FROM public.grants
WHERE
  user_id = test_user_id ('account_admin_a')
  AND scope = 'global';

-- =====================================================================
-- Section 4: what an admitted request reaches
-- =====================================================================
SELECT
  pg_temp.act_as ('account_admin_a', pg_temp.program ());

SELECT
  is (
    (
      SELECT
        array_agg(p ->> 'name')
      FROM
        jsonb_array_elements(public.get_user_projects ()) AS p
    ),
    ARRAY['Project C'],
    'PROGRAMS: get_user_projects answers the chosen project alone'
  );

SELECT
  is (
    (
      SELECT
        array_agg(DISTINCT project_id)
      FROM
        public.candidates
      WHERE
        NOT confirmed
        OR project_id = pg_temp.project_c ()
    ),
    ARRAY[pg_temp.project_c ()],
    'PROGRAMS: an unpublished candidate is read in the chosen project alone'
  );

-- The projects whose rows of a content table the caller reads, by name. `project_a` and `project_c` are open to voters here, and both hold published rows.
CREATE FUNCTION pg_temp.projects_read (p_table text) RETURNS text[] LANGUAGE plpgsql AS $fn$
DECLARE
  v_ids uuid[];
BEGIN
  EXECUTE format('SELECT array_agg(DISTINCT project_id) FROM public.%I', p_table) INTO v_ids;
  RETURN ARRAY(
    SELECT p.name FROM pg_temp.named_projects p WHERE p.id = ANY (v_ids) ORDER BY p.name
  );
END;
$fn$;

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  reset_role ();

CREATE TEMP TABLE named_projects AS
SELECT
  id,
  CASE id
    WHEN pg_temp.project_c () THEN 'C'
    ELSE 'A'
  END AS name
FROM
  public.projects
WHERE
  id IN (pg_temp.project_c (), test_id ('project_a'));

GRANT
SELECT
  ON named_projects TO authenticated;

UPDATE public.projects
SET
  open_for_voters = true
WHERE
  id IN (pg_temp.project_c (), test_id ('project_a'));

INSERT INTO
  public.elections (project_id, name)
VALUES
  (pg_temp.project_c (), '{"en": "Cee"}');

INSERT INTO
  public.app_settings (project_id)
VALUES
  (pg_temp.project_c ());

SELECT
  is (
    (
      SELECT
        array_agg(
          p.tablename::text
          ORDER BY
            p.tablename
        )
      FROM
        pg_policies p
      WHERE
        p.schemaname = 'public'
        AND p.policyname = 'program_reach'
        AND p.permissive = 'RESTRICTIVE'
        AND p.cmd = 'SELECT'
        AND p.roles = '{authenticated}'
    ),
    (
      SELECT
        array_agg(
          c.table_name::text
          ORDER BY
            c.table_name
        )
      FROM
        information_schema.columns c
      WHERE
        c.table_schema = 'public'
        AND c.column_name = 'project_id'
        AND private.program_request_kind ('GET', '/' || c.table_name) = 'read'
    ),
    'PROGRAMS: every listed table of a project''s content holds a program to the chosen projects'
  );

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  is (
    pg_temp.projects_read ('elections'),
    ARRAY['A', 'C'],
    'PROGRAMS: the user reads the published content of both projects'
  );

SELECT
  pg_temp.act_as ('account_admin_a', pg_temp.program ());

SELECT
  is (
    pg_temp.projects_read (t.name),
    ARRAY['C'],
    format(
      'PROGRAMS: %s of a project that is open to voters and not chosen are not read',
      t.name
    )
  )
FROM
  (
    VALUES
      ('elections'),
      ('candidates'),
      ('app_settings')
  ) AS t (name);

SELECT
  is (
    public.user_can (x.scope, x.target, x.permission, x.target_type),
    x.answer,
    'PROGRAMS: ' || x.what
  )
FROM
  (
    VALUES
      (
        'project'::public.grant_scope_type,
        pg_temp.project_c (),
        'project.edit_entities'::public.grant_permission,
        NULL::public.entity_type,
        true,
        'the user''s right holds in the chosen project'
      ),
      (
        'project',
        test_id ('project_a'),
        'project.edit_entities',
        NULL,
        false,
        'and not in another project of the user''s'
      ),
      (
        'entity',
        'ffffffff-0000-0000-0000-0000000000c1',
        'entity.edit_answers',
        'candidate',
        true,
        'the user''s right holds on an entity of the chosen project'
      ),
      (
        'entity',
        test_id ('candidate_a'),
        'entity.edit_answers',
        'candidate',
        false,
        'and not on one of another project'
      ),
      (
        'account',
        test_id ('account_a'),
        'account.manage_projects',
        NULL,
        false,
        'no right on the account is lent'
      )
  ) AS x (
    scope,
    target,
    permission,
    target_type,
    answer,
    what
  );

SELECT
  is (
    public.user_has_account_grant (test_id ('account_a')),
    false,
    'PROGRAMS: the account''s row is not read'
  );

SELECT
  is (
    jsonb_array_length(
      public.get_user_project_grants (test_id ('project_a'))
    ),
    0,
    'PROGRAMS: the user''s grants are not told outside the chosen project'
  );

-- An import can invite, by an address or by a code. The user may, and the program that acts for the user may not.
SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  reset_role ();

UPDATE public.app_settings
SET
  settings = settings || '{"access": {"contestantApp": true}}'
WHERE
  project_id = pg_temp.project_c ();

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    test_user_id ('candidate_a'),
    'entity',
    'candidate',
    'ffffffff-0000-0000-0000-0000000000c1',
    'editor'
  );

SELECT
  pg_temp.act_as ('account_admin_a', pg_temp.program ());

SELECT
  is (
    (
      SELECT
        jsonb_agg(r.value -> 'email')
      FROM
        jsonb_array_elements(
          public.admin_entity_reach (pg_temp.project_c ()) -> 'reached'
        ) AS r (value)
    ),
    '[null]'::jsonb,
    'PROGRAMS: a program is told that a candidate has an account, and not its address'
  );

SELECT
  is (
    public.admin_entity_reach (pg_temp.project_c ()) -> 'modes' -> 'candidate',
    '[]'::jsonb,
    'PROGRAMS: a program is told of no way to invite'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.admin_create_invitation('candidate', 'ffffffff-0000-0000-0000-0000000000c1', %L)$$,
      'someone@example.com'
    ),
    '42501',
    'A connected program may not invite',
    'PROGRAMS: a program cannot invite an address'
  );

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  isnt (
    public.admin_entity_reach (pg_temp.project_c ()) -> 'reached' -> 0 ->> 'email',
    NULL,
    'PROGRAMS: the user is told the address'
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.admin_create_invitation('candidate', 'ffffffff-0000-0000-0000-0000000000c1', %L)$$,
      'someone@example.com'
    ),
    'PROGRAMS: the user can invite it'
  );

-- =====================================================================
-- Section 5: the history names the program
-- =====================================================================
SELECT
  pg_temp.act_as ('account_admin_a', pg_temp.program ());

UPDATE public.projects
SET
  default_locale = 'fi'
WHERE
  id = pg_temp.project_c ();

SELECT
  pg_temp.act_as ('account_admin_a');

UPDATE public.projects
SET
  default_locale = 'en'
WHERE
  id = pg_temp.project_c ();

SELECT
  reset_role ();

SELECT
  results_eq (
    $$SELECT actor_id, program_client_id, program_name FROM public.admin_audit_log
      WHERE project_id = pg_temp.project_c () AND action = 'project.locales' ORDER BY id$$,
    $$VALUES (test_user_id('account_admin_a'), pg_temp.program (), 'Helper'),
             (test_user_id('account_admin_a'), NULL, NULL)$$,
    'PROGRAMS: a change names the program that made it, and the user''s own change names none'
  );

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  is (
    (
      SELECT
        jsonb_agg(
          r -> 'program_name'
          ORDER BY
            (r ->> 'id')::bigint
        )
      FROM
        jsonb_array_elements(
          public.admin_project_history (pg_temp.project_c ()) -> 'rows'
        ) AS r
      WHERE
        r ->> 'action' = 'project.locales'
    ),
    '["Helper", null]'::jsonb,
    'PROGRAMS: and the project''s history shows both'
  );

-- =====================================================================
-- Section 6: removal
-- =====================================================================
-- =====================================================================
-- The project's own switch: the feature `connected_programs`
-- =====================================================================
SELECT
  reset_role ();

SELECT
  is (
    private.program_request_kind ('POST', p.path),
    'read',
    format('PROGRAMS: a program may ask %s', p.path)
  )
FROM
  (
    VALUES
      ('/rpc/project_allowed_features'),
      ('/rpc/project_entitlements')
  ) AS p (path);

SELECT
  pg_temp.act_as ('account_admin_a', pg_temp.program ());

SELECT
  is (
    public.list_program_projects (),
    jsonb_build_array(
      jsonb_build_object(
        'id',
        pg_temp.project_c (),
        'name',
        'Project C',
        'programs_on',
        true,
        'can_change',
        true,
        'must_allow_again',
        false
      )
    ),
    'PROGRAMS: a program is told its chosen projects'
  );

SELECT
  ok (
    public.project_entitlements (pg_temp.project_c ()) ? 'limits',
    'PROGRAMS: a program reads what the plan of a chosen project allows'
  );

SELECT
  throws_ok (
    format(
      'SELECT public.project_entitlements (%L)',
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'PROGRAMS: a program cannot read the plan of a project its user did not choose'
  );

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  reset_role ();

UPDATE public.projects
SET
  features = '{llm}'
WHERE
  id = pg_temp.project_c ();

SELECT
  pg_temp.act_as ('account_admin_a', pg_temp.program ());

SELECT
  is (
    public.list_program_projects () -> 0 ->> 'programs_on',
    'false',
    'PROGRAMS: one with the feature off is listed as such'
  );

SELECT
  reset_role ();

UPDATE private.program_access
SET
  can_change = NOT can_change
WHERE
  client_id = pg_temp.program ();

SELECT
  pg_temp.act_as ('account_admin_a', pg_temp.program ());

SELECT
  is (
    public.list_program_projects () -> 0 ->> 'can_change',
    'false',
    'PROGRAMS: a program that may only read is told so'
  );

SELECT
  is (
    public.get_user_projects (),
    '[]'::jsonb,
    'PROGRAMS: and is out of its reach'
  );

SELECT
  is_empty (
    $$SELECT 1 FROM public.candidates WHERE id = 'ffffffff-0000-0000-0000-0000000000c1'$$,
    'PROGRAMS: with every unpublished row of it'
  );

SELECT
  is_empty (
    'SELECT 1 FROM public.elections',
    'PROGRAMS: and every published one, though the project is open to voters'
  );

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.allow_program(%L, ARRAY[%L]::uuid[], false)',
        pg_temp.program (),
        pg_temp.project_c ()
      )
    ),
    '42501',
    'PROGRAMS: the user cannot allow one there either'
  );

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  is (
    (
      SELECT
        jsonb_object_agg(p ->> 'name', p -> 'programs_on')
      FROM
        jsonb_array_elements(public.list_program_projects ()) AS p
      WHERE
        (p ->> 'id')::uuid IN (pg_temp.project_c (), test_id ('project_a'))
    ),
    (
      SELECT
        jsonb_object_agg(name, id <> pg_temp.project_c ())
      FROM
        public.projects
      WHERE
        id IN (pg_temp.project_c (), test_id ('project_a'))
    ),
    'PROGRAMS: the user is told every project they may read, and in which of them programs are on'
  );

SELECT
  is (
    public.list_allowed_programs () -> 0 -> 'projects' -> 0 -> 'programs_on',
    'false'::jsonb,
    'PROGRAMS: and of an allowed program, in which of its projects they are not'
  );

SELECT
  pg_temp.act_as ('candidate_a');

SELECT
  is (
    public.list_program_projects (),
    '[]'::jsonb,
    'PROGRAMS: an entity''s editor is told none'
  );

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  reset_role ();

UPDATE public.projects
SET
  features = NULL
WHERE
  id = pg_temp.project_c ();

INSERT INTO
  private.project_entitlements (project_id, plan_key, plan_name, limits, features)
VALUES
  (
    pg_temp.project_c (),
    'small',
    'Small',
    '{}',
    '{llm}'
  );

SELECT
  pg_temp.act_as ('account_admin_a', pg_temp.program ());

SELECT
  is (
    public.get_user_projects (),
    '[]'::jsonb,
    'PROGRAMS: a project whose plan leaves the feature out is out of reach too'
  );

SELECT
  reset_role ();

DELETE FROM private.project_entitlements
WHERE
  project_id = pg_temp.project_c ();

-- A former administrator who still answers for a candidate: that grant reaches the project, and gives no right to read it as an administrator does.
DELETE FROM public.grants
WHERE
  user_id = test_user_id ('account_admin_a');

INSERT INTO
  public.candidates (id, project_id, first_name, last_name)
VALUES
  (
    'ffffffff-0000-0000-0000-0000000000c2',
    pg_temp.project_c (),
    'Cee',
    'Two'
  );

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    test_user_id ('account_admin_a'),
    'entity',
    'candidate',
    'ffffffff-0000-0000-0000-0000000000c2',
    'editor'
  );

SELECT
  pg_temp.act_as ('account_admin_a', pg_temp.program ());

SELECT
  is (
    public.list_program_projects (),
    '[]'::jsonb,
    'PROGRAMS: the program of a former administrator is told no project'
  );

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  reset_role ();

UPDATE public.projects
SET
  features = '{llm}'
WHERE
  id = pg_temp.project_c ();

SELECT
  pg_temp.act_as ('account_admin_a', pg_temp.program ());

SELECT
  is (
    public.list_program_projects () -> 0 ->> 'programs_on',
    'false',
    'PROGRAMS: but one with the feature off, which the user''s grant reaches'
  );

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  reset_role ();

DELETE FROM public.grants
WHERE
  user_id = test_user_id ('account_admin_a');

SELECT
  test_seed_identity_grants ('account_admin_a');

SELECT
  is (
    test_sqlstate_as (
      'account_admin_a',
      format(
        'SELECT public.remove_allowed_program(%L)',
        pg_temp.program ()
      )
    ),
    '00000',
    'PROGRAMS: the user takes the access away'
  );

SELECT
  is (
    pg_temp.request (
      'account_admin_a',
      pg_temp.program (),
      'GET',
      '/candidates'
    ),
    '42501',
    'PROGRAMS: and the next request is refused'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.program_access_projects
    ),
    0::bigint,
    'PROGRAMS: the chosen projects go with it'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
