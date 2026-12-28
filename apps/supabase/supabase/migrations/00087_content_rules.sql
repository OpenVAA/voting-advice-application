--------------------------------------------------------------------------------
-- Content rules: what a signed-in user's write must satisfy beside the caller's permission
--
-- WHAT IT ADDS. private.deployment_settings.supported_locales, and a trigger each on questions, question_categories, admin_jobs and projects with the functions they ask. A signed-in user's write is refused with 23503 when it adds an unknown election or constituency to a scope, with OV020 when it alters what stored answers mean or the wording they were given to and is not confirmed, with OV021 when it publishes an incomplete question or category or makes a published one less complete, and with OV022 when it starts a job in a project without the feature. Any write of a project's locales is refused with OV023 when one is outside supported_locales.
--
-- WHAT IT CHANGES. public.admin_delete_structure_row marks the scopes it shortens as part of the delete, which needs no confirmation of its own. The author of an admin job is set from the signed-in user. public.admin_save_mailing takes, and private.mailing_locale answers, only locales the project offers, also where the project stores no list of its own.
--
-- WHAT IT REMOVES. public.merge_question_custom_data, which nothing calls.
--
-- WHAT IT LEAVES. Every stored row: published content that is incomplete stays published and can be edited. The service role and the owner are bound by the locale rule alone, and that asks nothing until a deployment stores supported_locales.
--------------------------------------------------------------------------------
ALTER TABLE private.deployment_settings
ADD COLUMN supported_locales text[] CONSTRAINT deployment_settings_supported_locales_check CHECK (
  private.project_locales_valid (supported_locales, supported_locales[1])
);

DROP FUNCTION public.merge_question_custom_data (uuid, jsonb);

CREATE OR REPLACE FUNCTION public.admin_delete_structure_row (
  p_project_id uuid,
  p_collection text,
  p_id uuid,
  p_expected jsonb
) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_now jsonb;
  v_column text := CASE p_collection WHEN 'elections' THEN 'election_ids' ELSE 'constituency_ids' END;
  v_table text;
  v_written integer;
  v_scopes integer := 0;
BEGIN
  PERFORM private.require_structure_editing(p_project_id, p_collection);
  -- The row is locked before it is counted: a nomination or a link that names it waits for the end of the delete.
  EXECUTE format('SELECT 1 FROM public.%I WHERE id = $1 AND project_id = $2 FOR UPDATE', p_collection)
    USING p_id, p_project_id;
  v_now := public.admin_structure_deletion(p_project_id, p_collection, p_id);
  IF v_now IS DISTINCT FROM p_expected THEN
    RAISE EXCEPTION 'admin_delete_structure_row: what the delete does has changed since it was shown' USING ERRCODE = 'OV007';
  END IF;
  IF (v_now ->> 'stranded_nominations')::integer > 0 OR (v_now ->> 'sole_scopes')::integer > 0 THEN
    RAISE EXCEPTION 'admin_delete_structure_row: nominations or questions depend on the row alone' USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF p_collection <> 'constituency_groups' THEN
    -- The caller was shown what the delete does, so a question's shorter scope needs no confirmation of its own.
    PERFORM set_config('openvaa.scope_follows_delete', 'true', true);
    FOREACH v_table IN ARRAY ARRAY['questions', 'question_categories']
    LOOP
      EXECUTE format('UPDATE public.%1$I SET %2$I = %2$I - $1 WHERE project_id = $2 AND %2$I @> to_jsonb($1)', v_table, v_column)
        USING p_id::text, p_project_id;
      GET DIAGNOSTICS v_written = ROW_COUNT;
      v_scopes := v_scopes + v_written;
    END LOOP;
    PERFORM set_config('openvaa.scope_follows_delete', '', true);
    IF v_scopes <> (v_now ->> 'scopes')::integer THEN
      RAISE EXCEPTION 'admin_delete_structure_row: a question or category could not be written' USING ERRCODE = '42501';
    END IF;
  END IF;

  EXECUTE format('DELETE FROM public.%I WHERE id = $1 AND project_id = $2', p_collection) USING p_id, p_project_id;
  PERFORM private.settle_structure();
END;
$$;

--------------------------------------------------------------------------------
-- project_locale_list: the locales a project's stored list names, else the deployment's; NULL when neither is stored
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.project_locale_list (p_project_id uuid) RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(p.locales, (SELECT s.supported_locales FROM private.deployment_settings s))
  FROM public.projects p
  WHERE p.id = p_project_id;
