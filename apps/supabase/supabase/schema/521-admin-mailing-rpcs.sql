-- Mass mail from the Admin App: the mailings, who gets each one, and the daily limit
--
-- A mailing starts as a draft that names its group and holds its texts. admin_mailing_start fixes the recipients and asks the `mass-mail` Edge Function, through pg_net, to send. Each run of the function claims one batch, sends it, records the outcomes and has the database ask for the next run, so no browser has to stay open. A recipient is claimed before the mail is handed over and never goes back once a send was tried, so nobody gets a second copy.
--
-- - admin_create_mailing(), admin_save_mailing(), admin_delete_mailing() - a draft
-- - admin_list_mailings(), admin_get_mailing() - what a project has written and sent
-- - admin_stop_mailing(), admin_continue_mailing() - a mailing under way
-- - admin_mailing_audience(), admin_mailing_start() - for the contestant-admin Edge Function
-- - mailing_claim(), mailing_record() - for the mass-mail Edge Function
-- - mail_allowance_take(), mail_allowance_left() - the daily limit, for every function that mails many
--
-- Depends on:
-- - 301-auth-functions.sql (user_can), 400-storage.sql (pg_net, private.platform_request)
-- - 502-email-helpers.sql (private.localized_in_locales), 506-invitation-rpcs.sql (private.email_hash)
-- - 507-admin-contestant-rpcs.sql (private.audit_record_as, private.shown_email), 508-admin-contestant-service-rpcs.sql (admin_contestant_page, private.admin_contestant_filter_check)
-- - 516-admin-nomination-rpcs.sql (private.announcement_addresses)
--------------------------------------------------------------------------------
-- mailings: one mail to many contestants, a draft until it is started
--
-- `group_ids` names the group, or `group_filters` with `group_query` describes it as the contestant list does; the latter is read again at every preview and at the start. `templates` holds `{ "<locale>": { "subject", "body" } }`.
--
-- Only the SECURITY DEFINER functions of this file read or write the three tables: row-level security is enabled with no policy and every API role's privileges are revoked.
--------------------------------------------------------------------------------
CREATE TABLE private.mailings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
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
  CONSTRAINT mailings_group_check CHECK ((group_ids IS NULL) <> (group_filters IS NULL))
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
--------------------------------------------------------------------------------
CREATE TABLE private.mail_allowance_takes (
  id bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  mailing_id uuid REFERENCES private.mailings (id) ON DELETE SET NULL,
  mails integer NOT NULL CHECK (mails >= 0),
  taken_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_mail_allowance_takes_project_id ON private.mail_allowance_takes (project_id, taken_at);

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
-- mail_allowance_left: how many more mails a project may send to many within the last 24 hours' limit
--
-- p_limit is the deployment's limit, which the calling Edge Function reads from its environment. Never below 0.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mail_allowance_left (p_project_id uuid, p_limit integer) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT greatest(
    p_limit - COALESCE((
      SELECT sum(t.mails)
      FROM private.mail_allowance_takes t
      WHERE t.project_id = p_project_id AND t.taken_at > now() - interval '24 hours'
    ), 0),
    0
  )::integer;
$$;

--------------------------------------------------------------------------------
-- mail_allowance_take: count mails against the project's daily limit, all of them or none
--
-- Returns whether they fit. Takes of one project wait for one another, so two at once cannot pass the limit together. Rows older than a day are deleted.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mail_allowance_take (
  p_project_id uuid,
  p_mails integer,
  p_limit integer,
  p_mailing_id uuid DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('mail_allowance:' || p_project_id::text, 0));
  DELETE FROM private.mail_allowance_takes t
  WHERE t.project_id = p_project_id AND t.taken_at <= now() - interval '24 hours';
  IF p_mails > public.mail_allowance_left(p_project_id, p_limit) THEN
    RETURN false;
  END IF;
  INSERT INTO private.mail_allowance_takes (project_id, mailing_id, mails)
  VALUES (p_project_id, p_mailing_id, p_mails);
  RETURN true;
END;
$$;

