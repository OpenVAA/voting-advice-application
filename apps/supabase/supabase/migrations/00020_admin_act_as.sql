--------------------------------------------------------------------------------
-- An administrator acts as a contestant in the Contestant App: the admin reads, and the audit of the contestant writers
--
-- WHAT IT ADDS. public.admin_get_entity_user_data(uuid, entity_type, uuid), public.admin_get_entity_nominations(uuid, entity_type, uuid) and public.admin_get_nomination_parent_options(uuid, entity_type, uuid, jsonb): what get_entity_user_data, get_entity_nominations and get_nomination_parent_options answer an entity's own editor, answered instead to a caller who holds `project.edit_entities` (the row) or `project.edit_nominations` (the nominations and the parent options) on the entity's project, with the row's `confirmed` added. EXECUTE on each is revoked from PUBLIC and anon and granted to authenticated. private.entity_nominations_projection and private.nomination_parent_options_projection, the two projections the editor and the admin reads return after their own gate, executable by no API role. The audit action `profile.write`.
--
-- WHAT IT CHANGES. public.get_entity_nominations and public.get_nomination_parent_options return the projections through the two private functions; their gates and answers are unchanged. public.upsert_answers, public.update_entity_properties and public.set_entity_nominations record a write that changed something, by a caller who holds no editor grant on the entity and holds the project's admin permission, as one row of public.admin_audit_log through private.audit_record: `answers.write` with the changed question ids, `profile.write` with the changed columns, `nominations.write` with the inserted, updated and deleted nomination ids. Their signatures, refusals and answers are unchanged, and their REVOKE and GRANT are applied again. The CHECK admin_audit_log_action_check admits `profile.write`.
--
-- WHAT IT LEAVES. Every table, policy and trigger, the locks' bypass for a holder of the project's admin permission, the version guards, and every other function.
--------------------------------------------------------------------------------

ALTER TABLE public.admin_audit_log
DROP CONSTRAINT admin_audit_log_action_check,
ADD CONSTRAINT admin_audit_log_action_check CHECK (
    action IN (
      'entity.update',
      'entity.confirm',
      'entity.unconfirm',
      'entity.image',
      'address.change',
      'link.send',
      'link.copy',
      'invitation.reissue',
      'invitation.address',
      'invitation.create',
      'editor.detach',
      'identifier.reveal',
      'answers.write',
      'nominations.write',
      'profile.write'
    )
  );

