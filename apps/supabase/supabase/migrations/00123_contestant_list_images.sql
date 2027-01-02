-- The contestant list's rows with their images
--
-- WHAT IT CHANGES. public.admin_contestant_page answers each row's stored `image`, read for the rows of the page alone.
--
-- WHAT IT LEAVES. The search, the filters, the order and every other key of the answer.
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
        AND EXISTS (SELECT 1 FROM public.nominations n WHERE n.organization_id = o.id AND n.project_id = p_project_id)
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;
