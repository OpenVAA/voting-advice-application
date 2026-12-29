-- Mass mail from the Admin App: the mailings, who gets each one, and the daily limit
--
-- A mailing starts as a draft that names its group and holds its texts, or is an announcement, which has a fixed text and is started as it is made. Either start fixes the recipients and asks the `mass-mail` Edge Function, through pg_net, to send. Each run of the function claims one batch, sends it, records the outcomes and has the database ask for the next run, so no browser has to stay open. A recipient is claimed before the mail is handed over and never goes back once a send was tried, so nobody gets a second copy.
--
-- - mail_allowance(), mail_allowance_left(), mail_allowance_take() - the daily limits, for every function that mails many
-- - private.mailing_contacts() - the addresses of each contestant a mailing of a kind can reach
-- - private.mailing_addresses() - whom a mailing of a kind about the given contestants reaches
-- - private.mailing_variables() - the values a mail about each contestant can name
-- - private.project_locale_list() - the locales a project's stored list names, else the deployment's
-- - private.mailing_locale() - the stored language of a person when the project offers it, else the project's default
-- - private.mailing_digest() - a value that changes when the set of recipients does
-- - private.mailing_run_ended() - whether a run last heard of at a given time counts as ended
-- - private.mailing_run() - ask the mass-mail Edge Function for one run of a mailing
-- - private.mailing_checked() - the mailing of the project, after the check that the caller may mail
-- - admin_create_mailing(), admin_save_mailing(), admin_delete_mailing() - a draft
-- - private.mailing_summary() - a mailing as the Admin App lists it
-- - admin_list_mailings(), admin_get_mailing() - what a project has written and sent
-- - admin_stop_mailing(), admin_continue_mailing() - a mailing under way
-- - private.mailing_group() - the contestants a mailing's group holds now
-- - private.mailing_begin() - fix a mailing's recipients and ask for its first run
-- - admin_mailing_audience(), admin_mailing_start(), admin_announcement_start() - for the contestant-admin Edge Function
-- - private.mailing_finish() - mark a mailing sent once no recipient is waiting or being sent to
-- - mailing_claim(), mailing_record() - for the mass-mail Edge Function
--
-- Depends on:
-- - 109-deployment-settings.sql
-- - 301-auth-functions.sql (private.entity_project_id), 305-invitations.sql (private.project_account_id), 308-account-limits.sql (private.account_limit), 400-storage.sql (private.edge_function_request)
-- - 502-email-helpers.sql (private.localized_in_locales), 506-invitation-rpcs.sql (private.email_hash)
-- - 507-admin-contestant-rpcs.sql (private.audit_record_as, private.shown_email, private.announcement_addresses), 508-admin-contestant-service-rpcs.sql (private.admin_contestant_matches, private.admin_contestant_filter_check)
-- - 510-tenancy-rpcs.sql (private.require_project_permission)
--------------------------------------------------------------------------------
-- mailings: one mail to many contestants
--
-- `kind` says what is sent and to whom:
-- - `message`: the texts an administrator writes, to accounts and open email invitations alike. A draft until it is started.
-- - `announcement`: the fixed mail that tells invited people where to ask for a sign-in link, to open email invitations alone. It is started as it is made, so it is never a draft and holds no `templates`; its id is the one the page gave its request.
--
-- `group_ids` names the group, or `group_filters` with `group_query` describes it as the contestant list does; the latter is read again at every preview and at the start. `templates` holds `{ "<locale>": { "subject", "body" } }`.
--
-- Only the SECURITY DEFINER functions of this file read or write the three tables: row-level security is enabled with no policy and every API role's privileges are revoked.
--------------------------------------------------------------------------------
CREATE TABLE private.mailings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'message' CHECK (kind IN ('message', 'announcement')),
  entity_type public.entity_type NOT NULL CHECK (entity_type IN ('candidate', 'organization')),
  group_ids uuid[],
  group_query text,
  group_filters jsonb,
  templates jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sending', 'sent', 'stopped')),
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  started_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  started_at timestamptz,
  -- When a batch was last asked for, claimed or recorded.
  active_at timestamptz,
  finished_at timestamptz,
  CONSTRAINT mailings_group_check CHECK ((group_ids IS NULL) <> (group_filters IS NULL)),
  CONSTRAINT mailings_announcement_check CHECK (
    kind = 'message'
    OR (
      status <> 'draft'
      AND group_ids IS NOT NULL
    )
  )
);

CREATE INDEX idx_mailings_project_id ON private.mailings (project_id, created_at DESC);

CREATE INDEX idx_mailings_created_by ON private.mailings (created_by);

CREATE INDEX idx_mailings_started_by ON private.mailings (started_by);

--------------------------------------------------------------------------------
-- mailing_recipients: whom a started mailing goes to, one row per address
--
-- The address is stored hashed (private.email_hash) and read again from the account or the invitation when the mail is sent. `status`:
-- - `waiting`: not yet tried; the only status a mail is sent from.
-- - `sending`: claimed by a run of the function.
-- - `sent`, `failed`: accepted or refused by the mail server; `code` is the failure's.
-- - `incomplete`: no language had a complete text, so nothing was sent.
-- - `gone`: the address no longer belongs to the contestant, so nothing was sent.
-- - `unknown`: the run that claimed it ended without a report; it may have been sent and is not sent again.
--------------------------------------------------------------------------------
CREATE TABLE private.mailing_recipients (
  mailing_id uuid NOT NULL REFERENCES private.mailings (id) ON DELETE CASCADE,
  email_hash text NOT NULL,
  position integer NOT NULL,
  entity_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'waiting' CHECK (
    status IN (
      'waiting',
      'sending',
      'sent',
      'failed',
      'incomplete',
      'gone',
      'unknown'
    )
  ),
  code text,
  claimed_at timestamptz,
  PRIMARY KEY (mailing_id, email_hash)
);

CREATE INDEX idx_mailing_recipients_status ON private.mailing_recipients (mailing_id, status, position);

