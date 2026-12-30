-- Second factor, connected programs and public settings: one test of a session's factor, names that say what they hold, and `privacy` for a closed project
--
-- WHAT IT CHANGES. public.get_caller_second_factor answers a third key, `required`, whether the deployment requires a second factor of the caller. public.set_admin_contact_opt_in refuses a session that owes a second factor. The column `second_factor` of private.program_access becomes `allowed_with_second_factor`, and the key `allow_again` of public.list_allowed_programs and public.list_program_projects becomes `must_allow_again`. public.get_public_app_settings answers the key `privacy` at its top level, so a project that is not open to voters still tells the Contestant App its privacy settings. The trigger `enforce_program_ai_texts` on public.questions and its functions private.program_rule_ai_texts and private.ai_text_items become `enforce_program_ai_drafts`, private.program_rule_ai_drafts and private.ai_written_list_items, with the rule they had.
--
-- WHAT IT ADDS. private.session_gave_second_factor, the one test of a token's assurance level, and private.deployment_requires_second_factor, the one statement of when the deployment requires a factor; private.second_factor_required, private.second_factor_owed and public.allow_program ask them. private.program_project_ids asks private.within_program_reach for a project, as the policies do.
--
-- WHAT IT LEAVES. Who owes a second factor and which requests are refused for it, other than the one above. Every stored row: a program allowed with a second factor stays so. The arguments of every function named here and who may execute it.
--------------------------------------------------------------------------------
ALTER TABLE private.program_access
RENAME COLUMN second_factor TO allowed_with_second_factor;

CREATE OR REPLACE FUNCTION private.session_gave_second_factor () RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE((SELECT auth.jwt()) ->> 'aal', 'aal1') = 'aal2';
$$;

CREATE OR REPLACE FUNCTION private.deployment_requires_second_factor () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT private.holds_global_grant()
    OR COALESCE((SELECT d.admin_second_factor FROM private.deployment_settings d) = 'all', false);
$$;

GRANT
EXECUTE ON FUNCTION private.session_gave_second_factor (),
private.deployment_requires_second_factor () TO anon,
authenticated,
service_role;

CREATE OR REPLACE FUNCTION private.second_factor_required () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = (SELECT auth.uid()) AND f.status = 'verified')
    OR private.deployment_requires_second_factor();
$$;

CREATE OR REPLACE FUNCTION private.second_factor_owed () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL
    AND NOT CASE
      WHEN private.current_program() IS NULL THEN private.session_gave_second_factor()
      ELSE EXISTS (
        SELECT 1 FROM private.program_access a
        WHERE a.user_id = (SELECT auth.uid()) AND a.client_id = private.current_program() AND a.allowed_with_second_factor
      )
    END
    AND private.second_factor_required();
$$;

CREATE OR REPLACE FUNCTION public.get_caller_second_factor () RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object(
    'enrolled', EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = (SELECT auth.uid()) AND f.status = 'verified'),
    'owed', private.second_factor_owed(),
    'required', private.deployment_requires_second_factor()
  );
$$;

CREATE OR REPLACE FUNCTION public.set_admin_contact_opt_in (p_project_id uuid, p_opt_in boolean) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_changed integer;
BEGIN
  IF p_project_id IS NULL OR p_opt_in IS NULL THEN
    RAISE EXCEPTION 'set_admin_contact_opt_in: p_project_id and p_opt_in must be stated'
      USING ERRCODE = '22023';
  END IF;

  IF private.second_factor_owed() THEN
    RAISE EXCEPTION 'set_admin_contact_opt_in: the caller does not hold a project admin grant on the project'
      USING ERRCODE = '42501';
  END IF;

  -- The grant is locked until this transaction ends, so a concurrent deletion of it waits for the opt-in to commit and its trigger then ends the opt-in; a deletion that came first leaves no row to lock.
  PERFORM 1
  FROM public.grants g
  WHERE g.user_id = (SELECT auth.uid())
    AND g.scope = 'project'
    AND g.role = 'admin'
    AND g.target_id = p_project_id
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'set_admin_contact_opt_in: the caller does not hold a project admin grant on the project'
      USING ERRCODE = '42501';
  END IF;

  IF p_opt_in THEN
    INSERT INTO private.admin_contact_opt_ins (project_id, user_id)
    VALUES (p_project_id, (SELECT auth.uid()))
    ON CONFLICT (project_id, user_id) DO NOTHING;
  ELSE
    DELETE FROM private.admin_contact_opt_ins o
    WHERE o.project_id = p_project_id
      AND o.user_id = (SELECT auth.uid());
  END IF;

  GET DIAGNOSTICS v_changed = ROW_COUNT;

  IF v_changed > 0 THEN
    PERFORM private.audit_append(
      (SELECT auth.uid()),
      p_project_id,
      NULL,
      'contact.opt_in',
      '{}',
      jsonb_build_object('opted_in', p_opt_in),
      (SELECT auth.uid())
    );
  END IF;
