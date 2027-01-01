-- Storage RLS policies, cleanup triggers, and helper functions
--
-- Depends on:
-- - 000-enums.sql (grant_scope_type, grant_permission, storage_verb)
-- - 101-elections.sql (elections, constituency_groups, constituencies)
-- - 102-entities.sql (candidates, organizations, factions, alliances)
-- - 103-questions.sql (question_categories, questions)
-- - 104-nominations.sql (nominations)
-- - 308-account-limits.sql (private.account_limit)
-- - 301-auth-functions.sql (user_can, and the visibility helpers project_open_for_voters, entity_has_confirmed_nomination and nomination_entities_confirmed)
--
-- Provides:
-- - the pg_net extension, for async HTTP from triggers
-- - storage_config - the platform's URL and the secret key of the requests the database sends
-- - the storage.buckets row public-assets - the public bucket
-- - the storage.buckets row private-assets - the private bucket
-- - storage_path_can() - may this caller do this verb to this path; the storage layer's authority decision, delegated to user_can
-- - private.account_stored_bytes() - how much the files of an account's projects take
-- - storage_has_room() - whether a file fits in what the account of a path's project may store
-- - storage_path_is_public() - whether the object at a path is anon-readable; the tables' visibility rule, asked of a path
-- - private.platform_request() - the base URL and the key header of a request the database sends to the platform's own API
-- - private.edge_function_request() - queue one request to an Edge Function
-- - private.storage_object_delete() - ask the Storage API to delete one object
-- - delete_storage_object() - delete one whitelisted object via the Storage API (pg_net)
-- - private.upload_slots, request_upload_slot() and private.upload_slot_open() - the paths an entity's own editor may upload to
-- - referenced_storage_fields() - the object paths a row references, each with the field that names it
-- - referenced_storage_paths() - the object paths a row still references
-- - cleanup_entity_storage_files() - AFTER DELETE trigger for entity tables
-- - private.delete_files_of_deleted_projects() - delete every object left in the folder of a project that is gone
-- - cleanup_project_storage_files() - AFTER DELETE trigger for projects
-- - cleanup_old_image_file() - BEFORE UPDATE trigger for image columns
-- - cleanup_old_answer_files() - BEFORE UPDATE trigger for photos stored in answers
-- - private.enforce_upload_limits() - the trigger on storage.objects that holds every upload to its limit and its types
-- - private.validate_upload_slot_field() - the trigger on the entity tables that keeps a slot's file in the field it was uploaded for
-- - private.validate_question_upload_limit() - the trigger on questions that refuses an upload limit an image question cannot have
-- - RLS policies on storage.objects for the public-assets and private-assets buckets
--------------------------------------------------------------------------------
-- pg_net extension (async HTTP from triggers)
--------------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_net
WITH
  SCHEMA extensions;

--------------------------------------------------------------------------------
-- storage_config: the platform's URL and the secret key of the requests the database sends
--
-- One row per setting: `key` names it, `supabase_url` or `secret_key`, and `value` holds it. private.platform_request reads both, for the pg_net cleanup triggers, which call the Storage API, and for private.edge_function_request, which private.support_notify_enqueue (513-support-ticket-rpcs.sql) and private.mailing_run (521-admin-mailing-rpcs.sql) call an Edge Function through. `secret_key` holds a key with the service role's access: a secret key (`sb_secret_...`) or a legacy service-role JWT. seed.sql writes the local stack's two rows, with the local legacy service-role JWT. A deployment's are written by the bootstrap script `infra/scripts/bootstrap.sql`, with the project's own Supabase URL and secret key.
--------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.storage_config (key text PRIMARY KEY, value text NOT NULL);

-- Only service_role and postgres can access storage_config (not exposed via API)
ALTER TABLE public.storage_config ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.storage_config
FROM
  anon,
  authenticated,
  public;

GRANT
SELECT
  ON TABLE public.storage_config TO service_role;

--------------------------------------------------------------------------------
-- Storage buckets: public-assets and private-assets
--
-- The two buckets the policies and cleanup triggers below name. A hosted project gets its buckets from this statement alone. The local CLI also writes both, from the `[storage.buckets.*]` blocks of config.toml, whenever it starts the storage service, so the values here must equal the ones declared there: `public` is true for public-assets only, and the limit on one object is 20971520 bytes (20 MiB) in both, the largest file the apps' own inputs take.
--
-- A row that already exists is left as it is.
--------------------------------------------------------------------------------
INSERT INTO
  storage.buckets (id, name, public, file_size_limit)
VALUES
  ('public-assets', 'public-assets', true, 20971520),
  (
    'private-assets',
    'private-assets',
    false,
    20971520
  )
ON CONFLICT (id) DO NOTHING;

--------------------------------------------------------------------------------
-- private.account_stored_bytes: how much the files of an account's projects take, the archived projects' included
--
-- Ranges over each project's folder with the index on (bucket_id, name COLLATE "C"); `0` is the character after `/`.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.account_stored_bytes (p_account_id uuid) RETURNS bigint LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(sum((o.metadata ->> 'size')::bigint), 0)::bigint
  FROM public.projects p
  JOIN storage.objects o
    ON o.bucket_id IN ('public-assets', 'private-assets')
    AND o.name COLLATE "C" >= p.id::text || '/'
    AND o.name COLLATE "C" < p.id::text || '0'
  WHERE p.account_id = p_account_id;
$$;

--------------------------------------------------------------------------------
-- storage_has_room: whether a file fits in what the account of a project may store (`max_storage_bytes`)
--
-- True for an account without that limit and for a folder that names no project, which the other policies refuse. An account at its limit takes no file, whatever its size; an unknown size counts as 0. Files stored at the same moment do not see one another, so an account can pass its limit by those.
--
-- The policy on storage.objects asks it, and so does the app, to tell this refusal from another. It answers whoever may read the structure of the project, which every grant that may upload there lets them; anyone else gets true, as for a project whose account has no limit.
--
-- SECURITY DEFINER because no API role reads the limits, and the caller may not read every file of the account.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.storage_has_room (p_project text, p_bytes bigint) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE((
    SELECT u.stored < l.max AND u.stored + GREATEST(COALESCE(p_bytes, 0), 0) <= l.max
    FROM public.projects p
    CROSS JOIN LATERAL (SELECT private.account_limit(p.account_id, 'max_storage_bytes') AS max) l
    CROSS JOIN LATERAL (SELECT private.account_stored_bytes(p.account_id) AS stored) u
    WHERE p.id::text = lower(p_project)
      AND public.user_can('project', p.id, 'project.read_structure')
      AND l.max IS NOT NULL
  ), true);
$$;

