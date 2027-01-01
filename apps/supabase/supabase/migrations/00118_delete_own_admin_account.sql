-- delete_own_account: an administrator may delete their own account too, unless they are the last administrator of something.
--
-- WHAT IT CHANGES. The function refused every caller with a grant wider than one entity. It now refuses only the only `admin` of the deployment, of an account, or of a project whose account has no admin either.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_own_account () RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_email text;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'delete_own_account: there is no signed-in user' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.grants g
    WHERE g.user_id = v_user
      AND g.scope <> 'entity'
      AND g.role = 'admin'
      AND NOT EXISTS (
        SELECT 1
        FROM public.grants o
        WHERE o.user_id <> v_user
          AND o.role = 'admin'
          AND (
            (o.scope = g.scope AND o.target_id IS NOT DISTINCT FROM g.target_id)
            OR (
              g.scope = 'project'
              AND o.scope = 'account'
              AND o.target_id = (SELECT p.account_id FROM public.projects p WHERE p.id = g.target_id)
            )
          )
      )
  ) THEN
    RAISE EXCEPTION 'delete_own_account: the last administrator''s account is not deleted' USING ERRCODE = '42501';
  END IF;

  SELECT lower(u.email) INTO v_email FROM auth.users u WHERE u.id = v_user;

  DELETE FROM public.invitations i
  WHERE i.claimed_by = v_user
    OR (v_email IS NOT NULL AND v_email IN (i.email, i.pending_email));

  DELETE FROM private.account_invitations i WHERE i.email = v_email;

  DELETE FROM auth.users u WHERE u.id = v_user;
END;
$$;
