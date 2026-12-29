--------------------------------------------------------------------------------
-- What a connected program may reach
--
-- WHAT IT ADDS. The role connected_program, which has no rights of its own; the tables private.program_access and private.program_access_projects with the functions that write and read them; private.deployment_settings.program_secret_hash; private.pre_request, which PostgREST runs before every request and which lets a program's token make the listed requests when the deployment's server sends them; and program_client_id and program_name of public.admin_audit_log.
--
-- WHAT IT CHANGES. The histories of a project and of a contestant name the program that acted. A token issued to a program carries the role and the audience connected_program and no grants. user_can, user_has_account_grant, caller_entity_ids, get_user_project_grants and get_user_projects answer such a token only for the projects its user chose, and a restrictive read policy on each content table holds it to them. admin_entity_reach tells it no address, and it can make no invitation.
--
-- WHAT IT LEAVES. Every token of a user's own sign-in, and every answer it is given. With no hash stored, every program is refused.
--------------------------------------------------------------------------------
ALTER TABLE private.deployment_settings
ADD COLUMN program_secret_hash text CONSTRAINT deployment_settings_program_secret_hash_check CHECK (program_secret_hash ~ '^[0-9a-f]{64}$');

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
-- One row of private.program_access per user and program. `name` is the name the program had registered with when it was allowed. `can_change` says whether it may change content or only read it. The projects are the rows of private.program_access_projects; a program with none reaches nothing.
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
-- within_program_reach: may the caller's token reach this project at all?
--
-- True for a token of the user's own sign-in, whose reach is the user's grants alone. For a program's token, whether the user chose the project for it; false for a NULL project.
--
-- SECURITY DEFINER because the choices are closed to every API role; it answers only about the caller's own.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.within_program_reach (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT private.current_program() IS NULL OR EXISTS (
    SELECT 1
    FROM private.program_access_projects a
    WHERE a.user_id = (SELECT auth.uid())
      AND a.client_id = private.current_program()
      AND a.project_id = p_project_id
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

