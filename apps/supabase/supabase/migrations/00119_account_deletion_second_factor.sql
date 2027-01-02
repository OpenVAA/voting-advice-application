--------------------------------------------------------------------------------
-- A contestant who owes the second factor does not delete the account
--
-- WHAT IT CHANGES. delete_own_account refuses, with 42501, a session that owes a second factor a project of the caller asks of its contestants.
--------------------------------------------------------------------------------
--------------------------------------------------------------------------------
-- public.delete_own_account: a contestant deletes their own sign-in account
--
-- Deletes the caller's account with everything that hangs on it: their grants, their stored identifiers, their terms acceptances, and the invitations that name their address. The entities they edited stay, with their answers: those belong to the project, and its administrator deletes them.
--
-- Refused with 42501 for an anonymous caller and for a caller who holds a grant wider than one entity: an administrator's account is removed by another administrator, so a project is not left without one by accident. Refused with 42501 as well while the caller's session owes a second factor that a project of theirs asks of its contestants (private.contestant_second_factor_owed).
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

  IF EXISTS (SELECT 1 FROM public.grants g WHERE g.user_id = v_user AND g.scope <> 'entity') THEN
    RAISE EXCEPTION 'delete_own_account: an administrator''s account is not deleted by its holder' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.grants g
    WHERE g.user_id = v_user
      AND private.contestant_second_factor_owed(private.entity_project_id(g.target_type, g.target_id))
  ) THEN
    RAISE EXCEPTION 'delete_own_account: the session owes a second factor' USING ERRCODE = '42501';
  END IF;

  SELECT lower(u.email) INTO v_email FROM auth.users u WHERE u.id = v_user;

  DELETE FROM public.invitations i
  WHERE i.claimed_by = v_user
    OR (v_email IS NOT NULL AND v_email IN (i.email, i.pending_email));

  DELETE FROM private.account_invitations i WHERE i.email = v_email;

  DELETE FROM auth.users u WHERE u.id = v_user;
END;
$$;
