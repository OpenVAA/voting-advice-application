-- Admin contestant service-role RPC functions
--
-- Functions:
-- - private.admin_address_privileged() - whether an open invitation of any project promises an address anything beyond entity-editor grants on the contestants of a project
-- - private.admin_account_privileged() - whether an account holds any grant beyond entity-editor grants on the contestants of a project, or its address is privileged
-- - private.admin_entity_in_project() - whether a candidate or an organization belongs to a project
-- - private.admin_entity_editor_held() - whether a user holds the editor grant on a candidate or an organization of a project
-- - private.admin_contestant_filter_check() - refuse a malformed filter of the list
-- - private.admin_contestant_matches() - the candidates or organizations a search of the list finds
-- - admin_contestant_page() - one page of a project's candidates or organizations, searched and filtered, with their accounts and nominations
-- - admin_contestant_ids() - every candidate or organization of a project a search and filters find, as ids
-- - admin_contestant_account() - the accounts, invitations and recent history of one candidate or organization
-- - admin_identifier_reveal() - an editor account's identity match value and personal identifiers in full, recorded in the audit log
-- - admin_link_request() - which mail an administrator's sign-in or recovery link for an account or an invitation earns, under the shared link throttle
-- - admin_address_change_check() - whether an editor account's address may be changed to a new one
-- - admin_audit_record() - write one audit row for a named administrator
-- - admin_request_notice_claim() - claim the decided, unmailed request notices of a page of contestants of one batch for mailing, with their recipients
--
-- WHO CALLS THEM. The `contestant-admin` Edge Function, as the service role, after it has verified the caller's token, checked that the caller holds `project.edit_entities` on the project and that the project is the deployment's. Every argument is therefore trusted: the functions check nothing about their caller, and p_actor is the user id the Edge Function verified. They read auth.users and private.identity_match_values, which no API role may read, so the service role alone may execute them.
--
-- PLACEHOLDER ADDRESSES. An account an identity provider created has an address on the placeholder domain (private.is_placeholder_email) that carries its identifier. Every answer shows such an address as null, and the page search never sees it.
--
-- PRIVILEGED ACCOUNTS AND ADDRESSES. A link, an address change or a reveal for an account holding any grant beyond entity-editor grants on the project's candidates and organizations is refused as `privileged`, through private.admin_account_privileged: a recovery link or a new address would hand the administrator an account with more authority than the contestant's. An open invitation is a grant waiting for whoever signs in with its address confirmed (claim_invitations), so an address that an open invitation of any project promises more than that is privileged too, through private.admin_address_privileged: the account holding it is privileged, a link for an invitation to it is refused, and an address change to it is refused.
--
-- Depends on:
-- - 102-entities.sql, 104-nominations.sql, 101-elections.sql (the listed rows)
-- - 300-auth-tables.sql (public.grants)
-- - 010-utility-functions.sql (get_localized)
-- - 301-auth-functions.sql (private.user_password_set, private.user_has_second_factor, private.entity_project_id, private.account_ids_with_email, project_default_locale)
-- - 305-invitations.sql (public.invitations)
-- - 506-invitation-rpcs.sql (private.identity_match_values, private.email_link_slots_take, private.invitation_is_open, private.invitation_mode_allowed)
-- - 507-admin-contestant-rpcs.sql (private.audit_record_as, private.is_placeholder_email, private.shown_email, private.mask_identity_value)
-- - 111-contestant-requests.sql (public.contestant_requests)
-- - 520-contestant-question-counts.sql (private.contestant_question_counts)
--------------------------------------------------------------------------------
-- admin_address_privileged: is an address promised more than contestant editing in a project?
--
-- True when an open invitation (private.invitation_is_open) of any project is addressed to p_email, as its `email` or as a code row's pending address, and promises anything other than an entity-scope `editor` grant on a candidate or an organization of p_project_id: a project-scope invitation, an invitation of another project, or an editor invitation on a faction or an alliance. True also for an address invited to administer an account. The address is compared trimmed and lower-cased, as the table stores both columns, so the indexes on each serve the lookup. False for a null or blank address.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admin_address_privileged (p_project_id uuid, p_email text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.invitations i
    WHERE (
        i.email = NULLIF(lower(btrim(p_email)), '')
        OR i.pending_email = NULLIF(lower(btrim(p_email)), '')
      )
      AND private.invitation_is_open(i)
      AND NOT (
        i.project_id = p_project_id
        AND i.scope = 'entity'
        AND i.role = 'editor'
        AND i.target_type IN ('candidate', 'organization')
      )
  )
  OR EXISTS (SELECT 1 FROM private.account_invitations i WHERE i.email = lower(btrim(p_email)));
$$;

