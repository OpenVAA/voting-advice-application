--------------------------------------------------------------------------------
-- A feedback rate-limit row lives only until its window has passed
--
-- WHAT IT CHANGES. public.check_feedback_rate_limit, after upserting the caller's own row in private.feedback_rate_limits, now deletes every other address's row whose five-minute window has passed, skipping rows another insert holds. A one-time delete clears the rows whose window had already passed when the migration runs.
--
-- WHAT IT LEAVES. The table and its privileges, the trigger on public.feedback, the function's privileges and the limit of five feedback inserts per five minutes per client address. The rows of a window that has not yet passed remain, and a row whose window passes stays until the next feedback insert.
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

  -- Delete other addresses' rows whose window has passed; rows another insert holds are left to a later one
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

DELETE FROM private.feedback_rate_limits
WHERE
  window_start + interval '5 minutes' <= now();
