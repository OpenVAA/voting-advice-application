--------------------------------------------------------------------------------
-- Support tickets
--
-- WHAT IT ADDS. public.support_tickets, one row per request for help filed in a project: a random eight-character reference and the form's client token, each unique in the project; the status (`open`, `resolved`, `spam`) and a category from a closed list; the message (1 to 4,000 characters, NULL only once purged), an optional reply address (at most 254 characters) and whether it is the signed-in reporter's own confirmed address; the reporter, NULL for an anonymous one, and an entity pair; the user agent (at most 512 characters) and a context object of at most 4,096 bytes in its text form; the notification bookkeeping (`notified_at`, `notify_state`); the resolution (`resolved_at`, `resolved_by`, a note of at most 2,000 characters) and `purged_at`. Every cap is a CHECK. Its tickets go with their project. Row-level security is on with no policy, every privilege of PUBLIC, anon, authenticated and the service role is revoked and SELECT is granted back to the service role. The row version `updated_at` moves only when an admin-facing column changes, through a trigger with a WHEN clause over those columns. public.file_support_ticket, SECURITY DEFINER, executable by anon and authenticated and not by the service role, is the table's only writer an API role can reach: it refuses a malformed argument or context with 22023, a NULL, unknown or archived project with OV105, and a caller past three tickets per ten minutes or a project past thirty per hour with OV107 (`support:` and `support-project:` keys of private.access_throttle); it answers a trap field or a fill time under three seconds with a reference and writes nothing, and a repeated client token with the first ticket's reference. public.admin_support_tickets and public.admin_support_tickets_across, SECURITY DEFINER, executable by authenticated alone, answer one page of a project's tickets, or of every project in the caller's working set, oldest first, to a holder of `feedback.read`, refusing an unknown status or category with 22023 and, per project, any other caller with 42501; both build their rows with private.support_ticket_row, which no API role executes. public.admin_resolve_support_tickets resolves, reopens or marks as spam 1 to 50 tickets of a project, each item's version compared (`changed` for a stale one, `missing` for another project's ticket), and public.admin_delete_support_tickets deletes 1 to 50 of them, both for a holder of `feedback.manage` and executable by authenticated alone, each changed or deleted ticket audited with one `support.resolve` or `support.delete` row that holds no address and no note. private.purge_support_tickets, SECURITY DEFINER and executable by no API role, erases the message, reply address, user agent, context, reporter account and entity of every ticket resolved or marked as spam more than 180 days ago and sets `purged_at`; public.purge_support_tickets runs it for the service role alone, and public.file_support_ticket, re-issued below with its signature and grants unchanged, runs it before each insert. The AFTER INSERT trigger support_ticket_notify on public.support_tickets calls private.support_notify_enqueue, SECURITY DEFINER and executable by no API role, which queues one pg_net POST to `<storage_config.supabase_url>/functions/v1/support-notify` whose body is the ticket id alone, with the secret key as delete_storage_object sends it and a 60-second timeout, and degrades to a WARNING when the configuration is missing or pg_net fails; the support-notify Edge Function it calls is deployed separately, with the other functions. public.support_ticket_claim_notification, SECURITY DEFINER and executable by the service role alone, claims a ticket's notification under a row lock and answers the recipients (the opted-in project admins through private.project_contact_recipients, then the explicit contact, de-duplicated ignoring case) with the ticket, or `done`, `no-recipient` or `deferred` (past ten notifications per project per hour, `support-mail:` keys of private.access_throttle), every answer for a known ticket naming its project; it marks a claimed ticket `sending`, and a `sending` ticket claimed more than ten minutes ago may be claimed again. public.support_ticket_notification_sent and public.support_ticket_notification_failed, for the service role alone, mark a `sending` ticket `sent` or release it as `failed`. None of the three writes a column the row version follows.
--
-- WHAT IT CHANGES. admin_audit_log_scope_action_check admits `support.resolve` and `support.delete` on a row without an entity, its other seventeen actions kept. public.feedback gains the BEFORE INSERT trigger enforce_feedback_shape: a new row's rating outside 1 to 5 is refused with 23514, a description over 4,000 characters, a url over 256 and a user agent over 512 with 22023, and a client `date` more than a day from the time of the insert is stored as that time. No stored row is rewritten and no CHECK is added to the table.
--
-- WHAT IT LEAVES. The stored rows of public.admin_audit_log and its other checks; private.audit_append. The rows of public.feedback, its columns and its other triggers; private.access_throttle, its take and sweep functions and the other key forms; private.feedback_client_ip; private.caller_entity_ids; every other table and function.
--------------------------------------------------------------------------------
CREATE TABLE public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  reference text NOT NULL CHECK (reference ~ '^[0-9A-HJKMNP-TV-Z]{8}$'),
  client_token uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'spam')),
  category text NOT NULL CHECK (
    category IN (
      'sign-in',
      'registration',
      'profile',
      'nominations',
      'results',
      'technical-error',
      'accessibility',
      'other'
    )
  ),
  -- NULL only once the ticket has been purged.
  message text CHECK (
    message IS NULL
    OR char_length(message) BETWEEN 1 AND 4000
  ),
  -- The address the reporter typed for a reply; never looked up and never mailed by the filing.
  reply_email text CHECK (
    reply_email IS NULL
    OR char_length(reply_email) <= 254
  ),
  reply_verified boolean NOT NULL DEFAULT false,
  reporter_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  entity_type public.entity_type,
  entity_id uuid,
  user_agent text CHECK (
    user_agent IS NULL
    OR char_length(user_agent) <= 512
  ),
  -- The closed context vocabulary file_support_ticket checks; at most 4,096 bytes in its text form.
  context jsonb NOT NULL DEFAULT '{}' CHECK (
    jsonb_typeof(context) = 'object'
    AND octet_length(context::text) <= 4096
  ),
  notified_at timestamptz,
  -- NULL while no notification has been attempted.
  notify_state text CHECK (
    notify_state IS NULL
    OR notify_state IN (
      'sending',
      'sent',
      'no-recipient',
      'deferred',
      'failed'
    )
  ),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  resolution_note text CHECK (
    resolution_note IS NULL
    OR char_length(resolution_note) <= 2000
  ),
  purged_at timestamptz,
  CONSTRAINT support_tickets_message_present CHECK (
    message IS NOT NULL
    OR purged_at IS NOT NULL
  ),
  CONSTRAINT support_tickets_entity_pair CHECK ((entity_type IS NULL) = (entity_id IS NULL)),
  CONSTRAINT support_tickets_reference_unique UNIQUE (project_id, reference),
  CONSTRAINT support_tickets_client_token_unique UNIQUE (project_id, client_token)
);