--------------------------------------------------------------------------------
-- mail_allowance_takes: the mails each project's administrators sent to many in the last day
--
-- A row stays when its project is deleted, so that what was sent still counts against the account.
--------------------------------------------------------------------------------
CREATE TABLE private.mail_allowance_takes (
  id bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  project_id uuid REFERENCES public.projects (id) ON DELETE SET NULL,
  mailing_id uuid REFERENCES private.mailings (id) ON DELETE SET NULL,
  mails integer NOT NULL CHECK (mails >= 0),
  taken_at timestamptz NOT NULL DEFAULT now(),
  account_id uuid NOT NULL REFERENCES public.accounts (id) ON DELETE CASCADE
);

CREATE INDEX idx_mail_allowance_takes_project_id ON private.mail_allowance_takes (project_id, taken_at);

CREATE INDEX idx_mail_allowance_takes_account_id ON private.mail_allowance_takes (account_id, taken_at);

CREATE INDEX idx_mail_allowance_takes_mailing_id ON private.mail_allowance_takes (mailing_id);

ALTER TABLE private.mailings ENABLE ROW LEVEL SECURITY;

ALTER TABLE private.mailing_recipients ENABLE ROW LEVEL SECURITY;

ALTER TABLE private.mail_allowance_takes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.mailings,
private.mailing_recipients,
private.mail_allowance_takes
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- private.account_daily_mails: the mails all of an account's projects, those deleted since included, sent to many within the last 24 hours
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.account_daily_mails (p_account_id uuid) RETURNS bigint LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(sum(t.mails), 0)::bigint
  FROM private.mail_allowance_takes t
  WHERE t.account_id = p_account_id AND t.taken_at > now() - interval '24 hours';
$$;

--------------------------------------------------------------------------------
-- private.project_daily_mails: the mails a project sent to many within the last 24 hours
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.project_daily_mails (p_project_id uuid) RETURNS bigint LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(sum(t.mails), 0)::bigint
  FROM private.mail_allowance_takes t
  WHERE t.project_id = p_project_id AND t.taken_at > now() - interval '24 hours';
$$;

--------------------------------------------------------------------------------
-- mail_allowance: what a project may still send to many within the last 24 hours, and under which limit
--
-- Two limits hold: p_limit for each project, which is the deployment's and which the calling Edge Function reads from its environment, or the project's own `daily_mails` (114-entitlements.sql) when that is lower, and the account's `max_daily_mails` for all its projects together. Answers `{ left, limit, shared }` of the one that leaves less; `shared` says that it is the account's. `left` is never below 0.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mail_allowance (p_project_id uuid, p_limit integer) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object('left', greatest(a.remaining, 0), 'limit', a.allowed, 'shared', a.shared)
  FROM (
    SELECT
      false AS shared,
      l.max AS allowed,
      l.max - private.project_daily_mails(p_project_id) AS remaining
    FROM (SELECT LEAST(p_limit, private.project_limit(p_project_id, 'daily_mails')) AS max) l
    UNION ALL
    SELECT true, l.max, l.max - private.account_daily_mails(l.account_id)
    FROM (
      SELECT p.account_id, private.account_limit(p.account_id, 'max_daily_mails') AS max
      FROM public.projects p
      WHERE p.id = p_project_id
    ) l
    WHERE l.max IS NOT NULL
  ) a
  ORDER BY a.remaining, a.shared
  LIMIT 1;
$$;

--------------------------------------------------------------------------------
-- mail_allowance_left: how many more mails a project may send to many now, `left` of public.mail_allowance
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mail_allowance_left (p_project_id uuid, p_limit integer) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT (public.mail_allowance(p_project_id, p_limit) ->> 'left')::integer;
$$;

--------------------------------------------------------------------------------
-- mail_allowance_take: count mails against the daily limits of the project and of its account, all of them or none
--
-- Returns whether they fit. Takes of one account's projects wait for one another, so two at once cannot pass the limit together. The account's rows older than a day are deleted.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mail_allowance_take (
  p_project_id uuid,
  p_mails integer,
  p_limit integer,
  p_mailing_id uuid DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_account_id uuid := private.project_account_id(p_project_id);
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('mail_allowance:' || v_account_id::text, 0));
  DELETE FROM private.mail_allowance_takes t
  WHERE t.account_id = v_account_id AND t.taken_at <= now() - interval '24 hours';
  IF p_mails > public.mail_allowance_left(p_project_id, p_limit) THEN
    RETURN false;
  END IF;
  INSERT INTO private.mail_allowance_takes (account_id, project_id, mailing_id, mails)
  VALUES (v_account_id, p_project_id, p_mailing_id, p_mails);
  RETURN true;
END;
$$;

--------------------------------------------------------------------------------
-- mailing_contacts: the addresses of each of these candidates or organizations a mailing of a kind can reach
--
-- The address of every editor's account, which an announcement does not go to, and that of every open invitation by email whose registration mode the project allows. An address on the placeholder domain is no mailbox and is left out. One row per contestant and address, an account before an invitation.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_contacts (
  p_project_id uuid,
  p_kind text,
  p_entity_type public.entity_type,
  p_ids uuid[]
) RETURNS TABLE (
  email text,
  entity_id uuid,
  has_account boolean,
  preferred_locale text
) LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT DISTINCT ON (a.entity_id, lower(btrim(a.email)))
    btrim(a.email),
    a.entity_id,
    a.has_account,
    a.preferred_locale
  FROM (
    SELECT u.email::text AS email, g.target_id AS entity_id, true AS has_account, u.raw_user_meta_data ->> 'preferred_locale' AS preferred_locale
    FROM public.grants g
    JOIN auth.users u ON u.id = g.user_id
    WHERE p_kind = 'message'
      AND g.scope = 'entity'
      AND g.target_type = p_entity_type
      AND g.target_id = ANY (p_ids)
      AND g.role = 'editor'
      AND private.shown_email(u.email) IS NOT NULL
      AND private.entity_project_id(p_entity_type, g.target_id) = p_project_id
    UNION ALL
    SELECT i.email, i.entity_id, false, (
      SELECT u.raw_user_meta_data ->> 'preferred_locale' FROM auth.users u WHERE u.email = lower(btrim(i.email)) LIMIT 1
    )
    FROM private.announcement_addresses(p_project_id, p_entity_type, p_ids) i
  ) a
  ORDER BY a.entity_id, lower(btrim(a.email)), a.has_account DESC;
$$;