$$;

--------------------------------------------------------------------------------
-- mailing_locale: the stored language of a person when the project offers it, else the project's default
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_locale (p_project_id uuid, p_preferred text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN p_preferred ~ '^[a-z]{2,3}(-[A-Z]{2})?$' AND COALESCE(p_preferred = ANY (private.project_locale_list(p.id)), true) THEN p_preferred
    ELSE p.default_locale
  END
  FROM public.projects p
  WHERE p.id = p_project_id;
$$;

--------------------------------------------------------------------------------
-- project_offered_locales: the locales a project offers, its default first
--
-- Its stored list, else the deployment's, else its default alone.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.project_offered_locales (p_project_id uuid) RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT p.default_locale || array_remove(
    COALESCE(private.project_locale_list(p.id), '{}'::text[]),
    p.default_locale
  )
  FROM public.projects p
  WHERE p.id = p_project_id;
$$;

--------------------------------------------------------------------------------
-- project_feature_enabled: whether a project has a feature keyword on
--
-- As public.project_features answers it, so that what the project's plan or its account's limits leave out is off. False for a project that does not exist.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.project_feature_enabled (p_project_id uuid, p_feature text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  RETURN COALESCE(p_feature = ANY (private.effective_project_features(p_project_id)), false);
END;
$$;

--------------------------------------------------------------------------------
-- blank_locales: the locales in which a localized value has no text, in the order given
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.blank_locales (p_value jsonb, p_locales text[]) RETURNS text[] LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(array_agg(l.code ORDER BY l.position), '{}'::text[])
  FROM unnest(p_locales) WITH ORDINALITY AS l (code, position)
  WHERE COALESCE(private.blank_trimmed(p_value ->> l.code), '') = '';
$$;

--------------------------------------------------------------------------------
-- publish_lacks: what a question or a category lacks before it may be published
--
-- p_row is the row as JSON; a category has no `type`. A name is needed in every locale, a short name or description in every locale once it has text in any, and a choice question needs two choices, each labelled in every locale, a plain-string label counting as present in all.
--
-- Returns a JSON array of reasons in that order, empty when nothing is lacking: `{"code": "nameMissing", "locales"}`, `{"code": "fieldMissing", "field", "locales"}`, `{"code": "choicesTooFew"}` and `{"code": "choiceLabelsMissing", "locales"}`. The Admin App's readiness check (`lib/admin/questions/readiness.ts`) gives the same reasons before a save; tests/database/99y-content-rules.test.sql and its unit tests hold the same cases.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.publish_lacks (p_row jsonb, p_locales text[]) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE
SET
  search_path = '' AS $$
DECLARE
  v_reasons jsonb := '[]'::jsonb;
  v_field text;
  v_missing text[];
  v_choices jsonb := CASE WHEN jsonb_typeof(p_row -> 'choices') = 'array' THEN p_row -> 'choices' ELSE '[]'::jsonb END;
BEGIN
  v_missing := private.blank_locales(p_row -> 'name', p_locales);
  IF v_missing <> '{}' THEN
    v_reasons := v_reasons || jsonb_build_object('code', 'nameMissing', 'locales', v_missing);
  END IF;

  FOREACH v_field IN ARRAY ARRAY['short_name', 'info']
  LOOP
    CONTINUE WHEN jsonb_typeof(p_row -> v_field) IS DISTINCT FROM 'object' OR NOT EXISTS (
      SELECT 1 FROM jsonb_each_text(p_row -> v_field) AS t (locale, text) WHERE private.blank_trimmed(t.text) <> ''
    );
    v_missing := private.blank_locales(p_row -> v_field, p_locales);
    IF v_missing <> '{}' THEN
      v_reasons := v_reasons || jsonb_build_object('code', 'fieldMissing', 'field', v_field, 'locales', v_missing);
    END IF;
  END LOOP;

  IF p_row ->> 'type' IN ('singleChoiceOrdinal', 'singleChoiceCategorical', 'multipleChoiceCategorical', 'preferenceOrder') THEN
    IF jsonb_array_length(v_choices) < 2 THEN
      v_reasons := v_reasons || '{"code": "choicesTooFew"}'::jsonb;
    END IF;
    SELECT COALESCE(array_agg(l.code ORDER BY l.position), '{}'::text[]) INTO v_missing
    FROM unnest(p_locales) WITH ORDINALITY AS l (code, position)
    WHERE EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_choices) AS c (choice)
      WHERE jsonb_typeof(c.choice -> 'label') IS DISTINCT FROM 'string'
        AND COALESCE(private.blank_trimmed(c.choice -> 'label' ->> l.code), '') = ''
    );
    IF v_missing <> '{}' THEN
      v_reasons := v_reasons || jsonb_build_object('code', 'choiceLabelsMissing', 'locales', v_missing);
    END IF;
  END IF;

  RETURN v_reasons;
