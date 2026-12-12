--------------------------------------------------------------------------------
-- Contestant production review: the nomination review rules stated once, the admin contestant reads, and the email locale
--
-- WHAT IT ADDS. The three parts below, each opened by its own WHAT IT ADDS / WHAT IT CHANGES / WHAT IT LEAVES paragraphs: the contestant administration review (one reader per question, one writer per property, the notice and request rules stated once), the admin contestant reads (one address lookup, the shown address, the default-locale sort, the suspended invitation and the renamed answers), and resolve_email_variables without a locale fallback.
--
-- WHAT IT LEAVES. Everything the three parts do not name.
--------------------------------------------------------------------------------

--------------------------------------------------------------------------------
-- Contestant administration review: one reader per question, one writer per property, and the notice and request rules stated once
--
-- WHAT IT ADDS. private.blank_trimmed(text) and private.blank_collapsed(text), the one statement of which characters are blanks and how a name is trimmed. private.nomination_symbol_checked(text, text, text), the one statement of the 50-character symbol cap. private.audit_acting_write(uuid, entity_type, uuid, text, text[]), which decides for the three entity writers whether a write is an administrator acting as the contestant and records it. private.nomination_write_refused(text, uuid, timestamptz, text), the refusal of a nomination write that wrote no row. The generated column public.contestant_requests.entity_id. The audit action `name.approve`, which admin_nomination_actions records for an approved name request. private.nomination_is_provisional(public.nominations) and private.nomination_provisional_checked(uuid, uuid), which replace the placeholder functions under the name the queue and the panel now use.
--
-- WHAT IT CHANGES.
-- - Reads. get_entity_user_data answers a holder of `project.edit_entities` on the project as well as the entity's editor and gains a `confirmed` column, so it is dropped and created again; get_entity_nominations and get_nomination_parent_options answer a holder of `project.edit_nominations` when the entity lies in the project, with their projections folded back into their bodies. get_entity_notices runs with its caller's rights, so the two SELECT policies of public.contestant_requests alone decide who reads a notice; a caller they refuse gets the empty answer. admin_get_nomination_panel reads get_entity_nominations and answers `provisional` where it answered `placeholder`.
-- - Writes. update_entity_properties is the one writer of an entity's names, image, colour and confirmation: it takes a candidate's `short_name`, `color` and `confirmed` and an organization's `confirmed`, refuses a blank first or last name, and records an administrator's write as `entity.update`, `entity.image`, `entity.confirm` or `entity.unconfirm` and `profile.write` (the colour). upsert_answers, update_entity_properties and set_entity_nominations record through private.audit_acting_write. An invitation's insert trigger, public.prepare_invitation, refuses a malformed or placeholder address for every writer, and admin_replace_invitation and admin_create_invitation no longer check it themselves. admin_create_invitation reads the entity's project through private.entity_project_id, and private.admin_entity_in_project asks the same.
-- - Requests and notices. A pending name request is deleted when the entity's names change to others than it asks for (private.contestant_notice_field_changed). A name request is decided by a holder of `project.edit_entities`: admin_nomination_actions asks that permission of the whole call and `nomination.confirm` of every other action, private.name_request_decided asks it, and admin_pending_tasks answers `may_resolve_nominations` and `may_resolve_names` in place of `may_resolve`. An approval writes through update_entity_properties and records `name.approve`. A parent notice holds its outcome in its status alone: the stored `details.outcome` is dropped, an approval that created its party is marked `details.created`, and admin_request_notice_claim answers `created` or `linked` from them. admin_request_notice_claim takes p_limit, claims the notices of at most that many contestants, answers `{ contestants, remaining }` and returns the stored `preferred_locale` as it is. The pending-task kind `placeholder` is `provisional`, and its row carries `entity_confirmed`. The trim of requested names, of the names a request asks for and of the names admin_nomination_actions writes is private.blank_trimmed's. The unique index of pending name requests and the entity policy of public.contestant_requests read `entity_id`.
--
-- WHAT IT REMOVES. admin_get_entity_user_data, admin_get_entity_nominations, admin_get_nomination_parent_options, admin_get_entity_notices, admin_update_entity, private.entity_nominations_projection, private.nomination_parent_options_projection, private.entity_notices_projection, private.nomination_is_placeholder and private.nomination_placeholder_checked.
--
-- WHAT IT LEAVES. Every other table, policy, trigger and function. Rows of public.invitations already stored are not judged again.
--------------------------------------------------------------------------------
--------------------------------------------------------------------------------
-- blank_trimmed: a text with its leading and trailing blanks removed
--
-- A blank is white space of any kind: the Unicode white-space characters and the byte order mark. The class is stated here, once, in escapes, and every writer that trims a name, a symbol or a reason asks this function or private.blank_collapsed rather than btrim, which removes only the ASCII space, or `[[:space:]]`, whose reach depends on the locale. NULL gives NULL.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.blank_trimmed (p_text text) RETURNS text LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT regexp_replace(
    p_text,
    '^[\u0009-\u000d\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+|[\u0009-\u000d\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+$',
    '',
    'g'
  );
$$;

--------------------------------------------------------------------------------
-- blank_collapsed: a text trimmed as private.blank_trimmed trims it, with every inner run of blanks collapsed to one space
--
-- NULL gives NULL.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.blank_collapsed (p_text text) RETURNS text LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT regexp_replace(
    private.blank_trimmed(p_text),
    '[\u0009-\u000d\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+',
    ' ',
    'g'
  );
$$;

-- The grant the private schema's blanket grant gives the functions defined before it.
GRANT
EXECUTE ON FUNCTION private.blank_trimmed (text),
private.blank_collapsed (text) TO authenticated,
service_role;

GRANT
EXECUTE ON FUNCTION private.blank_trimmed (text),
private.blank_collapsed (text) TO anon;

-- The audit action of an approved name request.
ALTER TABLE public.admin_audit_log
DROP CONSTRAINT admin_audit_log_action_check;

ALTER TABLE public.admin_audit_log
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
      'profile.write',
      'nomination.confirm',
      'nomination.unconfirm',
      'nomination.symbol',
      'nomination.parent',
      'nomination.merge',
      'nomination.delete',
      'entity.create',
      'name.reject',
      'name.approve'
    )
  );

-- A parent notice's outcome is its status: an approval that created its party is marked `created`, and `outcome` is dropped.
UPDATE public.contestant_requests r
SET details = (r.details - 'outcome')
  || CASE WHEN r.details ->> 'outcome' = 'created' THEN jsonb_build_object('created', true) ELSE '{}'::jsonb END
WHERE r.kind = 'parent'
  AND r.details ? 'outcome';

ALTER TABLE public.contestant_requests
ADD COLUMN entity_id uuid NOT NULL GENERATED ALWAYS AS (
  COALESCE(
    candidate_id,
    organization_id,
    faction_id,
    alliance_id
  )
) STORED;

DROP INDEX public.contestant_requests_one_pending_name;

-- One pending name request per entity: a new request replaces the old one.
CREATE UNIQUE INDEX contestant_requests_one_pending_name ON public.contestant_requests (entity_type, entity_id)
WHERE
  kind = 'name'
  AND status = 'pending';

--------------------------------------------------------------------------------
-- contestant_notice_field_changed: a decided notice ends when the field it is about changes, and a pending name request when the names change to others
--
-- An AFTER UPDATE trigger function. On public.nominations it sets `dismissed_at` on the undismissed decided parent rows of the updated nomination. On public.candidates and public.organizations it sets `dismissed_at` on the undismissed decided name rows of the updated entity, and deletes the entity's pending name request when the new names are not the ones it asks for: a candidate's `first_name` or `last_name`, an organization's `name`, or its `short_name` when the request names one. An approval writes exactly the requested names, so it keeps its own request; every other change of the names, an administrator's edit or the editor's own of an unconfirmed entity, withdraws the request it has overtaken. Each trigger's WHEN fires it only when the field's value changed. A writer that decides a request updates the nomination or the entity first and writes its row after, so its own row is never dismissed.
--
-- SECURITY DEFINER because no API role may update public.contestant_requests. EXECUTE is revoked from every API role in 509-admin-nomination-review-rpcs.sql, after the blanket grant of 301-auth-functions.sql; a trigger fires without it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.contestant_notice_field_changed () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_type public.entity_type;
  v_new jsonb;
BEGIN
  IF TG_TABLE_NAME = 'nominations' THEN
    UPDATE public.contestant_requests r
    SET dismissed_at = now()
    WHERE r.nomination_id = NEW.id
      AND r.kind = 'parent'
      AND r.status <> 'pending'
      AND r.dismissed_at IS NULL;
  ELSE
    v_type := CASE TG_TABLE_NAME
      WHEN 'candidates' THEN 'candidate'::public.entity_type
      WHEN 'organizations' THEN 'organization'::public.entity_type
    END;
    -- The row as JSON, so one statement reads the columns of either table.
    v_new := to_jsonb(NEW);

    UPDATE public.contestant_requests r
    SET dismissed_at = now()
    WHERE r.entity_type = v_type
      AND r.entity_id = NEW.id
      AND r.kind = 'name'
      AND r.status <> 'pending'
      AND r.dismissed_at IS NULL;

    DELETE FROM public.contestant_requests r
    WHERE r.entity_type = v_type
      AND r.entity_id = NEW.id
      AND r.kind = 'name'
      AND r.status = 'pending'
      AND CASE v_type
        WHEN 'candidate' THEN
          (v_new ->> 'first_name') IS DISTINCT FROM (r.details ->> 'first_name')
          OR (v_new ->> 'last_name') IS DISTINCT FROM (r.details ->> 'last_name')
        ELSE
          (v_new -> 'name') IS DISTINCT FROM (r.details -> 'name')
          OR (r.details ? 'short_name' AND (v_new -> 'short_name') IS DISTINCT FROM (r.details -> 'short_name'))
      END;
  END IF;
  RETURN NULL;
END;
$$;

--------------------------------------------------------------------------------
-- requested_name_key: the form in which two requested names are compared
--
-- Applies Unicode NFKC, so full-width and compatibility forms compare equal, trims leading and trailing blanks and collapses every inner run of them to one space (private.blank_collapsed), and folds case. A blank name and NULL give NULL, which is "no request", as public.nomination_requests_parent reads it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.requested_name_key (p_name text) RETURNS text LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT NULLIF(lower(private.blank_collapsed(normalize(p_name, NFKC))), '');
$$;

DROP POLICY "entity_select_contestant_requests" ON public.contestant_requests;

-- Read by the editors of the row's entity, through their own editor grant. `user_can` is not asked: through the child-nominee hop it would let a parent organization's editor read its candidates' requests and reasons.
CREATE POLICY "entity_select_contestant_requests" ON public.contestant_requests FOR
SELECT
  TO authenticated USING (
    entity_id IN (
      SELECT
        private.caller_entity_ids (project_id, entity_type)
    )
  );

--------------------------------------------------------------------------------
-- prepare_invitation: the server-side columns of a new row
--
-- Stores the address trimmed and lower-cased, an empty one as null. An address an invitation cannot be sent to is refused with SQLSTATE 22023, whoever writes the row: one that is not of the form `local@domain.tld` with no white space and one `@`, and one on the placeholder domain of identity-provider accounts (private.is_placeholder_email, 507-admin-contestant-rpcs.sql), which is no mailbox. Rows already stored are not judged again. A row that arrives with neither an address nor a code hash gets a generated code: its hash goes into `code_hash`, and the code itself into the transaction-local setting `openvaa.generated_invitation_code`, which create_invitations reads back. Every other insert sets that setting to the empty string, so it never holds the code of an earlier row.
--
-- The function never reads a code from the caller. An API caller holds no INSERT privilege on `code_hash` (see the privileges below), and a trigger may set a column its caller cannot, so the only code hash such a caller can cause is one generated here. A direct insert through the API ends its transaction with the request, so it has no later statement in which to read the setting: its code is known to nobody.
--
-- SECURITY INVOKER: it reads no table, and it needs nothing its caller lacks; every role that inserts an invitation holds EXECUTE on private.is_placeholder_email.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prepare_invitation () RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_code text;
BEGIN
  NEW.email := NULLIF(lower(btrim(NEW.email)), '');
  IF NEW.email IS NOT NULL
     AND (NEW.email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' OR private.is_placeholder_email(NEW.email)) THEN
    RAISE EXCEPTION 'prepare_invitation: the address is not one an invitation can be sent to'
      USING ERRCODE = '22023';
  END IF;
  IF NEW.email IS NULL AND NEW.code_hash IS NULL THEN
    v_code := private.generate_invitation_code();
    NEW.code_hash := private.invitation_code_hash(v_code);
    PERFORM set_config('openvaa.generated_invitation_code', v_code, true);
  ELSE
    PERFORM set_config('openvaa.generated_invitation_code', '', true);
  END IF;
  RETURN NEW;
END;
$$;

DROP FUNCTION public.admin_get_entity_user_data (uuid, public.entity_type, uuid);

DROP FUNCTION public.admin_get_entity_nominations (uuid, public.entity_type, uuid);

DROP FUNCTION public.admin_get_nomination_parent_options (uuid, public.entity_type, uuid, jsonb);

DROP FUNCTION private.entity_nominations_projection (uuid, public.entity_type, uuid);

DROP FUNCTION private.nomination_parent_options_projection (uuid, public.entity_type, uuid, jsonb);

-- The row gains `confirmed`, so the function is dropped and created again.
DROP FUNCTION public.get_entity_user_data (uuid, public.entity_type, uuid);
--------------------------------------------------------------------------------
-- get_entity_user_data: the editable row of ONE entity the caller edits or administers, or no row
--
-- Returns the row of the candidate or organization named by p_entity_type and p_entity_id when it lies in p_project_id and either the caller holds an `(entity, <type>, <id>, editor)` grant on it, read from public.grants through private.caller_entity_ids, or the caller holds `project.edit_entities` on p_project_id: a global admin, an admin of the project's account, a project admin or a project editor, who reads it when acting as the contestant, so the editing screens show the row the contestant would see. The entity is named by its type and id together, because the entity tables have independent primary keys and one uuid can name a candidate and an organization at once.
--
-- The project-scope question takes no child-nominee hop, so the editor of a parent organization is not admitted to its candidates' rows; only the entity-scope `user_can` takes that hop, and it is not asked.
--
-- Returns no row -- never raises -- for an entity that is neither the caller's nor of a project the caller administers, a type that does not match the id, an entity of another project and an id that does not exist, so the answer does not distinguish "does not exist" from "not yours". A faction or an alliance has no arm and returns no row.
--
-- One column list serves both types: `name` is NULL for a candidate, and `first_name` and `last_name` are NULL for an organization. `confirmed` is the entity's confirmation.
--
-- `updated_at` is the row's version: the value the caller's next upsert_answers or update_entity_properties of this entity passes as p_expected_version.
--
-- No parameter carries a DEFAULT: the project, the type and the id are each stated by the caller.
--
-- SECURITY INVOKER: the grant lookup and user_can are the definer calls on the path, and the row comes back only when the caller's own row-level security admits it too. The condition is on the entity table itself, so a row that row-level security hides is not returned.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_entity_user_data (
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
    AND (
      c.id IN (SELECT private.caller_entity_ids (p_project_id, 'candidate'))
      OR COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false)
    )
  UNION ALL
  SELECT o.id, o.project_id, o.name, o.short_name, o.info,
         o.color, o.image, o.sort_order, o.subtype,
         o.custom_data, o.answers,
         NULL::text, NULL::text, o.updated_at, o.confirmed
  FROM public.organizations o
  WHERE p_entity_type = 'organization'
    AND o.id = p_entity_id
    AND o.project_id = p_project_id
    AND (
      o.id IN (SELECT private.caller_entity_ids (p_project_id, 'organization'))
      OR COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false)
    );
$$;

REVOKE
EXECUTE ON FUNCTION public.get_entity_user_data (uuid, public.entity_type, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.get_entity_user_data (uuid, public.entity_type, uuid) TO authenticated;

--------------------------------------------------------------------------------
-- get_entity_nominations: the nominations of ONE entity the caller edits or administers, each with the parent it stands under
--
-- Returns a jsonb array holding one object per nomination of the candidate or organization named by p_entity_type and p_entity_id in p_project_id, confirmed or not, ordered by sort_order with nulls last and then by id. An entity with no nomination gets an empty array.
--
-- The gate admits two callers. One is the entity's own editor, through the caller's `(entity, <type>, <id>, editor)` grant read from public.grants through private.caller_entity_ids, the lookup get_entity_user_data uses, so the two agree on whose entity it is. The other is a holder of `project.edit_nominations` on p_project_id when the entity lies in that project, an administrator acting as the contestant, who is shown what the contestant would be shown. The entity-scope `user_can` is not asked: through the child-nominee hop it answers yes for the editor of a parent organization, who would then learn which other parties its candidate stands for; the project-scope question takes no such hop. Only candidates and organizations are served: a faction or an alliance is refused even to its own editor.
--
-- The entity is named by its type and id together, because the entity tables have independent primary keys and one uuid can name a candidate and an organization at once. The type selects the one foreign key matched, so the nominations of the other entity carrying that id are not returned. No parameter carries a DEFAULT: the project, the type and the id are each stated by the caller.
--
-- The projection is an ALLOW-LIST built key by key, not `to_jsonb(row) - <deny-list>`: `id`, `election_id`, `election_name`, `constituency_id`, `constituency_name`, `election_round`, `election_symbol`, `confirmed`, `custom_data`, `updated_at`, `writable` and `parent`. The two names are the localized `name` columns as stored. `writable` is private.nomination_writable for the nomination: whether `set_entity_nominations` may write it. `updated_at` is what `set_entity_nominations` is given back, for each writable nomination, to tell the nominations its caller read from the ones stored when it writes. `parent` is a JSON null when the nomination has none, and otherwise an object of exactly `entity_type`, `entity_id`, `name` and `short_name` of the entity the parent nomination nominates. Withheld: `created_by`, every other column of the parent entity and every column of the parent's nomination.
--
-- Returns NULL -- never raises -- when a parameter is NULL, when the type is not served, and when the gate admits the caller by neither path, which covers another user's entity, an entity of another project and an id that does not exist. The answer therefore does not distinguish "does not exist" from "not yours", and NULL is a different answer from the empty array. The condition refuses on anything other than a positive match, so a NULL comparison refuses too.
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
       AND (
         p_entity_id IN (SELECT private.caller_entity_ids(p_project_id, p_entity_type))
         OR (
           private.entity_project_id(p_entity_type, p_entity_id) = p_project_id
           AND COALESCE(public.user_can('project', p_project_id, 'project.edit_nominations'), false)
         )
       )
     ) IS NOT TRUE THEN
    RETURN NULL;
  END IF;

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