-- The queue's order within a project and status. It leads with project_id, so it also serves the project's foreign key.
CREATE INDEX idx_support_tickets_queue ON public.support_tickets (project_id, status, created_at, id);

CREATE INDEX idx_support_tickets_reporter ON public.support_tickets (reporter_user_id);

CREATE INDEX idx_support_tickets_resolved_by ON public.support_tickets (resolved_by);

-- The tickets the retention purge may erase.
CREATE INDEX idx_support_tickets_purge ON public.support_tickets (resolved_at)
WHERE
  purged_at IS NULL
  AND status <> 'open';

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

-- Supabase's default privileges give every API role every privilege on a new public table, so each is revoked by name; the service role keeps SELECT.
REVOKE ALL ON TABLE public.support_tickets
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
SELECT
  ON TABLE public.support_tickets TO service_role;

CREATE TRIGGER update_support_tickets_updated_at
BEFORE UPDATE ON public.support_tickets FOR EACH ROW WHEN (
  (
    OLD.status,
    OLD.category,
    OLD.message,
    OLD.resolution_note,
    OLD.resolved_at,
    OLD.resolved_by
  ) IS DISTINCT FROM (
    NEW.status,
    NEW.category,
    NEW.message,
    NEW.resolution_note,
    NEW.resolved_at,
    NEW.resolved_by
  )
)
EXECUTE FUNCTION public.update_updated_at ();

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

CREATE OR REPLACE FUNCTION public.enforce_feedback_shape () RETURNS TRIGGER LANGUAGE plpgsql
SET
  search_path = '' AS $$
BEGIN
  IF NEW.rating IS NOT NULL AND NEW.rating NOT BETWEEN 1 AND 5 THEN
    RAISE EXCEPTION 'A feedback rating is from 1 to 5'
      USING ERRCODE = 'check_violation',
            SCHEMA = 'public',
            TABLE = 'feedback',
            COLUMN = 'rating';
  END IF;

  IF char_length(NEW.description) > 4000 THEN
    RAISE EXCEPTION 'A feedback description is at most 4000 characters' USING ERRCODE = '22023';
  END IF;

  IF char_length(NEW.url) > 256 THEN
    RAISE EXCEPTION 'A feedback url is at most 256 characters' USING ERRCODE = '22023';
  END IF;

  IF char_length(NEW.user_agent) > 512 THEN
    RAISE EXCEPTION 'A feedback user agent is at most 512 characters' USING ERRCODE = '22023';
  END IF;

  IF NEW.date NOT BETWEEN now() - interval '1 day' AND now() + interval '1 day' THEN
    NEW.date := now();
  END IF;

  RETURN NEW;
END;
$$;

-- Not an RPC. A trigger fires whatever EXECUTE its function carries, so nothing is lost by revoking it from the API roles.
REVOKE
EXECUTE ON FUNCTION public.enforce_feedback_shape ()
FROM
  PUBLIC,
  anon,
  authenticated;

CREATE TRIGGER enforce_feedback_shape
BEFORE INSERT ON public.feedback FOR EACH ROW
EXECUTE FUNCTION public.enforce_feedback_shape ();