END;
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
  INSERT INTO private.program_access (user_id, client_id, name, can_change, allowed_with_second_factor)
  VALUES (v_uid, p_client_id, v_name, p_can_change, private.session_gave_second_factor());
  INSERT INTO private.program_access_projects (user_id, client_id, project_id)
  SELECT v_uid, p_client_id, x.id FROM unnest(p_project_ids) AS x (id);
END;
$$;

CREATE OR REPLACE FUNCTION public.list_allowed_programs () RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'client_id', a.client_id,
        'name', a.name,
        'can_change', a.can_change,
        'must_allow_again', private.second_factor_required() AND NOT a.allowed_with_second_factor,
        'projects', (
          SELECT COALESCE(
            jsonb_agg(
              jsonb_build_object(
                'id', p.id,
                'name', p.name,
                'programs_on', private.project_feature_enabled(p.id, 'connected_programs')
              )
              ORDER BY p.name, p.id
            ),
            '[]'::jsonb
          )
          FROM private.program_access_projects ap
          JOIN public.projects p ON p.id = ap.project_id
          WHERE ap.user_id = a.user_id
            AND ap.client_id = a.client_id
            AND public.user_can('project', p.id, 'project.read_entities')
        )
      )
      ORDER BY a.name, a.client_id
    ),
    '[]'::jsonb
  )
  FROM private.program_access a
  WHERE a.user_id = (SELECT auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.list_program_projects () RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'programs_on', private.project_feature_enabled(p.id, 'connected_programs'),
        'can_change', NOT EXISTS (
          SELECT 1 FROM private.program_access a
          WHERE a.user_id = (SELECT auth.uid())
            AND a.client_id = private.current_program()
            AND NOT a.can_change
        ),
        'must_allow_again', private.current_program() IS NOT NULL AND private.second_factor_owed()
      )
      ORDER BY p.name, p.id
    ),
    '[]'::jsonb
  )
  FROM public.projects p
  WHERE EXISTS (
    SELECT 1 FROM public.grants g
    WHERE g.user_id = (SELECT auth.uid())
      AND private.grant_reaches_project(g.scope, g.target_type, g.target_id, p.id)
  )
  AND CASE
    WHEN private.current_program() IS NULL THEN public.user_can('project', p.id, 'project.read_entities')
    ELSE private.chosen_for_program(p.id) AND (
      NOT private.project_feature_enabled(p.id, 'connected_programs')
      OR private.second_factor_owed()
      OR public.user_can('project', p.id, 'project.read_entities')
    )
  END;
$$;

CREATE OR REPLACE FUNCTION private.program_project_ids () RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(array_agg(a.project_id), '{}')
  FROM private.program_access_projects a
  WHERE a.user_id = (SELECT auth.uid())
    AND a.client_id = private.current_program()
    AND private.within_program_reach(a.project_id);
$$;

