-- Retention periods: read, or set, how long a deployment keeps feedback, invitations, unused sign-in accounts, audit log rows and mailings
--
-- Reads the five `retention_*_days` periods of private.deployment_settings, or sets them, and prints how many rows the daily clean-up (private.run_retention) would remove under the periods the run ends with. A period that is not set keeps its store without limit. The clean-up itself is not run: it deletes at its next daily run.
--
-- Run:
--   psql -X -f infra/scripts/retention.sql
--
-- Run it by itself. Included from another script with `\i`, a failure ends this script only, and the status is the including script's.
--
-- Two rules for whoever runs it:
--   1. The connection comes from the libpq variables PGHOST, PGPORT, PGUSER, PGDATABASE and PGPASSWORD, and is a direct or session-pooler connection as `postgres`, the owner of private.deployment_settings.
--   2. No value is ever given with `-v` or in a connection URL argument. The script reads the environment itself and discards a psql variable set from outside.
--
-- Environment, all optional. A value is used with the white space around it removed; one that is empty counts as not given and leaves the stored period as it is.
--   RETENTION_FEEDBACK_DAYS:        days a feedback row is kept, a whole number of at least 1, or `none` to keep it without limit.
--   RETENTION_INVITATION_DAYS:      days an invitation is kept after its claim or expiry, at least 1, or `none`.
--   RETENTION_UNUSED_ACCOUNT_DAYS:  days a sign-in account with no access is kept after its last sign-in, at least 7, or `none`.
--   RETENTION_AUDIT_LOG_DAYS:       days a row of the administrators' audit log is kept, at least 1, or `none`.
--   RETENTION_MAILING_DAYS:         days a sent or stopped mailing is kept with its recipient rows, at least 1, or `none`.
--
-- Exit status, which is psql's own:
--   0:  the periods are printed, and a set is stored and read back
--   2:  the connection was refused or lost
--   3:  a finding, reported in an error whose message begins `retention:`: a value is neither a whole number in its range nor `none`, or the settings row does not exist
--
-- Output, one `name=value` line each: `feedback_days`, `invitation_days`, `unused_account_days`, `audit_log_days` and `mailing_days` (a number, or `none`), then `feedback_due`, `invitations_due`, `unused_accounts_due`, `audit_rows_due` and `mailings_due`, the rows older than the period today. An account is counted by the clean-up's own rule, private.user_is_left_over: it holds no grant and no open invitation names its address. What a project's own deletion date removes is not counted.
\set ON_ERROR_STOP on
\set QUIET on
\pset format unaligned
\pset tuples_only on

-- A statement that fails is logged with its text. This keeps its bound parameters out of that log entry whatever the server's default is.
SET log_parameter_max_length_on_error = 0;

-- Each value is read into a psql variable of the script's own. The variable is set to the empty value first, so one given from outside is never used, and `\getenv` leaves it empty when the environment does not define the name.
\set feedback ''
\getenv feedback RETENTION_FEEDBACK_DAYS
\set invitation ''
\getenv invitation RETENTION_INVITATION_DAYS
\set unused_account ''
\getenv unused_account RETENTION_UNUSED_ACCOUNT_DAYS
\set audit_log ''
\getenv audit_log RETENTION_AUDIT_LOG_DAYS
\set mailing ''
\getenv mailing RETENTION_MAILING_DAYS

SELECT
  btrim(:'feedback') !~ '^(|none|[1-9][0-9]{0,4})$' AS feedback_malformed,
  btrim(:'invitation') !~ '^(|none|[1-9][0-9]{0,4})$' AS invitation_malformed,
  btrim(:'unused_account') !~ '^(|none|[7-9]|[1-9][0-9]{1,4})$' AS unused_account_malformed,
  btrim(:'audit_log') !~ '^(|none|[1-9][0-9]{0,4})$' AS audit_log_malformed,
  btrim(:'mailing') !~ '^(|none|[1-9][0-9]{0,4})$' AS mailing_malformed,
  NOT EXISTS (SELECT 1 FROM private.deployment_settings) AS row_missing
\gset

\if :feedback_malformed
  DO $$ BEGIN RAISE EXCEPTION 'retention: RETENTION_FEEDBACK_DAYS must be a whole number of at least 1, or none'; END $$;