--------------------------------------------------------------------------------
-- private.support_ticket_row: one ticket as the admin queue answers it
--
-- `{ "id", "reference", "version", "created_at", "status", "category", "message", "reply_email", "reply_verified", "reporter_signed_in", "entity", "context", "user_agent", "notified_at", "notify_state", "resolved_at", "resolution_note", "purged" }`. `version` is `to_jsonb(updated_at)`, the row version admin_resolve_support_tickets compares. `entity` is `{ "type", "id", "name" }`, the name a candidate's first and last name as one string and another entity's localized name, NULL when the entity is gone; or NULL when the ticket names none. No user id and no address but the reporter's own typed reply address is in it.
--
-- admin_support_tickets and admin_support_tickets_across both build their rows with it, so the two answer the same object for a ticket. It runs as its caller, those two definer functions, so no API role holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.support_ticket_row (t public.support_tickets) RETURNS jsonb LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT jsonb_build_object(
    'id', t.id,
    'reference', t.reference,
    'version', to_jsonb(t.updated_at),
    'created_at', t.created_at,
    'status', t.status,
    'category', t.category,
    'message', t.message,
    'reply_email', t.reply_email,
    'reply_verified', t.reply_verified,
    'reporter_signed_in', t.reporter_user_id IS NOT NULL,
    'entity', CASE
      WHEN t.entity_type IS NULL THEN NULL
      ELSE jsonb_build_object(
        'type', t.entity_type,
        'id', t.entity_id,
        'name', CASE t.entity_type
          WHEN 'candidate' THEN (SELECT to_jsonb(concat_ws(' ', c.first_name, c.last_name)) FROM public.candidates c WHERE c.id = t.entity_id)
          WHEN 'organization' THEN (SELECT o.name FROM public.organizations o WHERE o.id = t.entity_id)
          WHEN 'faction' THEN (SELECT f.name FROM public.factions f WHERE f.id = t.entity_id)
          WHEN 'alliance' THEN (SELECT a.name FROM public.alliances a WHERE a.id = t.entity_id)
        END)
    END,
    'context', t.context,
    'user_agent', t.user_agent,
    'notified_at', t.notified_at,
    'notify_state', t.notify_state,
    'resolved_at', t.resolved_at,
    'resolution_note', t.resolution_note,
    'purged', t.purged_at IS NOT NULL);
$$;

-- PostgreSQL gives PUBLIC EXECUTE on every new function, and the blanket grant on the `private` schema in 301-auth-functions.sql does not reach a function defined after it, so the REVOKE names every role.
REVOKE
EXECUTE ON FUNCTION private.support_ticket_row (public.support_tickets)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- admin_support_tickets: one page of a project's support tickets, oldest first
--
-- Arguments: the project; the status, null for every status or one of `open`, `resolved` and `spam`; the category, null for every category or one of the closed list; a free-text query; the offset, at least 0; and the page size, clamped to 1..50. An unknown status or category raises 22023, asked first; then a caller who does not hold `feedback.read` on the project, or a NULL project, is refused with 42501, before anything about the project is read.
--
-- The query matches, case-insensitively and as a literal substring compared with strpos, the reference, the ticket id, the category, the message and the reply address.
--
-- Returns `{ "rows", "total", "may_resolve", "opted_in", "may_opt_in", "default_locale" }`: the page, ordered by `created_at` and id, each row private.support_ticket_row's; the number of tickets that pass the filters; whether the caller may resolve and delete them, holding `feedback.manage` on the project; whether the caller has opted in to the project's ticket notifications, and whether they may, holding a direct project-admin grant on it (public.set_admin_contact_opt_in's rule); and the project's default locale. It writes nothing.
--
-- admin_support_tickets_across answers the same row for a ticket; 99-support-queue.test.sql pins the two equal for one project, so a change to one is a change to both.
--
-- SECURITY DEFINER because no API role reads public.support_tickets. `authenticated` alone holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_support_tickets (
  p_project_id uuid,
  p_status text,
  p_category text,
  p_search text,
  p_offset integer,
  p_limit integer
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 50);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_search text := NULLIF(lower(btrim(p_search)), '');
  v_uid uuid := auth.uid();
BEGIN
  IF p_status IS NOT NULL AND p_status NOT IN ('open', 'resolved', 'spam') THEN
    RAISE EXCEPTION 'admin_support_tickets: unknown status' USING ERRCODE = '22023';
  END IF;

  IF p_category IS NOT NULL AND p_category NOT IN ('sign-in', 'registration', 'profile', 'nominations', 'results', 'technical-error', 'accessibility', 'other') THEN
    RAISE EXCEPTION 'admin_support_tickets: unknown category' USING ERRCODE = '22023';
  END IF;

  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'feedback.read'), false) THEN
    RAISE EXCEPTION 'admin_support_tickets: not permitted' USING ERRCODE = '42501';
  END IF;

  RETURN (
    WITH matched AS (
      SELECT t
      FROM public.support_tickets t
      WHERE t.project_id = p_project_id
        AND (p_status IS NULL OR t.status = p_status)
        AND (p_category IS NULL OR t.category = p_category)
        AND (v_search IS NULL OR strpos(lower(concat_ws(E'\n', t.reference, t.id::text, t.category, t.message, t.reply_email)), v_search) > 0)
    ), page AS (
      SELECT matched.t
      FROM matched
      ORDER BY (matched.t).created_at, (matched.t).id
      LIMIT v_limit OFFSET v_offset
    )
    SELECT jsonb_build_object(
      'rows', COALESCE((
        SELECT jsonb_agg(private.support_ticket_row(page.t) ORDER BY (page.t).created_at, (page.t).id)
        FROM page
      ), '[]'::jsonb),
      'total', (SELECT count(*) FROM matched),
      'may_resolve', COALESCE(public.user_can('project', p_project_id, 'feedback.manage'), false),
      'opted_in', EXISTS (
        SELECT 1 FROM private.admin_contact_opt_ins o WHERE o.project_id = p_project_id AND o.user_id = v_uid
      ),
      'may_opt_in', EXISTS (
        SELECT 1
        FROM public.grants g
        WHERE g.user_id = v_uid
          AND g.scope = 'project'
          AND g.role = 'admin'
          AND g.target_id = p_project_id
      ),
      'default_locale', public.project_default_locale(p_project_id))
  );