--------------------------------------------------------------------------------
-- get_nomination_parent_options: the entities ONE entity the caller edits or administers may name as its parent
--
-- Returns a jsonb array holding one object per entity the candidate or organization named by p_entity_type and p_entity_id may stand under in p_project_id: for a candidate every confirmed organization of the project, for an organization every alliance of the project, confirmed or not. The array is ordered by sort_order with nulls last and then by id. A project that holds no such entity gets an empty array.
--
-- The gate is the one get_entity_nominations asks: the caller's own `(entity, <type>, <id>, editor)` grant, read from public.grants through private.caller_entity_ids, which keeps only entities that lie in p_project_id, or `project.edit_nominations` on p_project_id when the entity lies in that project. The project whose entities are listed is therefore always the named entity's own: p_project_id cannot point the read at another project. The options are the contestant's, not every entity an administrator could name, so an administrator acting as the contestant is offered what the contestant would be offered. The entity-scope `user_can` is not asked, so the editor of a parent organization is refused. Only candidates and organizations are served: a faction stands under the organization it belongs to and an alliance under nothing.
--
-- No parameter carries a DEFAULT: the project, the type, the id and the contests are each stated by the caller. p_contests is a JSON array of objects, each naming an `election_id` and a `constituency_id`; any other key of such an object is not read. An empty array is admitted.
--
-- The projection is an ALLOW-LIST built key by key, not `to_jsonb(row) - <deny-list>`: `id`, `entity_type`, `name`, `short_name`, `color`, `image` and `nominated`. `name`, `short_name`, `color` and `image` are the columns as stored, a JSON null where the column is NULL. `nominated` is a JSON array of `{election_id, constituency_id}` objects: those of the asked contests at which the option holds a nomination at the election's current_round, each once, in the order asked. A contest whose election is not one of p_project_id is never among them. Withheld: answers, custom_data, info, external_id, confirmed, subtype, sort_order, project_id, the two timestamps and every column of the option's nominations.
--
-- Returns NULL -- never raises -- when one of the first three parameters is NULL, when the type is not served, when the gate admits the caller by neither path, and when p_contests is NULL, is not a JSON array, holds more than 1000 members, the most nominations a writer takes in one call, or holds a member that is not an object whose `election_id` and `constituency_id` are strings that read as uuids. NULL is a refusal and a different answer from the empty array, which says that the project lists nothing the entity may name. Each condition refuses on anything other than a positive match, so a NULL comparison refuses too.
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
       AND (
         p_entity_id IN (SELECT private.caller_entity_ids(p_project_id, p_entity_type))
         OR (
           private.entity_project_id(p_entity_type, p_entity_id) = p_project_id
           AND COALESCE(public.user_can('project', p_project_id, 'project.edit_nominations'), false)
         )
       )
     ) IS NOT TRUE THEN
    RETURN NULL;
  END IF;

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
-- A write that changed an answer, by a caller who does not hold an editor grant on the entity and holds `project.edit_entities` on its project, adds one `answers.write` row to public.admin_audit_log through private.audit_acting_write, naming the question ids whose answer changed and never a value. An unchanged write and a refused one add no row.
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

  PERFORM private.audit_acting_write(v_project_id, p_entity_type, p_entity_id, 'answers.write', v_changed);

  RETURN jsonb_build_object('answers', v_answers, 'updated_at', v_version);
END;
$$;

--------------------------------------------------------------------------------
-- update_entity_properties: an entity's editor's or an administrator's write of its names, image, colour and confirmation, guarded by the row's version
--
-- The one writer of an entity's properties: the contestant application writes through it, an administrator from the support desk and acting as the contestant, and admin_nomination_actions when it approves a name request.
--
-- p_properties is an object of the columns to set. A candidate takes `first_name` and `last_name` (strings that are not blank, private.blank_trimmed), `short_name`, `image` and `color` (an object or null) and `confirmed` (a boolean); an organization takes `name`, `short_name`, `image` and `color` (an object or null) and `confirmed`. A key the object does not hold keeps its stored value.
--
-- Which caller may set which column is decided below this function, by the column grants of 303-column-grants.sql and by enforce_entity_immutability: a change of `confirmed` needs `entity.confirm`, and a changed name of a confirmed entity `entity.edit_immutable`, which a holder of `project.edit_entities` holds and an entity's editor does not.
--
-- p_expected_version is the `updated_at` the caller read, as for upsert_answers. Returns an object of the columns given, as stored, and `updated_at`, the row's new version.
--
-- Refusals, asked in this order so each code names one cause:
-- - SQLSTATE 22023: a NULL version, properties that are not an object or hold a key the type does not take or a value of another shape, a blank first or last name, and an entity type other than candidate and organization.
-- - OV002 and `update_entity_properties: editing is locked in this project`, while the project's contestant editing is `locked`, for a caller that does not hold `project.edit_entities` on the project, before anything is written.
-- - When no row was written, as upsert_answers: not found, OV007 for a row holding another version, 42501 for a row its policies refused.
-- - enforce_entity_immutability: a changed name of a confirmed entity is refused with OV001, and a changed confirmation by a caller without `entity.confirm`.
--
-- A write that changed a column, by a caller who does not hold an editor grant on the entity and holds `project.edit_entities` on its project, adds rows to public.admin_audit_log through private.audit_acting_write, naming the changed columns and never a value: `entity.update` for the changed names, `entity.image` for the image, `entity.confirm` or `entity.unconfirm` for the confirmation and `profile.write` for the colour.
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
    WHEN 'candidate' THEN ARRAY['first_name', 'last_name', 'short_name', 'image', 'color', 'confirmed']
    WHEN 'organization' THEN ARRAY['name', 'short_name', 'image', 'color', 'confirmed']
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
      WHEN v_key IN ('first_name', 'last_name') THEN
        jsonb_typeof(p_properties -> v_key) = 'string' AND private.blank_trimmed(p_properties ->> v_key) <> ''
      WHEN v_key = 'confirmed' THEN jsonb_typeof(p_properties -> v_key) = 'boolean'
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
      SELECT jsonb_build_object(
        'first_name', c.first_name, 'last_name', c.last_name, 'short_name', c.short_name,
        'image', c.image, 'color', c.color, 'confirmed', c.confirmed)
      FROM public.candidates c WHERE c.id = p_entity_id AND c.updated_at = p_expected_version)
    WHEN 'organization' THEN (
      SELECT jsonb_build_object(
        'name', o.name, 'short_name', o.short_name, 'image', o.image, 'color', o.color, 'confirmed', o.confirmed)
      FROM public.organizations o WHERE o.id = p_entity_id AND o.updated_at = p_expected_version)
  END;

  CASE p_entity_type
    WHEN 'candidate' THEN
      UPDATE public.candidates c
      SET
        first_name = CASE WHEN p_properties ? 'first_name' THEN p_properties ->> 'first_name' ELSE c.first_name END,
        last_name = CASE WHEN p_properties ? 'last_name' THEN p_properties ->> 'last_name' ELSE c.last_name END,
        short_name = CASE WHEN p_properties ? 'short_name' THEN NULLIF(p_properties -> 'short_name', 'null'::jsonb) ELSE c.short_name END,
        image = CASE WHEN p_properties ? 'image' THEN NULLIF(p_properties -> 'image', 'null'::jsonb) ELSE c.image END,
        color = CASE WHEN p_properties ? 'color' THEN NULLIF(p_properties -> 'color', 'null'::jsonb) ELSE c.color END,
        confirmed = CASE WHEN p_properties ? 'confirmed' THEN (p_properties ->> 'confirmed')::boolean ELSE c.confirmed END
      WHERE c.id = p_entity_id
        AND c.updated_at = p_expected_version
      RETURNING jsonb_build_object(
        'first_name', c.first_name, 'last_name', c.last_name, 'short_name', c.short_name,
        'image', c.image, 'color', c.color, 'confirmed', c.confirmed, 'updated_at', c.updated_at)
      INTO v_row;
    WHEN 'organization' THEN
      UPDATE public.organizations o
      SET
        name = CASE WHEN p_properties ? 'name' THEN NULLIF(p_properties -> 'name', 'null'::jsonb) ELSE o.name END,
        short_name = CASE WHEN p_properties ? 'short_name' THEN NULLIF(p_properties -> 'short_name', 'null'::jsonb) ELSE o.short_name END,
        image = CASE WHEN p_properties ? 'image' THEN NULLIF(p_properties -> 'image', 'null'::jsonb) ELSE o.image END,
        color = CASE WHEN p_properties ? 'color' THEN NULLIF(p_properties -> 'color', 'null'::jsonb) ELSE o.color END,
        confirmed = CASE WHEN p_properties ? 'confirmed' THEN (p_properties ->> 'confirmed')::boolean ELSE o.confirmed END
      WHERE o.id = p_entity_id
        AND o.updated_at = p_expected_version
      RETURNING jsonb_build_object(
        'name', o.name, 'short_name', o.short_name, 'image', o.image, 'color', o.color,
        'confirmed', o.confirmed, 'updated_at', o.updated_at)
      INTO v_row;
  END CASE;

  IF v_row IS NULL THEN
    PERFORM private.entity_write_refused('update_entity_properties', p_entity_type, p_entity_id, p_expected_version);
  END IF;

  SELECT COALESCE(array_agg(k ORDER BY array_position(v_allowed, k)), '{}'::text[])
  INTO v_changed
  FROM jsonb_object_keys(p_properties) AS k
  WHERE (v_row -> k) IS DISTINCT FROM (v_old -> k);

  PERFORM private.audit_acting_write(
    v_project_id, p_entity_type, p_entity_id, 'entity.update',
    ARRAY(SELECT k FROM unnest(v_changed) AS k WHERE k IN ('first_name', 'last_name', 'name', 'short_name')));
  PERFORM private.audit_acting_write(
    v_project_id, p_entity_type, p_entity_id, 'entity.image',
    ARRAY(SELECT k FROM unnest(v_changed) AS k WHERE k = 'image'));
  PERFORM private.audit_acting_write(
    v_project_id, p_entity_type, p_entity_id,
    CASE WHEN (v_row ->> 'confirmed')::boolean THEN 'entity.confirm' ELSE 'entity.unconfirm' END,
    ARRAY(SELECT k FROM unnest(v_changed) AS k WHERE k = 'confirmed'));
  PERFORM private.audit_acting_write(
    v_project_id, p_entity_type, p_entity_id, 'profile.write',
    ARRAY(SELECT k FROM unnest(v_changed) AS k WHERE k = 'color'));

  RETURN (
    SELECT jsonb_object_agg(k, v)
    FROM jsonb_each(v_row) AS t(k, v)
    WHERE k = 'updated_at' OR p_properties ? k
  );
END;
$$;

--------------------------------------------------------------------------------
-- nomination_symbol_checked: an election symbol, trimmed, or a refusal
--
-- Answers p_symbol trimmed of blanks (private.blank_trimmed), a blank or NULL one as NULL. A symbol longer than 50 characters after the trim, counted in characters, is refused with SQLSTATE 22023 and `<p_prefix>: <p_label> has an election_symbol longer than 50 characters`. The cap is stated here and nowhere else: set_entity_nominations reaches it through private.nomination_object_checked, and admin_nomination_actions calls it for its `symbol` action.
--
-- The writers are SECURITY INVOKER and call it as their caller, so `authenticated` and `service_role` hold EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_symbol_checked (p_symbol text, p_prefix text, p_label text) RETURNS text LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_symbol text := NULLIF(private.blank_trimmed(p_symbol), '');
BEGIN
  IF char_length(v_symbol) > 50 THEN
    RAISE EXCEPTION '%: % has an election_symbol longer than 50 characters', p_prefix, p_label
      USING ERRCODE = '22023';
  END IF;

  RETURN v_symbol;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.nomination_symbol_checked (text, text, text)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.nomination_symbol_checked (text, text, text) TO authenticated,
service_role;

--------------------------------------------------------------------------------
-- nomination_object_checked: the shape of ONE nomination object
--
-- Checks the keys of one object of a nominations array, in this order, and raises SQLSTATE 22023 with a message that begins `<p_prefix>: <p_label> ` at the first fault: the object itself, `election_id` and `constituency_id` (each a string that reads as a uuid), `id` (absent, or a string that reads as a uuid; a JSON null is refused), `election_symbol` (a string or null, at most 50 characters after the trim), and `parent`, an object whose `kind` is `none`, `entity`, `other` or `keep`. For `entity` the parent's `entity_type` must be p_parent_type and its `entity_id` a uuid; for `other` the `name` must be a string that is not blank and holds at most 100 characters after the trim. Any other key is not read. p_parent_type is named in the message that refuses another type.
--
-- Trimming removes leading and trailing blanks of any kind (private.blank_trimmed), and lengths are counted in characters. The symbol is trimmed and capped by private.nomination_symbol_checked; the cap of a parent's name is stated here and nowhere else.
--
-- It checks the shape alone. Whatever depends on the rows -- whether an `id` names a nomination the writer may write, whether the election can be read, whether `keep` is allowed -- is the writer's to check after it.
--
-- Answers `{"id", "election_id", "constituency_id", "symbol", "kind", "parent_entity_id", "name"}`: `id` null when the object names none, `symbol` trimmed with a blank one as null, `parent_entity_id` only for `entity` and `name`, trimmed, only for `other`; every other value is null.
--
-- STABLE because `pg_input_is_valid` is. The writers are SECURITY INVOKER and call it as their caller, so `authenticated` and `service_role` hold EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_object_checked (
  p_object jsonb,
  p_parent_type public.entity_type,
  p_prefix text,
  p_label text
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_symbol text;
  v_parent jsonb;
  v_kind text;
  v_parent_entity_id uuid;
  v_name text;
BEGIN
  IF jsonb_typeof(p_object) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION '%: % must be a JSON object', p_prefix, p_label
      USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(p_object -> 'election_id') IS DISTINCT FROM 'string'
     OR NOT pg_input_is_valid(p_object ->> 'election_id', 'uuid') THEN
    RAISE EXCEPTION '%: % needs an election_id that is a uuid', p_prefix, p_label
      USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(p_object -> 'constituency_id') IS DISTINCT FROM 'string'
     OR NOT pg_input_is_valid(p_object ->> 'constituency_id', 'uuid') THEN
    RAISE EXCEPTION '%: % needs a constituency_id that is a uuid', p_prefix, p_label
      USING ERRCODE = '22023';
  END IF;

  IF p_object ? 'id' THEN
    IF jsonb_typeof(p_object -> 'id') <> 'string'
       OR NOT pg_input_is_valid(p_object ->> 'id', 'uuid') THEN
      RAISE EXCEPTION '%: % has an id that is not a uuid', p_prefix, p_label
        USING ERRCODE = '22023';
    END IF;
  END IF;

  IF jsonb_typeof(p_object -> 'election_symbol') NOT IN ('string', 'null') THEN
    RAISE EXCEPTION '%: % has an election_symbol that is neither a string nor null', p_prefix, p_label
      USING ERRCODE = '22023';
  END IF;
  v_symbol := private.nomination_symbol_checked(p_object ->> 'election_symbol', p_prefix, p_label);

  v_parent := p_object -> 'parent';
  IF jsonb_typeof(v_parent) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION '%: % needs a parent that is a JSON object', p_prefix, p_label
      USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(v_parent -> 'kind') IS DISTINCT FROM 'string'
     OR (v_parent ->> 'kind') NOT IN ('none', 'entity', 'other', 'keep') THEN
    RAISE EXCEPTION '%: % has a parent whose kind is not none, entity, other or keep', p_prefix, p_label
      USING ERRCODE = '22023';
  END IF;
  v_kind := v_parent ->> 'kind';

  IF v_kind = 'entity' THEN
    IF jsonb_typeof(v_parent -> 'entity_type') IS DISTINCT FROM 'string'
       OR (v_parent ->> 'entity_type') IS DISTINCT FROM p_parent_type::text THEN
      RAISE EXCEPTION '%: % names a parent whose entity_type is not %', p_prefix, p_label, p_parent_type
        USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(v_parent -> 'entity_id') IS DISTINCT FROM 'string'
       OR NOT pg_input_is_valid(v_parent ->> 'entity_id', 'uuid') THEN
      RAISE EXCEPTION '%: % names a parent whose entity_id is not a uuid', p_prefix, p_label
        USING ERRCODE = '22023';
    END IF;
    v_parent_entity_id := (v_parent ->> 'entity_id')::uuid;
  ELSIF v_kind = 'other' THEN
    IF jsonb_typeof(v_parent -> 'name') IS DISTINCT FROM 'string' THEN
      RAISE EXCEPTION '%: % names a parent whose name is not a string', p_prefix, p_label
        USING ERRCODE = '22023';
    END IF;
    v_name := private.blank_trimmed(v_parent ->> 'name');
    IF v_name = '' THEN
      RAISE EXCEPTION '%: % names a parent whose name is blank', p_prefix, p_label
        USING ERRCODE = '22023';
    END IF;
    IF char_length(v_name) > 100 THEN
      RAISE EXCEPTION '%: % names a parent whose name is longer than 100 characters', p_prefix, p_label
        USING ERRCODE = '22023';
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'id', (p_object ->> 'id')::uuid,
    'election_id', (p_object ->> 'election_id')::uuid,
    'constituency_id', (p_object ->> 'constituency_id')::uuid,
    'symbol', v_symbol,
    'kind', v_kind,
    'parent_entity_id', v_parent_entity_id,
    'name', v_name);
END;
$$;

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
-- A call that inserted, updated or deleted a nomination, by a caller who does not hold an editor grant on the entity and holds both `project.edit_nominations` and `project.edit_entities` on its project, adds one `nominations.write` row to public.admin_audit_log through private.audit_acting_write, naming the ids of those nominations, both ids of a move, and never a value. A parent's nomination the call created is not named. An unchanged set and a refused call add no row.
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

  IF COALESCE(public.user_can('project', v_project_id, 'project.edit_nominations'), false) THEN
    PERFORM private.audit_acting_write(v_project_id, p_entity_type, p_entity_id, 'nominations.write', v_changed_ids);
  END IF;

  RETURN jsonb_build_object(
    'inserted', v_inserted,
    'updated', v_updated,
    'deleted', v_deleted,
    'unchanged', v_unchanged,
    'parents_created', v_parents_created);
END;
$$;

--------------------------------------------------------------------------------
-- audit_acting_write: write one audit row for an entity writer's call, when the caller is an administrator acting as the entity's editor
--
-- The one statement of which entity writes go into public.admin_audit_log. upsert_answers, update_entity_properties and set_entity_nominations (503-entity-rpcs.sql) call it after a write, with the action and the names of the fields or rows that changed. It writes the row, with `auth.uid()` as the actor, only when p_fields is not empty, the caller holds no editor grant on the entity (private.caller_entity_ids) and the caller holds `project.edit_entities` on p_project_id; otherwise it writes nothing and returns. So the entity's own editor is never recorded, a write that changed nothing is not recorded, and a caller without the permission, whom private.audit_record would refuse, never has its write refused by the audit. The caller's grants alone decide it, so a direct call is recorded as a call from the application is. The action CHECK refuses an unknown action with 23514.
--
-- SECURITY DEFINER because no API role may insert into public.admin_audit_log. The writers run with their caller's rights and call it, so `authenticated` alone holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.audit_acting_write (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_action text,
  p_fields text[]
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF COALESCE(cardinality(p_fields), 0) = 0
     OR p_entity_id = ANY (ARRAY(SELECT private.caller_entity_ids(p_project_id, p_entity_type)))
     OR NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RETURN;
  END IF;

  INSERT INTO public.admin_audit_log (project_id, actor_id, entity_type, entity_id, action, fields)
  VALUES (p_project_id, auth.uid(), p_entity_type, p_entity_id, p_action, p_fields);
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.audit_acting_write (uuid, public.entity_type, uuid, text, text[])
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION private.audit_acting_write (uuid, public.entity_type, uuid, text, text[]) TO authenticated;

