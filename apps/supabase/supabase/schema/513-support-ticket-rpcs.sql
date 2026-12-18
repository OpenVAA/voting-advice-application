-- Support ticket RPCs: filing a ticket, the admin queue, and the ticket's notification
--
-- The functions of public.support_tickets (113-support-tickets.sql), each SECURITY DEFINER because no API role holds a privilege on the table:
-- - public.file_support_ticket files one ticket in a project, as whoever calls, anonymous or signed in; it is the table's only writer an API role can reach.
--
-- The file sorts after 301-auth-functions.sql, so the blanket EXECUTE grant on the `private` schema there does not reach a private function defined here; each function's REVOKE names the roles it is taken from.
--
-- Depends on:
-- - 107-feedback.sql (private.feedback_client_ip)
-- - 109-deployment-settings.sql (private.deployment_settings)
-- - 113-support-tickets.sql (public.support_tickets)
-- - 301-auth-functions.sql (private.caller_entity_ids)
-- - 506-invitation-rpcs.sql (private.access_throttle_take, private.access_throttle_sweep)
--------------------------------------------------------------------------------
--------------------------------------------------------------------------------
-- file_support_ticket: file one support ticket in a project, as whoever calls
--
-- Answers `{"reference": <text>}`, the eight-character receipt the reporter is shown. No argument names a user: the reporter is `auth.uid()`, NULL for an anonymous caller, and `reply_verified` is true only when a signed-in caller's typed address equals their own confirmed account address, ignoring case. An entity is kept only when the caller holds an editor grant on it in the project (private.caller_entity_ids); otherwise it is stored as NULL and the filing is not refused.
--
-- The checks run in this order, so that a refusal never spends a take (a take rolled back with its refusal counts nothing) and a retry is answered rather than throttled:
-- 1. Shape, 22023: the client token present; the category in the closed list; the message, its control characters other than newline and tab removed and its surrounding white space trimmed, of 1 to 4,000 characters; the reply address blank or at most 254 characters passing the address rule of public.project_admin_contact; the user agent at most 512 characters, refused rather than cut; the entity type and id both or neither; the context an object of at most 4,096 bytes in its text form, with keys only from the closed list and the few value checks the database can make cheaply.
-- 2. Project, OV105: a NULL, unknown or archived project, one code for the three so the answer says nothing of which projects exist. A suspended project takes tickets, as it takes feedback.
-- 3. Bots: a filled trap field or a fill time under three seconds answers a fresh random reference, as a success would, and writes and takes nothing.
-- 4. A client token already filed in the project answers that ticket's reference and writes nothing.
-- 5. The per-caller take `support:<project>:<client address>`, three per ten minutes, and the per-project take `support-project:<project>`, thirty per hour, each followed by the sweep of its key form; either refused is OV107. The client address is the feedback rate limit's (private.feedback_client_ip under `private.deployment_settings.behind_cloudflare`), so one rule buckets both.
-- 6. The insert.
--
-- The three closed lists are each one line below, marked `-- parity:`; a unit test of @openvaa/app-shared holds its schema's lists equal to them.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.file_support_ticket (
  p_project_id uuid,
  p_client_token uuid,
  p_category text,
  p_message text,
  p_reply_email text,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_user_agent text,
  p_context jsonb,
  p_trap text,
  p_fill_ms integer
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_context_keys constant text[] := ARRAY['app', 'route_id', 'locale', 'build', 'app_version', 'viewport', 'client_time', 'election_ids', 'constituency_ids', 'error_status', 'failure', 'client_errors', 'signed_in', 'has_password']; -- parity: support-context-keys
  v_categories constant text[] := ARRAY['sign-in', 'registration', 'profile', 'nominations', 'results', 'technical-error', 'accessibility', 'other']; -- parity: support-categories
  v_failures constant text[] := ARRAY['read-failure', 'identity-provider', 'email-sent', 'sign-in', 'password-reset']; -- parity: support-failures
  v_alphabet constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  v_uuid_rule constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
  v_message text;
  v_reply text;
  v_context jsonb := COALESCE(p_context, '{}'::jsonb);
  v_status integer;
  v_reference text;
  v_bucket text;
  v_caller_key text;
  v_project_key text;
  v_caller_admitted boolean;
  v_project_admitted boolean;
  v_uid uuid := auth.uid();
  v_entity_kept boolean := false;
  v_verified boolean := false;
  v_bits bigint;
  v_stored text;
  v_attempt integer := 0;