CREATE OR REPLACE FUNCTION public.admin_project_history (
  p_project_id uuid,
  p_offset integer DEFAULT 0,
  p_limit integer DEFAULT 50
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_account_id uuid := private.project_account_id(p_project_id);
BEGIN
  PERFORM private.require_project_permission('admin_project_history', p_project_id, 'project.manage_editors');

  RETURN (
    WITH page AS (
      SELECT l.*
      FROM public.admin_audit_log l
      WHERE l.project_id = p_project_id AND l.entity_id IS NULL
      ORDER BY l.created_at DESC, l.id DESC
      OFFSET GREATEST(COALESCE(p_offset, 0), 0)
      LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100)
    )
    SELECT jsonb_build_object(
      'total', (
        SELECT count(*) FROM public.admin_audit_log l
        WHERE l.project_id = p_project_id AND l.entity_id IS NULL
      ),
      'rows', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', p.id,
            'action', p.action,
            'fields', p.fields,
            'details', p.details,
            'created_at', p.created_at,
            'actor_email', private.shown_actor_email(p.actor_id, p.actor_scope, v_account_id, (SELECT auth.uid())),
            'actor_scope', NULLIF(p.actor_scope, 'project'),
            'program_name', p.program_name,
            'subject_email', private.shown_actor_email(
              p.subject_user_id,
              COALESCE(private.actor_scope(p.subject_user_id, v_account_id), 'project'),
              v_account_id,
              (SELECT auth.uid())
            )
          )
          ORDER BY p.created_at DESC, p.id DESC
        )
        FROM page p
      ), '[]'::jsonb)
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_contestant_account (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_mask jsonb,
  p_history_limit integer,
  p_actor uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_history_limit integer := least(greatest(COALESCE(p_history_limit, 10), 1), 50);
  v_result jsonb;
BEGIN
  IF NOT private.admin_entity_in_project(p_project_id, p_entity_type, p_entity_id) THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
    'accounts', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'user_id', u.id,
          'email', private.shown_email(u.email),
          'email_confirmed', (u.email_confirmed_at IS NOT NULL AND NOT private.is_placeholder_email(u.email)),
          'password_set', private.user_password_set(u.id),
          'sign_in_method', CASE
            WHEN COALESCE(u.raw_app_meta_data ? 'identity_provider', false) OR m.user_id IS NOT NULL THEN 'identity-provider'
            ELSE 'email'
          END,
          'last_sign_in_at', u.last_sign_in_at,
          'preferred_locale', u.raw_user_meta_data ->> 'preferred_locale',
          'masked_identifier', NULLIF(private.mask_identity_value(m.match_value, p_mask), ''),
          'privileged', private.admin_account_privileged(p_project_id, u.id)
        )
        ORDER BY g.created_at, u.id
      )
      FROM public.grants g
      JOIN auth.users u ON u.id = g.user_id
      LEFT JOIN private.identity_match_values m ON m.user_id = u.id
      WHERE g.scope = 'entity'
        AND g.target_type = p_entity_type
        AND g.target_id = p_entity_id
        AND g.role = 'editor'
    ), '[]'::jsonb),
    'invitations', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', i.id,
          'kind', CASE WHEN i.email IS NOT NULL THEN 'email' ELSE 'code' END,
          'email', i.email,
          'state', CASE
            WHEN i.claimed_at IS NOT NULL THEN 'claimed'
            WHEN NOT private.invitation_is_open(i) THEN 'expired'
            WHEN NOT private.invitation_mode_allowed(i) THEN 'suspended'
            ELSE 'open'
          END,
          'created_at', i.created_at,
          'expires_at', i.expires_at
        )
        ORDER BY i.created_at DESC, i.id
      )
      FROM public.invitations i
      WHERE i.project_id = p_project_id
        AND i.scope = 'entity'
        AND i.target_type = p_entity_type
        AND i.target_id = p_entity_id
        AND i.role = 'editor'
    ), '[]'::jsonb),
    'history', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'action', h.action,
          'fields', to_jsonb(h.fields),
          'details', h.details,
          'created_at', h.created_at,
          'actor_email', h.actor_email,
          'program_name', h.program_name
        )
        ORDER BY h.created_at DESC, h.id DESC
      )
      FROM (
        SELECT
          l.id,
          l.action,
          l.fields,
          l.details,
          l.created_at,
          private.shown_actor_email(l.actor_id, l.actor_scope, private.project_account_id(p_project_id), p_actor) AS actor_email,
          l.program_name
        FROM public.admin_audit_log l
        WHERE l.project_id = p_project_id
          AND l.entity_type = p_entity_type
          AND l.entity_id = p_entity_id
        ORDER BY l.created_at DESC, l.id DESC
        LIMIT v_history_limit
      ) h
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.custom_access_token_hook (p_event jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
DECLARE
  claims jsonb;
  grants_claim jsonb;
BEGIN
  claims := p_event->'claims';

  IF claims ->> 'client_id' IS NOT NULL THEN
    RETURN jsonb_set(
      p_event,
      '{claims}',
      claims || '{"role": "connected_program", "aud": "connected_program", "grants": []}'::jsonb
    );
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'scope', g.scope::text,
      'target_type', g.target_type::text,
      'target_id', g.target_id,
      'role', g.role::text
    )
    ORDER BY g.scope, g.target_type, g.target_id, g.role
  ), '[]'::jsonb)
  INTO grants_claim
  FROM public.grants g
  WHERE g.user_id = (p_event->>'user_id')::uuid;

  claims := jsonb_set(claims, '{grants}', grants_claim);
  RETURN jsonb_set(p_event, '{claims}', claims);
END;
$$;

