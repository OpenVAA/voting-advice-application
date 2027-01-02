--------------------------------------------------------------------------------
-- Rows an address can name get a short id
--
-- WHAT IT ADDS. The column short_id on elections, constituencies, question_categories, questions, organizations, candidates, factions, alliances and nominations, unique within the project and filled for the rows already stored; the counters private.short_id_counters, the functions that give a short id and the trigger assign_short_id on each of the nine tables; and public.resolve_short_ids, which reads the rows an address names.
--
-- WHAT IT CHANGES. get_nominations answers the short id of each nomination and of its entity. bulk_import leaves a short_id of an imported row out, as it does the other columns the database keeps (_bulk_upsert_record).
--
-- WHAT IT LEAVES. Ids and external ids, and the time each stored row was last changed.
--------------------------------------------------------------------------------
ALTER TABLE public.elections
ADD COLUMN short_id text NOT NULL DEFAULT '';

ALTER TABLE public.constituencies
ADD COLUMN short_id text NOT NULL DEFAULT '';

ALTER TABLE public.question_categories
ADD COLUMN short_id text NOT NULL DEFAULT '';

ALTER TABLE public.questions
ADD COLUMN short_id text NOT NULL DEFAULT '';

ALTER TABLE public.organizations
ADD COLUMN short_id text NOT NULL DEFAULT '';

ALTER TABLE public.candidates
ADD COLUMN short_id text NOT NULL DEFAULT '';

ALTER TABLE public.factions
ADD COLUMN short_id text NOT NULL DEFAULT '';

ALTER TABLE public.alliances
ADD COLUMN short_id text NOT NULL DEFAULT '';

ALTER TABLE public.nominations
ADD COLUMN short_id text NOT NULL DEFAULT '';

--------------------------------------------------------------------------------
-- private.short_id_counters: the number last given in each project
--------------------------------------------------------------------------------
CREATE TABLE private.short_id_counters (
  project_id uuid PRIMARY KEY REFERENCES public.projects (id) ON DELETE CASCADE,
  last bigint NOT NULL
);

ALTER TABLE private.short_id_counters ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.short_id_counters
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- private.short_id_encode: the short id of a row's number, counted from 1
--
-- No vowels, so that no word appears, and no `0`, `o`, `i` or `l`, which are mistaken for others. The check character is the sum of position times value modulo 29. The base is a prime, so one wrong character and two swapped neighbours always change the sum.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.short_id_encode (p_number bigint) RETURNS text LANGUAGE plpgsql IMMUTABLE
SET
  search_path = '' AS $$
DECLARE
  c_alphabet CONSTANT text := '123456789bcdfghjkmnpqrstvwxyz';
  c_base CONSTANT integer := 29;
  v_rest bigint := p_number;
  v_values integer[] := '{}';
  v_check integer := 0;
  v_body text := '';
BEGIN
  IF p_number IS NULL OR p_number < 1 THEN
    RAISE EXCEPTION 'short_id_encode: % is no row number', p_number USING ERRCODE = '22023';
  END IF;
  WHILE v_rest > 0 OR cardinality(v_values) < 2 LOOP
    v_values := (v_rest % c_base)::integer || v_values;
    v_rest := v_rest / c_base;
  END LOOP;
  FOR i IN 1..cardinality(v_values) LOOP
    v_check := (v_check + i * v_values[i]) % c_base;
    v_body := v_body || substr(c_alphabet, v_values[i] + 1, 1);
  END LOOP;
  RETURN v_body || substr(c_alphabet, v_check + 1, 1);
END;
$$;

--------------------------------------------------------------------------------
-- private.next_short_id: the next short id of a project
--
-- A transaction that inserts many rows takes numbers in blocks, each twice the size of the one before up to 256: a counter row updated once for every row of a long transaction is read through all its versions, and the time grows with the square of the rows. What is left of a block when the transaction ends is not given to anyone. A single insert takes one number and leaves none.
--
-- The block is kept in a setting that lives as long as the transaction and returns to what it was when a savepoint is rolled back, as the counter does.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.next_short_id (p_project_id uuid) RETURNS text LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  -- The project, the next number, the last number of the block and the block's size.
  v_block text[] := string_to_array(nullif(current_setting('openvaa.short_id_block', true), ''), ' ');
  v_next bigint;
  v_last bigint;
  v_size bigint := 1;