--------------------------------------------------------------------------------
-- mailing_addresses: whom a mailing of a kind about these candidates or organizations reaches
--
-- The addresses of private.mailing_contacts, each answered once, for its first contestant, an account before an invitation.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_addresses (
  p_project_id uuid,
  p_kind text,
  p_entity_type public.entity_type,
  p_ids uuid[]
) RETURNS TABLE (
  email_hash text,
  email text,
  entity_id uuid,
  has_account boolean,
  preferred_locale text
) LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT DISTINCT ON (private.email_hash(c.email))
    private.email_hash(c.email),
    c.email,
    c.entity_id,
    c.has_account,
    c.preferred_locale
  FROM private.mailing_contacts(p_project_id, p_kind, p_entity_type, p_ids) c
  ORDER BY private.email_hash(c.email), c.has_account DESC, c.entity_id;
$$;

--------------------------------------------------------------------------------
-- mailing_variables: the values a mail about each candidate or organization can name
--
-- A flat object per entity, a member present exactly when the entity has what it names: `candidate.first_name` and `candidate.last_name`; `organization.name`, for a candidate that of the party that nominates them, directly or through a faction; `nomination.constituency.name` and `nomination.election.name`. Localized names are objects of locale to text with the locales the project offers. The nomination is one that satisfies every one of `election_id`, `constituency_id` and `organization_id` that p_filters, the filters of the mailing's group, gives, when there is one, and among those the first by the election's order.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_variables (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_ids uuid[],
  p_filters jsonb DEFAULT NULL
) RETURNS TABLE (entity_id uuid, variables jsonb) LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  WITH project AS (
    SELECT p.locales FROM public.projects p WHERE p.id = p_project_id
  ), nomination AS (
    SELECT DISTINCT ON (COALESCE(n.candidate_id, n.organization_id))
      COALESCE(n.candidate_id, n.organization_id) AS entity_id,
      jsonb_strip_nulls(jsonb_build_object(
        'nomination.constituency.name', private.localized_in_locales(co.name, project.locales),
        'nomination.election.name', private.localized_in_locales(el.name, project.locales),
        'organization.name', private.localized_in_locales(o.name, project.locales)
      )) AS variables
    FROM project
    CROSS JOIN public.nominations n
    JOIN public.elections el ON el.id = n.election_id
    JOIN public.constituencies co ON co.id = n.constituency_id
    LEFT JOIN public.nominations parent ON parent.id = n.parent_nomination_id
    LEFT JOIN public.factions f ON f.id = parent.faction_id
    LEFT JOIN public.organizations o ON o.id = COALESCE(parent.organization_id, f.organization_id)
    WHERE n.project_id = p_project_id
      AND n.entity_type = p_entity_type
      AND COALESCE(n.candidate_id, n.organization_id) = ANY (p_ids)
    ORDER BY
      COALESCE(n.candidate_id, n.organization_id),
      (p_filters ->> 'election_id' IS NULL OR n.election_id = (p_filters ->> 'election_id')::uuid)
        AND (p_filters ->> 'constituency_id' IS NULL OR n.constituency_id = (p_filters ->> 'constituency_id')::uuid)
        AND (p_filters ->> 'organization_id' IS NULL OR o.id IS NOT DISTINCT FROM (p_filters ->> 'organization_id')::uuid) DESC,
      el.sort_order NULLS LAST, el.id, n.id
  )
  SELECT c.id, COALESCE(nomination.variables, '{}') || jsonb_build_object('candidate.first_name', c.first_name, 'candidate.last_name', c.last_name)
  FROM public.candidates c
  LEFT JOIN nomination ON nomination.entity_id = c.id
  WHERE p_entity_type = 'candidate' AND c.project_id = p_project_id AND c.id = ANY (p_ids)
  UNION ALL
  SELECT o.id, COALESCE(nomination.variables, '{}') || jsonb_build_object('organization.name', private.localized_in_locales(o.name, (SELECT project.locales FROM project)))
  FROM public.organizations o
  LEFT JOIN nomination ON nomination.entity_id = o.id
  WHERE p_entity_type = 'organization' AND o.project_id = p_project_id AND o.id = ANY (p_ids);
$$;

--------------------------------------------------------------------------------
-- project_locale_list: the locales a project's stored list names, else the deployment's; NULL when neither is stored
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.project_locale_list (p_project_id uuid) RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(p.locales, (SELECT s.supported_locales FROM private.deployment_settings s))
  FROM public.projects p
  WHERE p.id = p_project_id;
$$;

