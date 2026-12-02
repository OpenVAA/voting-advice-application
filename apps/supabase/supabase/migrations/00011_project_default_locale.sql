--------------------------------------------------------------------------------
-- The project's default locale, readable by the frontend
--
-- WHAT IT ADDS. public.project_default_locale(uuid), a STABLE SECURITY DEFINER SQL function with an empty search_path that answers the `default_locale` column of one project, NULL for a project that does not exist, whether or not the project is open to voters. EXECUTE is granted to anon and authenticated.
--
-- WHAT IT LEAVES. Every table, policy and other function. public.projects stays unreadable to anon: this function reaches one column of one row.
--------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.project_default_locale (p_project_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT p.default_locale FROM public.projects p WHERE p.id = p_project_id;
$$;

GRANT
EXECUTE ON FUNCTION public.project_default_locale (uuid) TO anon,
authenticated;
