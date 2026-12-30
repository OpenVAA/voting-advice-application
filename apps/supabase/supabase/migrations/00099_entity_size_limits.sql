-- The most an entity's row may store: byte limits on the names, info, custom data and answers of organizations, candidates, factions and alliances, for every writer.

--------------------------------------------------------------------------------
-- validate_entity_size: the most an organization, a candidate, a faction and an alliance may store in one row
--
-- An entity's own editor writes these columns through the API, and every voter of the constituency downloads the row, so one oversized row slows the results for all of them. The limits hold for every writer and read no role and no grant.
--
-- Limits, in bytes of the value's text form: `first_name` and `last_name` 400 each; `name`, `short_name`, `color` and `image` 4096 each; `info` and `custom_data` 65536 each; `answers` 1048576 in all and 65536 for one answer. A column is judged only when the write changes it, so a row stored before the limits can still be written elsewhere. A table that lacks a column is not judged for it.
--
-- Each refusal starts with `entity_too_large:` and names the table, the column, the answer's question where there is one, and the limit; SQLSTATE 22001. 69-entity-size.test.sql asserts each limit beside an accepted value.
--
-- SECURITY INVOKER with an empty search_path: the body reads only NEW and OLD.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_entity_size () RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_new jsonb := pg_catalog.to_jsonb(NEW);
  v_old jsonb := CASE WHEN TG_OP = 'UPDATE' THEN pg_catalog.to_jsonb(OLD) ELSE '{}'::jsonb END;
  v_column text;
  v_limit integer;
  v_question text;
BEGIN
  FOR v_column, v_limit IN
    SELECT *
    FROM (
      VALUES
        ('first_name', 400), ('last_name', 400),
        ('name', 4096), ('short_name', 4096), ('color', 4096), ('image', 4096),
        ('info', 65536), ('custom_data', 65536), ('answers', 1048576)
    ) AS limits (col, max_bytes)
  LOOP
    CONTINUE WHEN (v_new -> v_column) IS NOT DISTINCT FROM (v_old -> v_column);
    IF pg_catalog.octet_length((v_new -> v_column)::text) > v_limit THEN
      RAISE EXCEPTION 'entity_too_large: %.% is over % bytes', TG_TABLE_NAME, v_column, v_limit
        USING ERRCODE = '22001';
    END IF;
  END LOOP;

  IF pg_catalog.jsonb_typeof(v_new -> 'answers') = 'object' AND (v_new -> 'answers') IS DISTINCT FROM (v_old -> 'answers') THEN
    SELECT a.key INTO v_question
    FROM pg_catalog.jsonb_each(v_new -> 'answers') AS a
    WHERE pg_catalog.octet_length(a.value::text) > 65536
      AND a.value IS DISTINCT FROM (v_old -> 'answers' -> a.key)
    LIMIT 1;
    IF v_question IS NOT NULL THEN
      RAISE EXCEPTION 'entity_too_large: %.answers.% is over 65536 bytes', TG_TABLE_NAME, pg_catalog.left(v_question, 36)
        USING ERRCODE = '22001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Bounds what one row may store, for every writer; the function is declared in 011-validation-functions.sql.
CREATE TRIGGER validate_entity_size
BEFORE INSERT OR UPDATE ON public.organizations FOR EACH ROW
EXECUTE FUNCTION public.validate_entity_size ();

-- Bounds what one row may store, for every writer; the function is declared in 011-validation-functions.sql.
CREATE TRIGGER validate_entity_size
BEFORE INSERT OR UPDATE ON public.candidates FOR EACH ROW
EXECUTE FUNCTION public.validate_entity_size ();

-- Bounds what one row may store, for every writer; the function is declared in 011-validation-functions.sql.
CREATE TRIGGER validate_entity_size
BEFORE INSERT OR UPDATE ON public.factions FOR EACH ROW
EXECUTE FUNCTION public.validate_entity_size ();

-- Bounds what one row may store, for every writer; the function is declared in 011-validation-functions.sql.
CREATE TRIGGER validate_entity_size
BEFORE INSERT OR UPDATE ON public.alliances FOR EACH ROW
EXECUTE FUNCTION public.validate_entity_size ();
