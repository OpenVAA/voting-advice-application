--------------------------------------------------------------------------------
-- bulk_import resolves a question's election and constituency references by external id
--
-- WHAT IT ADDS. private.resolve_project_ref(jsonb, text, uuid): public.resolve_external_ref, then NULL unless the id names a row of the target table in the given project; EXECUTE revoked from PUBLIC and anon and granted to authenticated and service_role.
--
-- WHAT IT CHANGES. public.bulk_import(jsonb) reads two scope keys on question_categories and questions items, `elections` and `constituencies`, each a JSON array of references in a form resolve_external_ref reads. It resolves every reference inside the item's own project before the row is upserted and writes the ids, as text and in the references' order, to election_ids or constituency_ids in place of the key: `[]` writes `[]`, and an absent key leaves the stored column unchanged. A value that is not an array, a reference to a row that is not one of the item's project's elections or constituencies, and a key given together with its id column are refused with SQLSTATE P0001. Every reference written into a join row or an id column, the two link keys' included, is resolved through private.resolve_project_ref, with the same refusals. `constituencies` on a constituency_groups item keeps its meaning as a join key. The function is re-created with CREATE OR REPLACE, so it keeps its signature, SECURITY INVOKER, search_path and grants.
--
-- WHAT IT LEAVES. Every table, policy, trigger and other function, public.resolve_external_ref and public._bulk_upsert_record included.
--------------------------------------------------------------------------------

--------------------------------------------------------------------------------
-- resolve_project_ref: resolve a reference to the id of a row of one project's table, or NULL
--
-- public.resolve_external_ref, then NULL unless the id names a row of p_target_table in p_project_id: a bare UUID reference is not looked up by resolve_external_ref, so it could name another project's row. Every reference bulk_import writes into a join row or an id column is resolved through it.
--
-- In `private`, so PostgREST does not publish it; bulk_import runs as its caller, so authenticated keeps EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.resolve_project_ref (
  p_ref jsonb,
  p_target_table text,
  p_project_id uuid
) RETURNS uuid LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_id uuid;
  v_found boolean;
