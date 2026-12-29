-- Retention and account deletion
--
-- Defines:
-- - private.retention_settings: how long a deployment keeps what the application stores without an end of its own
-- - private.retention_close_projects(): what a project's own deletion date removes
-- - private.retention_run(): the clean-up, run once a day by pg_cron where the extension is available
-- - public.run_retention(): the same clean-up for the service role, for a deployment that schedules it from outside
-- - public.delete_own_account(): a contestant deletes their own sign-in account
--
-- Depends on:
-- - 102-entities.sql (the four entity tables)
-- - 106-app-settings.sql (public.app_settings)
-- - 107-feedback.sql (public.feedback)
-- - 110-admin-audit-log.sql (public.admin_audit_log)
-- - 300-auth-tables.sql (public.grants)
-- - 305-invitations.sql (public.invitations), 310-account-invitations.sql (private.account_invitations)
-- - 400-storage.sql (private.upload_slots)
-- - 506-invitation-rpcs.sql (private.access_throttle)
-- - 513-support-ticket-rpcs.sql (private.purge_support_tickets)
-- - 521-admin-mailing-rpcs.sql (private.mailings)
--
-- The file sorts after 301-auth-functions.sql, so the blanket EXECUTE grant on the `private` schema there does not reach a private function defined here: each function's REVOKE names the roles it is taken from.
--------------------------------------------------------------------------------
-- private.retention_settings: the periods a deployment sets
--
-- A single row. Each column is a number of days, and NULL keeps the store without limit, which is how every one ships: a deployment's operator decides each period and writes it with the bootstrap script or by hand.
--
-- `feedback_days` counts from a feedback row's `created_at`. `invitation_days` counts from an invitation's claim, or from its expiry when it was never claimed; an open invitation that does not expire is kept. `unused_account_days` counts from the last sign-in (or the creation) of a sign-in account that holds no grant and whose address no open invitation names, and is at least 7, so an account in the middle of registering is not taken.
--
-- `audit_log_days` counts from an audit row's `created_at`. `mailing_days` counts from the end of a mailing that was sent or stopped, and takes its recipient rows with it; a draft and a mailing still being sent are kept.
--
-- Support tickets (180 days after resolution, 113-support-tickets.sql), throttle rows (two days after their window began) and expired upload slots (a day after expiry) have fixed periods and no column here.
--
-- Only the owner reads or writes it.
--------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.retention_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  feedback_days integer CHECK (feedback_days > 0),
  invitation_days integer CHECK (invitation_days > 0),
  unused_account_days integer CHECK (unused_account_days >= 7),
  audit_log_days integer CHECK (audit_log_days > 0),
  mailing_days integer CHECK (mailing_days > 0)
);

INSERT INTO
  private.retention_settings (singleton)
VALUES
  (true)
ON CONFLICT DO NOTHING;

ALTER TABLE private.retention_settings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON private.retention_settings
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- private.retention_close_projects: what a project's own deletion date removes
--
-- A project states the date in its settings, at `privacy.deleteContestantDataOn` (`YYYY-MM-DD`). From that day on, each run removes from the project: its invitations, its feedback, its mailings, every entity-scope grant on its candidates, organizations, factions and alliances, and each sign-in account that held such a grant and is left with none. The entities stay, with their answers: a publisher who wants those gone deletes the project. A value that is not a date is ignored.
--
-- Answers the number of invitations, feedback rows, mailings, grants and accounts it removed.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.retention_close_projects () RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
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
  WHERE a.settings #>> '{privacy,deleteContestantDataOn}' ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
    AND a.settings #>> '{privacy,deleteContestantDataOn}' <= to_char(current_date, 'YYYY-MM-DD');

  DELETE FROM public.invitations i WHERE i.project_id = ANY (v_projects);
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
    AND NOT EXISTS (SELECT 1 FROM public.grants g WHERE g.user_id = u.id);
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
EXECUTE ON FUNCTION private.retention_close_projects ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- private.retention_run: delete what is past its period
--
-- Answers how many rows of each store it removed, as a JSON object; `closed_projects` is the answer of private.retention_close_projects, which it runs first. Deleting a sign-in account takes its grants, identifiers and terms acceptances with it through their foreign keys. An upload slot's row is removed only when no stored object is at its path, so the limit of a stored file stays known.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.retention_run () RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_set private.retention_settings;
  v_tickets integer;
  v_throttle integer;
  v_slots integer;
  v_feedback integer := 0;
  v_invitations integer := 0;
  v_accounts integer := 0;
  v_audit integer := 0;
  v_mailings integer := 0;
  v_closed jsonb;
