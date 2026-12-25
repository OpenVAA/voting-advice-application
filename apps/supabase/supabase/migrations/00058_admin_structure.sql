--------------------------------------------------------------------------------
-- The electoral structure's rules and the functions the Admin App edits it with
--
-- WHAT IT ADDS. Five constraint triggers, each asked at the end of the transaction: `validate_constituency_parent` on public.constituencies (a parent cycle, OV014; a parent of another project, 23514); `validate_election_link_removal`, `validate_constituency_link_removal` and `validate_constituency_group_removal` on the two join tables and on public.constituency_groups, and `validate_election_shape_change` on public.elections (a change that stored nominations contradict, OV015). The functions admin_save_structure_row, admin_structure_deletion, admin_delete_structure_row and admin_import_structure, for `authenticated`, and the private functions they share, private.write_content_row among them.
--
-- WHAT IT CHANGES. A signed-in user can no longer leave nominations behind by removing a link or a group or by changing an election's nomination shape. The service role and the owner are not bound by that, but no writer can close a cycle of parents. private.require_project_permission reads the project as its owner and `authenticated` may execute it, so that functions with their caller's rights ask it. admin_import_questions checks its data and versions with private.import_versions_checked, whose messages it takes.
--
-- WHAT IT LEAVES. No row is changed or checked: a rule is asked of the rows written after it.
--------------------------------------------------------------------------------
--------------------------------------------------------------------------------
-- validate_constituency_parent: a constituency is not its own ancestor
--
-- Refused with SQLSTATE OV014 when the chain of parents comes back to the row, and with 23514 when the parent is another project's. It binds every writer.
--
-- It runs at the end of the transaction, on the rows as they are then, so an import may turn a chain around in several statements. One project's checks wait for each other, so two transactions cannot close a cycle between them.
--
-- SECURITY DEFINER with an empty search_path: the chain is walked whatever the writer may read.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_constituency_parent () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('constituency_parent:' || NEW.project_id::text, 0));

  IF EXISTS (
    SELECT 1
    FROM public.constituencies c
    JOIN public.constituencies p ON p.id = c.parent_id
    WHERE c.id = NEW.id AND p.project_id <> c.project_id
  ) THEN
    RAISE EXCEPTION 'Constituency % has a parent of another project', NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  -- UNION, not UNION ALL, ends the walk in a cycle.
  IF EXISTS (
    WITH RECURSIVE chain (id, parent_id) AS (
      SELECT c.id, c.parent_id FROM public.constituencies c WHERE c.id = NEW.id
      UNION
      SELECT p.id, p.parent_id FROM public.constituencies p JOIN chain ON p.id = chain.parent_id
    )
    SELECT 1 FROM chain WHERE chain.parent_id = NEW.id
  ) THEN
    RAISE EXCEPTION 'Constituency % would be its own ancestor', NEW.id
      USING ERRCODE = 'OV014';
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER validate_constituency_parent
AFTER INSERT OR UPDATE OF parent_id ON public.constituencies
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.parent_id IS NOT NULL)
EXECUTE FUNCTION public.validate_constituency_parent ();

--------------------------------------------------------------------------------
-- structure_change_refused: refuse a change that stored nominations contradict
--
-- SQLSTATE OV015, with DETAIL `{"total": N, "ids": [<up to 50 nomination ids>]}`. The ids alone: a reader of the error looks the nominations up under its own row-level security. Nothing is raised for an empty or NULL list.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.structure_change_refused (p_nomination_ids uuid[]) RETURNS void LANGUAGE plpgsql IMMUTABLE
SET
  search_path = '' AS $$
BEGIN
  IF cardinality(COALESCE(p_nomination_ids, '{}'::uuid[])) > 0 THEN
    RAISE EXCEPTION 'The change contradicts stored nominations'
      USING ERRCODE = 'OV015',
        DETAIL = jsonb_build_object('total', cardinality(p_nomination_ids), 'ids', to_jsonb(p_nomination_ids[1:50]))::text;
  END IF;
END;
$$;

--------------------------------------------------------------------------------
-- validate_nominations_held: a stored nomination keeps its constituency in its election
--
-- After a link between an election and a constituency group, or a group and a constituency, or a whole group is removed, every nomination it concerns must still have its constituency held by a group linked to its election, as validate_nomination asks of a new one. A refusal is OV015.
--
-- The triggers fire for a signed-in user's own statement: the service role and the owner may leave nominations behind, as seeds and tests do. A group's links go by cascade, whose statements run as the owner, so the group's own trigger asks about the whole project.
--
-- It runs at the end of the transaction, so a set of links may be replaced by several statements.
--
-- SECURITY DEFINER with an empty search_path: a nomination counts whether or not the writer may read it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_nominations_held () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_removed jsonb := to_jsonb(OLD);
  v_election_id uuid := v_removed ->> 'election_id';
  v_constituency_id uuid := v_removed ->> 'constituency_id';
  v_project_id uuid := v_removed ->> 'project_id';
