--------------------------------------------------------------------------------
-- The feedback rate limit deletes the addresses whose window has ended
--
-- WHAT IT CHANGES. public.check_feedback_rate_limit, after its own upsert, deletes the rows of private.feedback_rate_limits of the other addresses whose five-minute window has ended, skipping rows another transaction has locked (`FOR UPDATE SKIP LOCKED`), as public.access_caller_take does for its `caller:` keys. No address then outlives its window by more than the time until the next feedback from anyone; the rows the table already holds go with the first feedback after this migration.
--
-- WHAT IT LEAVES. The limit's numbers (five inserts per five minutes per address), its key private.feedback_client_ip, the advisory lock per address, the upsert that resets the sender's own ended window, the function's security mode, search path, owner and EXECUTE, the trigger, the table and every other function.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_feedback_rate_limit () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  p_client_ip         text;
  p_behind_cloudflare boolean;
  p_current_count     integer;
  p_window_secs       interval := interval '5 minutes';
  p_max_requests      integer  := 5;
BEGIN
  -- A missing settings row reads as false, so cf-connecting-ip is then not trusted.
  p_behind_cloudflare := COALESCE((SELECT behind_cloudflare FROM private.deployment_settings), false);
  p_client_ip := private.feedback_client_ip(current_setting('request.headers', true)::json, p_behind_cloudflare);

  -- Advisory lock to serialize concurrent inserts from the same IP
  PERFORM pg_advisory_xact_lock(hashtext('feedback_rate:' || p_client_ip));

  -- Upsert rate limit counter (reset window if expired)
  INSERT INTO private.feedback_rate_limits (ip_address, count, window_start)
  VALUES (p_client_ip, 1, now())
  ON CONFLICT (ip_address) DO UPDATE
    SET count = CASE
          WHEN private.feedback_rate_limits.window_start + p_window_secs <= now()
          THEN 1
          ELSE private.feedback_rate_limits.count + 1
        END,
        window_start = CASE
          WHEN private.feedback_rate_limits.window_start + p_window_secs <= now()
          THEN now()
          ELSE private.feedback_rate_limits.window_start
        END;

  DELETE FROM private.feedback_rate_limits r
  WHERE r.ip_address IN (
    SELECT x.ip_address
    FROM private.feedback_rate_limits x
    WHERE x.ip_address <> p_client_ip
      AND x.window_start + p_window_secs <= now()
    FOR UPDATE SKIP LOCKED
  );

  SELECT count INTO p_current_count
  FROM private.feedback_rate_limits
  WHERE ip_address = p_client_ip;

  IF p_current_count > p_max_requests THEN
    RAISE EXCEPTION 'Rate limit exceeded. Please try again later.'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;
