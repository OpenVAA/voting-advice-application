-- AI drafts: a text a language model wrote waits in a private table until an administrator approves it
--
-- WHAT IT ADDS. The table private.question_ai_drafts, closed to every API role, with the drafts of each question by list and locale. public.save_question_ai_drafts stores the drafts of one question in one locale, public.list_question_ai_drafts answers a project's drafts for the review, and public.resolve_question_ai_drafts approves or discards the drafts of one list of a question in one locale; each asks `project.edit_questions`. The trigger `validate_question_ai_lists` on public.questions refuses, for every writer, an unapproved text of a language model in the lists `arguments`, `infoSections` and `terms` of a question's custom data.
--
-- WHAT IT CHANGES. Every unapproved text stored in those lists moves to the new table, a list stored without locales under its project's default locale, so public.questions and public.get_questions hold approved texts only. A connected program's import no longer writes such texts into the question: private.make_program_change takes the texts the import adds to the three lists out of it and stores them as drafts (private.split_program_ai_drafts, private.save_program_ai_drafts) whose mark has `added`, so that their approval adds them beside what the question publishes then, where the approval of other drafts replaces the language model's earlier texts, and private.program_rule_ai_drafts refuses a program every other text it adds to those lists or rewords there.
--
-- WHAT IT LEAVES. The shape of a question's custom data and of each list item, the approved texts, and what public.get_questions answers for them. A program still removes list items.
--------------------------------------------------------------------------------
CREATE TABLE private.question_ai_drafts (
  question_id uuid PRIMARY KEY REFERENCES public.questions (id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  drafts jsonb NOT NULL CONSTRAINT question_ai_drafts_drafts_check CHECK (jsonb_typeof(drafts) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX idx_question_ai_drafts_project_id ON private.question_ai_drafts (project_id);

ALTER TABLE private.question_ai_drafts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.question_ai_drafts
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION private.is_ai_draft (p_item jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(p_item -> 'ai' <> 'null'::jsonb, false)
    AND (p_item -> 'ai' -> 'approved') IS DISTINCT FROM 'true'::jsonb;
$$;

CREATE OR REPLACE FUNCTION private.with_ai_drafts (
  p_drafts jsonb,
  p_list text,
  p_locale text,
  p_items jsonb
) RETURNS jsonb LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN l.locales = '{}'::jsonb THEN p_drafts - p_list
    ELSE p_drafts || jsonb_build_object(p_list, l.locales)
  END
  FROM (
    SELECT CASE
      WHEN p_items = '[]'::jsonb THEN COALESCE(p_drafts -> p_list, '{}'::jsonb) - p_locale
      ELSE COALESCE(p_drafts -> p_list, '{}'::jsonb) || jsonb_build_object(p_locale, p_items)
    END AS locales
  ) AS l;
$$;

-- The stored drafts move out of the questions before the trigger that refuses them exists.
INSERT INTO private.question_ai_drafts (question_id, project_id, drafts)
SELECT
  q.id,
  q.project_id,
  (
    SELECT jsonb_object_agg(l.list, l.locales)
    FROM (
      SELECT g.list, jsonb_object_agg(g.locale, g.items) AS locales
      FROM (
        SELECT
          i.list,
          CASE WHEN i.locale = '' THEN p.default_locale ELSE i.locale END AS locale,
          jsonb_agg(
            i.item || jsonb_build_object(
              'ai',
              CASE WHEN jsonb_typeof(i.item -> 'ai') = 'object' THEN i.item -> 'ai' ELSE '{}'::jsonb END || '{"approved": false}'::jsonb
            )
          ) AS items
        FROM private.ai_written_list_items(q.custom_data) AS i
        WHERE private.is_ai_draft(i.item)
        GROUP BY 1, 2
      ) AS g
      GROUP BY g.list
    ) AS l
  )
FROM public.questions q
JOIN public.projects p ON p.id = q.project_id
WHERE EXISTS (SELECT 1 FROM private.ai_written_list_items(q.custom_data) AS i WHERE private.is_ai_draft(i.item));

UPDATE public.questions q
SET custom_data = q.custom_data || (
  SELECT jsonb_object_agg(
    k.list,
    CASE jsonb_typeof(q.custom_data -> k.list)
      WHEN 'array' THEN (
        SELECT COALESCE(jsonb_agg(e.item ORDER BY e.position) FILTER (WHERE NOT private.is_ai_draft(e.item)), '[]'::jsonb)
        FROM jsonb_array_elements(q.custom_data -> k.list) WITH ORDINALITY AS e (item, position)
      )
      ELSE (
        SELECT COALESCE(jsonb_object_agg(
          o.locale,
          CASE WHEN jsonb_typeof(o.items) = 'array' THEN (
            SELECT COALESCE(jsonb_agg(e.item ORDER BY e.position) FILTER (WHERE NOT private.is_ai_draft(e.item)), '[]'::jsonb)
            FROM jsonb_array_elements(o.items) WITH ORDINALITY AS e (item, position)
          ) ELSE o.items END
        ), '{}'::jsonb)
        FROM jsonb_each(q.custom_data -> k.list) AS o (locale, items)
      )
    END
  )
  FROM unnest(ARRAY['arguments', 'infoSections', 'terms']) AS k (list)
  WHERE jsonb_typeof(q.custom_data -> k.list) IN ('array', 'object')
)
WHERE EXISTS (SELECT 1 FROM private.ai_written_list_items(q.custom_data) AS i WHERE private.is_ai_draft(i.item));

CREATE OR REPLACE FUNCTION private.validate_question_ai_lists () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM private.ai_written_list_items(NEW.custom_data) AS i
    WHERE private.is_ai_draft(i.item)
  ) THEN
    RAISE EXCEPTION 'A text of a language model that is not approved is stored as a draft (save_question_ai_drafts), not in the question''s custom data' USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_question_ai_lists
BEFORE INSERT
OR
UPDATE OF custom_data ON public.questions FOR EACH ROW
EXECUTE FUNCTION private.validate_question_ai_lists ();

CREATE OR REPLACE FUNCTION private.store_question_ai_drafts (
  p_question_id uuid,
  p_locale text,
  p_drafts jsonb,
  p_added boolean
) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_project uuid;
  v_drafts jsonb;
  v_list text;
  v_items jsonb;
BEGIN
  IF p_question_id IS NULL OR p_locale IS NULL OR btrim(p_locale) = '' OR p_drafts IS NULL OR jsonb_typeof(p_drafts) <> 'object' THEN
    RAISE EXCEPTION 'save_question_ai_drafts: a question, a locale and an object of lists must be stated' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_each(p_drafts) AS d (list, items)
    WHERE d.list NOT IN ('arguments', 'infoSections', 'terms')
      OR jsonb_typeof(d.items) <> 'array'
      OR EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(d.items) = 'array' THEN d.items ELSE '[]'::jsonb END) AS i (item) WHERE jsonb_typeof(i.item) <> 'object')
  ) THEN
    RAISE EXCEPTION 'save_question_ai_drafts: each list must be `arguments`, `infoSections` or `terms`, and an array of objects' USING ERRCODE = '22023';
  END IF;

  SELECT q.project_id INTO v_project FROM public.questions q WHERE q.id = p_question_id FOR KEY SHARE;

  IF v_project IS NULL OR NOT COALESCE(public.user_can('project', v_project, 'project.edit_questions'), false) THEN
    RAISE EXCEPTION 'save_question_ai_drafts: not allowed' USING ERRCODE = '42501';
  END IF;

  SELECT d.drafts INTO v_drafts FROM private.question_ai_drafts d WHERE d.question_id = p_question_id FOR UPDATE;
  v_drafts := COALESCE(v_drafts, '{}'::jsonb);

  FOR v_list, v_items IN SELECT d.list, d.items FROM jsonb_each(p_drafts) AS d (list, items)
  LOOP
    SELECT COALESCE(
      jsonb_agg(
        i.item || jsonb_build_object(
          'ai',
          CASE WHEN jsonb_typeof(i.item -> 'ai') = 'object' THEN (i.item -> 'ai') - 'added' ELSE '{}'::jsonb END
          || CASE WHEN p_added THEN '{"approved": false, "added": true}'::jsonb ELSE '{"approved": false}'::jsonb END
        )
        ORDER BY i.position
      ),
      '[]'::jsonb
    )
    INTO v_items
    FROM jsonb_array_elements(v_items) WITH ORDINALITY AS i (item, position);

    v_drafts := private.with_ai_drafts(v_drafts, v_list, p_locale, v_items);
  END LOOP;

  IF v_drafts = '{}'::jsonb THEN
    DELETE FROM private.question_ai_drafts d WHERE d.question_id = p_question_id;
  ELSE
    INSERT INTO private.question_ai_drafts (question_id, project_id, drafts)
    VALUES (p_question_id, v_project, v_drafts)
    ON CONFLICT (question_id) DO UPDATE SET drafts = EXCLUDED.drafts, updated_at = clock_timestamp();
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_question_ai_drafts (p_question_id uuid, p_locale text, p_drafts jsonb) RETURNS void LANGUAGE sql VOLATILE
SET
  search_path = '' AS $$
  SELECT private.store_question_ai_drafts(p_question_id, p_locale, p_drafts, false);