BEGIN
  PERFORM private.structure_change_refused(ARRAY(
    SELECT n.id
    FROM public.nominations n
    WHERE (n.election_id = v_election_id OR n.constituency_id = v_constituency_id OR n.project_id = v_project_id)
      AND NOT EXISTS (
        SELECT 1
        FROM public.election_constituency_groups ecg
        JOIN public.constituency_group_constituencies cgc ON cgc.constituency_group_id = ecg.constituency_group_id
        WHERE ecg.election_id = n.election_id AND cgc.constituency_id = n.constituency_id
      )
    ORDER BY n.id
  ));
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER validate_election_link_removal
AFTER DELETE ON public.election_constituency_groups
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (CURRENT_USER = 'authenticated')
EXECUTE FUNCTION public.validate_nominations_held ();

CREATE CONSTRAINT TRIGGER validate_constituency_link_removal
AFTER DELETE ON public.constituency_group_constituencies
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (CURRENT_USER = 'authenticated')
EXECUTE FUNCTION public.validate_nominations_held ();

CREATE CONSTRAINT TRIGGER validate_constituency_group_removal
AFTER DELETE ON public.constituency_groups
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (CURRENT_USER = 'authenticated')
EXECUTE FUNCTION public.validate_nominations_held ();

--------------------------------------------------------------------------------
-- validate_election_shape_change: an election's stored nominations fit its nomination shape
--
-- After a signed-in user changes an election's shape, every nomination of it must be one `nomination_shape_rule` admits, and a candidate's must have or request a parent where the shape requires one. A refusal is OV015. The service role and the owner are not bound, as validate_nominations_held says.
--
-- SECURITY DEFINER with an empty search_path, as validate_nominations_held is.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_election_shape_change () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.structure_change_refused(ARRAY(
    SELECT n.id
    FROM public.nominations n
    JOIN public.elections e ON e.id = n.election_id
    CROSS JOIN LATERAL (SELECT public.nomination_shape_rule(e.nomination_shape, n.entity_type) AS admission) r
    WHERE e.id = NEW.id
      AND CASE r.admission
        WHEN 'admitted' THEN false
        WHEN 'parent_required' THEN n.parent_nomination_id IS NULL AND NOT public.nomination_requests_parent(n.custom_data)
        ELSE true
      END
    ORDER BY n.id
  ));
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER validate_election_shape_change
AFTER UPDATE OF nomination_shape ON public.elections
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (
  CURRENT_USER = 'authenticated'
  AND OLD.nomination_shape IS DISTINCT FROM NEW.nomination_shape
)
EXECUTE FUNCTION public.validate_election_shape_change ();

-- Trigger functions are no RPCs: a trigger fires whatever EXECUTE its function carries.
REVOKE
EXECUTE ON FUNCTION public.validate_constituency_parent (),
public.validate_nominations_held (),
public.validate_election_shape_change (),
private.structure_change_refused (uuid[])
FROM
  PUBLIC,
  anon,
  authenticated;

--------------------------------------------------------------------------------
-- require_project_permission: refuse a caller without a permission on a project, before saying whether the project exists
--
-- The gate of the functions that act on one named project. The caller must hold p_permission on the project, or on the project's account when p_on_account is true; any other caller is refused with 42501. Authority is asked before existence: a project that does not exist is reported, with P0002, only to a caller who holds the permission at global scope, and refused with the same 42501 and message to everyone else, so no caller learns which project ids exist.
--
-- p_function is the calling function's name, which begins each message. A NULL project id is a project that does not exist; a caller that takes one apart refuses it first.
--
-- SECURITY DEFINER, with EXECUTE for `authenticated`, so that the functions that run with their caller's rights can ask it too: it reads the project's account, which its caller may not. It answers for nobody but the caller, whose grants user_can reads.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.require_project_permission (
  p_function text,
  p_project_id uuid,
  p_permission public.grant_permission,
  p_on_account boolean DEFAULT false
) RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_account_id uuid := private.project_account_id(p_project_id);
  v_allowed boolean;