END;
$$;

-- Supabase's default privileges grant EXECUTE on a new public function to every API role, so the REVOKE names anon and the service role as well as PUBLIC.
REVOKE
EXECUTE ON FUNCTION public.admin_support_tickets (uuid, text, text, text, integer, integer)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.admin_support_tickets (uuid, text, text, text, integer, integer) TO authenticated;

--------------------------------------------------------------------------------
-- admin_support_tickets_across: one page of support tickets over many projects, oldest first
--
-- Arguments: the projects, null for every project or a list (a NULL entry and a repeated id are ignored); the status, the category, the query, the offset and the page size of admin_support_tickets, with its 22023 for an unknown status or category.
--
-- The working set is the projects asked for where the caller holds `feedback.read`, computed once before the query. A project outside it, listed or not, existing or not, contributes no row and raises nothing, so the reply tells no one which project ids exist.
--
-- Returns `{ "rows", "total", "projects" }`: the page, ordered by `created_at` and id across every project of the working set, each `{ "project_id", "ticket" }`, `ticket` being private.support_ticket_row's object, which admin_support_tickets answers for the same ticket (99-support-queue.test.sql pins the two equal for one project); the number of tickets that pass the filters; and the working set, ordered by name and id, each `{ "id", "name", "default_locale", "may_resolve" }`, `may_resolve` holding `feedback.manage` there. An empty working set answers `{ "rows": [], "total": 0, "projects": [] }`. It writes nothing.
--
-- SECURITY DEFINER because no API role reads public.support_tickets. `authenticated` alone holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_support_tickets_across (
  p_project_ids uuid[],
  p_status text,
  p_category text,
  p_search text,
  p_offset integer,
  p_limit integer
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 50);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_search text := NULLIF(lower(btrim(p_search)), '');
  v_projects uuid[];
BEGIN
  IF p_status IS NOT NULL AND p_status NOT IN ('open', 'resolved', 'spam') THEN
    RAISE EXCEPTION 'admin_support_tickets_across: unknown status' USING ERRCODE = '22023';
  END IF;

  IF p_category IS NOT NULL AND p_category NOT IN ('sign-in', 'registration', 'profile', 'nominations', 'results', 'technical-error', 'accessibility', 'other') THEN
    RAISE EXCEPTION 'admin_support_tickets_across: unknown category' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(array_agg(p.id ORDER BY p.id), '{}')
  INTO v_projects
  FROM public.projects p
  WHERE (p_project_ids IS NULL OR p.id = ANY (p_project_ids))
    AND COALESCE(public.user_can('project', p.id, 'feedback.read'), false);

  IF cardinality(v_projects) = 0 THEN
    RETURN jsonb_build_object('rows', '[]'::jsonb, 'total', 0, 'projects', '[]'::jsonb);
  END IF;

  RETURN (
    WITH matched AS (
      SELECT t
      FROM public.support_tickets t
      WHERE t.project_id = ANY (v_projects)
        AND (p_status IS NULL OR t.status = p_status)
        AND (p_category IS NULL OR t.category = p_category)
        AND (v_search IS NULL OR strpos(lower(concat_ws(E'\n', t.reference, t.id::text, t.category, t.message, t.reply_email)), v_search) > 0)
    ), page AS (
      SELECT matched.t
      FROM matched
      ORDER BY (matched.t).created_at, (matched.t).id
      LIMIT v_limit OFFSET v_offset
    )
    SELECT jsonb_build_object(
      'rows', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object('project_id', (page.t).project_id, 'ticket', private.support_ticket_row(page.t))
          ORDER BY (page.t).created_at, (page.t).id)
        FROM page
      ), '[]'::jsonb),
      'total', (SELECT count(*) FROM matched),
      'projects', (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', p.id,
            'name', p.name,
            'default_locale', public.project_default_locale(p.id),
            'may_resolve', COALESCE(public.user_can('project', p.id, 'feedback.manage'), false))
          ORDER BY p.name, p.id)
        FROM public.projects p
        WHERE p.id = ANY (v_projects)
      ))
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_support_tickets_across (uuid[], text, text, text, integer, integer)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.admin_support_tickets_across (uuid[], text, text, text, integer, integer) TO authenticated;