--------------------------------------------------------------------------------
-- admin_account_privileged: does an account hold, or wait for, more than contestant editing in a project?
--
-- True when the user holds any row of public.grants other than an entity-scope `editor` grant on a candidate or an organization of p_project_id: a project, account or global grant, an `admin` entity grant, an editor grant on a faction or an alliance, or an editor grant on another project's entity. True also when the account's address is privileged (private.admin_address_privileged), because the account would claim those invitations. False for a user with no grant and no such invitation, and for a null user.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admin_account_privileged (p_project_id uuid, p_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.grants g
    WHERE g.user_id = p_user_id
      AND NOT (
        g.scope = 'entity'
        AND g.role = 'editor'
        AND (
          (g.target_type = 'candidate'
            AND EXISTS (SELECT 1 FROM public.candidates c WHERE c.id = g.target_id AND c.project_id = p_project_id))
          OR (g.target_type = 'organization'
            AND EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = g.target_id AND o.project_id = p_project_id))
        )
      )
  )
  OR EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id = p_user_id
      AND private.admin_address_privileged(p_project_id, u.email)
  );
$$;

--------------------------------------------------------------------------------
-- admin_account_beyond_contestants: does an account hold, or wait for, more than contestant editing in any project?
--
-- True when the user holds any row of public.grants other than an entity-scope `editor` grant on a candidate or an organization, of whichever project, or when an open invitation (private.invitation_is_open) to the account's address, as its `email` or as a code row's pending address, promises anything else, or the address is invited to administer an account. private.admin_account_privileged counts contestant editing in another project as more, and this does not: a contestant of two projects who lost the second factor is locked out of both, so an administrator of either may remove it. False for a null user.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admin_account_beyond_contestants (p_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.grants g
    WHERE g.user_id = p_user_id
      AND NOT (g.scope = 'entity' AND g.role = 'editor' AND g.target_type IN ('candidate', 'organization'))
  )
  OR EXISTS (
    SELECT 1
    FROM auth.users u
    JOIN public.invitations i ON lower(btrim(u.email)) IN (i.email, i.pending_email)
    WHERE u.id = p_user_id
      AND private.invitation_is_open(i)
      AND NOT (i.scope = 'entity' AND i.role = 'editor' AND i.target_type IN ('candidate', 'organization'))
  )
  OR EXISTS (
    SELECT 1
    FROM auth.users u
    JOIN private.account_invitations i ON i.email = lower(btrim(u.email))
    WHERE u.id = p_user_id
  );
$$;

--------------------------------------------------------------------------------
-- admin_entity_in_project: is this a candidate or an organization of the project?
--
-- False for every other entity type, for an id of another project and for a null argument. The entity's project is private.entity_project_id's answer.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admin_entity_in_project (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    p_entity_type IN ('candidate', 'organization')
      AND private.entity_project_id(p_entity_type, p_entity_id) = p_project_id,
    false
  );
$$;

--------------------------------------------------------------------------------
-- admin_entity_editor_held: does the user edit this candidate or organization of the project?
--
-- True when the entity belongs to p_project_id (private.admin_entity_in_project) and the user holds the entity-scope `editor` grant on it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admin_entity_editor_held (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_user_id uuid
) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT private.admin_entity_in_project(p_project_id, p_entity_type, p_entity_id)
    AND EXISTS (
      SELECT 1
      FROM public.grants g
      WHERE g.user_id = p_user_id
        AND g.scope = 'entity'
        AND g.target_type = p_entity_type
        AND g.target_id = p_entity_id
        AND g.role = 'editor'
    );
$$;

