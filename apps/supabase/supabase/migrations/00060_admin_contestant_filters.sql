--------------------------------------------------------------------------------
-- More filters in the contestant list
--
-- WHAT IT ADDS. private.contestant_question_counts, the questions each contestant of a project is asked and has not answered; private.admin_contestant_filter_check; and in admin_contestant_page the filters `last_sign_in`, `nominated`, `required_info_missing`, `unanswered` and `organization_id`, and the answer's `organizations`.
--
-- WHAT IT LEAVES. Every table, policy and stored value. admin_contestant_page keeps its signature, its grants and every filter it had.
--------------------------------------------------------------------------------
-- contestant_question_counts: the questions each contestant is asked, and those it has not answered
--
-- One row for every candidate or organization (p_entity_type) of the project that is nominated anywhere: `opinion_asked`, `opinion_unanswered` and `required_info_unanswered`. An entity with no nomination is asked nothing and has no row.
--
-- THE CONTESTANT APP'S RULE, in SQL so that a whole project is counted in one call. The home page counts with `rollUpQuestionCategories`, `requiredInfoQuestionsOf` and `unansweredQuestionsOf`; the two are held together by the cases in 99j-contestant-question-counts.test.sql, which contestantQuestionCounts.test.ts runs through those three.
-- - Asked: the questions, drafts and questions of draft categories left out, whose effective filter, the intersection of the category's filter and the question's own, admits one of the elections, one of the constituencies and the type of the entity's nominations, confirmed or not. A null or empty filter admits everything. Where the two election round filters share no round, the question applies to nothing.
-- - Required: an info question that is `required` and whose custom data does not lock it.
-- - Answered: a value that is there and is not empty. A stored answer has passed validate_answer_value, so its type and its choices are not checked again. A text counts when it is written in a locale the project offers, a multiple-choice answer when its choices are distinct and within the question's bounds.
--
-- Each answers object is expanded once, never looked up question by question, since a large one is stored compressed.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.contestant_question_counts (p_project_id uuid, p_entity_type public.entity_type) RETURNS TABLE (
  entity_id uuid,
  opinion_asked bigint,
  opinion_unanswered bigint,
  required_info_unanswered bigint
) LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  WITH offered AS (
    SELECT p.locales FROM public.projects p WHERE p.id = p_project_id
  ), contests AS (
    SELECT
      COALESCE(n.candidate_id, n.organization_id) AS entity_id,
      array_agg(DISTINCT n.election_id::text ORDER BY n.election_id::text) AS elections,
      array_agg(DISTINCT n.constituency_id::text ORDER BY n.constituency_id::text) AS constituencies
    FROM public.nominations n
    WHERE n.project_id = p_project_id
      AND n.entity_type = p_entity_type
      AND p_entity_type IN ('candidate', 'organization')
    GROUP BY 1
  ), shapes AS (
    -- Entities nominated in the same places are asked the same questions, so the filters are read once for each set of places.
    SELECT row_number() OVER () AS shape, s.elections, s.constituencies
    FROM (SELECT DISTINCT c.elections, c.constituencies FROM contests c) s
  ), served AS (
    SELECT
      q.id::text AS question_id,
      q.type,
      GREATEST(b.min_selections, 1) AS min_selections,
      b.max_selections,
      c.category_type = 'opinion' AS is_opinion,
      ARRAY[c.election_ids, q.election_ids] AS election_filters,
      ARRAY[c.constituency_ids, q.constituency_ids] AS constituency_filters
    FROM public.questions q
    JOIN public.question_categories c ON c.id = q.category_id
    LEFT JOIN LATERAL public.effective_selection_bounds(q.choices, q.custom_data, 1, jsonb_array_length(q.choices)) b
      ON q.type = 'multipleChoiceCategorical'
    WHERE q.project_id = p_project_id
      AND NOT q.draft
      AND NOT c.draft
      AND (c.category_type = 'opinion'
           OR (q.required AND COALESCE(q.custom_data -> 'locked', 'false') IN ('false', 'null')))
      AND (COALESCE(c.entity_type, '[]') IN ('[]', 'null') OR c.entity_type ? p_entity_type::text)
      AND (COALESCE(q.entity_type, '[]') IN ('[]', 'null') OR q.entity_type ? p_entity_type::text)
      AND (COALESCE(c.election_rounds, '[]') IN ('[]', 'null')
           OR COALESCE(q.election_rounds, '[]') IN ('[]', 'null')
           OR EXISTS (SELECT 1 FROM jsonb_array_elements(q.election_rounds) r WHERE c.election_rounds @> r))
  ), asked AS (
    SELECT s.shape, q.*
    FROM shapes s
    JOIN served q
      ON EXISTS (
        SELECT 1 FROM unnest(s.elections) t (id)
        WHERE NOT EXISTS (
          SELECT 1 FROM unnest(q.election_filters) f (ids)
          WHERE COALESCE(f.ids, '[]') NOT IN ('[]', 'null') AND NOT f.ids ? t.id
        )
      )
      AND EXISTS (
        SELECT 1 FROM unnest(s.constituencies) t (id)
        WHERE NOT EXISTS (
          SELECT 1 FROM unnest(q.constituency_filters) f (ids)
          WHERE COALESCE(f.ids, '[]') NOT IN ('[]', 'null') AND NOT f.ids ? t.id
        )
      )
  ), totals AS (
    SELECT
      a.shape,
      count(*) FILTER (WHERE a.is_opinion) AS opinion_count,
      count(*) FILTER (WHERE NOT a.is_opinion) AS info_count
    FROM asked a
    GROUP BY a.shape
  ), stored AS (
    SELECT c.id AS entity_id, c.answers FROM public.candidates c WHERE p_entity_type = 'candidate' AND c.project_id = p_project_id
    UNION ALL
    SELECT o.id, o.answers FROM public.organizations o WHERE p_entity_type = 'organization' AND o.project_id = p_project_id
  ), answered AS (
    SELECT
      c.entity_id,
      count(*) FILTER (WHERE a.is_opinion) AS opinion_count,
      count(*) FILTER (WHERE NOT a.is_opinion) AS info_count
    FROM contests c
    JOIN shapes s ON s.elections = c.elections AND s.constituencies = c.constituencies
    JOIN stored e ON e.entity_id = c.entity_id
    CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(e.answers) = 'object' THEN e.answers ELSE '{}' END) AS given (question_id, answer)
    CROSS JOIN LATERAL (SELECT given.answer -> 'value' AS value) AS v
    JOIN asked a ON a.shape = s.shape AND a.question_id = given.question_id
    WHERE COALESCE(v.value, 'null') <> 'null'
      AND CASE a.type
        WHEN 'text' THEN CASE jsonb_typeof(v.value)
          WHEN 'object' THEN EXISTS (
            SELECT 1
            FROM jsonb_each_text(v.value) l (locale, text)
            WHERE private.blank_trimmed(l.text) <> ''
              AND ((SELECT o.locales FROM offered o) IS NULL OR split_part(l.locale, '-', 1) = ANY ((SELECT o.locales FROM offered o)::text[]))
          )
          ELSE private.blank_trimmed(v.value #>> '{}') <> ''
        END
        WHEN 'date' THEN pg_input_is_valid(v.value #>> '{}', 'timestamptz')
        WHEN 'image' THEN COALESCE(v.value ->> 'path', '') <> ''
        WHEN 'multipleText' THEN jsonb_array_length(v.value) > 0
        WHEN 'multipleChoiceCategorical' THEN
          jsonb_array_length(v.value) BETWEEN a.min_selections AND a.max_selections
          AND jsonb_array_length(v.value) = (SELECT count(DISTINCT e.id) FROM jsonb_array_elements(v.value) e (id))
        ELSE true
      END
    GROUP BY c.entity_id
  )
  SELECT
    c.entity_id,
    COALESCE(t.opinion_count, 0),
    COALESCE(t.opinion_count, 0) - COALESCE(a.opinion_count, 0),
    COALESCE(t.info_count, 0) - COALESCE(a.info_count, 0)
  FROM contests c
  JOIN shapes s ON s.elections = c.elections AND s.constituencies = c.constituencies
  LEFT JOIN totals t ON t.shape = s.shape
  LEFT JOIN answered a ON a.entity_id = c.entity_id;
$$;

-- Called only by the definer functions of 508-admin-contestant-service-rpcs.sql, as their owner.
REVOKE
EXECUTE ON FUNCTION private.contestant_question_counts (uuid, public.entity_type)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- admin_contestant_filter_check: refuse a malformed filter of admin_contestant_page
--
-- A member that is absent or null is no filter. One of the wrong JSON type, or a text outside its known values, raises 22023 naming the member. A member of another name is ignored.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admin_contestant_filter_check (p_filters jsonb) RETURNS void LANGUAGE plpgsql IMMUTABLE
SET
  search_path = '' AS $$
DECLARE
  v_member record;
BEGIN
  FOR v_member IN
    SELECT f.key, p_filters -> f.key AS value, f.kind, f.choices
    FROM (VALUES
      ('account_state', 'choice', ARRAY['identity-provider', 'email', 'invited', 'none']),
      ('last_sign_in', 'choice', ARRAY['never', 'last-7-days', 'over-7-days', 'over-30-days']),
      ('unanswered', 'choice', ARRAY['any', 'all']),
      ('confirmed', 'boolean', NULL),
      ('nominated', 'boolean', NULL),
      ('required_info_missing', 'boolean', NULL),
      ('election_id', 'uuid', NULL),
      ('constituency_id', 'uuid', NULL),
      ('organization_id', 'uuid', NULL)
    ) f (key, kind, choices)
    WHERE COALESCE(p_filters -> f.key, 'null') <> 'null'
  LOOP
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
-- admin_contestant_page: one page of a project's candidates or organizations
--
-- Arguments: the project; the entity type, `candidate` or `organization` (any other raises 22023); a free-text query; the filters, an object of the optional members below, a malformed one raising 22023; the page size, clamped to 1..50; the offset, at least 0; the identifier mask spec (private.mask_identity_value); and the locale that orders organizations by name.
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
  v_limit integer := least(greatest(COALESCE(p_limit, 50), 1), 50);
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
  ) INTO v_result;

  RETURN v_result;
END;
$$;