DROP FUNCTION public.admin_update_entity (public.entity_type, uuid, jsonb, timestamptz);
--------------------------------------------------------------------------------
-- admin_replace_invitation: replace an unclaimed entity-editor invitation of a named entity of a named project
--
-- The caller names the project, the entity and the invitation, so a request made from one contestant's page cannot reach another contestant's invitation or another project's. Deletes the invitation and creates one for the same project, entity and role through create_invitations, bound to p_email when it is given and to the old binding otherwise, expiring at p_expires_at; when that is NULL, an invitation that had an expiry gets one as far from now as the old one was from its creation, and one that never expired never does. An email invitation is replaced by one to the given or the same address; a code invitation is replaced by one with a new code, which the answer carries once.
--
-- Returns `{ "invitation_id", "code" }`, the code null for an email invitation.
--
-- Refused with SQLSTATE 42501 for an invitation the caller cannot read, one that is not of p_project_id or not to the entity named by p_entity_type and p_entity_id, and one whose project the caller does not hold `project.edit_entities` on; with 22023 for a claimed invitation, one that is not an entity editor's, an address given for a code invitation and a blank address. A malformed or placeholder address is refused with 22023 by the table's insert trigger (public.prepare_invitation), which binds every writer. Records `invitation.address` when the address changed and `invitation.reissue` otherwise, with no fields.
--
-- SECURITY INVOKER: the invitation is read, deleted and created as the caller, so the policies of public.invitations decide as they do for a direct delete and insert.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_replace_invitation (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_invitation_id uuid,
  p_email text DEFAULT NULL,
  p_expires_at timestamptz DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_inv record;
  v_email text := NULLIF(lower(btrim(p_email)), '');
  v_expires_at timestamptz := p_expires_at;
  v_deleted integer;
  v_item jsonb;
  v_result jsonb;
BEGIN
  SELECT i.id, i.project_id, i.scope, i.target_type, i.target_id, i.role, i.email, i.claimed_at, i.created_at, i.expires_at
  INTO v_inv
  FROM public.invitations i
  WHERE i.id = p_invitation_id;

  IF v_inv.id IS NULL
     OR v_inv.project_id IS DISTINCT FROM p_project_id
     OR v_inv.target_type IS DISTINCT FROM p_entity_type
     OR v_inv.target_id IS DISTINCT FROM p_entity_id
     OR NOT COALESCE(public.user_can('project', v_inv.project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'admin_replace_invitation: the invitation cannot be replaced by the caller'
      USING ERRCODE = '42501';
  END IF;

  IF v_inv.claimed_at IS NOT NULL THEN
    RAISE EXCEPTION 'admin_replace_invitation: the invitation has been claimed'
      USING ERRCODE = '22023';
  END IF;

  IF v_inv.scope <> 'entity' OR v_inv.role <> 'editor' THEN
    RAISE EXCEPTION 'admin_replace_invitation: the invitation is not an entity editor''s'
      USING ERRCODE = '22023';
  END IF;

  IF p_email IS NOT NULL THEN
    IF v_inv.email IS NULL THEN
      RAISE EXCEPTION 'admin_replace_invitation: a code invitation takes no address'
        USING ERRCODE = '22023';
    END IF;
    IF v_email IS NULL THEN
      RAISE EXCEPTION 'admin_replace_invitation: the address is blank'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  DELETE FROM public.invitations i
  WHERE i.id = v_inv.id
    AND i.claimed_at IS NULL;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  IF v_deleted = 0 THEN
    RAISE EXCEPTION 'admin_replace_invitation: the invitation cannot be replaced by the caller'
      USING ERRCODE = '42501';
  END IF;

  IF v_expires_at IS NULL AND v_inv.expires_at IS NOT NULL THEN
    v_expires_at := now() + (v_inv.expires_at - v_inv.created_at);
  END IF;

  v_item := jsonb_strip_nulls(jsonb_build_object(
    'scope', 'entity',
    'role', 'editor',
    'target_type', v_inv.target_type,
    'target_id', v_inv.target_id,
    'email', COALESCE(v_email, v_inv.email),
    'expires_at', v_expires_at
  ));

  v_result := public.create_invitations(v_inv.project_id, jsonb_build_array(v_item), false) -> 0;

  PERFORM private.audit_record(
    v_inv.project_id, v_inv.target_type, v_inv.target_id,
    CASE WHEN v_email IS NOT NULL AND v_email IS DISTINCT FROM v_inv.email THEN 'invitation.address' ELSE 'invitation.reissue' END,
    '{}'
  );

  RETURN jsonb_build_object('invitation_id', v_result -> 'id', 'code', COALESCE(v_result -> 'code', 'null'::jsonb));
END;
$$;

--------------------------------------------------------------------------------
-- admin_create_invitation: invite an address to edit an entity
--
-- Creates one entity-editor invitation to p_email for the candidate or organization through create_invitations, expiring at p_expires_at (NULL: never), and confirms nothing. Returns `{ "invitation_id", "code" }`, the code always null.
--
-- Refused with SQLSTATE 22023 for a blank address and an entity type other than candidate and organization, and with 42501 for an entity the caller cannot read or whose project the caller does not hold `project.edit_entities` on. A malformed or placeholder address is refused with 22023 by the table's insert trigger (public.prepare_invitation), and an open invitation of the same address to the same entity by the table's unique index (23505). Records `invitation.create` with no fields.
--
-- SECURITY INVOKER: the invitation is created as the caller, under the policies of public.invitations.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_create_invitation (
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_email text,
  p_expires_at timestamptz DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_email text := NULLIF(lower(btrim(p_email)), '');
  v_project uuid;
  v_result jsonb;
BEGIN
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'admin_create_invitation: the address is blank'
      USING ERRCODE = '22023';
  END IF;

  IF p_entity_type IS NULL OR p_entity_type NOT IN ('candidate', 'organization') THEN
    RAISE EXCEPTION 'admin_create_invitation: the entity type must be candidate or organization'
      USING ERRCODE = '22023';
  END IF;

  v_project := private.entity_project_id(p_entity_type, p_entity_id);

  IF v_project IS NULL OR NOT COALESCE(public.user_can('project', v_project, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'admin_create_invitation: the entity cannot be edited by the caller'
      USING ERRCODE = '42501';
  END IF;

  v_result := public.create_invitations(
    v_project,
    jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'scope', 'entity',
      'role', 'editor',
      'target_type', p_entity_type,
      'target_id', p_entity_id,
      'email', v_email,
      'expires_at', p_expires_at
    ))),
    false
  ) -> 0;

  PERFORM private.audit_record(v_project, p_entity_type, p_entity_id, 'invitation.create', '{}');

  RETURN jsonb_build_object('invitation_id', v_result -> 'id', 'code', 'null'::jsonb);
END;
$$;

--------------------------------------------------------------------------------
-- admin_entity_in_project: is this a candidate or an organization of the project?
--
-- False for every other entity type, for an id of another project and for a null argument. The entity's project is private.entity_project_id's answer.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admin_entity_in_project (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    p_entity_type IN ('candidate', 'organization')
      AND private.entity_project_id(p_entity_type, p_entity_id) = p_project_id,
    false
  );
$$;

DROP FUNCTION public.admin_request_notice_claim (uuid, uuid, uuid);
--------------------------------------------------------------------------------
-- admin_request_notice_claim: claim the decided, unmailed request notices of a page of contestants of one batch for mailing
--
-- Arguments: the administrator the Edge Function verified, the project, the batch an admin_nomination_actions call answered, and p_limit, the most contestants one call claims, clamped to 1..100 and 1 when NULL. The notices of one batch are the rows of public.contestant_requests of the project and the batch that p_actor decided and that have not been mailed. The call takes the contestants those notices are about, oldest notice first, at most p_limit of them, sets `mailed_at` on every such notice of those contestants and returns them, so a notice is claimed for mailing once, and only by the administrator who decided it. The caller mails one page and asks for the next while `remaining` is above zero, so no single call claims more than it can mail. The claim is made before the mail is sent and is not undone when a send fails: the resolution stands, the in-app notice remains, and the Edge Function reports the failure.
--
-- Returns `{ "contestants", "remaining" }`. `remaining` is the number of contestants of the batch whose notices are still unclaimed after the call. `contestants` is an array with one entry per claimed contestant, `{ "entity_type", "entity_id", "recipients", "notices" }`:
-- - `recipients`: the editor accounts of the entity (entity-scope `editor` grants), each `{ "email", "preferred_locale" }`, one per address compared trimmed and lower-cased, ordered by address. An address on the placeholder domain (private.is_placeholder_email) or a blank one is left out, so an entity may have none and its notices are in-app only. `preferred_locale` is the account's stored `preferred_locale` metadata as it is stored, or null; any user may write their own metadata, so the caller resolves it against the locales it mails in.
-- - `notices`: the claimed rows of the entity, the same notice once, each `{ "kind", "outcome", "requested", "parent_name", "reason" }`. The outcome is the row's status (`approved`, `rejected` or `removed`), except that an approved `parent` notice answers `created` when its details mark the party as created by the approval and `linked` otherwise. A `parent` notice's `requested` is the name asked for and `parent_name` the localized name of the party or alliance it names, or null; a `name` notice's `requested` and `parent_name` are null. `reason` is the administrator's reason or null.
--
-- An empty `contestants` and a `remaining` of 0 when nothing is claimed: a batch already claimed, of another project, decided by another administrator, or a null argument.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_request_notice_claim (
  p_actor uuid,
  p_project_id uuid,
  p_batch_id uuid,
  p_limit integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 1), 1), 100);
  v_contestants jsonb;
  v_remaining integer;
BEGIN
  WITH page AS (
    SELECT r.entity_type, r.entity_id
    FROM public.contestant_requests r
    WHERE r.project_id = p_project_id
      AND r.batch_id = p_batch_id
      AND r.decided_by = p_actor
      AND r.decided_at IS NOT NULL
      AND r.mailed_at IS NULL
    GROUP BY r.entity_type, r.entity_id
    ORDER BY min(r.created_at), r.entity_type, r.entity_id
    LIMIT v_limit
  ), claimed AS (
    UPDATE public.contestant_requests r
    SET mailed_at = now()
    FROM page
    WHERE r.project_id = p_project_id
      AND r.batch_id = p_batch_id
      AND r.decided_by = p_actor
      AND r.decided_at IS NOT NULL
      AND r.mailed_at IS NULL
      AND r.entity_type = page.entity_type
      AND r.entity_id = page.entity_id
    RETURNING
      r.id,
      r.entity_type,
      r.entity_id,
      r.kind,
      r.status,
      r.details,
      r.reason,
      r.created_at
  ), notice AS (
    SELECT DISTINCT ON (c.entity_type, c.entity_id, n.value)
      c.entity_type,
      c.entity_id,
      n.value AS notice,
      c.created_at,
      c.id
    FROM claimed c
    CROSS JOIN LATERAL (
      SELECT jsonb_build_object(
        'kind', c.kind,
        'outcome', CASE
          WHEN c.kind = 'parent' AND c.status = 'approved' THEN
            CASE WHEN c.details ->> 'created' = 'true' THEN 'created' ELSE 'linked' END
          ELSE c.status
        END,
        'requested', CASE WHEN c.kind = 'parent' THEN c.details ->> 'requested' END,
        'parent_name', CASE
          WHEN c.kind = 'parent' AND c.details ->> 'parent_entity_type' = 'organization' THEN (
            SELECT o.name
            FROM public.organizations o
            WHERE o.project_id = p_project_id
              AND o.id::text = c.details ->> 'parent_entity_id'
          )
          WHEN c.kind = 'parent' AND c.details ->> 'parent_entity_type' = 'alliance' THEN (
            SELECT a.name
            FROM public.alliances a
            WHERE a.project_id = p_project_id
              AND a.id::text = c.details ->> 'parent_entity_id'
          )
        END,
        'reason', c.reason
      ) AS value
    ) n
    ORDER BY c.entity_type, c.entity_id, n.value, c.created_at, c.id
  ), entity AS (
    SELECT
      notice.entity_type,
      notice.entity_id,
      min(notice.created_at) AS first_at,
      jsonb_agg(notice.notice ORDER BY notice.created_at, notice.id) AS notices
    FROM notice
    GROUP BY notice.entity_type, notice.entity_id
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'entity_type', entity.entity_type,
        'entity_id', entity.entity_id,
        'recipients', COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object('email', x.email, 'preferred_locale', x.preferred_locale)
            ORDER BY x.address COLLATE "C")
          FROM (
            SELECT DISTINCT ON (lower(btrim(u.email)))
              lower(btrim(u.email)) AS address,
              btrim(u.email) AS email,
              u.raw_user_meta_data ->> 'preferred_locale' AS preferred_locale
            FROM public.grants g
            JOIN auth.users u ON u.id = g.user_id
            WHERE g.scope = 'entity'
              AND g.target_type = entity.entity_type
              AND g.target_id = entity.entity_id
              AND g.role = 'editor'
              AND NULLIF(btrim(u.email), '') IS NOT NULL
              AND NOT private.is_placeholder_email(u.email)
            ORDER BY lower(btrim(u.email)), g.created_at, u.id
          ) x
        ), '[]'::jsonb),
        'notices', entity.notices
      )
      ORDER BY entity.first_at, entity.entity_type, entity.entity_id
    ),
    '[]'::jsonb
  )
  INTO v_contestants
  FROM entity;

  SELECT count(*)::integer
  INTO v_remaining
  FROM (
    SELECT DISTINCT r.entity_type, r.entity_id
    FROM public.contestant_requests r
    WHERE r.project_id = p_project_id
      AND r.batch_id = p_batch_id
      AND r.decided_by = p_actor
      AND r.decided_at IS NOT NULL
      AND r.mailed_at IS NULL
  ) pending;

  RETURN jsonb_build_object('contestants', v_contestants, 'remaining', v_remaining);
END;
$$;

-- service_role only, as the other admin service functions.
REVOKE
EXECUTE ON FUNCTION public.admin_request_notice_claim (uuid, uuid, uuid, integer)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.admin_request_notice_claim (uuid, uuid, uuid, integer) TO service_role;

DROP FUNCTION public.admin_get_entity_notices (uuid, public.entity_type, uuid);

DROP FUNCTION private.entity_notices_projection (uuid, public.entity_type, uuid);

DROP FUNCTION private.nomination_placeholder_checked (uuid, uuid);

DROP FUNCTION private.nomination_is_placeholder (public.nominations);
--------------------------------------------------------------------------------
-- nomination_is_provisional: is this parent nomination a provisional parent a contestant created?
--
-- True for an unconfirmed organization or alliance nomination whose `created_by` is set, is an account holding no privileged grant on the nomination's project (private.admin_account_privileged) and holds no editor grant on the nominated organization or alliance itself: a parent a contestant created for its own nomination, which stands until an administrator confirms, merges or deletes it. A parent nomination an administrator created, through an admin action or acting as a contestant, carries the administrator's id in `created_by` and is not provisional; nor is the organization's or alliance's own nomination its own editor made, nor a row with no creator, which the service role or the owner wrote.
--
-- SECURITY DEFINER because it reads public.grants. It reveals whether an account holds a privileged grant, so no API role holds EXECUTE: the definer reads call it directly, and a SECURITY INVOKER caller reaches it only through a private definer helper that first checks the caller's `nomination.confirm` on the project.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_is_provisional (n public.nominations) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (n.organization_id IS NOT NULL OR n.alliance_id IS NOT NULL)
    AND NOT n.confirmed
    AND n.created_by IS NOT NULL
    AND NOT private.admin_account_privileged(n.project_id, n.created_by)
    AND NOT EXISTS (
      SELECT 1
      FROM public.grants g
      WHERE g.user_id = n.created_by
        AND g.scope = 'entity'
        AND g.role = 'editor'
        AND g.target_type = n.entity_type
        AND g.target_id = COALESCE(n.organization_id, n.alliance_id)
    ),
    false
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.nomination_is_provisional (public.nominations)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- request_entity_name_change: an entity's own editor asks for a change of the entity's names
--
-- Arguments: the project, the entity's type and id, and p_names, the names asked for. A candidate's p_names is exactly `{ first_name, last_name }`, each a non-blank string of at most 200 characters. An organization's is `{ name, short_name? }`, each a localized string object whose values are at most 200 characters, `name` holding a non-blank entry in the project's default locale; `short_name` may instead be a JSON null, which asks for the short name to be cleared and is stored as a JSON null. The names are stored trimmed of blanks of any kind (private.blank_trimmed), and the lengths are counted after the trim. Only candidates and organizations are served, though the table names all four entity types.
--
-- The request replaces the entity's pending one, if any, so one request is pending per entity, and dismisses the entity's undismissed decided name notices. No entity or nomination row is written, so no version changes.
--
-- Returns `{ "id", "updated_at" }` of the pending request.
--
-- Refusals, in this order: 42501 when the caller holds no editor grant on the entity in the project (private.caller_entity_ids), which covers an administrator, a project editor and another entity's editor; OV002 while the project's contestant editing is `locked`; OV009 when the entity is not confirmed, because an unconfirmed entity's editor changes its names directly; 22023 for p_names of another shape and for an entity type that is not served. `nominationsLocked` does not refuse.
--
-- Records nothing in public.admin_audit_log: the caller is the contestant.
--
-- SECURITY DEFINER because no API role writes public.contestant_requests; the gate above is the only way in. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_entity_name_change (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_names jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_confirmed boolean;
  v_details jsonb;
  v_keys text[];
  v_locale text;
  v_row public.contestant_requests;
BEGIN
  IF p_project_id IS NULL OR p_entity_type IS NULL OR p_entity_id IS NULL
     OR (p_entity_id IN (SELECT private.caller_entity_ids(p_project_id, p_entity_type))) IS NOT TRUE THEN
    RAISE EXCEPTION 'request_entity_name_change: the caller does not edit this entity'
      USING ERRCODE = '42501';
  END IF;

  IF private.project_contestant_editing(p_project_id) = 'locked' THEN
    RAISE EXCEPTION 'request_entity_name_change: editing is locked in this project'
      USING ERRCODE = 'OV002';
  END IF;

  v_confirmed := CASE p_entity_type
    WHEN 'candidate' THEN (SELECT c.confirmed FROM public.candidates c WHERE c.id = p_entity_id)
    WHEN 'organization' THEN (SELECT o.confirmed FROM public.organizations o WHERE o.id = p_entity_id)
    WHEN 'faction' THEN (SELECT f.confirmed FROM public.factions f WHERE f.id = p_entity_id)
    WHEN 'alliance' THEN (SELECT a.confirmed FROM public.alliances a WHERE a.id = p_entity_id)
  END;

  IF v_confirmed IS NOT TRUE THEN
    RAISE EXCEPTION 'request_entity_name_change: the entity is not confirmed, so its names are edited directly'
      USING ERRCODE = 'OV009';
  END IF;

  IF jsonb_typeof(p_names) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'request_entity_name_change: p_names must be an object'
      USING ERRCODE = '22023';
  END IF;

  SELECT array_agg(k ORDER BY k) INTO v_keys FROM jsonb_object_keys(p_names) k;

  IF p_entity_type = 'candidate' THEN
    IF v_keys IS DISTINCT FROM ARRAY['first_name', 'last_name']
       OR jsonb_typeof(p_names -> 'first_name') <> 'string'
       OR jsonb_typeof(p_names -> 'last_name') <> 'string'
       OR private.blank_trimmed(p_names ->> 'first_name') = ''
       OR private.blank_trimmed(p_names ->> 'last_name') = ''
       OR char_length(private.blank_trimmed(p_names ->> 'first_name')) > 200
       OR char_length(private.blank_trimmed(p_names ->> 'last_name')) > 200 THEN
      RAISE EXCEPTION 'request_entity_name_change: a candidate asks for a non-blank first_name and last_name of at most 200 characters'
        USING ERRCODE = '22023';
    END IF;

    v_details := jsonb_build_object(
      'first_name', private.blank_trimmed(p_names ->> 'first_name'),
      'last_name', private.blank_trimmed(p_names ->> 'last_name'));
  ELSIF p_entity_type = 'organization' THEN
    v_locale := public.project_default_locale(p_project_id);

    IF NOT v_keys <@ ARRAY['name', 'short_name']
       OR NOT public.is_localized_string(p_names -> 'name')
       OR COALESCE(private.blank_trimmed(p_names -> 'name' ->> v_locale), '') = ''
       OR (
         p_names ? 'short_name'
         AND jsonb_typeof(p_names -> 'short_name') <> 'null'
         AND NOT public.is_localized_string(p_names -> 'short_name')
       )
       OR EXISTS (
         SELECT 1
         FROM jsonb_each_text(p_names -> 'name') v
         WHERE char_length(private.blank_trimmed(v.value)) > 200
       )
       OR EXISTS (
         SELECT 1
         FROM jsonb_each_text(CASE WHEN jsonb_typeof(p_names -> 'short_name') = 'object' THEN p_names -> 'short_name' ELSE '{}'::jsonb END) v
         WHERE char_length(private.blank_trimmed(v.value)) > 200
       ) THEN
      RAISE EXCEPTION 'request_entity_name_change: an organization asks for a localized name with an entry in the project default locale, and optionally a localized short_name or null, each value at most 200 characters'
        USING ERRCODE = '22023';
    END IF;

    v_details := jsonb_build_object(
      'name', (SELECT jsonb_object_agg(v.key, private.blank_trimmed(v.value)) FROM jsonb_each_text(p_names -> 'name') v));

    IF jsonb_typeof(p_names -> 'short_name') = 'null' THEN
      v_details := v_details || jsonb_build_object('short_name', 'null'::jsonb);
    ELSIF p_names ? 'short_name' THEN
      v_details := v_details || jsonb_build_object(
        'short_name', (SELECT jsonb_object_agg(v.key, private.blank_trimmed(v.value)) FROM jsonb_each_text(p_names -> 'short_name') v));
    END IF;
  ELSE
    RAISE EXCEPTION 'request_entity_name_change: the entity type must be candidate or organization'
      USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.contestant_requests r
  WHERE r.project_id = p_project_id
    AND r.entity_type = p_entity_type
    AND r.entity_id = p_entity_id
    AND r.kind = 'name'
    AND r.status = 'pending';

  UPDATE public.contestant_requests r
  SET dismissed_at = now()
  WHERE r.project_id = p_project_id
    AND r.entity_type = p_entity_type
    AND r.entity_id = p_entity_id
    AND r.kind = 'name'
    AND r.status <> 'pending'
    AND r.dismissed_at IS NULL;

  INSERT INTO public.contestant_requests (project_id, candidate_id, organization_id, kind, status, details)
  VALUES (
    p_project_id,
    CASE WHEN p_entity_type = 'candidate' THEN p_entity_id END,
    CASE WHEN p_entity_type = 'organization' THEN p_entity_id END,
    'name',
    'pending',
    v_details)
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('id', v_row.id, 'updated_at', v_row.updated_at);
END;
$$;

--------------------------------------------------------------------------------
-- dismiss_contestant_notice: an entity's own editor dismisses a decided notice
--
-- Arguments: the project and the id of a row of public.contestant_requests in it. Sets the row's `dismissed_at`, so it is no longer read as a notice; a row already dismissed keeps its time. No entity or nomination row is written, so no version changes and no confirmation is turned off.
--
-- Refusals: 42501 when the row does not exist in the project or the caller holds no editor grant on its entity, which covers an administrator; 22023 for a pending request, which is not a notice. No lock refuses.
--
-- SECURITY DEFINER because no API role writes public.contestant_requests. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.dismiss_contestant_notice (p_project_id uuid, p_request_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_row public.contestant_requests;
BEGIN
  SELECT r.* INTO v_row
  FROM public.contestant_requests r
  WHERE r.id = p_request_id
    AND r.project_id = p_project_id;

  IF v_row.id IS NULL
     OR (v_row.entity_id IN (SELECT private.caller_entity_ids(p_project_id, v_row.entity_type))) IS NOT TRUE THEN
    RAISE EXCEPTION 'dismiss_contestant_notice: the caller does not edit the entity of this notice'
      USING ERRCODE = '42501';
  END IF;

  IF v_row.status = 'pending' THEN
    RAISE EXCEPTION 'dismiss_contestant_notice: a pending request is not a notice'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.contestant_requests r
  SET dismissed_at = now()
  WHERE r.id = v_row.id
    AND r.dismissed_at IS NULL;
END;
$$;

--------------------------------------------------------------------------------
-- get_entity_notices: the pending name request and the notices of ONE entity
--
-- Returns `{ "pending", "notices" }` for the entity named by p_entity_type and p_entity_id in p_project_id. `pending` is `{ id, updated_at, requested }` of the entity's pending name request, `requested` being the names it asks for, or a JSON null. `notices` is an array, newest decision first, of `{ id, kind, status, nomination_id, details, reason, decided_at }` for every decided row of the entity that has not been dismissed: name outcomes and the parent outcomes of its nominations.
--
-- Who reads what is decided by the two SELECT policies of public.contestant_requests (302-rls.sql), and nowhere else: the entity's own editor, through the caller's editor grant (private.caller_entity_ids), and a holder of `project.edit_entities` on the row's project, an administrator acting as the contestant or reading the contestant's page. The editor of a parent organization is refused, because the entity policy does not ask `user_can`, whose child-nominee hop would admit it.
--
-- A caller the policies admit to no row, and a NULL parameter, get `{ "pending": null, "notices": [] }`, the answer for an entity with nothing pending and no notice; it never raises.
--
-- SECURITY INVOKER: the rows are read as the caller. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_entity_notices (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object(
    'pending', (
      SELECT jsonb_build_object('id', r.id, 'updated_at', r.updated_at, 'requested', r.details)
      FROM public.contestant_requests r
      WHERE r.project_id = p_project_id
        AND r.entity_type = p_entity_type
        AND r.entity_id = p_entity_id
        AND r.kind = 'name'
        AND r.status = 'pending'
    ),
    'notices', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', r.id,
            'kind', r.kind,
            'status', r.status,
            'nomination_id', r.nomination_id,
            'details', r.details,
            'reason', r.reason,
            'decided_at', r.decided_at)
          ORDER BY r.decided_at DESC, r.id)
        FROM public.contestant_requests r
        WHERE r.project_id = p_project_id
          AND r.entity_type = p_entity_type
          AND r.entity_id = p_entity_id
          AND r.status <> 'pending'
          AND r.dismissed_at IS NULL
      ),
      '[]'::jsonb
    )
  );