--------------------------------------------------------------------------------
-- mailing_addresses: whom a mail about these candidates or organizations reaches
--
-- The address of every editor's account, and that of every open invitation by email whose registration mode the project allows. An address on the placeholder domain is no mailbox and is left out. Each address is answered once, for its first contestant, an account before an invitation.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_addresses (
  p_project_id uuid,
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
  SELECT DISTINCT ON (private.email_hash(a.email))
    private.email_hash(a.email),
    btrim(a.email),
    a.entity_id,
    a.has_account,
    a.preferred_locale
  FROM (
    SELECT u.email::text AS email, g.target_id AS entity_id, true AS has_account, u.raw_user_meta_data ->> 'preferred_locale' AS preferred_locale
    FROM public.grants g
    JOIN auth.users u ON u.id = g.user_id
    WHERE g.scope = 'entity'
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
  ORDER BY private.email_hash(a.email), a.has_account DESC, a.entity_id;
$$;

--------------------------------------------------------------------------------
-- mailing_variables: the values a mail about each candidate or organization can name
--
-- A flat object per entity, a member present exactly when the entity has what it names: `candidate.first_name` and `candidate.last_name`; `organization.name`, for a candidate that of the party that nominates them, directly or through a faction; `nomination.constituency.name` and `nomination.election.name`. Localized names are objects of locale to text with the locales the project offers. The nomination is the entity's first, by the election's order.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_variables (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_ids uuid[]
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
        'organization.name', private.localized_in_locales(COALESCE(o.name, fo.name), project.locales)
      )) AS variables
    FROM project
    CROSS JOIN public.nominations n
    JOIN public.elections el ON el.id = n.election_id
    JOIN public.constituencies co ON co.id = n.constituency_id
    LEFT JOIN public.nominations parent ON parent.id = n.parent_nomination_id
    LEFT JOIN public.organizations o ON o.id = parent.organization_id
    LEFT JOIN public.factions f ON f.id = parent.faction_id
    LEFT JOIN public.nominations grandparent ON grandparent.id = parent.parent_nomination_id AND f.id IS NOT NULL
    LEFT JOIN public.organizations fo ON fo.id = grandparent.organization_id
    WHERE n.project_id = p_project_id
      AND n.entity_type = p_entity_type
      AND COALESCE(n.candidate_id, n.organization_id) = ANY (p_ids)
    ORDER BY COALESCE(n.candidate_id, n.organization_id), el.sort_order NULLS LAST, el.id, n.id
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
-- mailing_locale: the stored language of a person when the project offers it, else the project's default
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_locale (p_project_id uuid, p_preferred text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN p_preferred ~ '^[a-z]{2,3}(-[A-Z]{2})?$' AND (p.locales IS NULL OR p_preferred = ANY (p.locales)) THEN p_preferred
    ELSE p.default_locale
  END
  FROM public.projects p
  WHERE p.id = p_project_id;
$$;

--------------------------------------------------------------------------------
-- mailing_run: ask the mass-mail Edge Function for one run of a mailing
--
-- Queues one pg_net request with the mailing's id and nothing else, so no personal data sits in pg_net's queue. It is sent once the transaction commits. The function goes on when the request times out.
--
-- A missing `supabase_url` or `secret_key`, or any pg_net error, raises a WARNING; the mailing then stands still until admin_continue_mailing.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_run (p_mailing_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_base_url text;
  v_headers jsonb;
BEGIN
  UPDATE private.mailings SET active_at = now() WHERE id = p_mailing_id;
  SELECT r.base_url, r.headers INTO v_base_url, v_headers FROM private.platform_request() r;
  IF v_base_url IS NULL THEN
    RAISE WARNING 'Mailing not sent: missing supabase_url or secret_key in storage_config';
    RETURN;
  END IF;
  BEGIN
    PERFORM net.http_post(
      url := v_base_url || '/functions/v1/mass-mail',
      body := jsonb_build_object('mailing_id', p_mailing_id),
      headers := jsonb_build_object('Content-Type', 'application/json') || v_headers,
      timeout_milliseconds := 120000
    );
  EXCEPTION
    WHEN OTHERS THEN
      RAISE WARNING 'Mailing request failed for %: %', p_mailing_id, SQLERRM;
  END;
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
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'mailing: mailing the project''s contestants is not allowed' USING ERRCODE = '42501';
  END IF;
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
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'admin_create_mailing: mailing the project''s contestants is not allowed' USING ERRCODE = '42501';
  END IF;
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
-- p_templates is `{ "<locale>": { "subject", "body" } }`, each a text of at most 200 and 10000 characters; the locales are ones the project offers. p_expected_updated_at is the version the texts were written over. Returns the new version.
--
-- OV007 when the draft was saved or started since, 22023 for other templates, and the refusals of private.mailing_checked.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_save_mailing (
  p_project_id uuid,
  p_mailing_id uuid,
  p_templates jsonb,
  p_expected_updated_at timestamptz
) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_mailing private.mailings := private.mailing_checked(p_project_id, p_mailing_id);
  v_updated_at timestamptz;
BEGIN
  IF v_mailing.status <> 'draft' OR v_mailing.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'admin_save_mailing: the mailing has changed' USING ERRCODE = 'OV007';
  END IF;
  IF jsonb_typeof(p_templates) IS DISTINCT FROM 'object' OR EXISTS (
    SELECT 1
    FROM jsonb_each(p_templates) t
    JOIN public.projects p ON p.id = p_project_id
    WHERE jsonb_typeof(t.value) IS DISTINCT FROM 'object'
      OR jsonb_typeof(t.value -> 'subject') IS DISTINCT FROM 'string'
      OR jsonb_typeof(t.value -> 'body') IS DISTINCT FROM 'string'
      OR char_length(t.value ->> 'subject') > 200
      OR (t.value ->> 'subject') ~ '[\x01-\x1f\x7f]'
      OR char_length(t.value ->> 'body') > 10000
      OR t.key !~ '^[a-z]{2,3}(-[A-Z]{2})?$'
      OR (p.locales IS NOT NULL AND t.key <> ALL (p.locales))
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
-- `{ "id", "entity_type", "status", "subject", "created_at", "updated_at", "started_at", "finished_at", "author", "stalled", "counts" }`. `subject` holds the subjects by locale, those left empty not among them. `author` is the address of who started it, else of who wrote it. `counts` holds the recipients by status. `stalled` says that a mailing under way has not moved for five minutes, longer than a run takes.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_summary (p_mailing private.mailings) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object(
    'id', p_mailing.id,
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
    'stalled', p_mailing.status = 'sending' AND p_mailing.active_at < now() - interval '5 minutes',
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
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'admin_list_mailings: reading the project''s mailings is not allowed' USING ERRCODE = '42501';
  END IF;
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
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'admin_get_mailing: reading the project''s mailings is not allowed' USING ERRCODE = '42501';
  END IF;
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
-- The batch being sent is finished. The mails not sent are given back to the project's daily limit. OV007 when the mailing is not under way.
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
-- Nothing happens for one that moved within the last five minutes, so pressing twice starts one run. OV007 when the mailing is not under way.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_continue_mailing (p_project_id uuid, p_mailing_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_mailing private.mailings := private.mailing_checked(p_project_id, p_mailing_id);
BEGIN
  IF v_mailing.status <> 'sending' THEN
    RAISE EXCEPTION 'admin_continue_mailing: the mailing is not under way' USING ERRCODE = 'OV007';
  END IF;
  IF v_mailing.active_at < now() - interval '5 minutes' THEN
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
      SELECT x.id::uuid
      FROM jsonb_array_elements_text(
        public.admin_contestant_page(p_mailing.project_id, p_mailing.entity_type, p_mailing.group_query, p_mailing.group_filters, 0, 0, p_mask, NULL) -> 'ids'
      ) AS x (id)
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
      SELECT a.* FROM private.mailing_addresses(p_project_id, v_mailing.entity_type, v_ids) a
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
        WHERE NOT EXISTS (SELECT 1 FROM public.grants g JOIN auth.users u ON u.id = g.user_id WHERE g.scope = 'entity' AND g.target_type = v_mailing.entity_type AND g.target_id = x.id AND g.role = 'editor' AND private.shown_email(u.email) IS NOT NULL)
          AND x.id NOT IN (SELECT i.entity_id FROM private.announcement_addresses(p_project_id, v_mailing.entity_type, v_ids) i)
      ),
      'digest', (SELECT md5(COALESCE(string_agg(a.email_hash, ',' ORDER BY a.email_hash), '')) FROM address a),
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
        JOIN private.mailing_variables(p_project_id, v_mailing.entity_type, v_ids) v ON v.entity_id = a.entity_id
      ), '[]'::jsonb)
    )
    FROM public.projects p
    WHERE p.id = p_project_id
  );
