-- Short ids: what an address names a row by
--
-- The `short_id` column is declared in the CREATE TABLE body of each table an address can name a row of. This file fills it: one counter per project, shared by every such table, so that a short id names one row of its project whatever the row's kind.
--
-- A short id is the row's number in its project, written in 29 characters with a check character at the end. Three characters name the first 840 rows, four the rows up to 24 388 and five those up to 707 280. apps/frontend/src/lib/utils/shortId.ts writes and reads the same form, and refuses a mistyped one before the database is asked.
--
-- Depends on:
-- - 100-tenancy.sql (projects)
-- - 101-elections.sql, 102-entities.sql, 103-questions.sql, 104-nominations.sql (the nine tables)
-- - 302-rls.sql (the read rules resolve_short_ids follows)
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