-- Called only by the definer functions below, as their owner.
REVOKE
EXECUTE ON FUNCTION private.admin_address_privileged (uuid, text),
private.admin_account_beyond_contestants (uuid),
private.admin_account_privileged (uuid, uuid),
private.admin_entity_in_project (uuid, public.entity_type, uuid),
private.admin_entity_editor_held (uuid, public.entity_type, uuid, uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- admin_contestant_filter_check: refuse a malformed filter of admin_contestant_page
--
-- A known member that is absent or null is no filter. One of the wrong JSON type, a text outside its known values, or a member of another name raises 22023 naming the member: a mailing stores its filters, and one that is not understood would widen its group.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admin_contestant_filter_check (p_filters jsonb) RETURNS void LANGUAGE plpgsql IMMUTABLE
SET
  search_path = '' AS $$
DECLARE
  v_member record;
BEGIN
  FOR v_member IN
    SELECT f.key, f.value, k.kind, k.choices
    FROM jsonb_each(p_filters) AS f (key, value)
    LEFT JOIN (VALUES
      ('account_state', 'choice', ARRAY['identity-provider', 'email', 'invited', 'none']),
      ('last_sign_in', 'choice', ARRAY['never', 'last-7-days', 'over-7-days', 'over-30-days']),
      ('unanswered', 'choice', ARRAY['any', 'all']),
      ('confirmed', 'boolean', NULL),
      ('nominated', 'boolean', NULL),
      ('required_info_missing', 'boolean', NULL),
      ('election_id', 'uuid', NULL),
      ('constituency_id', 'uuid', NULL),
      ('organization_id', 'uuid', NULL)
    ) k (key, kind, choices) ON k.key = f.key
    WHERE f.value <> 'null' OR k.key IS NULL
  LOOP
    IF v_member.kind IS NULL THEN
      RAISE EXCEPTION 'admin_contestant_page: unknown filter %', v_member.key
        USING ERRCODE = '22023';
    END IF;
    IF NOT (CASE v_member.kind
      WHEN 'boolean' THEN jsonb_typeof(v_member.value) = 'boolean'
      WHEN 'choice' THEN jsonb_typeof(v_member.value) = 'string' AND v_member.value #>> '{}' = ANY (v_member.choices)
      ELSE jsonb_typeof(v_member.value) = 'string'
        AND v_member.value #>> '{}' ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    END) THEN
      RAISE EXCEPTION 'admin_contestant_page: malformed % filter', v_member.key
        USING ERRCODE = '22023';
    END IF;
  END LOOP;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.admin_contestant_filter_check (jsonb)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- admin_contestant_matches: a project's candidates or organizations that a search of the contestant list finds
--
-- Arguments: the project; the entity type, `candidate` or `organization` (any other raises 22023); a free-text query; the filters, an object of the optional members below, a malformed or unknown one raising 22023; the identifier mask spec (private.mask_identity_value); and the locale that orders organizations by name.
--
-- A test contestant (536-test-contestants.sql) is never found, so the list, its search for ids and a mailing's group hold real contestants alone.
--
-- The filters, all of which a listed row passes:
-- - `account_state`: `identity-provider`, `email`, `invited` or `none`.
-- - `last_sign_in`: `never` when no editor account has signed in, an entity with no account among them; `last-7-days`, `over-7-days` or `over-30-days` for the time since the latest sign-in of any.
-- - `confirmed`, `nominated` (booleans): whether the entity is confirmed, and whether it has a nomination, confirmed or not.
-- - `required_info_missing` (boolean): whether a required info question is unanswered (private.contestant_question_counts), or the entity is not confirmed and lacks a name the Contestant App requires: a candidate's first or last name, an organization's name in the project's default locale.
-- - `unanswered`: `any` when an opinion question the entity is asked is unanswered, `all` when it is asked some and has answered none (private.contestant_question_counts).
-- - `election_id`, `constituency_id`, `organization_id` (uuid strings): the entity has a nomination that is in the election, in the constituency and, for a candidate, under the organization, directly or through one of its factions; the ones given must hold for one and the same nomination.
--
-- Each row has what admin_contestant_page lists of it, and `sort_a` and `sort_b`, which with `id` order the list: candidates by last name and first name, organizations by their name in p_locale, else the project default locale, else any name the row holds (get_localized).
--
-- The account state is `identity-provider` when the first editor account (by grant creation, then user id) was made by an identity provider, `email` when there is an editor account otherwise, which signs in by email, `invited` when there is none and an unclaimed invitation exists, expired or not, and `none` otherwise.
--
-- The query matches, case-insensitively and as a literal substring, the first and last name, every value of the names, every real address and masked identifier of the editor accounts, the external id and the election symbols of the listed nominations. It is compared with strpos, never a LIKE pattern, so `%` and `_` match themselves. Party, alliance and constituency names are not searched, and neither a placeholder address nor an unmasked identifier ever enters the searched text.
--
-- SECURITY DEFINER and executed by no API role: admin_contestant_page, admin_contestant_ids and private.mailing_group (521-admin-mailing-rpcs.sql) call it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admin_contestant_matches (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_query text,
  p_filters jsonb,
  p_mask jsonb,
  p_locale text
) RETURNS TABLE (
  id uuid,
  first_name text,
  last_name text,
  name jsonb,
  short_name jsonb,
  confirmed boolean,
  external_id text,
  updated_at timestamptz,
  account_state text,
  account_count bigint,
  accounts jsonb,
  nominations jsonb,
  sort_a text,
  sort_b text
) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_filters jsonb := CASE WHEN jsonb_typeof(p_filters) = 'object' THEN p_filters ELSE '{}'::jsonb END;
  v_query text := NULLIF(lower(btrim(p_query)), '');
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

  RETURN QUERY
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
      AND NOT c.is_test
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
      AND NOT o.is_test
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
        AND (v_organization IS NULL OR COALESCE(p.organization_id, pf.organization_id) IS NOT DISTINCT FROM v_organization) AS in_scope
    FROM public.nominations n
    JOIN public.elections el ON el.id = n.election_id
    JOIN public.constituencies co ON co.id = n.constituency_id
    LEFT JOIN public.nominations p ON p.id = n.parent_nomination_id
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
  )
  SELECT
    rs.id, rs.first_name, rs.last_name, rs.name, rs.short_name, rs.confirmed, rs.external_id, rs.updated_at,
    rs.account_state, rs.account_count, rs.accounts, rs.nominations, rs.sort_a, rs.sort_b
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
    AND (v_query IS NULL OR strpos(lower(rs.haystack), v_query) > 0);
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.admin_contestant_matches (
  uuid,
  public.entity_type,
  text,
  jsonb,
  jsonb,
  text
)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- admin_contestant_page: one page of a project's candidates or organizations
--
-- Arguments: the project, the entity type, the query, the filters, the identifier mask spec and the locale as private.admin_contestant_matches takes them, and its refusals; the page size, clamped to 1..50; and the offset, at least 0.
--
-- Returns `{ "total", "rows", "elections", "constituencies", "organizations" }`:
-- - `total`: the number of rows that pass the query and the filters.
-- - `rows`: the page, in the order private.admin_contestant_matches gives. Each row has `id`, `first_name`, `last_name`, `name`, `short_name` (names as stored, localized ones as jsonb by locale), `image` (the stored image, read for the page's rows alone), `confirmed`, `external_id`, `updated_at`, `account_state`, `account_count`, `accounts` (every editor account in grant order, each `{ "user_id", "email", "masked_identifier" }`, a placeholder address as null) and `nominations` (each `{ "election_id", "election_symbol", "parent_name", "constituency_name", "confirmed" }`, only the filtered election's when `election_id` is set).
-- - `elections`: every election of the project, `{ "id", "name", "sort_order" }`.
-- - `constituencies`: every constituency of the project, `{ "id", "name", "election_ids" }`, the elections whose constituency groups hold it.
-- - `organizations`: when candidates are listed, the organizations of the project that are nominated anywhere, test ones left out, by name, `{ "id", "name" }`.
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
  v_limit integer := least(greatest(COALESCE(p_limit, 50), 1), 50);
  v_offset integer := greatest(COALESCE(p_offset, 0), 0);
  v_default_locale text := public.project_default_locale(p_project_id);
  v_result jsonb;
BEGIN
  WITH matched AS MATERIALIZED (
    SELECT m.* FROM private.admin_contestant_matches(p_project_id, p_entity_type, p_query, p_filters, p_mask, p_locale) m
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
          'image', CASE p_entity_type
            WHEN 'candidate' THEN (SELECT c.image FROM public.candidates c WHERE c.id = page.id)
            ELSE (SELECT o.image FROM public.organizations o WHERE o.id = page.id)
          END,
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
        AND NOT o.is_test
        AND EXISTS (SELECT 1 FROM public.nominations n WHERE n.organization_id = o.id AND n.project_id = p_project_id)
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

--------------------------------------------------------------------------------
-- admin_contestant_ids: every candidate or organization a search of the contestant list finds
--
-- Arguments: the project, the entity type, the query, the filters and the identifier mask spec as private.admin_contestant_matches takes them, and its refusals.
--
-- Returns the ids of every match, however many, in the order the list has in the project's default locale; an empty array when there is none. It writes nothing.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_contestant_ids (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_query text,
  p_filters jsonb,
  p_mask jsonb
) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(array_agg(m.id ORDER BY m.sort_a, m.sort_b, m.id), '{}')
  FROM private.admin_contestant_matches(p_project_id, p_entity_type, p_query, p_filters, p_mask, NULL) m;
$$;

--------------------------------------------------------------------------------
-- admin_contestant_account: the support summary of one candidate or organization
--
-- Arguments: the project, the entity type and id, the identifier mask spec, the number of history rows, clamped to 1..50, and the administrator who reads it.
--
-- Returns null when the entity is not a candidate or an organization of p_project_id, and otherwise `{ "accounts", "invitations", "history" }`:
-- - `accounts`: every editor account of the entity in grant order, each with `user_id`, `email` (null for a placeholder address), `email_confirmed` (false for a placeholder address), `password_set` (private.user_password_set), `second_factor_enrolled` (whether the account has a verified second factor), `second_factor_removable` (whether an administrator of the project may remove it, private.admin_account_beyond_contestants), `sign_in_method` (`identity-provider` for an account an identity provider made, else `email`), `last_sign_in_at`, `preferred_locale`, `masked_identifier` (null when there is none) and `privileged` (private.admin_account_privileged).
-- - `invitations`: the entity's editor invitations, newest first, each with `id`, `kind` (`email` or `code`), `email` (null for a code), `state` (`claimed`, `expired`, `suspended` or `open`), `created_at` and `expires_at`. An open invitation (private.invitation_is_open) is `suspended` while it is not honoured (private.invitation_mode_allowed): the project does not allow its way of registering for its entity type, or the Contestant App is closed. It is honoured again, and `open`, once both allow it.
-- - `history`: the entity's newest audit rows, each with `action`, `fields`, `details`, `created_at`, `actor_email`, the acting administrator's address as private.shown_actor_email (524-account-rpcs.sql) shows it, null when the user is gone, the address is a placeholder or p_actor may not be shown it, and `program_name`, the connected program that acted for them, null when they acted themselves.
--
-- It writes nothing.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_contestant_account (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_mask jsonb,
  p_history_limit integer,
  p_actor uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_history_limit integer := least(greatest(COALESCE(p_history_limit, 10), 1), 50);
  v_result jsonb;
BEGIN
  IF NOT private.admin_entity_in_project(p_project_id, p_entity_type, p_entity_id) THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
    'accounts', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'user_id', u.id,
          'email', private.shown_email(u.email),
          'email_confirmed', (u.email_confirmed_at IS NOT NULL AND NOT private.is_placeholder_email(u.email)),
          'password_set', private.user_password_set(u.id),
          'second_factor_enrolled', private.user_has_second_factor(u.id),
          'second_factor_removable', private.user_has_second_factor(u.id) AND NOT private.admin_account_beyond_contestants(u.id),
          'sign_in_method', CASE
            WHEN COALESCE(u.raw_app_meta_data ? 'identity_provider', false) OR m.user_id IS NOT NULL THEN 'identity-provider'
            ELSE 'email'
          END,
          'last_sign_in_at', u.last_sign_in_at,
          'preferred_locale', u.raw_user_meta_data ->> 'preferred_locale',
          'masked_identifier', NULLIF(private.mask_identity_value(m.match_value, p_mask), ''),
          'privileged', private.admin_account_privileged(p_project_id, u.id)
        )
        ORDER BY g.created_at, u.id
      )
      FROM public.grants g
      JOIN auth.users u ON u.id = g.user_id
      LEFT JOIN private.identity_match_values m ON m.user_id = u.id
      WHERE g.scope = 'entity'
        AND g.target_type = p_entity_type
        AND g.target_id = p_entity_id
        AND g.role = 'editor'
    ), '[]'::jsonb),
    'invitations', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', i.id,
          'kind', CASE WHEN i.email IS NOT NULL THEN 'email' ELSE 'code' END,
          'email', i.email,
          'state', CASE
            WHEN i.claimed_at IS NOT NULL THEN 'claimed'
            WHEN NOT private.invitation_is_open(i) THEN 'expired'
            WHEN NOT private.invitation_mode_allowed(i) THEN 'suspended'
            ELSE 'open'
          END,
          'created_at', i.created_at,
          'expires_at', i.expires_at
        )
        ORDER BY i.created_at DESC, i.id
      )
      FROM public.invitations i
      WHERE i.project_id = p_project_id
        AND i.scope = 'entity'
        AND i.target_type = p_entity_type
        AND i.target_id = p_entity_id
        AND i.role = 'editor'
    ), '[]'::jsonb),
    'history', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'action', h.action,
          'fields', to_jsonb(h.fields),
          'details', h.details,
          'created_at', h.created_at,
          'actor_email', h.actor_email,
          'program_name', h.program_name
        )
        ORDER BY h.created_at DESC, h.id DESC
      )
      FROM (
        SELECT
          l.id,
          l.action,
          l.fields,
          l.details,
          l.created_at,
          private.shown_actor_email(l.actor_id, l.actor_scope, private.project_account_id(p_project_id), p_actor) AS actor_email,
          l.program_name
        FROM public.admin_audit_log l
        WHERE l.project_id = p_project_id
          AND l.entity_type = p_entity_type
          AND l.entity_id = p_entity_id
        ORDER BY l.created_at DESC, l.id DESC
        LIMIT v_history_limit
      ) h
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

