--------------------------------------------------------------------------------
-- Mass mail from the Admin App
--
-- WHAT IT ADDS. The tables private.mailings, private.mailing_recipients and private.mail_allowance_takes, the functions that write, send and count mailings, the audit action `mail.send`, and in admin_contestant_page a page size of 0, which answers the ids of every match.
--
-- WHAT IT LEAVES. Every table, policy and stored value there is. admin_contestant_page keeps its signature, its grants and its answer to every other page size.
--------------------------------------------------------------------------------
ALTER TABLE public.admin_audit_log
DROP CONSTRAINT admin_audit_log_action_check;

ALTER TABLE public.admin_audit_log
ADD CONSTRAINT admin_audit_log_action_check CHECK (
  action IN (
    'entity.update',
    'entity.confirm',
    'entity.unconfirm',
    'entity.image',
    'address.change',
    'link.send',
    'link.copy',
    'invitation.reissue',
    'invitation.address',
    'invitation.create',
    'invitation.announce',
    'mail.send',
    'editor.detach',
    'identifier.reveal',
    'answers.write',
    'nominations.write',
    'profile.write',
    'nomination.confirm',
    'nomination.unconfirm',
    'nomination.symbol',
    'nomination.parent',
    'nomination.merge',
    'nomination.delete',
    'entity.create',
    'entity.delete',
    'name.reject',
    'name.approve'
  )
  OR entity_id IS NULL
);

