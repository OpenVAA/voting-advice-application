-- Connected programs: the user's choices, and the check of each request a program's token makes
--
-- - allow_program() - let a program act for the caller in the chosen projects
-- - list_allowed_programs() - the programs the caller allows, each with its projects
-- - list_program_projects() - the projects a program may be let into, and those it was let into
-- - remove_allowed_program() - take a program's access away
-- - private.program_project_ids() - the projects the caller's program reaches
-- - private.program_request_kind() - whether a request is one a program's token may make
-- - private.admit_program_request() - refuse a program's request that the server did not send or that its user did not allow
-- - private.pre_request() - what PostgREST runs before every request
-- - enforce_program_invitation on public.invitations - a program invites nobody
-- - program_reach on each content table a program reads - it reads the chosen projects alone
--
-- Depends on:
-- - 109-deployment-settings.sql (private.deployment_settings.program_secret_hash)
-- - 101-elections.sql, 102-entities.sql, 103-questions.sql, 104-nominations.sql, 106-app-settings.sql (the content tables)
-- - 115-connected-programs.sql (the role connected_program, the choices, private.current_program, private.chosen_for_program, private.project_feature_enabled)
-- - 301-auth-functions.sql (public.user_can, private.second_factor_required, private.second_factor_owed)
-- - 305-invitations.sql (public.invitations)
--------------------------------------------------------------------------------
-- holds_global_grant: does the caller hold a grant on the whole deployment?
--
-- Such a user may not connect a program, because the user's rights reach every project of every account. SECURITY DEFINER because public.grants is closed to every API role.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.holds_global_grant () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.grants g
    WHERE g.user_id = (SELECT auth.uid()) AND g.scope = 'global'
  );
$$;

--------------------------------------------------------------------------------
-- allow_program: let a program act for the caller in the chosen projects
--
-- It replaces what the caller allowed the program earlier. It gives the program no token: the consent the caller gives at the auth service does, and a token without a row here reaches nothing.
--
-- Refusals, asked in this order:
-- - 22023: an argument is NULL, or the projects are not 1 to 200 different ids.
-- - 42501: no signed-in caller, a caller who is a program, a caller with a global grant, or a project whose entities the caller may not read, which is every project for a session that owes a second factor and one that does not exist, or one without the feature `connected_programs`.
-- - P0002: the auth service knows no such program.
--
-- SECURITY DEFINER because the choices, public.grants and auth.oauth_clients are closed to every API role.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.allow_program (
  p_client_id uuid,
  p_project_ids uuid[],
  p_can_change boolean
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_name text;
BEGIN
  IF p_client_id IS NULL OR p_project_ids IS NULL OR p_can_change IS NULL
     OR cardinality(p_project_ids) NOT BETWEEN 1 AND 200
     OR array_position(p_project_ids, NULL) IS NOT NULL
     OR cardinality(p_project_ids) <> (SELECT count(DISTINCT x.id) FROM unnest(p_project_ids) AS x (id)) THEN
    RAISE EXCEPTION 'allow_program: a program, 1 to 200 different projects and whether it may change them must be stated'
      USING ERRCODE = '22023';
  END IF;

  IF v_uid IS NULL OR private.current_program() IS NOT NULL OR private.holds_global_grant()
     OR EXISTS (
       SELECT 1 FROM unnest(p_project_ids) AS x (id)
       WHERE public.user_can('project', x.id, 'project.read_entities') IS NOT TRUE
         OR NOT private.project_feature_enabled(x.id, 'connected_programs')
     ) THEN
    RAISE EXCEPTION 'allow_program: the caller may not allow a program in these projects'
      USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(NULLIF(btrim(c.client_name), ''), c.id::text)
  INTO v_name
  FROM auth.oauth_clients c
  WHERE c.id = p_client_id AND c.deleted_at IS NULL;
  IF v_name IS NULL THEN
    RAISE EXCEPTION 'allow_program: there is no such program' USING ERRCODE = 'P0002';
  END IF;

  DELETE FROM private.program_access a WHERE a.user_id = v_uid AND a.client_id = p_client_id;
  INSERT INTO private.program_access (user_id, client_id, name, can_change, second_factor)
  VALUES (v_uid, p_client_id, v_name, p_can_change, COALESCE((SELECT auth.jwt()) ->> 'aal', 'aal1') = 'aal2');
  INSERT INTO private.program_access_projects (user_id, client_id, project_id)
  SELECT v_uid, p_client_id, x.id FROM unnest(p_project_ids) AS x (id);
END;
$$;

--------------------------------------------------------------------------------
-- list_allowed_programs: the programs the caller allows, each with its projects
--
-- A jsonb array of `{"client_id", "name", "can_change", "allow_again", "projects": [{"id", "name", "programs_on"}]}`, by name. `allow_again` is whether the user must give a second factor and allowed the program without one, so that it does nothing for them until they allow it again. `programs_on` is whether the project has the feature `connected_programs` on; where it is off, the program does not reach the project. A project the caller no longer reaches is left out, as the program does not reach it either.
--
-- SECURITY DEFINER because the choices are closed to every API role; it answers only about the caller's own.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.list_allowed_programs () RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'client_id', a.client_id,
        'name', a.name,
        'can_change', a.can_change,
        'allow_again', private.second_factor_required() AND NOT a.second_factor,
        'projects', (
          SELECT COALESCE(
            jsonb_agg(
              jsonb_build_object(
                'id', p.id,
                'name', p.name,
                'programs_on', private.project_feature_enabled(p.id, 'connected_programs')
              )
              ORDER BY p.name, p.id
            ),
            '[]'::jsonb
          )
          FROM private.program_access_projects ap
          JOIN public.projects p ON p.id = ap.project_id
          WHERE ap.user_id = a.user_id
            AND ap.client_id = a.client_id
            AND public.user_can('project', p.id, 'project.read_entities')
        )
      )
      ORDER BY a.name, a.client_id
    ),
    '[]'::jsonb
  )
  FROM private.program_access a
  WHERE a.user_id = (SELECT auth.uid());