--------------------------------------------------------------------------------
-- mailing_locale: the stored language of a person when the project offers it, else the project's default
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_locale (p_project_id uuid, p_preferred text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN p_preferred ~ '^[a-z]{2,3}(-[A-Z]{2})?$' AND COALESCE(p_preferred = ANY (private.project_locale_list(p.id)), true) THEN p_preferred
    ELSE p.default_locale
  END
  FROM public.projects p
  WHERE p.id = p_project_id;
$$;

--------------------------------------------------------------------------------
-- mailing_digest: a value that changes when the set of recipients' address hashes does
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_digest (p_hashes text[]) RETURNS text LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT md5(COALESCE(string_agg(h.hash, ',' ORDER BY h.hash), '')) FROM unnest(p_hashes) AS h (hash);
$$;

--------------------------------------------------------------------------------
-- mailing_run_ended: whether a run last heard of at p_since counts as ended, five minutes being longer than one takes
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_run_ended (p_since timestamptz) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT p_since < now() - interval '5 minutes';
$$;

--------------------------------------------------------------------------------
-- mailing_project_active: whether a project may send to many: not while it is suspended or archived
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_project_active (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.projects p WHERE p.id = p_project_id AND p.status = 'active');
$$;

--------------------------------------------------------------------------------
-- mailing_run: ask the mass-mail Edge Function for one run of a mailing
--
-- Queues one request (private.edge_function_request) with the mailing's id and nothing else, so no personal data sits in pg_net's queue. The function goes on when the request times out. A request that could not be queued leaves the mailing standing still until admin_continue_mailing.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_run (p_mailing_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  UPDATE private.mailings SET active_at = now() WHERE id = p_mailing_id;
  PERFORM private.edge_function_request('mass-mail', jsonb_build_object('mailing_id', p_mailing_id), 120000);
END;
$$;

--------------------------------------------------------------------------------
-- mailing_checked: the mailing of the project, after the check that the caller may mail
--
-- Raises 42501 without `project.edit_entities`, and P0002 when the project has no such mailing. Locks the row.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_checked (p_project_id uuid, p_mailing_id uuid) RETURNS private.mailings LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_mailing private.mailings;
BEGIN
  PERFORM private.require_project_permission('mailing', p_project_id, 'project.edit_entities');
  SELECT m.* INTO v_mailing FROM private.mailings m WHERE m.id = p_mailing_id AND m.project_id = p_project_id FOR UPDATE;
  IF v_mailing.id IS NULL THEN
    RAISE EXCEPTION 'mailing: no such mailing' USING ERRCODE = 'P0002';
  END IF;
  RETURN v_mailing;
END;
$$;

--------------------------------------------------------------------------------
-- admin_create_mailing: a new draft to the named contestants, or to those a search of the contestant list finds
--
-- Exactly one of p_ids, at most 5000, and p_filters, with the optional p_query, is given. Returns the draft's id. 22023 for anything else or a malformed filter, 42501 without `project.edit_entities`.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_create_mailing (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_ids uuid[],
  p_query text,
  p_filters jsonb
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_id uuid;
BEGIN
  PERFORM private.require_project_permission('admin_create_mailing', p_project_id, 'project.edit_entities');
  IF p_entity_type IS NULL OR p_entity_type NOT IN ('candidate', 'organization')
    OR (p_ids IS NULL) = (p_filters IS NULL)
    OR cardinality(p_ids) NOT BETWEEN 1 AND 5000
    OR jsonb_typeof(p_filters) <> 'object'
    OR char_length(p_query) > 200
  THEN
    RAISE EXCEPTION 'admin_create_mailing: name at most 5000 candidates or organizations, or a search' USING ERRCODE = '22023';
  END IF;
  PERFORM private.admin_contestant_filter_check(COALESCE(p_filters, '{}'));
  INSERT INTO private.mailings (project_id, entity_type, group_ids, group_query, group_filters, created_by)
  VALUES (p_project_id, p_entity_type, p_ids, CASE WHEN p_filters IS NOT NULL THEN NULLIF(btrim(p_query), '') END, p_filters, (SELECT auth.uid()))
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

--------------------------------------------------------------------------------
-- admin_save_mailing: store a draft's texts
--
-- p_templates is `{ "<locale>": { "subject", "body" } }`, each a text of at most 200 and 10000 characters; the locales are ones the project offers, which are the deployment's when it stores none of its own. p_expected_version is the version the texts were written over. Returns the new version.
--
-- OV007 when the draft was saved or started since, 22023 for other templates, and the refusals of private.mailing_checked.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_save_mailing (
  p_project_id uuid,
  p_mailing_id uuid,
  p_templates jsonb,
  p_expected_version timestamptz
) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_mailing private.mailings := private.mailing_checked(p_project_id, p_mailing_id);
  v_updated_at timestamptz;
BEGIN
  IF v_mailing.status <> 'draft' OR v_mailing.updated_at IS DISTINCT FROM p_expected_version THEN
    RAISE EXCEPTION 'admin_save_mailing: the mailing has changed' USING ERRCODE = 'OV007';
  END IF;
  IF jsonb_typeof(p_templates) IS DISTINCT FROM 'object' OR EXISTS (
    SELECT 1
    FROM jsonb_each(p_templates) t
    WHERE jsonb_typeof(t.value) IS DISTINCT FROM 'object'
      OR jsonb_typeof(t.value -> 'subject') IS DISTINCT FROM 'string'
      OR jsonb_typeof(t.value -> 'body') IS DISTINCT FROM 'string'
      OR char_length(t.value ->> 'subject') > 200
      OR (t.value ->> 'subject') ~ '[\x01-\x1f\x7f]'
      OR char_length(t.value ->> 'body') > 10000
      OR t.key !~ '^[a-z]{2,3}(-[A-Z]{2})?$'
      OR t.key <> ALL (COALESCE(private.project_locale_list(p_project_id), ARRAY[t.key]))
  ) THEN
    RAISE EXCEPTION 'admin_save_mailing: a subject and a body are needed in the project''s languages' USING ERRCODE = '22023';
  END IF;
  UPDATE private.mailings m
  SET templates = p_templates, updated_at = clock_timestamp()
  WHERE m.id = p_mailing_id
  RETURNING m.updated_at INTO v_updated_at;
  RETURN v_updated_at;
END;
$$;

--------------------------------------------------------------------------------
-- admin_delete_mailing: delete a draft
--
-- OV007 for a mailing that was started: what was sent stays on record.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_delete_mailing (p_project_id uuid, p_mailing_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_mailing private.mailings := private.mailing_checked(p_project_id, p_mailing_id);
BEGIN
  IF v_mailing.status <> 'draft' THEN
    RAISE EXCEPTION 'admin_delete_mailing: the mailing was started' USING ERRCODE = 'OV007';
  END IF;
  DELETE FROM private.mailings m WHERE m.id = p_mailing_id;
END;
$$;

--------------------------------------------------------------------------------
-- mailing_summary: a mailing as the Admin App lists it
--
-- `{ "id", "kind", "entity_type", "status", "subject", "created_at", "updated_at", "started_at", "finished_at", "author", "stalled", "counts" }`. `subject` holds the subjects by locale, those left empty not among them. `author` is the address of who started it, else of who wrote it. `counts` holds the recipients by status. `stalled` says that the last run of a mailing under way has ended (private.mailing_run_ended).
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_summary (p_mailing private.mailings) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object(
    'id', p_mailing.id,
    'kind', p_mailing.kind,
    'entity_type', p_mailing.entity_type,
    'status', p_mailing.status,
    'subject', COALESCE((
      SELECT jsonb_object_agg(t.key, t.value -> 'subject') FROM jsonb_each(p_mailing.templates) t WHERE btrim(t.value ->> 'subject') <> ''
    ), '{}'::jsonb),
    'created_at', p_mailing.created_at,
    'updated_at', p_mailing.updated_at,
    'started_at', p_mailing.started_at,
    'finished_at', p_mailing.finished_at,
    'author', (SELECT private.shown_email(u.email) FROM auth.users u WHERE u.id = COALESCE(p_mailing.started_by, p_mailing.created_by)),
    'stalled', p_mailing.status = 'sending' AND private.mailing_run_ended(p_mailing.active_at),
    'counts', COALESCE((
      SELECT jsonb_object_agg(c.status, c.recipients)
      FROM (SELECT r.status, count(*) AS recipients FROM private.mailing_recipients r WHERE r.mailing_id = p_mailing.id GROUP BY r.status) c
    ), '{}'::jsonb)
  );
$$;

--------------------------------------------------------------------------------
-- admin_list_mailings: a page of the project's mailings, the newest first
--
-- `{ "total", "rows" }`, each row a private.mailing_summary. 42501 without `project.edit_entities`.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_list_mailings (
  p_project_id uuid,
  p_limit integer,
  p_offset integer
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_project_permission('admin_list_mailings', p_project_id, 'project.edit_entities');
  RETURN jsonb_build_object(
    'total', (SELECT count(*) FROM private.mailings m WHERE m.project_id = p_project_id),
    'rows', COALESCE((
      SELECT jsonb_agg(private.mailing_summary(page) ORDER BY page.created_at DESC, page.id)
      FROM (
        SELECT m.* FROM private.mailings m
        WHERE m.project_id = p_project_id
        ORDER BY m.created_at DESC, m.id
        LIMIT least(greatest(COALESCE(p_limit, 50), 1), 50) OFFSET greatest(COALESCE(p_offset, 0), 0)
      ) page
    ), '[]'::jsonb)
  );
END;
$$;

--------------------------------------------------------------------------------
-- admin_get_mailing: one mailing, its group and the recipients who were not sent it
--
-- The private.mailing_summary with the `templates`, `group`, `{ "ids" }` (how many are named) or `{ "query", "filters" }`, and `problems`, at most 500 of the recipients that are `failed`, `incomplete`, `gone` or `unknown`, each `{ "entity_id", "first_name", "last_name", "name", "status", "code" }`, never an address. Null when the project has no such mailing. 42501 without `project.edit_entities`.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_get_mailing (p_project_id uuid, p_mailing_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_project_permission('admin_get_mailing', p_project_id, 'project.edit_entities');
  RETURN (
    SELECT private.mailing_summary(m) || jsonb_build_object(
      'templates', m.templates,
      'group', CASE
        WHEN m.group_ids IS NOT NULL THEN jsonb_build_object('ids', cardinality(m.group_ids))
        ELSE jsonb_build_object('query', m.group_query, 'filters', m.group_filters)
      END,
      'problems', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'entity_id', r.entity_id,
            'first_name', c.first_name,
            'last_name', c.last_name,
            'name', o.name,
            'status', r.status,
            'code', r.code
          )
          ORDER BY r.position
        )
        FROM (
          SELECT x.* FROM private.mailing_recipients x
          WHERE x.mailing_id = m.id AND x.status IN ('failed', 'incomplete', 'gone', 'unknown')
          ORDER BY x.position
          LIMIT 500
        ) r
        LEFT JOIN public.candidates c ON m.entity_type = 'candidate' AND c.id = r.entity_id
        LEFT JOIN public.organizations o ON m.entity_type = 'organization' AND o.id = r.entity_id
      ), '[]'::jsonb)
    )
    FROM private.mailings m
    WHERE m.id = p_mailing_id AND m.project_id = p_project_id
  );
END;
$$;

--------------------------------------------------------------------------------
-- admin_stop_mailing: send no more of a mailing
--
-- The batch being sent is finished. The mails not sent are given back to the daily limits of the project and its account. OV007 when the mailing is not under way.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_stop_mailing (p_project_id uuid, p_mailing_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_mailing private.mailings := private.mailing_checked(p_project_id, p_mailing_id);
BEGIN
  IF v_mailing.status <> 'sending' THEN
    RAISE EXCEPTION 'admin_stop_mailing: the mailing is not under way' USING ERRCODE = 'OV007';
  END IF;
  UPDATE private.mailings m SET status = 'stopped', finished_at = now() WHERE m.id = p_mailing_id;
  UPDATE private.mail_allowance_takes t
  SET mails = greatest(t.mails - (
    SELECT count(*) FROM private.mailing_recipients r WHERE r.mailing_id = p_mailing_id AND r.status = 'waiting'
  ), 0)
  WHERE t.mailing_id = p_mailing_id;
END;
$$;

--------------------------------------------------------------------------------
-- admin_continue_mailing: ask for the next run of a mailing that stands still
--
-- Nothing happens for one whose last run has not ended (private.mailing_run_ended), so pressing twice starts one run. When its mails were counted against the daily limits more than a day ago, those still waiting are counted again now, without being refused, unless the project is suspended or archived and sends nothing. OV007 when the mailing is not under way.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_continue_mailing (p_project_id uuid, p_mailing_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_mailing private.mailings := private.mailing_checked(p_project_id, p_mailing_id);
  v_account_id uuid := private.project_account_id(p_project_id);
BEGIN
  IF v_mailing.status <> 'sending' THEN
    RAISE EXCEPTION 'admin_continue_mailing: the mailing is not under way' USING ERRCODE = 'OV007';
  END IF;
  IF private.mailing_run_ended(v_mailing.active_at) THEN
    IF private.mailing_project_active(p_project_id) THEN
      PERFORM pg_advisory_xact_lock(hashtextextended('mail_allowance:' || v_account_id::text, 0));
      IF NOT EXISTS (
        SELECT 1 FROM private.mail_allowance_takes t
        WHERE t.mailing_id = p_mailing_id AND t.taken_at > now() - interval '24 hours'
      ) THEN
        DELETE FROM private.mail_allowance_takes t WHERE t.mailing_id = p_mailing_id;
        INSERT INTO private.mail_allowance_takes (account_id, project_id, mailing_id, mails)
        SELECT v_account_id, p_project_id, p_mailing_id, count(*)
        FROM private.mailing_recipients r
        WHERE r.mailing_id = p_mailing_id AND r.status = 'waiting';
      END IF;
    END IF;
    PERFORM private.mailing_run(p_mailing_id);
  END IF;
END;
$$;

--------------------------------------------------------------------------------
-- mailing_group: the contestants a mailing's group holds now
--
-- p_mask is the identifier mask a search was made under. Named contestants that no longer exist are left out.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_group (p_mailing private.mailings, p_mask jsonb) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN p_mailing.group_ids IS NOT NULL THEN ARRAY(
      SELECT DISTINCT x.id FROM unnest(p_mailing.group_ids) AS x (id)
      WHERE private.entity_project_id(p_mailing.entity_type, x.id) = p_mailing.project_id
    )
    ELSE ARRAY(
      SELECT m.id
      FROM private.admin_contestant_matches(p_mailing.project_id, p_mailing.entity_type, p_mailing.group_query, p_mailing.group_filters, p_mask, NULL) m
    )
  END;
$$;

--------------------------------------------------------------------------------
-- admin_mailing_audience: whom a draft would go to now
--
-- `{ "templates", "updated_at", "entity_type", "default_locale", "locales", "contestants", "unreached", "digest", "recipients" }`: how many contestants the group holds and how many of them have no address to mail; `digest`, which changes when a recipient does; and each recipient `{ "key", "email", "entity_id", "has_account", "preferred_locale", "variables" }`, `key` the hash of the address, in the order they are mailed. Null when the project has no such draft.
--
-- SECURITY DEFINER; the service role alone calls it, after the Edge Function has checked the administrator.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_mailing_audience (
  p_project_id uuid,
  p_mailing_id uuid,
  p_mask jsonb
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_mailing private.mailings;
  v_ids uuid[];
BEGIN
  SELECT m.* INTO v_mailing FROM private.mailings m WHERE m.id = p_mailing_id AND m.project_id = p_project_id AND m.status = 'draft';
  IF v_mailing.id IS NULL THEN
    RETURN NULL;
  END IF;
  v_ids := private.mailing_group(v_mailing, p_mask);
  RETURN (
    WITH address AS MATERIALIZED (
      SELECT a.* FROM private.mailing_addresses(p_project_id, v_mailing.kind, v_mailing.entity_type, v_ids) a
    )
    SELECT jsonb_build_object(
      'templates', v_mailing.templates,
      'updated_at', v_mailing.updated_at,
      'entity_type', v_mailing.entity_type,
      'default_locale', p.default_locale,
      'locales', to_jsonb(p.locales),
      'contestants', cardinality(v_ids),
      'unreached', (
        SELECT count(*) FROM unnest(v_ids) AS x (id)
        WHERE x.id NOT IN (SELECT c.entity_id FROM private.mailing_contacts(p_project_id, v_mailing.kind, v_mailing.entity_type, v_ids) c)
      ),
      'digest', private.mailing_digest(ARRAY(SELECT a.email_hash FROM address a)),
      'recipients', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'key', a.email_hash,
            'email', a.email,
            'entity_id', a.entity_id,
            'has_account', a.has_account,
            'preferred_locale', private.mailing_locale(p_project_id, a.preferred_locale),
            'variables', v.variables
          )
          ORDER BY a.entity_id, a.email_hash
        )
        FROM address a
        JOIN private.mailing_variables(p_project_id, v_mailing.entity_type, v_ids, v_mailing.group_filters) v ON v.entity_id = a.entity_id
      ), '[]'::jsonb)
    )
    FROM public.projects p
    WHERE p.id = p_project_id
  );