END;
$$;

--------------------------------------------------------------------------------
-- added_lacks: whether a row lacks something it did not lack before
--
-- Both arguments are answers of publish_lacks. A lack is a reason in one locale, so a translation missing before stays allowed and a newly missing one is not.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.added_lacks (p_before jsonb, p_after jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT r.reason - 'locales', l.locale
    FROM jsonb_array_elements(p_after) AS r (reason)
    LEFT JOIN LATERAL jsonb_array_elements_text(r.reason -> 'locales') AS l (locale) ON true
    EXCEPT
    SELECT r.reason - 'locales', l.locale
    FROM jsonb_array_elements(p_before) AS r (reason)
    LEFT JOIN LATERAL jsonb_array_elements_text(r.reason -> 'locales') AS l (locale) ON true
  );
$$;

--------------------------------------------------------------------------------
-- json_number: a JSON number, or a text that is one, as numeric; NULL for anything else
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.json_number (p_value jsonb) RETURNS numeric LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN jsonb_typeof(p_value) IN ('number', 'string') AND pg_catalog.pg_input_is_valid(btrim(p_value #>> '{}'), 'numeric')
      THEN btrim(p_value #>> '{}')::numeric
  END;
$$;

--------------------------------------------------------------------------------
-- text_reworded: whether a stored text differs, or is cleared, in a locale it had text in
--
-- A plain string is the text of the project's default locale. A translation that was missing and is added is no rewording.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.text_reworded (p_before jsonb, p_after jsonb, p_default_locale text) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM jsonb_each_text(
      CASE jsonb_typeof(p_before) WHEN 'string' THEN jsonb_build_object(p_default_locale, p_before) WHEN 'object' THEN p_before ELSE '{}'::jsonb END
    ) AS t (locale, text)
    WHERE private.blank_trimmed(t.text) <> ''
      AND private.blank_trimmed(t.text) IS DISTINCT FROM private.blank_trimmed(
        CASE WHEN jsonb_typeof(p_after) = 'string' THEN CASE WHEN t.locale = p_default_locale THEN p_after #>> '{}' END ELSE p_after ->> t.locale END
      )
  );
$$;

--------------------------------------------------------------------------------
-- question_reworded: whether an update of a question rewords what its stored answers were given to, its name or its background
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.question_reworded (p_old public.questions, p_new public.questions) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT private.text_reworded(p_old.name, p_new.name, p.default_locale) OR private.text_reworded(p_old.info, p_new.info, p.default_locale)
  FROM public.projects p
  WHERE p.id = p_old.project_id;
$$;

--------------------------------------------------------------------------------
-- question_meaning_changed: whether an update of a question alters what its stored answers mean
--
-- True for another type, a category of another type, a choice added or removed, a kept choice's text changed or cleared, a kept ordinal choice's value changed, another limit on the answers, or another scope of elections, constituencies or entity types. Choices are matched by id, so moving one is no change; adding a translation that was missing is none; an empty scope is the same as none, both meaning all. A new wording is asked by question_reworded, and short names and how an answer is entered never count. `semanticDiff.ts` in the Admin App lists the same changes one by one for the person who confirms them.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.question_meaning_changed (p_old public.questions, p_new public.questions) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  c_limits constant text[] := CASE p_new.type
    WHEN 'number' THEN ARRAY['min', 'max']
    WHEN 'multipleText' THEN ARRAY['minItems', 'maxItems']
    WHEN 'multipleChoiceCategorical' THEN ARRAY['minSelections', 'maxSelections']
    WHEN 'preferenceOrder' THEN ARRAY['minSelections', 'maxSelections']
    ELSE '{}'::text[]
  END;
  v_default_locale text;
BEGIN
  IF p_old.type <> p_new.type THEN
    RETURN true;
  END IF;

  IF p_old.category_id <> p_new.category_id
     AND (SELECT count(DISTINCT c.category_type) FROM public.question_categories c WHERE c.id IN (p_old.category_id, p_new.category_id)) > 1 THEN
    RETURN true;
  END IF;

  IF EXISTS (
    SELECT 1 FROM unnest(c_limits) AS k (key)
    WHERE private.json_number(p_old.custom_data -> k.key) IS DISTINCT FROM private.json_number(p_new.custom_data -> k.key)
  ) THEN
    RETURN true;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM (
      VALUES (p_old.election_ids, p_new.election_ids), (p_old.constituency_ids, p_new.constituency_ids), (p_old.entity_type, p_new.entity_type)
    ) AS s (before, after)
    CROSS JOIN LATERAL (
      SELECT
        CASE WHEN jsonb_typeof(s.before) = 'array' THEN s.before ELSE '[]'::jsonb END AS before,
        CASE WHEN jsonb_typeof(s.after) = 'array' THEN s.after ELSE '[]'::jsonb END AS after
    ) AS l
    WHERE NOT (l.before @> l.after AND l.after @> l.before)
  ) THEN
    RETURN true;
  END IF;

  IF p_old.choices IS NOT DISTINCT FROM p_new.choices
     OR jsonb_typeof(p_old.choices) IS DISTINCT FROM 'array' OR jsonb_typeof(p_new.choices) IS DISTINCT FROM 'array' THEN
    RETURN false;
  END IF;

  SELECT p.default_locale INTO v_default_locale FROM public.projects p WHERE p.id = p_old.project_id;
  RETURN EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_old.choices) AS o (choice)
    FULL JOIN jsonb_array_elements(p_new.choices) AS n (choice) ON n.choice -> 'id' = o.choice -> 'id'
    WHERE o.choice IS NULL
      OR n.choice IS NULL
      OR (
        p_new.type = 'singleChoiceOrdinal'
        AND private.json_number(o.choice -> 'normalizableValue') IS DISTINCT FROM private.json_number(n.choice -> 'normalizableValue')
      )
      OR private.text_reworded(o.choice -> 'label', n.choice -> 'label', v_default_locale)
  );