CREATE OR REPLACE FUNCTION public.get_public_app_settings (p_project_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  WITH
    stored AS (
      SELECT
        v.settings #> '{access,contestantApp}' AS contestant_app,
        v.settings #> '{access,contestantEditing}' AS contestant_editing,
        private.contestant_editing_in(v.settings) AS contestant_editing_word,
        v.settings #> '{analytics,trackEvents}' AS track_events,
        v.settings #> '{analytics,enabled}' AS analytics_enabled,
        v.settings #> '{analytics,consentMode}' AS consent_mode,
        v.settings #> '{analytics,visitIdMode}' AS visit_id_mode,
        v.settings #> '{footer,showCredit}' AS show_credit,
        v.settings -> 'privacy' AS privacy,
        v.settings #> '{contestantApp,servedEntityTypes}' AS served_entity_types,
        private.contestant_app_served_entity_types_valid(v.settings) AS served_entity_types_valid,
        v.customization
      FROM (
        SELECT
          (SELECT s.settings FROM public.app_settings s WHERE s.project_id = p_project_id) AS settings,
          (SELECT s.customization FROM public.app_settings s WHERE s.project_id = p_project_id) AS customization
      ) v
    )
  SELECT jsonb_build_object(
    'access', jsonb_build_object(
      'contestantApp', CASE WHEN a.contestant_app IS NULL OR jsonb_typeof(a.contestant_app) IN ('boolean', 'null') THEN a.contestant_app ELSE '"invalid"'::jsonb END,
      'contestantEditing', CASE WHEN a.contestant_editing IS NULL OR a.contestant_editing = 'null'::jsonb OR a.contestant_editing_word IS NOT NULL THEN a.contestant_editing ELSE '"invalid"'::jsonb END
    ),
    'analytics', jsonb_build_object(
      'trackEvents', CASE WHEN a.track_events IS NULL OR jsonb_typeof(a.track_events) IN ('boolean', 'null') THEN a.track_events ELSE '"invalid"'::jsonb END,
      'enabled', CASE WHEN a.analytics_enabled IS NULL OR jsonb_typeof(a.analytics_enabled) IN ('boolean', 'null') THEN a.analytics_enabled ELSE '"invalid"'::jsonb END,
      'consentMode', CASE WHEN a.consent_mode IS NULL OR a.consent_mode IN ('"gated"'::jsonb, '"free"'::jsonb, 'null'::jsonb) THEN a.consent_mode ELSE '"invalid"'::jsonb END,
      'visitIdMode', CASE WHEN a.visit_id_mode IS NULL OR a.visit_id_mode IN ('"memory"'::jsonb, '"none"'::jsonb, 'null'::jsonb) THEN a.visit_id_mode ELSE '"invalid"'::jsonb END
    ),
    'contestantApp', jsonb_build_object(
      'servedEntityTypes', CASE WHEN a.served_entity_types_valid THEN a.served_entity_types ELSE '"invalid"'::jsonb END
    ),
    'footer', jsonb_build_object(
      'showCredit', CASE WHEN a.show_credit IS NULL OR jsonb_typeof(a.show_credit) IN ('boolean', 'null') THEN a.show_credit ELSE '"invalid"'::jsonb END
    ),
    'privacy', CASE WHEN a.privacy IS NULL OR jsonb_typeof(a.privacy) = 'object' THEN a.privacy ELSE '"invalid"'::jsonb END,
    'customization', (
      SELECT
        jsonb_object_agg(
          m.key,
          CASE WHEN m.value IS NULL OR jsonb_typeof(m.value) = m.shape OR (m.nullable AND jsonb_typeof(m.value) = 'null') THEN m.value ELSE '"invalid"'::jsonb END
        )
      FROM (
        SELECT k.key, k.shape, k.nullable, a.customization -> k.key AS value
        FROM (
          VALUES
            ('theme', 'object', false),
            ('font', 'object', false),
            ('publisherName', 'object', false),
            ('favicon', 'object', true),
            ('publisherLogo', 'object', true),
            ('poster', 'object', true),
            ('contestantPoster', 'object', true),
            ('adminPoster', 'object', true),
            ('shareImage', 'object', true),
            ('partnerLogos', 'array', true)
        ) AS k (key, shape, nullable)
      ) m
    )
  )
  FROM stored a;
$$;

DROP TRIGGER enforce_program_ai_texts ON public.questions;

DROP FUNCTION private.program_rule_ai_texts ();

DROP FUNCTION private.ai_text_items (jsonb);

CREATE OR REPLACE FUNCTION private.ai_written_list_items (p_custom_data jsonb) RETURNS TABLE (list text, locale text, item jsonb) LANGUAGE sql IMMUTABLE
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

CREATE OR REPLACE FUNCTION private.program_rule_ai_drafts () RETURNS trigger LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_before jsonb := '{}'::jsonb;
BEGIN
  IF private.current_program() IS NULL THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' THEN v_before := OLD.custom_data; END IF;
  IF EXISTS (
    SELECT 1
    FROM (
      SELECT * FROM private.ai_written_list_items(NEW.custom_data)
      EXCEPT
      SELECT * FROM private.ai_written_list_items(v_before)
    ) n
    WHERE n.locale = ''
      OR jsonb_typeof(n.item -> 'ai') IS DISTINCT FROM 'object'
      OR n.item -> 'ai' -> 'approved' = 'true'::jsonb
  ) THEN
    RAISE EXCEPTION 'A text a connected program adds or rewords must be in a language and carry `ai` with `approved` false' USING ERRCODE = '42501';
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER enforce_program_ai_drafts
AFTER INSERT OR UPDATE OF custom_data ON public.questions FOR EACH ROW
EXECUTE FUNCTION private.program_rule_ai_drafts ();

REVOKE
EXECUTE ON FUNCTION private.program_rule_ai_drafts (),
private.ai_written_list_items (jsonb)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION private.ai_written_list_items (jsonb) TO authenticated;
