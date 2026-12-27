-- The admins of a project and of its account are warned by mail before one of the project's limits is used up.
-- Limit notices: the mails that warn a project's admins before one of its limits is used up
--
-- Once a day the job openvaa-ask-for-limit-notices (600-scheduled-clean-up.sql) asks the `limit-notify` Edge Function about each active project with something to say. The function claims what is due, mails it and records how that went.
--
-- Functions:
-- - private.limit_notices_due() - what a project's admins have not been told yet
-- - private.limit_notice_recipients() - whom to tell
-- - private.ask_for_limit_notices() - the daily job
-- - limit_notice_claim(), limit_notice_sent(), limit_notice_failed() - the Edge Function's calls
--
-- Depends on:
-- - 114-entitlements.sql (private.project_limit, private.limit_used), 305-invitations.sql (private.project_account_id)
-- - 400-storage.sql (private.edge_function_request), 507-admin-contestant-rpcs.sql (private.is_placeholder_email)
CREATE TABLE private.limit_notices (
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  key text NOT NULL,
  -- The limit when the notice was made, so that a changed limit is warned of again.
  max bigint NOT NULL,
  -- How much of the limit was used, one of the steps of private.limit_notices_due.
  percent integer NOT NULL,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  -- NULL while the mail is being sent.
  sent_at timestamptz,
  PRIMARY KEY (project_id, key, max, percent)
);

ALTER TABLE private.limit_notices ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.limit_notices
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- private.limit_notices_due: the limits of a project whose admins have not been told how much of them is used
--
-- A limit is told of at 80, 95 and 100 percent, each once, and only the highest step reached. The days of an app count by the time that has passed, and `closes_at` says when they run out. `daily_mails` starts anew every day, so nobody is warned of it. A notice claimed ten minutes ago and not sent since is due again.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.limit_notices_due (p_project_id uuid) RETURNS TABLE (
  key text,
  max bigint,
  used bigint,
  percent integer,
  closes_at timestamptz
) LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT l.key, l.max, l.used, r.percent, l.closes_at
  FROM (
    SELECT
      k.key,
      private.project_limit(p_project_id, k.key) AS max,
      private.limit_used(p_project_id, k.key) AS used,
      CASE k.key WHEN 'voter_days' THEN e.voters_close_at WHEN 'contestant_days' THEN e.contestants_close_at END AS closes_at
    FROM private.project_entitlements e
    CROSS JOIN jsonb_object_keys(e.limits) AS k (key)
    WHERE e.project_id = p_project_id
      AND k.key IN ('contestants', 'voter_sessions', 'voter_days', 'contestant_days')
  ) l
  CROSS JOIN LATERAL (
    SELECT max(s.step) AS percent
    FROM unnest(ARRAY[80, 95, 100]) AS s (step)
    WHERE CASE
      WHEN l.closes_at IS NULL THEN l.used * 100 >= l.max * s.step
      ELSE now() >= l.closes_at - l.max * interval '1 day' * (100 - s.step) / 100
    END
  ) r
  WHERE l.max > 0
    AND r.percent IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM private.limit_notices n
      WHERE n.project_id = p_project_id
        AND n.key = l.key
        AND n.max = l.max
        AND n.percent >= r.percent
        AND (n.sent_at IS NOT NULL OR n.claimed_at > now() - interval '10 minutes')
    );
$$;

--------------------------------------------------------------------------------
-- private.limit_notice_recipients: the addresses of the admins of a project and of its account, each once
--
-- Confirmed addresses alone, and none on the identity provider's placeholder domain. An address leaves the database through limit_notice_claim only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.limit_notice_recipients (p_project_id uuid) RETURNS text[] LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(array_agg(DISTINCT lower(btrim(u.email))), '{}'::text[])
  FROM public.grants g
  JOIN auth.users u ON u.id = g.user_id
  WHERE g.role = 'admin'
    AND (g.scope, g.target_id) IN (('project', p_project_id), ('account', private.project_account_id(p_project_id)))
    AND u.email_confirmed_at IS NOT NULL
    AND btrim(COALESCE(u.email, '')) <> ''
    AND NOT private.is_placeholder_email(u.email);
$$;

--------------------------------------------------------------------------------
-- private.ask_for_limit_notices: ask the limit-notify Edge Function about each active project with a notice due
--
-- Each request names the project and nothing else.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.ask_for_limit_notices () RETURNS void LANGUAGE sql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT private.edge_function_request('limit-notify', jsonb_build_object('project_id', p.id), 60000)
  FROM public.projects p
  WHERE p.status = 'active'
    AND EXISTS (SELECT 1 FROM private.limit_notices_due(p.id));
$$;

--------------------------------------------------------------------------------
-- limit_notice_claim: claim a project's due notices and hand them, with whom to tell, to the sender
--
-- `{ "state": "done" }`, with the `project_id` of a project that exists, when nothing is due; `{ "state": "no-recipient", "project_id" }` when the project has no admin with an address, whose notices stay due; else `{ "state": "send", "project_id", "recipients", "limits" }`, `limits` one `{ key, max, used, percent, closes_at }` for each notice. For the service role alone.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.limit_notice_claim (p_project_id uuid) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_recipients text[];
  v_limits jsonb;
BEGIN
  -- Two requests at once would each find the same notices due.
  PERFORM 1 FROM private.project_entitlements e WHERE e.project_id = p_project_id FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('state', 'done');
  END IF;

  SELECT jsonb_agg(to_jsonb(d) ORDER BY d.key) INTO v_limits FROM private.limit_notices_due(p_project_id) d;
  IF v_limits IS NULL THEN
    RETURN jsonb_build_object('state', 'done', 'project_id', p_project_id);
  END IF;

  v_recipients := private.limit_notice_recipients(p_project_id);
  IF cardinality(v_recipients) = 0 THEN
    RETURN jsonb_build_object('state', 'no-recipient', 'project_id', p_project_id);
  END IF;

  INSERT INTO private.limit_notices (project_id, key, max, percent)
  SELECT p_project_id, d.key, d.max, d.percent FROM private.limit_notices_due(p_project_id) d
  ON CONFLICT (project_id, key, max, percent) DO UPDATE SET claimed_at = now();

  RETURN jsonb_build_object(
    'state', 'send',
    'project_id', p_project_id,
    'recipients', to_jsonb(v_recipients),
    'limits', v_limits
  );
END;
$$;

--------------------------------------------------------------------------------
-- limit_notice_sent, limit_notice_failed: record that a project's claimed notices were mailed, or make them due again
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.limit_notice_sent (p_project_id uuid) RETURNS void LANGUAGE sql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
  UPDATE private.limit_notices n SET sent_at = now() WHERE n.project_id = p_project_id AND n.sent_at IS NULL;
$$;

CREATE OR REPLACE FUNCTION public.limit_notice_failed (p_project_id uuid) RETURNS void LANGUAGE sql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
  DELETE FROM private.limit_notices n WHERE n.project_id = p_project_id AND n.sent_at IS NULL;
$$;

REVOKE
EXECUTE ON FUNCTION private.limit_notices_due (uuid),
private.limit_notice_recipients (uuid),
private.ask_for_limit_notices ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

REVOKE
EXECUTE ON FUNCTION public.limit_notice_claim (uuid),
public.limit_notice_sent (uuid),
public.limit_notice_failed (uuid)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.limit_notice_claim (uuid),
public.limit_notice_sent (uuid),
public.limit_notice_failed (uuid) TO service_role;

SELECT
  cron.schedule (
    'openvaa-ask-for-limit-notices',
    '7 6 * * *',
    'SELECT private.ask_for_limit_notices()'
  );
