--------------------------------------------------------------------------------
-- Account notices: an account's owner is told by mail of a changed password, address or second factor
--
-- WHAT IT ADDS. The table private.account_notices; private.account_notice_enqueue and private.ask_for_account_notices; the service role's account_notice_claim, account_notice_sent and account_notice_failed; the job openvaa-ask-for-account-notices, every ten minutes.
--
-- WHAT IT CHANGES. public.send_email_hook queues a notice for the four kinds of mail that report such a change, and still sends nothing and answers an empty object.
--
-- WHAT IT LEAVES. Every other mail the hook receives, and the hook's grants.
--------------------------------------------------------------------------------
CREATE TABLE private.account_notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  -- What changed, as Auth names it.
  kind text NOT NULL CONSTRAINT account_notices_kind_check CHECK (
    kind IN (
      'password_changed',
      'email_changed',
      'mfa_factor_enrolled',
      'mfa_factor_unenrolled'
    )
  ),
  -- The address the account had before its address changed, where that notice goes. Cleared once the mail is sent.
  old_email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- NULL until the sender takes the notice, and again when its mail failed.
  claimed_at timestamptz,
  sent_at timestamptz
);

CREATE INDEX idx_account_notices_user ON private.account_notices (user_id, created_at);

ALTER TABLE private.account_notices ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.account_notices
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- private.account_notice_enqueue: queue one notice to an account's owner and ask the account-notice Edge Function to mail it
--
-- The request names the notice and nothing else. An account gets at most ten notices an hour; a change past that is not told of.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.account_notice_enqueue (
  p_user_id uuid,
  p_kind text,
  p_old_email text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_id uuid;
BEGIN
  IF (
    SELECT count(*) FROM private.account_notices n
    WHERE n.user_id = p_user_id AND n.created_at > now() - interval '1 hour'
  ) >= 10 THEN
    RETURN;
  END IF;

  INSERT INTO private.account_notices (user_id, kind, old_email)
  VALUES (p_user_id, p_kind, NULLIF(btrim(p_old_email), ''))
  RETURNING id INTO v_id;

  PERFORM private.edge_function_request('account-notice', jsonb_build_object('notice_id', v_id), 60000);
END;
$$;

--------------------------------------------------------------------------------
-- private.ask_for_account_notices: forget the notices older than a day, and ask again for each one that was not mailed
--
-- A notice is asked for again once it is two minutes old and no sender has held it for ten.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.ask_for_account_notices () RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  DELETE FROM private.account_notices n WHERE n.created_at < now() - interval '1 day';

  PERFORM private.edge_function_request('account-notice', jsonb_build_object('notice_id', n.id), 60000)
  FROM private.account_notices n
  WHERE n.sent_at IS NULL
    AND n.created_at < now() - interval '2 minutes'
    AND (n.claimed_at IS NULL OR n.claimed_at < now() - interval '10 minutes');
END;
$$;

--------------------------------------------------------------------------------
-- account_notice_claim: take one notice and hand it, with whom to tell, to the sender
--
-- `{ "state": "done" }` for a notice that is unknown, mailed, held by a sender for less than ten minutes, or without an address to tell, which is then forgotten; else `{ "state": "send", "kind", "recipient", "locale", "project_id" }`. `recipient` is the address before the change for a changed address, else the account's confirmed address, and never one on the identity provider's placeholder domain. `locale` is the account's preferred locale or null. `project_id` is the one project all of the account's grants are in, or null for an account with a grant on an account or a global one, with grants in several projects or with none.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.account_notice_claim (p_notice_id uuid) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_notice private.account_notices;
  v_recipient text;
  v_locale text;
  v_projects uuid[];
  v_wide boolean;
BEGIN
  SELECT * INTO v_notice FROM private.account_notices n WHERE n.id = p_notice_id FOR UPDATE;
  IF NOT FOUND
    OR v_notice.sent_at IS NOT NULL
    OR v_notice.claimed_at > now() - interval '10 minutes' THEN
    RETURN jsonb_build_object('state', 'done');
  END IF;

  SELECT
    CASE
      WHEN v_notice.kind = 'email_changed' THEN v_notice.old_email
      WHEN u.email_confirmed_at IS NOT NULL THEN u.email
    END,
    u.raw_user_meta_data ->> 'preferred_locale'
  INTO v_recipient, v_locale
  FROM auth.users u
  WHERE u.id = v_notice.user_id;

  IF btrim(COALESCE(v_recipient, '')) = '' OR private.is_placeholder_email(v_recipient) THEN
    DELETE FROM private.account_notices n WHERE n.id = p_notice_id;
    RETURN jsonb_build_object('state', 'done');
  END IF;

  SELECT array_agg(DISTINCT x.project_id) FILTER (WHERE x.project_id IS NOT NULL), COALESCE(bool_or(x.project_id IS NULL), true)
  INTO v_projects, v_wide
  FROM (
    SELECT
      CASE g.scope
        WHEN 'project' THEN g.target_id
        WHEN 'entity' THEN private.entity_project_id(g.target_type, g.target_id)
      END AS project_id
    FROM public.grants g
    WHERE g.user_id = v_notice.user_id
  ) x;

  UPDATE private.account_notices n SET claimed_at = now() WHERE n.id = p_notice_id;

  RETURN jsonb_build_object(
    'state', 'send',
    'kind', v_notice.kind,
    'recipient', lower(btrim(v_recipient)),
    'locale', v_locale,
    'project_id', CASE WHEN NOT v_wide AND cardinality(v_projects) = 1 THEN v_projects[1] END
  );
END;
$$;

--------------------------------------------------------------------------------
-- account_notice_sent, account_notice_failed: record that a claimed notice was mailed, or let it be asked for again
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.account_notice_sent (p_notice_id uuid) RETURNS void LANGUAGE sql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
  UPDATE private.account_notices n SET sent_at = now(), old_email = NULL WHERE n.id = p_notice_id AND n.sent_at IS NULL;
$$;

CREATE OR REPLACE FUNCTION public.account_notice_failed (p_notice_id uuid) RETURNS void LANGUAGE sql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
  UPDATE private.account_notices n SET claimed_at = NULL WHERE n.id = p_notice_id AND n.sent_at IS NULL;
$$;

REVOKE
EXECUTE ON FUNCTION private.account_notice_enqueue (uuid, text, text),
private.ask_for_account_notices ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

REVOKE
EXECUTE ON FUNCTION public.account_notice_claim (uuid),
public.account_notice_sent (uuid),
public.account_notice_failed (uuid)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.account_notice_claim (uuid),
public.account_notice_sent (uuid),
public.account_notice_failed (uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.send_email_hook (event jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_kind text := substring(
    event -> 'email_data' ->> 'email_action_type'
    FROM '^(password_changed|email_changed|mfa_factor_enrolled|mfa_factor_unenrolled)_notification$'
  );
BEGIN
  IF v_kind IS NOT NULL THEN
    PERFORM private.account_notice_enqueue(
      (event -> 'user' ->> 'id')::uuid,
      v_kind,
      event -> 'email_data' ->> 'old_email'
    );
  END IF;
  RETURN '{}'::jsonb;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Account notice not queued: %', SQLSTATE;
    RETURN '{}'::jsonb;
END;
$$;

SELECT
  cron.schedule (
    'openvaa-ask-for-account-notices',
    '*/10 * * * *',
    'SELECT private.ask_for_account_notices()'
  );