BEGIN
  v_id := public.resolve_external_ref(p_ref, p_target_table, p_project_id);
  IF v_id IS NULL THEN
    RETURN NULL;
  END IF;
  EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I WHERE id = $1 AND project_id = $2)', p_target_table)
    INTO v_found USING v_id, p_project_id;
  RETURN CASE WHEN v_found THEN v_id END;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.resolve_project_ref (jsonb, text, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.resolve_project_ref (jsonb, text, uuid) TO authenticated,
service_role;

--------------------------------------------------------------------------------
-- bulk_import: import collection-keyed JSON data with transactional guarantee
--
-- Input format: an object keyed by collection name, each value an array of items. For example:
-- - "elections": [{"external_id": "election-2024", "name": {...}, ...}]
-- - "factions": [{"external_id": "fac-001", "organization": {"external_id": "org-sdp"}, ...}]
-- - "nominations": [{"external_id": "nom-001", "candidate": {"external_id": "cand-001"}, ...}]
--
-- Each item MUST include:
--   - "external_id": unique identifier within the project
--   - "project_id": UUID of the target project (for RLS enforcement)
--
-- Relationship fields (e.g., "organization", "election") are expressed as {"external_id": "..."} objects and resolved to UUIDs internally.
--
-- Two keys are links rather than columns:
--   - "constituency_groups" on an elections item: the constituency groups the election is held in, written to election_constituency_groups;
--   - "constituencies" on a constituency_groups item: the constituencies of the group, written to constituency_group_constituencies.
-- Each is a JSON array of references in a form resolve_external_ref reads, every one of which must name a row of the item's own project. The key is taken off the item before the upsert, so it never reaches a column and never counts as one, and its links are written once the constituencies collection is done, whether or not the payload holds one, and before any nomination: a nomination is judged against its election's constituencies when it is inserted. A link that already exists is left as it is, and no link is ever removed.
--
-- Two more keys are scopes rather than columns, on question_categories and questions items:
--   - "elections": the elections the row applies to, written to election_ids;
--   - "constituencies": the constituencies the row applies to, written to constituency_ids.
-- Each is a JSON array of references in a form resolve_external_ref reads, every one of which must name a row of the item's own project. The references are resolved before the row is upserted, and their ids are written, as text and in the references' order, to the id column in place of the key. `[]` writes `[]`, meaning all; an absent key leaves the stored column unchanged; a key given together with its id column is refused.
--
-- Returns: {"elections": {"created": N, "updated": M}, ...}
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.bulk_import (p_data jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  collection_name text;
  collection_data jsonb;
  item jsonb;
  result jsonb := '{}'::jsonb;
  created_count integer;
  updated_count integer;
  item_project_id uuid;
  was_inserted boolean;

  -- The link keys taken off the items, written after the constituencies collection
  link_key text;
  link_refs jsonb;
  pending_links jsonb := '[]'::jsonb;
  link jsonb;
  link_ref jsonb;
  link_project_id uuid;
  owner_id uuid;
  target_id uuid;

  -- The scope keys of the question collections, resolved into their id columns before the upsert
  scope_keys text[] := ARRAY['elections', 'constituencies'];
  scope_collections text[] := ARRAY['question_categories', 'questions'];
  scope_key text;
  scope_column text;
  scope_ids jsonb;

  -- Supported collections in dependency order
  processing_order text[] := ARRAY[
    'elections', 'constituency_groups', 'constituencies',
    'organizations', 'alliances', 'factions', 'candidates',
    'question_categories', 'questions',
    'nominations', 'app_settings'
  ];
  col_name text;
BEGIN
  -- Validate no unknown collections were passed
  FOR collection_name IN SELECT * FROM jsonb_object_keys(p_data)
  LOOP
    IF NOT collection_name = ANY(processing_order) THEN
      RAISE EXCEPTION 'Unknown collection: %', collection_name;
    END IF;
  END LOOP;

  -- Process collections in dependency order
  FOREACH col_name IN ARRAY processing_order
  LOOP
    -- The links, once every election, constituency group and constituency of the payload is written and before the first nomination. Row-level security applies to the join tables as to every other write.
    IF col_name = 'organizations' THEN
      FOR link IN SELECT * FROM jsonb_array_elements(pending_links)
      LOOP
        link_project_id := (link ->> 'project_id')::uuid;
        owner_id := public.resolve_external_ref(
          jsonb_build_object('external_id', link ->> 'external_id'), link ->> 'collection', link_project_id
        );

        FOR link_ref IN SELECT * FROM jsonb_array_elements(link -> 'refs')
        LOOP
          IF link ->> 'collection' = 'elections' THEN
            target_id := private.resolve_project_ref(link_ref, 'constituency_groups', link_project_id);
            IF target_id IS NULL THEN
              RAISE EXCEPTION 'Collection "%" item %: % names a row that is not a constituency_groups row of the item''s project',
                link ->> 'collection', link ->> 'external_id', link ->> 'key';
            END IF;
            INSERT INTO public.election_constituency_groups (election_id, constituency_group_id)
            VALUES (owner_id, target_id)
            ON CONFLICT DO NOTHING;
          ELSE
            target_id := private.resolve_project_ref(link_ref, 'constituencies', link_project_id);
            IF target_id IS NULL THEN
              RAISE EXCEPTION 'Collection "%" item %: % names a row that is not a constituencies row of the item''s project',
                link ->> 'collection', link ->> 'external_id', link ->> 'key';
            END IF;
            INSERT INTO public.constituency_group_constituencies (constituency_group_id, constituency_id)
            VALUES (owner_id, target_id)
            ON CONFLICT DO NOTHING;
          END IF;
        END LOOP;
      END LOOP;
    END IF;

    IF NOT p_data ? col_name THEN CONTINUE; END IF;
    collection_data := p_data -> col_name;

    IF jsonb_typeof(collection_data) != 'array' THEN
      RAISE EXCEPTION 'Collection "%" must be a JSON array', col_name;
    END IF;

    created_count := 0;
    updated_count := 0;

    FOR item IN SELECT * FROM jsonb_array_elements(collection_data)
    LOOP
      -- Extract project_id from each item (required for RLS)
      IF NOT item ? 'project_id' THEN
        RAISE EXCEPTION 'project_id is required in each item (collection: %, external_id: %)',
          col_name, item ->> 'external_id';
      END IF;
      item_project_id := (item ->> 'project_id')::uuid;

      -- A question's or a category's elections and constituencies are scopes: resolved here, inside the item's project, and written to election_ids and constituency_ids in place of the key. `BULK_IMPORT_LINK_KEYS` in packages/dev-seed/src/template/permittedKeys.ts transcribes `scope_keys`, `scope_collections` and the `link_key` CASE below, and a parity test in that package reads them from this file, so they change together.
      IF col_name = ANY(scope_collections) THEN
        FOREACH scope_key IN ARRAY scope_keys
        LOOP
          CONTINUE WHEN NOT item ? scope_key;
          scope_column := CASE scope_key
            WHEN 'elections' THEN 'election_ids'
            WHEN 'constituencies' THEN 'constituency_ids'
          END;
          IF item ? scope_column THEN
            RAISE EXCEPTION 'Collection "%" item %: % and % are given together',
              col_name, item ->> 'external_id', scope_key, scope_column;
          END IF;
          link_refs := item -> scope_key;
          IF jsonb_typeof(link_refs) IS DISTINCT FROM 'array' THEN
            RAISE EXCEPTION 'Collection "%" item %: % must be a JSON array of references',
              col_name, item ->> 'external_id', scope_key;
          END IF;
          scope_ids := '[]'::jsonb;
          FOR link_ref IN SELECT * FROM jsonb_array_elements(link_refs)
          LOOP
            target_id := private.resolve_project_ref(link_ref, scope_key, item_project_id);
            IF target_id IS NULL THEN
              RAISE EXCEPTION 'Collection "%" item %: % names a row that is not one of the item''s project''s %',
                col_name, item ->> 'external_id', scope_key, scope_key;
            END IF;
            scope_ids := scope_ids || jsonb_build_array(target_id::text);
          END LOOP;
          item := (item - scope_key) || jsonb_build_object(scope_column, scope_ids);
        END LOOP;
      END IF;

      -- An election's constituency groups and a constituency group's constituencies are links: taken off the item here and written after the constituencies collection.
      link_key := CASE col_name
        WHEN 'elections' THEN 'constituency_groups'
        WHEN 'constituency_groups' THEN 'constituencies'
      END;
      IF link_key IS NOT NULL AND item ? link_key THEN
        link_refs := item -> link_key;
        IF jsonb_typeof(link_refs) IS DISTINCT FROM 'array' THEN
          RAISE EXCEPTION 'Collection "%" item %: % must be a JSON array of references',
            col_name, item ->> 'external_id', link_key;
        END IF;
        item := item - link_key;
        pending_links := pending_links || jsonb_build_array(jsonb_build_object(
          'collection', col_name,
          'key', link_key,
          'external_id', item ->> 'external_id',
          'project_id', item_project_id,
          'refs', link_refs
        ));
      END IF;

      -- Upsert the record
      was_inserted := public._bulk_upsert_record(col_name, item, item_project_id);

      IF was_inserted THEN
        created_count := created_count + 1;
      ELSE
        updated_count := updated_count + 1;
      END IF;
    END LOOP;

    result := result || jsonb_build_object(
      col_name, jsonb_build_object('created', created_count, 'updated', updated_count)
    );
  END LOOP;

  RETURN result;
END;
$$;