$$;

--------------------------------------------------------------------------------
-- admin_get_nomination_panel: the nominations of ONE entity of a project the caller administers, with each one's parent status
--
-- The array get_entity_nominations returns, in its order, each element extended with:
-- - `parent_status`: `requested` when the nomination names a requested parent (public.nomination_requests_parent), else `provisional` when its parent nomination is a provisional parent a contestant created (private.nomination_is_provisional), else `linked` when it has a parent nomination, else `none`;
-- - `parent_nomination_id` and `parent_confirmed`: the parent nomination's id and confirmation, or JSON nulls;
-- - `parent_required`: whether the election's nomination shape requires the entity's nomination to have a parent.
--
-- For a caller who holds `project.edit_nominations` on p_project_id when the candidate or organization named lies in that project (private.admin_entity_in_project), whom get_entity_nominations admits too. Returns NULL -- never raises -- when a parameter is NULL, when the type is not served, when the entity is not in the project or does not exist, and to a caller without the permission, which covers the entity's own editor.
--
-- SECURITY DEFINER because the provisional test reads public.grants and a parent is returned where the caller's own policies may refuse it. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_get_nomination_panel (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_entity_type IS NULL OR p_entity_id IS NULL
     OR (
       private.admin_entity_in_project(p_project_id, p_entity_type, p_entity_id)
       AND COALESCE(public.user_can('project', p_project_id, 'project.edit_nominations'), false)
     ) IS NOT TRUE THEN
    RETURN NULL;
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        x.value || jsonb_build_object(
          'parent_status', CASE
            WHEN public.nomination_requests_parent(n.custom_data) THEN 'requested'
            WHEN p.id IS NULL THEN 'none'
            WHEN private.nomination_is_provisional(p) THEN 'provisional'
            ELSE 'linked'
          END,
          'parent_nomination_id', p.id,
          'parent_confirmed', p.confirmed,
          'parent_required', COALESCE(public.nomination_shape_rule(e.nomination_shape, n.entity_type) = 'parent_required', false))
        ORDER BY x.ordinality)
      FROM jsonb_array_elements(public.get_entity_nominations(p_project_id, p_entity_type, p_entity_id))
        WITH ORDINALITY AS x (value, ordinality)
      JOIN public.nominations n ON n.id = (x.value ->> 'id')::uuid
      JOIN public.elections e ON e.id = n.election_id
      LEFT JOIN public.nominations p ON p.id = n.parent_nomination_id
    ),
    '[]'::jsonb
  );
END;
$$;

--------------------------------------------------------------------------------
-- name_request_decided: decide one pending name request
--
-- Arguments: the project, the request's id and the `updated_at` it was read with, the decision (`approved` or `rejected`), the administrator's reason or NULL, and the batch the deciding call shares. Sets the request's status, `decided_by` (the caller), `decided_at`, `reason` and `batch_id`, so the row becomes the decided notice the contestant reads.
--
-- Returns `{ "entity_type", "entity_id", "details" }` of the request.
--
-- Refusals: 42501 when the caller does not hold `project.edit_entities` on p_project_id, the permission that writes the names an approval writes; 22023 for another decision; P0002 when the id names no pending name request of the project; OV007 when the request's `updated_at` differs from p_request_version.
--
-- An approval's caller writes the names first and decides the request after, so the trigger that ends a name notice when the names change does not end this one.
--
-- SECURITY DEFINER because no API role writes public.contestant_requests; the gate above is its own. admin_nomination_actions, which runs as its caller, calls it, so `authenticated` and `service_role` hold EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.name_request_decided (
  p_project_id uuid,
  p_request_id uuid,
  p_request_version timestamptz,
  p_status text,
  p_reason text,
  p_batch_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_row public.contestant_requests;
BEGIN
  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'name_request_decided: the caller may not decide requests in this project'
      USING ERRCODE = '42501';
  END IF;

  IF p_status IS NULL OR p_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'name_request_decided: a name request is approved or rejected'
      USING ERRCODE = '22023';
  END IF;

  SELECT r.* INTO v_row
  FROM public.contestant_requests r
  WHERE r.id = p_request_id
    AND r.project_id = p_project_id
    AND r.kind = 'name'
    AND r.status = 'pending'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'name_request_decided: the id names no pending name request of the project'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_row.updated_at IS DISTINCT FROM p_request_version THEN
    RAISE EXCEPTION 'name_request_decided: the request has changed since it was read'
      USING ERRCODE = 'OV007';
  END IF;

  UPDATE public.contestant_requests r
  SET status = p_status,
      decided_by = auth.uid(),
      decided_at = now(),
      reason = p_reason,
      batch_id = p_batch_id
  WHERE r.id = v_row.id;

  RETURN jsonb_build_object(
    'entity_type', v_row.entity_type,
    'entity_id', v_row.entity_id,
    'details', v_row.details);
END;
$$;

--------------------------------------------------------------------------------
-- nomination_provisional_checked: whether one nomination of the project is a provisional parent a contestant created
--
-- Answers private.nomination_is_provisional for the nomination p_nomination_id names in p_project_id.
--
-- Refusals: 42501 when the caller does not hold `nomination.confirm` on p_project_id, asked before anything is read; P0002 when the id names no nomination of that project.
--
-- SECURITY DEFINER because the predicate reads public.grants and no API role may execute it. admin_nomination_actions, which runs as its caller, reaches it only through this function, so `authenticated` and `service_role` hold EXECUTE; the gate above keeps the answer to the holders of `nomination.confirm`.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_provisional_checked (p_project_id uuid, p_nomination_id uuid) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_row public.nominations;
BEGIN
  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'nomination.confirm'), false) THEN
    RAISE EXCEPTION 'nomination_provisional_checked: the caller may not review nominations in this project'
      USING ERRCODE = '42501';
  END IF;

  SELECT n.* INTO v_row
  FROM public.nominations n
  WHERE n.id = p_nomination_id
    AND n.project_id = p_project_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'nomination_provisional_checked: the id names no nomination of the project'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN private.nomination_is_provisional(v_row);
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.nomination_provisional_checked (uuid, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.nomination_provisional_checked (uuid, uuid) TO authenticated,
service_role;

--------------------------------------------------------------------------------
-- nomination_write_refused: the refusal of an admin_nomination_actions write that wrote no row
--
-- Called by admin_nomination_actions when a version-guarded UPDATE or DELETE of a nomination wrote nothing, and always raises. It reads the nomination's `updated_at` as the caller sees it: a row holding another version than p_expected_version raises SQLSTATE OV007 and `admin_nomination_actions: <p_label> names a nomination that has changed since it was read`; otherwise the row was refused by its policies, column grants or triggers, or the caller cannot see it, and the call raises 42501 and `admin_nomination_actions: <p_label> names a nomination the caller cannot <p_verb>`. The order of the two checks is stated here and nowhere else, as private.entity_write_refused states it for the entity writers.
--
-- SECURITY INVOKER, so it sees what the caller's policies let it see; admin_nomination_actions calls it as its caller, so `authenticated` holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_write_refused (
  p_label text,
  p_nomination_id uuid,
  p_expected_version timestamptz,
  p_verb text DEFAULT 'write'
) RETURNS void LANGUAGE plpgsql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.nominations n
    WHERE n.id = p_nomination_id
      AND n.updated_at <> p_expected_version
  ) THEN
    RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that has changed since it was read', p_label
      USING ERRCODE = 'OV007';
  END IF;

  RAISE EXCEPTION 'admin_nomination_actions: % names a nomination the caller cannot %', p_label, p_verb
    USING ERRCODE = '42501';
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.nomination_write_refused (text, uuid, timestamptz, text)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.nomination_write_refused (text, uuid, timestamptz, text) TO authenticated;

--------------------------------------------------------------------------------
-- admin_nomination_actions: an administrator's resolutions and corrections of nominations and name requests
--
-- p_actions is an array of 1 to 1000 actions on p_project_id. A `members` list holds 1 to 1000 distinct `{ "id", "version" }` of nominations; every `version`, `request_version` and `entity_version` is the `updated_at` the caller read, as PostgREST returned it.
-- - `{ "action": "link", "members", "parent_entity_id" }`: each member is placed under the named party's nomination at the member's own election, constituency and round, found or created (private.parent_nomination_resolved), and its requested parent is cleared. A candidate's parent is an organization, an organization's an alliance.
-- - `{ "action": "create", "members", "entity": { "name", "short_name"?, "color"? } }`: inserts the party, an organization for candidate members and an alliance for organization members, confirmed, then links as `link` does.
-- - `{ "action": "accept", "members" }`: reads the requested name from the members, which must agree on it under private.requested_name_key, and links to the project's one party whose name in any locale has that key; with none, creates a confirmed party holding only the name, trimmed and with its inner blanks collapsed (private.blank_collapsed), in the project's default locale; with several, refuses the row `ambiguous`.
-- - `{ "action": "reject", "members", "reason"? }`: clears the requested parent and leaves each member without a parent.
-- - `{ "action": "confirm" | "unconfirm", "id", "version" }`: sets the nomination's confirmation; a nomination that already holds it is not written.
-- - `{ "action": "symbol", "id", "version", "symbol" }`: writes the symbol as private.nomination_symbol_checked answers it: trimmed, a blank or null one as NULL, at most 50 characters.
-- - `{ "action": "merge", "id", "version", "parent_entity_id" }`: places every child of the provisional parent `id` under the named party's nomination at the provisional parent's contest, then deletes the provisional parent.
-- - `{ "action": "delete", "id", "version", "reason"? }`: leaves every child of the provisional parent `id` without a parent and unconfirmed, then deletes the provisional parent.
-- - `{ "action": "approve-name", "request_id", "request_version", "entity_version" }`: writes the requested names through update_entity_properties and marks the request approved.
-- - `{ "action": "reject-name", "request_id", "request_version", "reason"? }`: marks the request rejected.
-- link, create, accept and reject act only on members that ask for a parent (public.nomination_requests_parent); merge and delete only on a provisional parent (private.nomination_provisional_checked), which a parent nomination an administrator created never is. No action but `confirm` sets a nomination confirmed.
--
-- Each action is written on its own: a refused action writes nothing and the actions beside it stand. A version that differs from the stored `updated_at` refuses its action, and every write also names the version, so a row written in between is refused too (private.nomination_write_refused).
--
-- Returns `{ "batch_id", "results" }`. `results` holds one `{ "index", "outcome" }` per action, `index` counting from 0, with `outcome` one of: `done`; `changed` (OV007, a newer version); `parent-required` (OV008, or the end-of-transaction parent rule, where the election needs the nomination to have a parent); `forbidden` (42501); `duplicate` (23505, the entity already stands under that parent at that contest); `ambiguous` (OV010, several parties match an accept); `not-found` (P0002: no such row in the project, no pending request, not a provisional parent); `failed` (anything else, such as confirming a nomination that still asks for a parent). A landed `link`, `create` or `accept` adds `parents_created`, the parent nominations it inserted; a landed `create`, and an `accept` that created its party, add `created_entity_id`, `created_entity_type` and `created_entity_version`. `batch_id` names the notices the call recorded, and is null when it recorded none.
--
-- Who may act: the whole call needs `project.edit_entities` on p_project_id, asked first, so a contestant and another project's administrator are refused whatever the policies would admit. That is the permission that decides a name request, because an approval writes the names a holder of it may write directly. Every other action also needs `nomination.confirm` on p_project_id, asked before the action reads anything: a holder of `project.edit_entities` without it, such as a project editor, has each such action refused `forbidden` and its name actions land.
--
-- Refusals of the whole call: 42501 for a caller without `project.edit_entities`; 22023 for an argument of another shape, a reason over 1000 characters and a symbol over 50 included, before anything is read.
--
-- Records, with each landed action: `nomination.parent` per member, child or removed parent naming the nomination; `entity.create` with the column names on a created party; `nomination.confirm`, `nomination.unconfirm` or `nomination.symbol` naming the nomination; `nomination.merge` or `nomination.delete` on the provisional parent's party naming it, and `nomination.unconfirm` for each confirmed child a delete unconfirms; for an approved name request `entity.update` through update_entity_properties when the names changed, and `name.approve` with no fields; `name.reject` with no fields. A decided notice per member of a link, create, accept or reject, per child of a delete (`removed`) and for a decided name request, sharing one `batch_id`; a reason is stored in the notice alone.
--
-- SECURITY INVOKER: every write meets the policies, column grants and triggers of the rows it touches as a direct write would. The notices and the provisional test go through private definer helpers that ask the caller's permission themselves.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_nomination_actions (p_project_id uuid, p_actions jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  c_kinds constant text[] := ARRAY[
    'link', 'create', 'accept', 'reject', 'confirm', 'unconfirm', 'symbol', 'merge', 'delete', 'approve-name', 'reject-name'];
  v_action jsonb;
  v_index integer;
  v_kind text;
  v_label text;
  v_members jsonb;
  v_member jsonb;
  v_entity jsonb;
  v_results jsonb := '[]'::jsonb;
  v_result jsonb;
  v_batch uuid;
  v_row_batch uuid;
  v_row_noticed boolean;
  v_state text;
  v_message text;
  v_nomination public.nominations;
  v_child public.nominations;
  v_request public.contestant_requests;
  v_version timestamptz;
  v_written uuid;
  v_entity_id uuid;
  v_member_type public.entity_type;
  v_parent_type public.entity_type;
  v_parent_entity uuid;
  v_parent_nomination uuid;
  v_created boolean;
  v_parents_created integer;
  v_requested text;
  v_key text;
  v_outcome text;
  v_matches uuid[];
  v_name jsonb;
  v_short_name jsonb;
  v_color jsonb;
  v_columns text[];
  v_created_version timestamptz;
  v_symbol text;
  v_reason text;
  v_confirm boolean;
  v_may_confirm boolean;