$$;

CREATE OR REPLACE FUNCTION public.list_question_ai_drafts (p_project_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_questions'), false) THEN
    RAISE EXCEPTION 'list_question_ai_drafts: not allowed' USING ERRCODE = '42501';
  END IF;

  RETURN (
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'question_id', q.id,
          'question_name', q.name,
          'version', d.updated_at,
          'drafts', d.drafts
        )
        ORDER BY qc.sort_order NULLS LAST, qc.id, q.sort_order NULLS LAST, q.id
      ),
      '[]'::jsonb
    )
    FROM private.question_ai_drafts d
    JOIN public.questions q ON q.id = d.question_id
    LEFT JOIN public.question_categories qc ON qc.id = q.category_id
    WHERE d.project_id = p_project_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.resolve_question_ai_drafts (
  p_question_id uuid,
  p_locale text,
  p_list text,
  p_decision text,
  p_expected_version timestamptz
) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_project uuid;
  v_custom_data jsonb;
  v_row private.question_ai_drafts;
  v_items jsonb;
  v_adds boolean;
  v_drafts jsonb;
BEGIN
  IF p_question_id IS NULL OR p_locale IS NULL OR p_expected_version IS NULL
     OR p_list IS NULL OR p_list NOT IN ('arguments', 'infoSections', 'terms')
     OR p_decision IS NULL OR p_decision NOT IN ('approve', 'discard') THEN
    RAISE EXCEPTION 'resolve_question_ai_drafts: a question, a locale, one of the three lists, `approve` or `discard` and a version must be stated' USING ERRCODE = '22023';
  END IF;

  SELECT q.project_id, COALESCE(q.custom_data, '{}'::jsonb) INTO v_project, v_custom_data
  FROM public.questions q
  WHERE q.id = p_question_id
  FOR UPDATE;

  IF v_project IS NULL
     OR private.current_program() IS NOT NULL
     OR NOT COALESCE(public.user_can('project', v_project, 'project.edit_questions'), false) THEN
    RAISE EXCEPTION 'resolve_question_ai_drafts: not allowed' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row FROM private.question_ai_drafts d WHERE d.question_id = p_question_id FOR UPDATE;
  v_items := v_row.drafts #> ARRAY[p_list, p_locale];

  IF v_row.question_id IS NULL OR v_row.updated_at <> p_expected_version OR v_items IS NULL THEN
    RAISE EXCEPTION 'resolve_question_ai_drafts: the drafts changed since they were read' USING ERRCODE = 'OV007';
  END IF;

  IF p_decision = 'approve' THEN
    v_adds := EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_items) AS d (item) WHERE d.item #> '{ai,added}' = 'true'::jsonb
    );

    UPDATE public.questions q
    SET custom_data = v_custom_data || jsonb_build_object(
      p_list,
      CASE WHEN jsonb_typeof(v_custom_data -> p_list) = 'object' THEN v_custom_data -> p_list ELSE '{}'::jsonb END
      || jsonb_build_object(
        p_locale,
        COALESCE(
          (
            SELECT jsonb_agg(s.item ORDER BY s.position)
            FROM jsonb_array_elements(
              CASE
                WHEN jsonb_typeof(v_custom_data -> p_list) = 'array' THEN v_custom_data -> p_list
                WHEN jsonb_typeof(v_custom_data #> ARRAY[p_list, p_locale]) = 'array' THEN v_custom_data #> ARRAY[p_list, p_locale]
                ELSE '[]'::jsonb
              END
            ) WITH ORDINALITY AS s (item, position)
            WHERE v_adds OR COALESCE(s.item -> 'ai', 'null'::jsonb) = 'null'::jsonb
          ),
          '[]'::jsonb
        ) || (
          SELECT jsonb_agg(jsonb_set(d.item #- '{ai,added}', '{ai,approved}', 'true'::jsonb) ORDER BY d.position)
          FROM jsonb_array_elements(v_items) WITH ORDINALITY AS d (item, position)
        )
      )
    )
    WHERE q.id = p_question_id;
  END IF;

  v_drafts := private.with_ai_drafts(v_row.drafts, p_list, p_locale, '[]'::jsonb);

  IF v_drafts = '{}'::jsonb THEN
    DELETE FROM private.question_ai_drafts d WHERE d.question_id = p_question_id;
  ELSE
    UPDATE private.question_ai_drafts d
    SET drafts = v_drafts, updated_at = clock_timestamp()
    WHERE d.question_id = p_question_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION private.split_program_ai_drafts (p_project_id uuid, p_data jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
DECLARE
  v_questions jsonb := '[]'::jsonb;
  v_drafts jsonb := '[]'::jsonb;
  v_item jsonb;
  v_stored jsonb;
  v_list text;
  v_locale text;
  v_items jsonb;
  v_kept jsonb;
  v_added jsonb;
BEGIN
  FOR v_item IN
    SELECT i.value FROM jsonb_array_elements(p_data -> 'questions') WITH ORDINALITY AS i (value, position) ORDER BY i.position
  LOOP
    IF jsonb_typeof(v_item) = 'object'
       AND jsonb_typeof(v_item -> 'custom_data') = 'object'
       AND jsonb_typeof(v_item -> 'external_id') = 'string' THEN
      v_stored := (
        SELECT q.custom_data
        FROM public.questions q
        WHERE q.project_id = p_project_id AND q.external_id = v_item ->> 'external_id'
        LIMIT 1
      );

      FOREACH v_list IN ARRAY ARRAY['arguments', 'infoSections', 'terms']
      LOOP
        CONTINUE WHEN jsonb_typeof(v_item #> ARRAY['custom_data', v_list]) IS DISTINCT FROM 'object';

        FOR v_locale, v_items IN SELECT l.key, l.value FROM jsonb_each(v_item #> ARRAY['custom_data', v_list]) AS l
        LOOP
          CONTINUE WHEN jsonb_typeof(v_items) <> 'array';

          SELECT
            COALESCE(jsonb_agg(e.item ORDER BY e.position) FILTER (WHERE NOT e.added), '[]'::jsonb),
            COALESCE(jsonb_agg(e.item ORDER BY e.position) FILTER (WHERE e.added), '[]'::jsonb)
          INTO v_kept, v_added
          FROM (
            SELECT
              x.item,
              x.position,
              jsonb_typeof(x.item) = 'object' AND NOT EXISTS (
                SELECT 1
                FROM jsonb_array_elements(
                  CASE WHEN jsonb_typeof(v_stored #> ARRAY[v_list, v_locale]) = 'array' THEN v_stored #> ARRAY[v_list, v_locale] ELSE '[]'::jsonb END
                ) AS s (item)
                WHERE s.item = x.item
              ) AS added
            FROM jsonb_array_elements(v_items) WITH ORDINALITY AS x (item, position)
          ) AS e;

          IF v_added <> '[]'::jsonb THEN
            v_item := jsonb_set(v_item, ARRAY['custom_data', v_list, v_locale], v_kept);
            v_drafts := v_drafts || jsonb_build_array(
              jsonb_build_object('external_id', v_item ->> 'external_id', 'list', v_list, 'locale', v_locale, 'items', v_added)
            );
          END IF;
        END LOOP;
      END LOOP;
    END IF;

    v_questions := v_questions || jsonb_build_array(v_item);
  END LOOP;

  RETURN jsonb_build_object('data', jsonb_set(p_data, '{questions}', v_questions), 'drafts', v_drafts);
END;
$$;

CREATE OR REPLACE FUNCTION private.save_program_ai_drafts (p_project_id uuid, p_drafts jsonb) RETURNS void LANGUAGE plpgsql VOLATILE
SET
  search_path = '' AS $$
DECLARE
  v_entry jsonb;
BEGIN
  FOR v_entry IN SELECT d.value FROM jsonb_array_elements(p_drafts) AS d (value)
  LOOP
    PERFORM private.store_question_ai_drafts(
      (
        SELECT q.id
        FROM public.questions q
        WHERE q.project_id = p_project_id AND q.external_id = v_entry ->> 'external_id'
        LIMIT 1
      ),
      v_entry ->> 'locale',
      jsonb_build_object(v_entry ->> 'list', v_entry -> 'items'),
      true
    );
  END LOOP;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.is_ai_draft (jsonb),
private.validate_question_ai_lists (),
private.with_ai_drafts (jsonb, text, text, jsonb),
private.store_question_ai_drafts (uuid, text, jsonb, boolean),
public.save_question_ai_drafts (uuid, text, jsonb),
public.list_question_ai_drafts (uuid),
public.resolve_question_ai_drafts (uuid, text, text, text, timestamptz),
private.split_program_ai_drafts (uuid, jsonb),
private.save_program_ai_drafts (uuid, jsonb)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION private.store_question_ai_drafts (uuid, text, jsonb, boolean),
public.save_question_ai_drafts (uuid, text, jsonb),
public.list_question_ai_drafts (uuid),
public.resolve_question_ai_drafts (uuid, text, text, text, timestamptz),
private.split_program_ai_drafts (uuid, jsonb),
private.save_program_ai_drafts (uuid, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION private.make_program_change (
  p_project_id uuid,
  p_change text,
  p_arguments jsonb
) RETURNS jsonb LANGUAGE plpgsql VOLATILE
SET
  search_path = '' AS $$
DECLARE
  v_split jsonb;
  v_result jsonb;
BEGIN
  CASE p_change
    WHEN 'admin_import_project' THEN
      IF jsonb_typeof(p_arguments #> '{p_data,questions}') IS DISTINCT FROM 'array' THEN
        RETURN public.admin_import_project(p_project_id, p_arguments -> 'p_data', p_arguments -> 'p_versions');
      END IF;
      v_split := private.split_program_ai_drafts(p_project_id, p_arguments -> 'p_data');
      v_result := public.admin_import_project(p_project_id, v_split -> 'data', p_arguments -> 'p_versions');
      PERFORM private.save_program_ai_drafts(p_project_id, v_split -> 'drafts');
      RETURN v_result;
    WHEN 'admin_save_app_settings' THEN
      PERFORM public.admin_save_app_settings(p_project_id, p_arguments -> 'p_expected', p_arguments -> 'p_changes');
    WHEN 'admin_save_project_settings' THEN
      PERFORM public.admin_save_project_settings(p_project_id, p_arguments -> 'p_expected', p_arguments -> 'p_changes');
    ELSE
      RAISE EXCEPTION 'A connected program cannot make this change' USING ERRCODE = '22023';
  END CASE;
  RETURN NULL;
END;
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
    SELECT * FROM private.ai_written_list_items(NEW.custom_data)
    EXCEPT
    SELECT * FROM private.ai_written_list_items(v_before)
  ) THEN
    RAISE EXCEPTION 'A connected program adds no text to the lists a language model may write and rewords none; its texts are kept as drafts, each in a language' USING ERRCODE = '42501';
  END IF;
  RETURN NULL;
END;
$$;
