--------------------------------------------------------------------------------
-- An organization's own nomination is not a placeholder
--
-- WHAT IT ADDS. Nothing.
--
-- WHAT IT CHANGES. private.nomination_is_placeholder(public.nominations) also answers false when the nomination's `created_by` holds an entity-scope editor grant on the nominated organization or alliance itself, so the organization's own unconfirmed nomination its editor made is no longer a placeholder: admin_get_nomination_panel no longer reports its children's parent as `placeholder`, admin_nomination_actions refuses `merge` and `delete` on it as `not-found`, and admin_pending_tasks lists it as `unconfirmed` instead. public.admin_pending_tasks(uuid, text, uuid, text, integer, integer) lists as `placeholder` only a placeholder that asks for no parent, so a nomination is never listed both in a requested group and as a placeholder. Both keep their signatures, security, search_path and grants.
--
-- WHAT IT LEAVES. Every table, policy, trigger and other function.
--------------------------------------------------------------------------------

--------------------------------------------------------------------------------
-- nomination_is_placeholder: is this parent nomination a placeholder a contestant created?
--
-- True for an unconfirmed organization or alliance nomination whose `created_by` is set, is an account holding no privileged grant on the nomination's project (private.admin_account_privileged) and holds no editor grant on the nominated organization or alliance itself: a parent a contestant created for its own nomination. A parent nomination an administrator created, through an admin action or acting as a contestant, carries the administrator's id in `created_by` and is not a placeholder; nor is the organization's or alliance's own nomination its own editor made, nor a row with no creator, which the service role or the owner wrote.
--
-- SECURITY DEFINER because it reads public.grants. It reveals whether an account holds a privileged grant, so no API role holds EXECUTE: the definer reads call it directly, and a SECURITY INVOKER caller reaches it only through a private definer helper that first checks the caller's `nomination.confirm` on the project.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_is_placeholder (n public.nominations) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (n.organization_id IS NOT NULL OR n.alliance_id IS NOT NULL)
    AND NOT n.confirmed
    AND n.created_by IS NOT NULL
    AND NOT private.admin_account_privileged(n.project_id, n.created_by)
    AND NOT EXISTS (
      SELECT 1
      FROM public.grants g
      WHERE g.user_id = n.created_by
        AND g.scope = 'entity'
        AND g.role = 'editor'
        AND g.target_type = n.entity_type
        AND g.target_id = COALESCE(n.organization_id, n.alliance_id)
    ),
    false
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.nomination_is_placeholder (public.nominations)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- admin_pending_tasks: one page of a project's pending tasks, oldest first
--
-- Arguments: the project; the kind, null for every kind or one of `requested-party`, `requested-alliance`, `placeholder`, `unconfirmed` and `name-change` (any other raises 22023); the election, null for every election; a free-text query; the offset, at least 0; and the page size, clamped to 1..50.
--
-- The kinds, over the nominations of the project at their election's current round in an election whose nomination shape admits them (private.nomination_writable):
-- - `requested-party` and `requested-alliance`: the nominations of candidates and of organizations that ask for a parent (public.nomination_requests_parent), one row per election and requested-name key (private.requested_name_key);
-- - `placeholder`: a parent nomination a contestant created (private.nomination_is_placeholder) that asks for no parent;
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
      AND NOT noms.requests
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
