--------------------------------------------------------------------------------
-- An expired feedback rate-limit row is deleted on a schedule, whether or not more feedback arrives
--
-- WHAT IT ADDS. The pg_cron extension; private.purge_expired_feedback_rate_limits, which deletes every row of private.feedback_rate_limits whose five-minute window has passed, skipping rows a concurrent insert holds, and returns how many it deleted, executable by its owner alone; and the pg_cron job purge-expired-feedback-rate-limits, which runs it every five minutes. A client address is therefore kept at most about ten minutes after the start of its last window.
--
-- WHAT IT LEAVES. The table and its privileges, public.check_feedback_rate_limit and its trigger, including the trigger's own delete of other addresses' expired rows, and the limit of five feedback inserts per five minutes per client address.
--------------------------------------------------------------------------------

CREATE EXTENSION IF NOT EXISTS pg_cron
WITH
  SCHEMA pg_catalog;

CREATE OR REPLACE FUNCTION private.purge_expired_feedback_rate_limits () RETURNS integer LANGUAGE sql SECURITY INVOKER
SET
  search_path = '' AS $$
  WITH purged AS (
    DELETE FROM private.feedback_rate_limits r
    WHERE r.ip_address IN (
      SELECT x.ip_address
      FROM private.feedback_rate_limits x
      WHERE x.window_start + interval '5 minutes' <= now()
      FOR UPDATE SKIP LOCKED
    )
    RETURNING 1
  )
  SELECT count(*)::integer FROM purged;
$$;

REVOKE
EXECUTE ON FUNCTION private.purge_expired_feedback_rate_limits ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

SELECT
  cron.schedule (
    'purge-expired-feedback-rate-limits',
    '*/5 * * * *',
    'SELECT private.purge_expired_feedback_rate_limits()'
  );