ALTER TABLE public.admin_audit_log
DROP CONSTRAINT admin_audit_log_scope_action_check;

ALTER TABLE public.admin_audit_log
ADD CONSTRAINT admin_audit_log_scope_action_check CHECK (
  entity_id IS NOT NULL
  OR action IN (
    'grant.claim',
    'grant.revoke',
    'grant.assign',
    'invitation.insert',
    'invitation.delete',
    'project.create',
    'project.status',
    'domain.insert',
    'domain.primary',
    'domain.verify',
    'domain.unverify',
    'domain.delete',
    'settings.write',
    'customization.write',
    'project.features',
    'contact.opt_in',
    'project.locales',
    'support.resolve',
    'support.delete'
  )
);

--------------------------------------------------------------------------------
-- private.purge_support_tickets: erase the personal fields of the tickets past their retention
--
-- Erases `message`, `reply_email`, `user_agent`, the reporter's account (`reporter_user_id`) and the entity pair, empties `context` and sets `purged_at` on every resolved or spam ticket resolved more than 180 days ago and not yet purged, and answers how many it erased. An open ticket is never purged. Erasing the message moves the row version, as an admin's listed content has changed.
--
-- public.file_support_ticket calls it before each insert, and public.purge_support_tickets for the service role; both are owner-owned definer functions, so no API role holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.purge_support_tickets () RETURNS integer LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE public.support_tickets t
  SET message = NULL,
      reply_email = NULL,
      user_agent = NULL,
      reporter_user_id = NULL,
      entity_type = NULL,
      entity_id = NULL,
      context = '{}'::jsonb,
      purged_at = now()
  WHERE t.status IN ('resolved', 'spam')
    AND t.resolved_at < now() - interval '180 days'
    AND t.purged_at IS NULL;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- PostgreSQL gives PUBLIC EXECUTE on every new function, and the blanket grant on the `private` schema in 301-auth-functions.sql does not reach a function defined after it, so the REVOKE names every role.
REVOKE
EXECUTE ON FUNCTION private.purge_support_tickets ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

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

  -- 6. The retention purge.
  PERFORM private.purge_support_tickets();

  -- 7. The insert.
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


--------------------------------------------------------------------------------
-- admin_resolve_support_tickets: resolve, reopen or mark as spam some of a project's tickets
--
-- Arguments: the project; the items, a JSON array of 1 to 50 `{ "id", "version" }`, `version` being the row's `version` as the queue answered it; the status, one of `open`, `resolved` and `spam`; and a note of at most 2,000 characters or NULL. A malformed argument raises 22023, asked first; then a caller who does not hold `feedback.manage` on the project, or a NULL project, is refused with 42501.
--
-- Answers one `{ "id", "outcome" }` per item, in the items' order: `missing` when the id names no ticket of the project, `changed` when the ticket's version is no longer the one given (nothing is written to it), `done` otherwise. A `resolved` or `spam` status sets `resolved_at` to now and `resolved_by` to the caller; `open` clears both. The note replaces the stored one only when it is given.
--
-- Each ticket whose columns the call changed gets one `support.resolve` row of public.admin_audit_log: `fields` the names of the changed columns, `details` `{ "ticket_id", "status" }`, never the note or an address.
--
-- SECURITY DEFINER because no API role writes public.support_tickets. `authenticated` alone holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_resolve_support_tickets (
  p_project_id uuid,
  p_items jsonb,
  p_status text,
  p_note text
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_item jsonb;
  v_id uuid;
  v_ticket public.support_tickets;
  v_resolved_at timestamptz;
  v_resolved_by uuid;
  v_note text;
  v_fields text[];
  v_out jsonb := '[]'::jsonb;
BEGIN
  IF p_status IS NULL OR p_status NOT IN ('open', 'resolved', 'spam') THEN
    RAISE EXCEPTION 'admin_resolve_support_tickets: unknown status' USING ERRCODE = '22023';
  END IF;

  IF p_note IS NOT NULL AND char_length(p_note) > 2000 THEN
    RAISE EXCEPTION 'admin_resolve_support_tickets: the note is at most 2000 characters' USING ERRCODE = '22023';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'admin_resolve_support_tickets: 1 to 50 items' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_items) AS e (value)
    WHERE jsonb_typeof(e.value) <> 'object'
      OR jsonb_typeof(e.value -> 'id') IS DISTINCT FROM 'string'
      OR (e.value ->> 'id') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      OR NOT (e.value ? 'version')
  ) THEN
    RAISE EXCEPTION 'admin_resolve_support_tickets: each item is an id and a version' USING ERRCODE = '22023';
  END IF;

  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'feedback.manage'), false) THEN
    RAISE EXCEPTION 'admin_resolve_support_tickets: not permitted' USING ERRCODE = '42501';
  END IF;

  IF p_status = 'open' THEN
    v_resolved_at := NULL;
    v_resolved_by := NULL;
  ELSE
    v_resolved_at := now();
    v_resolved_by := v_uid;
  END IF;

  FOR v_item IN SELECT e.value FROM jsonb_array_elements(p_items) AS e (value) LOOP
    v_id := (v_item ->> 'id')::uuid;

    SELECT * INTO v_ticket
    FROM public.support_tickets t
    WHERE t.id = v_id AND t.project_id = p_project_id
    FOR UPDATE;

    IF NOT FOUND THEN
      v_out := v_out || jsonb_build_array(jsonb_build_object('id', v_id, 'outcome', 'missing'));
      CONTINUE;
    END IF;

    IF to_jsonb(v_ticket.updated_at) IS DISTINCT FROM v_item -> 'version' THEN
      v_out := v_out || jsonb_build_array(jsonb_build_object('id', v_id, 'outcome', 'changed'));
      CONTINUE;
    END IF;

    v_note := COALESCE(p_note, v_ticket.resolution_note);
    v_fields := ARRAY[]::text[];
    IF v_ticket.status IS DISTINCT FROM p_status THEN
      v_fields := v_fields || 'status'::text;
    END IF;
    IF v_ticket.resolved_at IS DISTINCT FROM v_resolved_at THEN
      v_fields := v_fields || 'resolved_at'::text;
    END IF;
    IF v_ticket.resolved_by IS DISTINCT FROM v_resolved_by THEN
      v_fields := v_fields || 'resolved_by'::text;
    END IF;
    IF v_ticket.resolution_note IS DISTINCT FROM v_note THEN
      v_fields := v_fields || 'resolution_note'::text;
    END IF;

    IF cardinality(v_fields) > 0 THEN
      UPDATE public.support_tickets t
      SET status = p_status,
          resolved_at = v_resolved_at,
          resolved_by = v_resolved_by,
          resolution_note = v_note
      WHERE t.id = v_id;

      PERFORM private.audit_append(
        v_uid,
        p_project_id,
        NULL,
        'support.resolve',
        v_fields,
        jsonb_build_object('ticket_id', v_id, 'status', p_status),
        NULL
      );
    END IF;

    v_out := v_out || jsonb_build_array(jsonb_build_object('id', v_id, 'outcome', 'done'));
  END LOOP;

  RETURN v_out;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_resolve_support_tickets (uuid, jsonb, text, text)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.admin_resolve_support_tickets (uuid, jsonb, text, text) TO authenticated;