BEGIN
  IF v_block[1] = p_project_id::text THEN
    v_next := v_block[2]::bigint;
    v_last := v_block[3]::bigint;
    v_size := v_block[4]::bigint;
  END IF;
  IF v_next IS NULL OR v_next > v_last THEN
    IF v_next IS NOT NULL THEN
      v_size := least(v_size * 2, 256);
    END IF;
    INSERT INTO private.short_id_counters AS c (project_id, last)
    VALUES (p_project_id, v_size)
    ON CONFLICT (project_id) DO UPDATE SET last = c.last + EXCLUDED.last
    RETURNING c.last INTO v_last;
    v_next := v_last - v_size + 1;
  END IF;
  PERFORM set_config('openvaa.short_id_block', concat_ws(' ', p_project_id, v_next + 1, v_last, v_size), true);
  RETURN private.short_id_encode(v_next);
END;
$$;

--------------------------------------------------------------------------------
-- private.assign_short_id: a row gets its short id when it is made, and keeps it
--
-- A value the writer states is ignored, in an insert and in an update alike. A row that moves to another project gets a number there. An insert whose `external_id` a row of the project has already is an upsert of that row (bulk_import), so it takes that row's short id and no number.
--
-- SECURITY DEFINER because no API role reads or writes the counters.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.assign_short_id () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_stored text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.project_id = OLD.project_id THEN
    NEW.short_id := OLD.short_id;
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' AND NEW.external_id IS NOT NULL THEN
    EXECUTE format('SELECT short_id FROM public.%I WHERE project_id = $1 AND external_id = $2', TG_TABLE_NAME)
    INTO v_stored
    USING NEW.project_id, NEW.external_id;
  END IF;
  NEW.short_id := coalesce(v_stored, private.next_short_id(NEW.project_id));
  RETURN NEW;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.short_id_encode (bigint),