END;
$$;

--------------------------------------------------------------------------------
-- mailing_begin: fix a mailing's recipients among the contestants p_ids and ask for its first run
--
-- p_digest is the private.mailing_digest the administrator confirmed, null for a mailing nobody previewed, and p_incomplete the keys of the recipients no complete mail can be written to. Returns `{ "recipients" }`, how many will be sent to, or, with nothing fixed, `{ "refused" }`: `changed` for another digest, `empty` when nobody would be sent the mail, `limit` when the mails do not fit in the daily limit p_limit of the project or in that of its account, `inactive` while the project is suspended or archived.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_begin (
  p_mailing private.mailings,
  p_actor uuid,
  p_ids uuid[],
  p_digest text,
  p_incomplete text[],
  p_limit integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_digest text;
  v_count integer;
  v_refused text;
BEGIN
  IF NOT private.mailing_project_active(p_mailing.project_id) THEN
    RETURN jsonb_build_object('refused', 'inactive');
  END IF;

  INSERT INTO private.mailing_recipients (mailing_id, email_hash, position, entity_id, status)
  SELECT
    p_mailing.id,
    a.email_hash,
    row_number() OVER (ORDER BY a.entity_id, a.email_hash),
    a.entity_id,
    CASE WHEN a.email_hash = ANY (p_incomplete) THEN 'incomplete' ELSE 'waiting' END
  FROM private.mailing_addresses(p_mailing.project_id, p_mailing.kind, p_mailing.entity_type, p_ids) a;

  SELECT private.mailing_digest(array_agg(r.email_hash)), count(*) FILTER (WHERE r.status = 'waiting')
  INTO v_digest, v_count
  FROM private.mailing_recipients r
  WHERE r.mailing_id = p_mailing.id;

  IF v_digest <> p_digest THEN
    v_refused := 'changed';
  ELSIF v_count = 0 THEN
    v_refused := 'empty';
  ELSIF NOT public.mail_allowance_take(p_mailing.project_id, v_count, p_limit, p_mailing.id) THEN
    v_refused := 'limit';
  END IF;
  IF v_refused IS NOT NULL THEN
    DELETE FROM private.mailing_recipients r WHERE r.mailing_id = p_mailing.id;
    RETURN jsonb_build_object('refused', v_refused);
  END IF;

  UPDATE private.mailings m SET status = 'sending', started_by = p_actor, started_at = now() WHERE m.id = p_mailing.id;
  PERFORM private.mailing_run(p_mailing.id);
  RETURN jsonb_build_object('recipients', v_count);
END;
$$;

--------------------------------------------------------------------------------
-- admin_mailing_start: fix a draft's recipients and begin to send
--
-- p_digest and p_expected_version are those of the audience the administrator confirmed, p_incomplete the keys of its recipients no complete mail can be written to, and p_limit the deployment's daily limit. Returns what private.mailing_begin does; `changed` also when the texts or the group changed since.
--
-- SECURITY DEFINER; the service role alone calls it, after the Edge Function has checked the administrator, p_actor.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_mailing_start (
  p_actor uuid,
  p_project_id uuid,
  p_mailing_id uuid,
  p_mask jsonb,
  p_digest text,
  p_expected_version timestamptz,
  p_incomplete text[],
  p_limit integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_mailing private.mailings;
BEGIN
  SELECT m.* INTO v_mailing FROM private.mailings m WHERE m.id = p_mailing_id AND m.project_id = p_project_id FOR UPDATE;
  IF v_mailing.id IS NULL OR v_mailing.status <> 'draft' OR v_mailing.updated_at IS DISTINCT FROM p_expected_version OR p_digest IS NULL THEN
    RETURN jsonb_build_object('refused', 'changed');
  END IF;
  RETURN private.mailing_begin(v_mailing, p_actor, private.mailing_group(v_mailing, p_mask), p_digest, p_incomplete, p_limit);
END;
$$;

--------------------------------------------------------------------------------
-- admin_announcement_start: make an announcement to the invited people of the named contestants and begin to send it
--
-- p_request_id is the id the page gave the announcement and becomes the mailing's. A request repeated with it starts nothing and is answered with the recipients of the first, so nobody is mailed twice for one. p_limit is the deployment's daily limit. Returns what private.mailing_begin does, a refused announcement leaving no mailing behind; `changed` for an id that is another mailing's.
--
-- SECURITY DEFINER; the service role alone calls it, after the Edge Function has checked the administrator, p_actor.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_announcement_start (
  p_actor uuid,
  p_project_id uuid,
  p_request_id uuid,
  p_entity_type public.entity_type,
  p_ids uuid[],
  p_limit integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_mailing private.mailings;
  v_answer jsonb;
BEGIN
  INSERT INTO private.mailings (id, project_id, kind, entity_type, group_ids, status, created_by)
  VALUES (p_request_id, p_project_id, 'announcement', p_entity_type, p_ids, 'sending', p_actor)
  ON CONFLICT (id) DO NOTHING
  RETURNING * INTO v_mailing;

  IF v_mailing.id IS NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM private.mailings m WHERE m.id = p_request_id AND m.project_id = p_project_id AND m.kind = 'announcement'
    ) THEN
      RETURN jsonb_build_object('refused', 'changed');
    END IF;
    RETURN (SELECT jsonb_build_object('recipients', count(*)) FROM private.mailing_recipients r WHERE r.mailing_id = p_request_id);
  END IF;

  v_answer := private.mailing_begin(v_mailing, p_actor, p_ids, NULL, '{}', p_limit);
  IF v_answer ? 'refused' THEN
    DELETE FROM private.mailings m WHERE m.id = p_request_id;
  END IF;
  RETURN v_answer;
END;
$$;

--------------------------------------------------------------------------------
-- mailing_finish: mark a mailing sent once no recipient is waiting or being sent to
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_finish (p_mailing_id uuid) RETURNS void LANGUAGE sql SECURITY DEFINER
SET
  search_path = '' AS $$
  UPDATE private.mailings m
  SET status = 'sent', finished_at = now()
  WHERE m.id = p_mailing_id
    AND m.status = 'sending'
    AND NOT EXISTS (
      SELECT 1 FROM private.mailing_recipients r WHERE r.mailing_id = p_mailing_id AND r.status IN ('waiting', 'sending')
    );
$$;

--------------------------------------------------------------------------------
-- mailing_claim: take the next batch of a mailing under way
--
-- At most p_limit waiting recipients (1..100) become `sending`. Those whose address the contestant no longer has become `gone`, and those a run that has ended (private.mailing_run_ended) left `sending` become `unknown`. Each contestant whose recipient was claimed gets a row in public.admin_audit_log: `mail.send`, or `invitation.announce` for an announcement, which every contestant the address is invited to edit gets.
--
-- Nobody is claimed while the project is suspended or archived: the mailing stands still, and admin_continue_mailing takes it up once the project is active again.
--
-- Returns null when the mailing is not under way, its project is not active or nobody waits, and otherwise `{ "project_id", "kind", "templates", "default_locale", "recipients" }`, each recipient as in admin_mailing_audience.
--
-- SECURITY DEFINER; the service role alone calls it, from the mass-mail Edge Function.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mailing_claim (p_mailing_id uuid, p_limit integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_mailing private.mailings;
  v_claimed text[];
  v_ids uuid[];
  v_recipients jsonb;
BEGIN
  SELECT m.* INTO v_mailing FROM private.mailings m WHERE m.id = p_mailing_id FOR UPDATE;
  IF v_mailing.id IS NULL OR v_mailing.status <> 'sending' OR NOT private.mailing_project_active(v_mailing.project_id) THEN
    RETURN NULL;
  END IF;

  UPDATE private.mailing_recipients r
  SET status = 'unknown'
  WHERE r.mailing_id = p_mailing_id AND r.status = 'sending' AND private.mailing_run_ended(r.claimed_at);

  WITH claimed AS (
    UPDATE private.mailing_recipients r
    SET status = 'sending', claimed_at = now()
    FROM (
      SELECT x.email_hash FROM private.mailing_recipients x
      WHERE x.mailing_id = p_mailing_id AND x.status = 'waiting'
      ORDER BY x.position
      LIMIT least(greatest(COALESCE(p_limit, 1), 1), 100)
    ) next
    WHERE r.mailing_id = p_mailing_id AND r.email_hash = next.email_hash
    RETURNING r.email_hash, r.entity_id
  )
  SELECT array_agg(c.email_hash), array_agg(DISTINCT c.entity_id) INTO v_claimed, v_ids FROM claimed c;

  IF v_claimed IS NULL THEN
    PERFORM private.mailing_finish(p_mailing_id);
    RETURN NULL;
  END IF;
  UPDATE private.mailings m SET active_at = now() WHERE m.id = p_mailing_id;

  -- An address two contestants share is answered for one of them, which may be another than the row's.
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'key', r.email_hash,
      'email', a.email,
      'entity_id', r.entity_id,
      'has_account', a.has_account,
      'preferred_locale', private.mailing_locale(v_mailing.project_id, a.preferred_locale),
      'variables', v.variables
    )
    ORDER BY r.position
  ), '[]'::jsonb)
  INTO v_recipients
  FROM private.mailing_recipients r
  JOIN private.mailing_addresses(v_mailing.project_id, v_mailing.kind, v_mailing.entity_type, v_ids) a ON a.email_hash = r.email_hash
  JOIN private.mailing_variables(v_mailing.project_id, v_mailing.entity_type, v_ids, v_mailing.group_filters) v ON v.entity_id = r.entity_id
  WHERE r.mailing_id = p_mailing_id AND r.email_hash = ANY (v_claimed);

  UPDATE private.mailing_recipients r
  SET status = 'gone'
  WHERE r.mailing_id = p_mailing_id
    AND r.email_hash = ANY (v_claimed)
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_recipients) x WHERE x.value ->> 'key' = r.email_hash);

  IF v_mailing.started_by IS NOT NULL THEN
    PERFORM private.audit_record_as(
      v_mailing.started_by, v_mailing.project_id, v_mailing.entity_type, x.entity_id,
      CASE v_mailing.kind WHEN 'announcement' THEN 'invitation.announce' ELSE 'mail.send' END,
      '{}')
    FROM (
      SELECT (e.value ->> 'entity_id')::uuid AS entity_id FROM jsonb_array_elements(v_recipients) e
      UNION
      SELECT a.entity_id
      FROM private.announcement_addresses(v_mailing.project_id, v_mailing.entity_type, v_mailing.group_ids) a
      JOIN jsonb_array_elements(v_recipients) e ON e.value ->> 'key' = private.email_hash(a.email)
      WHERE v_mailing.kind = 'announcement'
    ) x;
  END IF;

  RETURN jsonb_build_object(
    'project_id', v_mailing.project_id,
    'kind', v_mailing.kind,
    'templates', v_mailing.templates,
    'default_locale', (SELECT p.default_locale FROM public.projects p WHERE p.id = v_mailing.project_id),
    'recipients', v_recipients
  );