REVOKE
EXECUTE ON FUNCTION private.account_stored_bytes (uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

REVOKE
EXECUTE ON FUNCTION public.storage_has_room (text, bigint)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.storage_has_room (text, bigint) TO authenticated,
service_role;

--------------------------------------------------------------------------------
-- storage_path_can: may this caller do this verb to this path, at this scope?
--
-- The storage layer's whole authority decision, delegated to `user_can` (301-auth-functions.sql) with the path's scope and id, and at entity scope with the entity type the type segment names. Fourteen of the fifteen permissive policies on storage.objects call it; the two entity-scope insert policies also ask `private.upload_slot_open`, and the anon read routes through storage_path_is_public instead, for the reason stated there.
--
-- The mapping describes the storage layout. For each of the eleven values the type segment can take (the ten tables carrying `cleanup_entity_storage_files`, whose path prefix is TG_TABLE_NAME, plus `project` for the project-level path), it names the permission that table's own policies ask, and `user_can` answers it. The role x permission matrix lives only in `grant_role_permissions`. An unrecognised segment denies.
--
-- The verb is an argument the body branches on, so read and write are separate questions. 20-storage-authority.test.sql asserts two read-but-not-write cases: an entity grantee reads another entity's publicly visible asset but may not write it, and a holder of `project.read_structure` without `project.edit_structure` reads an election's asset but may not write it.
--
-- Every segment is caller-controlled text, because the caller chooses `storage.objects.name`. So the id arguments are `text` and are cast only inside this function, whose exception arm denies. A policy casting segment [3] to uuid would raise on the project-level path, whose segment [3] is not a uuid, and abort the caller's whole statement instead of hiding one row.
--
-- The row must exist in the table the type segment names, and its own project must be the project the path claims. Without the lookup, a path could claim one entity type while carrying another type's id, and a project-scope caller could write into a path that names their project but carries another project's entity id.
--
-- An entity-scope write is refused while the project's contestant editing is `locked` (the app setting `access.contestantEditing`, read as `private.project_contestant_editing` reads it), while the project's lifecycle status is not `active` and until the caller has accepted the project's terms of use; a project-scope write is not, so a project editor and a project admin still store files while contestant editing is locked. A read is not affected.
--
-- SECURITY DEFINER with an empty search_path, so the type/id lookup reads the table itself rather than the rows the caller's row-level security admits; the authority answer still comes from `user_can`, which reads the caller's own rows of public.grants. `%I` quotes a table name the CASE has already restricted to ten literals, so the dynamic name is not caller-controlled.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.storage_path_can (
  p_scope public.grant_scope_type,
  p_project text,
  p_type text,
  p_id text,
  p_verb public.storage_verb
) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_permission public.grant_permission;
  v_project_id uuid;
  v_entity_id uuid;
  v_row_project uuid;
  v_entity_type public.entity_type;
BEGIN
  IF p_scope IS NULL OR p_type IS NULL OR p_verb IS NULL THEN
    RETURN false;
  END IF;

  -- The mapping. Each arm's two permissions are the ones that segment's own table policies ask: the four entity tables ask entity.read_answers / entity.edit_answers at entity scope and project.read_entities / project.edit_entities at project scope; elections, constituencies and constituency_groups ask project.read_structure / project.edit_structure; questions and question_categories ask project.read_structure / project.edit_questions, and project.edit_questions for a read of a draft; nominations ask project.read_entities / project.edit_nominations; and the project-level path is app_settings' own pair, project.read_structure / project.edit_app_settings.
  IF p_scope = 'entity' THEN
    -- Only the four entity tables have an entity-scope answer. The other seven segments are reachable at project scope only, so here they fall through and deny.
    v_permission := CASE
      WHEN p_type IN ('candidates', 'organizations', 'factions', 'alliances') THEN
        (CASE p_verb WHEN 'read' THEN 'entity.read_answers' ELSE 'entity.edit_answers' END)
      ELSE NULL
    END::public.grant_permission;
    v_entity_type := CASE p_type
      WHEN 'candidates' THEN 'candidate'
      WHEN 'organizations' THEN 'organization'
      WHEN 'factions' THEN 'faction'
      WHEN 'alliances' THEN 'alliance'
    END::public.entity_type;
  ELSIF p_scope = 'project' THEN
    v_permission := CASE
      WHEN p_type IN ('candidates', 'organizations', 'factions', 'alliances') THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_entities' ELSE 'project.edit_entities' END)
      WHEN p_type IN ('elections', 'constituencies', 'constituency_groups') THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_structure' ELSE 'project.edit_structure' END)
      WHEN p_type IN ('questions', 'question_categories') THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_structure' ELSE 'project.edit_questions' END)
      WHEN p_type = 'nominations' THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_entities' ELSE 'project.edit_nominations' END)
      WHEN p_type = 'project' THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_structure' ELSE 'project.edit_app_settings' END)
      ELSE NULL
    END::public.grant_permission;
  ELSE
    -- account and global are not scopes a path names. A grant held at either still counts, because user_can asked at project or entity scope reaches down from the scopes above.
    RETURN false;
  END IF;

  -- The fall-through: an unrecognised type segment denies.
  IF v_permission IS NULL THEN
    RETURN false;
  END IF;

  v_project_id := p_project::uuid;

  -- Files are counted and cleaned up under the folder written in this form alone.
  IF p_verb = 'write' AND p_project <> v_project_id::text THEN
    RETURN false;
  END IF;

  -- The project-level path names no row, so there is nothing to pair it against.
  IF p_scope = 'project' AND p_type = 'project' THEN
    RETURN public.user_can('project', v_project_id, v_permission);
  END IF;

  v_entity_id := p_id::uuid;

  EXECUTE format('SELECT project_id FROM public.%I WHERE id = $1', p_type)
  INTO v_row_project
  USING v_entity_id;

  -- No row in the table the segment names: the type/id pairing refusal.
  IF v_row_project IS NULL THEN
    RETURN false;
  END IF;

  -- The row exists but lives in another project: the path-forgery refusal.
  IF v_row_project <> v_project_id THEN
    RETURN false;
  END IF;

  IF p_scope = 'entity' THEN
    -- Contestant editing: an entity-scope write is refused while it is `locked` in the project. The setting is read through the invoker helper `private.contestant_editing_in` rather than `private.project_contestant_editing`, so no second definer call is nested in this one.
    IF p_verb = 'write' AND EXISTS (
      SELECT 1
      FROM public.app_settings s
      WHERE s.project_id = v_project_id
        AND private.contestant_editing_in(s.settings) = 'locked'
    ) THEN
      RETURN false;
    END IF;

    -- The lifecycle status: an entity-scope write is refused while the project is not `active`, and once the time its plan gives the Contestant App has run out. The status is read inline, like the setting above.
    IF p_verb = 'write' AND NOT EXISTS (
      SELECT 1
      FROM public.projects p
      WHERE p.id = v_project_id
        AND p.status = 'active'
        AND NOT private.contestant_time_over(p.id)
    ) THEN
      RETURN false;
    END IF;

    IF p_verb = 'write' AND NOT private.terms_of_use_accepted(v_project_id) THEN
      RETURN false;
    END IF;

    RETURN public.user_can('entity', v_entity_id, v_permission, v_entity_type);
  END IF;

  -- A draft category, a draft question and a question of a draft category are read, as their tables read them, under `project.edit_questions` alone. The draft states are read here rather than through private.question_category_is_draft, so no second definer call is nested in this one.
  IF p_verb = 'read'
     AND (
       (p_type = 'question_categories' AND EXISTS (
         SELECT 1 FROM public.question_categories c WHERE c.id = v_entity_id AND c.draft
       ))
       OR (p_type = 'questions' AND EXISTS (
         SELECT 1
         FROM public.questions q
         LEFT JOIN public.question_categories c ON c.id = q.category_id
         WHERE q.id = v_entity_id
           AND (q.draft OR COALESCE(c.draft, true))
       ))
     ) THEN
    v_permission := 'project.edit_questions';
  END IF;

  RETURN public.user_can('project', v_project_id, v_permission);
EXCEPTION
  WHEN OTHERS THEN
    RETURN false;
END;
$$;

--------------------------------------------------------------------------------
-- storage_path_is_public: is the object at this path readable by the anonymous caller?
--
-- The public visibility rule, asked of a path instead of a row. Each branch restates, over path segments, the anon SELECT policy of the table its segment names, composed from 301-auth-functions.sql's helpers `project_open_for_voters`, `entity_has_confirmed_nomination` and `nomination_entities_confirmed`. It adds no rule of its own, so storage gives the same answer as the tables.
--
-- Not `user_can`: it denies a caller whose JWT carries no `grants` key, which is every anon caller, so an anon policy built on it would deny everything and the public application would render blank. The anon policy therefore asks about visibility, and the other fourteen ask about authority.
--
-- The project-level path is anon-readable only while the project is open for voters, like every other path. 20-storage-authority.test.sql asserts both directions.
--
-- An anon list request pays for this function on every object it reads. That cost is accepted because `public-assets` is a public bucket: Storage serves its downloads (`/object/public/...`, which the voter app uses, and `/object/authenticated/...`) without evaluating `storage.objects` RLS, only an anon `list` consults it, and no application code lists `public-assets` as anon. If the bucket is made private, every download becomes a policy evaluation, and the cost must be measured before that change ships.
--
-- The same hardening, and the same deny on a missing row or a raised error, as storage_path_can.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.storage_path_is_public (p_project text, p_type text, p_id text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_project_id uuid;
  v_entity_id uuid;
  v_row_visible boolean;
BEGIN
  IF p_type IS NULL THEN
    RETURN false;
  END IF;

  v_project_id := p_project::uuid;

  -- The conjunct every branch carries, and the only one the project-level path has.
  IF NOT public.project_open_for_voters(v_project_id) THEN
    RETURN false;
  END IF;

  IF p_type = 'project' THEN
    RETURN true;
  END IF;

  v_entity_id := p_id::uuid;

  -- The three project-structure tables: their anon policies carry the project conjunct and nothing else, so the row need only exist in this project.
  IF p_type IN ('elections', 'constituencies', 'constituency_groups') THEN
    EXECUTE format('SELECT true FROM public.%I WHERE id = $1 AND project_id = $2', p_type)
    INTO v_row_visible
    USING v_entity_id, v_project_id;
    RETURN COALESCE(v_row_visible, false);
  END IF;

  -- questions and question_categories: their anon policies add the draft rule (private.question_hidden_as_draft), so a draft category, a draft question and a question of a draft category are not public.
  IF p_type = 'questions' THEN
    SELECT NOT private.question_hidden_as_draft(q.draft, q.category_id)
    INTO v_row_visible
    FROM public.questions q
    WHERE q.id = v_entity_id AND q.project_id = v_project_id;
    RETURN COALESCE(v_row_visible, false);
  END IF;

  IF p_type = 'question_categories' THEN
    SELECT NOT c.draft
    INTO v_row_visible
    FROM public.question_categories c
    WHERE c.id = v_entity_id AND c.project_id = v_project_id;
    RETURN COALESCE(v_row_visible, false);
  END IF;

  -- nominations: anon_select_nominations' own three conjuncts.
  IF p_type = 'nominations' THEN
    SELECT n.confirmed AND private.nomination_entities_confirmed(n.id)
    INTO v_row_visible
    FROM public.nominations n
    WHERE n.id = v_entity_id AND n.project_id = v_project_id;
    RETURN COALESCE(v_row_visible, false);
  END IF;

  -- The four entity tables: the entity's own confirmation flag and a confirming nomination in this project.
  IF p_type IN ('candidates', 'organizations', 'factions', 'alliances') THEN
    EXECUTE format('SELECT e.confirmed FROM public.%I e WHERE e.id = $1 AND e.project_id = $2', p_type)
    INTO v_row_visible
    USING v_entity_id, v_project_id;

    IF NOT COALESCE(v_row_visible, false) THEN
      RETURN false;
    END IF;

    RETURN private.entity_has_confirmed_nomination(
      (CASE p_type
        WHEN 'candidates' THEN 'candidate'
        WHEN 'organizations' THEN 'organization'
        WHEN 'factions' THEN 'faction'
        ELSE 'alliance'
      END)::public.entity_type,
      v_entity_id,
      v_project_id
    );
  END IF;

  RETURN false;
EXCEPTION
  WHEN OTHERS THEN
    RETURN false;
END;
$$;

-- =====================================================================
-- Upload slots: the one way an entity's own editor stores a file
-- =====================================================================
--------------------------------------------------------------------------------
-- private.upload_slots: the paths the database has allowed an entity's editor to upload to
--
-- One row per path. `field` names what the file is for: `image` for the entity's own image, or the id of an `image` question for an answer. `max_bytes` is that field's limit, copied when the slot is issued. A slot admits an upload until `expires_at`; its row stays after that, so the limit still applies to an object stored under it, and goes with its entity's project.
--
-- No API role reads or writes it: public.request_upload_slot writes it, and the definer functions below read it.
--------------------------------------------------------------------------------
CREATE TABLE private.upload_slots (
  path text PRIMARY KEY,
  user_id uuid NOT NULL,
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  entity_id uuid NOT NULL,
  field text NOT NULL,
  max_bytes bigint NOT NULL CHECK (max_bytes > 0),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_upload_slots_entity_field ON private.upload_slots (entity_id, field);

CREATE INDEX idx_upload_slots_project_id ON private.upload_slots (project_id);

ALTER TABLE private.upload_slots ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON private.upload_slots
FROM
  PUBLIC,
  anon,
  authenticated;

--------------------------------------------------------------------------------
-- request_upload_slot: allow the caller one upload for one field of an entity they edit
--
-- Answers `{"path": ..., "maxBytes": ...}`: the object path in `public-assets` the caller may upload one image to within ten minutes, and the most bytes it may hold. The path follows the upload convention, `<project>/<table>/<entity>/<uuid>.<ext>`, so the cleanup triggers treat the object like any other.
--
-- The limit is the field's. The entity's own image (`p_field` = `image`) takes 20 MiB, which is also the most a bucket takes. An answer (`p_field` = the id of an `image` question of the entity's project) takes that question's `custom_data.maxUploadBytes`, a whole number of bytes from 1 to 20971520, and 20 MiB when the question sets none or holds something else; private.validate_question_upload_limit below refuses a question another value.
--
-- One file per field. A slot issued earlier for the same entity and field is removed with the object stored under it, unless the entity's row names its path: that slot's row stays, so that private.validate_upload_slot_field still knows which field the stored file belongs to. An editor who uploads again and again so keeps one stored file per field beside the one the row names.
--
-- The caller must hold the entity-scope or the project-scope write that storage_path_can answers. An entity's editor is so refused in a locked project, in a project that is not active and for an entity of another editor. An administrator needs no slot, since the project-scope storage policies admit their uploads, but is issued one when acting through the entity's own editor, and is then held to the field's limit.
--
-- Raises 42501 when the caller is anonymous or may not write the entity's files, and 22023 for an extension outside the image set or a field that is neither `image` nor an image question of the project.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_upload_slot (
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_field text,
  p_extension text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_table text;
  v_project uuid;
  v_row jsonb;
  v_max bigint := 20971520;
  v_setting jsonb;
  v_path text;
  v_old record;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'An upload slot needs a signed-in user' USING ERRCODE = '42501';
  END IF;

  IF p_extension IS NULL OR p_extension NOT IN ('jpg', 'jpeg', 'png', 'webp', 'gif', 'avif') THEN
    RAISE EXCEPTION 'An upload takes an image file' USING ERRCODE = '22023';
  END IF;

  v_table := CASE p_entity_type
    WHEN 'candidate' THEN 'candidates'
    WHEN 'organization' THEN 'organizations'
    WHEN 'faction' THEN 'factions'
    WHEN 'alliance' THEN 'alliances'
  END;

  EXECUTE format('SELECT to_jsonb(e) FROM public.%I e WHERE e.id = $1', v_table)
  INTO v_row
  USING p_entity_id;

  v_project := (v_row ->> 'project_id')::uuid;

  IF v_project IS NULL
    OR NOT (
      public.storage_path_can('entity', v_project::text, v_table, p_entity_id::text, 'write')
      OR public.storage_path_can('project', v_project::text, v_table, p_entity_id::text, 'write')
    )
  THEN
    RAISE EXCEPTION 'The caller may not store files for this entity' USING ERRCODE = '42501';
  END IF;

  IF p_field IS DISTINCT FROM 'image' THEN
    SELECT q.custom_data -> 'maxUploadBytes'
    INTO STRICT v_setting
    FROM public.questions q
    WHERE q.id::text = p_field
      AND q.project_id = v_project
      AND q.type = 'image';

    IF jsonb_typeof(v_setting) = 'number'
      AND (v_setting #>> '{}') ~ '^[0-9]{1,8}$'
      AND (v_setting #>> '{}')::bigint BETWEEN 1 AND 20971520
    THEN
      v_max := (v_setting #>> '{}')::bigint;
    END IF;
  END IF;

  FOR v_old IN
    DELETE FROM private.upload_slots s
    WHERE s.entity_id = p_entity_id
      AND s.field = p_field
      AND NOT (s.path = ANY (public.referenced_storage_paths(v_row)))
    RETURNING s.path
  LOOP
    PERFORM public.delete_storage_object('public-assets', v_old.path);
  END LOOP;

  v_path := v_project::text || '/' || v_table || '/' || p_entity_id::text || '/' || gen_random_uuid()::text || '.' || p_extension;

  INSERT INTO private.upload_slots (path, user_id, project_id, entity_id, field, max_bytes, expires_at)
  VALUES (v_path, v_user, v_project, p_entity_id, p_field, v_max, now() + interval '10 minutes');

  RETURN jsonb_build_object('path', v_path, 'maxBytes', v_max);
EXCEPTION
  WHEN no_data_found THEN
    RAISE EXCEPTION 'The field is neither the image nor an image question of the project' USING ERRCODE = '22023';
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.request_upload_slot (public.entity_type, uuid, text, text)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.request_upload_slot (public.entity_type, uuid, text, text) TO authenticated;

--------------------------------------------------------------------------------
-- private.upload_slot_open: has the caller a slot for this path that has not expired?
--
-- The conjunct the two entity-scope insert policies add to storage_path_can: an entity's editor stores a file only at a path request_upload_slot issued to them. Storage asks the insert policy for every upload, a replacement of an object included, so the update policies carry none. It reads the slot table as the owner, since no API role may.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.upload_slot_open (p_path text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM private.upload_slots s
    WHERE s.path = p_path
      AND s.user_id = (SELECT auth.uid())
      AND s.expires_at > now()
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.upload_slot_open (text)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.upload_slot_open (text) TO authenticated;

-- =====================================================================
-- Storage RLS policies on storage.objects
--
-- Path format: {project_id}/{entity_type}/{entity_id}/filename.ext
-- - (storage.foldername(storage.objects.name))[1] = project_id
-- - (storage.foldername(storage.objects.name))[2] = entity_type
-- - (storage.foldername(storage.objects.name))[3] = entity_id
--
-- IMPORTANT: Always use storage.objects.name (not bare 'name') to avoid ambiguity with entity tables that have a jsonb 'name' column.
--
-- Every policy below is a bucket comparison plus helper calls and nothing else: none re-derives a rule `user_can` answers, names an entity type, compares an identity column or reads a publication flag.
--
-- Two questions, two functions. `storage_path_can` answers authority (may this caller do this verb to this path) and delegates to `user_can`; `storage_path_is_public` answers visibility (is this path's object public at all). The fourteen permissive policies of `authenticated` ask the first and the anon policy asks the second, because `user_can` denies every anon caller. The authenticated read of the public bucket also asks the second, since either answer admits that read.
--
-- Each write verb has an entity-scope and a project-scope policy per bucket, and PostgreSQL ORs them. The scope literal is the only difference within a pair: with the bucket literal replaced, a verb's expressions reduce to one string per scope, which 20-storage-authority.test.sql asserts from `pg_policies`.
--
-- The `(SELECT fn (...))` wrapping is this codebase's convention for helper calls in policies, as on the content-table policies.
-- =====================================================================
-- =====================================================================
-- public-assets bucket: SELECT policies
-- =====================================================================
-- Anon: the public visibility rule, asked of a path.
--
-- Not `user_can`: anon has no `auth.uid()`, so `user_can` reads no grant row for it and an authority-based allow decision here would deny everything (see storage_path_is_public).
CREATE POLICY "anon_select_public_assets" ON storage.objects FOR
SELECT
  TO anon USING (
    bucket_id = 'public-assets'
    AND (
      SELECT
        storage_path_is_public (
          (storage.foldername (storage.objects.name)) [1],
          (storage.foldername (storage.objects.name)) [2],
          (storage.foldername (storage.objects.name)) [3]
        )
    )
  );

-- Authenticated: anything the anon reader can see, plus anything this caller has the authority to read at either scope. Three disjuncts, three helper calls, no predicate of its own.
CREATE POLICY "authenticated_select_public_assets" ON storage.objects FOR
SELECT
  TO authenticated USING (
    bucket_id = 'public-assets'
    AND (
      (
        SELECT
          storage_path_is_public (
            (storage.foldername (storage.objects.name)) [1],
            (storage.foldername (storage.objects.name)) [2],
            (storage.foldername (storage.objects.name)) [3]
          )
      )
      OR (
        SELECT
          storage_path_can (
            'entity',
            (storage.foldername (storage.objects.name)) [1],
            (storage.foldername (storage.objects.name)) [2],
            (storage.foldername (storage.objects.name)) [3],
            'read'
          )
      )
      OR (
        SELECT
          storage_path_can (
            'project',
            (storage.foldername (storage.objects.name)) [1],
            (storage.foldername (storage.objects.name)) [2],
            (storage.foldername (storage.objects.name)) [3],
            'read'
          )
      )
    )
  );

-- =====================================================================
-- private-assets bucket: SELECT policies
-- =====================================================================
-- Authenticated: authority only. Nothing in the private bucket is public, so there is no visibility disjunct: a path whose object would be anon-visible in the public bucket confers nothing here. There is no anon policy on this bucket.
CREATE POLICY "authenticated_select_private_assets" ON storage.objects FOR
SELECT
  TO authenticated USING (
    bucket_id = 'private-assets'
    AND (
      (
        SELECT
          storage_path_can (
            'entity',
            (storage.foldername (storage.objects.name)) [1],
            (storage.foldername (storage.objects.name)) [2],
            (storage.foldername (storage.objects.name)) [3],
            'read'
          )
      )
      OR (
        SELECT
          storage_path_can (
            'project',
            (storage.foldername (storage.objects.name)) [1],
            (storage.foldername (storage.objects.name)) [2],
            (storage.foldername (storage.objects.name)) [3],
            'read'
          )
      )
    )
  );

-- =====================================================================
-- The account's storage limit, for both buckets
-- =====================================================================
-- Restrictive: whatever a caller may write, a new or replaced file has to fit in what the project's account may store. The Storage API asks before it takes the file and states its size as `contentLength`.
CREATE POLICY "account_storage_limit" ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
WITH
  CHECK (
    bucket_id NOT IN ('public-assets', 'private-assets')
    OR (
      SELECT
        storage_has_room (
          (storage.foldername (storage.objects.name)) [1],
          COALESCE(
            storage.objects.metadata ->> 'contentLength',
            storage.objects.metadata ->> 'size'
          )::bigint
        )
    )
  );

-- =====================================================================
-- The twelve write policies: three verbs x two scopes x two buckets
--
-- Each name leads with the scope its helper call asks at (`entity_` or `project_`), not with an entity type or an actor: the entity type is an argument of the helper, and the project-scope write permissions are held by project editors as well as admins.
-- =====================================================================
CREATE POLICY "entity_insert_public_assets" ON storage.objects FOR INSERT TO authenticated
WITH
  CHECK (
    bucket_id = 'public-assets'
    AND (
      SELECT
        storage_path_can (
          'entity',
          (storage.foldername (storage.objects.name)) [1],
          (storage.foldername (storage.objects.name)) [2],
          (storage.foldername (storage.objects.name)) [3],
          'write'
        )
    )
    AND (
      SELECT
        private.upload_slot_open (storage.objects.name)
    )
  );

CREATE POLICY "project_insert_public_assets" ON storage.objects FOR INSERT TO authenticated
WITH
  CHECK (
    bucket_id = 'public-assets'
    AND (
      SELECT
        storage_path_can (
          'project',
          (storage.foldername (storage.objects.name)) [1],
          (storage.foldername (storage.objects.name)) [2],
          (storage.foldername (storage.objects.name)) [3],
          'write'
        )
    )
  );

CREATE POLICY "entity_insert_private_assets" ON storage.objects FOR INSERT TO authenticated
WITH
  CHECK (
    bucket_id = 'private-assets'
    AND (
      SELECT
        storage_path_can (
          'entity',
          (storage.foldername (storage.objects.name)) [1],
          (storage.foldername (storage.objects.name)) [2],
          (storage.foldername (storage.objects.name)) [3],
          'write'
        )
    )
    AND (
      SELECT
        private.upload_slot_open (storage.objects.name)
    )
  );

CREATE POLICY "project_insert_private_assets" ON storage.objects FOR INSERT TO authenticated
WITH
  CHECK (
    bucket_id = 'private-assets'
    AND (
      SELECT
        storage_path_can (
          'project',
          (storage.foldername (storage.objects.name)) [1],
          (storage.foldername (storage.objects.name)) [2],
          (storage.foldername (storage.objects.name)) [3],
          'write'
        )
    )
  );

CREATE POLICY "entity_update_public_assets" ON storage.objects
FOR UPDATE
  TO authenticated USING (
    bucket_id = 'public-assets'
    AND (
      SELECT
        storage_path_can (
          'entity',
          (storage.foldername (storage.objects.name)) [1],
          (storage.foldername (storage.objects.name)) [2],
          (storage.foldername (storage.objects.name)) [3],
          'write'
        )
    )
  )
WITH
  CHECK (
    bucket_id = 'public-assets'
    AND (
      SELECT
        storage_path_can (
          'entity',
          (storage.foldername (storage.objects.name)) [1],
          (storage.foldername (storage.objects.name)) [2],
          (storage.foldername (storage.objects.name)) [3],
          'write'
        )
    )
  );

CREATE POLICY "project_update_public_assets" ON storage.objects
FOR UPDATE
  TO authenticated USING (
    bucket_id = 'public-assets'
    AND (
      SELECT
        storage_path_can (
          'project',
          (storage.foldername (storage.objects.name)) [1],
          (storage.foldername (storage.objects.name)) [2],
          (storage.foldername (storage.objects.name)) [3],
          'write'
        )
    )
  )
WITH
  CHECK (
    bucket_id = 'public-assets'
    AND (
      SELECT
        storage_path_can (
          'project',
          (storage.foldername (storage.objects.name)) [1],
          (storage.foldername (storage.objects.name)) [2],
          (storage.foldername (storage.objects.name)) [3],
          'write'
        )
    )
  );

CREATE POLICY "entity_update_private_assets" ON storage.objects
FOR UPDATE
  TO authenticated USING (
    bucket_id = 'private-assets'
    AND (
      SELECT
        storage_path_can (
          'entity',
          (storage.foldername (storage.objects.name)) [1],
          (storage.foldername (storage.objects.name)) [2],
          (storage.foldername (storage.objects.name)) [3],
          'write'
        )
    )
  )
WITH
  CHECK (
    bucket_id = 'private-assets'
    AND (
      SELECT
        storage_path_can (
          'entity',
          (storage.foldername (storage.objects.name)) [1],
          (storage.foldername (storage.objects.name)) [2],
          (storage.foldername (storage.objects.name)) [3],
          'write'
        )
    )
  );

CREATE POLICY "project_update_private_assets" ON storage.objects
FOR UPDATE
  TO authenticated USING (
    bucket_id = 'private-assets'
    AND (
      SELECT
        storage_path_can (
          'project',
          (storage.foldername (storage.objects.name)) [1],
          (storage.foldername (storage.objects.name)) [2],
          (storage.foldername (storage.objects.name)) [3],
          'write'
        )
    )
  )
WITH
  CHECK (
    bucket_id = 'private-assets'
    AND (
      SELECT
        storage_path_can (
          'project',
          (storage.foldername (storage.objects.name)) [1],
          (storage.foldername (storage.objects.name)) [2],
          (storage.foldername (storage.objects.name)) [3],
          'write'
        )
    )
  );

CREATE POLICY "entity_delete_public_assets" ON storage.objects FOR DELETE TO authenticated USING (
  bucket_id = 'public-assets'
  AND (
    SELECT
      storage_path_can (
        'entity',
        (storage.foldername (storage.objects.name)) [1],
        (storage.foldername (storage.objects.name)) [2],
        (storage.foldername (storage.objects.name)) [3],
        'write'
      )
  )
);

CREATE POLICY "project_delete_public_assets" ON storage.objects FOR DELETE TO authenticated USING (
  bucket_id = 'public-assets'
  AND (
    SELECT
      storage_path_can (
        'project',
        (storage.foldername (storage.objects.name)) [1],
        (storage.foldername (storage.objects.name)) [2],
        (storage.foldername (storage.objects.name)) [3],
        'write'
      )
  )
);

CREATE POLICY "entity_delete_private_assets" ON storage.objects FOR DELETE TO authenticated USING (
  bucket_id = 'private-assets'
  AND (
    SELECT
      storage_path_can (
        'entity',
        (storage.foldername (storage.objects.name)) [1],
        (storage.foldername (storage.objects.name)) [2],
        (storage.foldername (storage.objects.name)) [3],
        'write'
      )
  )
);

CREATE POLICY "project_delete_private_assets" ON storage.objects FOR DELETE TO authenticated USING (
  bucket_id = 'private-assets'
  AND (
    SELECT
      storage_path_can (
        'project',
        (storage.foldername (storage.objects.name)) [1],
        (storage.foldername (storage.objects.name)) [2],
        (storage.foldername (storage.objects.name)) [3],
        'write'
      )
  )
);

-- =====================================================================
-- Storage file deletion helper (via pg_net async HTTP)
-- =====================================================================
--------------------------------------------------------------------------------
-- private.platform_request: the base URL and the key header of a request the database sends to the platform's own API
--
-- `base_url` is `storage_config.supabase_url`. `headers` is one header carrying `storage_config.secret_key`: a value beginning `sb_`, a secret key, as `apikey: <value>`, since the platform refuses a key that is not a JWT as a Bearer; any other value, a legacy service-role JWT, as `Authorization: Bearer <value>`. Both are NULL when either row is missing, and the caller then sends nothing.
--
-- The answer holds the secret key, so no API role may execute it: only owner-owned definer functions call it, and it runs as its caller.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.platform_request (OUT base_url text, OUT headers jsonb) LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
DECLARE
  v_secret_key text;
BEGIN
  SELECT c.value INTO base_url FROM public.storage_config c WHERE c.key = 'supabase_url';
  SELECT c.value INTO v_secret_key FROM public.storage_config c WHERE c.key = 'secret_key';

  IF base_url IS NULL OR v_secret_key IS NULL THEN
    base_url := NULL;
    RETURN;
  END IF;

  headers := CASE
    WHEN left(v_secret_key, 3) = 'sb_' THEN jsonb_build_object('apikey', v_secret_key)
    ELSE jsonb_build_object('Authorization', 'Bearer ' || v_secret_key)
  END;
END;
$$;

-- PostgreSQL gives PUBLIC EXECUTE on every new function, and the blanket grant on the `private` schema in 301-auth-functions.sql does not reach a function defined after it, so the REVOKE names every role.
REVOKE
EXECUTE ON FUNCTION private.platform_request ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- private.edge_function_request: queue one request to an Edge Function
--
-- Queues `POST <storage_config.supabase_url>/functions/v1/<p_function>` with p_body through pg_net, which sends it once the transaction commits, so a transaction rolled back sends nothing. The key header is private.platform_request's. The body sits in pg_net's queue, so a caller puts ids in it and no personal data.
--
-- A missing `supabase_url` or `secret_key` row, or any pg_net error, raises a WARNING that names the function and queues nothing: the caller's own write goes on.
--
-- The request carries the service role's key, so no API role may execute this: only definer functions call it, as the owner.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.edge_function_request (
  p_function text,
  p_body jsonb,
  p_timeout_ms integer
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_base_url text;
  v_headers jsonb;
BEGIN
  SELECT r.base_url, r.headers INTO v_base_url, v_headers FROM private.platform_request() r;
  IF v_base_url IS NULL THEN
    RAISE WARNING 'Request to % skipped: missing supabase_url or secret_key in storage_config', p_function;
    RETURN;
  END IF;

  PERFORM net.http_post(
    url := v_base_url || '/functions/v1/' || p_function,
    body := p_body,
    headers := jsonb_build_object('Content-Type', 'application/json') || v_headers,
    timeout_milliseconds := p_timeout_ms
  );
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Request to % failed for %: %', p_function, p_body, SQLERRM;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.edge_function_request (text, jsonb, integer)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- private.storage_object_delete: ask the Storage API to delete one object, and answer whether it was asked
--
-- Sends `DELETE <p_base_url>/storage/v1/object/<p_bucket>/<p_path>` with p_headers, both from private.platform_request, through pg_net, which sends it once the transaction commits. The one place such a URL is built. The path is percent-encoded byte by byte, so each name stays inside its path segment whatever it holds; a path with an empty, `.` or `..` segment, which a URL would resolve to another path, raises a WARNING and is not sent.
--
-- The request carries the secret key, so no API role may execute this: only definer functions call it, as the owner.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.storage_object_delete (
  p_base_url text,
  p_headers jsonb,
  p_bucket text,
  p_path text
) RETURNS boolean LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_path text;
BEGIN
  IF p_path ~ '(^|/)\.{0,2}(/|$)' THEN
    RAISE WARNING 'Storage cleanup refused a path that a URL resolves to another: bucket %, path %', p_bucket, p_path;
    RETURN false;
  END IF;

  SELECT string_agg(
    CASE WHEN c.symbol ~ '^[A-Za-z0-9._/-]$' THEN c.symbol
      ELSE regexp_replace(upper(encode(convert_to(c.symbol, 'UTF8'), 'hex')), '(..)', '%\1', 'g')
    END, '' ORDER BY c.position
  ) INTO v_path
  FROM regexp_split_to_table(p_path, '') WITH ORDINALITY AS c (symbol, position);

  PERFORM net.http_delete(
    url := p_base_url || '/storage/v1/object/' || p_bucket || '/' || v_path,
    headers := p_headers
  );
  RETURN true;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.storage_object_delete (text, jsonb, text, text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- delete_storage_object: delete one object via the Storage API
--
-- One object per call, through the single-object route: `DELETE <storage_config.supabase_url>/storage/v1/object/<bucket>/<path>`, sent by private.storage_object_delete with the key header of private.platform_request. The bulk route accepts only a DELETE with a JSON body, which pg_net's `http_delete` cannot send. Storage never expands a folder prefix, so a caller that means a folder enumerates its objects and calls this once per object.
--
-- The path is untrusted and goes into a URL sent with the secret key: a stored image path is written by the entity's own editor, and pg_net (libcurl) resolves `..` segments before sending and keeps a query string, so an unchecked path could reach any Storage route, or with enough `..` any Kong route, as a service-role request. So before any URL is built, the bucket must be `public-assets` or `private-assets` and the path must match the upload convention exactly: `<uuid>/<table>/<uuid>/<uuid>.<ext>`, every uuid canonical lowercase, `<table>` one of the ten tables that carry the cleanup triggers, and `<ext>` one of `jpg jpeg png webp gif avif` (the `ALLOWED_IMAGE_EXTENSIONS` set in `supabaseDataWriter.ts`). Anything else, including a folder prefix, a dev-seed name that is not a uuid, an uppercase uuid or a trailing slash, raises a WARNING and sends nothing. A legitimate object under another name is therefore never deleted: that leak is recoverable, where a forged delete is not.
--
-- Not callable by any API role. EXECUTE is revoked from PUBLIC, anon and authenticated below; otherwise the default privileges would publish it as `/rest/v1/rpc/delete_storage_object` and let any caller delete any object with the secret key. Only the SECURITY DEFINER cleanup triggers call it, and they run as the owner.
--
-- Object names are random UUIDs (`supabaseDataWriter.#uploadCandidateFile`), and cleanup deletes the object a row stops referencing. A file that was public stays reachable by its URL after its entity is unpublished, because unpublishing cannot recall copies already taken; that is accepted.
--
-- The triggers act on row changes as they happen. The daily job of 600-scheduled-clean-up.sql removes what is left in the folder of a deleted project; no sweep removes an object orphaned inside a project that exists.
--
-- Degrades to a WARNING and no request when `storage_config` lacks `supabase_url` or `secret_key`, and when pg_net raises.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_storage_object (p_bucket text, p_file_path text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_base_url text;
  v_headers jsonb;
BEGIN
  -- The whitelist runs before anything reads the config or builds a URL.
  IF p_bucket IS NULL
    OR p_bucket NOT IN ('public-assets', 'private-assets')
    OR p_file_path IS NULL
    OR p_file_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(alliances|candidates|constituencies|constituency_groups|elections|factions|nominations|organizations|question_categories|questions)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp|gif|avif)$'
  THEN
    RAISE WARNING 'Storage cleanup refused a path outside the upload convention: bucket %, path %', p_bucket, p_file_path;
    RETURN;
  END IF;

  SELECT r.base_url, r.headers INTO v_base_url, v_headers FROM private.platform_request() r;

  IF v_base_url IS NULL THEN
    RAISE WARNING 'Storage cleanup skipped: missing supabase_url or secret_key in storage_config';
    RETURN;
  END IF;

  PERFORM private.storage_object_delete(v_base_url, v_headers, p_bucket, p_file_path);
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Storage cleanup failed for %/%: %', p_bucket, p_file_path, SQLERRM;
END;
$$;

--------------------------------------------------------------------------------
-- referenced_storage_fields: every object path a row names, with the field that names it
--
-- One row for each of the row's `image.path` and `image.pathDark`, with the field `image`, and, for every entry of its `answers` object whose `value` is an object, one for each of that value's `path` and `pathDark`, with the entry's key, a question's id, as the field. A path that is absent comes back as NULL. It is the one walk over a row's stored files: referenced_storage_paths below collects its paths, and private.validate_upload_slot_field asks which field names each.
--
-- It reads the row as jsonb so one helper serves every table: the image trigger is attached to ten tables and only `candidates` and `organizations` carry an `answers` column, and a missing key reads as no reference.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.referenced_storage_fields (p_row jsonb) RETURNS TABLE (field text, path text) LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT 'image', p_row -> 'image' ->> k.key
  FROM (VALUES ('path'), ('pathDark')) AS k (key)
  UNION ALL
  SELECT a.key, a.value -> 'value' ->> k.key
  FROM jsonb_each(CASE WHEN jsonb_typeof(p_row -> 'answers') = 'object' THEN p_row -> 'answers' ELSE '{}'::jsonb END) AS a
  CROSS JOIN (VALUES ('path'), ('pathDark')) AS k (key)
  WHERE jsonb_typeof(a.value -> 'value') = 'object';
$$;

--------------------------------------------------------------------------------
-- referenced_storage_paths: every object path a row still references
--
-- The distinct non-empty paths of referenced_storage_fields; an empty array when there are none. The cleanup triggers never delete a path this returns for the NEW row, which is what keeps a swap of `path` and `pathDark`, an `alt`-only edit or a photo moved into an answer from destroying a file still in use.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.referenced_storage_paths (p_row jsonb) RETURNS text[] LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT coalesce(array_agg(DISTINCT f.path) FILTER (WHERE f.path IS NOT NULL AND f.path <> ''), ARRAY[]::text[])
  FROM public.referenced_storage_fields(p_row) f;
$$;

-- Only the SECURITY DEFINER functions of this file call these three; the owner keeps EXECUTE.
REVOKE
EXECUTE ON FUNCTION public.delete_storage_object (text, text)
FROM
  PUBLIC,
  anon,
  authenticated;

REVOKE
EXECUTE ON FUNCTION public.referenced_storage_fields (jsonb),
public.referenced_storage_paths (jsonb)
FROM
  PUBLIC,
  anon,
  authenticated;

-- =====================================================================
-- Entity deletion cleanup trigger
-- =====================================================================
--------------------------------------------------------------------------------
-- cleanup_entity_storage_files: AFTER DELETE trigger
--
-- When an entity row is deleted, deletes every object in its own folder `<OLD.project_id>/<TG_TABLE_NAME>/<OLD.id>/` in both `public-assets` and `private-assets`, one single-object DELETE per object via `delete_storage_object` (pg_net, sent only after the deleting transaction commits).
--
-- The folder is enumerated because Storage deletes exact object names only and never expands a prefix: the trigger reads the folder's object names from `storage.objects` and calls `delete_storage_object` once per name.
--
-- `starts_with`, not LIKE. `_` is a LIKE wildcard and two of the ten tables carry it (`constituency_groups`, `question_categories`), so `name LIKE prefix || '%'` would also match a lookalike folder such as `<project>/constituencyXgroups/<id>/`. `starts_with` compares the prefix literally.
--
-- Every name still passes the whitelist. Each enumerated name goes through `delete_storage_object`'s bucket and upload-convention check, so a stray name in the folder (a `notes.txt`, a dev-seed name that is not a uuid) is left in place with a WARNING: a leak, never a destroy. The enumeration never leaves the deleted row's own folder, and private.storage_object_delete alone builds the URL.
--
-- One `storage.objects` scan per deleted row, so a bulk delete of many entities scans once per row. A row deleted by its project's cascade is left to cleanup_project_storage_files, which scans once for the whole project.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cleanup_entity_storage_files () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  path_prefix text;
  bucket text;
  object_name text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.projects p WHERE p.id = OLD.project_id) THEN
    RETURN OLD;
  END IF;

  -- The row's own folder: {project_id}/{TG_TABLE_NAME}/{id}/, the table name being the entity-type path segment.
  path_prefix := OLD.project_id::text || '/' || TG_TABLE_NAME || '/' || OLD.id::text || '/';

  FOREACH bucket IN ARRAY ARRAY['public-assets', 'private-assets']
  LOOP
    FOR object_name IN
      SELECT o.name
      FROM storage.objects AS o
      WHERE o.bucket_id = bucket
        AND starts_with(o.name, path_prefix)
    LOOP
      PERFORM public.delete_storage_object(bucket, object_name);
    END LOOP;
  END LOOP;

  RETURN OLD;
END;
$$;

-- Attach entity deletion cleanup trigger to all entity tables with project_id
CREATE TRIGGER cleanup_storage_on_delete
AFTER DELETE ON public.candidates FOR EACH ROW
EXECUTE FUNCTION public.cleanup_entity_storage_files ();

CREATE TRIGGER cleanup_storage_on_delete
AFTER DELETE ON public.organizations FOR EACH ROW
EXECUTE FUNCTION public.cleanup_entity_storage_files ();

CREATE TRIGGER cleanup_storage_on_delete
AFTER DELETE ON public.factions FOR EACH ROW
EXECUTE FUNCTION public.cleanup_entity_storage_files ();

CREATE TRIGGER cleanup_storage_on_delete
AFTER DELETE ON public.alliances FOR EACH ROW
EXECUTE FUNCTION public.cleanup_entity_storage_files ();

CREATE TRIGGER cleanup_storage_on_delete
AFTER DELETE ON public.elections FOR EACH ROW
EXECUTE FUNCTION public.cleanup_entity_storage_files ();

CREATE TRIGGER cleanup_storage_on_delete
AFTER DELETE ON public.constituencies FOR EACH ROW
EXECUTE FUNCTION public.cleanup_entity_storage_files ();

CREATE TRIGGER cleanup_storage_on_delete
AFTER DELETE ON public.constituency_groups FOR EACH ROW
EXECUTE FUNCTION public.cleanup_entity_storage_files ();

CREATE TRIGGER cleanup_storage_on_delete
AFTER DELETE ON public.nominations FOR EACH ROW
EXECUTE FUNCTION public.cleanup_entity_storage_files ();

CREATE TRIGGER cleanup_storage_on_delete
AFTER DELETE ON public.question_categories FOR EACH ROW
EXECUTE FUNCTION public.cleanup_entity_storage_files ();

CREATE TRIGGER cleanup_storage_on_delete
AFTER DELETE ON public.questions FOR EACH ROW
EXECUTE FUNCTION public.cleanup_entity_storage_files ();

-- Not an RPC. A trigger fires whatever EXECUTE its function carries, so nothing is lost by revoking it from the API roles.
REVOKE
EXECUTE ON FUNCTION public.cleanup_entity_storage_files ()
FROM
  PUBLIC,
  anon,
  authenticated;

--------------------------------------------------------------------------------
-- private.delete_files_of_deleted_projects: delete every object left in the folder of a project that is gone
--
-- An object belongs to the project its first path segment names. Every object of `public-assets` and `private-assets` whose project does not exist is deleted, one single-object DELETE each through pg_net, and the number of requests is returned. With `p_project_id`, only that project's objects are looked at. An object of an existing project is never touched, and neither is one whose first segment is no uuid.
--
-- The names are not held to delete_storage_object's upload convention, because the folder of a project also holds files outside it, the project's own under `<project>/project/` among them. private.storage_object_delete keeps each inside its own path instead, and leaves one it cannot in place with a WARNING.
--
-- A request the platform does not serve is made again by the next call, since the object's row is still there. Degrades to a WARNING and no request when `storage_config` lacks `supabase_url` or `secret_key`.
--
-- Not callable by any API role.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.delete_files_of_deleted_projects (p_project_id uuid DEFAULT NULL) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_base_url text;
  v_headers jsonb;
  v_object record;
  v_count integer := 0;
BEGIN
  FOR v_object IN
    SELECT o.bucket_id, o.name
    FROM storage.objects o
    WHERE o.bucket_id IN ('public-assets', 'private-assets')
      AND CASE
        WHEN p_project_id IS NOT NULL THEN lower(split_part(o.name, '/', 1)) = p_project_id::text
        ELSE split_part(o.name, '/', 1) ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      END
      AND NOT EXISTS (
        SELECT 1 FROM public.projects p WHERE p.id::text = lower(split_part(o.name, '/', 1))
      )
  LOOP
    IF v_base_url IS NULL THEN
      SELECT r.base_url, r.headers INTO v_base_url, v_headers FROM private.platform_request() r;
      IF v_base_url IS NULL THEN
        RAISE WARNING 'Storage cleanup skipped: missing supabase_url or secret_key in storage_config';
        RETURN 0;
      END IF;
    END IF;

    IF private.storage_object_delete(v_base_url, v_headers, v_object.bucket_id, v_object.name) THEN
      v_count := v_count + 1;
    END IF;
  END LOOP;

  RETURN v_count;
END;
$$;

--------------------------------------------------------------------------------
-- cleanup_project_storage_files: AFTER DELETE trigger for projects
--
-- Deletes every object in the deleted project's folder, its entities' files included. The requests are sent only after the deleting transaction commits. A failure is a WARNING and never stops the delete: the daily job of 600-scheduled-clean-up.sql takes what is left.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cleanup_project_storage_files () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.delete_files_of_deleted_projects(OLD.id);
  RETURN OLD;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Storage cleanup failed for project %: %', OLD.id, SQLERRM;
    RETURN OLD;
END;
$$;

CREATE TRIGGER cleanup_storage_on_delete
AFTER DELETE ON public.projects FOR EACH ROW
EXECUTE FUNCTION public.cleanup_project_storage_files ();

REVOKE
EXECUTE ON FUNCTION private.delete_files_of_deleted_projects (uuid),
public.cleanup_project_storage_files ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

-- =====================================================================
-- Image column update cleanup trigger
-- =====================================================================
--------------------------------------------------------------------------------
-- cleanup_old_image_file: BEFORE UPDATE trigger
--
-- When an entity's `image` changes, deletes the old `path` and `pathDark` objects the NEW row does not use. It acts only when the image column changed.
--
-- Own folder only. An old path is deleted only when it starts with the row's own folder `<OLD.project_id>/<TG_TABLE_NAME>/<OLD.id>/`. A stored path is written by the entity's editor, so without this a candidate could point its image at another candidate's, another table's or another project's public photo and then replace it, and the trigger would delete the victim's file with the secret key. `delete_storage_object` then checks the exact upload convention on top.
--
-- Never a path the NEW row still references. The NEW row's references come from `referenced_storage_paths (to_jsonb (NEW))`: its `image.path`, `image.pathDark` and every answer value's `path` and `pathDark`. So swapping `path` and `pathDark`, changing only `alt`, or moving the photo into an answer deletes nothing. It reads `to_jsonb (NEW)` rather than `NEW.answers` because this trigger is attached to ten tables and only two of them carry `answers`.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cleanup_old_image_file () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  own_folder text;
  still_referenced text[];
  old_path text;
BEGIN
  -- Only act if the image column actually changed
  IF OLD.image IS NOT DISTINCT FROM NEW.image THEN
    RETURN NEW;
  END IF;

  IF OLD.image IS NULL OR jsonb_typeof(OLD.image) <> 'object' THEN
    RETURN NEW;
  END IF;

  own_folder := OLD.project_id::text || '/' || TG_TABLE_NAME || '/' || OLD.id::text || '/';
  still_referenced := public.referenced_storage_paths(to_jsonb(NEW));

  FOR old_path IN
    SELECT DISTINCT candidate_path
    FROM unnest(ARRAY[OLD.image ->> 'path', OLD.image ->> 'pathDark']) AS old_paths (candidate_path)
    WHERE candidate_path IS NOT NULL AND candidate_path <> ''
  LOOP
    IF starts_with(old_path, own_folder) AND NOT (old_path = ANY (still_referenced)) THEN
      PERFORM public.delete_storage_object('public-assets', old_path);
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

-- Attach image cleanup trigger to all entity tables with an image column
CREATE TRIGGER cleanup_image_on_update
BEFORE UPDATE ON public.candidates FOR EACH ROW
EXECUTE FUNCTION public.cleanup_old_image_file ();

CREATE TRIGGER cleanup_image_on_update
BEFORE UPDATE ON public.organizations FOR EACH ROW
EXECUTE FUNCTION public.cleanup_old_image_file ();

CREATE TRIGGER cleanup_image_on_update
BEFORE UPDATE ON public.factions FOR EACH ROW
EXECUTE FUNCTION public.cleanup_old_image_file ();

CREATE TRIGGER cleanup_image_on_update
BEFORE UPDATE ON public.alliances FOR EACH ROW
EXECUTE FUNCTION public.cleanup_old_image_file ();

CREATE TRIGGER cleanup_image_on_update
BEFORE UPDATE ON public.elections FOR EACH ROW
EXECUTE FUNCTION public.cleanup_old_image_file ();

CREATE TRIGGER cleanup_image_on_update
BEFORE UPDATE ON public.constituencies FOR EACH ROW
EXECUTE FUNCTION public.cleanup_old_image_file ();

CREATE TRIGGER cleanup_image_on_update
BEFORE UPDATE ON public.constituency_groups FOR EACH ROW
EXECUTE FUNCTION public.cleanup_old_image_file ();

CREATE TRIGGER cleanup_image_on_update
BEFORE UPDATE ON public.nominations FOR EACH ROW
EXECUTE FUNCTION public.cleanup_old_image_file ();

CREATE TRIGGER cleanup_image_on_update
BEFORE UPDATE ON public.question_categories FOR EACH ROW
EXECUTE FUNCTION public.cleanup_old_image_file ();

CREATE TRIGGER cleanup_image_on_update
BEFORE UPDATE ON public.questions FOR EACH ROW
EXECUTE FUNCTION public.cleanup_old_image_file ();

-- Not an RPC. A trigger fires whatever EXECUTE its function carries, so nothing is lost by revoking it from the API roles.
REVOKE
EXECUTE ON FUNCTION public.cleanup_old_image_file ()
FROM
  PUBLIC,
  anon,
  authenticated;

-- =====================================================================
-- Answer photo cleanup trigger
-- =====================================================================
--------------------------------------------------------------------------------
-- cleanup_old_answer_files: BEFORE UPDATE trigger on candidates and organizations
--
-- When a row's `answers` change, deletes every old answer photo the NEW row does not reference: each `value.path` and `value.pathDark` of an OLD answer whose `value` is an object. That covers a replaced photo, a removed answer key and the key `cascade_question_delete_to_jsonb_answers` strips when a question is deleted.
--
-- Detected by value shape, never by a `questions` join. An answer holds a photo when its `value` is a JSON object (the StoredImage shape `validate_image` accepts); no other answer type stores an object there. Asking `questions.type = 'image'` instead would miss the cascade case: the strip is an UPDATE run by an AFTER DELETE trigger on `questions`, so the question row is already gone when this trigger sees the change.
--
-- The same two limits as `cleanup_old_image_file`. An old path is deleted only when it starts with the row's own folder `<OLD.project_id>/<TG_TABLE_NAME>/<OLD.id>/`, so an answer pointed at another entity's or project's photo can never get it deleted, and only when `referenced_storage_paths (to_jsonb (NEW))` does not return it, so a photo moved into `image` or into another answer stays. `delete_storage_object` then checks the bucket and the exact upload convention on top.
--
-- BEFORE UPDATE is safe because no BEFORE UPDATE trigger on either table assigns `NEW.answers` or `NEW.image` (`enforce_entity_immutability`, `enforce_external_id_immutability`, `update_updated_at`, `validate_answers_jsonb` and `cleanup_old_image_file` only read or raise), so the NEW row seen here is the row that is written; if the statement later fails, its enqueued request is rolled back with it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cleanup_old_answer_files () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  own_folder text;
  still_referenced text[];
  old_path text;
BEGIN
  -- Only act if the answers column actually changed
  IF OLD.answers IS NOT DISTINCT FROM NEW.answers THEN
    RETURN NEW;
  END IF;

  own_folder := OLD.project_id::text || '/' || TG_TABLE_NAME || '/' || OLD.id::text || '/';
  still_referenced := public.referenced_storage_paths(to_jsonb(NEW));

  FOR old_path IN
    SELECT unnest(public.referenced_storage_paths(jsonb_build_object('answers', OLD.answers)))
  LOOP
    IF starts_with(old_path, own_folder) AND NOT (old_path = ANY (still_referenced)) THEN
      PERFORM public.delete_storage_object('public-assets', old_path);
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

-- Attach answer photo cleanup trigger to the two tables that carry answers
CREATE TRIGGER cleanup_answer_files_on_update
BEFORE UPDATE ON public.candidates FOR EACH ROW
EXECUTE FUNCTION public.cleanup_old_answer_files ();

CREATE TRIGGER cleanup_answer_files_on_update
BEFORE UPDATE ON public.organizations FOR EACH ROW
EXECUTE FUNCTION public.cleanup_old_answer_files ();

-- Not an RPC. A trigger fires whatever EXECUTE its function carries, so nothing is lost by revoking it from the API roles.
REVOKE
EXECUTE ON FUNCTION public.cleanup_old_answer_files ()
FROM
  PUBLIC,
  anon,
  authenticated;

-- Note: the cleanup triggers need supabase_url and secret_key in storage_config. seed.sql writes the local stack's values, and the bootstrap script `infra/scripts/bootstrap.sql` writes a deployment's.
-- =====================================================================
-- Upload limits: the limits on a stored object and on where a row names it
-- =====================================================================
--------------------------------------------------------------------------------
-- private.enforce_upload_limits: BEFORE INSERT OR UPDATE trigger on storage.objects
--
-- Refuses an object of the two buckets that is larger than its limit or of a type that is not allowed. Storage writes the row as its own role, past the row-level policies: first with the declared `contentLength` and `mimetype`, then with the stored `size`. Each write is judged by the larger figure it carries, so an upload is refused before its bytes are kept wherever Storage declares the length first. The type is the one the uploader declares, without its parameters.
--
-- At a slot's path the limit is the slot's and the type one of the five raster image types. At every other path, an administrator's upload or the service role's, the type decides the limit: a raster image, a PDF and an MP4 or WebM video 20 MiB, which is the most a bucket takes, an SVG image 1 MiB, a WOFF2 font 2 MiB, WebVTT captions 1 MiB, and any other type is refused. There a row is judged only when the write sets or changes its metadata, so an object stored earlier can still be moved or read.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.enforce_upload_limits () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_max bigint;
  v_type text := lower(btrim(split_part(COALESCE(NEW.metadata ->> 'mimetype', ''), ';', 1)));
  v_raster boolean := v_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif');
  v_slot boolean;
BEGIN
  IF NEW.metadata IS NULL OR NEW.bucket_id NOT IN ('public-assets', 'private-assets') THEN
    RETURN NEW;
  END IF;

  SELECT s.max_bytes INTO v_max FROM private.upload_slots s WHERE s.path = NEW.name;
  v_slot := FOUND;

  IF NOT v_slot THEN
    IF TG_OP = 'UPDATE' AND NEW.metadata IS NOT DISTINCT FROM OLD.metadata THEN
      RETURN NEW;
    END IF;
    v_max := CASE
      WHEN v_raster OR v_type IN ('application/pdf', 'video/mp4', 'video/webm') THEN 20971520
      WHEN v_type = 'image/svg+xml' THEN 1048576
      WHEN v_type = 'font/woff2' THEN 2097152
      WHEN v_type = 'text/vtt' THEN 1048576
    END;
  END IF;

  IF (v_slot AND NOT v_raster) OR v_max IS NULL THEN
    RAISE EXCEPTION 'The file is not of an allowed type' USING ERRCODE = '22023';
  END IF;

  IF COALESCE((NEW.metadata ->> 'size')::bigint, (NEW.metadata ->> 'contentLength')::bigint, 0) > v_max THEN
    RAISE EXCEPTION 'The file is larger than the % bytes allowed', v_max USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.enforce_upload_limits ()
FROM
  PUBLIC,
  anon,
  authenticated;

CREATE TRIGGER enforce_upload_limits
BEFORE INSERT OR UPDATE ON storage.objects FOR EACH ROW
EXECUTE FUNCTION private.enforce_upload_limits ();

--------------------------------------------------------------------------------
-- private.validate_upload_slot_field: BEFORE INSERT OR UPDATE trigger on the entity tables
--
-- Refuses a row that names a slot's path anywhere but in the field the slot was issued for: the image of the slot's entity for an `image` slot, that entity's answer to the slot's question otherwise. Without it a file stored under one field's limit could be named in another. A path with no slot is not judged.
--
-- It fires on an insert and on an update that names `image` or, where the table has the column, `answers`: no other column holds a path.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.validate_upload_slot_field () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.referenced_storage_fields(to_jsonb(NEW)) AS named
    JOIN private.upload_slots s ON s.path = named.path
    WHERE s.entity_id <> NEW.id OR s.field <> named.field
  ) THEN
    RAISE EXCEPTION 'A stored file is named in another field than the one it was uploaded for' USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.validate_upload_slot_field ()
FROM
  PUBLIC,
  anon,
  authenticated;

CREATE TRIGGER validate_upload_slot_field
BEFORE INSERT OR UPDATE OF image,
answers ON public.candidates FOR EACH ROW
EXECUTE FUNCTION private.validate_upload_slot_field ();

CREATE TRIGGER validate_upload_slot_field
BEFORE INSERT OR UPDATE OF image,
answers ON public.organizations FOR EACH ROW
EXECUTE FUNCTION private.validate_upload_slot_field ();

CREATE TRIGGER validate_upload_slot_field
BEFORE INSERT OR UPDATE OF image ON public.factions FOR EACH ROW
EXECUTE FUNCTION private.validate_upload_slot_field ();

CREATE TRIGGER validate_upload_slot_field
BEFORE INSERT OR UPDATE OF image ON public.alliances FOR EACH ROW
EXECUTE FUNCTION private.validate_upload_slot_field ();

--------------------------------------------------------------------------------
-- private.validate_question_upload_limit: BEFORE INSERT OR UPDATE trigger on public.questions
--
-- An image question may lower the most bytes of an upload to its answers in `custom_data.maxUploadBytes`. The value is absent, null or a whole number from 1 to 20971520, the most a bucket takes; any other is refused with 22023, for every writer. It is judged on an insert and when the type or the value changes, so a question stored with another value stays editable until that value is edited. public.request_upload_slot reads it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.validate_question_upload_limit () RETURNS TRIGGER LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_limit jsonb := NEW.custom_data -> 'maxUploadBytes';
BEGIN
  IF NEW.type <> 'image' OR v_limit IS NULL OR v_limit = 'null'::jsonb THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.type = NEW.type AND OLD.custom_data -> 'maxUploadBytes' IS NOT DISTINCT FROM v_limit THEN
    RETURN NEW;
  END IF;

  IF jsonb_typeof(v_limit) <> 'number' OR (v_limit #>> '{}') !~ '^[0-9]{1,8}$' THEN
    RAISE EXCEPTION 'An image question''s maxUploadBytes must be a whole number of bytes from 1 to 20971520' USING ERRCODE = '22023';
  END IF;

  IF (v_limit #>> '{}')::bigint NOT BETWEEN 1 AND 20971520 THEN
    RAISE EXCEPTION 'An image question''s maxUploadBytes must be a whole number of bytes from 1 to 20971520' USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.validate_question_upload_limit ()
FROM
  PUBLIC,
  anon,
  authenticated;

CREATE TRIGGER validate_question_upload_limit
BEFORE INSERT OR UPDATE OF custom_data,
type ON public.questions FOR EACH ROW
EXECUTE FUNCTION private.validate_question_upload_limit ();