--------------------------------------------------------------------------------
-- admin_identifier_reveal: an editor account's identity match value and personal identifiers, in full
--
-- Arguments: the project, the entity type and id, the account and the acting administrator.
--
-- Returns `{ "refused": "not-found" }` unless the user holds the editor grant on a candidate or an organization of the project (private.admin_entity_editor_held), `{ "refused": "privileged" }` for a privileged account (private.admin_account_privileged), and otherwise `{ "value": <the match value, null when the account has none>, "personal_identifiers": { "<kind>": <the identifier> } }`, the kinds those of private.identity_identifiers the account has.
--
-- Writes the audit row `identifier.reveal` before it answers the values; the row holds none.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_identifier_reveal (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_user_id uuid,
  p_actor uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_value text;
BEGIN
  IF NOT private.admin_entity_editor_held(p_project_id, p_entity_type, p_entity_id, p_user_id) THEN
    RETURN jsonb_build_object('refused', 'not-found');
  END IF;

  IF private.admin_account_privileged(p_project_id, p_user_id) THEN
    RETURN jsonb_build_object('refused', 'privileged');
  END IF;

  PERFORM private.audit_record_as(p_actor, p_project_id, p_entity_type, p_entity_id, 'identifier.reveal', '{}'::text[]);

  SELECT m.match_value INTO v_value
  FROM private.identity_match_values m
  WHERE m.user_id = p_user_id;

  RETURN jsonb_build_object(
    'value', v_value,
    'personal_identifiers', (
      SELECT COALESCE(jsonb_object_agg(i.kind, i.value), '{}'::jsonb)
      FROM private.identity_identifiers i
      WHERE i.user_id = p_user_id
    )
  );
END;
$$;

--------------------------------------------------------------------------------
-- admin_link_request: which mail an administrator's link for an account or an invitation earns
--
-- Arguments: the project, the entity type and id, exactly one of an editor account and an invitation of the entity, and the kind of request, `send` (the link is mailed) or `copy` (the link is shown to the administrator). Anything else raises 22023.
--
-- For an account: `not-found` unless the user holds the editor grant on the entity (private.admin_entity_editor_held); `privileged` for a privileged account; `no-address` when its address is blank, a placeholder or unconfirmed; otherwise a `recovery` mail to its address. The Edge Function mails a sign-in link instead when the administrator asked for one: the account and its address earn either.
--
-- For an invitation: `not-found` unless it is an unclaimed, unexpired editor invitation of a candidate or an organization of the project; `no-address` for a code invitation; `privileged` when the invitation's address is privileged (private.admin_address_privileged), or when an account already holds the address and that account is privileged, because a sign-in link for the address signs into that account and claims what is open for it; `suspended` while the invitation is not honoured (private.invitation_mode_allowed), because the project does not allow its way of registering or the Contestant App is closed, so a sign-in link for it would claim nothing; otherwise a `sign-in` mail to the invitation's address. An existing account that is not privileged is admitted: its link gives no more than the recovery link of the account path.
--
-- A request that passes takes the address's two link slots through private.email_link_slots_take, the slots the contestant's own sign-in and recovery requests take, and is refused `throttled` when either is taken. No slot is taken for a refused request.
--
-- Returns `{ "email", "mail" }` with the address trimmed and lower-cased and `mail` `recovery` or `sign-in`, or `{ "refused": <reason> }`. Writes the throttle rows and no audit row: the Edge Function records `link.send` or `link.copy` through admin_audit_record once the link was minted and, for a send, mailed, so the history never names a link that never existed.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_link_request (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_user_id uuid,
  p_invitation_id uuid,
  p_kind text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text;
  v_confirmed_at timestamptz;
  v_invitation public.invitations;
  v_mail text;
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('send', 'copy') THEN
    RAISE EXCEPTION 'admin_link_request: the kind must be send or copy'
      USING ERRCODE = '22023';
  END IF;

  IF num_nonnulls(p_user_id, p_invitation_id) <> 1 THEN
    RAISE EXCEPTION 'admin_link_request: name exactly one of an account and an invitation'
      USING ERRCODE = '22023';
  END IF;

  IF p_user_id IS NOT NULL THEN
    IF NOT private.admin_entity_editor_held(p_project_id, p_entity_type, p_entity_id, p_user_id) THEN
      RETURN jsonb_build_object('refused', 'not-found');
    END IF;

    IF private.admin_account_privileged(p_project_id, p_user_id) THEN
      RETURN jsonb_build_object('refused', 'privileged');
    END IF;

    SELECT NULLIF(lower(btrim(u.email)), ''), u.email_confirmed_at INTO v_email, v_confirmed_at
    FROM auth.users u
    WHERE u.id = p_user_id;

    IF v_email IS NULL OR v_confirmed_at IS NULL OR private.is_placeholder_email(v_email) THEN
      RETURN jsonb_build_object('refused', 'no-address');
    END IF;

    v_mail := 'recovery';
  ELSE
    IF NOT private.admin_entity_in_project(p_project_id, p_entity_type, p_entity_id) THEN
      RETURN jsonb_build_object('refused', 'not-found');
    END IF;

    SELECT i.* INTO v_invitation
    FROM public.invitations i
    WHERE i.id = p_invitation_id
      AND i.project_id = p_project_id
      AND i.scope = 'entity'
      AND i.target_type = p_entity_type
      AND i.target_id = p_entity_id
      AND i.role = 'editor'
      AND private.invitation_is_open(i);

    IF NOT FOUND THEN
      RETURN jsonb_build_object('refused', 'not-found');
    END IF;

    v_email := NULLIF(lower(btrim(v_invitation.email)), '');

    IF v_email IS NULL THEN
      RETURN jsonb_build_object('refused', 'no-address');
    END IF;

    IF private.admin_address_privileged(p_project_id, v_email)
       OR EXISTS (
         SELECT 1
         FROM auth.users u
         WHERE u.id IN (SELECT private.account_ids_with_email(v_email))
           AND private.admin_account_privileged(p_project_id, u.id)
       ) THEN
      RETURN jsonb_build_object('refused', 'privileged');
    END IF;

    IF NOT private.invitation_mode_allowed(v_invitation) THEN
      RETURN jsonb_build_object('refused', 'suspended');
    END IF;

    v_mail := 'sign-in';
  END IF;

  IF NOT private.email_link_slots_take(p_project_id, v_email) THEN
    RETURN jsonb_build_object('refused', 'throttled');
  END IF;

  RETURN jsonb_build_object('email', v_email, 'mail', v_mail);
END;
$$;

--------------------------------------------------------------------------------
-- admin_address_change_check: may an editor account's address change to a new one?
--
-- Arguments: the project, the entity type and id, the account and the new address. A blank new address raises 22023.
--
-- Returns `{ "refused": "not-found" }` unless the user holds the editor grant on the entity (private.admin_entity_editor_held), `{ "refused": "privileged" }` for a privileged account, `{ "refused": "placeholder" }` for an address on the placeholder domain, `{ "refused": "in-use" }` when another account holds the address, `{ "refused": "privileged" }` when the new address is privileged (private.admin_address_privileged), because the address is set confirmed and the account would claim what is open for it, and otherwise `{ "old_email": <the current address, null for a placeholder>, "preferred_locale": <the account's stored locale> }`, for the notices the Edge Function sends after it changes the address through the auth API.
--
-- It writes nothing; the Edge Function records the change through admin_audit_record.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_address_change_check (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_user_id uuid,
  p_new_email text
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_new text := NULLIF(lower(btrim(p_new_email)), '');
  v_old text;
  v_locale text;
BEGIN
  IF v_new IS NULL THEN
    RAISE EXCEPTION 'admin_address_change_check: the new address is required'
      USING ERRCODE = '22023';
  END IF;

  IF NOT private.admin_entity_editor_held(p_project_id, p_entity_type, p_entity_id, p_user_id) THEN
    RETURN jsonb_build_object('refused', 'not-found');
  END IF;

  IF private.admin_account_privileged(p_project_id, p_user_id) THEN
    RETURN jsonb_build_object('refused', 'privileged');
  END IF;

  IF private.is_placeholder_email(v_new) THEN
    RETURN jsonb_build_object('refused', 'placeholder');
  END IF;

  IF EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id IN (SELECT private.account_ids_with_email(v_new))
      AND u.id <> p_user_id
  ) THEN
    RETURN jsonb_build_object('refused', 'in-use');
  END IF;

  IF private.admin_address_privileged(p_project_id, v_new) THEN
    RETURN jsonb_build_object('refused', 'privileged');
  END IF;

  SELECT
    private.shown_email(u.email),
    u.raw_user_meta_data ->> 'preferred_locale'
  INTO v_old, v_locale
  FROM auth.users u
  WHERE u.id = p_user_id;

  RETURN jsonb_build_object('old_email', v_old, 'preferred_locale', v_locale);
END;
$$;

--------------------------------------------------------------------------------
-- admin_audit_record: write one audit row for a named administrator
--
-- For an action the Edge Function completes outside the database, the address change through the auth API and a link minted or mailed: it records the action after it succeeded. A thin wrapper of private.audit_record_as, which raises 22023 for a null actor; the action CHECK of public.admin_audit_log refuses an unknown action with 23514.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_audit_record (
  p_project_id uuid,
  p_actor uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_action text,
  p_fields text[],
  p_details jsonb DEFAULT '{}'
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.audit_record_as(p_actor, p_project_id, p_entity_type, p_entity_id, p_action, p_fields, p_details);
END;
$$;

--------------------------------------------------------------------------------
-- admin_request_notice_claim: claim the decided, unmailed request notices of a page of contestants of one batch for mailing
--
-- Arguments: the administrator the Edge Function verified, the project, the batch an admin_nomination_actions call answered, and p_limit, the most contestants one call claims, clamped to 1..100 and 1 when NULL. The notices of one batch are the rows of public.contestant_requests of the project and the batch that p_actor decided and that have not been mailed. The call takes the contestants those notices are about, oldest notice first, at most p_limit of them, sets `mailed_at` on every such notice of those contestants and returns them, so a notice is claimed for mailing once, and only by the administrator who decided it. The caller mails one page and asks for the next while `remaining` is above zero, so no single call claims more than it can mail. The claim is made before the mail is sent and is not undone when a send fails: the resolution stands, the in-app notice remains, and the Edge Function reports the failure.
--
-- Returns `{ "contestants", "remaining" }`. `remaining` is the number of contestants of the batch whose notices are still unclaimed after the call. `contestants` is an array with one entry per claimed contestant, `{ "entity_type", "entity_id", "recipients", "notices" }`:
-- - `recipients`: the editor accounts of the entity (entity-scope `editor` grants), each `{ "email", "preferred_locale" }`, one per address compared trimmed and lower-cased, ordered by address. An address on the placeholder domain (private.is_placeholder_email) or a blank one is left out, so an entity may have none and its notices are in-app only. `preferred_locale` is the account's stored `preferred_locale` metadata as it is stored, or null; any user may write their own metadata, so the caller resolves it against the locales it mails in.
-- - `notices`: the claimed rows of the entity, the same notice once, each `{ "kind", "outcome", "requested", "parent_name", "reason" }`. The outcome is the row's status (`approved`, `rejected` or `removed`), except that an approved `parent` notice answers `created` when its details mark the party as created by the approval and `linked` otherwise. A `parent` notice's `requested` is the name asked for and `parent_name` the localized name of the party or alliance it names, or null; a `name` notice's `requested` and `parent_name` are null. `reason` is the administrator's reason or null.
--
-- An empty `contestants` and a `remaining` of 0 when nothing is claimed: a batch already claimed, of another project, decided by another administrator, or a null argument.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_request_notice_claim (
  p_actor uuid,
  p_project_id uuid,
  p_batch_id uuid,
  p_limit integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 1), 1), 100);
  v_contestants jsonb;
  v_remaining integer;
BEGIN
  WITH page AS (
    SELECT r.entity_type, r.entity_id
    FROM public.contestant_requests r
    WHERE r.project_id = p_project_id
      AND r.batch_id = p_batch_id
      AND r.decided_by = p_actor
      AND r.decided_at IS NOT NULL
      AND r.mailed_at IS NULL
    GROUP BY r.entity_type, r.entity_id
    ORDER BY min(r.created_at), r.entity_type, r.entity_id
    LIMIT v_limit
  ), claimed AS (
    UPDATE public.contestant_requests r
    SET mailed_at = now()
    FROM page
    WHERE r.project_id = p_project_id
      AND r.batch_id = p_batch_id
      AND r.decided_by = p_actor
      AND r.decided_at IS NOT NULL
      AND r.mailed_at IS NULL
      AND r.entity_type = page.entity_type
      AND r.entity_id = page.entity_id
    RETURNING
      r.id,
      r.entity_type,
      r.entity_id,
      r.kind,
      r.status,
      r.details,
      r.reason,
      r.created_at
  ), notice AS (
    SELECT DISTINCT ON (c.entity_type, c.entity_id, n.value)
      c.entity_type,
      c.entity_id,
      n.value AS notice,
      c.created_at,
      c.id
    FROM claimed c
    CROSS JOIN LATERAL (
      SELECT jsonb_build_object(
        'kind', c.kind,
        'outcome', CASE
          WHEN c.kind = 'parent' AND c.status = 'approved' THEN
            CASE WHEN c.details ->> 'created' = 'true' THEN 'created' ELSE 'linked' END
          ELSE c.status
        END,
        'requested', CASE WHEN c.kind = 'parent' THEN c.details ->> 'requested' END,
        'parent_name', CASE
          WHEN c.kind = 'parent' AND c.details ->> 'parent_entity_type' = 'organization' THEN (
            SELECT o.name
            FROM public.organizations o
            WHERE o.project_id = p_project_id
              AND o.id::text = c.details ->> 'parent_entity_id'
          )
          WHEN c.kind = 'parent' AND c.details ->> 'parent_entity_type' = 'alliance' THEN (
            SELECT a.name
            FROM public.alliances a
            WHERE a.project_id = p_project_id
              AND a.id::text = c.details ->> 'parent_entity_id'
          )
        END,
        'reason', c.reason
      ) AS value
    ) n
    ORDER BY c.entity_type, c.entity_id, n.value, c.created_at, c.id
  ), entity AS (
    SELECT
      notice.entity_type,
      notice.entity_id,
      min(notice.created_at) AS first_at,
      jsonb_agg(notice.notice ORDER BY notice.created_at, notice.id) AS notices
    FROM notice
    GROUP BY notice.entity_type, notice.entity_id
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'entity_type', entity.entity_type,
        'entity_id', entity.entity_id,
        'recipients', COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object('email', x.email, 'preferred_locale', x.preferred_locale)
            ORDER BY x.address COLLATE "C")
          FROM (
            SELECT DISTINCT ON (lower(btrim(u.email)))
              lower(btrim(u.email)) AS address,
              btrim(u.email) AS email,
              u.raw_user_meta_data ->> 'preferred_locale' AS preferred_locale
            FROM public.grants g
            JOIN auth.users u ON u.id = g.user_id
            WHERE g.scope = 'entity'
              AND g.target_type = entity.entity_type
              AND g.target_id = entity.entity_id
              AND g.role = 'editor'
              AND NULLIF(btrim(u.email), '') IS NOT NULL
              AND NOT private.is_placeholder_email(u.email)
            ORDER BY lower(btrim(u.email)), g.created_at, u.id
          ) x
        ), '[]'::jsonb),
        'notices', entity.notices
      )
      ORDER BY entity.first_at, entity.entity_type, entity.entity_id
    ),
    '[]'::jsonb
  )
  INTO v_contestants
  FROM entity;

  SELECT count(*)::integer
  INTO v_remaining
  FROM (
    SELECT DISTINCT r.entity_type, r.entity_id
    FROM public.contestant_requests r
    WHERE r.project_id = p_project_id
      AND r.batch_id = p_batch_id
      AND r.decided_by = p_actor
      AND r.decided_at IS NOT NULL
      AND r.mailed_at IS NULL
  ) pending;

  RETURN jsonb_build_object('contestants', v_contestants, 'remaining', v_remaining);