BEGIN
  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'admin_nomination_actions: the caller may not resolve requests in this project'
      USING ERRCODE = '42501';
  END IF;

  v_may_confirm := COALESCE(public.user_can('project', p_project_id, 'nomination.confirm'), false);

  -- The shape of the whole argument, before anything is read.
  IF jsonb_typeof(p_actions) IS DISTINCT FROM 'array' OR jsonb_array_length(p_actions) NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'admin_nomination_actions: p_actions must be an array of 1 to 1000 actions'
      USING ERRCODE = '22023';
  END IF;

  FOR v_action, v_index IN SELECT t.a, (t.o - 1)::integer FROM jsonb_array_elements(p_actions) WITH ORDINALITY AS t (a, o) LOOP
    v_label := format('p_actions[%s]', v_index);
    v_kind := v_action ->> 'action';

    IF jsonb_typeof(v_action) IS DISTINCT FROM 'object'
       OR jsonb_typeof(v_action -> 'action') IS DISTINCT FROM 'string'
       OR NOT v_kind = ANY (c_kinds) THEN
      RAISE EXCEPTION 'admin_nomination_actions: % is not an object naming one of the actions %', v_label, c_kinds
        USING ERRCODE = '22023';
    END IF;

    IF v_kind IN ('link', 'create', 'accept', 'reject') THEN
      v_members := v_action -> 'members';
      IF jsonb_typeof(v_members) IS DISTINCT FROM 'array'
         OR jsonb_array_length(v_members) NOT BETWEEN 1 AND 1000
         OR EXISTS (
           SELECT 1
           FROM jsonb_array_elements(v_members) AS m (value)
           WHERE jsonb_typeof(m.value) <> 'object'
             OR jsonb_typeof(m.value -> 'id') IS DISTINCT FROM 'string'
             OR NOT pg_input_is_valid(m.value ->> 'id', 'uuid')
             OR jsonb_typeof(m.value -> 'version') IS DISTINCT FROM 'string'
             OR NOT pg_input_is_valid(m.value ->> 'version', 'timestamptz')
         )
         OR (SELECT count(DISTINCT lower(m.value ->> 'id')) FROM jsonb_array_elements(v_members) AS m (value))
            <> jsonb_array_length(v_members) THEN
        RAISE EXCEPTION 'admin_nomination_actions: % must hold 1 to 1000 members, each a distinct nomination id with its version', v_label
          USING ERRCODE = '22023';
      END IF;
    ELSIF v_kind IN ('approve-name', 'reject-name') THEN
      IF jsonb_typeof(v_action -> 'request_id') IS DISTINCT FROM 'string'
         OR NOT pg_input_is_valid(v_action ->> 'request_id', 'uuid')
         OR jsonb_typeof(v_action -> 'request_version') IS DISTINCT FROM 'string'
         OR NOT pg_input_is_valid(v_action ->> 'request_version', 'timestamptz')
         OR (v_kind = 'approve-name' AND (
           jsonb_typeof(v_action -> 'entity_version') IS DISTINCT FROM 'string'
           OR NOT pg_input_is_valid(v_action ->> 'entity_version', 'timestamptz'))) THEN
        RAISE EXCEPTION 'admin_nomination_actions: % must name a request with its version, and an approval the entity''s version', v_label
          USING ERRCODE = '22023';
      END IF;
    ELSIF jsonb_typeof(v_action -> 'id') IS DISTINCT FROM 'string'
       OR NOT pg_input_is_valid(v_action ->> 'id', 'uuid')
       OR jsonb_typeof(v_action -> 'version') IS DISTINCT FROM 'string'
       OR NOT pg_input_is_valid(v_action ->> 'version', 'timestamptz') THEN
      RAISE EXCEPTION 'admin_nomination_actions: % must name a nomination id with its version', v_label
        USING ERRCODE = '22023';
    END IF;

    IF v_kind IN ('link', 'merge')
       AND (jsonb_typeof(v_action -> 'parent_entity_id') IS DISTINCT FROM 'string'
         OR NOT pg_input_is_valid(v_action ->> 'parent_entity_id', 'uuid')) THEN
      RAISE EXCEPTION 'admin_nomination_actions: % must name the parent_entity_id of a party', v_label
        USING ERRCODE = '22023';
    END IF;

    IF v_kind = 'create' THEN
      v_entity := v_action -> 'entity';
      IF jsonb_typeof(v_entity) IS DISTINCT FROM 'object'
         OR EXISTS (
           SELECT 1
           FROM jsonb_object_keys(CASE WHEN jsonb_typeof(v_entity) = 'object' THEN v_entity ELSE '{}'::jsonb END) AS k
           WHERE k NOT IN ('name', 'short_name', 'color')
         )
         OR NOT public.is_localized_string(v_entity -> 'name')
         OR NOT EXISTS (
           SELECT 1
           FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'name') = 'object' THEN v_entity -> 'name' ELSE '{}'::jsonb END) AS v
           WHERE private.blank_trimmed(v.value) <> ''
         )
         OR (jsonb_typeof(v_entity -> 'short_name') NOT IN ('null') AND NOT public.is_localized_string(v_entity -> 'short_name'))
         OR jsonb_typeof(v_entity -> 'color') NOT IN ('null', 'object')
         OR EXISTS (
           SELECT 1
           FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'name') = 'object' THEN v_entity -> 'name' ELSE '{}'::jsonb END) AS v
           WHERE char_length(private.blank_trimmed(v.value)) > 200
         )
         OR EXISTS (
           SELECT 1
           FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'short_name') = 'object' THEN v_entity -> 'short_name' ELSE '{}'::jsonb END) AS v
           WHERE char_length(private.blank_trimmed(v.value)) > 200
         ) THEN
        RAISE EXCEPTION 'admin_nomination_actions: % must hold an entity with a localized name, and optionally a localized short_name and a color, each name at most 200 characters', v_label
          USING ERRCODE = '22023';
      END IF;
    END IF;

    IF v_kind = 'symbol' THEN
      IF NOT v_action ? 'symbol' OR jsonb_typeof(v_action -> 'symbol') NOT IN ('string', 'null') THEN
        RAISE EXCEPTION 'admin_nomination_actions: % must hold a symbol that is a string or null', v_label
          USING ERRCODE = '22023';
      END IF;
      PERFORM private.nomination_symbol_checked(v_action ->> 'symbol', 'admin_nomination_actions', v_label);
    END IF;

    IF v_kind IN ('reject', 'delete', 'reject-name')
       AND v_action ? 'reason'
       AND (jsonb_typeof(v_action -> 'reason') NOT IN ('string', 'null')
         OR char_length(v_action ->> 'reason') > 1000) THEN
      RAISE EXCEPTION 'admin_nomination_actions: % has a reason that is not a string of at most 1000 characters', v_label
        USING ERRCODE = '22023';
    END IF;
  END LOOP;

  -- Each action in its own sub-transaction: a refusal rolls back that action's writes, audit rows and notices, and the loop goes on.
  FOR v_action, v_index IN SELECT t.a, (t.o - 1)::integer FROM jsonb_array_elements(p_actions) WITH ORDINALITY AS t (a, o) LOOP
    v_label := format('p_actions[%s]', v_index);
    v_kind := v_action ->> 'action';
    v_result := jsonb_build_object('index', v_index);
    v_row_batch := COALESCE(v_batch, gen_random_uuid());
    v_row_noticed := false;
    v_reason := NULLIF(v_action ->> 'reason', '');

    BEGIN
      IF NOT v_may_confirm AND v_kind NOT IN ('approve-name', 'reject-name') THEN
        RAISE EXCEPTION 'admin_nomination_actions: % needs nomination.confirm, which the caller does not hold in this project', v_label
          USING ERRCODE = '42501';
      END IF;

      IF v_kind IN ('link', 'create', 'accept', 'reject') THEN
        -- Every member is read in the project at its version, and must ask for a parent.
        v_parent_type := NULL;
        v_key := NULL;
        v_requested := NULL;

        FOR v_member IN SELECT m.value FROM jsonb_array_elements(v_action -> 'members') AS m (value) LOOP
          SELECT n.* INTO v_nomination
          FROM public.nominations n
          WHERE n.id = (v_member ->> 'id')::uuid
            AND n.project_id = p_project_id;

          IF NOT FOUND THEN
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that is not in the project', v_label
              USING ERRCODE = 'P0002';
          END IF;

          IF v_nomination.updated_at IS DISTINCT FROM (v_member ->> 'version')::timestamptz THEN
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that has changed since it was read', v_label
              USING ERRCODE = 'OV007';
          END IF;

          IF NOT public.nomination_requests_parent(v_nomination.custom_data) THEN
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that asks for no parent', v_label
              USING ERRCODE = 'P0002';
          END IF;

          v_member_type := CASE v_nomination.entity_type
            WHEN 'candidate' THEN 'organization'::public.entity_type
            WHEN 'organization' THEN 'alliance'::public.entity_type
          END;

          IF v_member_type IS NULL OR v_member_type IS DISTINCT FROM COALESCE(v_parent_type, v_member_type) THEN
            RAISE EXCEPTION 'admin_nomination_actions: the members of % must all be candidates or all be organizations', v_label
              USING ERRCODE = '22023';
          END IF;
          v_parent_type := v_member_type;

          IF v_kind = 'accept' THEN
            IF v_key IS NULL THEN
              v_key := private.requested_name_key(v_nomination.custom_data ->> 'requestedParentOrganization');
              v_requested := private.blank_collapsed(v_nomination.custom_data ->> 'requestedParentOrganization');
            ELSIF private.requested_name_key(v_nomination.custom_data ->> 'requestedParentOrganization') IS DISTINCT FROM v_key THEN
              RAISE EXCEPTION 'admin_nomination_actions: the members of % ask for different parents', v_label
                USING ERRCODE = '22023';
            END IF;
          END IF;
        END LOOP;

        IF v_kind = 'reject' THEN
          FOR v_member IN SELECT m.value FROM jsonb_array_elements(v_action -> 'members') AS m (value) LOOP
            SELECT n.* INTO v_nomination FROM public.nominations n WHERE n.id = (v_member ->> 'id')::uuid;

            IF v_nomination.parent_nomination_id IS NULL
               AND COALESCE(public.nomination_shape_rule(
                 (SELECT e.nomination_shape FROM public.elections e WHERE e.id = v_nomination.election_id),
                 v_nomination.entity_type) = 'parent_required', false) THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a nomination whose election requires a parent', v_label
                USING ERRCODE = 'OV008';
            END IF;

            UPDATE public.nominations n
            SET custom_data = (private.nomination_parent_target('none', NULL, n.custom_data, NULL)).custom_data
            WHERE n.id = v_nomination.id
              AND n.updated_at = (v_member ->> 'version')::timestamptz
            RETURNING n.id INTO v_written;

            IF v_written IS NULL THEN
              PERFORM private.nomination_write_refused(v_label, v_nomination.id, (v_member ->> 'version')::timestamptz);
            END IF;

            v_entity_id := COALESCE(v_nomination.candidate_id, v_nomination.organization_id);
            PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.parent', ARRAY[v_nomination.id::text]);
            PERFORM private.contestant_notice_record(
              p_project_id, v_nomination.entity_type, v_entity_id, v_nomination.id, 'rejected',
              jsonb_build_object('requested', v_nomination.custom_data ->> 'requestedParentOrganization'),
              v_reason, v_row_batch);
            v_row_noticed := true;
          END LOOP;
        ELSE
          -- The party: named, created, or found by the requested name.
          v_outcome := 'linked';
          v_parent_entity := NULL;

          IF v_kind = 'link' THEN
            v_parent_entity := (v_action ->> 'parent_entity_id')::uuid;
          ELSIF v_kind = 'accept' THEN
            IF v_parent_type = 'organization' THEN
              v_matches := ARRAY(
                SELECT o.id
                FROM public.organizations o
                WHERE o.project_id = p_project_id
                  AND jsonb_typeof(o.name) = 'object'
                  AND EXISTS (SELECT 1 FROM jsonb_each_text(o.name) AS v WHERE private.requested_name_key(v.value) = v_key)
                ORDER BY o.id);
            ELSE
              v_matches := ARRAY(
                SELECT a.id
                FROM public.alliances a
                WHERE a.project_id = p_project_id
                  AND jsonb_typeof(a.name) = 'object'
                  AND EXISTS (SELECT 1 FROM jsonb_each_text(a.name) AS v WHERE private.requested_name_key(v.value) = v_key)
                ORDER BY a.id);
            END IF;

            IF cardinality(v_matches) > 1 THEN
              RAISE EXCEPTION 'admin_nomination_actions: % asks for a name that % parties of the project hold', v_label, cardinality(v_matches)
                USING ERRCODE = 'OV010';
            END IF;
            v_parent_entity := v_matches[1];
          END IF;

          IF v_parent_entity IS NULL THEN
            v_outcome := 'created';

            IF v_kind = 'create' THEN
              v_entity := v_action -> 'entity';
              v_name := (
                SELECT jsonb_object_agg(v.key, private.blank_trimmed(v.value))
                FROM jsonb_each_text(v_entity -> 'name') AS v
                WHERE private.blank_trimmed(v.value) <> '');
              v_short_name := (
                SELECT jsonb_object_agg(v.key, private.blank_trimmed(v.value))
                FROM jsonb_each_text(CASE WHEN jsonb_typeof(v_entity -> 'short_name') = 'object' THEN v_entity -> 'short_name' ELSE '{}'::jsonb END) AS v
                WHERE private.blank_trimmed(v.value) <> '');
              v_color := CASE WHEN jsonb_typeof(v_entity -> 'color') = 'object' THEN v_entity -> 'color' END;
            ELSE
              v_name := jsonb_build_object(public.project_default_locale(p_project_id), v_requested);
              v_short_name := NULL;
              v_color := NULL;
            END IF;

            IF v_parent_type = 'organization' THEN
              INSERT INTO public.organizations (project_id, name, short_name, color, confirmed)
              VALUES (p_project_id, v_name, v_short_name, v_color, true)
              RETURNING id, updated_at INTO v_parent_entity, v_created_version;
            ELSE
              INSERT INTO public.alliances (project_id, name, short_name, color, confirmed)
              VALUES (p_project_id, v_name, v_short_name, v_color, true)
              RETURNING id, updated_at INTO v_parent_entity, v_created_version;
            END IF;

            v_columns := ARRAY['name']
              || CASE WHEN v_short_name IS NOT NULL THEN ARRAY['short_name'] ELSE '{}'::text[] END
              || CASE WHEN v_color IS NOT NULL THEN ARRAY['color'] ELSE '{}'::text[] END
              || ARRAY['confirmed'];
            PERFORM private.audit_record(p_project_id, v_parent_type, v_parent_entity, 'entity.create', v_columns);

            v_result := v_result || jsonb_build_object(
              'created_entity_id', v_parent_entity,
              'created_entity_type', v_parent_type,
              'created_entity_version', v_created_version);
          END IF;

          -- Each member under the party's nomination at its own contest.
          v_parents_created := 0;
          FOR v_member IN SELECT m.value FROM jsonb_array_elements(v_action -> 'members') AS m (value) LOOP
            SELECT n.* INTO v_nomination FROM public.nominations n WHERE n.id = (v_member ->> 'id')::uuid;

            SELECT r.nomination_id, r.created INTO v_parent_nomination, v_created
            FROM private.parent_nomination_resolved(
              p_project_id, v_parent_type, v_parent_entity,
              v_nomination.election_id, v_nomination.constituency_id, v_nomination.election_round,
              'admin_nomination_actions', v_label) AS r;

            IF v_parent_nomination IS NULL THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a party whose nomination the caller cannot read or create', v_label
                USING ERRCODE = '42501';
            END IF;

            IF v_created THEN
              v_parents_created := v_parents_created + 1;
            END IF;

            UPDATE public.nominations n
            SET parent_nomination_id = v_parent_nomination,
                custom_data = (private.nomination_parent_target('entity', NULL, n.custom_data, NULL)).custom_data
            WHERE n.id = v_nomination.id
              AND n.updated_at = (v_member ->> 'version')::timestamptz
            RETURNING n.id INTO v_written;

            IF v_written IS NULL THEN
              PERFORM private.nomination_write_refused(v_label, v_nomination.id, (v_member ->> 'version')::timestamptz);
            END IF;

            v_entity_id := COALESCE(v_nomination.candidate_id, v_nomination.organization_id);
            PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.parent', ARRAY[v_nomination.id::text]);
            PERFORM private.contestant_notice_record(
              p_project_id, v_nomination.entity_type, v_entity_id, v_nomination.id, 'approved',
              jsonb_build_object(
                'requested', v_nomination.custom_data ->> 'requestedParentOrganization',
                'parent_entity_type', v_parent_type,
                'parent_entity_id', v_parent_entity)
                || CASE WHEN v_outcome = 'created' THEN jsonb_build_object('created', true) ELSE '{}'::jsonb END,
              NULL, v_row_batch);
            v_row_noticed := true;
          END LOOP;

          v_result := v_result || jsonb_build_object('parents_created', v_parents_created);
        END IF;
      ELSIF v_kind IN ('confirm', 'unconfirm', 'symbol', 'merge', 'delete') THEN
        v_version := (v_action ->> 'version')::timestamptz;

        SELECT n.* INTO v_nomination
        FROM public.nominations n
        WHERE n.id = (v_action ->> 'id')::uuid
          AND n.project_id = p_project_id;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that is not in the project', v_label
            USING ERRCODE = 'P0002';
        END IF;

        IF v_nomination.updated_at IS DISTINCT FROM v_version THEN
          RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that has changed since it was read', v_label
            USING ERRCODE = 'OV007';
        END IF;

        v_entity_id := COALESCE(v_nomination.candidate_id, v_nomination.organization_id, v_nomination.faction_id, v_nomination.alliance_id);
        v_written := v_nomination.id;

        IF v_kind IN ('confirm', 'unconfirm') THEN
          v_confirm := v_kind = 'confirm';
          IF v_nomination.confirmed IS DISTINCT FROM v_confirm THEN
            UPDATE public.nominations n
            SET confirmed = v_confirm
            WHERE n.id = v_nomination.id
              AND n.updated_at = v_version
            RETURNING n.id INTO v_written;

            IF v_written IS NOT NULL THEN
              PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.' || v_kind, ARRAY[v_nomination.id::text]);
            END IF;
          END IF;
        ELSIF v_kind = 'symbol' THEN
          v_symbol := private.nomination_symbol_checked(v_action ->> 'symbol', 'admin_nomination_actions', v_label);
          IF v_nomination.election_symbol IS DISTINCT FROM v_symbol THEN
            UPDATE public.nominations n
            SET election_symbol = v_symbol
            WHERE n.id = v_nomination.id
              AND n.updated_at = v_version
            RETURNING n.id INTO v_written;

            IF v_written IS NOT NULL THEN
              PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.symbol', ARRAY[v_nomination.id::text]);
            END IF;
          END IF;
        ELSE
          IF NOT private.nomination_provisional_checked(p_project_id, v_nomination.id) THEN
            RAISE EXCEPTION 'admin_nomination_actions: % names a nomination that is not a provisional parent', v_label
              USING ERRCODE = 'P0002';
          END IF;

          IF v_kind = 'merge' THEN
            v_parent_entity := (v_action ->> 'parent_entity_id')::uuid;
            IF v_parent_entity = v_entity_id THEN
              RAISE EXCEPTION 'admin_nomination_actions: % merges a provisional parent into its own party', v_label
                USING ERRCODE = '22023';
            END IF;

            SELECT r.nomination_id INTO v_parent_nomination
            FROM private.parent_nomination_resolved(
              p_project_id, v_nomination.entity_type, v_parent_entity,
              v_nomination.election_id, v_nomination.constituency_id, v_nomination.election_round,
              'admin_nomination_actions', v_label) AS r;

            IF v_parent_nomination IS NULL THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a party whose nomination the caller cannot read or create', v_label
                USING ERRCODE = '42501';
            END IF;
          END IF;

          FOR v_child IN
            SELECT n.* FROM public.nominations n WHERE n.parent_nomination_id = v_nomination.id ORDER BY n.id
          LOOP
            IF v_kind = 'delete'
               AND COALESCE(public.nomination_shape_rule(
                 (SELECT e.nomination_shape FROM public.elections e WHERE e.id = v_child.election_id),
                 v_child.entity_type) = 'parent_required', false) THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a provisional parent whose child''s election requires a parent', v_label
                USING ERRCODE = 'OV008';
            END IF;

            IF v_kind = 'merge' THEN
              UPDATE public.nominations n
              SET parent_nomination_id = v_parent_nomination
              WHERE n.id = v_child.id
                AND n.updated_at = v_child.updated_at
              RETURNING n.id INTO v_written;
            ELSE
              UPDATE public.nominations n
              SET parent_nomination_id = NULL,
                  confirmed = false
              WHERE n.id = v_child.id
                AND n.updated_at = v_child.updated_at
              RETURNING n.id INTO v_written;
            END IF;

            IF v_written IS NULL THEN
              RAISE EXCEPTION 'admin_nomination_actions: % names a provisional parent whose children have changed since they were read', v_label
                USING ERRCODE = 'OV007';
            END IF;

            PERFORM private.audit_record(
              p_project_id, v_child.entity_type,
              COALESCE(v_child.candidate_id, v_child.organization_id, v_child.faction_id, v_child.alliance_id),
              'nomination.parent', ARRAY[v_child.id::text]);

            IF v_kind = 'delete' THEN
              IF v_child.confirmed THEN
                PERFORM private.audit_record(
                  p_project_id, v_child.entity_type,
                  COALESCE(v_child.candidate_id, v_child.organization_id, v_child.faction_id, v_child.alliance_id),
                  'nomination.unconfirm', ARRAY[v_child.id::text]);
              END IF;

              PERFORM private.contestant_notice_record(
                p_project_id, v_child.entity_type,
                COALESCE(v_child.candidate_id, v_child.organization_id, v_child.faction_id, v_child.alliance_id),
                v_child.id, 'removed',
                jsonb_build_object(
                  'requested', NULL,
                  'parent_entity_type', v_nomination.entity_type,
                  'parent_entity_id', v_entity_id),
                v_reason, v_row_batch);
              v_row_noticed := true;
            END IF;
          END LOOP;

          DELETE FROM public.nominations n
          WHERE n.id = v_nomination.id
            AND n.updated_at = v_version
          RETURNING n.id INTO v_written;

          IF v_written IS NULL THEN
            PERFORM private.nomination_write_refused(v_label, v_nomination.id, v_version, 'delete');
          END IF;

          PERFORM private.audit_record(p_project_id, v_nomination.entity_type, v_entity_id, 'nomination.' || v_kind, ARRAY[v_nomination.id::text]);
        END IF;

        IF v_written IS NULL THEN
          PERFORM private.nomination_write_refused(v_label, v_nomination.id, v_version);
        END IF;
      ELSE
        -- approve-name and reject-name.
        SELECT r.* INTO v_request
        FROM public.contestant_requests r
        WHERE r.id = (v_action ->> 'request_id')::uuid
          AND r.project_id = p_project_id
          AND r.kind = 'name'
          AND r.status = 'pending';

        IF NOT FOUND THEN
          RAISE EXCEPTION 'admin_nomination_actions: % names no pending name request of the project', v_label
            USING ERRCODE = 'P0002';
        END IF;

        IF v_request.updated_at IS DISTINCT FROM (v_action ->> 'request_version')::timestamptz THEN
          RAISE EXCEPTION 'admin_nomination_actions: % names a name request that has changed since it was read', v_label
            USING ERRCODE = 'OV007';
        END IF;

        v_entity_id := v_request.entity_id;

        IF v_kind = 'approve-name' THEN
          PERFORM public.update_entity_properties(
            v_request.entity_type, v_entity_id, v_request.details, (v_action ->> 'entity_version')::timestamptz);
          PERFORM private.name_request_decided(
            p_project_id, v_request.id, v_request.updated_at, 'approved', NULL, v_row_batch);
          PERFORM private.audit_record(p_project_id, v_request.entity_type, v_entity_id, 'name.approve', '{}'::text[]);
        ELSE
          PERFORM private.name_request_decided(
            p_project_id, v_request.id, v_request.updated_at, 'rejected', v_reason, v_row_batch);
          PERFORM private.audit_record(p_project_id, v_request.entity_type, v_entity_id, 'name.reject', '{}'::text[]);
        END IF;
        v_row_noticed := true;
      END IF;

      -- Raise the end-of-transaction parent rule inside this action, and leave the constraint deferred.
      SET CONSTRAINTS public.validate_nomination_parent_required IMMEDIATE;
      SET CONSTRAINTS public.validate_nomination_parent_required DEFERRED;

      v_result := v_result || jsonb_build_object('outcome', 'done');
      IF v_row_noticed THEN
        v_batch := v_row_batch;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_message = MESSAGE_TEXT;
      v_result := jsonb_build_object(
        'index', v_index,
        'outcome', CASE
          WHEN v_state = 'OV007' THEN 'changed'
          WHEN v_state = 'OV008' OR (v_state = '23514' AND v_message LIKE 'Nomination parent required:%') THEN 'parent-required'
          WHEN v_state = '42501' THEN 'forbidden'
          WHEN v_state = '23505' THEN 'duplicate'
          WHEN v_state = 'OV010' THEN 'ambiguous'
          WHEN v_state = 'P0002' THEN 'not-found'
          ELSE 'failed'
        END);
    END;

    v_results := v_results || jsonb_build_array(v_result);
  END LOOP;

  RETURN jsonb_build_object('batch_id', v_batch, 'results', v_results);