CREATE OR REPLACE FUNCTION public.user_can (
  p_scope public.grant_scope_type,
  p_target_id uuid,
  p_permission public.grant_permission,
  p_target_type public.entity_type DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  g record;
  g_permissions public.grant_permission[];
  v_project_id uuid;
  v_account_id uuid;
  v_second_factor_owed boolean := private.second_factor_owed();
BEGIN
  IF p_scope IS NULL OR p_permission IS NULL THEN RETURN false; END IF;

  -- A NULL target is meaningful only at global scope, where there is no object to name. At every other scope it is a degenerate input and denies.
  IF p_target_id IS NULL AND p_scope <> 'global' THEN RETURN false; END IF;

  -- An entity is named by its type and id together, so an entity-scope question without a type denies.
  IF p_scope = 'entity' AND p_target_type IS NULL THEN RETURN false; END IF;

  IF private.current_program() IS NOT NULL THEN
    IF p_scope NOT IN ('project', 'entity') THEN RETURN false; END IF;
    IF p_scope = 'project' THEN
      v_project_id := p_target_id;
    ELSE
      v_project_id := private.entity_project_id(p_target_type, p_target_id);
    END IF;
    IF NOT private.within_program_reach(v_project_id) THEN RETURN false; END IF;
  END IF;

  -- The caller's own rows. A NULL caller id matches no row, so the loop does not run and the answer is false.
  FOR g IN
    SELECT gr.scope, gr.role, gr.target_type, gr.target_id
    FROM public.grants gr
    WHERE gr.user_id = (SELECT auth.uid())
  LOOP
    -- An administrative grant does not count in a session that owes a second factor.
    CONTINUE WHEN v_second_factor_owed AND g.scope <> 'entity';

    -- Half 1: the verb. This is the only place user_can consults the matrix.
    g_permissions := public.grant_role_permissions(g.scope, g.role, g.target_type);
    CONTINUE WHEN g_permissions IS NULL OR NOT (p_permission = ANY (g_permissions));

    -- Half 2: reach. Downward-or-equal from the grant's own target, plus the two named branches below. Every hop denies when it finds no row; no branch treats a NULL comparison result as a match.
    IF g.scope = 'global' THEN
      -- Reaches everything that exists. The existence check is deliberate: an entity that resolves to no project is not an object any grant reaches, and a global grant must not be the one branch that says otherwise because its lookup was skipped.
      CONTINUE WHEN p_scope = 'entity' AND private.entity_project_id(p_target_type, p_target_id) IS NULL;
      RETURN true;
    END IF;

    -- A project-scope question asked of an account or a project grant: the reach rule private.grant_reaches_project states once.
    IF p_scope = 'project' AND g.scope IN ('account', 'project')
       AND private.grant_reaches_project(g.scope, g.target_type, g.target_id, p_target_id) THEN
      RETURN true;
    END IF;

    IF g.scope = 'account' THEN
      IF p_scope = 'account' AND p_target_id = g.target_id THEN RETURN true; END IF;
      IF p_scope = 'entity' THEN
        v_project_id := private.entity_project_id(p_target_type, p_target_id);
        IF v_project_id IS NOT NULL THEN
          SELECT account_id INTO v_account_id FROM public.projects WHERE id = v_project_id;
          IF v_account_id IS NOT NULL AND v_account_id = g.target_id THEN RETURN true; END IF;
        END IF;
      END IF;
      CONTINUE;
    END IF;

    IF g.scope = 'project' THEN
      IF p_scope = 'entity' THEN
        v_project_id := private.entity_project_id(p_target_type, p_target_id);
        IF v_project_id IS NOT NULL AND v_project_id = g.target_id THEN RETURN true; END IF;
      END IF;
      CONTINUE;
    END IF;

    -- g.scope = 'entity'. Reach is equality with the granted entity, type and id both, which is what an `own` matrix cell means, plus the named branches below.
    IF p_scope = 'entity' AND g.target_type = p_target_type AND p_target_id = g.target_id THEN RETURN true; END IF;

    -- NAMED BRANCH 1, the project-read branch: an entity grantee may read the structure of its entity's project. The permission is a literal so the hop cannot widen to another verb; a general upward-reach rule would also answer yes to entity.edit_answers at account scope.
    IF p_scope = 'project' AND p_permission = 'project.read_structure' THEN
      v_project_id := private.entity_project_id(g.target_type, g.target_id);
      IF v_project_id IS NOT NULL AND v_project_id = p_target_id THEN RETURN true; END IF;
    END IF;

    -- NAMED BRANCH 2, the child-nominee branch: an entity grantee may read the nominations of an entity nominated under one of its own entity's nominations, but not that entity's answers. Like branch 1, the permission is a literal so the hop cannot widen to another verb.
    IF p_scope = 'entity' AND p_permission = 'nomination.read'
       AND private.is_child_nominee(g.target_type, g.target_id, p_target_type, p_target_id) THEN
      RETURN true;
    END IF;

    CONTINUE;
  END LOOP;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.user_has_account_grant (p_account_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.grants g
    WHERE g.user_id = (SELECT auth.uid())
      AND NOT private.second_factor_owed()
      AND private.current_program() IS NULL
      AND (
        (g.scope = 'global' AND g.role = 'admin')
        OR (g.scope = 'account' AND g.target_id = p_account_id)
        OR (g.scope = 'project' AND EXISTS (
              SELECT 1
              FROM public.projects p
              WHERE p.id = g.target_id
                AND p.account_id = p_account_id))
      )
  );
$$;

CREATE OR REPLACE FUNCTION private.caller_entity_ids (
  p_project_id uuid,
  p_entity_type public.entity_type
) RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT g.target_id
  FROM public.grants g
  WHERE g.user_id = (SELECT auth.uid())
    AND g.scope = 'entity'
    AND g.role = 'editor'
    AND g.target_type = p_entity_type
    AND private.within_program_reach(p_project_id)
    AND CASE p_entity_type
      WHEN 'candidate' THEN EXISTS (SELECT 1 FROM public.candidates e WHERE e.id = g.target_id AND e.project_id = p_project_id)
      WHEN 'organization' THEN EXISTS (SELECT 1 FROM public.organizations e WHERE e.id = g.target_id AND e.project_id = p_project_id)
      WHEN 'faction' THEN EXISTS (SELECT 1 FROM public.factions e WHERE e.id = g.target_id AND e.project_id = p_project_id)
      WHEN 'alliance' THEN EXISTS (SELECT 1 FROM public.alliances e WHERE e.id = g.target_id AND e.project_id = p_project_id)
    END;
$$;

CREATE OR REPLACE FUNCTION public.get_user_project_grants (p_project_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'scope', g.scope::text,
      'target_type', g.target_type::text,
      'target_id', g.target_id,
      'role', g.role::text
    )
    ORDER BY g.scope, g.target_type, g.target_id, g.role
  ), '[]'::jsonb)
  FROM public.grants g
  WHERE g.user_id = (SELECT auth.uid())
    AND p_project_id IS NOT NULL
    AND private.within_program_reach(p_project_id)
    AND private.grant_reaches_project(g.scope, g.target_type, g.target_id, p_project_id);