END;
$$;

--------------------------------------------------------------------------------
-- require_answer_change_confirmed: refuse an unconfirmed change of an answered question
--
-- A person confirms it with the header `x-openvaa-confirm: answers`. A connected program has no person's confirmation to give, so it is refused a change of what the answers mean, `p_changes_meaning`, and let through with a new wording, which its preview has warned of (public.save_program_preview). SQLSTATE OV020.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.require_answer_change_confirmed (p_changes_meaning boolean) RETURNS void LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
DECLARE
  v_confirmed boolean;
BEGIN
  v_confirmed := CASE
    WHEN private.current_program() IS NOT NULL THEN NOT p_changes_meaning
    ELSE NULLIF(current_setting('request.headers', true), '')::jsonb ->> 'x-openvaa-confirm' IS NOT DISTINCT FROM 'answers'
  END;
  IF NOT v_confirmed THEN
    RAISE EXCEPTION 'The change of an answered question is not confirmed'
      USING ERRCODE = 'OV020';
  END IF;
END;
$$;

--------------------------------------------------------------------------------
-- require_known_scope: refuse a scope that gains an id which is no election or constituency of the project
--
-- An unknown id already stored may stay. SQLSTATE 23503, as a foreign key would refuse it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.require_known_scope (
  p_project_id uuid,
  p_before_elections jsonb,
  p_elections jsonb,
  p_before_constituencies jsonb,
  p_constituencies jsonb
) RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF EXISTS (
    SELECT i.id FROM jsonb_array_elements(CASE jsonb_typeof(p_elections) WHEN 'array' THEN p_elections ELSE '[]'::jsonb END) AS i (id)
    WHERE NOT COALESCE(p_before_elections @> i.id, false)
    EXCEPT
    SELECT to_jsonb(e.id) FROM public.elections e WHERE e.project_id = p_project_id
  ) OR EXISTS (
    SELECT i.id FROM jsonb_array_elements(CASE jsonb_typeof(p_constituencies) WHEN 'array' THEN p_constituencies ELSE '[]'::jsonb END) AS i (id)
    WHERE NOT COALESCE(p_before_constituencies @> i.id, false)
    EXCEPT
    SELECT to_jsonb(c.id) FROM public.constituencies c WHERE c.project_id = p_project_id
  ) THEN
    RAISE EXCEPTION 'The scope names an election or a constituency that the project does not have'
      USING ERRCODE = 'foreign_key_violation';
  END IF;
END;
$$;

