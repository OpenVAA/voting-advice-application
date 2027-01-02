-- Retention and account deletion
--
-- Defines:
-- - private.delete_contestant_data_due(): what a project's own deletion date removes
-- - private.run_retention(): the clean-up, run once a day by the job openvaa-run-retention (600-scheduled-clean-up.sql)
-- - public.run_retention(): the same clean-up for the service role, for a deployment that runs it from outside
-- - public.delete_own_account(): a user deletes their own sign-in account, unless they are the last administrator of something
--
-- Depends on:
-- - 102-entities.sql (the four entity tables)
-- - 106-app-settings.sql (public.app_settings)
-- - 107-feedback.sql (public.feedback)
-- - 109-deployment-settings.sql (the `retention_*_days` periods of private.deployment_settings)
-- - 110-admin-audit-log.sql (public.admin_audit_log)
-- - 300-auth-tables.sql (public.grants)
-- - 301-auth-functions.sql (private.contestant_data_date_reached, private.contestant_second_factor_owed, private.entity_project_id, private.second_factor_owed)
-- - 305-invitations.sql (public.invitations), 310-account-invitations.sql (private.account_invitations)
-- - 309-user-removals.sql (private.user_is_left_over)
-- - 400-storage.sql (private.upload_slots)
-- - 506-invitation-rpcs.sql (private.access_throttle)
-- - 513-support-ticket-rpcs.sql (private.purge_support_tickets)
-- - 521-admin-mailing-rpcs.sql (private.mailings)
--
-- The file sorts after 301-auth-functions.sql, so the blanket EXECUTE grant on the `private` schema there does not reach a private function defined here: each function's REVOKE names the roles it is taken from.
--------------------------------------------------------------------------------
-- private.delete_contestant_data_due: what a project's own deletion date removes
--
-- A project states the date in its settings, at `privacy.deleteContestantDataOn` (`YYYY-MM-DD`). From that day on (private.contestant_data_date_reached), each run removes from the project: its entity-scope invitations, its feedback, its mailings, every entity-scope grant on its candidates, organizations, factions and alliances, and each sign-in account that held such a grant and is left over (private.user_is_left_over). The entities stay, with their answers: a publisher who wants those gone deletes the project. An invitation to administer the project stays. A value that is not a date is ignored.
--
-- Answers the number of invitations, feedback rows, mailings, grants and accounts it removed.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.delete_contestant_data_due () RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_projects uuid[];
  v_users uuid[];
  v_invitations integer;
  v_feedback integer;
  v_mailings integer;
  v_grants integer;
  v_accounts integer;