$$;

--------------------------------------------------------------------------------
-- list_program_projects: the projects a program may be let into, and those it was let into
--
-- A jsonb array of `{"id", "name", "programs_on", "can_change", "allow_again"}`, by name. `programs_on` is whether the project has the feature `connected_programs` on. `can_change` is false for a program whose user lets it only read, and true otherwise. `allow_again` is true for a program that does nothing until its user, who owes a second factor, allows it again, and false otherwise.
-- - For the user: the projects whose entities the user may read.
-- - For a program: those of its chosen projects whose entities the user may still read. One whose feature is off, and every one while the program must be allowed again, is listed when a grant of the user reaches it, so that the program can say why it reads nothing there.
--
-- SECURITY DEFINER because the choices, public.grants and the feature lists are closed to the caller; it answers only about the caller's own.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.list_program_projects () RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'programs_on', private.project_feature_enabled(p.id, 'connected_programs'),
        'can_change', NOT EXISTS (
          SELECT 1 FROM private.program_access a
          WHERE a.user_id = (SELECT auth.uid())
            AND a.client_id = private.current_program()
            AND NOT a.can_change
        ),
        'allow_again', private.current_program() IS NOT NULL AND private.second_factor_owed()
      )
      ORDER BY p.name, p.id
    ),
    '[]'::jsonb
  )
  FROM public.projects p
  WHERE EXISTS (
    SELECT 1 FROM public.grants g
    WHERE g.user_id = (SELECT auth.uid())
      AND private.grant_reaches_project(g.scope, g.target_type, g.target_id, p.id)
  )
  AND CASE
    WHEN private.current_program() IS NULL THEN public.user_can('project', p.id, 'project.read_entities')
    ELSE private.chosen_for_program(p.id) AND (
      NOT private.project_feature_enabled(p.id, 'connected_programs')
      OR private.second_factor_owed()
      OR public.user_can('project', p.id, 'project.read_entities')
    )
  END;
