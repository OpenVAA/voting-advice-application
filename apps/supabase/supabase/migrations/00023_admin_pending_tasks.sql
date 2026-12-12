--------------------------------------------------------------------------------
-- Admin pending tasks: the administrators' queue and the claim of decided notices for mailing
--
-- WHAT IT ADDS. public.admin_pending_tasks(uuid, text, uuid, text, integer, integer), SECURITY DEFINER, EXECUTE revoked from PUBLIC and anon and granted to authenticated: one page, at most 50 rows and oldest first, of a project's requested parties and alliances grouped per election and requested-name key with what an accept would do, its placeholder parent nominations, its unconfirmed nominations that ask for no parent and its pending name requests, for a holder of `project.edit_entities`, NULL for everyone else. public.admin_request_notice_claim(uuid, uuid, uuid), SECURITY DEFINER, EXECUTE revoked from PUBLIC, anon and authenticated and granted to service_role: marks the decided, unmailed notices of one batch that the named administrator decided as mailed and returns them per contestant, deduplicated, with the editors' real addresses and well-formed stored locales.
--
-- WHAT IT CHANGES. Nothing that exists.
--
-- WHAT IT LEAVES. Every table, policy, trigger and existing function; public.contestant_requests gains no column, `mailed_at` being the outbox mark the claim sets.
--------------------------------------------------------------------------------