$$;

CREATE OR REPLACE FUNCTION public.get_user_projects () RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  WITH reach AS (
    SELECT
      p.id AS project_id,
      g.scope,
      g.role,
      g.target_type,
      CASE g.scope WHEN 'global' THEN 0 WHEN 'account' THEN 1 WHEN 'project' THEN 2 ELSE 3 END AS scope_rank,
      CASE g.role WHEN 'admin' THEN 0 ELSE 1 END AS role_rank
    FROM public.grants g
    JOIN public.projects p
      ON private.grant_reaches_project(g.scope, g.target_type, g.target_id, p.id)
    WHERE g.user_id = (SELECT auth.uid())
      AND private.within_program_reach(p.id)
  ),
  widest AS (
    SELECT DISTINCT ON (r.project_id) r.project_id, r.scope, r.role
    FROM reach r
    ORDER BY r.project_id, r.scope_rank, r.role_rank
  ),
  verbs AS (
    SELECT DISTINCT r.project_id, v.permission
    FROM reach r
    CROSS JOIN LATERAL unnest(
      CASE
        WHEN r.scope <> 'entity' THEN public.grant_role_permissions(r.scope, r.role, NULL)
        WHEN 'project.read_structure' = ANY (public.grant_role_permissions(r.scope, r.role, r.target_type))
          THEN ARRAY['project.read_structure']::public.grant_permission[]
        ELSE ARRAY[]::public.grant_permission[]
      END
    ) AS v (permission)
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'project_id', p.id,
        'account_id', p.account_id,
        'name', p.name,
        'status', p.status,
        'default_locale', p.default_locale,
        'role', jsonb_build_object('scope', w.scope, 'role', w.role),
        'permissions', (
          SELECT COALESCE(jsonb_agg(vb.permission ORDER BY vb.permission), '[]'::jsonb)
          FROM verbs vb
          WHERE vb.project_id = w.project_id
        )
      )
      ORDER BY p.name, p.id
    ),
    '[]'::jsonb
  )
  FROM widest w
  JOIN public.projects p ON p.id = w.project_id;