$$;

--------------------------------------------------------------------------------
-- remove_allowed_program: take a program's access away
--
-- The program's next request is refused, whatever its token still says. A program the caller does not allow is no error.
--
-- SECURITY DEFINER because the choices are closed to every API role; it deletes only the caller's own.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.remove_allowed_program (p_client_id uuid) RETURNS void LANGUAGE sql SECURITY DEFINER
SET
  search_path = '' AS $$
  DELETE FROM private.program_access a
  WHERE a.user_id = (SELECT auth.uid())
    AND a.client_id = p_client_id;
$$;

--------------------------------------------------------------------------------
-- refuse_program_invitation: a connected program invites nobody
--
-- An invitation promises whoever claims it access to the project, and an import can make one, by an address the caller names or by a code the caller is told. A trigger, so that it holds for every way of writing one.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.refuse_program_invitation () RETURNS trigger LANGUAGE plpgsql
SET
  search_path = '' AS $$
BEGIN
  IF private.current_program() IS NOT NULL THEN
    RAISE EXCEPTION 'A connected program may not invite' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_program_invitation
BEFORE INSERT OR UPDATE ON public.invitations FOR EACH ROW
EXECUTE FUNCTION private.refuse_program_invitation ();

--------------------------------------------------------------------------------
-- program_project_ids: the projects the caller's program reaches
--
-- The projects private.within_program_reach admits for a program's token, as one array, so that a policy asks it once for the whole query. Empty without a program. SECURITY DEFINER because the choices are closed to every API role; it answers only about the caller's own.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.program_project_ids () RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(array_agg(a.project_id), '{}')
  FROM private.program_access_projects a
  WHERE a.user_id = (SELECT auth.uid())
    AND a.client_id = private.current_program()
    AND private.project_feature_enabled(a.project_id, 'connected_programs');
$$;

REVOKE
EXECUTE ON FUNCTION private.program_project_ids ()
FROM
  PUBLIC;

GRANT
EXECUTE ON FUNCTION private.program_project_ids () TO authenticated;

--------------------------------------------------------------------------------
-- program_reach: a program reads content only in the projects its user chose for it
--
-- One restrictive policy on each content table that private.program_request_kind lists, because the read policies of 302-rls.sql also admit the published rows of every project that is open to voters. A request without a program's token passes on the first half. Each half is asked once for the whole query, not for each row.
--------------------------------------------------------------------------------
CREATE POLICY "program_reach" ON public.alliances AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.app_settings AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.candidates AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.constituencies AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.constituency_groups AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.elections AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.factions AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.nominations AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.organizations AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.question_categories AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

CREATE POLICY "program_reach" ON public.questions AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY (
      (
        SELECT
          private.program_project_ids ()
      )::uuid[]
    )
  );

--------------------------------------------------------------------------------
-- program_request_kind: is this a request a program's token may make?
--
-- `read` for one that only reads, `count` for the one that counts the program's calls, `change` for one that previews or makes a change of content, and NULL for every other request, which is refused. It is the whole list of what a program can reach in the API: the tables that make up a project's content, and the functions that export and change it. A new function is out of a program's reach until it is listed here.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.program_request_kind (p_method text, p_path text) RETURNS text LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN p_method IN ('GET', 'HEAD') AND p_path IN (
      '/alliances',
      '/app_settings',
      '/candidates',
      '/constituencies',
      '/constituency_groups',
      '/elections',
      '/factions',
      '/nominations',
      '/organizations',
      '/projects',
      '/question_categories',
      '/questions'
    ) THEN 'read'
    WHEN p_method = 'POST' AND p_path IN (
      '/rpc/admin_entity_reach',
      '/rpc/admin_question_answer_counts',
      '/rpc/admin_question_answers_fit',
      '/rpc/get_user_projects',
      '/rpc/list_program_projects',
      '/rpc/project_allowed_features',
      '/rpc/project_entitlements',
      '/rpc/user_can'
    ) THEN 'read'
    WHEN p_method = 'POST' AND p_path = '/rpc/count_program_call' THEN 'count'
    WHEN p_method = 'POST' AND p_path IN ('/rpc/apply_program_preview', '/rpc/save_program_preview') THEN 'change'
  END;
