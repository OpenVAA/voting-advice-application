-- Tenancy RPC functions: how an account admin or a global admin manages projects
--
-- Functions:
-- - set_project_status() - change a project's lifecycle status
--------------------------------------------------------------------------------
-- set_project_status: change a project's lifecycle status
--
-- The only writer of public.projects.status for an API role: the column is outside every column grant, which is why the function is SECURITY DEFINER. It writes that column and nothing else, so `open_for_voters` keeps whatever the project's admin last chose. Every transition is allowed, `archived` back to `active` included.
--
-- The caller must hold `account.manage_projects` on the project's account, which an account admin and a global admin do and a project admin does not; any other caller is refused with 42501. Authority is asked before existence: a project that does not exist is reported, with P0002, only to a caller who holds the permission at global scope, and refused with 42501 to everyone else, so the function tells no one which project ids exist. A NULL argument is refused with 22023.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_project_status (p_project_id uuid, p_status public.project_status) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_account_id uuid;
BEGIN
  IF p_project_id IS NULL OR p_status IS NULL THEN
    RAISE EXCEPTION 'set_project_status: p_project_id and p_status must each be stated'
      USING ERRCODE = '22023';
  END IF;

  v_account_id := private.project_account_id(p_project_id);

  -- user_can denies a NULL target at account scope for every caller, so a missing project is asked at global scope.
  IF v_account_id IS NULL THEN
    IF COALESCE(public.user_can('global', NULL, 'account.manage_projects'), false) THEN
      RAISE EXCEPTION 'set_project_status: the project does not exist'
        USING ERRCODE = 'P0002';
    END IF;

    RAISE EXCEPTION 'set_project_status: the caller does not hold account.manage_projects on the project''s account'
      USING ERRCODE = '42501';
  END IF;

  IF NOT COALESCE(public.user_can('account', v_account_id, 'account.manage_projects'), false) THEN
    RAISE EXCEPTION 'set_project_status: the caller does not hold account.manage_projects on the project''s account'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.projects SET status = p_status WHERE id = p_project_id;
END;
$$;

-- Default privileges make a new `public` function executable by every API role, so the right is taken from anon and stated for authenticated.
REVOKE
EXECUTE ON FUNCTION public.set_project_status (uuid, public.project_status)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.set_project_status (uuid, public.project_status) TO authenticated;
