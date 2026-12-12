--------------------------------------------------------------------------------
-- The feedback rate limit counts on private.access_throttle, and both limits delete their ended windows through one sweep
--
-- WHAT IT CHANGES. Adds private.access_throttle_sweep, which deletes the rows of one key prefix whose window has ended, leaving out the caller's own key and skipping rows another transaction has locked; it is SECURITY DEFINER with an empty search path, and no API role, the service role included, holds EXECUTE. public.access_caller_take deletes its ended `caller:` rows through it. public.check_feedback_rate_limit now takes the key `feedback:<client address>` of private.access_throttle through private.access_throttle_take, five per five minutes, and deletes the ended `feedback:` keys through the sweep; it raises the same P0001 `Rate limit exceeded` error when the take is refused. Drops private.feedback_rate_limits, whose counters start again from nothing in private.access_throttle.
--
-- WHAT IT LEAVES. The limit's numbers and its key private.feedback_client_ip, the security mode, search path, owner and EXECUTE of public.check_feedback_rate_limit and public.access_caller_take, the trigger, private.access_throttle, private.access_throttle_take and every other table, policy and function.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.access_throttle_sweep (p_prefix text, p_keep text, p_window interval) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  DELETE FROM private.access_throttle t
  WHERE t.key IN (
    SELECT x.key
    FROM private.access_throttle x
    WHERE x.key LIKE p_prefix || '%'
      AND x.key <> p_keep
      AND x.window_start + p_window <= now()
    FOR UPDATE SKIP LOCKED
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.access_throttle_sweep (text, text, interval)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION public.access_caller_take (p_project_id uuid, p_address text) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_window constant interval := interval '10 minutes';
  v_trusted boolean;
  v_max integer;
  v_caller text;
  v_key text;
  v_admitted boolean;
  v_start timestamptz;
BEGIN
  SELECT s.behind_cloudflare, s.access_caller_max INTO v_trusted, v_max FROM private.deployment_settings s;

  -- A missing settings row reads as false, so the address is then not trusted.
  IF NOT COALESCE(v_trusted, false) THEN
    RETURN 0;
  END IF;

  v_caller := private.client_address_bucket(p_address);
  IF v_caller IS NULL THEN
    RETURN 0;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.projects p WHERE p.id = p_project_id) THEN
    RETURN 0;
  END IF;

  v_key := 'caller:' || p_project_id::text || ':' || v_caller;
  v_admitted := private.access_throttle_take(v_key, v_max, v_window);
  PERFORM private.access_throttle_sweep('caller:', v_key, v_window);

  IF v_admitted THEN
    RETURN 0;
  END IF;

  SELECT t.window_start INTO v_start FROM private.access_throttle t WHERE t.key = v_key;
  RETURN GREATEST(1, ceil(extract(epoch FROM (v_start + v_window - now())))::integer);
END;
$$;

CREATE OR REPLACE FUNCTION public.check_feedback_rate_limit () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  p_client_ip         text;
  p_behind_cloudflare boolean;
  v_key               text;
  v_admitted          boolean;
BEGIN
  -- A missing settings row reads as false, so cf-connecting-ip is then not trusted.
  p_behind_cloudflare := COALESCE((SELECT behind_cloudflare FROM private.deployment_settings), false);
  p_client_ip := private.feedback_client_ip(current_setting('request.headers', true)::json, p_behind_cloudflare);

  v_key := 'feedback:' || p_client_ip;
  v_admitted := private.access_throttle_take(v_key, 5, interval '5 minutes');
  PERFORM private.access_throttle_sweep('feedback:', v_key, interval '5 minutes');

  IF NOT v_admitted THEN
    RAISE EXCEPTION 'Rate limit exceeded. Please try again later.'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TABLE private.feedback_rate_limits;
