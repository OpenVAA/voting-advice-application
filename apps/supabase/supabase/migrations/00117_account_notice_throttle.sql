--------------------------------------------------------------------------------
-- The account notices count against the shared throttle
--
-- WHAT IT CHANGES. private.account_notice_enqueue counts its ten notices an hour in private.access_throttle, under `account-notice:<user id>`, as the other limits do.
--------------------------------------------------------------------------------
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
  IF NOT private.access_throttle_take_swept('account-notice:', p_user_id::text, 10, interval '1 hour') THEN
    RETURN;
  END IF;

  INSERT INTO private.account_notices (user_id, kind, old_email)
  VALUES (p_user_id, p_kind, NULLIF(btrim(p_old_email), ''))
  RETURNING id INTO v_id;

  PERFORM private.edge_function_request('account-notice', jsonb_build_object('notice_id', v_id), 60000);
END;
$$;