--------------------------------------------------------------------------------
-- admin_request_notice_claim: claim the decided, unmailed request notices of one batch for mailing
--
-- Arguments: the administrator the Edge Function verified, the project and the batch an admin_nomination_actions call answered. Sets `mailed_at` on every row of public.contestant_requests of the project and the batch that p_actor decided and that has not been mailed, and returns those rows, so a notice is claimed for mailing once, and only by the administrator who decided it. The claim is made before the mail is sent and is not undone when a send fails: the resolution stands, the in-app notice remains, and the Edge Function reports the failure.
--
-- Returns an array with one entry per contestant, `{ "entity_type", "entity_id", "recipients", "notices" }`:
-- - `recipients`: the editor accounts of the entity (entity-scope `editor` grants), each `{ "email", "preferred_locale" }`, one per address compared trimmed and lower-cased, ordered by address. An address on the placeholder domain (private.is_placeholder_email) or a blank one is left out, so an entity may have none and its notices are in-app only. `preferred_locale` is the account's stored `preferred_locale` metadata when it is a well-formed locale code (`^[a-z]{2,3}(-[A-Z]{2})?$`), as resolve_email_variables reads it, else null.
-- - `notices`: the claimed rows of the entity, the same notice once, each `{ "kind", "outcome", "requested", "parent_name", "reason" }`. A `parent` notice's outcome is its `details.outcome` (`linked`, `created`, `rejected` or `removed`), `requested` the name asked for and `parent_name` the localized name of the party or alliance it names, or null; a `name` notice's outcome is its status (`approved` or `rejected`), with `requested` and `parent_name` null. `reason` is the administrator's reason or null.
--
-- An empty array when nothing is claimed: a batch already claimed, of another project, decided by another administrator, or a null argument.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_request_notice_claim (p_actor uuid, p_project_id uuid, p_batch_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_result jsonb;
BEGIN
  WITH claimed AS (
    UPDATE public.contestant_requests r
    SET mailed_at = now()
    WHERE r.project_id = p_project_id
      AND r.batch_id = p_batch_id
      AND r.decided_by = p_actor
      AND r.decided_at IS NOT NULL
      AND r.mailed_at IS NULL
    RETURNING
      r.id,
      r.entity_type,
      COALESCE(r.candidate_id, r.organization_id, r.faction_id, r.alliance_id) AS entity_id,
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
        'outcome', CASE WHEN c.kind = 'parent' THEN c.details ->> 'outcome' ELSE c.status END,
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
              CASE
                WHEN u.raw_user_meta_data ->> 'preferred_locale' ~ '^[a-z]{2,3}(-[A-Z]{2})?$'
                  THEN u.raw_user_meta_data ->> 'preferred_locale'
              END AS preferred_locale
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
  INTO v_result
  FROM entity;

  RETURN v_result;
END;
$$;

-- service_role only: the claim returns the addresses of a contestant's editors and trusts its actor, which the `contestant-admin` Edge Function verified.
REVOKE
EXECUTE ON FUNCTION public.admin_request_notice_claim (uuid, uuid, uuid)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.admin_request_notice_claim (uuid, uuid, uuid) TO service_role;

--------------------------------------------------------------------------------
-- admin_pending_tasks: one page of a project's pending tasks, oldest first
--
-- Arguments: the project; the kind, null for every kind or one of `requested-party`, `requested-alliance`, `placeholder`, `unconfirmed` and `name-change` (any other raises 22023); the election, null for every election; a free-text query; the offset, at least 0; and the page size, clamped to 1..50.
--
-- The kinds, over the nominations of the project at their election's current round in an election whose nomination shape admits them (private.nomination_writable):
-- - `requested-party` and `requested-alliance`: the nominations of candidates and of organizations that ask for a parent (public.nomination_requests_parent), one row per election and requested-name key (private.requested_name_key);
-- - `placeholder`: a parent nomination a contestant created (private.nomination_is_placeholder);
-- - `unconfirmed`: an unconfirmed nomination that asks for no parent and is not a placeholder, an administrator's parent nomination among them;
-- - `name-change`: a pending name request, with the election filter one whose entity is nominated in that election.
--
-- Returns `{ "rows", "total", "may_resolve", "default_locale", "elections" }`: the page, ordered by `sort_at`, kind and id; the number of rows that pass the filters; whether the caller holds `nomination.confirm` on the project; the project's default locale; and every election of the project, `{ "id", "name" }`. Every row has `kind`, `id` and `sort_at`, plus:
-- - a group: `id` `group:<election id>:<md5 of the key>`, suffixed `:alliance` for an alliance group; `election` `{ id, name }`; `requested_name`, the earliest member's spelling; `name_key`; `parent_required`, whether the election requires the members to have a parent; `accept_effect`, `{ "type": "link", "entity_id", "name" }` when exactly one party of the project (an alliance for an alliance group) holds a name with the key in any locale, `{ "type": "ambiguous" }` when several do and `{ "type": "create" }` when none does; and `members`, oldest first, each `{ nomination_id, version, entity_type, entity_id, contestant_name, constituency: { id, name } }`. `sort_at` is the oldest member's `created_at`.
-- - a placeholder: `nomination_id`, `version`, `entity_type`, `entity_id`, `name`, `election`, `constituency`, `children_count`, `parent_required` (whether a child stands where a parent is required) and `created_at`.
-- - an unconfirmed nomination: `nomination_id`, `version`, `entity_type`, `entity_id`, `contestant_name`, `entity_confirmed`, `election`, `constituency` and `election_symbol`.
-- - a name change: `request_id`, `request_version`, `entity_type`, `entity_id`, `entity_version`, `current`, the entity's names in the shape of the request, and `requested`, the request's names.
-- `contestant_name` is a candidate's first and last name as one string, and another entity's localized name. A `version` is the `updated_at` admin_nomination_actions compares.
--
-- The query matches, case-insensitively and as a literal substring compared with strpos, the requested names and their key, the contestants' names, the parties' names (a placeholder's own, an unconfirmed nomination's parent's) and a name request's current and requested names. No address and no reason is returned or searched.
--
-- For a caller who holds `project.edit_entities` on p_project_id; NULL, never a raise, for everyone else, asked before the kind is checked. It writes nothing.
--
-- SECURITY DEFINER because the placeholder test reads public.grants and a parent's name is returned where the caller's policies might refuse it. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_pending_tasks (
  p_project_id uuid,
  p_kind text,
  p_election_id uuid,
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
  v_result jsonb;
BEGIN
  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RETURN NULL;
  END IF;

  IF p_kind IS NOT NULL AND p_kind NOT IN ('requested-party', 'requested-alliance', 'placeholder', 'unconfirmed', 'name-change') THEN
    RAISE EXCEPTION 'admin_pending_tasks: unknown kind'
      USING ERRCODE = '22023';
  END IF;

  WITH noms AS (
    SELECT
      n.id,
      n.entity_type,
      COALESCE(n.candidate_id, n.organization_id, n.faction_id, n.alliance_id) AS entity_id,
      n.election_id,
      n.custom_data ->> 'requestedParentOrganization' AS requested,
      n.election_symbol,
      n.created_at,
      to_jsonb(n.updated_at) AS version,
      public.nomination_requests_parent(n.custom_data) AS requests,
      private.nomination_is_placeholder(n) AS placeholder,
      n.confirmed,
      COALESCE(public.nomination_shape_rule(e.nomination_shape, n.entity_type) = 'parent_required', false) AS parent_required,
      jsonb_build_object('id', e.id, 'name', e.name) AS election,
      jsonb_build_object('id', co.id, 'name', co.name) AS constituency,
      CASE
        WHEN c.id IS NOT NULL THEN to_jsonb(concat_ws(' ', c.first_name, c.last_name))
        ELSE COALESCE(o.name, f.name, a.name)
      END AS contestant_name,
      COALESCE(c.confirmed, o.confirmed, f.confirmed, a.confirmed) AS entity_confirmed,
      CASE
        WHEN c.id IS NOT NULL THEN concat_ws(' ', c.first_name, c.last_name)
        ELSE (
          SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(
            CASE WHEN jsonb_typeof(COALESCE(o.name, f.name, a.name)) = 'object' THEN COALESCE(o.name, f.name, a.name) END
          ) t
        )
      END AS name_text,
      (
        SELECT string_agg(t.value, E'\n')
        FROM jsonb_each_text(
          CASE WHEN jsonb_typeof(COALESCE(po.name, pf.name, pa.name)) = 'object' THEN COALESCE(po.name, pf.name, pa.name) END
        ) t
      ) AS parent_text
    FROM public.nominations n
    JOIN public.elections e ON e.id = n.election_id
    JOIN public.constituencies co ON co.id = n.constituency_id
    LEFT JOIN public.candidates c ON c.id = n.candidate_id
    LEFT JOIN public.organizations o ON o.id = n.organization_id
    LEFT JOIN public.factions f ON f.id = n.faction_id
    LEFT JOIN public.alliances a ON a.id = n.alliance_id
    LEFT JOIN public.nominations pn ON pn.id = n.parent_nomination_id
    LEFT JOIN public.organizations po ON po.id = pn.organization_id
    LEFT JOIN public.factions pf ON pf.id = pn.faction_id
    LEFT JOIN public.alliances pa ON pa.id = pn.alliance_id
    WHERE n.project_id = p_project_id
      AND (p_election_id IS NULL OR n.election_id = p_election_id)
      AND private.nomination_writable(n, e, n.entity_type)
  ), grp AS (
    SELECT
      CASE WHEN noms.entity_type = 'candidate' THEN 'requested-party' ELSE 'requested-alliance' END AS kind,
      noms.election_id,
      COALESCE(private.requested_name_key(noms.requested), '') AS name_key,
      min(noms.created_at) AS sort_at,
      (array_agg(noms.election))[1] AS election,
      (array_agg(noms.requested ORDER BY noms.created_at, noms.id))[1] AS requested_name,
      bool_or(noms.parent_required) AS parent_required,
      jsonb_agg(
        jsonb_build_object(
          'nomination_id', noms.id,
          'version', noms.version,
          'entity_type', noms.entity_type,
          'entity_id', noms.entity_id,
          'contestant_name', noms.contestant_name,
          'constituency', noms.constituency)
        ORDER BY noms.created_at, noms.id) AS members,
      string_agg(concat_ws(E'\n', noms.requested, noms.name_text), E'\n') AS haystack
    FROM noms
    WHERE noms.requests
      AND noms.entity_type IN ('candidate', 'organization')
    GROUP BY 1, 2, 3
  ), tasks AS (
    SELECT
      grp.kind,
      'group:' || grp.election_id || ':' || md5(grp.name_key)
        || CASE WHEN grp.kind = 'requested-alliance' THEN ':alliance' ELSE '' END AS id,
      grp.sort_at,
      jsonb_build_object(
        'election', grp.election,
        'requested_name', grp.requested_name,
        'name_key', grp.name_key,
        'parent_required', grp.parent_required,
        'accept_effect', CASE
          WHEN mt.matches = 0 THEN jsonb_build_object('type', 'create')
          WHEN mt.matches = 1 THEN jsonb_build_object('type', 'link', 'entity_id', mt.entity_id, 'name', mt.name)
          ELSE jsonb_build_object('type', 'ambiguous')
        END,
        'members', grp.members) AS body,
      concat_ws(E'\n', grp.haystack, grp.name_key) AS haystack
    FROM grp
    CROSS JOIN LATERAL (
      SELECT
        count(*) AS matches,
        (array_agg(m.id ORDER BY m.id))[1] AS entity_id,
        (array_agg(m.name ORDER BY m.id))[1] AS name
      FROM (
        SELECT o.id, o.name
        FROM public.organizations o
        WHERE grp.kind = 'requested-party'
          AND o.project_id = p_project_id
          AND jsonb_typeof(o.name) = 'object'
          AND EXISTS (SELECT 1 FROM jsonb_each_text(o.name) AS v WHERE private.requested_name_key(v.value) = grp.name_key)
        UNION ALL
        SELECT a.id, a.name
        FROM public.alliances a
        WHERE grp.kind = 'requested-alliance'
          AND a.project_id = p_project_id
          AND jsonb_typeof(a.name) = 'object'
          AND EXISTS (SELECT 1 FROM jsonb_each_text(a.name) AS v WHERE private.requested_name_key(v.value) = grp.name_key)
      ) m
    ) mt
    UNION ALL
    SELECT
      'placeholder',
      noms.id::text,
      noms.created_at,
      jsonb_build_object(
        'nomination_id', noms.id,
        'version', noms.version,
        'entity_type', noms.entity_type,
        'entity_id', noms.entity_id,
        'name', noms.contestant_name,
        'election', noms.election,
        'constituency', noms.constituency,
        'children_count', (
          SELECT count(*)
          FROM public.nominations ch
          WHERE ch.parent_nomination_id = noms.id
        ),
        'parent_required', EXISTS (
          SELECT 1
          FROM public.nominations ch
          JOIN public.elections ce ON ce.id = ch.election_id
          WHERE ch.parent_nomination_id = noms.id
            AND public.nomination_shape_rule(ce.nomination_shape, ch.entity_type) = 'parent_required'
        ),
        'created_at', noms.created_at),
      noms.name_text
    FROM noms
    WHERE noms.placeholder
    UNION ALL
    SELECT
      'unconfirmed',
      noms.id::text,
      noms.created_at,
      jsonb_build_object(
        'nomination_id', noms.id,
        'version', noms.version,
        'entity_type', noms.entity_type,
        'entity_id', noms.entity_id,
        'contestant_name', noms.contestant_name,
        'entity_confirmed', noms.entity_confirmed,
        'election', noms.election,
        'constituency', noms.constituency,
        'election_symbol', noms.election_symbol),
      concat_ws(E'\n', noms.name_text, noms.parent_text, noms.election_symbol)
    FROM noms
    WHERE NOT noms.confirmed
      AND NOT noms.requests
      AND NOT noms.placeholder
    UNION ALL
    SELECT
      'name-change',
      r.id::text,
      r.created_at,
      jsonb_build_object(
        'request_id', r.id,
        'request_version', to_jsonb(r.updated_at),
        'entity_type', r.entity_type,
        'entity_id', COALESCE(r.candidate_id, r.organization_id),
        'entity_version', to_jsonb(COALESCE(c.updated_at, o.updated_at)),
        'current', CASE
          WHEN c.id IS NOT NULL THEN jsonb_build_object('first_name', c.first_name, 'last_name', c.last_name)
          ELSE jsonb_build_object('name', o.name)
            || CASE WHEN o.short_name IS NOT NULL THEN jsonb_build_object('short_name', o.short_name) ELSE '{}'::jsonb END
        END,
        'requested', r.details),
      concat_ws(
        E'\n',
        c.first_name || ' ' || c.last_name,
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(o.name) = 'object' THEN o.name END) t),
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(o.short_name) = 'object' THEN o.short_name END) t),
        concat_ws(' ', r.details ->> 'first_name', r.details ->> 'last_name'),
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(r.details -> 'name') = 'object' THEN r.details -> 'name' END) t),
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(r.details -> 'short_name') = 'object' THEN r.details -> 'short_name' END) t))
    FROM public.contestant_requests r
    LEFT JOIN public.candidates c ON c.id = r.candidate_id
    LEFT JOIN public.organizations o ON o.id = r.organization_id
    WHERE r.project_id = p_project_id
      AND r.kind = 'name'
      AND r.status = 'pending'
      AND (c.id IS NOT NULL OR o.id IS NOT NULL)
      AND (
        p_election_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.nominations n
          WHERE n.project_id = p_project_id
            AND n.election_id = p_election_id
            AND n.entity_type = r.entity_type
            AND COALESCE(n.candidate_id, n.organization_id) = COALESCE(r.candidate_id, r.organization_id)
        )
      )
  ), matched AS (
    SELECT tasks.*
    FROM tasks
    WHERE (p_kind IS NULL OR tasks.kind = p_kind)
      AND (v_search IS NULL OR strpos(lower(COALESCE(tasks.haystack, '')), v_search) > 0)
  ), page AS (
    SELECT matched.*
    FROM matched
    ORDER BY matched.sort_at, matched.kind, matched.id
    LIMIT v_limit OFFSET v_offset
  )
  SELECT jsonb_build_object(
    'rows', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object('kind', page.kind, 'id', page.id, 'sort_at', page.sort_at) || page.body
        ORDER BY page.sort_at, page.kind, page.id)
      FROM page
    ), '[]'::jsonb),
    'total', (SELECT count(*) FROM matched),
    'may_resolve', COALESCE(public.user_can('project', p_project_id, 'nomination.confirm'), false),
    'default_locale', public.project_default_locale(p_project_id),
    'elections', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', el.id, 'name', el.name) ORDER BY el.sort_order NULLS LAST, el.id)
      FROM public.elections el
      WHERE el.project_id = p_project_id
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_pending_tasks (uuid, text, uuid, text, integer, integer)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_pending_tasks (uuid, text, uuid, text, integer, integer) TO authenticated;