private.next_short_id (uuid),
private.assign_short_id ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- The rows already stored, numbered in the order they were made
--
-- The tables come in the order that gives the shortest ids to the rows most addresses name. Their own triggers stand aside: nothing but the new column changes, so no row is a newer version and no answer is validated again.
--------------------------------------------------------------------------------
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'elections',
    'constituencies',
    'question_categories',
    'questions',
    'organizations',
    'candidates',
    'factions',
    'alliances',
    'nominations'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I DISABLE TRIGGER USER', t);
    EXECUTE format(
      'UPDATE public.%1$I r SET short_id = private.short_id_encode(coalesce(c.last, 0) + o.place)
       FROM (SELECT s.id, s.project_id, row_number() OVER (PARTITION BY s.project_id ORDER BY s.created_at, s.id) AS place FROM public.%1$I s) o
       LEFT JOIN private.short_id_counters c ON c.project_id = o.project_id
       WHERE r.id = o.id', t);
    EXECUTE format(
      'INSERT INTO private.short_id_counters AS c (project_id, last)
       SELECT s.project_id, count(*) FROM public.%I s GROUP BY s.project_id
       ON CONFLICT (project_id) DO UPDATE SET last = c.last + EXCLUDED.last', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE TRIGGER USER', t);
  END LOOP;
END;
$$;

CREATE TRIGGER assign_short_id
BEFORE INSERT
OR
UPDATE OF short_id, project_id ON public.elections FOR EACH ROW
EXECUTE FUNCTION private.assign_short_id ();

CREATE TRIGGER assign_short_id
BEFORE INSERT
OR
UPDATE OF short_id, project_id ON public.constituencies FOR EACH ROW
EXECUTE FUNCTION private.assign_short_id ();

CREATE TRIGGER assign_short_id
BEFORE INSERT
OR
UPDATE OF short_id, project_id ON public.question_categories FOR EACH ROW
EXECUTE FUNCTION private.assign_short_id ();

CREATE TRIGGER assign_short_id
BEFORE INSERT
OR
UPDATE OF short_id, project_id ON public.questions FOR EACH ROW
EXECUTE FUNCTION private.assign_short_id ();

CREATE TRIGGER assign_short_id
BEFORE INSERT
OR
UPDATE OF short_id, project_id ON public.organizations FOR EACH ROW
EXECUTE FUNCTION private.assign_short_id ();

CREATE TRIGGER assign_short_id
BEFORE INSERT
OR
UPDATE OF short_id, project_id ON public.candidates FOR EACH ROW
EXECUTE FUNCTION private.assign_short_id ();

CREATE TRIGGER assign_short_id
BEFORE INSERT
OR
UPDATE OF short_id, project_id ON public.factions FOR EACH ROW
EXECUTE FUNCTION private.assign_short_id ();

CREATE TRIGGER assign_short_id
BEFORE INSERT
OR
UPDATE OF short_id, project_id ON public.alliances FOR EACH ROW
EXECUTE FUNCTION private.assign_short_id ();

CREATE TRIGGER assign_short_id
BEFORE INSERT
OR
UPDATE OF short_id, project_id ON public.nominations FOR EACH ROW
EXECUTE FUNCTION private.assign_short_id ();

--------------------------------------------------------------------------------
-- Unique within the project, and the index an address is read through
--------------------------------------------------------------------------------
CREATE UNIQUE INDEX idx_elections_short_id ON public.elections (project_id, short_id);

CREATE UNIQUE INDEX idx_constituencies_short_id ON public.constituencies (project_id, short_id);

CREATE UNIQUE INDEX idx_question_categories_short_id ON public.question_categories (project_id, short_id);

CREATE UNIQUE INDEX idx_questions_short_id ON public.questions (project_id, short_id);

CREATE UNIQUE INDEX idx_organizations_short_id ON public.organizations (project_id, short_id);

CREATE UNIQUE INDEX idx_candidates_short_id ON public.candidates (project_id, short_id);

CREATE UNIQUE INDEX idx_factions_short_id ON public.factions (project_id, short_id);

CREATE UNIQUE INDEX idx_alliances_short_id ON public.alliances (project_id, short_id);

CREATE UNIQUE INDEX idx_nominations_short_id ON public.nominations (project_id, short_id);

--------------------------------------------------------------------------------
-- resolve_short_ids: the rows the short ids of an address name
--
-- Answers one row for each short id that names a row of the project the caller may read. The others are left out, so an unknown short id and one of a hidden row are told apart by no one. SECURITY INVOKER: each table's own read rule decides. An address names a few rows, and no more than the first 100 short ids are read.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolve_short_ids (p_project_id uuid, p_short_ids text[]) RETURNS TABLE (short_id text, kind text, id uuid) LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT r.short_id, 'election', r.id FROM public.elections r WHERE r.project_id = p_project_id AND r.short_id = ANY (p_short_ids[1:100])
  UNION ALL
  SELECT r.short_id, 'constituency', r.id FROM public.constituencies r WHERE r.project_id = p_project_id AND r.short_id = ANY (p_short_ids[1:100])
  UNION ALL
  SELECT r.short_id, 'question_category', r.id FROM public.question_categories r WHERE r.project_id = p_project_id AND r.short_id = ANY (p_short_ids[1:100])
  UNION ALL
  SELECT r.short_id, 'question', r.id FROM public.questions r WHERE r.project_id = p_project_id AND r.short_id = ANY (p_short_ids[1:100])
  UNION ALL
  SELECT r.short_id, 'organization', r.id FROM public.organizations r WHERE r.project_id = p_project_id AND r.short_id = ANY (p_short_ids[1:100])
  UNION ALL
  SELECT r.short_id, 'candidate', r.id FROM public.candidates r WHERE r.project_id = p_project_id AND r.short_id = ANY (p_short_ids[1:100])
  UNION ALL
  SELECT r.short_id, 'faction', r.id FROM public.factions r WHERE r.project_id = p_project_id AND r.short_id = ANY (p_short_ids[1:100])
  UNION ALL
  SELECT r.short_id, 'alliance', r.id FROM public.alliances r WHERE r.project_id = p_project_id AND r.short_id = ANY (p_short_ids[1:100])
  UNION ALL
  SELECT r.short_id, 'nomination', r.id FROM public.nominations r WHERE r.project_id = p_project_id AND r.short_id = ANY (p_short_ids[1:100]);
$$;

REVOKE
EXECUTE ON FUNCTION public.resolve_short_ids (uuid, text[])
FROM
  PUBLIC;

GRANT
EXECUTE ON FUNCTION public.resolve_short_ids (uuid, text[]) TO anon,
authenticated,
service_role;

--------------------------------------------------------------------------------
-- _bulk_upsert_record: as it was, with short_id among the columns it skips
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._bulk_upsert_record (
  p_table_name text,
  p_item jsonb,
  p_project_id uuid
) RETURNS boolean LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  -- Relationship mappings: json_key -> (fk_column, target_table)
  rel_fk_col text;
  rel_target text;
  relationships jsonb;

  -- Column building
  col_names text[] := ARRAY['project_id'];
  col_values text[] := ARRAY[quote_literal(p_project_id)];
  update_parts text[] := ARRAY[]::text[];
  item_key text;
  item_value jsonb;
  resolved_uuid uuid;
  ext_id text;

  -- Result tracking
  sql_text text;
  was_inserted boolean;

  -- Columns to skip (managed by DB, not by import)
  skip_columns text[] := ARRAY[
    'id', 'created_at', 'updated_at', 'project_id', 'entity_type', 'short_id'
  ];
BEGIN
  -- Define relationship mappings per table
  relationships := '{}'::jsonb;
  CASE p_table_name
    -- `candidates` has no arm: a candidate's organization is stated by its nomination, not by a column. An empty arm would behave the same as the missing one (the ELSE supplies '{}'). `RELATIONSHIP_REFS` in packages/dev-seed/src/template/permittedKeys.ts transcribes this block, and a parity test in that package reads this SQL from disk, so the two must change together.
    WHEN 'factions' THEN
      relationships := '{"organization": {"fk": "organization_id", "table": "organizations"}}'::jsonb;
    WHEN 'nominations' THEN
      relationships := '{
        "candidate": {"fk": "candidate_id", "table": "candidates"},
        "organization": {"fk": "organization_id", "table": "organizations"},
        "faction": {"fk": "faction_id", "table": "factions"},
        "alliance": {"fk": "alliance_id", "table": "alliances"},
        "election": {"fk": "election_id", "table": "elections"},
        "constituency": {"fk": "constituency_id", "table": "constituencies"},
        "parent_nomination": {"fk": "parent_nomination_id", "table": "nominations"}
      }'::jsonb;
    WHEN 'questions' THEN
      relationships := '{
        "category": {"fk": "category_id", "table": "question_categories"}
      }'::jsonb;
    WHEN 'constituencies' THEN
      relationships := '{"parent": {"fk": "parent_id", "table": "constituencies"}}'::jsonb;
    ELSE
      relationships := '{}'::jsonb;
  END CASE;

  -- Extract external_id (required for import)
  ext_id := p_item ->> 'external_id';
  IF ext_id IS NULL THEN
    RAISE EXCEPTION 'external_id is required for bulk import (table: %)', p_table_name;
  END IF;

  -- Build column-value pairs from the item JSON
  FOR item_key, item_value IN SELECT * FROM jsonb_each(p_item)
  LOOP
    -- Skip project_id (already added) and managed columns. `entity_type` is a generated column on `nominations`, where it is skipped, and a filter list on `question_categories` and `questions`, where it is carried and validate_entity_type_list() checks it. `DENIED_BY_TABLE` in packages/dev-seed/src/template/permittedKeys.ts mirrors this condition, and a parity test in that package reads `skip_columns` from this file, so the two change together.
    IF item_key = ANY(skip_columns)
       AND NOT (item_key = 'entity_type' AND p_table_name IN ('question_categories', 'questions')) THEN
      CONTINUE;
    END IF;

    -- Check if this key is a relationship reference
    IF relationships ? item_key THEN
      rel_fk_col := relationships -> item_key ->> 'fk';
      rel_target := relationships -> item_key ->> 'table';

      -- Resolve the external reference to a UUID
      resolved_uuid := public.resolve_external_ref(item_value, rel_target, p_project_id);

      col_names := array_append(col_names, rel_fk_col);
      IF resolved_uuid IS NULL THEN
        col_values := array_append(col_values, 'NULL');
      ELSE
        col_values := array_append(col_values, quote_literal(resolved_uuid));
      END IF;
      update_parts := array_append(update_parts,
        rel_fk_col || ' = ' || COALESCE(quote_literal(resolved_uuid), 'NULL'));
    ELSE
      -- Regular column: pass as JSONB value
      col_names := array_append(col_names, quote_ident(item_key));

      -- Convert JSONB value to appropriate SQL literal
      IF item_value IS NULL OR item_value = 'null'::jsonb THEN
        col_values := array_append(col_values, 'NULL');
        update_parts := array_append(update_parts, quote_ident(item_key) || ' = NULL');
      ELSIF jsonb_typeof(item_value) = 'string' THEN
        col_values := array_append(col_values, quote_literal(item_value #>> '{}'));
        update_parts := array_append(update_parts,
          quote_ident(item_key) || ' = ' || quote_literal(item_value #>> '{}'));
      ELSIF jsonb_typeof(item_value) IN ('object', 'array') THEN
        col_values := array_append(col_values, quote_literal(item_value::text) || '::jsonb');
        update_parts := array_append(update_parts,
          quote_ident(item_key) || ' = ' || quote_literal(item_value::text) || '::jsonb');
      ELSE
        -- number, boolean
        col_values := array_append(col_values, item_value::text);
        update_parts := array_append(update_parts,
          quote_ident(item_key) || ' = ' || item_value::text);
      END IF;
    END IF;
  END LOOP;

  -- Build and execute the upsert.
  -- ON CONFLICT targets the partial unique index on (project_id, external_id) WHERE external_id IS NOT NULL.
  sql_text := format(
    'INSERT INTO public.%I (%s) VALUES (%s) ON CONFLICT (project_id, external_id) WHERE external_id IS NOT NULL DO UPDATE SET %s RETURNING (xmax = 0) AS inserted',
    p_table_name,
    array_to_string(col_names, ', '),
    array_to_string(col_values, ', '),
    array_to_string(update_parts, ', ')
  );

  EXECUTE sql_text INTO was_inserted;

  RETURN was_inserted;
END;
$$;

--------------------------------------------------------------------------------
-- get_nominations: as it was, with the columns short_id and entity_short_id. Dropped first, because a function's answer cannot get another column in place.
--------------------------------------------------------------------------------
DROP FUNCTION public.get_nominations (uuid, uuid, uuid, boolean, integer);

CREATE OR REPLACE FUNCTION public.get_nominations (
  p_project_id uuid,
  p_election_id uuid DEFAULT NULL,
  p_constituency_id uuid DEFAULT NULL,
  p_include_unconfirmed boolean DEFAULT false,
  p_election_round integer DEFAULT NULL
) RETURNS TABLE (
  id uuid,
  name jsonb,
  short_name jsonb,
  info jsonb,
  color jsonb,
  image jsonb,
  sort_order integer,
  subtype text,
  custom_data jsonb,
  entity_type public.entity_type,
  candidate_id uuid,
  organization_id uuid,
  faction_id uuid,
  alliance_id uuid,
  election_id uuid,
  constituency_id uuid,
  election_round integer,
  election_symbol text,
  parent_nomination_id uuid,
  entity_id uuid,
  entity_name jsonb,
  entity_short_name jsonb,
  entity_info jsonb,
  entity_color jsonb,
  entity_image jsonb,
  entity_sort_order integer,
  entity_subtype text,
  entity_custom_data jsonb,
  entity_answers jsonb,
  entity_first_name text,
  entity_last_name text,
  short_id text,
  entity_short_id text
) LANGUAGE sql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
  SELECT
    n.id, n.name, n.short_name, n.info, n.color, n.image,
    n.sort_order, n.subtype, n.custom_data,
    n.entity_type,
    n.candidate_id, n.organization_id, n.faction_id, n.alliance_id,
    n.election_id, n.constituency_id, n.election_round, n.election_symbol,
    n.parent_nomination_id,
    COALESCE(n.candidate_id, n.organization_id, n.faction_id, n.alliance_id) AS entity_id,
    COALESCE(o.name, f.name, a.name) AS entity_name,
    COALESCE(c.short_name, o.short_name, f.short_name, a.short_name) AS entity_short_name,
    COALESCE(c.info, o.info, f.info, a.info) AS entity_info,
    COALESCE(c.color, o.color, f.color, a.color) AS entity_color,
    COALESCE(c.image, o.image, f.image, a.image) AS entity_image,
    COALESCE(c.sort_order, o.sort_order, f.sort_order, a.sort_order) AS entity_sort_order,
    COALESCE(c.subtype, o.subtype, f.subtype, a.subtype) AS entity_subtype,
    COALESCE(c.custom_data, o.custom_data, f.custom_data, a.custom_data) AS entity_custom_data,
    COALESCE(c.answers, o.answers) AS entity_answers,
    c.first_name AS entity_first_name,
    c.last_name AS entity_last_name,
    n.short_id,
    COALESCE(c.short_id, o.short_id, f.short_id, a.short_id) AS entity_short_id
  FROM public.nominations n
  -- The project term belongs in the JOIN condition, not the WHERE clause. These are LEFT joins and three of the four aliases are NULL on any row, so a WHERE predicate on a right-hand table would discard every nomination whose entity is of another type. In the ON clause a non-matching entity resolves to NULL, which the trailing COALESCE filter handles.
  LEFT JOIN public.candidates c ON n.candidate_id = c.id AND c.project_id = p_project_id
  LEFT JOIN public.organizations o ON n.organization_id = o.id AND o.project_id = p_project_id
  LEFT JOIN public.factions f ON n.faction_id = f.id AND f.project_id = p_project_id
  LEFT JOIN public.alliances a ON n.alliance_id = a.id AND a.project_id = p_project_id
  -- The project predicate is an unconditional equality rather than the `IS NULL OR` shape the other filters use: there is no every-project case.
  WHERE n.project_id = p_project_id
    AND (p_election_id IS NULL OR n.election_id = p_election_id)
    AND (p_constituency_id IS NULL OR n.constituency_id = p_constituency_id)
    AND (p_include_unconfirmed OR n.confirmed)
    -- nominations.election_round is a scalar integer, so this is an equality rather than the array containment that get_questions uses against the JSONB election_rounds on questions and question categories.
    AND (p_election_round IS NULL OR n.election_round = p_election_round)
    -- SECURITY INVOKER means the LEFT JOINs run with the caller's permissions, so RLS-hidden entity rows return NULL on the entity-side columns. Drop rows where every entity-side join resolved to NULL. With the join predicates above, this filter also drops a nomination whose entity belongs to another project.
    AND COALESCE(c.id, o.id, f.id, a.id) IS NOT NULL
  ORDER BY n.sort_order NULLS LAST, n.id;
$$;

GRANT
EXECUTE ON FUNCTION public.get_nominations (uuid, uuid, uuid, boolean, integer) TO anon,
authenticated;