--------------------------------------------------------------------------------
-- entity_nominations_projection: the nominations of one candidate or organization, each with the parent it stands under
--
-- The projection get_entity_nominations and admin_get_entity_nominations return, stated once: their gates differ and their answers do not. It asks no authority question, so only those two call it, after their own gate, and no API role holds EXECUTE. The keys are described at get_entity_nominations below.
--
-- SECURITY DEFINER because a parent is returned where the caller's own SELECT policies refuse both its nomination and its entity row.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.entity_nominations_projection (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', n.id,
          'election_id', n.election_id, 'election_name', e.name,
          'constituency_id', n.constituency_id, 'constituency_name', c.name,
          'election_round', n.election_round, 'election_symbol', n.election_symbol,
          'confirmed', n.confirmed, 'custom_data', n.custom_data, 'updated_at', n.updated_at,
          'writable', private.nomination_writable(n, e, p_entity_type),
          'parent', CASE WHEN p.id IS NULL THEN NULL ELSE jsonb_build_object(
            'entity_type', p.entity_type,
            'entity_id', COALESCE(p.organization_id, p.faction_id, p.alliance_id),
            'name', COALESCE(po.name, pf.name, pa.name),
            'short_name', COALESCE(po.short_name, pf.short_name, pa.short_name)) END)
        ORDER BY n.sort_order NULLS LAST, n.id)
      FROM public.nominations n
      JOIN public.elections e ON e.id = n.election_id
      JOIN public.constituencies c ON c.id = n.constituency_id
      LEFT JOIN public.nominations p ON p.id = n.parent_nomination_id
      LEFT JOIN public.organizations po ON po.id = p.organization_id
      LEFT JOIN public.factions pf ON pf.id = p.faction_id
      LEFT JOIN public.alliances pa ON pa.id = p.alliance_id
      WHERE n.project_id = p_project_id
        AND (
          (p_entity_type = 'candidate' AND n.candidate_id = p_entity_id)
          OR (p_entity_type = 'organization' AND n.organization_id = p_entity_id)
        )
    ),
    '[]'::jsonb
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.entity_nominations_projection (uuid, public.entity_type, uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- get_entity_nominations: the nominations of ONE entity the caller edits, each with the parent it stands under
--
-- Returns a jsonb array holding one object per nomination of the candidate or organization named by p_entity_type and p_entity_id in p_project_id, confirmed or not, ordered by sort_order with nulls last and then by id. An entity with no nomination gets an empty array.
--
-- The gate is the caller's own `(entity, <type>, <id>, editor)` grant, read from public.grants through private.caller_entity_ids. That is the lookup get_entity_user_data uses, so the two agree on whose entity it is. `user_can` is not asked: it answers yes for project, account and global admins, and through the child-nominee hop for the editor of a parent organization, who would then learn which other parties its candidate stands for. An administrator asks admin_get_entity_nominations. Only candidates and organizations are served: a faction or an alliance is refused even to its own editor.
--
-- The entity is named by its type and id together, because the entity tables have independent primary keys and one uuid can name a candidate and an organization at once. The type selects the one foreign key matched, so the nominations of the other entity carrying that id are not returned. No parameter carries a DEFAULT: the project, the type and the id are each stated by the caller.
--
-- The projection is an ALLOW-LIST built key by key, not `to_jsonb(row) - <deny-list>`: `id`, `election_id`, `election_name`, `constituency_id`, `constituency_name`, `election_round`, `election_symbol`, `confirmed`, `custom_data`, `updated_at`, `writable` and `parent`. The two names are the localized `name` columns as stored. `writable` is private.nomination_writable for the nomination: whether `set_entity_nominations` may write it. `updated_at` is what `set_entity_nominations` is given back, for each writable nomination, to tell the nominations its caller read from the ones stored when it writes. `parent` is a JSON null when the nomination has none, and otherwise an object of exactly `entity_type`, `entity_id`, `name` and `short_name` of the entity the parent nomination nominates. Withheld: `created_by`, every other column of the parent entity and every column of the parent's nomination.
--
-- Returns NULL -- never raises -- when a parameter is NULL, when the type is not served, and when the caller holds no editor grant on the named entity in the named project, which covers another user's entity, an entity of another project and an id that does not exist. The answer therefore does not distinguish "does not exist" from "not yours", and NULL is a different answer from the empty array. The condition refuses on anything other than a positive match, so a NULL comparison refuses too.
--
-- SECURITY DEFINER because a parent is returned where the caller's own SELECT policies refuse both its nomination and its entity row: an unconfirmed parent, and any parent in a project that is not open for voters. search_path is pinned as on every definer function in this schema. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_entity_nominations (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_entity_type IS NULL OR p_entity_id IS NULL
     OR (
       p_entity_type IN ('candidate', 'organization')
       AND p_entity_id IN (SELECT private.caller_entity_ids(p_project_id, p_entity_type))
     ) IS NOT TRUE THEN
    RETURN NULL;
  END IF;

  RETURN private.entity_nominations_projection(p_project_id, p_entity_type, p_entity_id);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.get_entity_nominations (uuid, public.entity_type, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.get_entity_nominations (uuid, public.entity_type, uuid) TO authenticated;

--------------------------------------------------------------------------------
-- nomination_parent_options_projection: the entities one candidate or organization may name as its parent
--
-- The projection get_nomination_parent_options and admin_get_nomination_parent_options return, stated once, together with the check of p_contests: NULL for contests that are not a JSON array of at most 1000 objects, each naming an `election_id` and a `constituency_id` that read as uuids. It asks no authority question, so only those two call it, after their own gate, and no API role holds EXECUTE. The keys are described at get_nomination_parent_options below.
--
-- SECURITY DEFINER because an entity's editor cannot read the project's organizations and alliances through its own SELECT policies.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_parent_options_projection (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_contests jsonb
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF jsonb_typeof(p_contests) IS DISTINCT FROM 'array' OR jsonb_array_length(p_contests) > 1000 THEN
    RETURN NULL;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_contests) AS m (contest)
    WHERE (
      jsonb_typeof(m.contest) = 'object'
      AND jsonb_typeof(m.contest -> 'election_id') = 'string'
      AND jsonb_typeof(m.contest -> 'constituency_id') = 'string'
      AND pg_input_is_valid(m.contest ->> 'election_id', 'uuid')
      AND pg_input_is_valid(m.contest ->> 'constituency_id', 'uuid')
    ) IS NOT TRUE
  ) THEN
    RETURN NULL;
  END IF;

  RETURN COALESCE(
    (
      WITH asked AS (
        SELECT k.election_id, k.constituency_id, e.current_round, min(k.ord) AS ord
        FROM (
          SELECT (m.contest ->> 'election_id')::uuid AS election_id,
                 (m.contest ->> 'constituency_id')::uuid AS constituency_id,
                 m.ord
          FROM jsonb_array_elements(p_contests) WITH ORDINALITY AS m (contest, ord)
        ) k
        JOIN public.elections e ON e.id = k.election_id AND e.project_id = p_project_id
        GROUP BY k.election_id, k.constituency_id, e.current_round
      ),
      listed AS (
        SELECT 'organization'::public.entity_type AS entity_type,
               o.id, o.name, o.short_name, o.color, o.image, o.sort_order
        FROM public.organizations o
        WHERE p_entity_type = 'candidate' AND o.project_id = p_project_id AND o.confirmed
        UNION ALL
        SELECT 'alliance'::public.entity_type AS entity_type,
               a.id, a.name, a.short_name, a.color, a.image, a.sort_order
        FROM public.alliances a
        WHERE p_entity_type = 'organization' AND a.project_id = p_project_id
      )
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', l.id, 'entity_type', l.entity_type,
          'name', l.name, 'short_name', l.short_name, 'color', l.color, 'image', l.image,
          'nominated', COALESCE(
            (
              SELECT jsonb_agg(
                jsonb_build_object('election_id', k.election_id, 'constituency_id', k.constituency_id)
                ORDER BY k.ord)
              FROM asked k
              WHERE private.nomination_exists_in_contest(
                l.entity_type, l.id, k.election_id, k.constituency_id, k.current_round)
            ),
            '[]'::jsonb))
        ORDER BY l.sort_order NULLS LAST, l.id)
      FROM listed l
    ),
    '[]'::jsonb
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.nomination_parent_options_projection (uuid, public.entity_type, uuid, jsonb)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- get_nomination_parent_options: the entities ONE entity the caller edits may name as its parent
--
-- Returns a jsonb array holding one object per entity the candidate or organization named by p_entity_type and p_entity_id may stand under in p_project_id: for a candidate every confirmed organization of the project, for an organization every alliance of the project, confirmed or not. The array is ordered by sort_order with nulls last and then by id. A project that holds no such entity gets an empty array.
--
-- The gate is the one get_entity_nominations asks: the caller's own `(entity, <type>, <id>, editor)` grant, read from public.grants through private.caller_entity_ids, which keeps only entities that lie in p_project_id. The project whose entities are listed is therefore always one in which the caller edits the named entity: p_project_id selects among the caller's own grants and cannot point the read at another project. `user_can` is not asked, so a project admin and the editor of a parent organization are refused; an administrator asks admin_get_nomination_parent_options. Only candidates and organizations are served: a faction stands under the organization it belongs to and an alliance under nothing.
--
-- No parameter carries a DEFAULT: the project, the type, the id and the contests are each stated by the caller. p_contests is a JSON array of objects, each naming an `election_id` and a `constituency_id`; any other key of such an object is not read. An empty array is admitted.
--
-- The projection is an ALLOW-LIST built key by key, not `to_jsonb(row) - <deny-list>`: `id`, `entity_type`, `name`, `short_name`, `color`, `image` and `nominated`. `name`, `short_name`, `color` and `image` are the columns as stored, a JSON null where the column is NULL. `nominated` is a JSON array of `{election_id, constituency_id}` objects: those of the asked contests at which the option holds a nomination at the election's current_round, each once, in the order asked. A contest whose election is not one of p_project_id is never among them. Withheld: answers, custom_data, info, external_id, confirmed, subtype, sort_order, project_id, the two timestamps and every column of the option's nominations.
--
-- Returns NULL -- never raises -- when one of the first three parameters is NULL, when the type is not served, when the caller holds no editor grant on the named entity in the named project, and when p_contests is NULL, is not a JSON array, holds more than 1000 members, the most nominations a writer takes in one call, or holds a member that is not an object whose `election_id` and `constituency_id` are strings that read as uuids. NULL is a refusal and a different answer from the empty array, which says that the project lists nothing the entity may name. Each condition refuses on anything other than a positive match, so a NULL comparison refuses too.
--
-- SECURITY DEFINER because an entity's editor cannot read the project's organizations and alliances through its own SELECT policies -- none of them in a project that is not open for voters, and nowhere one that has no confirmed nomination -- and a policy that admitted those rows would return every column of them. search_path is pinned as on every definer function in this schema. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_nomination_parent_options (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_contests jsonb
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_entity_type IS NULL OR p_entity_id IS NULL
     OR (
       p_entity_type IN ('candidate', 'organization')
       AND p_entity_id IN (SELECT private.caller_entity_ids(p_project_id, p_entity_type))
     ) IS NOT TRUE THEN
    RETURN NULL;
  END IF;

  RETURN private.nomination_parent_options_projection(p_project_id, p_entity_type, p_entity_id, p_contests);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.get_nomination_parent_options (uuid, public.entity_type, uuid, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.get_nomination_parent_options (uuid, public.entity_type, uuid, jsonb) TO authenticated;

--------------------------------------------------------------------------------
-- admin_get_entity_user_data: the editable row of ONE entity of a project the caller administers, or no row
--
-- The row get_entity_user_data returns the entity's own editor, plus `confirmed`, for a caller who holds `project.edit_entities` on p_project_id: a global admin, an admin of the project's account, a project admin or a project editor. It is what the Contestant App reads when an administrator acts as a contestant, so the editing screens show the row the contestant would see, at the version the next write passes as p_expected_version.
--
-- Returns no row -- never raises -- to a caller without that permission on the project, which covers the entity's own editor, for an entity that is not in p_project_id, a type that does not match the id and an id that does not exist. A faction or an alliance has no arm and returns no row.
--
-- SECURITY INVOKER: the row comes back only when the caller's own row-level security admits it too. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_get_entity_user_data (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS TABLE (
  id uuid,
  project_id uuid,
  name jsonb,
  short_name jsonb,
  info jsonb,
  color jsonb,
  image jsonb,
  sort_order integer,
  subtype text,
  custom_data jsonb,
  answers jsonb,
  first_name text,
  last_name text,
  updated_at timestamptz,
  confirmed boolean
) LANGUAGE sql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
  SELECT c.id, c.project_id, NULL::jsonb, c.short_name, c.info,
         c.color, c.image, c.sort_order, c.subtype,
         c.custom_data, c.answers,
         c.first_name, c.last_name, c.updated_at, c.confirmed
  FROM public.candidates c
  WHERE p_entity_type = 'candidate'
    AND c.id = p_entity_id
    AND c.project_id = p_project_id
    AND COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false)
  UNION ALL
  SELECT o.id, o.project_id, o.name, o.short_name, o.info,
         o.color, o.image, o.sort_order, o.subtype,
         o.custom_data, o.answers,
         NULL::text, NULL::text, o.updated_at, o.confirmed
  FROM public.organizations o
  WHERE p_entity_type = 'organization'
    AND o.id = p_entity_id
    AND o.project_id = p_project_id
    AND COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false);
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_get_entity_user_data (uuid, public.entity_type, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_get_entity_user_data (uuid, public.entity_type, uuid) TO authenticated;

--------------------------------------------------------------------------------
-- admin_get_entity_nominations: the nominations of ONE entity of a project the caller administers
--
-- The array get_entity_nominations returns the entity's own editor, from private.entity_nominations_projection, for a caller who holds `project.edit_nominations` on p_project_id when the candidate or organization named lies in that project.
--
-- Returns NULL -- never raises -- when a parameter is NULL, when the type is not served, when the entity is not in p_project_id or does not exist, and to a caller without the permission, which covers the entity's own editor. Each condition refuses on anything other than a positive match.
--
-- SECURITY DEFINER for the projection's reason: a parent is returned where the caller's own SELECT policies may refuse it. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_get_entity_nominations (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_entity_type IS NULL OR p_entity_id IS NULL
     OR (
       p_entity_type IN ('candidate', 'organization')
       AND private.entity_project_id(p_entity_type, p_entity_id) = p_project_id
       AND COALESCE(public.user_can('project', p_project_id, 'project.edit_nominations'), false)
     ) IS NOT TRUE THEN
    RETURN NULL;
  END IF;

  RETURN private.entity_nominations_projection(p_project_id, p_entity_type, p_entity_id);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_get_entity_nominations (uuid, public.entity_type, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_get_entity_nominations (uuid, public.entity_type, uuid) TO authenticated;

--------------------------------------------------------------------------------
-- admin_get_nomination_parent_options: the entities ONE entity of a project the caller administers may name as its parent
--
-- The array get_nomination_parent_options returns the entity's own editor, from private.nomination_parent_options_projection, for a caller who holds `project.edit_nominations` on p_project_id when the candidate or organization named lies in that project. The options are the contestant's, not every entity an administrator could name, so the editing screens offer what the contestant would be offered.
--
-- Returns NULL -- never raises -- when one of the first three parameters is NULL, when the type is not served, when the entity is not in p_project_id or does not exist, to a caller without the permission, which covers the entity's own editor, and for contests the projection refuses.
--
-- SECURITY DEFINER for the projection's reason. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_get_nomination_parent_options (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_contests jsonb
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_entity_type IS NULL OR p_entity_id IS NULL
     OR (
       p_entity_type IN ('candidate', 'organization')
       AND private.entity_project_id(p_entity_type, p_entity_id) = p_project_id
       AND COALESCE(public.user_can('project', p_project_id, 'project.edit_nominations'), false)
     ) IS NOT TRUE THEN
    RETURN NULL;
  END IF;

  RETURN private.nomination_parent_options_projection(p_project_id, p_entity_type, p_entity_id, p_contests);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_get_nomination_parent_options (uuid, public.entity_type, uuid, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_get_nomination_parent_options (uuid, public.entity_type, uuid, jsonb) TO authenticated;

--------------------------------------------------------------------------------
-- upsert_answers: atomic answer write for a single entity, guarded by the row's version
--
-- The entity is named by its type and id together, because the entity tables have independent primary keys and one UUID can name a candidate and an organization at once. The type selects the one table written: 'candidate' writes public.candidates and 'organization' writes public.organizations, the only two tables carrying an answers column. Any other type, and a NULL type, raises before any table is written.
--
-- p_expected_version is the `updated_at` the caller read, from get_entity_user_data or from the previous write's answer. The write is made only while the row still holds it. p_overwrite = true replaces the stored answers with p_answers; otherwise p_answers is merged over them. Either way, keys whose value is JSON null are dropped.
--
-- Returns `{ "answers", "updated_at" }`: the answers as stored and the row's new version, which the caller's next write of the entity passes as p_expected_version.
--
-- Refusals, asked in this order so each code names one cause:
-- - SQLSTATE 22023 when p_expected_version is NULL.
-- - While the entity's project's contestant editing is `locked` (`private.project_contestant_editing`), a caller that does not hold `project.edit_entities` on the project is refused before any table is written, with SQLSTATE OV002 and `upsert_answers: answers are locked in this project`. The entity's project is read as the caller: an entity the caller cannot read is not judged here.
-- - When no row was written, the row's `updated_at` is read as the caller sees it: a row the caller cannot read, or no row, raises `Entity not found or access denied: <id>`; a row holding another version raises SQLSTATE OV007 and `upsert_answers: the entity has changed since it was read`; a row still holding the version was refused by its policies and raises 42501. OV007 therefore means only that a newer row exists.
--
-- A write that changed an answer, by a caller who does not hold an editor grant on the entity and holds `project.edit_entities` on its project, adds one `answers.write` row to public.admin_audit_log through private.audit_record, naming the question ids whose answer changed and never a value. The caller's grants alone decide it, so a direct call is recorded as a call from the application is. An unchanged write and a refused one add no row. A caller without `project.edit_entities` is not recorded, so the audit, which refuses such a caller, never refuses a write.
--
-- SECURITY INVOKER: the UPDATE is gated by the named table's RLS policies, so a caller can update only the answers of an entity those policies let them edit. A project editor and a project admin pass the lock and write as they do for a direct update.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.upsert_answers (
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_answers jsonb,
  p_expected_version timestamptz,
  p_overwrite boolean DEFAULT false
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_answers jsonb;
  v_old jsonb;
  v_changed text[];
  v_project_id uuid;
  v_version timestamptz;
BEGIN
  IF p_expected_version IS NULL THEN
    RAISE EXCEPTION 'upsert_answers: p_expected_version is required'
      USING ERRCODE = '22023';
  END IF;

  v_project_id := CASE p_entity_type
    WHEN 'candidate' THEN (SELECT c.project_id FROM public.candidates c WHERE c.id = p_entity_id)
    WHEN 'organization' THEN (SELECT o.project_id FROM public.organizations o WHERE o.id = p_entity_id)
  END;

  IF v_project_id IS NOT NULL
     AND private.project_contestant_editing(v_project_id) = 'locked'
     AND NOT COALESCE(public.user_can('project', v_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'upsert_answers: answers are locked in this project'
      USING ERRCODE = 'OV002';
  END IF;

  -- The answers the write replaces: the version guard below writes only this row, so the read is exact.
  v_old := CASE p_entity_type
    WHEN 'candidate' THEN (SELECT c.answers FROM public.candidates c WHERE c.id = p_entity_id AND c.updated_at = p_expected_version)
    WHEN 'organization' THEN (SELECT o.answers FROM public.organizations o WHERE o.id = p_entity_id AND o.updated_at = p_expected_version)
  END;

  CASE p_entity_type
    WHEN 'candidate' THEN
      UPDATE public.candidates
      SET answers = (
        SELECT COALESCE(jsonb_object_agg(k, v), '{}'::jsonb)
        FROM jsonb_each(
          CASE WHEN p_overwrite THEN '{}'::jsonb ELSE COALESCE(public.candidates.answers, '{}'::jsonb) END
          || COALESCE(p_answers, '{}'::jsonb)
        ) AS t(k, v)
        WHERE v IS NOT NULL AND v != 'null'::jsonb
      )
      WHERE id = p_entity_id
        AND updated_at = p_expected_version
      RETURNING public.candidates.answers, public.candidates.updated_at INTO v_answers, v_version;
    WHEN 'organization' THEN
      UPDATE public.organizations
      SET answers = (
        SELECT COALESCE(jsonb_object_agg(k, v), '{}'::jsonb)
        FROM jsonb_each(
          CASE WHEN p_overwrite THEN '{}'::jsonb ELSE COALESCE(public.organizations.answers, '{}'::jsonb) END
          || COALESCE(p_answers, '{}'::jsonb)
        ) AS t(k, v)
        WHERE v IS NOT NULL AND v != 'null'::jsonb
      )
      WHERE id = p_entity_id
        AND updated_at = p_expected_version
      RETURNING public.organizations.answers, public.organizations.updated_at INTO v_answers, v_version;
    ELSE
      RAISE EXCEPTION 'Entity type % has no answers', p_entity_type;
  END CASE;

  IF v_version IS NULL THEN
    PERFORM private.entity_write_refused('upsert_answers', p_entity_type, p_entity_id, p_expected_version);
  END IF;

  SELECT COALESCE(array_agg(k ORDER BY k), '{}'::text[])
  INTO v_changed
  FROM (
    SELECT jsonb_object_keys(COALESCE(v_old, '{}'::jsonb)) AS k
    UNION
    SELECT jsonb_object_keys(COALESCE(v_answers, '{}'::jsonb))
  ) AS keys
  WHERE (v_old -> k) IS DISTINCT FROM (v_answers -> k);

  IF cardinality(v_changed) > 0
     AND NOT p_entity_id = ANY (ARRAY(SELECT private.caller_entity_ids(v_project_id, p_entity_type)))
     AND COALESCE(public.user_can('project', v_project_id, 'project.edit_entities'), false) THEN
    PERFORM private.audit_record(v_project_id, p_entity_type, p_entity_id, 'answers.write', v_changed);
  END IF;

  RETURN jsonb_build_object('answers', v_answers, 'updated_at', v_version);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.upsert_answers (
  public.entity_type,
  uuid,
  jsonb,
  timestamptz,
  boolean
)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.upsert_answers (
  public.entity_type,
  uuid,
  jsonb,
  timestamptz,
  boolean
) TO authenticated;

--------------------------------------------------------------------------------
-- update_entity_properties: an entity's editor's write of its names, image and colour, guarded by the row's version
--
-- p_properties is an object of the columns to set. A candidate takes `first_name` and `last_name` (strings) and `image` (an object or null); an organization takes `name`, `short_name` and `image` (an object or null) and `color` (an object or null). These are the columns the contestant application writes and the column grants admit. A key the object does not hold keeps its stored value.
--
-- p_expected_version is the `updated_at` the caller read, as for upsert_answers. Returns an object of the columns given, as stored, and `updated_at`, the row's new version.
--
-- Refusals, asked in this order so each code names one cause:
-- - SQLSTATE 22023: a NULL version, properties that are not an object or hold a key the type does not take or a value of another shape, and an entity type other than candidate and organization.
-- - OV002 and `update_entity_properties: editing is locked in this project`, while the project's contestant editing is `locked`, for a caller that does not hold `project.edit_entities` on the project, before anything is written.
-- - When no row was written, as upsert_answers: not found, OV007 for a row holding another version, 42501 for a row its policies refused.
-- - enforce_entity_immutability still applies: a changed name of a confirmed entity is refused with OV001.
--
-- A write that changed a column, by a caller who does not hold an editor grant on the entity and holds `project.edit_entities` on its project, adds one `profile.write` row to public.admin_audit_log through private.audit_record, naming the changed columns and never a value, as upsert_answers does for answers.
--
-- SECURITY INVOKER: the row is written as the caller, so the entity tables' policies, column grants and triggers decide as they do for a direct update.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_entity_properties (
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_properties jsonb,
  p_expected_version timestamptz
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_allowed text[];
  v_key text;
  v_project_id uuid;
  v_old jsonb;
  v_row jsonb;
  v_changed text[];
BEGIN
  IF p_expected_version IS NULL THEN
    RAISE EXCEPTION 'update_entity_properties: p_expected_version is required'
      USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(p_properties) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'update_entity_properties: p_properties must be an object'
      USING ERRCODE = '22023';
  END IF;

  v_allowed := CASE p_entity_type
    WHEN 'candidate' THEN ARRAY['first_name', 'last_name', 'image']
    WHEN 'organization' THEN ARRAY['name', 'short_name', 'image', 'color']
  END;

  IF v_allowed IS NULL THEN
    RAISE EXCEPTION 'update_entity_properties: the entity type must be candidate or organization'
      USING ERRCODE = '22023';
  END IF;

  FOR v_key IN SELECT jsonb_object_keys(p_properties) LOOP
    IF NOT v_key = ANY (v_allowed) THEN
      RAISE EXCEPTION 'update_entity_properties: % is not a column this function sets', v_key
        USING ERRCODE = '22023';
    END IF;

    IF NOT (CASE
      WHEN v_key IN ('first_name', 'last_name') THEN jsonb_typeof(p_properties -> v_key) = 'string'
      ELSE jsonb_typeof(p_properties -> v_key) IN ('object', 'null')
    END) THEN
      RAISE EXCEPTION 'update_entity_properties: the value of % has the wrong shape', v_key
        USING ERRCODE = '22023';
    END IF;
  END LOOP;

  v_project_id := CASE p_entity_type
    WHEN 'candidate' THEN (SELECT c.project_id FROM public.candidates c WHERE c.id = p_entity_id)
    WHEN 'organization' THEN (SELECT o.project_id FROM public.organizations o WHERE o.id = p_entity_id)
  END;

  IF v_project_id IS NOT NULL
     AND private.project_contestant_editing(v_project_id) = 'locked'
     AND NOT COALESCE(public.user_can('project', v_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'update_entity_properties: editing is locked in this project'
      USING ERRCODE = 'OV002';
  END IF;

  -- The columns the write replaces: the version guard below writes only this row, so the read is exact.
  v_old := CASE p_entity_type
    WHEN 'candidate' THEN (
      SELECT jsonb_build_object('first_name', c.first_name, 'last_name', c.last_name, 'image', c.image)
      FROM public.candidates c WHERE c.id = p_entity_id AND c.updated_at = p_expected_version)
    WHEN 'organization' THEN (
      SELECT jsonb_build_object('name', o.name, 'short_name', o.short_name, 'image', o.image, 'color', o.color)
      FROM public.organizations o WHERE o.id = p_entity_id AND o.updated_at = p_expected_version)
  END;

  CASE p_entity_type
    WHEN 'candidate' THEN
      UPDATE public.candidates c
      SET
        first_name = CASE WHEN p_properties ? 'first_name' THEN p_properties ->> 'first_name' ELSE c.first_name END,
        last_name = CASE WHEN p_properties ? 'last_name' THEN p_properties ->> 'last_name' ELSE c.last_name END,
        image = CASE WHEN p_properties ? 'image' THEN NULLIF(p_properties -> 'image', 'null'::jsonb) ELSE c.image END
      WHERE c.id = p_entity_id
        AND c.updated_at = p_expected_version
      RETURNING jsonb_build_object('first_name', c.first_name, 'last_name', c.last_name, 'image', c.image, 'updated_at', c.updated_at)
      INTO v_row;
    WHEN 'organization' THEN
      UPDATE public.organizations o
      SET
        name = CASE WHEN p_properties ? 'name' THEN NULLIF(p_properties -> 'name', 'null'::jsonb) ELSE o.name END,
        short_name = CASE WHEN p_properties ? 'short_name' THEN NULLIF(p_properties -> 'short_name', 'null'::jsonb) ELSE o.short_name END,
        image = CASE WHEN p_properties ? 'image' THEN NULLIF(p_properties -> 'image', 'null'::jsonb) ELSE o.image END,
        color = CASE WHEN p_properties ? 'color' THEN NULLIF(p_properties -> 'color', 'null'::jsonb) ELSE o.color END
      WHERE o.id = p_entity_id
        AND o.updated_at = p_expected_version
      RETURNING jsonb_build_object('name', o.name, 'short_name', o.short_name, 'image', o.image, 'color', o.color, 'updated_at', o.updated_at)
      INTO v_row;
  END CASE;

  IF v_row IS NULL THEN
    PERFORM private.entity_write_refused('update_entity_properties', p_entity_type, p_entity_id, p_expected_version);
  END IF;

  SELECT COALESCE(array_agg(k ORDER BY array_position(v_allowed, k)), '{}'::text[])
  INTO v_changed
  FROM jsonb_object_keys(p_properties) AS k
  WHERE (v_row -> k) IS DISTINCT FROM (v_old -> k);

  IF cardinality(v_changed) > 0
     AND NOT p_entity_id = ANY (ARRAY(SELECT private.caller_entity_ids(v_project_id, p_entity_type)))
     AND COALESCE(public.user_can('project', v_project_id, 'project.edit_entities'), false) THEN
    PERFORM private.audit_record(v_project_id, p_entity_type, p_entity_id, 'profile.write', v_changed);
  END IF;

  RETURN (
    SELECT jsonb_object_agg(k, v)
    FROM jsonb_each(v_row) AS t(k, v)
    WHERE k = 'updated_at' OR p_properties ? k
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.update_entity_properties (public.entity_type, uuid, jsonb, timestamptz)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.update_entity_properties (public.entity_type, uuid, jsonb, timestamptz) TO authenticated;

--------------------------------------------------------------------------------
-- set_entity_nominations: write the whole set of nominations of ONE entity the caller edits, in one transaction
--
-- p_nominations states every nomination the candidate or organization named by p_entity_type and p_entity_id is to hold among the rows this function may write. The call inserts the nominations the set adds, updates the ones whose values differ, creates the nomination of a named party or alliance that has none at the contest, and deletes the ones the set leaves out. It is one statement of the caller's transaction, so either all of it is stored or none of it is.
--
-- SECURITY INVOKER: every statement runs as the caller, so the policies of public.nominations, its column grants and its triggers stay the only gate, and a direct write of the same rows meets the same refusals. The body holds one authority question, asked through `user_can` before anything is read: a caller that does not hold `nomination.edit` on the entity is refused with SQLSTATE 42501. While the entity's project's contestant editing (`private.project_contestant_editing`) is anything but `open`, a caller that does not hold `project.edit_nominations` on the project is refused next, whatever the set would write: under `locked` with SQLSTATE OV002 and `set_entity_nominations: editing is locked in this project`, and under `nominationsLocked` with SQLSTATE OV006 and `set_entity_nominations: nominations are locked in this project`. Each code is raised for its lock alone, so a client tells the two locks apart, and either from a row the caller may not write, by the code. search_path is pinned and every name in the body is schema-qualified.
--
-- p_expected_versions is the writable nominations as the caller read them, the read its set was computed from: a JSON object that maps the id of every writable nomination to its `updated_at`, as `get_entity_nominations` states both on the nominations whose `writable` is true, and `{}` for an entity with none. It is required and is checked by `private.nomination_versions_checked`: one that is not such an object, or names more than 1000 nominations, is refused with SQLSTATE 22023. Right after the writable nominations are read, before any object of the set is checked, the two are compared: a writable nomination that the expectation does not name, an id it names that is no writable nomination, and an `updated_at` that differs from the stored one each refuse the call with SQLSTATE OV003 and `set_entity_nominations: the nominations have changed since they were read`. A set computed from an older read therefore never deletes a nomination created since, and never writes back the values of one moved, edited or confirmed since. The writable nominations are read without a lock, so a write another transaction commits after that read is not seen by the comparison; every DELETE and UPDATE the call makes is therefore conditional on the `updated_at` the read saw. A statement that affects fewer rows than it names asks `private.nomination_change_raised`, which refuses the call with the same OV003 and message when the caller reads one of those rows with another `updated_at`. Any other shortfall is the 42501 described below. A row added after the read is never deleted, because the rows to delete are the read's.
--
-- p_nominations is a JSON array of objects, and an empty array is a valid set. The keys of one object:
--   id              - a uuid: the object describes that nomination of the entity. Absent: it describes a new one.
--   election_id     - a uuid, required. With `id` it must be the stored row's.
--   constituency_id - a uuid, required. With `id`, a value other than the stored one moves the nomination.
--   election_symbol - a string or null. It is trimmed; a blank one is stored as NULL, and one longer than 50 characters is refused.
--   parent          - an object with a `kind`: `none` (no parent and no requested name), `entity` with `entity_type` and `entity_id` (stand under that organization's or alliance's nomination at the contest), `other` with `name` (store the name of a parent that is not in the system and link nothing) or `keep` (leave the row's parent and requested name as they are; only with an `id`, and not on a move).
-- Any other key is not read. A candidate names an organization and an organization an alliance. The name of `other` is trimmed, must not be blank and may hold at most 100 characters. Trimming removes leading and trailing white space of any kind, lengths are counted in characters, and a submitted value is compared with a stored one by exact equality after the trim.
--
-- A malformed argument or object is refused with SQLSTATE 22023 and a message that begins `set_entity_nominations: ` and, for an object, names it as `p_nominations[<index>]`, counted from zero. The whole argument is validated before anything is written. The array is checked by `private.nomination_list_checked` and the shape of each object by `private.nomination_object_checked`, which state those rules for every writer of nominations; the checks that read rows follow each object's shape check. They refuse an object whose election is not an election of the entity's project that the caller can read, a new or moved object whose constituency is not one of its election's constituencies in the entity's project, and an `entity` parent that is no entity of the entity's project.
--
-- An object's constituency must be one of its election's constituencies, a constituency of a constituency group the election is linked to. The function refuses a new or moved object at any other constituency with SQLSTATE 22023 while it validates the set; the nomination trigger `validate_nomination` judges every new or moved nomination by the same rule for every writer, and refuses with SQLSTATE 23514 when a row is inserted. A stored nomination that stays in its constituency is judged by neither.
--
-- An array of more than 1000 nominations is refused before any object is read. A parent that is no entity of the entity's project, or an id that names no entity, is refused with SQLSTATE 22023 while the set is validated, before anything is written; `private.parent_nomination_resolved` asks the same again when it resolves the parent. A parent need not be among the parents `get_nomination_parent_options` lists: an unconfirmed organization of the project is admitted.
--
-- The writable nominations: the function writes only the nominations of the entity that the caller can read and for which `private.nomination_writable` holds, those at their election's current round in an election whose nomination shape admits the entity's type. A writable nomination that the set does not name is deleted. Every other nomination of the entity is neither updated nor deleted, and an `id` that names one is refused. A new nomination is written at its election's current_round, read here: the argument carries no round.
--
-- An entity may hold several nominations of one election, at different constituencies or under different parents. The set holds them as it holds any others; what bounds them is the uniqueness key `nominations_entity_parent_contest_key`, which refuses a second nomination of the entity under the same parent at the same contest (SQLSTATE 23505), and the contest rules `validate_nomination` judges.
--
-- The order of the statements:
--   1. Delete the writable nominations that the set does not name, and the stored row of every move. A changed constituency is a delete and an insert, never an update of the row's contest, so a nomination that has nominations listed under it can be neither moved nor deleted. Before the delete, `private.nominations_listed_under` is asked whether any row to be deleted has such a nomination, and the call is then refused with SQLSTATE OV005, so the foreign key on `parent_nomination_id` is not what refuses it. The new row of a move carries the symbol and the parent the object states and nothing else of the old row.
--   2. Update each kept nomination whose symbol, parent or requested name differs from what is stored, naming only the columns that differ, and the confirmation wherever the custom data is written. A nomination whose values did not change is not written, so it keeps its confirmation and its updated_at; `enforce_nomination_confirmation` turns the confirmation of every row an entity's editor does write off.
--   3. Insert each new nomination with no parent, and then link it.
-- For `entity`, the parent's nomination at the contest is asked of `private.parent_nomination_resolved`, which runs as the caller and reads the row through `private.nomination_id_in_contest`, because the caller's own policies do not let it read that row. Where there is none, the parent's nomination is inserted, unconfirmed and carrying nothing but its contest, and asked for again. The caller's own row comes first because `entity_insert_parent_nominations` admits a parent's row only to a caller that already holds a nomination at that contest. Two callers that create the same parent's nomination at once are not reconciled: the second call is refused whole on the uniqueness key and succeeds when it is made again.
--
-- The requested name lives in `custom_data.requestedParentOrganization`. The custom data is written by merging, as `private.nomination_parent_target` states: `other` sets the key, `entity` and `none` remove it, and every other key is kept.
--
-- A nomination that carries a requested name cannot be confirmed, and `enforce_nomination_confirmation` judges that rule on the row as the statement writes it, before it turns an edited row's confirmation off. So every UPDATE that writes the custom data states the confirmation too: off where the custom data it writes carries a requested name, and as stored otherwise. A confirmed nomination can then be given a requested name, and is confirmed no longer.
--
-- Row-level security refuses an UPDATE and a DELETE without an error, by hiding the row: under the nominations lock such a statement affects no row. So the function reads how many rows each UPDATE and DELETE affected and raises SQLSTATE 42501 on a shortfall that is not another writer's change (that one is OV003, above), and a caller is never answered that a locked or vanished row was saved. The writable rows are read with no locking clause, because under the lock the update policy hides them from a locking read.
--
-- Where an election's nomination shape requires a candidate's nomination to have a parent or a requested name, `validate_nomination_parent_required` judges it when the transaction ends. The function forces that constraint as its last statement and sets it back to deferred, so the refusal (SQLSTATE 23514) is raised inside the call, and no later statement of the transaction meets the constraint immediate. PostgreSQL offers no way to read a constraint's mode, so the function cannot restore the one it found: a caller that had set the constraint immediate finds it deferred after the call, for the rest of its transaction.
--
-- Returns `{"inserted", "updated", "deleted", "unchanged", "parents_created"}`, each a count of nominations. A move counts once under `deleted` and once under `inserted`; a nomination that is inserted and then linked counts once, under `inserted`; `parents_created` counts the nominations created for a party or an alliance.
--
-- A move leaves behind the nomination that an earlier call created for the parent at the old contest: it is not the caller's row, and the caller may not delete it.
--
-- A call that inserted, updated or deleted a nomination, by a caller who does not hold an editor grant on the entity and holds both `project.edit_nominations` and `project.edit_entities` on its project, adds one `nominations.write` row to public.admin_audit_log through private.audit_record, naming the ids of those nominations, both ids of a move, and never a value. A parent's nomination the call created is not named. An unchanged set and a refused call add no row.
--
-- 43-set-entity-nominations.test.sql asserts each rule above.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_entity_nominations (
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_nominations jsonb,
  p_expected_versions jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  c_requested constant text := 'requestedParentOrganization';
  c_unwritten constant text := 'set_entity_nominations: a nomination could not be written; nominations are locked or the rows are no longer the caller''s';
  v_project_id uuid;
  v_parent_type public.entity_type;
  v_contestant_editing text;
  v_writable jsonb;
  v_plan jsonb := '[]'::jsonb;
  v_item jsonb;
  v_ordinality bigint;
  v_index bigint;
  v_checked jsonb;
  v_stored jsonb;
  v_id uuid;
  v_election_id uuid;
  v_constituency_id uuid;
  v_round integer;
  v_symbol text;
  v_kind text;
  v_parent_entity_id uuid;
  v_name text;
  v_is_new boolean;
  v_named_ids uuid[] := ARRAY[]::uuid[];
  v_kept_ids uuid[] := ARRAY[]::uuid[];
  v_delete_ids uuid[];
  v_rows bigint;
  v_row_id uuid;
  v_stored_symbol text;
  v_stored_parent uuid;
  v_stored_custom jsonb;
  v_target_parent uuid;
  v_target_custom jsonb;
  v_symbol_differs boolean;
  v_parent_differs boolean;
  v_custom_differs boolean;
  v_parent_created boolean;
  v_inserted integer := 0;
  v_updated integer := 0;
  v_deleted integer := 0;
  v_unchanged integer := 0;
  v_parents_created integer := 0;
  v_changed_ids text[] := '{}'::text[];
BEGIN
  IF p_entity_type IS NULL OR p_entity_id IS NULL OR p_nominations IS NULL THEN
    RAISE EXCEPTION 'set_entity_nominations: p_entity_type, p_entity_id and p_nominations must each be stated'
      USING ERRCODE = '22023';
  END IF;

  IF p_entity_type NOT IN ('candidate', 'organization') THEN
    RAISE EXCEPTION 'set_entity_nominations: p_entity_type must be candidate or organization'
      USING ERRCODE = '22023';
  END IF;

  v_project_id := private.entity_project_id(p_entity_type, p_entity_id);

  IF v_project_id IS NULL
     OR NOT COALESCE(public.user_can('entity', p_entity_id, 'nomination.edit', p_entity_type), false) THEN
    RAISE EXCEPTION 'set_entity_nominations: the caller does not hold nomination.edit on the named entity'
      USING ERRCODE = '42501';
  END IF;

  v_contestant_editing := private.project_contestant_editing(v_project_id);
  IF v_contestant_editing <> 'open'
     AND NOT COALESCE(public.user_can('project', v_project_id, 'project.edit_nominations'), false) THEN
    RAISE EXCEPTION USING
      MESSAGE = CASE v_contestant_editing
        WHEN 'nominationsLocked' THEN 'set_entity_nominations: nominations are locked in this project'
        ELSE 'set_entity_nominations: editing is locked in this project'
      END,
      ERRCODE = CASE v_contestant_editing WHEN 'nominationsLocked' THEN 'OV006' ELSE 'OV002' END;
  END IF;

  PERFORM private.nomination_list_checked(p_nominations, 'set_entity_nominations', 'p_nominations');
  PERFORM private.nomination_versions_checked(p_expected_versions, 'set_entity_nominations', 'p_expected_versions');

  -- A candidate stands under an organization and an organization under an alliance.
  v_parent_type := CASE p_entity_type
    WHEN 'candidate' THEN 'organization'::public.entity_type
    ELSE 'alliance'::public.entity_type
  END;

  -- The writable nominations, keyed by nomination id, read as the caller and with no locking clause.
  SELECT COALESCE(
    jsonb_object_agg(
      n.id::text,
      jsonb_build_object(
        'election_id', n.election_id,
        'constituency_id', n.constituency_id,
        'election_symbol', n.election_symbol,
        'parent_nomination_id', n.parent_nomination_id,
        'custom_data', n.custom_data,
        'updated_at', n.updated_at)),
    '{}'::jsonb)
  INTO v_writable
  FROM public.nominations n
  JOIN public.elections e ON e.id = n.election_id
  WHERE (
      (p_entity_type = 'candidate' AND n.candidate_id = p_entity_id)
      OR (p_entity_type = 'organization' AND n.organization_id = p_entity_id)
    )
    AND private.nomination_writable(n, e, p_entity_type);

  -- The writable nominations the set was computed from must be the ones stored: the same ids, each last updated when the caller read it.
  IF EXISTS (
    SELECT 1
    FROM jsonb_each(v_writable) AS r (key, value)
    FULL JOIN jsonb_each_text(p_expected_versions) AS x (key, value) ON x.key::uuid = r.key::uuid
    WHERE r.key IS NULL
      OR x.key IS NULL
      OR (r.value ->> 'updated_at')::timestamptz IS DISTINCT FROM x.value::timestamptz
  ) THEN
    RAISE EXCEPTION 'set_entity_nominations: the nominations have changed since they were read'
      USING ERRCODE = 'OV003';
  END IF;

  -- Validate every object before anything is written, and note what each one asks for.
  FOR v_item, v_ordinality IN
    SELECT t.item, t.ordinality
    FROM jsonb_array_elements(p_nominations) WITH ORDINALITY AS t (item, ordinality)
  LOOP
    v_index := v_ordinality - 1;

    -- The shape of the object, then the checks that read rows.
    v_checked := private.nomination_object_checked(
      v_item, v_parent_type, 'set_entity_nominations', format('p_nominations[%s]', v_index));
    v_id := (v_checked ->> 'id')::uuid;
    v_election_id := (v_checked ->> 'election_id')::uuid;
    v_constituency_id := (v_checked ->> 'constituency_id')::uuid;
    v_symbol := v_checked ->> 'symbol';
    v_kind := v_checked ->> 'kind';
    v_parent_entity_id := (v_checked ->> 'parent_entity_id')::uuid;
    v_name := v_checked ->> 'name';

    v_stored := NULL;
    v_is_new := true;
    IF v_id IS NOT NULL THEN
      IF v_id = ANY (v_named_ids) THEN
        RAISE EXCEPTION 'set_entity_nominations: p_nominations[%] names an id that another object of the set names', v_index
          USING ERRCODE = '22023';
      END IF;
      v_named_ids := v_named_ids || v_id;

      v_stored := v_writable -> v_id::text;
      IF v_stored IS NULL THEN
        RAISE EXCEPTION 'set_entity_nominations: p_nominations[%] names an id that is no nomination of the entity this function may write', v_index
          USING ERRCODE = '22023';
      END IF;

      IF (v_stored ->> 'election_id')::uuid <> v_election_id THEN
        RAISE EXCEPTION 'set_entity_nominations: p_nominations[%] names an election_id other than its nomination''s', v_index
          USING ERRCODE = '22023';
      END IF;

      -- A changed constituency is a move: the stored row is deleted and a new one inserted.
      v_is_new := (v_stored ->> 'constituency_id')::uuid <> v_constituency_id;
      IF NOT v_is_new THEN
        v_kept_ids := v_kept_ids || v_id;
      END IF;
    END IF;

    SELECT e.current_round INTO v_round
    FROM public.elections e
    WHERE e.id = v_election_id
      AND e.project_id = v_project_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'set_entity_nominations: p_nominations[%] names an election_id that is no election of the entity''s project the caller can read', v_index
        USING ERRCODE = '22023';
    END IF;

    -- A new or moved row must stand at one of its election's constituencies; a kept row is not judged again.
    IF v_is_new AND NOT EXISTS (
      SELECT 1
      FROM public.election_constituency_groups ecg
      JOIN public.constituency_group_constituencies cgc ON cgc.constituency_group_id = ecg.constituency_group_id
      JOIN public.constituencies c ON c.id = cgc.constituency_id
      WHERE ecg.election_id = v_election_id
        AND cgc.constituency_id = v_constituency_id
        AND c.project_id = v_project_id
    ) THEN
      RAISE EXCEPTION 'set_entity_nominations: p_nominations[%] names a constituency_id that is no constituency of its election', v_index
        USING ERRCODE = '22023';
    END IF;

    IF v_kind = 'entity'
       AND private.entity_project_id(v_parent_type, v_parent_entity_id) IS DISTINCT FROM v_project_id THEN
      RAISE EXCEPTION 'set_entity_nominations: p_nominations[%] names a parent that is no entity of the nomination''s project', v_index
        USING ERRCODE = '22023';
    END IF;

    IF v_kind = 'keep' AND v_is_new THEN
      RAISE EXCEPTION 'set_entity_nominations: p_nominations[%] keeps a parent, which only an object that names an id and does not change its constituency may', v_index
        USING ERRCODE = '22023';
    END IF;

    v_plan := v_plan || jsonb_build_object(
      'index', v_index,
      'id', v_id,
      'new', v_is_new,
      'election_id', v_election_id,
      'constituency_id', v_constituency_id,
      'round', v_round,
      'symbol', v_symbol,
      'kind', v_kind,
      'parent_entity_id', v_parent_entity_id,
      'name', v_name);
  END LOOP;

  -- 1. The writable rows that the set does not keep: the ones it leaves out and the stored row of every move.
  SELECT COALESCE(array_agg(k.id), ARRAY[]::uuid[]) INTO v_delete_ids
  FROM (SELECT r.key::uuid AS id FROM jsonb_object_keys(v_writable) AS r (key)) k
  WHERE k.id <> ALL (v_kept_ids);

  IF private.nominations_listed_under(v_delete_ids) THEN
    RAISE EXCEPTION 'set_entity_nominations: a nomination the set removes or moves has other nominations listed under it'
      USING ERRCODE = 'OV005';
  END IF;

  IF cardinality(v_delete_ids) > 0 THEN
    DELETE FROM public.nominations n
    WHERE n.id = ANY (v_delete_ids)
      AND n.updated_at = (v_writable -> n.id::text ->> 'updated_at')::timestamptz;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows <> cardinality(v_delete_ids) THEN
      PERFORM private.nomination_change_raised((
        SELECT jsonb_object_agg(d.id, v_writable -> d.id::text -> 'updated_at')
        FROM unnest(v_delete_ids) AS d (id)));
      RAISE EXCEPTION USING MESSAGE = c_unwritten, ERRCODE = '42501';
    END IF;
    v_deleted := cardinality(v_delete_ids);
    v_changed_ids := v_changed_ids || v_delete_ids::text[];
  END IF;

  -- 2 and 3. The kept rows first, then the new ones, each in the order of the set.
  FOR v_item IN
    SELECT t.item
    FROM jsonb_array_elements(v_plan) AS t (item)
    ORDER BY (t.item ->> 'new')::boolean, (t.item ->> 'index')::bigint
  LOOP
    v_is_new := (v_item ->> 'new')::boolean;
    v_election_id := (v_item ->> 'election_id')::uuid;
    v_constituency_id := (v_item ->> 'constituency_id')::uuid;
    v_round := (v_item ->> 'round')::integer;
    v_symbol := v_item ->> 'symbol';
    v_kind := v_item ->> 'kind';
    v_parent_entity_id := (v_item ->> 'parent_entity_id')::uuid;
    v_name := v_item ->> 'name';

    IF v_is_new THEN
      -- The caller's own row, with no parent. Its id is the caller's to read, and it was read by no one before this call.
      v_stored := NULL;
      v_stored_symbol := v_symbol;
      v_stored_parent := NULL;
      v_stored_custom := CASE WHEN v_kind = 'other' THEN jsonb_build_object(c_requested, v_name) END;

      INSERT INTO public.nominations (
        project_id, candidate_id, organization_id,
        election_id, constituency_id, election_round, election_symbol, custom_data
      )
      VALUES (
        v_project_id,
        CASE WHEN p_entity_type = 'candidate' THEN p_entity_id END,
        CASE WHEN p_entity_type = 'organization' THEN p_entity_id END,
        v_election_id, v_constituency_id, v_round, v_stored_symbol, v_stored_custom
      )
      RETURNING id INTO v_row_id;
      v_inserted := v_inserted + 1;
      v_changed_ids := v_changed_ids || v_row_id::text;
    ELSE
      v_row_id := (v_item ->> 'id')::uuid;
      v_stored := v_writable -> v_row_id::text;
      v_stored_symbol := v_stored ->> 'election_symbol';
      v_stored_parent := (v_stored ->> 'parent_nomination_id')::uuid;
      v_stored_custom := NULLIF(v_stored -> 'custom_data', 'null'::jsonb);
    END IF;

    -- What the row is to hold for the parent's kind.
    SELECT t.parent_nomination_id, t.custom_data
    INTO v_target_parent, v_target_custom
    FROM private.nomination_parent_target(v_kind, v_stored_parent, v_stored_custom, v_name) AS t;

    IF v_kind = 'entity' THEN
      -- The parent's nomination at the contest, created where it holds none.
      SELECT r.nomination_id, r.created
      INTO v_target_parent, v_parent_created
      FROM private.parent_nomination_resolved(
        v_project_id, v_parent_type, v_parent_entity_id, v_election_id, v_constituency_id, v_round,
        'set_entity_nominations', format('p_nominations[%s]', v_item ->> 'index')) AS r;

      IF v_parent_created THEN
        v_parents_created := v_parents_created + 1;
      END IF;
      IF v_target_parent IS NULL THEN
        RAISE EXCEPTION USING MESSAGE = c_unwritten, ERRCODE = '42501';
      END IF;
    END IF;

    v_symbol_differs := v_symbol IS DISTINCT FROM v_stored_symbol;
    v_parent_differs := v_target_parent IS DISTINCT FROM v_stored_parent;
    v_custom_differs := v_target_custom IS DISTINCT FROM v_stored_custom;

    IF NOT (v_symbol_differs OR v_parent_differs OR v_custom_differs) THEN
      IF NOT v_is_new THEN
        v_unchanged := v_unchanged + 1;
      END IF;
      CONTINUE;
    END IF;

    -- One statement, naming only the columns that differ, and the confirmation wherever the custom data is written.
    IF v_symbol_differs AND v_parent_differs AND v_custom_differs THEN
      UPDATE public.nominations
      SET election_symbol = v_symbol, parent_nomination_id = v_target_parent, custom_data = v_target_custom,
          confirmed = confirmed AND NOT COALESCE(v_target_custom ? c_requested, false)
      WHERE id = v_row_id AND (v_stored IS NULL OR updated_at = (v_stored ->> 'updated_at')::timestamptz);
    ELSIF v_symbol_differs AND v_parent_differs THEN
      UPDATE public.nominations
      SET election_symbol = v_symbol, parent_nomination_id = v_target_parent
      WHERE id = v_row_id AND (v_stored IS NULL OR updated_at = (v_stored ->> 'updated_at')::timestamptz);
    ELSIF v_symbol_differs AND v_custom_differs THEN
      UPDATE public.nominations
      SET election_symbol = v_symbol, custom_data = v_target_custom,
          confirmed = confirmed AND NOT COALESCE(v_target_custom ? c_requested, false)
      WHERE id = v_row_id AND (v_stored IS NULL OR updated_at = (v_stored ->> 'updated_at')::timestamptz);
    ELSIF v_parent_differs AND v_custom_differs THEN
      UPDATE public.nominations
      SET parent_nomination_id = v_target_parent, custom_data = v_target_custom,
          confirmed = confirmed AND NOT COALESCE(v_target_custom ? c_requested, false)
      WHERE id = v_row_id AND (v_stored IS NULL OR updated_at = (v_stored ->> 'updated_at')::timestamptz);
    ELSIF v_symbol_differs THEN
      UPDATE public.nominations
      SET election_symbol = v_symbol
      WHERE id = v_row_id AND (v_stored IS NULL OR updated_at = (v_stored ->> 'updated_at')::timestamptz);
    ELSIF v_parent_differs THEN
      UPDATE public.nominations
      SET parent_nomination_id = v_target_parent
      WHERE id = v_row_id AND (v_stored IS NULL OR updated_at = (v_stored ->> 'updated_at')::timestamptz);
    ELSE
      UPDATE public.nominations
      SET custom_data = v_target_custom,
          confirmed = confirmed AND NOT COALESCE(v_target_custom ? c_requested, false)
      WHERE id = v_row_id AND (v_stored IS NULL OR updated_at = (v_stored ->> 'updated_at')::timestamptz);
    END IF;

    -- Zero rows: another writer changed the row since the read, or row-level security hides it, which is not an error.
    IF NOT FOUND THEN
      IF v_stored IS NOT NULL THEN
        PERFORM private.nomination_change_raised(jsonb_build_object(v_row_id, v_stored -> 'updated_at'));
      END IF;
      RAISE EXCEPTION USING MESSAGE = c_unwritten, ERRCODE = '42501';
    END IF;

    IF NOT v_is_new THEN
      v_updated := v_updated + 1;
      v_changed_ids := v_changed_ids || v_row_id::text;
    END IF;
  END LOOP;

  -- Raise the end-of-transaction parent rule inside this call, and leave the constraint deferred.
  SET CONSTRAINTS public.validate_nomination_parent_required IMMEDIATE;
  SET CONSTRAINTS public.validate_nomination_parent_required DEFERRED;

  IF cardinality(v_changed_ids) > 0
     AND NOT p_entity_id = ANY (ARRAY(SELECT private.caller_entity_ids(v_project_id, p_entity_type)))
     AND COALESCE(public.user_can('project', v_project_id, 'project.edit_nominations'), false)
     AND COALESCE(public.user_can('project', v_project_id, 'project.edit_entities'), false) THEN
    PERFORM private.audit_record(v_project_id, p_entity_type, p_entity_id, 'nominations.write', v_changed_ids);
  END IF;

  RETURN jsonb_build_object(
    'inserted', v_inserted,
    'updated', v_updated,
    'deleted', v_deleted,
    'unchanged', v_unchanged,
    'parents_created', v_parents_created);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.set_entity_nominations (public.entity_type, uuid, jsonb, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.set_entity_nominations (public.entity_type, uuid, jsonb, jsonb) TO authenticated;
