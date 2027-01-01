-- Connected programs: what a program that a user allows to act for them may reach
--
-- A program is an OAuth client of Supabase Auth, such as an AI assistant. The access token it is given stands for the user and carries the program's id in the claim `client_id`, which a token of the user's own sign-in does not have. Such a token:
-- - carries the role `connected_program` (custom_access_token_hook, 301-auth-functions.sql), which has no right to any table, function or file, so the API, Storage and Realtime refuse it by themselves;
-- - is given the rights of `authenticated` for one API request by private.pre_request (531-connected-program-rpcs.sql), only when the deployment's own server sends the request, and only for the paths private.program_request_kind lists;
-- - reaches only the projects the user chose that have the feature `connected_programs` on, because private.within_program_reach is asked by each function that answers what the caller may do.
--
-- This file holds the role, the user's choices and what the functions of 301-auth-functions.sql ask. The functions the consent page calls and the request check are in 531-connected-program-rpcs.sql.
--
-- Depends on:
-- - 100-tenancy.sql (public.projects)
-- - 109-deployment-settings.sql (the schema private, private.deployment_settings)
-- - 110-admin-audit-log.sql (public.admin_audit_log)
-- - 524-account-rpcs.sql (private.effective_project_features, when a function that asks it runs)
--------------------------------------------------------------------------------
-- A role belongs to the whole database server, so it can be there before this database is built.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'connected_program') THEN
    CREATE ROLE connected_program NOLOGIN NOINHERIT;
  END IF;
END;
$$;

-- PostgREST connects as `authenticator` and switches to the role a token names.
GRANT connected_program TO authenticator;

--------------------------------------------------------------------------------
-- program_access, program_access_projects: which programs a user allows, how far and in which projects
--
-- One row of private.program_access per user and program. `name` is the name the program had registered with when it was allowed. `can_change` says whether it may change content or only read it. `allowed_with_second_factor` says whether the user allowed it in a session that gave a second factor, which private.second_factor_owed (301-auth-functions.sql) asks. The projects are the rows of private.program_access_projects; a program with none reaches nothing.
--
-- A choice adds no right: what a program may do in a chosen project is what the user may do there at that moment, less what the path list leaves out.
--
-- `client_id` names a row of auth.oauth_clients with no foreign key, because the auth service creates that table and not every version of it does. A row left behind by a removed program confers nothing, since its tokens end with it.
--
-- No API role reads or writes either table: row-level security is enabled with no policy and every privilege is revoked. The functions of 531-connected-program-rpcs.sql do, for the caller's own rows.
--------------------------------------------------------------------------------
CREATE TABLE private.program_access (
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  client_id uuid NOT NULL,
  name text NOT NULL,
  can_change boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  allowed_with_second_factor boolean NOT NULL DEFAULT false,
  PRIMARY KEY (user_id, client_id)
);

CREATE TABLE private.program_access_projects (
  user_id uuid NOT NULL,
  client_id uuid NOT NULL,
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, client_id, project_id),
  FOREIGN KEY (user_id, client_id) REFERENCES private.program_access (user_id, client_id) ON DELETE CASCADE
);

CREATE INDEX idx_program_access_projects_project ON private.program_access_projects (project_id);

ALTER TABLE private.program_access ENABLE ROW LEVEL SECURITY;

ALTER TABLE private.program_access_projects ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.program_access,
private.program_access_projects
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- current_program: the program the request's token was issued to
--
-- NULL for a token of the user's own sign-in, and where there is no token. A `client_id` that is no uuid raises, so a malformed one is never read as no program.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.current_program () RETURNS uuid LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT (NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'client_id')::uuid;
$$;

--------------------------------------------------------------------------------
-- project_feature_enabled: whether a project has a feature keyword on
--
-- As public.project_features answers it, so that what the project's plan or its account's limits leave out is off. False for a project that does not exist.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.project_feature_enabled (p_project_id uuid, p_feature text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  RETURN COALESCE(p_feature = ANY (private.effective_project_features(p_project_id)), false);
END;
$$;

--------------------------------------------------------------------------------
-- chosen_for_program: did the user choose this project for the program whose token the request carries?
--
-- False without a program, and for a NULL project. SECURITY DEFINER because the choices are closed to every API role; it answers only about the caller's own.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.chosen_for_program (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM private.program_access_projects a
    WHERE a.user_id = (SELECT auth.uid())
      AND a.client_id = private.current_program()
      AND a.project_id = p_project_id
  );
$$;

--------------------------------------------------------------------------------
-- within_program_reach: may the caller's token reach this project at all?
--
-- True for a token of the user's own sign-in, whose reach is the user's grants alone. For a program's token, whether the user chose the project for it and the project has the feature `connected_programs` on; false for a NULL project.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.within_program_reach (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT private.current_program() IS NULL OR (
    private.chosen_for_program(p_project_id)
    AND private.project_feature_enabled(p_project_id, 'connected_programs')
  );
$$;

--------------------------------------------------------------------------------
-- current_program_name: the name of the program the request's token was issued to, as the user allowed it
--
-- NULL where private.current_program is. SECURITY DEFINER as private.within_program_reach is.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.current_program_name () RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT a.name
  FROM private.program_access a
  WHERE a.user_id = (SELECT auth.uid())
    AND a.client_id = private.current_program();
$$;

REVOKE
EXECUTE ON FUNCTION private.current_program (),
private.within_program_reach (uuid),
private.current_program_name ()
FROM
  PUBLIC;

GRANT
EXECUTE ON FUNCTION private.current_program (),
private.within_program_reach (uuid),
private.current_program_name () TO anon,
authenticated,
service_role;

--------------------------------------------------------------------------------
-- admin_audit_log.program_client_id, program_name: the program that acted for the actor
--
-- Both NULL when the actor acted themselves. They are defaults, so every writer of the log records them without naming them. The name is kept beside the id because the user's choice, which holds it, can be deleted while the history stays.
--------------------------------------------------------------------------------
ALTER TABLE public.admin_audit_log
ADD COLUMN program_client_id uuid DEFAULT private.current_program (),
ADD COLUMN program_name text DEFAULT private.current_program_name ();