--------------------------------------------------------------------------------
-- admin_delete_support_tickets: delete some of a project's tickets
--
-- Arguments: the project and 1 to 50 ticket ids (a NULL entry is ignored; otherwise 22023, asked first); a caller who does not hold `feedback.manage` on the project, or a NULL project, is refused with 42501. Deletes the listed tickets of the project, and no other project's, and answers how many it deleted. Each deleted ticket gets one `support.delete` row of public.admin_audit_log with `details` `{ "ticket_id" }`.
--
-- SECURITY DEFINER because no API role writes public.support_tickets. `authenticated` alone holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_delete_support_tickets (p_project_id uuid, p_ids uuid[]) RETURNS integer LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_deleted uuid[];
BEGIN
  IF p_ids IS NULL OR COALESCE(cardinality(array_remove(p_ids, NULL)), 0) NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'admin_delete_support_tickets: 1 to 50 ids' USING ERRCODE = '22023';
  END IF;

  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'feedback.manage'), false) THEN
    RAISE EXCEPTION 'admin_delete_support_tickets: not permitted' USING ERRCODE = '42501';
  END IF;

  WITH gone AS (
    DELETE FROM public.support_tickets t
    WHERE t.project_id = p_project_id AND t.id = ANY (p_ids)
    RETURNING t.id
  )
  SELECT COALESCE(array_agg(gone.id ORDER BY gone.id), '{}') INTO v_deleted FROM gone;

  PERFORM private.audit_append(v_uid, p_project_id, NULL, 'support.delete', NULL, jsonb_build_object('ticket_id', d.id), NULL)
  FROM unnest(v_deleted) AS d (id);

  RETURN cardinality(v_deleted);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_delete_support_tickets (uuid, uuid[])
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.admin_delete_support_tickets (uuid, uuid[]) TO authenticated;

--------------------------------------------------------------------------------
-- public.purge_support_tickets: run the retention purge now
--
-- Calls private.purge_support_tickets and answers how many tickets it erased. For the service role alone, so an operator can run the purge on a deployment where no ticket has been filed for a while; every filing runs it anyway.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.purge_support_tickets () RETURNS integer LANGUAGE sql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT private.purge_support_tickets();
$$;

REVOKE
EXECUTE ON FUNCTION public.purge_support_tickets ()
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.purge_support_tickets () TO service_role;