$$;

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
-- - 42501: no signed-in caller, a caller who is a program, a caller with a global grant, or a project whose entities the caller may not read, one that does not exist among them.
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
  INSERT INTO private.program_access (user_id, client_id, name, can_change)
  VALUES (v_uid, p_client_id, v_name, p_can_change);
  INSERT INTO private.program_access_projects (user_id, client_id, project_id)
  SELECT v_uid, p_client_id, x.id FROM unnest(p_project_ids) AS x (id);
END;
$$;

--------------------------------------------------------------------------------
-- list_allowed_programs: the programs the caller allows, each with its projects
--
-- A jsonb array of `{"client_id", "name", "can_change", "projects": [{"id", "name"}]}`, by name. A project the caller no longer reaches is left out, as the program does not reach it either.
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
        'projects', (
          SELECT COALESCE(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) ORDER BY p.name, p.id), '[]'::jsonb)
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

CREATE TRIGGER enforce_program_invitation BEFORE INSERT
OR UPDATE ON public.invitations FOR EACH ROW
EXECUTE FUNCTION private.refuse_program_invitation ();

--------------------------------------------------------------------------------
-- admin_entity_reach: which candidates and organizations of a project can already be reached, and how others can be invited
--
-- Returns `{"modes", "reached"}`. `modes` holds for each of the two types the ways of inviting that the project allows, among `email` and `code`: none while its Contestant App is closed. `reached` is an array of `{"type", "external_id", "account", "email"}`, one per candidate and organization that has an editor's account or an open invitation: whether it has an account, and the address of the first account, or else of the first open invitation, null when neither shows one. A code is told nowhere and an address on the placeholder domain is left out. A connected program is told no address and no way of inviting, since it may not invite.
--
-- 42501 without `project.edit_entities`. SECURITY DEFINER with an empty search_path, because no API role may read public.grants and auth.users.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_entity_reach (p_project_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_project_permission('admin_entity_reach', p_project_id, 'project.edit_entities');

  RETURN jsonb_build_object(
    'modes', (
      SELECT jsonb_object_agg(t.type, COALESCE((
        SELECT jsonb_agg(m.mode ORDER BY m.mode DESC)
        FROM unnest(ARRAY['email', 'code']) AS m(mode)
        WHERE private.current_program() IS NULL
          AND NOT private.project_contestant_app_closed(p_project_id)
          AND private.registration_mode_allowed(p_project_id, t.type, m.mode)
      ), '[]'::jsonb))
      FROM unnest(ARRAY['candidate', 'organization']) AS t(type)
    ),
    'reached', (
      WITH entities AS (
        SELECT 'candidate'::public.entity_type AS type, c.id, c.external_id FROM public.candidates c WHERE c.project_id = p_project_id
        UNION ALL
        SELECT 'organization', o.id, o.external_id FROM public.organizations o WHERE o.project_id = p_project_id
      ),
      reached AS (
        SELECT g.target_type AS type, g.target_id AS id, true AS account, private.shown_email(u.email) AS email, g.created_at
        FROM public.grants g
        JOIN auth.users u ON u.id = g.user_id
        WHERE g.scope = 'entity' AND g.role = 'editor'
        UNION ALL
        SELECT i.target_type, i.target_id, false, private.shown_email(i.email), i.created_at
        FROM public.invitations i
        WHERE i.project_id = p_project_id AND i.scope = 'entity' AND private.invitation_is_open(i)
      )
      SELECT COALESCE(jsonb_agg(jsonb_build_object('type', x.type, 'external_id', x.external_id, 'account', x.account, 'email', CASE WHEN private.current_program() IS NULL THEN x.email END)), '[]'::jsonb)
      FROM (
        SELECT
          e.type, e.external_id, bool_or(r.account) AS account,
          (array_agg(r.email ORDER BY r.account DESC, r.created_at) FILTER (WHERE r.email IS NOT NULL))[1] AS email
        FROM entities e
        JOIN reached r ON r.type = e.type AND r.id = e.id
        GROUP BY e.type, e.id, e.external_id
      ) x
    )
  );
END;
$$;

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
    AND a.client_id = private.current_program();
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
    OR project_id = ANY ((SELECT private.program_project_ids ())::uuid[])
  );

