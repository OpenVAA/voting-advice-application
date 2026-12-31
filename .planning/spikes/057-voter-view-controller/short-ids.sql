-- Spike 057: short ids, unique within a project, for the rows an address can name.
-- Not a migration: run it in a transaction against a local database to try it (see the README).

-- One counter per project, shared by every table, so an id names one row of the project whatever its kind.
CREATE TABLE public.short_id_counters (
  project_id uuid PRIMARY KEY REFERENCES public.projects (id) ON DELETE CASCADE,
  last bigint NOT NULL DEFAULT 0
);

ALTER TABLE public.short_id_counters ENABLE ROW LEVEL SECURITY;

-- The same writing as apps/frontend/src/lib/utils/shortId.ts.
CREATE FUNCTION private.short_id_encode (n bigint) RETURNS text LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  alphabet constant text := '123456789bcdfghjkmnpqrstvwxyz';
  base constant int := 29;
  vals int[] := '{}';
  rest bigint := n;
  chk int := 0;
  body text := '';
BEGIN
  IF n < 1 THEN RAISE EXCEPTION 'Not a row number: %', n; END IF;
  WHILE rest > 0 LOOP
    vals := (rest % base)::int || vals;
    rest := rest / base;
  END LOOP;
  WHILE coalesce(array_length(vals, 1), 0) < 2 LOOP vals := 0 || vals; END LOOP;
  FOR i IN 1..array_length(vals, 1) LOOP
    chk := (chk + i * vals[i]) % base;
    body := body || substr(alphabet, vals[i] + 1, 1);
  END LOOP;
  RETURN body || substr(alphabet, chk + 1, 1);
END $$;

CREATE FUNCTION private.next_short_id (p_project uuid) RETURNS text LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO public.short_id_counters AS c (project_id, last) VALUES (p_project, 1)
  ON CONFLICT (project_id) DO UPDATE SET last = c.last + 1
  RETURNING private.short_id_encode(c.last);
$$;

-- Given on insert, never changed afterwards.
CREATE FUNCTION private.assign_short_id () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.short_id := private.next_short_id(NEW.project_id);
  ELSE
    NEW.short_id := OLD.short_id;
  END IF;
  RETURN NEW;
END $$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['elections', 'constituency_groups', 'constituencies', 'question_categories', 'questions',
    'organizations', 'candidates', 'factions', 'alliances', 'nominations']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN short_id text', t);
    -- Rows that exist get theirs in the order they were made.
    EXECUTE format('UPDATE public.%1$I r SET short_id = private.next_short_id(r.project_id)
      FROM (SELECT id FROM public.%1$I ORDER BY created_at, id) o WHERE o.id = r.id', t);
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN short_id SET NOT NULL', t);
    EXECUTE format('CREATE UNIQUE INDEX %I ON public.%I (project_id, short_id)', 'idx_' || t || '_short_id', t);
    EXECUTE format('CREATE TRIGGER assign_short_id BEFORE INSERT OR UPDATE OF short_id ON public.%I
      FOR EACH ROW EXECUTE FUNCTION private.assign_short_id()', t);
  END LOOP;
END $$;

-- What a short id of a project names. A typed id is checked in the app first, so a typo never reaches this.
CREATE FUNCTION public.resolve_short_id (p_project uuid, p_short_id text) RETURNS TABLE (kind text, id uuid)
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT 'election', id FROM public.elections WHERE project_id = p_project AND short_id = p_short_id
  UNION ALL SELECT 'constituency_group', id FROM public.constituency_groups WHERE project_id = p_project AND short_id = p_short_id
  UNION ALL SELECT 'constituency', id FROM public.constituencies WHERE project_id = p_project AND short_id = p_short_id
  UNION ALL SELECT 'question_category', id FROM public.question_categories WHERE project_id = p_project AND short_id = p_short_id
  UNION ALL SELECT 'question', id FROM public.questions WHERE project_id = p_project AND short_id = p_short_id
  UNION ALL SELECT 'organization', id FROM public.organizations WHERE project_id = p_project AND short_id = p_short_id
  UNION ALL SELECT 'candidate', id FROM public.candidates WHERE project_id = p_project AND short_id = p_short_id
  UNION ALL SELECT 'faction', id FROM public.factions WHERE project_id = p_project AND short_id = p_short_id
  UNION ALL SELECT 'alliance', id FROM public.alliances WHERE project_id = p_project AND short_id = p_short_id
  UNION ALL SELECT 'nomination', id FROM public.nominations WHERE project_id = p_project AND short_id = p_short_id;
$$;

-- Every short id of a project's rows that the reader may see, for the app to write and read addresses with.
-- A shortcut of the spike: the app would rather read each row's short id with the row.
CREATE FUNCTION public.short_ids (p_project uuid) RETURNS TABLE (id uuid, short_id text)
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT id, short_id FROM public.elections WHERE project_id = p_project
  UNION ALL SELECT id, short_id FROM public.question_categories WHERE project_id = p_project
  UNION ALL SELECT id, short_id FROM public.questions WHERE project_id = p_project
  UNION ALL SELECT id, short_id FROM public.organizations WHERE project_id = p_project
  UNION ALL SELECT id, short_id FROM public.candidates WHERE project_id = p_project
  UNION ALL SELECT id, short_id FROM public.factions WHERE project_id = p_project
  UNION ALL SELECT id, short_id FROM public.alliances WHERE project_id = p_project
  UNION ALL SELECT id, short_id FROM public.nominations WHERE project_id = p_project;
$$;