BEGIN
  SELECT * INTO v_set FROM private.retention_settings;

  v_closed := private.retention_close_projects();

  v_tickets := private.purge_support_tickets();

  DELETE FROM private.access_throttle t
  WHERE t.window_start < now() - interval '2 days';
  GET DIAGNOSTICS v_throttle = ROW_COUNT;

  DELETE FROM private.upload_slots s
  WHERE s.expires_at < now() - interval '1 day'
    AND NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.name = s.path);
  GET DIAGNOSTICS v_slots = ROW_COUNT;

  IF v_set.feedback_days IS NOT NULL THEN
    DELETE FROM public.feedback f
    WHERE f.created_at < now() - make_interval(days => v_set.feedback_days);
    GET DIAGNOSTICS v_feedback = ROW_COUNT;
  END IF;

  IF v_set.invitation_days IS NOT NULL THEN
    DELETE FROM public.invitations i
    WHERE COALESCE(i.claimed_at, i.expires_at) < now() - make_interval(days => v_set.invitation_days);
    GET DIAGNOSTICS v_invitations = ROW_COUNT;
  END IF;

  IF v_set.unused_account_days IS NOT NULL THEN
    DELETE FROM auth.users u
    WHERE COALESCE(u.last_sign_in_at, u.created_at) < now() - make_interval(days => v_set.unused_account_days)
      AND NOT EXISTS (SELECT 1 FROM public.grants g WHERE g.user_id = u.id)
      AND NOT EXISTS (
        SELECT 1
        FROM public.invitations i
        WHERE i.claimed_at IS NULL
          AND (i.expires_at IS NULL OR i.expires_at > now())
          AND lower(u.email) IN (i.email, i.pending_email)
      )
      AND NOT EXISTS (SELECT 1 FROM private.account_invitations i WHERE i.email = lower(u.email));
    GET DIAGNOSTICS v_accounts = ROW_COUNT;
  END IF;

  IF v_set.audit_log_days IS NOT NULL THEN
    DELETE FROM public.admin_audit_log l
    WHERE l.created_at < now() - make_interval(days => v_set.audit_log_days);
    GET DIAGNOSTICS v_audit = ROW_COUNT;
  END IF;

  IF v_set.mailing_days IS NOT NULL THEN
    DELETE FROM private.mailings m
    WHERE m.status IN ('sent', 'stopped')
      AND COALESCE(m.finished_at, m.updated_at) < now() - make_interval(days => v_set.mailing_days);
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
    'closed_projects', v_closed
  );
END;
$$;

--------------------------------------------------------------------------------
-- public.run_retention: the clean-up, for the service role
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.run_retention () RETURNS jsonb LANGUAGE sql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT private.retention_run();
$$;

--------------------------------------------------------------------------------
-- public.delete_own_account: a contestant deletes their own sign-in account
--
-- Deletes the caller's account with everything that hangs on it: their grants, their stored identifiers, their terms acceptances, and the invitations that name their address. The entities they edited stay, with their answers: those belong to the project, and its administrator deletes them.
--
-- Refused with 42501 for an anonymous caller and for a caller who holds a grant wider than one entity: an administrator's account is removed by another administrator, so a project is not left without one by accident.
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

  SELECT lower(u.email) INTO v_email FROM auth.users u WHERE u.id = v_user;

  DELETE FROM public.invitations i
  WHERE i.claimed_by = v_user
    OR (v_email IS NOT NULL AND v_email IN (i.email, i.pending_email));

  DELETE FROM private.account_invitations i WHERE i.email = v_email;

  DELETE FROM auth.users u WHERE u.id = v_user;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.retention_run (),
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

--------------------------------------------------------------------------------
-- The daily run
--
-- Scheduled with pg_cron at 03:17 UTC. A database where the extension cannot be created keeps no schedule, and its operator calls public.run_retention from outside.
--------------------------------------------------------------------------------
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;
  PERFORM cron.schedule('openvaa-retention', '17 3 * * *', 'SELECT private.retention_run()');
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron is not available here (%); public.run_retention is not scheduled', SQLERRM;
END;
$$;