CREATE POLICY "program_reach" ON public.app_settings AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY ((SELECT private.program_project_ids ())::uuid[])
  );

CREATE POLICY "program_reach" ON public.candidates AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY ((SELECT private.program_project_ids ())::uuid[])
  );

CREATE POLICY "program_reach" ON public.constituencies AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY ((SELECT private.program_project_ids ())::uuid[])
  );

CREATE POLICY "program_reach" ON public.constituency_groups AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY ((SELECT private.program_project_ids ())::uuid[])
  );

CREATE POLICY "program_reach" ON public.elections AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY ((SELECT private.program_project_ids ())::uuid[])
  );

CREATE POLICY "program_reach" ON public.factions AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY ((SELECT private.program_project_ids ())::uuid[])
  );

CREATE POLICY "program_reach" ON public.nominations AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY ((SELECT private.program_project_ids ())::uuid[])
  );

CREATE POLICY "program_reach" ON public.organizations AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY ((SELECT private.program_project_ids ())::uuid[])
  );

CREATE POLICY "program_reach" ON public.question_categories AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY ((SELECT private.program_project_ids ())::uuid[])
  );

CREATE POLICY "program_reach" ON public.questions AS RESTRICTIVE FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        private.current_program ()
    ) IS NULL
    OR project_id = ANY ((SELECT private.program_project_ids ())::uuid[])
  );

--------------------------------------------------------------------------------
-- program_request_kind: is this a request a program's token may make?
--
-- `read` for one that only reads, `change` for one that changes content, and NULL for every other request, which is refused. It is the whole list of what a program can reach in the API: the tables that make up a project's content, and the functions that export and import it. A new function is out of a program's reach until it is listed here.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.program_request_kind (p_method text, p_path text) RETURNS text LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN p_method IN ('GET', 'HEAD') AND p_path IN (
      '/alliances',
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
      '/rpc/user_can'
    ) THEN 'read'
    WHEN p_method = 'POST' AND p_path = '/rpc/admin_import_project' THEN 'change'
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
         AND (a.can_change OR v_kind = 'read')
     ) THEN
    RAISE EXCEPTION 'A connected program may not make this request' USING ERRCODE = '42501';
  END IF;
  RETURN v_kind;
END;
$$;

--------------------------------------------------------------------------------
-- pre_request: what PostgREST runs before every request, in its transaction and with the role the token names
--
-- It does nothing for a request without a program's token. For a program's it asks private.admit_program_request, makes the transaction read only unless the request changes content, and then gives the request the rights of `authenticated`, which row-level security and the functions narrow to the user's own rights in the chosen projects.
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

REVOKE
EXECUTE ON FUNCTION public.allow_program (uuid, uuid[], boolean),
public.list_allowed_programs (),
public.remove_allowed_program (uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.allow_program (uuid, uuid[], boolean),
public.list_allowed_programs (),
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