--------------------------------------------------------------------------------
-- admin_contestant_page: one page of a project's candidates or organizations
--
-- Arguments: the project; the entity type, `candidate` or `organization` (any other raises 22023); a free-text query; the filters, an object of the optional members below, a malformed one raising 22023; the page size, clamped to 1..50, or 0 for no page and the ids of every match; the offset, at least 0; the identifier mask spec (private.mask_identity_value); and the locale that orders organizations by name.
--
-- The filters, all of which a listed row passes:
-- - `account_state`: `identity-provider`, `email`, `invited` or `none`.
-- - `last_sign_in`: `never` when no editor account has signed in, an entity with no account among them; `last-7-days`, `over-7-days` or `over-30-days` for the time since the latest sign-in of any.
-- - `confirmed`, `nominated` (booleans): whether the entity is confirmed, and whether it has a nomination, confirmed or not.
-- - `required_info_missing` (boolean): whether a required info question is unanswered (private.contestant_question_counts), or the entity is not confirmed and lacks a name the Contestant App requires: a candidate's first or last name, an organization's name in the project's default locale.
-- - `unanswered`: `any` when an opinion question the entity is asked is unanswered, `all` when it is asked some and has answered none (private.contestant_question_counts).
-- - `election_id`, `constituency_id`, `organization_id` (uuid strings): the entity has a nomination that is in the election, in the constituency and, for a candidate, under the organization, directly or through one of its factions; the ones given must hold for one and the same nomination.
--
-- Returns `{ "total", "rows", "elections", "constituencies", "organizations" }`:
-- - `total`: the number of rows that pass the query and the filters.
-- - `rows`: the page, candidates ordered by last name, first name and id, organizations by their name in p_locale, else the project default locale, else any name the row holds (get_localized), and id. Each row has `id`, `first_name`, `last_name`, `name`, `short_name` (names as stored, localized ones as jsonb by locale), `confirmed`, `external_id`, `updated_at`, `account_state`, `account_count`, `accounts` (every editor account in grant order, each `{ "user_id", "email", "masked_identifier" }`, a placeholder address as null) and `nominations` (each `{ "election_id", "election_symbol", "parent_name", "constituency_name", "confirmed" }`, only the filtered election's when `election_id` is set).
-- - `elections`: every election of the project, `{ "id", "name", "sort_order" }`.
-- - `constituencies`: every constituency of the project, `{ "id", "name", "election_ids" }`, the elections whose constituency groups hold it.
-- - `organizations`: when candidates are listed, the organizations of the project that are nominated anywhere, by name, `{ "id", "name" }`.
-- - `ids`: with a page size of 0 alone, the id of every match, in the list's order.
--
-- The account state is `identity-provider` when the first editor account (by grant creation, then user id) was made by an identity provider, `email` when there is an editor account otherwise, which signs in by email, `invited` when there is none and an unclaimed invitation exists, expired or not, and `none` otherwise.
--
-- The query matches, case-insensitively and as a literal substring, the first and last name, every value of the names, every real address and masked identifier of the editor accounts, the external id and the election symbols of the listed nominations. It is compared with strpos, never a LIKE pattern, so `%` and `_` match themselves. Party, alliance and constituency names are not searched, and neither a placeholder address nor an unmasked identifier ever enters the searched text.
--
-- It writes nothing.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_contestant_page (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_query text,
  p_filters jsonb,
  p_limit integer,
  p_offset integer,
  p_mask jsonb,
  p_locale text
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_filters jsonb := CASE WHEN jsonb_typeof(p_filters) = 'object' THEN p_filters ELSE '{}'::jsonb END;
  v_query text := NULLIF(lower(btrim(p_query)), '');
  v_ids_only boolean := COALESCE(p_limit = 0, false);
  v_limit integer := CASE WHEN p_limit = 0 THEN 0 ELSE least(greatest(COALESCE(p_limit, 50), 1), 50) END;
  v_offset integer := greatest(COALESCE(p_offset, 0), 0);
  v_state text;
  v_confirmed boolean;
  v_last_sign_in text;
  v_nominated boolean;
  v_info_missing boolean;
  v_unanswered text;
  v_election uuid;
  v_constituency uuid;
  v_organization uuid;
  v_default_locale text := public.project_default_locale(p_project_id);
  v_result jsonb;
BEGIN
  IF p_entity_type IS NULL OR p_entity_type NOT IN ('candidate', 'organization') THEN
    RAISE EXCEPTION 'admin_contestant_page: only candidates and organizations are listed'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.admin_contestant_filter_check(v_filters);
  v_state := v_filters ->> 'account_state';
  v_last_sign_in := v_filters ->> 'last_sign_in';
  v_confirmed := (v_filters ->> 'confirmed')::boolean;
  v_nominated := (v_filters ->> 'nominated')::boolean;
  v_info_missing := (v_filters ->> 'required_info_missing')::boolean;
  v_unanswered := v_filters ->> 'unanswered';
  v_election := (v_filters ->> 'election_id')::uuid;
  v_constituency := (v_filters ->> 'constituency_id')::uuid;
  v_organization := (v_filters ->> 'organization_id')::uuid;

  WITH ent AS (
    SELECT
      c.id,
      c.first_name,
      c.last_name,
      NULL::jsonb AS name,
      c.short_name,
      c.confirmed,
      c.external_id,
      c.updated_at,
      c.last_name AS sort_a,
      c.first_name AS sort_b
    FROM public.candidates c
    WHERE p_entity_type = 'candidate'
      AND c.project_id = p_project_id
    UNION ALL
    SELECT
      o.id,
      NULL::text,
      NULL::text,
      o.name,
      o.short_name,
      o.confirmed,
      o.external_id,
      o.updated_at,
      public.get_localized(CASE WHEN jsonb_typeof(o.name) = 'object' THEN o.name END, p_locale, v_default_locale),
      NULL::text
    FROM public.organizations o
    WHERE p_entity_type = 'organization'
      AND o.project_id = p_project_id
  ), acct AS (
    SELECT
      g.target_id AS entity_id,
      u.id AS user_id,
      private.shown_email(u.email) AS email,
      (COALESCE(u.raw_app_meta_data ? 'identity_provider', false) OR m.user_id IS NOT NULL) AS via_idp,
      NULLIF(private.mask_identity_value(m.match_value, p_mask), '') AS masked_identifier,
      u.last_sign_in_at,
      row_number() OVER (PARTITION BY g.target_id ORDER BY g.created_at, u.id) AS ord
    FROM public.grants g
    JOIN auth.users u ON u.id = g.user_id
    LEFT JOIN private.identity_match_values m ON m.user_id = u.id
    WHERE g.scope = 'entity'
      AND g.target_type = p_entity_type
      AND g.role = 'editor'
      AND g.target_id IN (SELECT ent.id FROM ent)
  ), noms AS (
    SELECT
      COALESCE(n.candidate_id, n.organization_id) AS entity_id,
      n.id AS nomination_id,
      n.election_id,
      n.election_symbol,
      n.constituency_id,
      n.confirmed,
      COALESCE(po.name, pf.name, pa.name) AS parent_name,
      co.name AS constituency_name,
      el.sort_order AS election_sort,
      (v_constituency IS NULL OR n.constituency_id = v_constituency)
        AND (v_organization IS NULL OR COALESCE(p.organization_id, fp.organization_id) IS NOT DISTINCT FROM v_organization) AS in_scope
    FROM public.nominations n
    JOIN public.elections el ON el.id = n.election_id
    JOIN public.constituencies co ON co.id = n.constituency_id
    LEFT JOIN public.nominations p ON p.id = n.parent_nomination_id
    LEFT JOIN public.nominations fp ON fp.id = p.parent_nomination_id AND p.faction_id IS NOT NULL
    LEFT JOIN public.organizations po ON po.id = p.organization_id
    LEFT JOIN public.factions pf ON pf.id = p.faction_id
    LEFT JOIN public.alliances pa ON pa.id = p.alliance_id
    WHERE n.project_id = p_project_id
      AND n.entity_type = p_entity_type
      AND (v_election IS NULL OR n.election_id = v_election)
  ), acct_agg AS (
    SELECT
      acct.entity_id,
      count(*) AS account_count,
      bool_or(acct.ord = 1 AND acct.via_idp) AS first_via_idp,
      max(acct.last_sign_in_at) AS last_sign_in_at,
      string_agg(concat_ws(E'\n', acct.email, acct.masked_identifier), E'\n') AS haystack,
      jsonb_agg(
        jsonb_build_object('user_id', acct.user_id, 'email', acct.email, 'masked_identifier', acct.masked_identifier)
        ORDER BY acct.ord
      ) AS accounts
    FROM acct
    GROUP BY acct.entity_id
  ), noms_agg AS (
    SELECT
      noms.entity_id,
      bool_or(noms.in_scope) AS in_scope,
      string_agg(noms.election_symbol, E'\n') AS haystack,
      jsonb_agg(
        jsonb_build_object(
          'election_id', noms.election_id,
          'election_symbol', noms.election_symbol,
          'parent_name', noms.parent_name,
          'constituency_name', noms.constituency_name,
          'confirmed', noms.confirmed
        )
        ORDER BY noms.election_sort NULLS LAST, noms.election_id, noms.nomination_id
      ) AS nominations
    FROM noms
    GROUP BY noms.entity_id
  ), invited AS (
    SELECT DISTINCT i.target_id AS entity_id
    FROM public.invitations i
    WHERE i.project_id = p_project_id
      AND i.scope = 'entity'
      AND i.target_type = p_entity_type
      AND i.role = 'editor'
      AND i.claimed_at IS NULL
  ), counts AS (
    SELECT qc.*
    FROM private.contestant_question_counts(p_project_id, p_entity_type) qc
    WHERE v_info_missing IS NOT NULL
      OR v_unanswered IS NOT NULL
  ), rowstate AS (
    SELECT
      ent.*,
      CASE
        WHEN aa.first_via_idp THEN 'identity-provider'
        WHEN aa.entity_id IS NOT NULL THEN 'email'
        WHEN iv.entity_id IS NOT NULL THEN 'invited'
        ELSE 'none'
      END AS account_state,
      COALESCE(aa.account_count, 0) AS account_count,
      COALESCE(aa.accounts, '[]'::jsonb) AS accounts,
      COALESCE(na.nominations, '[]'::jsonb) AS nominations,
      na.entity_id IS NOT NULL AS nominated,
      COALESCE(na.in_scope, false) AS in_scope,
      aa.last_sign_in_at,
      concat_ws(
        E'\n',
        ent.first_name || ' ' || ent.last_name,
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(ent.name) = 'object' THEN ent.name END) t),
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(ent.short_name) = 'object' THEN ent.short_name END) t),
        aa.haystack,
        ent.external_id,
        na.haystack
      ) AS haystack
    FROM ent
    LEFT JOIN acct_agg aa ON aa.entity_id = ent.id
    LEFT JOIN noms_agg na ON na.entity_id = ent.id
    LEFT JOIN invited iv ON iv.entity_id = ent.id
  ), matched AS (
    SELECT rs.*
    FROM rowstate rs
    LEFT JOIN counts qc ON qc.entity_id = rs.id
    WHERE (v_state IS NULL OR rs.account_state = v_state)
      AND (v_confirmed IS NULL OR rs.confirmed = v_confirmed)
      AND (v_nominated IS NULL OR rs.nominated = v_nominated)
      AND (num_nonnulls(v_election, v_constituency, v_organization) = 0 OR rs.in_scope)
      AND CASE v_last_sign_in
        WHEN 'never' THEN rs.last_sign_in_at IS NULL
        WHEN 'last-7-days' THEN rs.last_sign_in_at >= now() - interval '7 days'
        WHEN 'over-7-days' THEN rs.last_sign_in_at < now() - interval '7 days'
        WHEN 'over-30-days' THEN rs.last_sign_in_at < now() - interval '30 days'
        ELSE true
      END
      AND (v_info_missing IS NULL
           OR v_info_missing = (
             COALESCE(qc.required_info_unanswered, 0) > 0
             OR (NOT rs.confirmed AND CASE p_entity_type
               WHEN 'candidate' THEN private.blank_trimmed(rs.first_name) = '' OR private.blank_trimmed(rs.last_name) = ''
               ELSE COALESCE(private.blank_trimmed(rs.name ->> v_default_locale), '') = ''
             END)
           ))
      AND CASE v_unanswered
        WHEN 'any' THEN qc.opinion_unanswered > 0
        WHEN 'all' THEN qc.opinion_asked > 0 AND qc.opinion_unanswered = qc.opinion_asked
        ELSE true
      END
      AND (v_query IS NULL OR strpos(lower(rs.haystack), v_query) > 0)
  ), page AS (
    SELECT matched.*
    FROM matched
    ORDER BY matched.sort_a, matched.sort_b, matched.id
    LIMIT v_limit OFFSET v_offset
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM matched),
    'rows', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', page.id,
          'first_name', page.first_name,
          'last_name', page.last_name,
          'name', page.name,
          'short_name', page.short_name,
          'confirmed', page.confirmed,
          'external_id', page.external_id,
          'updated_at', page.updated_at,
          'account_state', page.account_state,
          'account_count', page.account_count,
          'accounts', page.accounts,
          'nominations', page.nominations
        )
        ORDER BY page.sort_a, page.sort_b, page.id
      )
      FROM page
    ), '[]'::jsonb),
    'elections', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object('id', el.id, 'name', el.name, 'sort_order', el.sort_order)
        ORDER BY el.sort_order NULLS LAST, el.id
      )
      FROM public.elections el
      WHERE el.project_id = p_project_id
    ), '[]'::jsonb),
    'constituencies', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', co.id,
          'name', co.name,
          'election_ids', COALESCE((
            SELECT jsonb_agg(DISTINCT ecg.election_id)
            FROM public.constituency_group_constituencies cgc
            JOIN public.election_constituency_groups ecg ON ecg.constituency_group_id = cgc.constituency_group_id
            WHERE cgc.constituency_id = co.id
          ), '[]'::jsonb)
        )
        ORDER BY co.sort_order NULLS LAST, co.id
      )
      FROM public.constituencies co
      WHERE co.project_id = p_project_id
    ), '[]'::jsonb),
    'organizations', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name) ORDER BY public.get_localized(CASE WHEN jsonb_typeof(o.name) = 'object' THEN o.name END, p_locale, v_default_locale), o.id)
      FROM public.organizations o
      WHERE p_entity_type = 'candidate'
        AND o.project_id = p_project_id
        AND EXISTS (SELECT 1 FROM public.nominations n WHERE n.organization_id = o.id AND n.project_id = p_project_id)
    ), '[]'::jsonb)
  ) || CASE
    WHEN v_ids_only THEN jsonb_build_object('ids', COALESCE((SELECT jsonb_agg(matched.id ORDER BY matched.sort_a, matched.sort_b, matched.id) FROM matched), '[]'::jsonb))
    ELSE '{}'::jsonb
  END INTO v_result;

  RETURN v_result;
END;
$$;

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
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'sending', 'sent', 'failed', 'incomplete', 'gone', 'unknown')),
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
) RETURNS TABLE (email_hash text, email text, entity_id uuid, has_account boolean, preferred_locale text) LANGUAGE sql STABLE SECURITY DEFINER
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
CREATE OR REPLACE FUNCTION public.admin_list_mailings (p_project_id uuid, p_limit integer, p_offset integer) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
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
CREATE OR REPLACE FUNCTION public.admin_mailing_audience (p_project_id uuid, p_mailing_id uuid, p_mask jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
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
CREATE OR REPLACE FUNCTION public.mailing_record (p_mailing_id uuid, p_outcomes jsonb, p_continue boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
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
public.admin_mailing_start (uuid, uuid, uuid, jsonb, text, timestamptz, text[], integer),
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
public.admin_mailing_start (uuid, uuid, uuid, jsonb, text, timestamptz, text[], integer),
public.mailing_claim (uuid, integer),
public.mailing_record (uuid, jsonb, boolean) TO service_role;