$$;

--------------------------------------------------------------------------------
-- admit_program_request: refuse a program's request that the server did not send or that its user did not allow
--
-- Returns the request's kind when all of these hold, and raises 42501 otherwise:
-- - the header `x-openvaa-program-secret` holds the secret whose SHA-256 is private.deployment_settings.program_secret_hash. With no hash stored, every program is refused.
-- - private.program_request_kind lists the request.
-- - the user allows the program, and allows it to change content when the request does.
-- - the user holds no global grant, one given after the program was allowed included.
--
-- The message is the same for all, so a program that holds a token learns nothing of the check.
--
-- SECURITY DEFINER because the settings, the choices and public.grants are closed to every API role.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admit_program_request () RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_secret text := NULLIF(current_setting('request.headers', true), '')::jsonb ->> 'x-openvaa-program-secret';
  v_kind text := private.program_request_kind(
    current_setting('request.method', true),
    current_setting('request.path', true)
  );
BEGIN
  IF v_kind IS NULL
     OR private.holds_global_grant()
     OR NOT EXISTS (
       SELECT 1 FROM private.deployment_settings s
       WHERE s.program_secret_hash = encode(sha256(convert_to(v_secret, 'UTF8')), 'hex')
     )
     OR NOT EXISTS (
       SELECT 1 FROM private.program_access a
       WHERE a.user_id = (SELECT auth.uid())
         AND a.client_id = private.current_program()
         AND (a.can_change OR v_kind <> 'change')
     ) THEN
    RAISE EXCEPTION 'A connected program may not make this request' USING ERRCODE = '42501';
  END IF;
  RETURN v_kind;
END;
$$;

--------------------------------------------------------------------------------
-- pre_request: what PostgREST runs before every request, in its transaction and with the role the token names
--
-- It does nothing for a request without a program's token. For a program's it asks private.admit_program_request, makes the transaction read only when the request only reads, and then gives the request the rights of `authenticated`, which row-level security and the functions narrow to the user's own rights in the chosen projects.
--
-- SECURITY INVOKER because a definer function may not change the role. Every role a token can name must hold EXECUTE, or each of its requests fails.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.pre_request () RETURNS void LANGUAGE plpgsql
SET
  search_path = '' AS $$
BEGIN
  IF private.current_program() IS NULL THEN RETURN; END IF;
  IF private.admit_program_request() = 'read' THEN
    PERFORM set_config('transaction_read_only', 'on', true);
  END IF;
  PERFORM set_config('role', 'authenticated', true);
END;
$$;

-- Here, and not beside the two functions, because 301-auth-functions.sql grants every function of the schema private that comes before it.
REVOKE
EXECUTE ON FUNCTION private.project_feature_enabled (uuid, text),
private.chosen_for_program (uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

REVOKE
EXECUTE ON FUNCTION public.allow_program (uuid, uuid[], boolean),
public.list_allowed_programs (),
public.list_program_projects (),
public.remove_allowed_program (uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.allow_program (uuid, uuid[], boolean),
public.list_allowed_programs (),
public.list_program_projects (),
public.remove_allowed_program (uuid) TO authenticated;

REVOKE
EXECUTE ON FUNCTION private.holds_global_grant (),
private.program_request_kind (text, text),
private.admit_program_request (),
private.pre_request (),
private.refuse_program_invitation ()
FROM
  PUBLIC;

GRANT USAGE ON SCHEMA private TO connected_program;

GRANT
EXECUTE ON FUNCTION private.current_program (),
private.admit_program_request (),
private.pre_request () TO connected_program,
anon,
authenticated,
service_role;

ALTER ROLE authenticator
SET
  pgrst.db_pre_request = 'private.pre_request';

-- PostgREST caches role settings; make it re-read them.
NOTIFY pgrst,
'reload config';
