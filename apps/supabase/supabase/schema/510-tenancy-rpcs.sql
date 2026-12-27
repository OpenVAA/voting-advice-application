-- Tenancy RPC functions: how an account admin or a global admin manages projects
--
-- Functions:
-- - private.require_project_permission() - refuse a caller without a permission on a project, before saying whether the project exists
-- - private.require_account_permission() - refuse a caller without a permission on an account
-- - set_project_status() - change a project's lifecycle status
-- - private.project_create() - write the rows a usable project needs
-- - create_project() - create a usable project in an account
-- - admin_project_host() - the host a project's own apps are served at, for one of its administrators
--
-- PostgreSQL gives PUBLIC EXECUTE on every new function, and Supabase's default privileges give it to every API role on a new `public` one, so each function's REVOKE names the roles it is taken from. The file sorts after 301-auth-functions.sql, so the blanket EXECUTE grant on the `private` schema there does not reach a private function defined here.
--------------------------------------------------------------------------------
-- require_project_permission: refuse a caller without a permission on a project, before saying whether the project exists
--
-- The gate of the functions that act on one named project. The caller must hold p_permission on the project, or on the project's account when p_on_account is true; any other caller is refused with 42501. Authority is asked before existence: a project that does not exist is reported, with P0002, only to a caller who holds the permission at global scope, and refused with the same 42501 and message to everyone else, so no caller learns which project ids exist.
--
-- p_function is the calling function's name, which begins each message. A NULL project id is a project that does not exist; a caller that takes one apart refuses it first.
--
-- SECURITY DEFINER, with EXECUTE for `authenticated`, so that the functions that run with their caller's rights can ask it too: it reads the project's account, which its caller may not. It answers for nobody but the caller, whose grants user_can reads.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.require_project_permission (
  p_function text,
  p_project_id uuid,
  p_permission public.grant_permission,
  p_on_account boolean DEFAULT false
) RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_account_id uuid := private.project_account_id(p_project_id);
  v_allowed boolean;