--------------------------------------------------------------------------------
-- private.support_notify_enqueue: ask support-notify to notify the project of one ticket
--
-- Queues one pg_net request, `POST <storage_config.supabase_url>/functions/v1/support-notify` with the body `{"ticket_id": <id>}` and nothing else, so no personal data travels in the request or sits in pg_net's queue. The key header is delete_storage_object's: `storage_config.secret_key` as `apikey` for a value beginning `sb_`, as `Authorization: Bearer` otherwise. The timeout is 60 seconds, room for a few recipients at the mailer's 10-second SMTP timeout each; a request cut off past it leaves the ticket `sending`, which a later claim takes again after ten minutes.
--
-- pg_net queues the request in the filing's transaction, so a filing rolled back sends nothing. A missing `supabase_url` or `secret_key` row, or any pg_net error, raises a WARNING and queues nothing, and the ticket is filed all the same: it waits in the queue unnotified.
--
-- The request carries the service role's key, so no API role may execute this: only the support_ticket_notify trigger calls it, as the owner.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.support_notify_enqueue (p_ticket_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  base_url text;
  secret_key text;
BEGIN
  SELECT value INTO base_url FROM public.storage_config WHERE key = 'supabase_url';
  SELECT value INTO secret_key FROM public.storage_config WHERE key = 'secret_key';

  IF base_url IS NULL OR secret_key IS NULL THEN
    RAISE WARNING 'Support notification skipped: missing supabase_url or secret_key in storage_config';
    RETURN;
  END IF;

  PERFORM net.http_post(
    url := base_url || '/functions/v1/support-notify',
    body := jsonb_build_object('ticket_id', p_ticket_id),
    headers := jsonb_build_object('Content-Type', 'application/json') || CASE
      WHEN left(secret_key, 3) = 'sb_' THEN jsonb_build_object('apikey', secret_key)
      ELSE jsonb_build_object('Authorization', 'Bearer ' || secret_key)
    END,
    timeout_milliseconds := 60000
  );
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Support notification request failed for ticket %: %', p_ticket_id, SQLERRM;
END;
$$;