END;
$$;

--------------------------------------------------------------------------------
-- admin_pending_tasks: one page of a project's pending tasks, oldest first
--
-- Arguments: the project; the kind, null for every kind or one of `requested-party`, `requested-alliance`, `provisional`, `unconfirmed` and `name-change` (any other raises 22023); the election, null for every election; a free-text query; the offset, at least 0; and the page size, clamped to 1..50.
--
-- The kinds, over the nominations of the project at their election's current round in an election whose nomination shape admits them (private.nomination_writable):
-- - `requested-party` and `requested-alliance`: the nominations of candidates and of organizations that ask for a parent (public.nomination_requests_parent), one row per election and requested-name key (private.requested_name_key);
-- - `provisional`: a parent nomination a contestant created (private.nomination_is_provisional) that asks for no parent;
-- - `unconfirmed`: an unconfirmed nomination that asks for no parent and is not provisional, an administrator's parent nomination among them;
-- - `name-change`: a pending name request, with the election filter one whose entity is nominated in that election.
--
-- Returns `{ "rows", "total", "may_resolve_nominations", "may_resolve_names", "default_locale", "elections" }`: the page, ordered by `sort_at`, kind and id; the number of rows that pass the filters; whether the caller may resolve the nomination rows, holding `nomination.confirm` on the project, and the name-change rows, holding `project.edit_entities` there, as admin_nomination_actions asks them; the project's default locale; and every election of the project, `{ "id", "name" }`. Every row has `kind`, `id` and `sort_at`, plus:
-- - a group: `id` `group:<election id>:<md5 of the key>`, suffixed `:alliance` for an alliance group; `election` `{ id, name }`; `requested_name`, the earliest member's spelling; `name_key`; `parent_required`, whether the election requires the members to have a parent; `accept_effect`, `{ "type": "link", "entity_id", "name" }` when exactly one party of the project (an alliance for an alliance group) holds a name with the key in any locale, `{ "type": "ambiguous" }` when several do and `{ "type": "create" }` when none does; and `members`, oldest first, each `{ nomination_id, version, entity_type, entity_id, contestant_name, constituency: { id, name } }`. `sort_at` is the oldest member's `created_at`.
-- - a provisional parent: `nomination_id`, `version`, `entity_type`, `entity_id`, `name`, `entity_confirmed`, `election`, `constituency`, `children_count`, `parent_required` (whether a child stands where a parent is required) and `created_at`. `entity_confirmed` is the party's or alliance's own confirmation: confirming the nomination does not confirm the party, and voters see it only once both are.
-- - an unconfirmed nomination: `nomination_id`, `version`, `entity_type`, `entity_id`, `contestant_name`, `entity_confirmed`, `election`, `constituency` and `election_symbol`.
-- - a name change: `request_id`, `request_version`, `entity_type`, `entity_id`, `entity_version`, `current`, the entity's names in the shape of the request, and `requested`, the request's names.
-- `contestant_name` is a candidate's first and last name as one string, and another entity's localized name. A `version` is the `updated_at` admin_nomination_actions compares.
--
-- The query matches, case-insensitively and as a literal substring compared with strpos, the requested names and their key, the contestants' names, the parties' names (a provisional parent's own, an unconfirmed nomination's parent's) and a name request's current and requested names. No address and no reason is returned or searched.
--
-- For a caller who holds `project.edit_entities` on p_project_id; NULL, never a raise, for everyone else, asked before the kind is checked. It writes nothing.
--
-- SECURITY DEFINER because the provisional test reads public.grants and a parent's name is returned where the caller's policies might refuse it. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_pending_tasks (
  p_project_id uuid,
  p_kind text,
  p_election_id uuid,
  p_search text,
  p_offset integer,
  p_limit integer
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 50);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_search text := NULLIF(lower(btrim(p_search)), '');
  v_result jsonb;
BEGIN
  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RETURN NULL;
  END IF;

  IF p_kind IS NOT NULL AND p_kind NOT IN ('requested-party', 'requested-alliance', 'provisional', 'unconfirmed', 'name-change') THEN
    RAISE EXCEPTION 'admin_pending_tasks: unknown kind'
      USING ERRCODE = '22023';
  END IF;

  WITH noms AS (
    SELECT
      n.id,
      n.entity_type,
      COALESCE(n.candidate_id, n.organization_id, n.faction_id, n.alliance_id) AS entity_id,
      n.election_id,
      n.custom_data ->> 'requestedParentOrganization' AS requested,
      n.election_symbol,
      n.created_at,
      to_jsonb(n.updated_at) AS version,
      public.nomination_requests_parent(n.custom_data) AS requests,
      private.nomination_is_provisional(n) AS provisional,
      n.confirmed,
      COALESCE(public.nomination_shape_rule(e.nomination_shape, n.entity_type) = 'parent_required', false) AS parent_required,
      jsonb_build_object('id', e.id, 'name', e.name) AS election,
      jsonb_build_object('id', co.id, 'name', co.name) AS constituency,
      CASE
        WHEN c.id IS NOT NULL THEN to_jsonb(concat_ws(' ', c.first_name, c.last_name))
        ELSE COALESCE(o.name, f.name, a.name)
      END AS contestant_name,
      COALESCE(c.confirmed, o.confirmed, f.confirmed, a.confirmed) AS entity_confirmed,
      CASE
        WHEN c.id IS NOT NULL THEN concat_ws(' ', c.first_name, c.last_name)
        ELSE (
          SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(
            CASE WHEN jsonb_typeof(COALESCE(o.name, f.name, a.name)) = 'object' THEN COALESCE(o.name, f.name, a.name) END
          ) t
        )
      END AS name_text,
      (
        SELECT string_agg(t.value, E'\n')
        FROM jsonb_each_text(
          CASE WHEN jsonb_typeof(COALESCE(po.name, pf.name, pa.name)) = 'object' THEN COALESCE(po.name, pf.name, pa.name) END
        ) t
      ) AS parent_text
    FROM public.nominations n
    JOIN public.elections e ON e.id = n.election_id
    JOIN public.constituencies co ON co.id = n.constituency_id
    LEFT JOIN public.candidates c ON c.id = n.candidate_id
    LEFT JOIN public.organizations o ON o.id = n.organization_id
    LEFT JOIN public.factions f ON f.id = n.faction_id
    LEFT JOIN public.alliances a ON a.id = n.alliance_id
    LEFT JOIN public.nominations pn ON pn.id = n.parent_nomination_id
    LEFT JOIN public.organizations po ON po.id = pn.organization_id
    LEFT JOIN public.factions pf ON pf.id = pn.faction_id
    LEFT JOIN public.alliances pa ON pa.id = pn.alliance_id
    WHERE n.project_id = p_project_id
      AND (p_election_id IS NULL OR n.election_id = p_election_id)
      AND private.nomination_writable(n, e, n.entity_type)
  ), grp AS (
    SELECT
      CASE WHEN noms.entity_type = 'candidate' THEN 'requested-party' ELSE 'requested-alliance' END AS kind,
      noms.election_id,
      COALESCE(private.requested_name_key(noms.requested), '') AS name_key,
      min(noms.created_at) AS sort_at,
      (array_agg(noms.election))[1] AS election,
      (array_agg(noms.requested ORDER BY noms.created_at, noms.id))[1] AS requested_name,
      bool_or(noms.parent_required) AS parent_required,
      jsonb_agg(
        jsonb_build_object(
          'nomination_id', noms.id,
          'version', noms.version,
          'entity_type', noms.entity_type,
          'entity_id', noms.entity_id,
          'contestant_name', noms.contestant_name,
          'constituency', noms.constituency)
        ORDER BY noms.created_at, noms.id) AS members,
      string_agg(concat_ws(E'\n', noms.requested, noms.name_text), E'\n') AS haystack
    FROM noms
    WHERE noms.requests
      AND noms.entity_type IN ('candidate', 'organization')
    GROUP BY 1, 2, 3
  ), tasks AS (
    SELECT
      grp.kind,
      'group:' || grp.election_id || ':' || md5(grp.name_key)
        || CASE WHEN grp.kind = 'requested-alliance' THEN ':alliance' ELSE '' END AS id,
      grp.sort_at,
      jsonb_build_object(
        'election', grp.election,
        'requested_name', grp.requested_name,
        'name_key', grp.name_key,
        'parent_required', grp.parent_required,
        'accept_effect', CASE
          WHEN mt.matches = 0 THEN jsonb_build_object('type', 'create')
          WHEN mt.matches = 1 THEN jsonb_build_object('type', 'link', 'entity_id', mt.entity_id, 'name', mt.name)
          ELSE jsonb_build_object('type', 'ambiguous')
        END,
        'members', grp.members) AS body,
      concat_ws(E'\n', grp.haystack, grp.name_key) AS haystack
    FROM grp
    CROSS JOIN LATERAL (
      SELECT
        count(*) AS matches,
        (array_agg(m.id ORDER BY m.id))[1] AS entity_id,
        (array_agg(m.name ORDER BY m.id))[1] AS name
      FROM (
        SELECT o.id, o.name
        FROM public.organizations o
        WHERE grp.kind = 'requested-party'
          AND o.project_id = p_project_id
          AND jsonb_typeof(o.name) = 'object'
          AND EXISTS (SELECT 1 FROM jsonb_each_text(o.name) AS v WHERE private.requested_name_key(v.value) = grp.name_key)
        UNION ALL
        SELECT a.id, a.name
        FROM public.alliances a
        WHERE grp.kind = 'requested-alliance'
          AND a.project_id = p_project_id
          AND jsonb_typeof(a.name) = 'object'
          AND EXISTS (SELECT 1 FROM jsonb_each_text(a.name) AS v WHERE private.requested_name_key(v.value) = grp.name_key)
      ) m
    ) mt
    UNION ALL
    SELECT
      'provisional',
      noms.id::text,
      noms.created_at,
      jsonb_build_object(
        'nomination_id', noms.id,
        'version', noms.version,
        'entity_type', noms.entity_type,
        'entity_id', noms.entity_id,
        'name', noms.contestant_name,
        'entity_confirmed', noms.entity_confirmed,
        'election', noms.election,
        'constituency', noms.constituency,
        'children_count', (
          SELECT count(*)
          FROM public.nominations ch
          WHERE ch.parent_nomination_id = noms.id
        ),
        'parent_required', EXISTS (
          SELECT 1
          FROM public.nominations ch
          JOIN public.elections ce ON ce.id = ch.election_id
          WHERE ch.parent_nomination_id = noms.id
            AND public.nomination_shape_rule(ce.nomination_shape, ch.entity_type) = 'parent_required'
        ),
        'created_at', noms.created_at),
      noms.name_text
    FROM noms
    WHERE noms.provisional
      AND NOT noms.requests
    UNION ALL
    SELECT
      'unconfirmed',
      noms.id::text,
      noms.created_at,
      jsonb_build_object(
        'nomination_id', noms.id,
        'version', noms.version,
        'entity_type', noms.entity_type,
        'entity_id', noms.entity_id,
        'contestant_name', noms.contestant_name,
        'entity_confirmed', noms.entity_confirmed,
        'election', noms.election,
        'constituency', noms.constituency,
        'election_symbol', noms.election_symbol),
      concat_ws(E'\n', noms.name_text, noms.parent_text, noms.election_symbol)
    FROM noms
    WHERE NOT noms.confirmed
      AND NOT noms.requests
      AND NOT noms.provisional
    UNION ALL
    SELECT
      'name-change',
      r.id::text,
      r.created_at,
      jsonb_build_object(
        'request_id', r.id,
        'request_version', to_jsonb(r.updated_at),
        'entity_type', r.entity_type,
        'entity_id', r.entity_id,
        'entity_version', to_jsonb(COALESCE(c.updated_at, o.updated_at)),
        'current', CASE
          WHEN c.id IS NOT NULL THEN jsonb_build_object('first_name', c.first_name, 'last_name', c.last_name)
          ELSE jsonb_build_object('name', o.name)
            || CASE WHEN o.short_name IS NOT NULL THEN jsonb_build_object('short_name', o.short_name) ELSE '{}'::jsonb END
        END,
        'requested', r.details),
      concat_ws(
        E'\n',
        c.first_name || ' ' || c.last_name,
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(o.name) = 'object' THEN o.name END) t),
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(o.short_name) = 'object' THEN o.short_name END) t),
        concat_ws(' ', r.details ->> 'first_name', r.details ->> 'last_name'),
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(r.details -> 'name') = 'object' THEN r.details -> 'name' END) t),
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(r.details -> 'short_name') = 'object' THEN r.details -> 'short_name' END) t))
    FROM public.contestant_requests r
    LEFT JOIN public.candidates c ON c.id = r.candidate_id
    LEFT JOIN public.organizations o ON o.id = r.organization_id
    WHERE r.project_id = p_project_id
      AND r.kind = 'name'
      AND r.status = 'pending'
      AND (c.id IS NOT NULL OR o.id IS NOT NULL)
      AND (
        p_election_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.nominations n
          WHERE n.project_id = p_project_id
            AND n.election_id = p_election_id
            AND n.entity_type = r.entity_type
            AND COALESCE(n.candidate_id, n.organization_id) = r.entity_id
        )
      )
  ), matched AS (
    SELECT tasks.*
    FROM tasks
    WHERE (p_kind IS NULL OR tasks.kind = p_kind)
      AND (v_search IS NULL OR strpos(lower(COALESCE(tasks.haystack, '')), v_search) > 0)
  ), page AS (
    SELECT matched.*
    FROM matched
    ORDER BY matched.sort_at, matched.kind, matched.id
    LIMIT v_limit OFFSET v_offset
  )
  SELECT jsonb_build_object(
    'rows', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object('kind', page.kind, 'id', page.id, 'sort_at', page.sort_at) || page.body
        ORDER BY page.sort_at, page.kind, page.id)
      FROM page
    ), '[]'::jsonb),
    'total', (SELECT count(*) FROM matched),
    'may_resolve_nominations', COALESCE(public.user_can('project', p_project_id, 'nomination.confirm'), false),
    'may_resolve_names', COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false),
    'default_locale', public.project_default_locale(p_project_id),
    'elections', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', el.id, 'name', el.name) ORDER BY el.sort_order NULLS LAST, el.id)
      FROM public.elections el
      WHERE el.project_id = p_project_id
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

--------------------------------------------------------------------------------
-- Admin contestant reads: one address lookup, the shown address, the default-locale sort, the suspended invitation and the renamed answers
--
-- WHAT IT ADDS. private.account_ids_with_email(text), the one lookup of an account by its address, which no role may execute and every definer function that finds an account by address now asks. private.shown_email(text), the address an administrator is shown, stated once for the four answers that show one. The indexes idx_invitations_email and idx_invitations_pending_email_any on public.invitations, which serve private.admin_address_privileged's lookup by address in any project. The invitation state `suspended` and the link refusal `suspended`: an open invitation the project does not honour (private.invitation_mode_allowed) reads `suspended` in admin_contestant_account, and admin_link_request refuses a link for it.
--
-- WHAT IT CHANGES. private.caller_pending_email_taken, private.email_holds_grant_in_project, identity_account_find, admin_link_request and admin_address_change_check find an account by its address through private.account_ids_with_email; identity_account_find trims the placeholder address it is given. private.admin_address_privileged compares the address with each column on its own. admin_contestant_page orders organizations by get_localized over the asked locale and the project's default locale, and names the account state of an editor account that signs in by email `email` where it named it `signed-in`, in its answer and in its filter. admin_address_change_check refuses an address another account holds as `in-use` where it refused it as `taken`. admin_contestant_page, admin_contestant_account and admin_address_change_check show an address through private.shown_email.
--
-- WHAT IT LEAVES. Every table, policy and trigger, and every other function. The privileges of every function it replaces.
--------------------------------------------------------------------------------

