--------------------------------------------------------------------------------
-- Support tickets
--
-- WHAT IT ADDS. public.support_tickets, one row per request for help filed in a project: a random eight-character reference and the form's client token, each unique in the project; the status (`open`, `resolved`, `spam`) and a category from a closed list; the message (1 to 4,000 characters, NULL only once purged), an optional reply address (at most 254 characters) and whether it is the signed-in reporter's own confirmed address; the reporter, NULL for an anonymous one, and an entity pair; the user agent (at most 512 characters) and a context object of at most 4,096 bytes in its text form; the notification bookkeeping (`notified_at`, `notify_state`); the resolution (`resolved_at`, `resolved_by`, a note of at most 2,000 characters) and `purged_at`. Every cap is a CHECK. Its tickets go with their project. Row-level security is on with no policy, every privilege of PUBLIC, anon, authenticated and the service role is revoked and SELECT is granted back to the service role. The row version `updated_at` moves only when an admin-facing column changes, through a trigger with a WHEN clause over those columns. public.file_support_ticket, SECURITY DEFINER, executable by anon and authenticated and not by the service role, is the table's only writer an API role can reach: it refuses a malformed argument or context with 22023, a NULL, unknown or archived project with OV105, and a caller past three tickets per ten minutes or a project past thirty per hour with OV107 (`support:` and `support-project:` keys of private.access_throttle); it answers a trap field or a fill time under three seconds with a reference and writes nothing, and a repeated client token with the first ticket's reference. public.admin_support_tickets and public.admin_support_tickets_across, SECURITY DEFINER, executable by authenticated alone, answer one page of a project's tickets, or of every project in the caller's working set, oldest first, to a holder of `feedback.read`, refusing an unknown status or category with 22023 and, per project, any other caller with 42501; both build their rows with private.support_ticket_row, which no API role executes.
--
-- WHAT IT CHANGES. public.feedback gains the BEFORE INSERT trigger enforce_feedback_shape: a new row's rating outside 1 to 5 is refused with 23514, a description over 4,000 characters, a url over 256 and a user agent over 512 with 22023, and a client `date` more than a day from the time of the insert is stored as that time. No stored row is rewritten and no CHECK is added to the table.
--
-- WHAT IT LEAVES. The rows of public.feedback, its columns and its other triggers; private.access_throttle, its take and sweep functions and the other key forms; private.feedback_client_ip; private.caller_entity_ids; every other table and function.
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