BEGIN
  SELECT COALESCE(array_agg(a.project_id), '{}') INTO v_projects
  FROM public.app_settings a
  WHERE private.contestant_data_date_reached(a.settings);

  DELETE FROM public.invitations i WHERE i.project_id = ANY (v_projects) AND i.scope = 'entity';
  GET DIAGNOSTICS v_invitations = ROW_COUNT;

  DELETE FROM public.feedback f WHERE f.project_id = ANY (v_projects);
  GET DIAGNOSTICS v_feedback = ROW_COUNT;

  DELETE FROM private.mailings m WHERE m.project_id = ANY (v_projects);
  GET DIAGNOSTICS v_mailings = ROW_COUNT;

  WITH
    entities AS (
      SELECT 'candidate'::public.entity_type AS type, e.id FROM public.candidates e WHERE e.project_id = ANY (v_projects)
      UNION ALL
      SELECT 'organization', e.id FROM public.organizations e WHERE e.project_id = ANY (v_projects)
      UNION ALL
      SELECT 'faction', e.id FROM public.factions e WHERE e.project_id = ANY (v_projects)
      UNION ALL
      SELECT 'alliance', e.id FROM public.alliances e WHERE e.project_id = ANY (v_projects)
    ),
    removed AS (
      DELETE FROM public.grants g
      USING entities e
      WHERE g.scope = 'entity' AND g.target_type = e.type AND g.target_id = e.id
      RETURNING g.user_id
    )
  SELECT COALESCE(array_agg(DISTINCT r.user_id), '{}'), count(*) INTO v_users, v_grants FROM removed r;

  DELETE FROM auth.users u
  WHERE u.id = ANY (v_users)
    AND private.user_is_left_over(u.id, u.email);
  GET DIAGNOSTICS v_accounts = ROW_COUNT;

  RETURN jsonb_build_object(
    'invitations', v_invitations,
    'feedback', v_feedback,
    'mailings', v_mailings,
    'grants', v_grants,
    'accounts', v_accounts
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.delete_contestant_data_due ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- private.run_retention: delete what is past its period
--
-- The periods are the `retention_*_days` columns of private.deployment_settings (109-deployment-settings.sql); a period that is NULL removes nothing.
--
-- Answers how many rows of each store it removed, as a JSON object; `contestant_data` is the answer of private.delete_contestant_data_due, which it runs first. Deleting a sign-in account takes its grants, identifiers and terms acceptances with it through their foreign keys. An upload slot's row is removed only when no stored object is at its path, so the limit of a stored file stays known.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.run_retention () RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_set private.deployment_settings;
  v_tickets integer;
  v_throttle integer;
  v_slots integer;
  v_feedback integer := 0;
  v_invitations integer := 0;
  v_accounts integer := 0;
  v_audit integer := 0;
  v_mailings integer := 0;
  v_contestant_data jsonb;
BEGIN
  SELECT * INTO v_set FROM private.deployment_settings;

  v_contestant_data := private.delete_contestant_data_due();

  v_tickets := private.purge_support_tickets();

  DELETE FROM private.access_throttle t
  WHERE t.window_start < now() - interval '2 days';
  GET DIAGNOSTICS v_throttle = ROW_COUNT;

  DELETE FROM private.upload_slots s
  WHERE s.expires_at < now() - interval '1 day'
    AND NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.name = s.path);
  GET DIAGNOSTICS v_slots = ROW_COUNT;

  IF v_set.retention_feedback_days IS NOT NULL THEN
    DELETE FROM public.feedback f
    WHERE f.created_at < now() - make_interval(days => v_set.retention_feedback_days);
    GET DIAGNOSTICS v_feedback = ROW_COUNT;
  END IF;

  IF v_set.retention_invitation_days IS NOT NULL THEN
    DELETE FROM public.invitations i
    WHERE COALESCE(i.claimed_at, i.expires_at) < now() - make_interval(days => v_set.retention_invitation_days);
    GET DIAGNOSTICS v_invitations = ROW_COUNT;
  END IF;

  IF v_set.retention_unused_account_days IS NOT NULL THEN
    DELETE FROM auth.users u
    WHERE COALESCE(u.last_sign_in_at, u.created_at) < now() - make_interval(days => v_set.retention_unused_account_days)
      AND private.user_is_left_over(u.id, u.email);
    GET DIAGNOSTICS v_accounts = ROW_COUNT;
  END IF;

  IF v_set.retention_audit_log_days IS NOT NULL THEN
    DELETE FROM public.admin_audit_log l
    WHERE l.created_at < now() - make_interval(days => v_set.retention_audit_log_days);
    GET DIAGNOSTICS v_audit = ROW_COUNT;
  END IF;

  IF v_set.retention_mailing_days IS NOT NULL THEN
    DELETE FROM private.mailings m
    WHERE m.status IN ('sent', 'stopped')
      AND COALESCE(m.finished_at, m.updated_at) < now() - make_interval(days => v_set.retention_mailing_days);
    GET DIAGNOSTICS v_mailings = ROW_COUNT;
  END IF;

  RETURN jsonb_build_object(
    'support_tickets', v_tickets,
    'throttle_rows', v_throttle,
    'upload_slots', v_slots,
    'feedback', v_feedback,
    'invitations', v_invitations,
    'accounts', v_accounts,
    'audit_rows', v_audit,
    'mailings', v_mailings,
    'contestant_data', v_contestant_data
  );
END;
$$;

--------------------------------------------------------------------------------
-- public.run_retention: the clean-up, for the service role
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.run_retention () RETURNS jsonb LANGUAGE sql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT private.run_retention();
$$;

--------------------------------------------------------------------------------
-- public.delete_own_account: a user deletes their own sign-in account
--
-- Deletes the caller's account with everything that hangs on it: their grants, their stored identifiers, their terms acceptances, and the invitations that name their address. The entities they edited stay, with their answers: those belong to the project, and its administrator deletes them.
--
-- Refused with 42501 for an anonymous caller, and for a caller who is the last administrator of something: the only `admin` of the deployment, of an account, or of a project whose account has no admin either. Another administrator is added first, so that nothing is left without one. An editor's grants never refuse.
--
-- Also refused with 42501 for a caller who holds a grant wider than one entity and whose session owes a second factor (private.second_factor_owed): such a session acts as no administrator. And refused with 42501 while the session owes a second factor that a project of the caller asks of its contestants (private.contestant_second_factor_owed).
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

  IF private.second_factor_owed()
     AND EXISTS (SELECT 1 FROM public.grants g WHERE g.user_id = v_user AND g.scope <> 'entity') THEN
    RAISE EXCEPTION 'delete_own_account: the session owes a second factor' USING ERRCODE = '42501';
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

REVOKE
EXECUTE ON FUNCTION private.run_retention (),
public.run_retention (),
public.delete_own_account ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION public.run_retention () TO service_role;

GRANT
EXECUTE ON FUNCTION public.delete_own_account () TO authenticated;