--------------------------------------------------------------------------------
-- account_ids_with_email: the accounts whose address is this address
--
-- The ids of the rows of auth.users whose address, lower-cased, equals p_email trimmed and lower-cased, under the nil instance id: the form the auth service itself looks addresses up in, so its index on `(instance_id, lower(email))` serves the lookup. No row for a null address; a caller that must not match a blank one passes it as null. Stated once for every lookup of an account by its address: private.caller_pending_email_taken, private.email_holds_grant_in_project, identity_account_find, admin_link_request and admin_address_change_check.
--
-- SECURITY DEFINER because it reads auth.users. It is called only by definer functions, as their owner, so no role holds EXECUTE. ROWS 1 tells the planner that an address names one account, so a caller's `IN` over it probes by primary key rather than scanning.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.account_ids_with_email (p_email text) RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER ROWS 1
SET
  search_path = '' AS $$
  SELECT u.id
  FROM auth.users u
  WHERE u.instance_id = '00000000-0000-0000-0000-000000000000'::uuid
    AND lower(u.email) = lower(btrim(p_email));
$$;

REVOKE
EXECUTE ON FUNCTION private.account_ids_with_email (text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- caller_pending_email_taken: is the address the caller's account is changing to already another account's?
--
-- True when the caller's row of auth.users, the row `auth.uid()` names, holds a non-empty pending address (`email_change`) and another account holds it (private.account_ids_with_email). False otherwise, for a caller with no pending address, and where no caller is signed in. get_caller_account_state in 503-entity-rpcs.sql calls it for its `pending_email_taken` key.
--
-- It answers for the caller alone. It takes no argument and reads one pending address, the caller's own, so each answer is about the one address the caller's account is changing to and never about an address the caller merely names: to ask about another address, a caller has to make it its own pending address first, which the application does only through the address-confirmation request that public.email_confirmation_request limits per account.
--
-- `authenticated` alone holds EXECUTE, stated here because the grant on the `private` schema above does not reach a function defined after it. get_caller_account_state runs with its caller's rights, so the role that may call it must be able to call this one.
--
-- SECURITY DEFINER because it reads auth.users, which no API role can.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.caller_pending_email_taken () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT EXISTS (
        SELECT 1
        FROM auth.users other
        WHERE other.id <> me.id
          AND other.id IN (SELECT private.account_ids_with_email(me.email_change))
      )
      FROM auth.users me
      WHERE me.id = (SELECT auth.uid())
        AND NULLIF(btrim(me.email_change), '') IS NOT NULL
    ),
    false
  );
$$;

--------------------------------------------------------------------------------
-- email_holds_grant_in_project: does a user with this confirmed address hold a grant that reaches the project?
--
-- The grant-holder test, stated once for the two functions that decide whether a mail may go to an address: invitation_link_request and recovery_link_request.
--
-- True when a user whose address equals p_email and is confirmed holds a project-scope grant on p_project_id, an entity-scope grant on one of its entities, any global-scope grant, or an account-scope grant on the account p_project_id belongs to, whatever the grant's role. An account grant on another account, a grant in another project only and an unconfirmed address answer false. The reach of one grant is private.grant_reaches_project's, in 301-auth-functions.sql, which the frontend's app-entry gates read through get_user_project_grants.
--
-- The account is found by its address through private.account_ids_with_email, which the auth service's index serves.
--
-- It runs as its caller. The two callers are definer functions, so no API role holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.email_holds_grant_in_project (p_project_id uuid, p_email text) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id IN (SELECT private.account_ids_with_email(p_email))
      AND u.email_confirmed_at IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.grants g
        WHERE g.user_id = u.id
          AND private.grant_reaches_project(g.scope, g.target_type, g.target_id, p_project_id)
      )
  );
$$;

--------------------------------------------------------------------------------
-- identity_account_find: the account an identity provider's identity resolves to
--
-- Answers `{"id", "email", "raw_app_meta_data"}` of one row of auth.users, or SQL null when none matches:
-- - the row whose app metadata `identity_match_value` equals p_match_value exactly, when there is one;
-- - otherwise the row whose address, lower-cased, equals p_placeholder_email trimmed and lower-cased: the placeholder account an earlier sign-in of the identity created, whose metadata the auth service may not have written yet.
-- A null argument matches nothing on its side. Where several rows match one side, the oldest is answered.
--
-- Each side is one indexed probe: the match value through private.identity_match_values, each holder's age read from auth.users by its primary key, and the address through private.account_ids_with_email, which the auth service's own index serves.
--
-- The identity-callback Edge Function asks it before it creates an account and again after a failed invite, so a request that lost the race to create the account goes on with the one another request made. A placeholder account answered by its address may be bound to another identity; identity_entity_find_or_create refuses that account for any other match value.
--
-- It writes nothing. SECURITY DEFINER because it reads auth.users; it trusts its arguments and returns an account's address and metadata, so the service role alone may execute it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.identity_account_find (p_match_value text, p_placeholder_email text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object('id', u.id, 'email', u.email, 'raw_app_meta_data', u.raw_app_meta_data)
  FROM auth.users u
  WHERE u.id = COALESCE(
    (
      SELECT m.user_id
      FROM private.identity_match_values m
      WHERE p_match_value IS NOT NULL
        AND m.match_value = p_match_value
      ORDER BY (SELECT u1.created_at FROM auth.users u1 WHERE u1.id = m.user_id), m.user_id
      LIMIT 1
    ),
    (
      SELECT u2.id
      FROM auth.users u2
      WHERE p_placeholder_email IS NOT NULL
        AND u2.id IN (SELECT private.account_ids_with_email(p_placeholder_email))
      ORDER BY u2.created_at, u2.id
      LIMIT 1
    )
  );
$$;

--------------------------------------------------------------------------------
-- shown_email: an address as an administrator is shown it
--
-- The address trimmed; null for a null or blank address and for one on the placeholder domain (private.is_placeholder_email), which carries an identity provider's identifier.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.shown_email (p_email text) RETURNS text LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT CASE WHEN private.is_placeholder_email(p_email) THEN NULL ELSE NULLIF(btrim(p_email), '') END;
$$;

REVOKE
EXECUTE ON FUNCTION private.shown_email (text)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.shown_email (text) TO authenticated,
service_role;

-- The lookups by address alone, in any project, which private.admin_address_privileged makes as a BitmapOr of the two.
CREATE INDEX idx_invitations_email ON public.invitations (email)
WHERE
  email IS NOT NULL;

CREATE INDEX idx_invitations_pending_email_any ON public.invitations (pending_email)
WHERE
  pending_email IS NOT NULL;

--------------------------------------------------------------------------------
-- admin_address_privileged: is an address promised more than contestant editing in a project?
--
-- True when an open invitation (private.invitation_is_open) of any project is addressed to p_email, as its `email` or as a code row's pending address, and promises anything other than an entity-scope `editor` grant on a candidate or an organization of p_project_id: a project-scope invitation, an invitation of another project, or an editor invitation on a faction or an alliance. The address is compared trimmed and lower-cased, as the table stores both columns, so the indexes on each serve the lookup. False for a null or blank address.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admin_address_privileged (p_project_id uuid, p_email text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.invitations i
    WHERE (
        i.email = NULLIF(lower(btrim(p_email)), '')
        OR i.pending_email = NULLIF(lower(btrim(p_email)), '')
      )
      AND private.invitation_is_open(i)
      AND NOT (
        i.project_id = p_project_id
        AND i.scope = 'entity'
        AND i.role = 'editor'
        AND i.target_type IN ('candidate', 'organization')
      )
  );
$$;

--------------------------------------------------------------------------------
-- admin_contestant_page: one page of a project's candidates or organizations
--
-- Arguments: the project; the entity type, `candidate` or `organization` (any other raises 22023); a free-text query; the filters, an object of optional `account_state` (`identity-provider`, `email`, `invited` or `none`), `confirmed` (boolean), `election_id` and `constituency_id` (uuid strings), a malformed one raising 22023; the page size, clamped to 1..50; the offset, at least 0; the identifier mask spec (private.mask_identity_value); and the locale that orders organizations by name.
--
-- Returns `{ "total", "rows", "elections", "constituencies" }`:
-- - `total`: the number of rows that pass the query and the filters.
-- - `rows`: the page, candidates ordered by last name, first name and id, organizations by their name in p_locale, else the project default locale, else any name the row holds (get_localized), and id. Each row has `id`, `first_name`, `last_name`, `name`, `short_name` (names as stored, localized ones as jsonb by locale), `confirmed`, `external_id`, `updated_at`, `account_state`, `account_count`, `accounts` (every editor account in grant order, each `{ "user_id", "email", "masked_identifier" }`, a placeholder address as null) and `nominations` (each `{ "election_id", "election_symbol", "parent_name", "constituency_name", "confirmed" }`, only the filtered election's when `election_id` is set).
-- - `elections`: every election of the project, `{ "id", "name", "sort_order" }`.
-- - `constituencies`: every constituency of the project, `{ "id", "name", "election_ids" }`, the elections whose constituency groups hold it.
--
-- The account state is `identity-provider` when the first editor account (by grant creation, then user id) was made by an identity provider, `email` when there is an editor account otherwise, which signs in by email, `invited` when there is none and an unclaimed invitation exists, expired or not, and `none` otherwise.
--
-- The query matches, case-insensitively and as a literal substring, the first and last name, every value of the names, every real address and masked identifier of the editor accounts, the external id and the election symbols of the listed nominations. It is compared with strpos, never a LIKE pattern, so `%` and `_` match themselves. Party, alliance and constituency names are not searched, and neither a placeholder address nor an unmasked identifier ever enters the searched text.
--
-- It writes nothing.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_contestant_page (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_query text,
  p_filters jsonb,
  p_limit integer,
  p_offset integer,
  p_mask jsonb,
  p_locale text
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_filters jsonb := CASE WHEN jsonb_typeof(p_filters) = 'object' THEN p_filters ELSE '{}'::jsonb END;
  v_query text := NULLIF(lower(btrim(p_query)), '');
  v_limit integer := least(greatest(COALESCE(p_limit, 50), 1), 50);
  v_offset integer := greatest(COALESCE(p_offset, 0), 0);
  v_state text;
  v_confirmed boolean;
  v_election uuid;
  v_constituency uuid;
  v_uuid_pattern constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
  v_default_locale text := public.project_default_locale(p_project_id);
  v_result jsonb;
BEGIN
  IF p_entity_type IS NULL OR p_entity_type NOT IN ('candidate', 'organization') THEN
    RAISE EXCEPTION 'admin_contestant_page: only candidates and organizations are listed'
      USING ERRCODE = '22023';
  END IF;

  IF COALESCE(jsonb_typeof(v_filters -> 'account_state'), 'null') <> 'null' THEN
    v_state := v_filters ->> 'account_state';
    IF jsonb_typeof(v_filters -> 'account_state') <> 'string'
      OR v_state NOT IN ('identity-provider', 'email', 'invited', 'none') THEN
      RAISE EXCEPTION 'admin_contestant_page: unknown account_state filter'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  IF COALESCE(jsonb_typeof(v_filters -> 'confirmed'), 'null') <> 'null' THEN
    IF jsonb_typeof(v_filters -> 'confirmed') <> 'boolean' THEN
      RAISE EXCEPTION 'admin_contestant_page: the confirmed filter must be a boolean'
        USING ERRCODE = '22023';
    END IF;
    v_confirmed := (v_filters -> 'confirmed')::boolean;
  END IF;

  IF COALESCE(jsonb_typeof(v_filters -> 'election_id'), 'null') <> 'null' THEN
    IF jsonb_typeof(v_filters -> 'election_id') <> 'string' OR (v_filters ->> 'election_id') !~ v_uuid_pattern THEN
      RAISE EXCEPTION 'admin_contestant_page: the election_id filter must be a uuid'
        USING ERRCODE = '22023';
    END IF;
    v_election := (v_filters ->> 'election_id')::uuid;
  END IF;

  IF COALESCE(jsonb_typeof(v_filters -> 'constituency_id'), 'null') <> 'null' THEN
    IF jsonb_typeof(v_filters -> 'constituency_id') <> 'string' OR (v_filters ->> 'constituency_id') !~ v_uuid_pattern THEN
      RAISE EXCEPTION 'admin_contestant_page: the constituency_id filter must be a uuid'
        USING ERRCODE = '22023';
    END IF;
    v_constituency := (v_filters ->> 'constituency_id')::uuid;
  END IF;

  WITH ent AS (
    SELECT
      c.id,
      c.first_name,
      c.last_name,
      NULL::jsonb AS name,
      c.short_name,
      c.confirmed,
      c.external_id,
      c.updated_at,
      c.last_name AS sort_a,
      c.first_name AS sort_b
    FROM public.candidates c
    WHERE p_entity_type = 'candidate'
      AND c.project_id = p_project_id
    UNION ALL
    SELECT
      o.id,
      NULL::text,
      NULL::text,
      o.name,
      o.short_name,
      o.confirmed,
      o.external_id,
      o.updated_at,
      public.get_localized(CASE WHEN jsonb_typeof(o.name) = 'object' THEN o.name END, p_locale, v_default_locale),
      NULL::text
    FROM public.organizations o
    WHERE p_entity_type = 'organization'
      AND o.project_id = p_project_id
  ), acct AS (
    SELECT
      g.target_id AS entity_id,
      u.id AS user_id,
      private.shown_email(u.email) AS email,
      (COALESCE(u.raw_app_meta_data ? 'identity_provider', false) OR m.user_id IS NOT NULL) AS via_idp,
      NULLIF(private.mask_identity_value(m.match_value, p_mask), '') AS masked_identifier,
      row_number() OVER (PARTITION BY g.target_id ORDER BY g.created_at, u.id) AS ord
    FROM public.grants g
    JOIN auth.users u ON u.id = g.user_id
    LEFT JOIN private.identity_match_values m ON m.user_id = u.id
    WHERE g.scope = 'entity'
      AND g.target_type = p_entity_type
      AND g.role = 'editor'
      AND g.target_id IN (SELECT ent.id FROM ent)
  ), noms AS (
    SELECT
      COALESCE(n.candidate_id, n.organization_id) AS entity_id,
      n.id AS nomination_id,
      n.election_id,
      n.election_symbol,
      n.constituency_id,
      n.confirmed,
      COALESCE(po.name, pf.name, pa.name) AS parent_name,
      co.name AS constituency_name,
      el.sort_order AS election_sort
    FROM public.nominations n
    JOIN public.elections el ON el.id = n.election_id
    JOIN public.constituencies co ON co.id = n.constituency_id
    LEFT JOIN public.nominations p ON p.id = n.parent_nomination_id
    LEFT JOIN public.organizations po ON po.id = p.organization_id
    LEFT JOIN public.factions pf ON pf.id = p.faction_id
    LEFT JOIN public.alliances pa ON pa.id = p.alliance_id
    WHERE n.project_id = p_project_id
      AND n.entity_type = p_entity_type
      AND (v_election IS NULL OR n.election_id = v_election)
  ), acct_agg AS (
    SELECT
      acct.entity_id,
      count(*) AS account_count,
      bool_or(acct.ord = 1 AND acct.via_idp) AS first_via_idp,
      string_agg(concat_ws(E'\n', acct.email, acct.masked_identifier), E'\n') AS haystack,
      jsonb_agg(
        jsonb_build_object('user_id', acct.user_id, 'email', acct.email, 'masked_identifier', acct.masked_identifier)
        ORDER BY acct.ord
      ) AS accounts
    FROM acct
    GROUP BY acct.entity_id
  ), noms_agg AS (
    SELECT
      noms.entity_id,
      array_agg(noms.constituency_id) AS constituency_ids,
      string_agg(noms.election_symbol, E'\n') AS haystack,
      jsonb_agg(
        jsonb_build_object(
          'election_id', noms.election_id,
          'election_symbol', noms.election_symbol,
          'parent_name', noms.parent_name,
          'constituency_name', noms.constituency_name,
          'confirmed', noms.confirmed
        )
        ORDER BY noms.election_sort NULLS LAST, noms.election_id, noms.nomination_id
      ) AS nominations
    FROM noms
    GROUP BY noms.entity_id
  ), invited AS (
    SELECT DISTINCT i.target_id AS entity_id
    FROM public.invitations i
    WHERE i.project_id = p_project_id
      AND i.scope = 'entity'
      AND i.target_type = p_entity_type
      AND i.role = 'editor'
      AND i.claimed_at IS NULL
  ), rowstate AS (
    SELECT
      ent.*,
      CASE
        WHEN aa.first_via_idp THEN 'identity-provider'
        WHEN aa.entity_id IS NOT NULL THEN 'email'
        WHEN iv.entity_id IS NOT NULL THEN 'invited'
        ELSE 'none'
      END AS account_state,
      COALESCE(aa.account_count, 0) AS account_count,
      COALESCE(aa.accounts, '[]'::jsonb) AS accounts,
      COALESCE(na.nominations, '[]'::jsonb) AS nominations,
      na.entity_id IS NOT NULL AS nominated,
      na.constituency_ids,
      concat_ws(
        E'\n',
        ent.first_name || ' ' || ent.last_name,
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(ent.name) = 'object' THEN ent.name END) t),
        (SELECT string_agg(t.value, E'\n')
          FROM jsonb_each_text(CASE WHEN jsonb_typeof(ent.short_name) = 'object' THEN ent.short_name END) t),
        aa.haystack,
        ent.external_id,
        na.haystack
      ) AS haystack
    FROM ent
    LEFT JOIN acct_agg aa ON aa.entity_id = ent.id
    LEFT JOIN noms_agg na ON na.entity_id = ent.id
    LEFT JOIN invited iv ON iv.entity_id = ent.id
  ), matched AS (
    SELECT rs.*
    FROM rowstate rs
    WHERE (v_state IS NULL OR rs.account_state = v_state)
      AND (v_confirmed IS NULL OR rs.confirmed = v_confirmed)
      AND (v_election IS NULL OR rs.nominated)
      AND (v_constituency IS NULL OR v_constituency = ANY (rs.constituency_ids))
      AND (v_query IS NULL OR strpos(lower(rs.haystack), v_query) > 0)
  ), page AS (
    SELECT matched.*
    FROM matched
    ORDER BY matched.sort_a, matched.sort_b, matched.id
    LIMIT v_limit OFFSET v_offset
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM matched),
    'rows', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', page.id,
          'first_name', page.first_name,
          'last_name', page.last_name,
          'name', page.name,
          'short_name', page.short_name,
          'confirmed', page.confirmed,
          'external_id', page.external_id,
          'updated_at', page.updated_at,
          'account_state', page.account_state,
          'account_count', page.account_count,
          'accounts', page.accounts,
          'nominations', page.nominations
        )
        ORDER BY page.sort_a, page.sort_b, page.id
      )
      FROM page
    ), '[]'::jsonb),
    'elections', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object('id', el.id, 'name', el.name, 'sort_order', el.sort_order)
        ORDER BY el.sort_order NULLS LAST, el.id
      )
      FROM public.elections el
      WHERE el.project_id = p_project_id
    ), '[]'::jsonb),
    'constituencies', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', co.id,
          'name', co.name,
          'election_ids', COALESCE((
            SELECT jsonb_agg(DISTINCT ecg.election_id)
            FROM public.constituency_group_constituencies cgc
            JOIN public.election_constituency_groups ecg ON ecg.constituency_group_id = cgc.constituency_group_id
            WHERE cgc.constituency_id = co.id
          ), '[]'::jsonb)
        )
        ORDER BY co.sort_order NULLS LAST, co.id
      )
      FROM public.constituencies co
      WHERE co.project_id = p_project_id
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