-- PostgreSQL gives PUBLIC EXECUTE on every new function, and the blanket grant on the `private` schema in 301-auth-functions.sql does not reach a function defined after it, so the REVOKE names every role.
REVOKE
EXECUTE ON FUNCTION private.support_notify_enqueue (uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- support_ticket_notify: queue the notification request of each new ticket
--
-- AFTER INSERT on public.support_tickets, once per row: calls private.support_notify_enqueue with the new ticket's id. The only writer is the owner's code, so it runs as the owner. The support-notify Edge Function it calls is deployed with the other functions, separately from the schema.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.support_ticket_notify () RETURNS trigger LANGUAGE plpgsql
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.support_notify_enqueue(NEW.id);
  RETURN NULL;
END;
$$;

-- Not an RPC. A trigger fires whatever EXECUTE its function carries, so nothing is lost by revoking it from the API roles.
REVOKE
EXECUTE ON FUNCTION public.support_ticket_notify ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE TRIGGER support_ticket_notify
AFTER INSERT ON public.support_tickets FOR EACH ROW
EXECUTE FUNCTION public.support_ticket_notify ();

--------------------------------------------------------------------------------
-- support_ticket_claim_notification: claim one ticket's notification and hand its recipients to the sender
--
-- The only function that hands a recipient address to anything, and only to the service role: the support-notify Edge Function calls it with the id the trigger's request carried. Under a row lock on the ticket it answers one of:
-- - `{ "state": "done" }` for an unknown ticket, with no project;
-- - `{ "state": "done", "project_id" }` for a ticket that is not open, or whose notification was sent (`notified_at` set and `notify_state` `sent`) or claimed less than ten minutes ago;
-- - `{ "state": "no-recipient", "project_id" }` when the project has no recipient: `notify_state` becomes `no-recipient`, `notified_at` stays NULL and the ticket waits in the queue;
-- - `{ "state": "deferred", "project_id" }` when the project's notification ceiling is spent: `notify_state` becomes `deferred` and `notified_at` stays NULL;
-- - `{ "state": "send", "project_id", "recipients", "waiting", "ticket" }` otherwise: `notified_at` becomes the claim time and `notify_state` `sending`.
--
-- The recipients are private.project_contact_recipients (the opted-in project admins) followed by the explicit contact of public.project_admin_contact, de-duplicated ignoring case, the first spelling kept, in that order. `waiting` counts the project's other open tickets created earlier with `notified_at` NULL. `ticket` is `{ "id", "reference", "category", "message", "reply_email", "reply_verified", "app", "route_id", "locale", "build", "entity_type", "entity_id", "created_at" }`, its `app`, `route_id`, `locale` and `build` read from the context.
--
-- The ceiling is the take `support-mail:<project>` of private.access_throttle, ten per hour, made only on the send path and followed by the sweep of its key form.
--
-- A `sending` ticket whose claim is more than ten minutes old is claimed again: the sender was cut off before it reported, so the state is never a dead end. The sender reports with support_ticket_notification_sent or support_ticket_notification_failed.
--
-- It writes only `notified_at` and `notify_state`, so the row version does not move and no admin's listed version becomes stale.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.support_ticket_claim_notification (p_ticket_id uuid) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_ticket public.support_tickets;
  v_recipients text[];
  v_key text;
  v_admitted boolean;
  v_waiting integer;
BEGIN
  SELECT * INTO v_ticket
  FROM public.support_tickets t
  WHERE t.id = p_ticket_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('state', 'done');
  END IF;

  IF v_ticket.status <> 'open'
    OR (
      v_ticket.notified_at IS NOT NULL
      AND NOT (v_ticket.notify_state = 'sending' AND v_ticket.notified_at <= now() - interval '10 minutes')
    )
  THEN
    RETURN jsonb_build_object('state', 'done', 'project_id', v_ticket.project_id);
  END IF;

  SELECT COALESCE(array_agg(d.address ORDER BY d.position), '{}'::text[])
  INTO v_recipients
  FROM (
    SELECT DISTINCT ON (lower(a.address)) a.address, a.position
    FROM unnest(
      private.project_contact_recipients(v_ticket.project_id)
        || ARRAY[public.project_admin_contact(v_ticket.project_id) ->> 'email']
    ) WITH ORDINALITY AS a (address, position)
    WHERE btrim(COALESCE(a.address, '')) <> ''
    ORDER BY lower(a.address), a.position
  ) d;

  IF cardinality(v_recipients) = 0 THEN
    UPDATE public.support_tickets t
    SET notified_at = NULL,
        notify_state = 'no-recipient'
    WHERE t.id = p_ticket_id;
    RETURN jsonb_build_object('state', 'no-recipient', 'project_id', v_ticket.project_id);
  END IF;

  v_key := 'support-mail:' || v_ticket.project_id::text;
  v_admitted := private.access_throttle_take(v_key, 10, interval '1 hour');
  PERFORM private.access_throttle_sweep('support-mail:', v_key, interval '1 hour');
  IF NOT v_admitted THEN
    UPDATE public.support_tickets t
    SET notified_at = NULL,
        notify_state = 'deferred'
    WHERE t.id = p_ticket_id;
    RETURN jsonb_build_object('state', 'deferred', 'project_id', v_ticket.project_id);
  END IF;

  SELECT count(*)::integer
  INTO v_waiting
  FROM public.support_tickets t
  WHERE t.project_id = v_ticket.project_id
    AND t.id <> v_ticket.id
    AND t.status = 'open'
    AND t.notified_at IS NULL
    AND t.created_at < v_ticket.created_at;

  UPDATE public.support_tickets t
  SET notified_at = now(),
      notify_state = 'sending'
  WHERE t.id = p_ticket_id;

  RETURN jsonb_build_object(
    'state', 'send',
    'project_id', v_ticket.project_id,
    'recipients', to_jsonb(v_recipients),
    'waiting', v_waiting,
    'ticket', jsonb_build_object(
      'id', v_ticket.id,
      'reference', v_ticket.reference,
      'category', v_ticket.category,
      'message', v_ticket.message,
      'reply_email', v_ticket.reply_email,
      'reply_verified', v_ticket.reply_verified,
      'app', v_ticket.context -> 'app',
      'route_id', v_ticket.context -> 'route_id',
      'locale', v_ticket.context -> 'locale',
      'build', v_ticket.context -> 'build',
      'entity_type', v_ticket.entity_type,
      'entity_id', v_ticket.entity_id,
      'created_at', v_ticket.created_at));
END;
$$;

-- The addresses go to the sending function and to no client, so the service role alone holds EXECUTE. Supabase's default privileges grant EXECUTE on a new public function to every API role, so the REVOKE names anon and authenticated as well as PUBLIC.
REVOKE
EXECUTE ON FUNCTION public.support_ticket_claim_notification (uuid)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.support_ticket_claim_notification (uuid) TO service_role;

--------------------------------------------------------------------------------
-- support_ticket_notification_sent: record that a claimed ticket's notification went out
--
-- Sets `notify_state` to `sent` on a ticket that is `sending`, and does nothing otherwise. support-notify calls it once at least one recipient's mail was accepted. `notified_at` keeps the claim time; the row version does not move. For the service role alone.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.support_ticket_notification_sent (p_ticket_id uuid) RETURNS void LANGUAGE sql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
  UPDATE public.support_tickets t
  SET notify_state = 'sent'
  WHERE t.id = p_ticket_id
    AND t.notify_state = 'sending';
$$;

REVOKE
EXECUTE ON FUNCTION public.support_ticket_notification_sent (uuid)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.support_ticket_notification_sent (uuid) TO service_role;

--------------------------------------------------------------------------------
-- support_ticket_notification_failed: release a claimed ticket whose notification did not go out
--
-- Sets `notified_at` to NULL and `notify_state` to `failed` on a ticket that is `sending`, and does nothing otherwise, so a later claim may take it again. support-notify calls it when no recipient's mail was accepted, or when it does not serve the ticket's project. The row version does not move. For the service role alone.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.support_ticket_notification_failed (p_ticket_id uuid) RETURNS void LANGUAGE sql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
  UPDATE public.support_tickets t
  SET notified_at = NULL,
      notify_state = 'failed'
  WHERE t.id = p_ticket_id
    AND t.notify_state = 'sending';
$$;

REVOKE
EXECUTE ON FUNCTION public.support_ticket_notification_failed (uuid)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.support_ticket_notification_failed (uuid) TO service_role;
