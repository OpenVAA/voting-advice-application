-- 00101_connected_program_limits.sql: a connected program works for a user who owes a second factor only when they gave it on allowing the program, and approves no text a language model wrote
--
-- A program's token is always at assurance level `aal1`, so the session in which its user allowed it counts in its place. A program allowed before this migration counts as allowed with one factor: its user allows it again.
ALTER TABLE private.program_access
ADD COLUMN second_factor boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION private.second_factor_owed () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL
    AND NOT CASE
      WHEN private.current_program() IS NULL THEN COALESCE((SELECT auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
      ELSE EXISTS (
        SELECT 1 FROM private.program_access a
        WHERE a.user_id = (SELECT auth.uid()) AND a.client_id = private.current_program() AND a.second_factor
      )
    END
    AND (
      EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = (SELECT auth.uid()) AND f.status = 'verified')
      OR EXISTS (SELECT 1 FROM public.grants g WHERE g.user_id = (SELECT auth.uid()) AND g.scope = 'global')
      OR COALESCE((SELECT d.admin_second_factor FROM private.deployment_settings d) = 'all', false)
    );
$$;

CREATE OR REPLACE FUNCTION public.allow_program (
  p_client_id uuid,
  p_project_ids uuid[],
  p_can_change boolean
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_name text;
BEGIN
  IF p_client_id IS NULL OR p_project_ids IS NULL OR p_can_change IS NULL
     OR cardinality(p_project_ids) NOT BETWEEN 1 AND 200
     OR array_position(p_project_ids, NULL) IS NOT NULL
     OR cardinality(p_project_ids) <> (SELECT count(DISTINCT x.id) FROM unnest(p_project_ids) AS x (id)) THEN
    RAISE EXCEPTION 'allow_program: a program, 1 to 200 different projects and whether it may change them must be stated'
      USING ERRCODE = '22023';
  END IF;

  IF v_uid IS NULL OR private.current_program() IS NOT NULL OR private.holds_global_grant()
     OR EXISTS (
       SELECT 1 FROM unnest(p_project_ids) AS x (id)
       WHERE public.user_can('project', x.id, 'project.read_entities') IS NOT TRUE
         OR NOT private.project_feature_enabled(x.id, 'connected_programs')
     ) THEN
    RAISE EXCEPTION 'allow_program: the caller may not allow a program in these projects'
      USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(NULLIF(btrim(c.client_name), ''), c.id::text)
  INTO v_name
  FROM auth.oauth_clients c
  WHERE c.id = p_client_id AND c.deleted_at IS NULL;
  IF v_name IS NULL THEN
    RAISE EXCEPTION 'allow_program: there is no such program' USING ERRCODE = 'P0002';
  END IF;

  DELETE FROM private.program_access a WHERE a.user_id = v_uid AND a.client_id = p_client_id;
  INSERT INTO private.program_access (user_id, client_id, name, can_change, second_factor)
  VALUES (v_uid, p_client_id, v_name, p_can_change, COALESCE((SELECT auth.jwt()) ->> 'aal', 'aal1') = 'aal2');
  INSERT INTO private.program_access_projects (user_id, client_id, project_id)
  SELECT v_uid, p_client_id, x.id FROM unnest(p_project_ids) AS x (id);
END;
$$;

-- A program reads what the project's plan allows and what is used of it: `project_entitlements` joins the requests it may make.
CREATE OR REPLACE FUNCTION private.program_request_kind (p_method text, p_path text) RETURNS text LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN p_method IN ('GET', 'HEAD') AND p_path IN (
      '/alliances',
      '/app_settings',
      '/candidates',
      '/constituencies',
      '/constituency_groups',
      '/elections',
      '/factions',
      '/nominations',
      '/organizations',
      '/projects',
      '/question_categories',
      '/questions'
    ) THEN 'read'
    WHEN p_method = 'POST' AND p_path IN (
      '/rpc/admin_entity_reach',
      '/rpc/admin_question_answer_counts',
      '/rpc/admin_question_answers_fit',
      '/rpc/get_user_projects',
      '/rpc/list_program_projects',
      '/rpc/project_entitlements',
      '/rpc/user_can'
    ) THEN 'read'
    WHEN p_method = 'POST' AND p_path = '/rpc/count_program_call' THEN 'count'
    WHEN p_method = 'POST' AND p_path IN ('/rpc/apply_program_preview', '/rpc/save_program_preview') THEN 'change'
  END;
$$;

--------------------------------------------------------------------------------
-- program_rule_ai_texts: only an administrator approves a text a language model wrote
--
-- The lists `arguments`, `infoSections` and `terms` of a question's custom data hold such texts, each with a mark `ai`, and one whose mark is not approved is not published. A program neither stores an approved text nor takes the mark from a stored one or changes it; it may add, edit and remove every other text. SQLSTATE 42501.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.ai_text_items (p_custom_data jsonb) RETURNS TABLE (list text, locale text, item jsonb) LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT k.list, l.locale, i.item
  FROM unnest(ARRAY['arguments', 'infoSections', 'terms']) AS k (list)
  CROSS JOIN LATERAL jsonb_each(
    CASE jsonb_typeof(p_custom_data -> k.list)
      WHEN 'object' THEN p_custom_data -> k.list
      WHEN 'array' THEN jsonb_build_object('', p_custom_data -> k.list)
      ELSE '{}'::jsonb
    END
  ) AS l (locale, items)
  CROSS JOIN LATERAL jsonb_array_elements(CASE jsonb_typeof(l.items) WHEN 'array' THEN l.items ELSE '[]'::jsonb END) AS i (item)
  WHERE jsonb_typeof(i.item) = 'object';
$$;

CREATE OR REPLACE FUNCTION private.program_rule_ai_texts () RETURNS trigger LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_before jsonb := '{}'::jsonb;
BEGIN
  IF private.current_program() IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN v_before := OLD.custom_data; END IF;
  IF EXISTS (
    SELECT 1
    FROM (
      SELECT * FROM private.ai_text_items(NEW.custom_data)
      EXCEPT
      SELECT * FROM private.ai_text_items(v_before)
    ) n
    WHERE n.item -> 'ai' -> 'approved' = 'true'::jsonb
      OR EXISTS (
        SELECT 1 FROM private.ai_text_items(v_before) o
        WHERE o.item ? 'ai' AND o.item - 'ai' = n.item - 'ai'
      )
  ) THEN
    RAISE EXCEPTION 'A connected program does not approve a text a language model wrote' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_program_ai_texts
BEFORE INSERT OR UPDATE OF custom_data ON public.questions FOR EACH ROW
EXECUTE FUNCTION private.program_rule_ai_texts ();

REVOKE
EXECUTE ON FUNCTION private.program_rule_ai_texts (),
private.ai_text_items (jsonb)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION private.ai_text_items (jsonb) TO authenticated;
