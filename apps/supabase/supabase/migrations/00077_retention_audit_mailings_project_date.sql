-- Retention of the audit log and of mailings, and a project's own deletion date
--
-- WHAT IT ADDS. Two periods in private.retention_settings, `audit_log_days` and `mailing_days`, both unset; private.retention_close_projects, which from the date a project states at `privacy.deleteContestantDataOn` of its settings removes the project's invitations, feedback, mailings, the entity-scope grants on its entities and the sign-in accounts left with no grant. private.retention_run applies all three.
--
-- WHAT IT LEAVES. Every stored row until a deployment sets a period or a project states a date. Entities and their answers are never removed by it.
--------------------------------------------------------------------------------
ALTER TABLE private.retention_settings
ADD COLUMN IF NOT EXISTS audit_log_days integer CHECK (audit_log_days > 0),
ADD COLUMN IF NOT EXISTS mailing_days integer CHECK (mailing_days > 0);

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
      );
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