END;
$$;

--------------------------------------------------------------------------------
-- admin_mailing_start: fix a draft's recipients and begin to send
--
-- p_digest and p_expected_updated_at are those of the audience the administrator confirmed, p_incomplete the keys of its recipients no complete mail can be written to, and p_limit the deployment's daily limit. Returns `{ "recipients" }`, how many will be sent to, or `{ "refused" }`:
-- - `changed`: the texts, the group or an address changed since.
-- - `empty`: nobody would be sent the mail.
-- - `limit`: the mails do not fit in the project's daily limit.
--
-- SECURITY DEFINER; the service role alone calls it, after the Edge Function has checked the administrator, p_actor.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_mailing_start (
  p_actor uuid,
  p_project_id uuid,
  p_mailing_id uuid,
  p_mask jsonb,
  p_digest text,
  p_expected_updated_at timestamptz,
  p_incomplete text[],
  p_limit integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_mailing private.mailings;
  v_ids uuid[];
  v_digest text;
  v_count integer;
BEGIN
  SELECT m.* INTO v_mailing FROM private.mailings m WHERE m.id = p_mailing_id AND m.project_id = p_project_id FOR UPDATE;
  IF v_mailing.id IS NULL OR v_mailing.status <> 'draft' OR v_mailing.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RETURN jsonb_build_object('refused', 'changed');
  END IF;
  v_ids := private.mailing_group(v_mailing, p_mask);

  INSERT INTO private.mailing_recipients (mailing_id, email_hash, position, entity_id, status)
  SELECT
    p_mailing_id,
    a.email_hash,
    row_number() OVER (ORDER BY a.entity_id, a.email_hash),
    a.entity_id,
    CASE WHEN a.email_hash = ANY (p_incomplete) THEN 'incomplete' ELSE 'waiting' END
  FROM private.mailing_addresses(p_project_id, v_mailing.entity_type, v_ids) a;

  SELECT md5(COALESCE(string_agg(r.email_hash, ',' ORDER BY r.email_hash), '')), count(*) FILTER (WHERE r.status = 'waiting')
  INTO v_digest, v_count
  FROM private.mailing_recipients r
  WHERE r.mailing_id = p_mailing_id;

  IF v_digest IS DISTINCT FROM p_digest OR v_count = 0 OR NOT public.mail_allowance_take(p_project_id, v_count, p_limit, p_mailing_id) THEN
    DELETE FROM private.mailing_recipients r WHERE r.mailing_id = p_mailing_id;
    RETURN jsonb_build_object('refused', CASE
      WHEN v_digest IS DISTINCT FROM p_digest THEN 'changed'
      WHEN v_count = 0 THEN 'empty'
      ELSE 'limit'
    END);
  END IF;

  UPDATE private.mailings m SET status = 'sending', started_by = p_actor, started_at = now() WHERE m.id = p_mailing_id;
  PERFORM private.mailing_run(p_mailing_id);
  RETURN jsonb_build_object('recipients', v_count);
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
-- At most p_limit waiting recipients (1..100) become `sending`. Those whose address the contestant no longer has become `gone`, and those an earlier run left `sending` five minutes ago become `unknown`. Each contestant whose recipient was claimed gets a `mail.send` row in public.admin_audit_log.
--
-- Returns null when the mailing is not under way or nobody waits, and otherwise `{ "project_id", "templates", "default_locale", "recipients" }`, each recipient as in admin_mailing_audience.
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
  IF v_mailing.id IS NULL OR v_mailing.status <> 'sending' THEN
    RETURN NULL;
  END IF;

  UPDATE private.mailing_recipients r
  SET status = 'unknown'
  WHERE r.mailing_id = p_mailing_id AND r.status = 'sending' AND r.claimed_at < now() - interval '5 minutes';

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
  JOIN private.mailing_addresses(v_mailing.project_id, v_mailing.entity_type, v_ids) a ON a.email_hash = r.email_hash
  JOIN private.mailing_variables(v_mailing.project_id, v_mailing.entity_type, v_ids) v ON v.entity_id = r.entity_id
  WHERE r.mailing_id = p_mailing_id AND r.email_hash = ANY (v_claimed);

  UPDATE private.mailing_recipients r
  SET status = 'gone'
  WHERE r.mailing_id = p_mailing_id
    AND r.email_hash = ANY (v_claimed)
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_recipients) x WHERE x.value ->> 'key' = r.email_hash);

  IF v_mailing.started_by IS NOT NULL THEN
    PERFORM private.audit_record_as(v_mailing.started_by, v_mailing.project_id, v_mailing.entity_type, x.entity_id, 'mail.send', '{}')
    FROM (SELECT DISTINCT (e.value ->> 'entity_id')::uuid AS entity_id FROM jsonb_array_elements(v_recipients) e) x;
  END IF;

  RETURN jsonb_build_object(
    'project_id', v_mailing.project_id,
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
EXECUTE ON FUNCTION private.mailing_addresses (uuid, public.entity_type, uuid[]),
private.mailing_variables (uuid, public.entity_type, uuid[]),
private.mailing_locale (uuid, text),
private.mailing_run (uuid),
private.mailing_checked (uuid, uuid),
private.mailing_summary (private.mailings),
private.mailing_group (private.mailings, jsonb),
private.mailing_finish (uuid),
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
EXECUTE ON FUNCTION public.mail_allowance_left (uuid, integer),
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
public.mailing_claim (uuid, integer),
public.mailing_record (uuid, jsonb, boolean) TO service_role;