END;
$$;

--------------------------------------------------------------------------------
-- mailing_record: record what became of a claimed batch, and ask for the next run
--
-- p_outcomes is `[{ "key", "status", "code" }]`, the status `sent`, `failed`, `incomplete`, or `waiting` for one that was not tried. The next run is asked for while recipients wait, unless p_continue is false, which a run that could send nothing passes; the mailing is `sent` when none is left.
--
-- SECURITY DEFINER; the service role alone calls it, from the mass-mail Edge Function.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mailing_record (
  p_mailing_id uuid,
  p_outcomes jsonb,
  p_continue boolean
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_status text;
BEGIN
  SELECT m.status INTO v_status FROM private.mailings m WHERE m.id = p_mailing_id FOR UPDATE;

  UPDATE private.mailing_recipients r
  SET status = o.status, code = o.code
  FROM jsonb_to_recordset(p_outcomes) AS o (key text, status text, code text)
  WHERE r.mailing_id = p_mailing_id
    AND r.email_hash = o.key
    AND r.status = 'sending'
    AND o.status IN ('sent', 'failed', 'incomplete', 'waiting');

  IF v_status = 'sending' THEN
    IF NOT EXISTS (SELECT 1 FROM private.mailing_recipients r WHERE r.mailing_id = p_mailing_id AND r.status = 'waiting') THEN
      PERFORM private.mailing_finish(p_mailing_id);
    ELSIF p_continue THEN
      PERFORM private.mailing_run(p_mailing_id);
    END IF;
  END IF;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.mailing_contacts (uuid, text, public.entity_type, uuid[]),
private.mailing_addresses (uuid, text, public.entity_type, uuid[]),
private.mailing_variables (uuid, public.entity_type, uuid[], jsonb),
private.project_locale_list (uuid),
private.mailing_locale (uuid, text),
private.mailing_digest (text[]),
private.mailing_run_ended (timestamptz),
private.mailing_project_active (uuid),
private.mailing_run (uuid),
private.mailing_checked (uuid, uuid),
private.mailing_summary (private.mailings),
private.mailing_group (private.mailings, jsonb),
private.mailing_begin (
  private.mailings,
  uuid,
  uuid[],
  text,
  text[],
  integer
),
private.mailing_finish (uuid),
private.account_daily_mails (uuid),
private.project_daily_mails (uuid),
public.mail_allowance (uuid, integer),
public.mail_allowance_left (uuid, integer),
public.mail_allowance_take (uuid, integer, integer, uuid),
public.admin_create_mailing (uuid, public.entity_type, uuid[], text, jsonb),
public.admin_save_mailing (uuid, uuid, jsonb, timestamptz),
public.admin_delete_mailing (uuid, uuid),
public.admin_list_mailings (uuid, integer, integer),
public.admin_get_mailing (uuid, uuid),
public.admin_stop_mailing (uuid, uuid),
public.admin_continue_mailing (uuid, uuid),
public.admin_mailing_audience (uuid, uuid, jsonb),
public.admin_mailing_start (
  uuid,
  uuid,
  uuid,
  jsonb,
  text,
  timestamptz,
  text[],
  integer
),
public.admin_announcement_start (
  uuid,
  uuid,
  uuid,
  public.entity_type,
  uuid[],
  integer
),
public.mailing_claim (uuid, integer),
public.mailing_record (uuid, jsonb, boolean)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION public.admin_create_mailing (uuid, public.entity_type, uuid[], text, jsonb),
public.admin_save_mailing (uuid, uuid, jsonb, timestamptz),
public.admin_delete_mailing (uuid, uuid),
public.admin_list_mailings (uuid, integer, integer),
public.admin_get_mailing (uuid, uuid),
public.admin_stop_mailing (uuid, uuid),
public.admin_continue_mailing (uuid, uuid) TO authenticated;

GRANT
EXECUTE ON FUNCTION public.mail_allowance (uuid, integer),
public.mail_allowance_left (uuid, integer),
public.mail_allowance_take (uuid, integer, integer, uuid),
public.admin_mailing_audience (uuid, uuid, jsonb),
public.admin_mailing_start (
  uuid,
  uuid,
  uuid,
  jsonb,
  text,
  timestamptz,
  text[],
  integer
),
public.admin_announcement_start (
  uuid,
  uuid,
  uuid,
  public.entity_type,
  uuid[],
  integer
),
public.mailing_claim (uuid, integer),
public.mailing_record (uuid, jsonb, boolean) TO service_role;