BEGIN
  -- Only a global grant reaches a project id that names no project.
  IF v_account_id IS NULL THEN
    v_allowed := public.user_can('global', NULL, p_permission);
  ELSIF p_on_account THEN
    v_allowed := public.user_can('account', v_account_id, p_permission);
  ELSE
    v_allowed := public.user_can('project', p_project_id, p_permission);
  END IF;

  IF v_allowed IS NOT TRUE THEN
    RAISE EXCEPTION '%: the caller does not hold % on the project%',
      p_function, p_permission, CASE WHEN p_on_account THEN '''s account' ELSE '' END
      USING ERRCODE = '42501';
  END IF;

  IF v_account_id IS NULL THEN
    RAISE EXCEPTION '%: the project does not exist', p_function
      USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.require_project_permission (text, uuid, public.grant_permission, boolean)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION private.require_project_permission (text, uuid, public.grant_permission, boolean) TO authenticated;

--------------------------------------------------------------------------------
-- require_account_permission: refuse, with 42501, a caller without a permission on an account
--
-- The refusal is the same whether or not the account exists. p_function is the calling function's name, which begins the message. Only definer functions call it, as the owner.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.require_account_permission (
  p_function text,
  p_account_id uuid,
  p_permission public.grant_permission
) RETURNS void LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
BEGIN
  IF public.user_can('account', p_account_id, p_permission) IS NOT TRUE THEN
    RAISE EXCEPTION '%: the caller does not hold % on the account', p_function, p_permission
      USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.require_account_permission (text, uuid, public.grant_permission)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- set_project_status: change a project's lifecycle status
--
-- The only writer of public.projects.status for an API role: the column is outside every column grant, which is why the function is SECURITY DEFINER. It writes that column and nothing else, so `open_for_voters` keeps whatever the project's admin last chose. Every transition is allowed, `archived` back to `active` included.
--
-- The project's account decides what comes of it (enforce_project_account_rules, 308-account-limits.sql): `suspended` records the reason `manual`, beside any other the project is suspended for, and `active` lifts it, so a project suspended for another reason stays `suspended`, and an archived project comes back only while the account may hold one more, else OV108.
--
-- The caller must hold `account.manage_projects` on the project's account, which an account admin and a global admin do and a project admin does not; any other caller is refused with 42501. Authority is asked before existence: a project that does not exist is reported, with P0002, only to a caller who holds the permission at global scope, and refused with 42501 to everyone else, so the function tells no one which project ids exist. A NULL argument is refused with 22023.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_project_status (p_project_id uuid, p_status public.project_status) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_status IS NULL THEN
    RAISE EXCEPTION 'set_project_status: p_project_id and p_status must each be stated'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.require_project_permission('set_project_status', p_project_id, 'account.manage_projects', true);

  PERFORM private.lock_account(private.project_account_id(p_project_id));

  IF p_status = 'suspended' THEN
    INSERT INTO private.suspensions (project_id, reason) VALUES (p_project_id, 'manual') ON CONFLICT DO NOTHING;
  END IF;

  UPDATE public.projects SET status = p_status WHERE id = p_project_id;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.set_project_status (uuid, public.project_status)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.set_project_status (uuid, public.project_status) TO authenticated;

--------------------------------------------------------------------------------
-- project_create: write the rows a usable project needs
--
-- The one place a project is seeded. It reads no caller identity and checks no authority, and only the owner can execute it. Its callers are public.create_project and public.set_up_account (524-account-rpcs.sql), which check the caller's authority first, and the first-project step of the deployment bootstrap (`infra/scripts/bootstrap-project.sql`), which runs as the owner with no signed-in user.
--
-- It writes up to three rows, and leaves a row that already exists exactly as it is:
--   1. the public.projects row with the given id, account, name, default locale, locale subset and `open_for_voters`; `status` takes its default.
--   2. the project's public.app_settings row, holding only `contestantApp.servedEntityTypes`, which is the deployment's `default_served_entity_types`.
--   3. with a subdomain, the public.project_domains row `<label>.<tenant zone>`, a primary subdomain host. It is skipped only when that host already belongs to this project; a host that belongs to another project raises 23505. With no tenant zone set the insert is still made, with the bare label, so that the table's trigger refuses it with OV103.
--
-- It refuses a NULL id, a NULL account and a blank name with 22023 before it writes. Every other refusal is the tables' own: 23503 for an account that does not exist, 23514 for a locale list public.projects refuses, and OV101, OV102 and OV103 from the trigger of public.project_domains. A raise at any point leaves nothing behind, because the call is one statement to its caller.
--
-- A NULL `p_locales` stores no subset, a NULL `p_open_for_voters` is false and a NULL `p_subdomain` writes no host.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.project_create (
  p_project_id uuid,
  p_account_id uuid,
  p_name text,
  p_default_locale text,
  p_locales text[],
  p_open_for_voters boolean,
  p_subdomain text
) RETURNS uuid LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_zone text;
  v_served jsonb;
  v_host text;
BEGIN
  IF p_project_id IS NULL OR p_account_id IS NULL OR NULLIF(btrim(p_name), '') IS NULL THEN
    RAISE EXCEPTION 'project_create: p_project_id, p_account_id and a non-blank p_name must each be stated'
      USING ERRCODE = '22023';
  END IF;

  SELECT s.tenant_zone, s.default_served_entity_types INTO v_zone, v_served FROM private.deployment_settings s;

  INSERT INTO public.projects (id, account_id, name, default_locale, locales, open_for_voters)
  VALUES (p_project_id, p_account_id, p_name, p_default_locale, p_locales, COALESCE(p_open_for_voters, false))
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.app_settings (project_id, settings)
  VALUES (
    p_project_id,
    jsonb_build_object('contestantApp', jsonb_build_object('servedEntityTypes', v_served))
  )
  ON CONFLICT (project_id) DO NOTHING;

  IF p_subdomain IS NOT NULL THEN
    v_host := CASE WHEN v_zone IS NULL THEN p_subdomain ELSE p_subdomain || '.' || v_zone END;

    IF NOT EXISTS (
      SELECT 1 FROM public.project_domains d WHERE d.host = v_host AND d.project_id = p_project_id
    ) THEN
      INSERT INTO public.project_domains (host, project_id, kind, is_primary)
      VALUES (v_host, p_project_id, 'subdomain', true);
    END IF;
  END IF;

  RETURN p_project_id;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.project_create (uuid, uuid, text, text, text[], boolean, text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- create_project: create a usable project in an account
--
-- SECURITY DEFINER because the seeding reads private.deployment_settings and calls private.project_create, which only the owner can execute. What it checks is the caller's own grants: the caller must hold `account.manage_projects` on the account, which an account admin and a global admin do and a project admin does not; any other caller is refused with 42501. Authority is asked before existence, so an account that does not exist is reported, with P0002, only to a caller whose authority reaches every account.
--
-- It writes nothing itself. One call of private.project_create with a new id writes the project, its settings and, with a subdomain, its primary host; that function's refusals pass through unchanged. The project is created closed to voters, whatever the caller holds: its admin opens it through `open_for_voters`.
--
-- Returns the new project's id.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_project (
  p_account_id uuid,
  p_name text,
  p_default_locale text,
  p_locales text[] DEFAULT NULL,
  p_subdomain text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_account_permission('create_project', p_account_id, 'account.manage_projects');

  IF NOT EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = p_account_id) THEN
    RAISE EXCEPTION 'create_project: the account does not exist'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN private.project_create(
    gen_random_uuid(), p_account_id, p_name, p_default_locale, p_locales, false, p_subdomain
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.create_project (uuid, text, text, text[], text)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.create_project (uuid, text, text, text[], text) TO authenticated;

--------------------------------------------------------------------------------
-- admin_project_host RPC: the host a project's own apps are served at, for one of its administrators
--
-- The Admin App is served on the deployment's central host and links to a project's Contestant App, which its own host alone serves. Answers public.project_primary_host for a caller who holds `project.read_entities` on the project, which its admins and editors, its account's admins and a global admin do. NULL for every other caller, an entity editor included, and where that function answers NULL: an unverified primary host, a project with none and an archived project.
--
-- SECURITY DEFINER because row-level security shows a project's domains to its project admins alone, not to its editors. `authenticated` alone holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_project_host (p_project_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT public.project_primary_host(p_project_id)
  WHERE public.user_can('project', p_project_id, 'project.read_entities');
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_project_host (uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.admin_project_host (uuid) TO authenticated;