END;
$$;

-- service_role only. Each of the eight is SECURITY DEFINER and trusts its arguments, which the `contestant-admin` Edge Function checked: published to an API role, the page and the account summary would hand out any project's contestants' addresses and identifiers, the reveal an identifier in full, the link request would take any address's link slots, the address check would answer whether any address has an account, the audit wrapper would write history in any project under any name, and the notice claim would hand out the addresses of any contestant's editors. Supabase's default privileges grant EXECUTE on every new public function to anon and authenticated, so the REVOKE names them as well as PUBLIC.
REVOKE
EXECUTE ON FUNCTION public.admin_contestant_page (
  uuid,
  public.entity_type,
  text,
  jsonb,
  integer,
  integer,
  jsonb,
  text
),
public.admin_contestant_ids (uuid, public.entity_type, text, jsonb, jsonb),
public.admin_contestant_account (
  uuid,
  public.entity_type,
  uuid,
  jsonb,
  integer,
  uuid
),
public.admin_identifier_reveal (uuid, public.entity_type, uuid, uuid, uuid),
public.admin_link_request (uuid, public.entity_type, uuid, uuid, uuid, text),
public.admin_address_change_check (uuid, public.entity_type, uuid, uuid, text),
public.admin_audit_record (
  uuid,
  uuid,
  public.entity_type,
  uuid,
  text,
  text[],
  jsonb
),
public.admin_request_notice_claim (uuid, uuid, uuid, integer)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.admin_contestant_page (
  uuid,
  public.entity_type,
  text,
  jsonb,
  integer,
  integer,
  jsonb,
  text
),
public.admin_contestant_ids (uuid, public.entity_type, text, jsonb, jsonb),
public.admin_contestant_account (
  uuid,
  public.entity_type,
  uuid,
  jsonb,
  integer,
  uuid
),
public.admin_identifier_reveal (uuid, public.entity_type, uuid, uuid, uuid),
public.admin_link_request (uuid, public.entity_type, uuid, uuid, uuid, text),
public.admin_address_change_check (uuid, public.entity_type, uuid, uuid, text),
public.admin_audit_record (
  uuid,
  uuid,
  public.entity_type,
  uuid,
  text,
  text[],
  jsonb
),
public.admin_request_notice_claim (uuid, uuid, uuid, integer) TO service_role;