--------------------------------------------------------------------------------
-- content_rule_question, content_rule_category: the rules on a question and on a category
--
-- The scope is asked first (require_known_scope), then completeness. Publishing needs everything publish_lacks asks for; a published row may keep a lack it already has, so content that was published incomplete can still be corrected, but may gain none. Publishing a category makes its published questions public, so each of them must be complete too: the reason `{"code": "questionsNotReady", "questionIds"}`. SQLSTATE OV021, with the reasons as DETAIL.
--
-- Then a change of what stored answers mean, or of the wording they were given to, must be confirmed: of an answered question itself, or of the type of a category that holds one. A scope that loses an election or a constituency because that is deleted is no such change: public.admin_delete_structure_row says so with `openvaa.scope_follows_delete`.
--
-- SECURITY DEFINER, so an answer counts whether or not the writer may read it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.content_rule_question () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_locales text[];
  v_lacks jsonb;
  v_changes_meaning boolean;
BEGIN
  PERFORM private.require_known_scope(NEW.project_id, OLD.election_ids, NEW.election_ids, OLD.constituency_ids, NEW.constituency_ids);

  IF NOT NEW.draft THEN
    v_locales := private.project_offered_locales(NEW.project_id);
    v_lacks := private.publish_lacks(to_jsonb(NEW), v_locales);
    IF private.added_lacks(
      CASE WHEN TG_OP = 'UPDATE' AND NOT OLD.draft THEN private.publish_lacks(to_jsonb(OLD), v_locales) ELSE '[]'::jsonb END,
      v_lacks
    ) THEN
      RAISE EXCEPTION 'The question is not complete enough to be published'
        USING ERRCODE = 'OV021', DETAIL = v_lacks::text;
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND current_setting('openvaa.scope_follows_delete', true) IS DISTINCT FROM 'true' THEN
    v_changes_meaning := private.question_meaning_changed(OLD, NEW);
    IF (v_changes_meaning OR private.question_reworded(OLD, NEW))
       AND EXISTS (SELECT 1 FROM private.question_stored_answers(OLD.project_id, OLD.id)) THEN
      PERFORM private.require_answer_change_confirmed(v_changes_meaning);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION private.content_rule_category () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_publishes boolean := NOT NEW.draft AND (TG_OP = 'INSERT' OR OLD.draft);
  v_locales text[];
  v_lacks jsonb;
  v_questions jsonb;
BEGIN
  PERFORM private.require_known_scope(NEW.project_id, OLD.election_ids, NEW.election_ids, OLD.constituency_ids, NEW.constituency_ids);

  IF NOT NEW.draft THEN
    v_locales := private.project_offered_locales(NEW.project_id);
    v_lacks := private.publish_lacks(to_jsonb(NEW), v_locales);
    IF v_publishes THEN
      SELECT jsonb_agg(q.id ORDER BY q.sort_order NULLS LAST, q.id) INTO v_questions
      FROM public.questions q
      WHERE q.category_id = NEW.id
        AND NOT q.draft
        AND private.publish_lacks(to_jsonb(q), v_locales) <> '[]'::jsonb;
      IF v_questions IS NOT NULL THEN
        v_lacks := v_lacks || jsonb_build_object('code', 'questionsNotReady', 'questionIds', v_questions);
      END IF;
    END IF;
    IF private.added_lacks(CASE WHEN v_publishes THEN '[]'::jsonb ELSE private.publish_lacks(to_jsonb(OLD), v_locales) END, v_lacks) THEN
      RAISE EXCEPTION 'The category is not complete enough to be published'
        USING ERRCODE = 'OV021', DETAIL = v_lacks::text;
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.category_type <> OLD.category_type AND EXISTS (
    SELECT 1
    FROM public.questions q
    CROSS JOIN LATERAL private.question_stored_answers(q.project_id, q.id) a
    WHERE q.category_id = NEW.id
  ) THEN
    PERFORM private.require_answer_change_confirmed(true);
  END IF;
  RETURN NULL;
END;
$$;

-- After the row is written, so that a caller without the permission, an old version and a value of the wrong form are each refused as such first.
CREATE TRIGGER enforce_content_rule
AFTER INSERT OR UPDATE ON public.questions FOR EACH ROW WHEN (CURRENT_USER = 'authenticated')
EXECUTE FUNCTION private.content_rule_question ();

CREATE TRIGGER enforce_content_rule
AFTER INSERT OR UPDATE ON public.question_categories FOR EACH ROW WHEN (CURRENT_USER = 'authenticated')
EXECUTE FUNCTION private.content_rule_category ();