\endif
\if :invitation_malformed
  DO $$ BEGIN RAISE EXCEPTION 'retention: RETENTION_INVITATION_DAYS must be a whole number of at least 1, or none'; END $$;
\endif
\if :unused_account_malformed
  DO $$ BEGIN RAISE EXCEPTION 'retention: RETENTION_UNUSED_ACCOUNT_DAYS must be a whole number of at least 7, or none'; END $$;
\endif
\if :audit_log_malformed
  DO $$ BEGIN RAISE EXCEPTION 'retention: RETENTION_AUDIT_LOG_DAYS must be a whole number of at least 1, or none'; END $$;
\endif
\if :mailing_malformed
  DO $$ BEGIN RAISE EXCEPTION 'retention: RETENTION_MAILING_DAYS must be a whole number of at least 1, or none'; END $$;
\endif
\if :row_missing
  DO $$ BEGIN RAISE EXCEPTION 'retention: private.deployment_settings holds no row'; END $$;
\endif

UPDATE private.deployment_settings
SET
  retention_feedback_days = CASE btrim(:'feedback')
    WHEN '' THEN retention_feedback_days
    WHEN 'none' THEN NULL
    ELSE btrim(:'feedback')::integer
  END,
  retention_invitation_days = CASE btrim(:'invitation')
    WHEN '' THEN retention_invitation_days
    WHEN 'none' THEN NULL
    ELSE btrim(:'invitation')::integer
  END,
  retention_unused_account_days = CASE btrim(:'unused_account')
    WHEN '' THEN retention_unused_account_days
    WHEN 'none' THEN NULL
    ELSE btrim(:'unused_account')::integer
  END,
  retention_audit_log_days = CASE btrim(:'audit_log')
    WHEN '' THEN retention_audit_log_days
    WHEN 'none' THEN NULL
    ELSE btrim(:'audit_log')::integer
  END,
  retention_mailing_days = CASE btrim(:'mailing')
    WHEN '' THEN retention_mailing_days
    WHEN 'none' THEN NULL
    ELSE btrim(:'mailing')::integer
  END;

SELECT
  'feedback_days=' || COALESCE(s.retention_feedback_days::text, 'none') || E'\n' ||
  'invitation_days=' || COALESCE(s.retention_invitation_days::text, 'none') || E'\n' ||
  'unused_account_days=' || COALESCE(s.retention_unused_account_days::text, 'none') || E'\n' ||
  'audit_log_days=' || COALESCE(s.retention_audit_log_days::text, 'none') || E'\n' ||
  'mailing_days=' || COALESCE(s.retention_mailing_days::text, 'none') || E'\n' ||
  'feedback_due=' || (
    SELECT count(*) FROM public.feedback f
    WHERE s.retention_feedback_days IS NOT NULL AND f.created_at < now() - make_interval(days => s.retention_feedback_days)
  ) || E'\n' ||
  'invitations_due=' || (
    SELECT count(*) FROM public.invitations i
    WHERE s.retention_invitation_days IS NOT NULL
      AND COALESCE(i.claimed_at, i.expires_at) < now() - make_interval(days => s.retention_invitation_days)
  ) || E'\n' ||
  'unused_accounts_due=' || (
    SELECT count(*) FROM auth.users u
    WHERE s.retention_unused_account_days IS NOT NULL
      AND COALESCE(u.last_sign_in_at, u.created_at) < now() - make_interval(days => s.retention_unused_account_days)
      AND private.user_is_left_over(u.id, u.email)
  ) || E'\n' ||
  'audit_rows_due=' || (
    SELECT count(*) FROM public.admin_audit_log l
    WHERE s.retention_audit_log_days IS NOT NULL AND l.created_at < now() - make_interval(days => s.retention_audit_log_days)
  ) || E'\n' ||
  'mailings_due=' || (
    SELECT count(*) FROM private.mailings m
    WHERE s.retention_mailing_days IS NOT NULL
      AND m.status IN ('sent', 'stopped')
      AND COALESCE(m.finished_at, m.updated_at) < now() - make_interval(days => s.retention_mailing_days)
  )
FROM private.deployment_settings s;