BEGIN
  -- 1. Shape.
  IF p_client_token IS NULL THEN
    RAISE EXCEPTION 'A client token is required' USING ERRCODE = '22023';
  END IF;

  IF p_category IS NULL OR NOT (p_category = ANY (v_categories)) THEN
    RAISE EXCEPTION 'Unknown support ticket category' USING ERRCODE = '22023';
  END IF;

  v_message := regexp_replace(COALESCE(p_message, ''), '[\x01-\x08\x0b-\x1f\x7f]', '', 'g');
  v_message := regexp_replace(v_message, '^\s+|\s+$', '', 'g');
  IF char_length(v_message) NOT BETWEEN 1 AND 4000 THEN
    RAISE EXCEPTION 'The message must be 1 to 4000 characters' USING ERRCODE = '22023';
  END IF;

  v_reply := NULLIF(btrim(COALESCE(p_reply_email, '')), '');
  IF v_reply IS NOT NULL AND (
    char_length(v_reply) > 254
    OR v_reply !~ '^([A-Za-z0-9_''+-]+\.)*[A-Za-z0-9_''+-]*[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$'
  ) THEN
    RAISE EXCEPTION 'The reply address is not an address' USING ERRCODE = '22023';
  END IF;

  IF p_user_agent IS NOT NULL AND char_length(p_user_agent) > 512 THEN
    RAISE EXCEPTION 'The user agent is too long' USING ERRCODE = '22023';
  END IF;

  IF (p_entity_type IS NULL) <> (p_entity_id IS NULL) THEN
    RAISE EXCEPTION 'An entity needs both its type and its id' USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(v_context) <> 'object' OR octet_length(v_context::text) > 4096 THEN
    RAISE EXCEPTION 'The context must be an object of at most 4096 bytes' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM jsonb_object_keys(v_context) AS k (key) WHERE NOT (k.key = ANY (v_context_keys))) THEN
    RAISE EXCEPTION 'The context holds a key outside the closed list' USING ERRCODE = '22023';
  END IF;

  IF v_context ? 'app' AND (
    jsonb_typeof(v_context -> 'app') <> 'string'
    OR NOT ((v_context ->> 'app') = ANY (ARRAY['voter', 'contestant', 'admin']))
  ) THEN
    RAISE EXCEPTION 'Unknown app in the context' USING ERRCODE = '22023';
  END IF;

  IF v_context ? 'error_status' THEN
    IF jsonb_typeof(v_context -> 'error_status') <> 'number' OR (v_context ->> 'error_status') !~ '^[0-9]{3}$' THEN
      RAISE EXCEPTION 'The error status must be an integer from 400 to 599' USING ERRCODE = '22023';
    END IF;
    v_status := (v_context ->> 'error_status')::integer;
    IF v_status NOT BETWEEN 400 AND 599 THEN
      RAISE EXCEPTION 'The error status must be an integer from 400 to 599' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(ARRAY['election_ids', 'constituency_ids']) AS f (key)
    WHERE v_context ? f.key
      AND (
        jsonb_typeof(v_context -> f.key) <> 'array'
        OR jsonb_array_length(v_context -> f.key) > 5
        OR EXISTS (
          SELECT 1
          FROM jsonb_array_elements(v_context -> f.key) AS e (value)
          WHERE jsonb_typeof(e.value) <> 'string' OR (e.value #>> '{}') !~ v_uuid_rule
        )
      )
  ) THEN
    RAISE EXCEPTION 'Election and constituency ids must be at most five uuids' USING ERRCODE = '22023';
  END IF;

  IF v_context ? 'client_errors' AND (
    jsonb_typeof(v_context -> 'client_errors') <> 'array'
    OR jsonb_array_length(v_context -> 'client_errors') > 5
    OR EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_context -> 'client_errors') AS e (value) WHERE jsonb_typeof(e.value) <> 'object'
    )
  ) THEN
    RAISE EXCEPTION 'Client errors must be at most five objects' USING ERRCODE = '22023';
  END IF;

  IF v_context ? 'failure' AND (
    jsonb_typeof(v_context -> 'failure') <> 'string'
    OR NOT ((v_context ->> 'failure') = ANY (v_failures))
  ) THEN
    RAISE EXCEPTION 'Unknown failure in the context' USING ERRCODE = '22023';
  END IF;

  -- 2. Project.
  IF p_project_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.projects p WHERE p.id = p_project_id AND p.status <> 'archived'
  ) THEN
    RAISE EXCEPTION 'The project takes no support tickets' USING ERRCODE = 'OV105';
  END IF;

  -- A fresh reference, unique in the project; a bot is answered with one too.
  LOOP
    v_attempt := v_attempt + 1;
    v_bits := ('x' || encode(substring(uuid_send(gen_random_uuid()) FROM 1 FOR 5), 'hex'))::bit(40)::bigint;
    v_reference := '';
    FOR i IN 0..7 LOOP
      v_reference := v_reference || substr(v_alphabet, 1 + ((v_bits >> (35 - 5 * i)) & 31)::integer, 1);
    END LOOP;
    EXIT WHEN v_attempt >= 10 OR NOT EXISTS (
      SELECT 1 FROM public.support_tickets t WHERE t.project_id = p_project_id AND t.reference = v_reference
    );
  END LOOP;

  -- 3. Bots: answered as a success would be.
  IF COALESCE(p_trap, '') <> '' OR COALESCE(p_fill_ms, 0) < 3000 THEN
    RETURN jsonb_build_object('reference', v_reference);
  END IF;

  -- 4. A retried filing of one draft.
  SELECT t.reference INTO v_stored
  FROM public.support_tickets t
  WHERE t.project_id = p_project_id AND t.client_token = p_client_token;
  IF FOUND THEN
    RETURN jsonb_build_object('reference', v_stored);
  END IF;

  -- 5. The limits.
  v_bucket := private.feedback_client_ip(
    NULLIF(current_setting('request.headers', true), '')::json,
    COALESCE((SELECT s.behind_cloudflare FROM private.deployment_settings s), false)
  );
  v_caller_key := 'support:' || p_project_id::text || ':' || v_bucket;
  v_caller_admitted := private.access_throttle_take(v_caller_key, 3, interval '10 minutes');
  PERFORM private.access_throttle_sweep('support:', v_caller_key, interval '10 minutes');
  IF NOT v_caller_admitted THEN
    RAISE EXCEPTION 'Too many support tickets. Please try again later.' USING ERRCODE = 'OV107';
  END IF;

  v_project_key := 'support-project:' || p_project_id::text;
  v_project_admitted := private.access_throttle_take(v_project_key, 30, interval '1 hour');
  PERFORM private.access_throttle_sweep('support-project:', v_project_key, interval '1 hour');
  IF NOT v_project_admitted THEN
    RAISE EXCEPTION 'Too many support tickets. Please try again later.' USING ERRCODE = 'OV107';
  END IF;

  -- 6. The insert.
  IF p_entity_id IS NOT NULL THEN
    v_entity_kept := p_entity_id IN (SELECT private.caller_entity_ids(p_project_id, p_entity_type));
  END IF;

  IF v_uid IS NOT NULL AND v_reply IS NOT NULL THEN
    v_verified := EXISTS (
      SELECT 1
      FROM auth.users u
      WHERE u.id = v_uid
        AND u.email_confirmed_at IS NOT NULL
        AND lower(btrim(u.email)) = lower(v_reply)
    );
  END IF;

  INSERT INTO public.support_tickets (
    project_id,
    reference,
    client_token,
    category,
    message,
    reply_email,
    reply_verified,
    reporter_user_id,
    entity_type,
    entity_id,
    user_agent,
    context
  )
  VALUES (
    p_project_id,
    v_reference,
    p_client_token,
    p_category,
    v_message,
    v_reply,
    v_verified,
    v_uid,
    CASE WHEN v_entity_kept THEN p_entity_type END,
    CASE WHEN v_entity_kept THEN p_entity_id END,
    p_user_agent,
    v_context
  );

  RETURN jsonb_build_object('reference', v_reference);
END;
$$;

-- Anonymous and signed-in callers file tickets; the service role, which has no caller to record, does not. Supabase's default privileges grant EXECUTE on a new public function to every API role, so the REVOKE names the service role as well as PUBLIC.
REVOKE
EXECUTE ON FUNCTION public.file_support_ticket (
  uuid,
  uuid,
  text,
  text,
  text,
  public.entity_type,
  uuid,
  text,
  jsonb,
  text,
  integer
)
FROM
  PUBLIC,
  service_role;

GRANT
EXECUTE ON FUNCTION public.file_support_ticket (
  uuid,
  uuid,
  text,
  text,
  text,
  public.entity_type,
  uuid,
  text,
  jsonb,
  text,
  integer
) TO anon,
authenticated;