--------------------------------------------------------------------------------
-- admin_contestant_account: the support summary of one candidate or organization
--
-- Arguments: the project, the entity type and id, the identifier mask spec and the number of history rows, clamped to 1..50.
--
-- Returns null when the entity is not a candidate or an organization of p_project_id, and otherwise `{ "accounts", "invitations", "history" }`:
-- - `accounts`: every editor account of the entity in grant order, each with `user_id`, `email` (null for a placeholder address), `email_confirmed` (false for a placeholder address), `password_set` (private.user_password_set), `sign_in_method` (`identity-provider` for an account an identity provider made, else `email`), `last_sign_in_at`, `preferred_locale`, `masked_identifier` (null when there is none) and `privileged` (private.admin_account_privileged).
-- - `invitations`: the entity's editor invitations, newest first, each with `id`, `kind` (`email` or `code`), `email` (null for a code), `state` (`claimed`, `expired`, `suspended` or `open`), `created_at` and `expires_at`. An open invitation (private.invitation_is_open) is `suspended` while it is not honoured (private.invitation_mode_allowed): the project does not allow its way of registering for its entity type, or the Contestant App is closed. It is honoured again, and `open`, once both allow it.
-- - `history`: the entity's newest audit rows, each with `action`, `fields`, `created_at` and `actor_email`, the acting administrator's address, null when the account is gone or its address is a placeholder.
--
-- It writes nothing.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_contestant_account (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_mask jsonb,
  p_history_limit integer
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_history_limit integer := least(greatest(COALESCE(p_history_limit, 10), 1), 50);
  v_result jsonb;
BEGIN
  IF NOT private.admin_entity_in_project(p_project_id, p_entity_type, p_entity_id) THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
    'accounts', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'user_id', u.id,
          'email', private.shown_email(u.email),
          'email_confirmed', (u.email_confirmed_at IS NOT NULL AND NOT private.is_placeholder_email(u.email)),
          'password_set', private.user_password_set(u.id),
          'sign_in_method', CASE
            WHEN COALESCE(u.raw_app_meta_data ? 'identity_provider', false) OR m.user_id IS NOT NULL THEN 'identity-provider'
            ELSE 'email'
          END,
          'last_sign_in_at', u.last_sign_in_at,
          'preferred_locale', u.raw_user_meta_data ->> 'preferred_locale',
          'masked_identifier', NULLIF(private.mask_identity_value(m.match_value, p_mask), ''),
          'privileged', private.admin_account_privileged(p_project_id, u.id)
        )
        ORDER BY g.created_at, u.id
      )
      FROM public.grants g
      JOIN auth.users u ON u.id = g.user_id
      LEFT JOIN private.identity_match_values m ON m.user_id = u.id
      WHERE g.scope = 'entity'
        AND g.target_type = p_entity_type
        AND g.target_id = p_entity_id
        AND g.role = 'editor'
    ), '[]'::jsonb),
    'invitations', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', i.id,
          'kind', CASE WHEN i.email IS NOT NULL THEN 'email' ELSE 'code' END,
          'email', i.email,
          'state', CASE
            WHEN i.claimed_at IS NOT NULL THEN 'claimed'
            WHEN NOT private.invitation_is_open(i) THEN 'expired'
            WHEN NOT private.invitation_mode_allowed(i) THEN 'suspended'
            ELSE 'open'
          END,
          'created_at', i.created_at,
          'expires_at', i.expires_at
        )
        ORDER BY i.created_at DESC, i.id
      )
      FROM public.invitations i
      WHERE i.project_id = p_project_id
        AND i.scope = 'entity'
        AND i.target_type = p_entity_type
        AND i.target_id = p_entity_id
        AND i.role = 'editor'
    ), '[]'::jsonb),
    'history', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'action', h.action,
          'fields', to_jsonb(h.fields),
          'created_at', h.created_at,
          'actor_email', h.actor_email
        )
        ORDER BY h.created_at DESC, h.id DESC
      )
      FROM (
        SELECT
          l.id,
          l.action,
          l.fields,
          l.created_at,
          private.shown_email(au.email) AS actor_email
        FROM public.admin_audit_log l
        LEFT JOIN auth.users au ON au.id = l.actor_id
        WHERE l.project_id = p_project_id
          AND l.entity_type = p_entity_type
          AND l.entity_id = p_entity_id
        ORDER BY l.created_at DESC, l.id DESC
        LIMIT v_history_limit
      ) h
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

--------------------------------------------------------------------------------
-- admin_link_request: which mail an administrator's link for an account or an invitation earns
--
-- Arguments: the project, the entity type and id, exactly one of an editor account and an invitation of the entity, and the kind of request, `send` (the link is mailed) or `copy` (the link is shown to the administrator). Anything else raises 22023.
--
-- For an account: `not-found` unless the user holds the editor grant on the entity (private.admin_entity_editor_held); `privileged` for a privileged account; `no-address` when its address is blank, a placeholder or unconfirmed; otherwise a `recovery` mail to its address.
--
-- For an invitation: `not-found` unless it is an unclaimed, unexpired editor invitation of a candidate or an organization of the project; `no-address` for a code invitation; `privileged` when the invitation's address is privileged (private.admin_address_privileged), or when an account already holds the address and that account is privileged, because a sign-in link for the address signs into that account and claims what is open for it; `suspended` while the invitation is not honoured (private.invitation_mode_allowed), because the project does not allow its way of registering or the Contestant App is closed, so a sign-in link for it would claim nothing; otherwise a `sign-in` mail to the invitation's address. An existing account that is not privileged is admitted: its link gives no more than the recovery link of the account path.
--
-- A request that passes takes the address's two link slots through private.email_link_slots_take, the slots the contestant's own sign-in and recovery requests take, and is refused `throttled` when either is taken. No slot is taken for a refused request.
--
-- Returns `{ "email", "mail" }` with the address trimmed and lower-cased and `mail` `recovery` or `sign-in`, or `{ "refused": <reason> }`. Writes the throttle rows and no audit row: the Edge Function records `link.send` or `link.copy` through admin_audit_record once the link was minted and, for a send, mailed, so the history never names a link that never existed.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_link_request (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_user_id uuid,
  p_invitation_id uuid,
  p_kind text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text;
  v_confirmed_at timestamptz;
  v_invitation public.invitations;
  v_mail text;
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('send', 'copy') THEN
    RAISE EXCEPTION 'admin_link_request: the kind must be send or copy'
      USING ERRCODE = '22023';
  END IF;

  IF num_nonnulls(p_user_id, p_invitation_id) <> 1 THEN
    RAISE EXCEPTION 'admin_link_request: name exactly one of an account and an invitation'
      USING ERRCODE = '22023';
  END IF;

  IF p_user_id IS NOT NULL THEN
    IF NOT private.admin_entity_editor_held(p_project_id, p_entity_type, p_entity_id, p_user_id) THEN
      RETURN jsonb_build_object('refused', 'not-found');
    END IF;

    IF private.admin_account_privileged(p_project_id, p_user_id) THEN
      RETURN jsonb_build_object('refused', 'privileged');
    END IF;

    SELECT NULLIF(lower(btrim(u.email)), ''), u.email_confirmed_at INTO v_email, v_confirmed_at
    FROM auth.users u
    WHERE u.id = p_user_id;

    IF v_email IS NULL OR v_confirmed_at IS NULL OR private.is_placeholder_email(v_email) THEN
      RETURN jsonb_build_object('refused', 'no-address');
    END IF;

    v_mail := 'recovery';
  ELSE
    IF NOT private.admin_entity_in_project(p_project_id, p_entity_type, p_entity_id) THEN
      RETURN jsonb_build_object('refused', 'not-found');
    END IF;

    SELECT i.* INTO v_invitation
    FROM public.invitations i
    WHERE i.id = p_invitation_id
      AND i.project_id = p_project_id
      AND i.scope = 'entity'
      AND i.target_type = p_entity_type
      AND i.target_id = p_entity_id
      AND i.role = 'editor'
      AND private.invitation_is_open(i);

    IF NOT FOUND THEN
      RETURN jsonb_build_object('refused', 'not-found');
    END IF;

    v_email := NULLIF(lower(btrim(v_invitation.email)), '');

    IF v_email IS NULL THEN
      RETURN jsonb_build_object('refused', 'no-address');
    END IF;

    IF private.admin_address_privileged(p_project_id, v_email)
       OR EXISTS (
         SELECT 1
         FROM auth.users u
         WHERE u.id IN (SELECT private.account_ids_with_email(v_email))
           AND private.admin_account_privileged(p_project_id, u.id)
       ) THEN
      RETURN jsonb_build_object('refused', 'privileged');
    END IF;

    IF NOT private.invitation_mode_allowed(v_invitation) THEN
      RETURN jsonb_build_object('refused', 'suspended');
    END IF;

    v_mail := 'sign-in';
  END IF;

  IF NOT private.email_link_slots_take(p_project_id, v_email) THEN
    RETURN jsonb_build_object('refused', 'throttled');
  END IF;

  RETURN jsonb_build_object('email', v_email, 'mail', v_mail);
END;
$$;

--------------------------------------------------------------------------------
-- admin_address_change_check: may an editor account's address change to a new one?
--
-- Arguments: the project, the entity type and id, the account and the new address. A blank new address raises 22023.
--
-- Returns `{ "refused": "not-found" }` unless the user holds the editor grant on the entity (private.admin_entity_editor_held), `{ "refused": "privileged" }` for a privileged account, `{ "refused": "placeholder" }` for an address on the placeholder domain, `{ "refused": "in-use" }` when another account holds the address, `{ "refused": "privileged" }` when the new address is privileged (private.admin_address_privileged), because the address is set confirmed and the account would claim what is open for it, and otherwise `{ "old_email": <the current address, null for a placeholder>, "preferred_locale": <the account's stored locale> }`, for the notices the Edge Function sends after it changes the address through the auth API.
--
-- It writes nothing; the Edge Function records the change through admin_audit_record.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_address_change_check (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_user_id uuid,
  p_new_email text
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_new text := NULLIF(lower(btrim(p_new_email)), '');
  v_old text;
  v_locale text;
BEGIN
  IF v_new IS NULL THEN
    RAISE EXCEPTION 'admin_address_change_check: the new address is required'
      USING ERRCODE = '22023';
  END IF;

  IF NOT private.admin_entity_editor_held(p_project_id, p_entity_type, p_entity_id, p_user_id) THEN
    RETURN jsonb_build_object('refused', 'not-found');
  END IF;

  IF private.admin_account_privileged(p_project_id, p_user_id) THEN
    RETURN jsonb_build_object('refused', 'privileged');
  END IF;

  IF private.is_placeholder_email(v_new) THEN
    RETURN jsonb_build_object('refused', 'placeholder');
  END IF;

  IF EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id IN (SELECT private.account_ids_with_email(v_new))
      AND u.id <> p_user_id
  ) THEN
    RETURN jsonb_build_object('refused', 'in-use');
  END IF;

  IF private.admin_address_privileged(p_project_id, v_new) THEN
    RETURN jsonb_build_object('refused', 'privileged');
  END IF;

  SELECT
    private.shown_email(u.email),
    u.raw_user_meta_data ->> 'preferred_locale'
  INTO v_old, v_locale
  FROM auth.users u
  WHERE u.id = p_user_id;

  RETURN jsonb_build_object('old_email', v_old, 'preferred_locale', v_locale);
END;
$$;

--------------------------------------------------------------------------------
-- db-email-helpers: resolve_email_variables reads the project's default locale without a fallback
--
-- WHAT IT CHANGES. public.resolve_email_variables no longer falls back to 'en' when the project's default locale reads as null: projects.default_locale is NOT NULL, and an unknown project returns no rows because the grant test skips every user. Its signature, return type and privileges are unchanged.
--
-- WHAT IT LEAVES. Every other function, table, policy and trigger.
--------------------------------------------------------------------------------
--------------------------------------------------------------------------------
-- resolve_email_variables: resolve template variables for a set of users
--
-- For each user_id, looks up their entity context in the grant map and resolves template variable paths like "candidate.first_name", "organization.name", "nomination.constituency.name", "nomination.election.name".
--
-- Returns a row per user with their email, preferred_locale, the project's default_locale, and a flat JSONB object of resolved variables.
--
-- preferred_locale is the user's stored `preferred_locale` metadata when it is a well-formed locale code (`^[a-z]{2,3}(-[A-Z]{2})?$`), else the project's default locale: any signed-in user can write their own user metadata through the auth API, so the stored value is checked before use. Every localized name falls back to the project's default locale too.
--
-- p_project_id is required and carries no DEFAULT: every entity lookup below is qualified by it, so a caller that omits it gets an undefined_function error rather than another project's names rendered into an email.
--
-- SECURITY DEFINER: it reads auth.users, which regular authenticated users cannot read.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolve_email_variables (
  p_project_id uuid,
  p_user_ids uuid[],
  p_template_body text DEFAULT '',
  p_template_subject text DEFAULT ''
) RETURNS TABLE (
  user_id uuid,
  email text,
  preferred_locale text,
  default_locale text,
  variables jsonb
) LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  uid uuid;
  u_email text;
  u_locale text;
  u_stored_locale text;
  v_default_locale text;
  u_entity_kind public.entity_type;
  u_scope_id uuid;
  vars jsonb;
  -- Candidate fields
  c_first_name text;
  c_last_name text;
  -- Organization fields
  org_name text;
  -- Nomination fields
  nom_constituency_name text;
  nom_election_name text;
BEGIN
  -- p_template_body and p_template_subject are part of the published four-argument signature: PostgREST resolves overloads by named argument, the send-email Edge Function passes all four by name, and the grants below name the four-argument form. They do not narrow the resolved variables: the only caller passes empty strings, so filtering by template text would return no variables for any recipient. This PERFORM reads them so plpgsql_check does not report them unused.
  PERFORM p_template_body, p_template_subject;

  SELECT pr.default_locale
  INTO v_default_locale
  FROM public.projects pr
  WHERE pr.id = p_project_id;

  FOREACH uid IN ARRAY p_user_ids
  LOOP
    -- The user's email and preferred locale. auth.users has no project column; the grant test below bounds recipients to the project.
    SELECT
      au.email,
      au.raw_user_meta_data->>'preferred_locale'
    INTO u_email, u_stored_locale
    FROM auth.users au
    WHERE au.id = uid;

    u_locale := CASE
      WHEN u_stored_locale ~ '^[a-z]{2,3}(-[A-Z]{2})?$' THEN u_stored_locale
      ELSE v_default_locale
    END;

    IF u_email IS NULL THEN
      -- User not found, skip
      CONTINUE;
    END IF;

    -- Recipients are bounded to the project: a user id is returned only when that user holds a grant whose target resolves to p_project_id (the project itself, the account that owns it, or an entity in it). Without this, a send-email caller, who supplies the id list, could mail or, with `dry_run`, read back the address of any user in the instance. A global grant targets no project and does not qualify. An id that fails the test is skipped like an unknown id, so the result does not distinguish the two.
    IF NOT EXISTS (
      SELECT 1
      FROM public.grants g
      WHERE g.user_id = uid
        AND (
          (g.scope = 'project' AND g.target_id = p_project_id)
          OR (g.scope = 'account' AND g.target_id = (SELECT pr.account_id FROM public.projects pr WHERE pr.id = p_project_id))
          OR (g.scope = 'entity' AND private.entity_project_id (g.target_type, g.target_id) = p_project_id)
        )
    ) THEN
      CONTINUE;
    END IF;

    -- Initialize empty variables
    vars := '{}'::jsonb;

    -- The user's first candidate or organization entity grant. public.grants has no project_id column, so the project predicate is applied to the entity rows target_id points at.
    --
    -- Only candidate and organization grants are resolved. The grant map also admits faction and alliance grants; this function ignores them, so their holders get no entity variables.
    --
    -- A user holding both kinds gets the candidate's variables. The grant map permits both rows for one user, but neither the seed nor the pgTAP fixture creates such a user, so no test pins this order.
    SELECT g.target_type, g.target_id
    INTO u_entity_kind, u_scope_id
    FROM public.grants g
    WHERE g.user_id = uid
      AND g.scope = 'entity'
      AND g.target_type IN ('candidate', 'organization')
    ORDER BY
      CASE g.target_type
        WHEN 'candidate' THEN 1
        WHEN 'organization' THEN 2
      END
    LIMIT 1;

    IF u_entity_kind = 'candidate' AND u_scope_id IS NOT NULL THEN
      -- Candidate fields. The project predicate is an unconditional equality rather than an `IS NULL OR` shape: there is no every-project case.
      SELECT c.first_name, c.last_name
      INTO c_first_name, c_last_name
      FROM public.candidates c
      WHERE c.id = u_scope_id
        AND c.project_id = p_project_id;

      IF c_first_name IS NOT NULL THEN
        vars := vars || jsonb_build_object(
          'candidate.first_name', c_first_name,
          'candidate.last_name', c_last_name
        );
      END IF;

      -- The nomination context (constituency, election and nominating organization), from the first nomination found for this candidate. The project predicate is on the nomination: the constituency and election are reached through it, and validate_nomination keeps them in the nomination's project. Which nomination supplies the names is whichever one LIMIT 1 returns; the pick is not deterministic.
      --
      -- The organization is the one on the parent nomination. Both parent joins are LEFT joins: a candidate nomination with no parent is legal, and an inner join would drop the constituency and election names along with the organization. A candidate with no nomination emits no organization key.
      SELECT
        public.get_localized(con.name, u_locale, v_default_locale),
        public.get_localized(el.name, u_locale, v_default_locale),
        public.get_localized(parent_org.name, u_locale, v_default_locale)
      INTO nom_constituency_name, nom_election_name, org_name
      FROM public.nominations n
      JOIN public.constituencies con ON con.id = n.constituency_id
      JOIN public.elections el ON el.id = n.election_id
      LEFT JOIN public.nominations parent_nom ON parent_nom.id = n.parent_nomination_id
      LEFT JOIN public.organizations parent_org ON parent_org.id = parent_nom.organization_id
        AND parent_org.project_id = p_project_id
      WHERE n.candidate_id = u_scope_id
        AND n.project_id = p_project_id
      LIMIT 1;

      IF nom_constituency_name IS NOT NULL THEN
        vars := vars || jsonb_build_object('nomination.constituency.name', nom_constituency_name);
      END IF;

      IF nom_election_name IS NOT NULL THEN
        vars := vars || jsonb_build_object('nomination.election.name', nom_election_name);
      END IF;

      IF org_name IS NOT NULL THEN
        vars := vars || jsonb_build_object('organization.name', org_name);
      END IF;

    ELSIF u_entity_kind = 'organization' AND u_scope_id IS NOT NULL THEN
      -- Resolve organization fields for the organization-scoped grantee
      SELECT public.get_localized(o.name, u_locale, v_default_locale)
      INTO org_name
      FROM public.organizations o
      WHERE o.id = u_scope_id
        AND o.project_id = p_project_id;

      IF org_name IS NOT NULL THEN
        vars := vars || jsonb_build_object('organization.name', org_name);
      END IF;
    END IF;

    -- Return row for this user
    user_id := uid;
    email := u_email;
    preferred_locale := u_locale;
    default_locale := v_default_locale;
    variables := vars;
    RETURN NEXT;
  END LOOP;
END;
$$;

-- service_role only. The function is SECURITY DEFINER, reads auth.users and checks nothing about its caller, so any role that can EXECUTE it can read the email address of any user id it names, and user ids are readable from a public column (nominations.created_by). Its one caller, the send-email Edge Function, calls it through a service-role client after its own authority check. Supabase's default privileges grant EXECUTE on every new public function to anon and authenticated, so the REVOKE names them as well as PUBLIC.
REVOKE
EXECUTE ON FUNCTION public.resolve_email_variables (uuid, uuid[], text, text)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.resolve_email_variables (uuid, uuid[], text, text) TO service_role;
