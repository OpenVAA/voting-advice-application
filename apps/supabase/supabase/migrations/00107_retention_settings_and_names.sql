-- Retention: the periods beside the other deployment settings, one rule for a left-over account, and names after the setting
--
-- WHAT IT CHANGES. The five retention periods move from private.retention_settings to private.deployment_settings as `retention_feedback_days`, `retention_invitation_days`, `retention_unused_account_days`, `retention_audit_log_days` and `retention_mailing_days`, with their values, and the old table is dropped. private.retention_run becomes private.run_retention and private.retention_close_projects becomes private.delete_contestant_data_due, whose answer the clean-up gives under `contestant_data`. A project's deletion date removes only its entity-scope invitations, so an invitation to administer it stays. The job openvaa-retention becomes openvaa-run-retention, and the job openvaa-purge-support-tickets is removed, since the clean-up purges the tickets.
--
-- WHAT IT ADDS. private.contestant_data_date_reached, the one test of a project's deletion date; private.project_contestant_app_closed answers true once it is reached, so no contestant is invited or registered into a project whose contestants are deleted each night. private.user_is_left_over, the one rule for deleting a sign-in account, asked by private.remove_left_over_users and by both deletes of the clean-up: an account that an open invitation or an account invitation names is kept by all three.
--
-- WHAT IT LEAVES. public.run_retention and public.delete_own_account, their arguments and who may call them. The times of the jobs. Every stored row.
--------------------------------------------------------------------------------
ALTER TABLE private.deployment_settings
ADD COLUMN retention_feedback_days integer CONSTRAINT deployment_settings_retention_feedback_days_check CHECK (retention_feedback_days > 0),
ADD COLUMN retention_invitation_days integer CONSTRAINT deployment_settings_retention_invitation_days_check CHECK (retention_invitation_days > 0),
ADD COLUMN retention_unused_account_days integer CONSTRAINT deployment_settings_retention_unused_account_days_check CHECK (retention_unused_account_days >= 7),
ADD COLUMN retention_audit_log_days integer CONSTRAINT deployment_settings_retention_audit_log_days_check CHECK (retention_audit_log_days > 0),
ADD COLUMN retention_mailing_days integer CONSTRAINT deployment_settings_retention_mailing_days_check CHECK (retention_mailing_days > 0);

UPDATE private.deployment_settings d
SET
  retention_feedback_days = r.feedback_days,
  retention_invitation_days = r.invitation_days,
  retention_unused_account_days = r.unused_account_days,
  retention_audit_log_days = r.audit_log_days,
  retention_mailing_days = r.mailing_days
FROM
  private.retention_settings r;

CREATE OR REPLACE FUNCTION private.user_is_left_over (p_user_id uuid, p_email text) RETURNS boolean LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
BEGIN
  RETURN NOT EXISTS (SELECT 1 FROM public.grants g WHERE g.user_id = p_user_id)
    AND NOT EXISTS (
      SELECT 1
      FROM public.invitations i
      WHERE private.invitation_is_open(i)
        AND lower(p_email) IN (i.email, i.pending_email)
    )
    AND NOT EXISTS (SELECT 1 FROM private.account_invitations i WHERE i.email = lower(p_email));
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.user_is_left_over (uuid, text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION private.remove_left_over_users () RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_count integer;
BEGIN
  -- A grant being written to one of these users holds a key lock on the row: wait for it, so that the statements below see the grant.
  PERFORM 1
  FROM auth.users u
  JOIN private.user_removals r ON r.user_id = u.id
  WHERE r.noted_at <= now() - interval '30 days'
  ORDER BY u.id
  FOR UPDATE OF u;

  DELETE FROM private.user_removals r
  WHERE EXISTS (SELECT 1 FROM public.grants g WHERE g.user_id = r.user_id);

  DELETE FROM auth.users u
  USING private.user_removals r
  WHERE r.user_id = u.id
    AND r.noted_at <= now() - interval '30 days'
    AND private.user_is_left_over(u.id, u.email);
  GET DIAGNOSTICS v_count = ROW_COUNT;

  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION private.contestant_data_date_reached (p_settings jsonb) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(
    p_settings #>> '{privacy,deleteContestantDataOn}' ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
      AND p_settings #>> '{privacy,deleteContestantDataOn}' <= to_char(current_date, 'YYYY-MM-DD'),
    false
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.contestant_data_date_reached (jsonb)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION private.project_contestant_app_closed (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT COALESCE(
        (SELECT s.settings #> '{access,contestantApp}' = 'false'::jsonb
                OR private.contestant_data_date_reached(s.settings)
           FROM public.app_settings s
          WHERE s.project_id = p.id),
        false
      )
      FROM public.projects p
      WHERE p.id = p_project_id
        AND p.status = 'active'
        AND NOT private.contestant_time_over(p.id)
    ),
    true
  );
$$;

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

REVOKE
EXECUTE ON FUNCTION private.run_retention ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION public.run_retention () RETURNS jsonb LANGUAGE sql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT private.run_retention();
$$;

DROP FUNCTION private.retention_run ();

DROP FUNCTION private.retention_close_projects ();

DROP TABLE private.retention_settings;

-- A job that is not scheduled here is left out of the unschedule, which fails on a name it does not find.
SELECT
  cron.unschedule (j.jobname)
FROM
  cron.job j
WHERE
  j.jobname IN (
    'openvaa-retention',
    'openvaa-purge-support-tickets'
  );

SELECT
  cron.schedule (
    'openvaa-run-retention',
    '17 3 * * *',
    'SELECT private.run_retention()'
  );
