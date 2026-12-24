--------------------------------------------------------------------------------
-- The host a project's own links use
--
-- WHAT IT ADDS. public.project_primary_host(p_project_id uuid) answers the project's primary host when it is verified and the project is not archived, and NULL for an unverified primary, a project with no host, an archived project, an unknown project and a NULL argument; a suspended project's host is answered, as public.project_for_host resolves it. It runs with its caller's rights, and EXECUTE is the service role's alone: the Edge Functions' service-role clients build a project's mailed links on this host in a multi-project deployment.
--
-- WHAT IT LEAVES. public.project_domains, its triggers, policies and grants; public.project_for_host; every other function.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.project_primary_host (p_project_id uuid) RETURNS text LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT d.host
  FROM public.project_domains d
  JOIN public.projects p ON p.id = d.project_id
  WHERE d.project_id = p_project_id
    AND d.is_primary
    AND d.verified_at IS NOT NULL
    AND p.status <> 'archived';
$$;

-- service_role only: Supabase's default privileges grant EXECUTE on every new public function to anon and authenticated, so the REVOKE names them as well as PUBLIC. 97-project-primary-host.test.sql asserts the refusals.
REVOKE
EXECUTE ON FUNCTION public.project_primary_host (uuid)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.project_primary_host (uuid) TO service_role;