--------------------------------------------------------------------------------
-- content_rule_job: a job runs only in a project with its feature on
--
-- Every job type is work of the language model, so each needs the keyword `llm`. SQLSTATE OV022.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.content_rule_job () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF NOT private.project_feature_enabled(NEW.project_id, 'llm') THEN
    RAISE EXCEPTION 'The project does not have the feature llm on'
      USING ERRCODE = 'OV022';
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER enforce_job_feature
AFTER INSERT ON public.admin_jobs FOR EACH ROW WHEN (CURRENT_USER = 'authenticated')
EXECUTE FUNCTION private.content_rule_job ();

--------------------------------------------------------------------------------
-- content_rule_locales: a project offers only locales the deployment supports
--
-- Asked of every writer, since the functions that write a project's locales run as the owner. A deployment that has stored no `supported_locales` is not checked. SQLSTATE OV023.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.content_rule_locales () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_supported text[] := (SELECT s.supported_locales FROM private.deployment_settings s);
BEGIN
  IF v_supported IS NOT NULL AND NOT (NEW.default_locale || COALESCE(NEW.locales, '{}'::text[])) <@ v_supported THEN
    RAISE EXCEPTION 'The project offers a locale that the deployment does not support'
      USING ERRCODE = 'OV023';
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER enforce_supported_locales
AFTER INSERT OR UPDATE OF locales,
default_locale ON public.projects FOR EACH ROW
EXECUTE FUNCTION private.content_rule_locales ();

-- The triggers fire whatever EXECUTE their functions carry, and nothing else calls these.
REVOKE
EXECUTE ON FUNCTION private.project_locale_list (uuid),
private.project_offered_locales (uuid),
private.project_feature_enabled (uuid, text),
private.blank_locales (jsonb, text[]),
private.publish_lacks (jsonb, text[]),
private.added_lacks (jsonb, jsonb),
private.json_number (jsonb),
private.text_reworded (jsonb, jsonb, text),
private.question_reworded (public.questions, public.questions),
private.question_meaning_changed (public.questions, public.questions),
private.require_answer_change_confirmed (boolean),
private.require_known_scope (uuid, jsonb, jsonb, jsonb, jsonb),
private.content_rule_question (),
private.content_rule_category (),
private.content_rule_job (),
private.content_rule_locales ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

ALTER TABLE public.admin_jobs
ALTER COLUMN author
SET DEFAULT '';

CREATE OR REPLACE FUNCTION private.set_job_author () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.author := OLD.author;
  ELSE
    NEW.author := COALESCE((SELECT private.shown_email(u.email) FROM auth.users u WHERE u.id = (SELECT auth.uid())), '');
  END IF;
  RETURN NEW;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.set_job_author ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE TRIGGER set_job_author
BEFORE INSERT OR UPDATE ON public.admin_jobs FOR EACH ROW WHEN (CURRENT_USER = 'authenticated')
EXECUTE FUNCTION private.set_job_author ();

CREATE OR REPLACE FUNCTION public.admin_save_mailing (
  p_project_id uuid,
  p_mailing_id uuid,
  p_templates jsonb,
  p_expected_version timestamptz
) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_mailing private.mailings := private.mailing_checked(p_project_id, p_mailing_id);
  v_updated_at timestamptz;
BEGIN
  IF v_mailing.status <> 'draft' OR v_mailing.updated_at IS DISTINCT FROM p_expected_version THEN
    RAISE EXCEPTION 'admin_save_mailing: the mailing has changed' USING ERRCODE = 'OV007';
  END IF;
  IF jsonb_typeof(p_templates) IS DISTINCT FROM 'object' OR EXISTS (
    SELECT 1
    FROM jsonb_each(p_templates) t
    WHERE jsonb_typeof(t.value) IS DISTINCT FROM 'object'
      OR jsonb_typeof(t.value -> 'subject') IS DISTINCT FROM 'string'
      OR jsonb_typeof(t.value -> 'body') IS DISTINCT FROM 'string'
      OR char_length(t.value ->> 'subject') > 200
      OR (t.value ->> 'subject') ~ '[\x01-\x1f\x7f]'
      OR char_length(t.value ->> 'body') > 10000
      OR t.key !~ '^[a-z]{2,3}(-[A-Z]{2})?$'
      OR t.key <> ALL (COALESCE(private.project_locale_list(p_project_id), ARRAY[t.key]))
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