BEGIN
  -- Only a global grant reaches a project id that names no project.
  IF v_account_id IS NULL THEN
    v_allowed := public.user_can('global', NULL, p_permission);
  ELSIF p_on_account THEN
    v_allowed := public.user_can('account', v_account_id, p_permission);
  ELSE
    v_allowed := public.user_can('project', p_project_id, p_permission);
  END IF;

  IF v_allowed IS NOT TRUE THEN
    RAISE EXCEPTION '%: the caller does not hold % on the project%',
      p_function, p_permission, CASE WHEN p_on_account THEN '''s account' ELSE '' END
      USING ERRCODE = '42501';
  END IF;

  IF v_account_id IS NULL THEN
    RAISE EXCEPTION '%: the project does not exist', p_function
      USING ERRCODE = 'P0002';
  END IF;
END;
$$;

GRANT
EXECUTE ON FUNCTION private.require_project_permission (text, uuid, public.grant_permission, boolean) TO authenticated;

--------------------------------------------------------------------------------
-- settle_structure: ask the rules above now rather than at the end of the transaction
--
-- An RPC calls it last, so a refusal is the call's own error, and the constraints are deferred again for whatever follows in the same transaction.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.settle_structure () RETURNS void LANGUAGE plpgsql
SET
  search_path = '' AS $$
BEGIN
  SET CONSTRAINTS public.validate_constituency_parent, public.validate_election_link_removal, public.validate_constituency_link_removal, public.validate_constituency_group_removal, public.validate_election_shape_change IMMEDIATE;
  SET CONSTRAINTS public.validate_constituency_parent, public.validate_election_link_removal, public.validate_constituency_link_removal, public.validate_constituency_group_removal, public.validate_election_shape_change DEFERRED;
END;
$$;

--------------------------------------------------------------------------------
-- require_structure_editing: refuse a caller who may not edit the project's structure, or a collection that is no part of it
--
-- 42501 without `project.edit_structure` on the project, 22023 for a collection other than elections, constituency_groups and constituencies.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.require_structure_editing (p_project_id uuid, p_collection text) RETURNS void LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_project_permission('require_structure_editing', p_project_id, 'project.edit_structure');
  IF p_collection IS NULL OR p_collection NOT IN ('elections', 'constituency_groups', 'constituencies') THEN
    RAISE EXCEPTION 'No collection of the structure: %', p_collection USING ERRCODE = '22023';
  END IF;
END;
$$;

--------------------------------------------------------------------------------
-- write_content_row: create or save one row of a content table, over the version it was read with
--
-- p_values holds column values by column name, each one of p_allowed. p_id is NULL for a new row, which takes the defaults of the columns left out; a stored row keeps their values, and p_expected_version is the `updated_at` it was read with.
--
-- Returns the row as it is stored now. Refusals: 22023 for a column outside p_allowed, an image of another shape or a missing version; P0002 for a row the project does not have; OV007 for one written since it was read.
--
-- It checks no permission: its caller does, and p_collection is a table name its caller has checked. SECURITY INVOKER, so a caller that runs with the signed-in user's rights meets the row-level security.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.write_content_row (
  p_project_id uuid,
  p_collection text,
  p_id uuid,
  p_values jsonb,
  p_expected_version timestamptz,
  p_allowed text[]
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_values jsonb := p_values;
  v_names text;
  v_row jsonb;
BEGIN
  IF p_values - p_allowed <> '{}'::jsonb THEN
    RAISE EXCEPTION 'A value names a column that is not set here: %', (SELECT string_agg(k.key, ', ') FROM jsonb_object_keys(p_values - p_allowed) AS k(key))
      USING ERRCODE = '22023';
  END IF;
  IF p_id IS NOT NULL AND p_expected_version IS NULL THEN
    RAISE EXCEPTION 'The version of the row is required' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(p_values -> 'image') = 'object' THEN
    PERFORM public.validate_image(p_values -> 'image');
  END IF;

  IF p_id IS NULL THEN
    v_values := v_values || jsonb_build_object('project_id', p_project_id);
    SELECT string_agg(quote_ident(k.key), ', ') INTO v_names FROM jsonb_object_keys(v_values) AS k(key);
    EXECUTE format(
      'INSERT INTO public.%1$I AS r (%2$s) SELECT %2$s FROM jsonb_populate_record(NULL::public.%1$I, $1) RETURNING to_jsonb(r)',
      p_collection, v_names
    ) INTO v_row USING v_values;
  ELSE
    -- Naming the version makes enforce_row_version compare it and set_updated_at replace it.
    v_values := v_values || jsonb_build_object('updated_at', p_expected_version);
    SELECT string_agg(format('%1$I = v.%1$I', k.key), ', ') INTO v_names FROM jsonb_object_keys(v_values) AS k(key);
    EXECUTE format(
      'UPDATE public.%1$I r SET %2$s FROM jsonb_populate_record(NULL::public.%1$I, $1) v WHERE r.id = $2 AND r.project_id = $3 RETURNING to_jsonb(r)',
      p_collection, v_names
    ) INTO v_row USING v_values, p_id, p_project_id;
  END IF;
  IF v_row IS NULL THEN
    RAISE EXCEPTION 'No such row in the project' USING ERRCODE = 'P0002';
  END IF;
  RETURN v_row;
END;
$$;

--------------------------------------------------------------------------------
-- admin_save_structure_row: create or save one election, constituency group or constituency with its links
--
-- p_values holds column values by column name; a column left out keeps its value, or takes its default in a new row. Two names are links, written to the join tables as the row's whole set: `constituency_group_ids` of an election and `constituency_ids` of a constituency group, each an array of uuids or NULL for none.
--
-- p_id is NULL for a new row. For a stored one p_expected_version is the `updated_at` it was read with.
--
-- Returns `{"id", "updated_at"}`. A save of links alone gives the row a new version too.
--
-- Refusals: 42501 without `project.edit_structure`; 22023 for a collection or a column the function does not take, or a missing version; P0002 for a row the project does not have; OV007 for a row written since it was read; 23514 for a link to a row of another project; OV014 and OV015 as the rules above say.
--
-- Invoker rights: row-level security gates every read and write besides the explicit check.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_save_structure_row (
  p_project_id uuid,
  p_collection text,
  p_id uuid,
  p_values jsonb,
  p_expected_version timestamptz DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_link_key text := CASE p_collection WHEN 'elections' THEN 'constituency_group_ids' WHEN 'constituency_groups' THEN 'constituency_ids' END;
  v_link_table text := CASE p_collection WHEN 'elections' THEN 'election_constituency_groups' WHEN 'constituency_groups' THEN 'constituency_group_constituencies' END;
  v_owner_column text := CASE p_collection WHEN 'elections' THEN 'election_id' ELSE 'constituency_group_id' END;
  v_target_column text := CASE p_collection WHEN 'elections' THEN 'constituency_group_id' ELSE 'constituency_id' END;
  v_target_table text := CASE p_collection WHEN 'elections' THEN 'constituency_groups' ELSE 'constituencies' END;
  v_allowed text[] := ARRAY['name', 'short_name', 'info', 'color', 'image', 'sort_order', 'subtype', 'custom_data', 'external_id']
    || CASE p_collection
      WHEN 'elections' THEN ARRAY['election_date', 'election_start_date', 'nomination_shape', 'multiple_rounds', 'current_round']
      WHEN 'constituencies' THEN ARRAY['keywords', 'parent_id']
      ELSE '{}'::text[]
    END;
  v_row jsonb;
  v_id uuid;
  v_links uuid[];
  v_found integer;
BEGIN
  PERFORM private.require_structure_editing(p_project_id, p_collection);
  IF p_values IS NULL OR jsonb_typeof(p_values) <> 'object' THEN
    RAISE EXCEPTION 'admin_save_structure_row: the values must be a JSON object' USING ERRCODE = '22023';
  END IF;
  v_row := private.write_content_row(
    p_project_id, p_collection, p_id,
    CASE WHEN v_link_key IS NULL THEN p_values ELSE p_values - v_link_key END,
    p_expected_version, v_allowed);
  v_id := (v_row ->> 'id')::uuid;

  IF v_link_key IS NOT NULL AND p_values ? v_link_key THEN
    IF jsonb_typeof(p_values -> v_link_key) NOT IN ('array', 'null') THEN
      RAISE EXCEPTION 'admin_save_structure_row: % must be an array of ids', v_link_key USING ERRCODE = '22023';
    END IF;
    v_links := ARRAY(
      SELECT DISTINCT l.value::uuid
      FROM jsonb_array_elements_text(CASE jsonb_typeof(p_values -> v_link_key) WHEN 'array' THEN p_values -> v_link_key ELSE '[]'::jsonb END) AS l(value)
    );
    EXECUTE format('SELECT count(*) FROM public.%I WHERE id = ANY($1) AND project_id = $2', v_target_table)
      INTO v_found USING v_links, p_project_id;
    IF v_found <> cardinality(v_links) THEN
      RAISE EXCEPTION 'admin_save_structure_row: % names a row the project does not have', v_link_key
        USING ERRCODE = 'check_violation';
    END IF;
    EXECUTE format('DELETE FROM public.%I WHERE %I = $1 AND %I <> ALL($2)', v_link_table, v_owner_column, v_target_column)
      USING v_id, v_links;
    EXECUTE format('INSERT INTO public.%I (%I, %I) SELECT $1, unnest($2) ON CONFLICT DO NOTHING', v_link_table, v_owner_column, v_target_column)
      USING v_id, v_links;
  END IF;

  PERFORM private.settle_structure();
  RETURN jsonb_build_object('id', v_id, 'updated_at', v_row -> 'updated_at');
END;
$$;

--------------------------------------------------------------------------------
-- admin_structure_deletion: what deleting an election, a constituency group or a constituency does
--
-- Returns the counts, each 0 where it does not apply:
-- - `nominations`: the nominations of the election or the constituency, which go with it.
-- - `links`: the constituency groups an election is held in, the elections a group is linked to, or the groups a constituency is in. The link goes, the row stays.
-- - `constituencies`: the constituencies of a group, whose link goes, or the ones nested in a constituency, which are left without a parent.
-- - `scopes`: the questions and question categories that apply to the row among others, and are left applying to the others.
-- - `stranded_nominations`: the nominations a group's removal would leave without their constituency.
-- - `sole_scopes`: the questions and question categories that apply to the row alone.
-- A row with a stranded nomination or a sole scope is not deleted: the first would be invalid, and an emptied scope would mean everywhere.
--
-- Refusals: 42501 and 22023 as require_structure_editing says, P0002 for a row the project does not have.
--
-- Invoker rights, as admin_save_structure_row has.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_structure_deletion (p_project_id uuid, p_collection text, p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_exists boolean;
  v_nominations integer := 0;
  v_links integer := 0;
  v_constituencies integer := 0;
  v_scopes integer := 0;
  v_stranded integer := 0;
  v_sole integer := 0;
BEGIN
  PERFORM private.require_structure_editing(p_project_id, p_collection);
  EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I WHERE id = $1 AND project_id = $2)', p_collection)
    INTO v_exists USING p_id, p_project_id;
  IF NOT v_exists THEN
    RAISE EXCEPTION 'admin_structure_deletion: no such row in the project' USING ERRCODE = 'P0002';
  END IF;

  CASE p_collection
    WHEN 'elections' THEN
      SELECT count(*) INTO v_nominations FROM public.nominations n WHERE n.election_id = p_id;
      SELECT count(*) INTO v_links FROM public.election_constituency_groups l WHERE l.election_id = p_id;
    WHEN 'constituency_groups' THEN
      SELECT count(*) INTO v_links FROM public.election_constituency_groups l WHERE l.constituency_group_id = p_id;
      SELECT count(*) INTO v_constituencies FROM public.constituency_group_constituencies l WHERE l.constituency_group_id = p_id;
      SELECT count(*) INTO v_stranded
      FROM public.nominations n
      WHERE n.project_id = p_project_id
        AND NOT EXISTS (
          SELECT 1
          FROM public.election_constituency_groups ecg
          JOIN public.constituency_group_constituencies cgc ON cgc.constituency_group_id = ecg.constituency_group_id
          WHERE ecg.election_id = n.election_id
            AND cgc.constituency_id = n.constituency_id
            AND ecg.constituency_group_id <> p_id
        );
    ELSE
      SELECT count(*) INTO v_nominations FROM public.nominations n WHERE n.constituency_id = p_id;
      SELECT count(*) INTO v_links FROM public.constituency_group_constituencies l WHERE l.constituency_id = p_id;
      SELECT count(*) INTO v_constituencies FROM public.constituencies c WHERE c.parent_id = p_id;
  END CASE;

  IF p_collection <> 'constituency_groups' THEN
    SELECT count(*) FILTER (WHERE jsonb_array_length(s.ids) > 1), count(*) FILTER (WHERE jsonb_array_length(s.ids) = 1)
    INTO v_scopes, v_sole
    FROM (
      SELECT CASE p_collection WHEN 'elections' THEN q.election_ids ELSE q.constituency_ids END AS ids
      FROM public.questions q
      WHERE q.project_id = p_project_id
      UNION ALL
      SELECT CASE p_collection WHEN 'elections' THEN qc.election_ids ELSE qc.constituency_ids END
      FROM public.question_categories qc
      WHERE qc.project_id = p_project_id
    ) s
    WHERE s.ids @> to_jsonb(p_id::text);
  END IF;

  RETURN jsonb_build_object(
    'nominations', v_nominations,
    'links', v_links,
    'constituencies', v_constituencies,
    'scopes', v_scopes,
    'stranded_nominations', v_stranded,
    'sole_scopes', v_sole
  );
END;
$$;

--------------------------------------------------------------------------------
-- admin_delete_structure_row: delete an election, a constituency group or a constituency, if it still does what the caller was shown
--
-- p_expected is what admin_structure_deletion answered. When it answers anything else now, the delete is refused with OV007. A row with a stranded nomination or a sole scope is refused with 23503. The row's id is taken out of the scopes of the questions and question categories that also apply elsewhere; what the foreign keys cascade to goes with the row.
--
-- Other refusals: 42501, 22023 and P0002 as admin_structure_deletion gives them, and 42501 when a scope cannot be written.
--
-- Invoker rights, as admin_save_structure_row has.
--------------------------------------------------------------------------------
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
    FOREACH v_table IN ARRAY ARRAY['questions', 'question_categories']
    LOOP
      EXECUTE format('UPDATE public.%1$I SET %2$I = %2$I - $1 WHERE project_id = $2 AND %2$I @> to_jsonb($1)', v_table, v_column)
        USING p_id::text, p_project_id;
      GET DIAGNOSTICS v_written = ROW_COUNT;
      v_scopes := v_scopes + v_written;
    END LOOP;
    IF v_scopes <> (v_now ->> 'scopes')::integer THEN
      RAISE EXCEPTION 'admin_delete_structure_row: a question or category could not be written' USING ERRCODE = '42501';
    END IF;
  END IF;

  EXECUTE format('DELETE FROM public.%I WHERE id = $1 AND project_id = $2', p_collection) USING p_id, p_project_id;
  PERFORM private.settle_structure();
END;
$$;

--------------------------------------------------------------------------------
-- import_versions_checked: refuse an import whose rows are not the ones it was planned on
--
-- p_kinds maps each collection the import may hold to the kind its versions name. p_data is an object of those collections, each an array of items with a non-empty text `external_id`. p_versions is `[{"kind", "external_id", "updated_at": "<timestamptz>" | null}, …]`: the version of each row the import read, null for one it creates; every item needs an entry.
--
-- 22023 when either argument has another shape or an item has no entry. The project's rows of the given collections are then locked in id order, and OV007 is raised when an entry's version is not the stored one, names a row the project lacks, or is null for a row it has. The locks last until the end of the transaction, so the import writes the rows it was planned on or nothing.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.import_versions_checked (
  p_project_id uuid,
  p_data jsonb,
  p_versions jsonb,
  p_kinds jsonb
) RETURNS void LANGUAGE plpgsql VOLATILE
SET
  search_path = '' AS $$
DECLARE
  v_collection text;
  v_kind text;
  v_changed text;
BEGIN
  IF jsonb_typeof(p_data) IS DISTINCT FROM 'object' OR jsonb_typeof(p_versions) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'The import must be an object of collections and an array of versions' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_each(p_data) AS c(key, value) WHERE NOT p_kinds ? c.key OR jsonb_typeof(c.value) <> 'array'
  ) THEN
    RAISE EXCEPTION 'The import holds something other than arrays of its collections' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_each(p_data) AS c(key, value)
    CROSS JOIN jsonb_array_elements(c.value) AS i(value)
    WHERE jsonb_typeof(i.value) <> 'object'
      OR jsonb_typeof(i.value -> 'external_id') IS DISTINCT FROM 'string'
      OR i.value ->> 'external_id' = ''
  ) THEN
    RAISE EXCEPTION 'Each item of an import must be an object with a text external_id' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_versions) AS e(value)
    WHERE jsonb_typeof(e.value) <> 'object'
      OR NOT EXISTS (SELECT 1 FROM jsonb_each_text(p_kinds) AS k(key, value) WHERE k.value = e.value ->> 'kind')
      OR jsonb_typeof(e.value -> 'external_id') IS DISTINCT FROM 'string'
      OR COALESCE(jsonb_typeof(e.value -> 'updated_at'), 'absent') NOT IN ('string', 'null')
      OR NOT pg_catalog.pg_input_is_valid(COALESCE(e.value ->> 'updated_at', 'epoch'), 'timestamptz')
  ) THEN
    RAISE EXCEPTION 'Each version of an import must be {"kind", "external_id", "updated_at"}' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_each(p_data) AS c(key, value)
    CROSS JOIN jsonb_array_elements(c.value) AS i(value)
    WHERE NOT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(p_versions) AS e(value)
      WHERE e.value ->> 'kind' = p_kinds ->> c.key AND e.value ->> 'external_id' = i.value ->> 'external_id'
    )
  ) THEN
    RAISE EXCEPTION 'Each item of an import must have a version' USING ERRCODE = '22023';
  END IF;

  FOR v_collection, v_kind IN SELECT k.key, k.value FROM jsonb_each_text(p_kinds) AS k(key, value) ORDER BY k.key
  LOOP
    EXECUTE format('SELECT 1 FROM public.%I WHERE project_id = $1 ORDER BY id FOR UPDATE', v_collection) USING p_project_id;
    EXECUTE format(
      'SELECT e.value ->> ''external_id''
       FROM jsonb_array_elements($1) AS e(value)
       LEFT JOIN public.%I r ON r.project_id = $2 AND r.external_id = e.value ->> ''external_id''
       WHERE e.value ->> ''kind'' = $3 AND r.updated_at IS DISTINCT FROM (e.value ->> ''updated_at'')::timestamptz
       LIMIT 1',
      v_collection
    ) INTO v_changed USING p_versions, p_project_id, v_kind;
    IF v_changed IS NOT NULL THEN
      RAISE EXCEPTION 'The % % changed since the preview', v_kind, v_changed USING ERRCODE = 'OV007';
    END IF;
  END LOOP;
END;
$$;

--------------------------------------------------------------------------------
-- admin_import_questions: write an import of a project's categories and questions in one version-checked call, for a caller who edits the project's questions
--
-- p_data is `{"question_categories": [<item>, …], "questions": [<item>, …]}`, either key optional: bulk_import items without a project. Each item names its row by `external_id`; a reference is `{"external_id": "<text>"}` (a question's `category`) or a JSON array of them (`elections`, `constituencies`), and a JSON null in place of such an array writes `[]`, meaning all. An item for a row the project has carries only the keys it changes, a JSON null clearing one; any other item creates a row.
--
-- p_versions is `[{"kind": "category" | "question", "external_id": "<text>", "updated_at": "<timestamptz>" | null}, …]`: the version of each row the import read, or null for an external id the import creates. Every item must be named by an entry of its kind.
--
-- Refusals, every one raised before the first write, so a refused call changes nothing:
-- - 42501 when the caller does not hold `project.edit_questions` on p_project_id.
-- - 22023 when p_data is not an object, holds a collection other than question_categories and questions or one that is not an array, or an item that is not an object with a non-empty text `external_id`; when an item names `project_id`, `id`, `image`, `created_at`, `updated_at`, `category_id`, `election_ids` or `constituency_ids`; when a reference is not `{"external_id": "<text>"}` or a list of references is not an array; when p_versions is not an array of entries of the shape above with a valid timestamp; and when an item has no entry.
-- - OV007 (`<kind> <external_id> changed since the preview`) when an entry's version differs from the stored row's, names a row the project lacks, or is null for a row the project has. The import was planned on a stale view; the caller reads again.
--
-- The project's categories and then its questions are locked, in id order, before the versions are compared, so the rows the import was planned on stay as they are until the call ends; a commit therefore writes the merge of the rows as they stand, or nothing.
--
-- Every item is written with `project_id` = p_project_id, so a reference resolves inside the project alone. An item for a stored question is completed with the stored `type`, category, `choices` and `custom_data` for each of them it leaves out, because bulk_import's upsert checks the proposed row as an insert before it updates; the values written are the stored ones, so the row's other columns keep their values. Then the data goes to bulk_import in the same transaction, and its result is returned: `{"questions": {"created", "updated"}, "question_categories": {"created", "updated"}}`. A write bulk_import or a trigger refuses -- a missing choice list, an answer the change breaks (OV012) -- aborts the whole call.
--
-- Invoker rights: the row-level security policies, which admit `project.edit_questions`, gate every read and write as well as the explicit check. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_import_questions (p_project_id uuid, p_data jsonb, p_versions jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_item jsonb;
  v_question record;
  v_categories jsonb := '[]'::jsonb;
  v_questions jsonb := '[]'::jsonb;
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_questions'), false) THEN
    RAISE EXCEPTION 'admin_import_questions: not allowed' USING ERRCODE = '42501';
  END IF;

  PERFORM private.import_versions_checked(p_project_id, p_data, p_versions, '{"question_categories": "category", "questions": "question"}'::jsonb);
  IF EXISTS (
    SELECT 1
    FROM jsonb_each(p_data) AS c(key, value)
    CROSS JOIN jsonb_array_elements(c.value) AS i(value)
    CROSS JOIN jsonb_object_keys(i.value) AS k(key)
    WHERE k.key IN ('project_id', 'id', 'image', 'created_at', 'updated_at', 'category_id', 'election_ids', 'constituency_ids')
  ) THEN
    RAISE EXCEPTION 'admin_import_questions: an item names a key the import does not take' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(COALESCE(p_data -> 'questions', '[]'::jsonb)) AS i(value)
    WHERE i.value ? 'category'
      AND NOT (
        jsonb_typeof(i.value -> 'category') = 'object'
        AND jsonb_typeof(i.value -> 'category' -> 'external_id') IS NOT DISTINCT FROM 'string'
        AND (SELECT count(*) FROM jsonb_object_keys(i.value -> 'category')) = 1
      )
  ) THEN
    RAISE EXCEPTION 'admin_import_questions: a category must be referenced as {"external_id"}' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_each(p_data) AS c(key, value)
    CROSS JOIN jsonb_array_elements(c.value) AS i(value)
    CROSS JOIN unnest(ARRAY['elections', 'constituencies']) AS s(key)
    WHERE i.value ? s.key
      AND jsonb_typeof(i.value -> s.key) NOT IN ('array', 'null')
  ) OR EXISTS (
    SELECT 1
    FROM jsonb_each(p_data) AS c(key, value)
    CROSS JOIN jsonb_array_elements(c.value) AS i(value)
    CROSS JOIN unnest(ARRAY['elections', 'constituencies']) AS s(key)
    CROSS JOIN jsonb_array_elements(CASE WHEN jsonb_typeof(i.value -> s.key) = 'array' THEN i.value -> s.key ELSE '[]'::jsonb END) AS r(value)
    WHERE NOT (
      jsonb_typeof(r.value) = 'object'
      AND jsonb_typeof(r.value -> 'external_id') IS NOT DISTINCT FROM 'string'
      AND (SELECT count(*) FROM jsonb_object_keys(r.value)) = 1
    )
  ) THEN
    RAISE EXCEPTION 'admin_import_questions: elections and constituencies must be arrays of {"external_id"}' USING ERRCODE = '22023';
  END IF;

  -- A JSON null in place of a scope list is the client's cleared value, written as `[]`, meaning all, as bulk_import writes it.
  SELECT COALESCE(jsonb_object_agg(c.key, (
    SELECT COALESCE(jsonb_agg(
      i.value || (
        SELECT COALESCE(jsonb_object_agg(k.key, '[]'::jsonb), '{}'::jsonb)
        FROM unnest(ARRAY['elections', 'constituencies']) AS k(key)
        WHERE jsonb_typeof(i.value -> k.key) = 'null'
      ) ORDER BY i.position), '[]'::jsonb)
    FROM jsonb_array_elements(c.value) WITH ORDINALITY AS i(value, position)
  )), '{}'::jsonb)
  INTO p_data
  FROM jsonb_each(p_data) AS c(key, value);

  FOR v_item IN SELECT i.value FROM jsonb_array_elements(COALESCE(p_data -> 'question_categories', '[]'::jsonb)) AS i(value)
  LOOP
    v_categories := v_categories || jsonb_build_array(v_item || jsonb_build_object('project_id', p_project_id));
  END LOOP;

  FOR v_item IN SELECT i.value FROM jsonb_array_elements(COALESCE(p_data -> 'questions', '[]'::jsonb)) AS i(value)
  LOOP
    SELECT q.type, q.category_id, q.choices, q.custom_data INTO v_question
    FROM public.questions q
    WHERE q.project_id = p_project_id
      AND q.external_id = v_item ->> 'external_id';
    IF FOUND THEN
      v_item := jsonb_build_object(
        'type', v_question.type,
        'category', v_question.category_id,
        'choices', v_question.choices,
        'custom_data', v_question.custom_data
      ) || v_item;
    END IF;
    v_questions := v_questions || jsonb_build_array(v_item || jsonb_build_object('project_id', p_project_id));
  END LOOP;

  RETURN public.bulk_import(jsonb_build_object('question_categories', v_categories, 'questions', v_questions));
END;
$$;

--------------------------------------------------------------------------------
-- admin_import_structure: write an import of elections, constituency groups and constituencies in one version-checked call
--
-- p_data is `{"elections": [<item>, …], "constituency_groups": [<item>, …], "constituencies": [<item>, …]}`, any key optional: bulk_import items without a project. An item for a stored row carries only the keys it changes, a JSON null clearing one. `constituency_groups` of an election and `constituencies` of a group are arrays of `{"external_id"}`, or null for none: unlike in bulk_import, a given list is the row's whole set, and a link it does not name is removed. `parent` of a constituency is `{"external_id"}` or null, and may name a constituency anywhere in the import.
--
-- p_versions is as import_versions_checked takes it, with the kinds `election`, `constituencyGroup` and `constituency`.
--
-- Refusals: 42501 without `project.edit_structure`; 22023 and OV007 as import_versions_checked gives them, and 22023 for a key the import does not take or a reference of another form; OV014 and OV015 as the rules above say; and whatever bulk_import refuses. Every refusal undoes the whole import.
--
-- Returns the counts of bulk_import. Invoker rights, as admin_save_structure_row has.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_import_structure (p_project_id uuid, p_data jsonb, p_versions jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_result jsonb;
  v_items jsonb;
  v_parents jsonb;
BEGIN
  PERFORM private.require_structure_editing(p_project_id, 'elections');
  PERFORM private.import_versions_checked(
    p_project_id, p_data, p_versions,
    '{"elections": "election", "constituency_groups": "constituencyGroup", "constituencies": "constituency"}'::jsonb
  );
  IF EXISTS (
    SELECT 1
    FROM jsonb_each(p_data) AS c(key, value)
    CROSS JOIN jsonb_array_elements(c.value) AS i(value)
    WHERE i.value ?| ARRAY['project_id', 'id', 'image', 'created_at', 'updated_at', 'parent_id']
  ) THEN
    RAISE EXCEPTION 'admin_import_structure: an item names a key the import does not take' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_each(p_data) AS c(key, value)
    CROSS JOIN jsonb_array_elements(c.value) AS i(value)
    CROSS JOIN LATERAL (
      SELECT i.value -> CASE c.key WHEN 'elections' THEN 'constituency_groups' WHEN 'constituency_groups' THEN 'constituencies' ELSE 'parent' END AS given
    ) g
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE
        WHEN g.given IS NULL OR jsonb_typeof(g.given) = 'null' THEN '[]'::jsonb
        WHEN c.key = 'constituencies' THEN jsonb_build_array(g.given)
        WHEN jsonb_typeof(g.given) = 'array' THEN g.given
        ELSE '[null]'::jsonb
      END
    ) AS r(value)
    WHERE jsonb_typeof(r.value) <> 'object' OR jsonb_typeof(r.value -> 'external_id') IS DISTINCT FROM 'string'
  ) THEN
    RAISE EXCEPTION 'admin_import_structure: a reference must be {"external_id"}' USING ERRCODE = '22023';
  END IF;

  -- Every item with its project, a cleared list of links as an empty one, and the parents held back until every constituency exists.
  SELECT COALESCE(jsonb_object_agg(c.key, (
    SELECT COALESCE(jsonb_agg(
      (i.value - 'parent')
        || jsonb_build_object('project_id', p_project_id)
        || CASE WHEN jsonb_typeof(i.value -> 'constituency_groups') = 'null' THEN '{"constituency_groups": []}'::jsonb ELSE '{}'::jsonb END
        || CASE WHEN jsonb_typeof(i.value -> 'constituencies') = 'null' THEN '{"constituencies": []}'::jsonb ELSE '{}'::jsonb END
      ORDER BY i.position), '[]'::jsonb)
    FROM jsonb_array_elements(c.value) WITH ORDINALITY AS i(value, position)
  )), '{}'::jsonb)
  INTO v_items
  FROM jsonb_each(p_data) AS c(key, value);
  v_result := public.bulk_import(v_items);

  SELECT jsonb_agg(jsonb_build_object('external_id', i.value -> 'external_id', 'project_id', p_project_id, 'parent', i.value -> 'parent'))
  INTO v_parents
  FROM jsonb_array_elements(COALESCE(p_data -> 'constituencies', '[]'::jsonb)) AS i(value)
  WHERE i.value ? 'parent';
  IF v_parents IS NOT NULL THEN
    PERFORM public.bulk_import(jsonb_build_object('constituencies', v_parents));
  END IF;

  DELETE FROM public.election_constituency_groups l
  USING jsonb_array_elements(COALESCE(v_items -> 'elections', '[]'::jsonb)) AS i(value), public.elections e, public.constituency_groups g
  WHERE i.value ? 'constituency_groups'
    AND e.project_id = p_project_id
    AND e.external_id = i.value ->> 'external_id'
    AND l.election_id = e.id
    AND g.id = l.constituency_group_id
    AND NOT COALESCE(i.value -> 'constituency_groups' @> jsonb_build_array(jsonb_build_object('external_id', g.external_id)), false);

  DELETE FROM public.constituency_group_constituencies l
  USING jsonb_array_elements(COALESCE(v_items -> 'constituency_groups', '[]'::jsonb)) AS i(value), public.constituency_groups g, public.constituencies c
  WHERE i.value ? 'constituencies'
    AND g.project_id = p_project_id
    AND g.external_id = i.value ->> 'external_id'
    AND l.constituency_group_id = g.id
    AND c.id = l.constituency_id
    AND NOT COALESCE(i.value -> 'constituencies' @> jsonb_build_array(jsonb_build_object('external_id', c.external_id)), false);

  PERFORM private.settle_structure();
  RETURN v_result;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.settle_structure (),
private.require_structure_editing (uuid, text),
private.write_content_row (uuid, text, uuid, jsonb, timestamptz, text[]),
private.import_versions_checked (uuid, jsonb, jsonb, jsonb),
public.admin_save_structure_row (uuid, text, uuid, jsonb, timestamptz),
public.admin_structure_deletion (uuid, text, uuid),
public.admin_delete_structure_row (uuid, text, uuid, jsonb),
public.admin_import_structure (uuid, jsonb, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.settle_structure (),
private.require_structure_editing (uuid, text),
private.write_content_row (uuid, text, uuid, jsonb, timestamptz, text[]),
private.import_versions_checked (uuid, jsonb, jsonb, jsonb),
public.admin_save_structure_row (uuid, text, uuid, jsonb, timestamptz),
public.admin_structure_deletion (uuid, text, uuid),
public.admin_delete_structure_row (uuid, text, uuid, jsonb),
public.admin_import_structure (uuid, jsonb, jsonb) TO authenticated;
