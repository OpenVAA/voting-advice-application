-- Support tickets: the requests for help a voter, a contestant or an administrator files from inside the app
--
-- A row is one request in one project. It is created only through public.file_support_ticket (513-support-ticket-rpcs.sql), which sets the project, the time, the status, the reporter (`auth.uid()`, NULL for an anonymous caller) and an entity only when the caller edits it, and refuses what these CHECKs would refuse before the table sees it; the CHECKs carry every cap again, so the table itself refuses an oversized value whoever writes it. The admin queue, resolve, delete, purge and notification functions of the same file read, update and delete it, as their owner.
--
-- `reference` is eight random Crockford base32 characters, unique in the project, which the reporter is shown as a receipt; `id` stays the key. `client_token` is the token the form gives a request, unique in the project, so a retried filing with the same token answers the first ticket's reference and writes nothing. `reply_verified` is true only when a signed-in reporter typed their own confirmed account address.
--
-- `updated_at` is the row version an admin's bulk action compares, so it moves only when an admin-facing column changes (`status`, `category`, `message`, `resolution_note`, `resolved_at`, `resolved_by`): the notification bookkeeping (`notify_claimed_at`, `notify_state`), written after filing by the notification functions, leaves it as it was, and an admin's listed version is not made stale by it.
--
-- Retention: the personal fields (`message`, `reply_email`, `user_agent`, `context`, `reporter_user_id`, the entity pair and `resolution_note`, which is free text about the reporter) of a resolved or spam ticket are erased 180 days after its resolution and `purged_at` is set; a note added to a purged ticket is erased by the next purge; an open ticket is kept. The tickets of a project go with the project.
--
-- Row-level security is on with no policy, and every API role's privileges are revoked: rows are written only by the owner's functions, and the service role, which bypasses row-level security, reads the table and does not write it. A cascade from public.projects or auth.users runs with the owner's rights.
--
-- Depends on:
-- - 000-enums.sql (public.entity_type)
-- - 010-utility-functions.sql (public.update_updated_at)
-- - 100-tenancy.sql (public.projects)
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
  -- When the sender claimed the notification; NULL when none is claimed or sent.
  notify_claimed_at timestamptz,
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
  -- A closed ticket has its resolution time, which the retention purge counts from; an open one has none.
  CONSTRAINT support_tickets_resolved_check CHECK ((status = 'open') = (resolved_at IS NULL)),
  -- A claim time stands exactly while a notification is being sent or was sent.
  CONSTRAINT support_tickets_notify_check CHECK (
    (notify_claimed_at IS NOT NULL) = COALESCE(notify_state IN ('sending', 'sent'), false)
  ),
  CONSTRAINT support_tickets_reference_unique UNIQUE (project_id, reference),
  CONSTRAINT support_tickets_client_token_unique UNIQUE (project_id, client_token)
);

-- The queue's order within a project and status. It leads with project_id, so it also serves the project's foreign key.
CREATE INDEX idx_support_tickets_queue ON public.support_tickets (project_id, status, created_at, id);

CREATE INDEX idx_support_tickets_reporter ON public.support_tickets (reporter_user_id);

CREATE INDEX idx_support_tickets_resolved_by ON public.support_tickets (resolved_by);

-- The tickets the retention purge may erase: a closed one not yet purged, or a purged one that was given a note since.
CREATE INDEX idx_support_tickets_purge ON public.support_tickets (resolved_at)
WHERE
  (
    purged_at IS NULL
    OR resolution_note IS NOT NULL
  )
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

CREATE TRIGGER set_updated_at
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
