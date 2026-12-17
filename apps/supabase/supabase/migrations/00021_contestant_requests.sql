--------------------------------------------------------------------------------
-- Contestant requests: name-change requests and the outcome notices of decided requests, and the admin nomination panel read
--
-- WHAT IT ADDS. The table public.contestant_requests, holding an entity's pending name-change request and the notices of decided name and parent requests, with one pending name request per entity, B-tree indexes on its project and every foreign key, the `set_updated_at` trigger, SELECT for authenticated only, row-level security and two SELECT policies: `admin_select_contestant_requests` for the holders of `project.edit_entities` on the row's project and `entity_select_contestant_requests` for the editors of the row's entity. No write policy and no anon policy. The trigger function private.contestant_notice_field_changed and its three AFTER UPDATE triggers, `cleanup_contestant_parent_notice` on public.nominations and `cleanup_contestant_name_notice` on public.candidates and public.organizations, which dismiss a decided notice when the field it is about changes. private.requested_name_key(text). private.nomination_is_placeholder(public.nominations) and private.entity_notices_projection(uuid, entity_type, uuid), executable by no API role. public.request_entity_name_change(uuid, entity_type, uuid, jsonb), which refuses an unconfirmed entity with the new SQLSTATE OV009, public.dismiss_contestant_notice(uuid, uuid), public.get_entity_notices(uuid, entity_type, uuid), public.admin_get_entity_notices(uuid, entity_type, uuid) and public.admin_get_nomination_panel(uuid, entity_type, uuid), each with EXECUTE revoked from PUBLIC and anon and granted to authenticated.
--
-- WHAT IT CHANGES. The CHECK admin_audit_log_action_check admits `nomination.confirm`, `nomination.unconfirm`, `nomination.symbol`, `nomination.parent`, `nomination.merge`, `nomination.delete`, `entity.create` and `name.reject`.
--
-- WHAT IT LEAVES. Every other table, policy and trigger, and every existing function: get_entity_nominations and admin_get_entity_nominations are unchanged.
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
      'profile.write',
      'nomination.confirm',
      'nomination.unconfirm',
      'nomination.symbol',
      'nomination.parent',
      'nomination.merge',
      'nomination.delete',
      'entity.create',
      'name.reject'
    )
  );

CREATE TABLE public.contestant_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  -- Entity FK columns: exactly one must be set
  candidate_id uuid REFERENCES public.candidates (id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.organizations (id) ON DELETE CASCADE,
  faction_id uuid REFERENCES public.factions (id) ON DELETE CASCADE,
  alliance_id uuid REFERENCES public.alliances (id) ON DELETE CASCADE,
  -- Which entity kind the row is about, generated from the one entity foreign key that is set.
  entity_type public.entity_type NOT NULL GENERATED ALWAYS AS (
    CASE
      WHEN candidate_id IS NOT NULL THEN 'candidate'::public.entity_type
      WHEN organization_id IS NOT NULL THEN 'organization'::public.entity_type
      WHEN faction_id IS NOT NULL THEN 'faction'::public.entity_type
      WHEN alliance_id IS NOT NULL THEN 'alliance'::public.entity_type
    END
  ) STORED,
  -- The nomination a parent outcome is about; null on a name row.
  nomination_id uuid REFERENCES public.nominations (id) ON DELETE CASCADE,
  -- `name`: a change of the entity's names. `parent`: the parent a nomination asked for.
  kind text NOT NULL CHECK (kind IN ('name', 'parent')),
  status text NOT NULL CHECK (
    status IN ('pending', 'approved', 'rejected', 'removed')
  ),
  -- What was asked and what was decided. A name row of a candidate: `{ first_name, last_name }`; of an organization: `{ name: { <locale>: text }, short_name?: { <locale>: text } }`. A parent row: `{ requested, outcome: linked | created | rejected | removed, parent_entity_type?, parent_entity_id? }`.
  details jsonb NOT NULL,
  -- The administrator's optional reason for the decision, shown to the contestant.
  reason text CHECK (
    reason IS NULL
    OR char_length(reason) <= 1000
  ),
  -- The administrator's call that decided the row, shared by every row it decided, so one mail can cover them.
  batch_id uuid,
  -- The user who made the request; null on rows a definer function wrote with no calling user, and set to null when the user is deleted.
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL DEFAULT auth.uid (),
  decided_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  decided_at timestamptz,
  -- When the contestant dismissed the notice, or changed the field it is about; a dismissed row is no longer read as a notice.
  dismissed_at timestamptz,
  -- When the outcome mail was sent.
  mailed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT contestant_requests_one_entity_check CHECK (
    num_nonnulls (
      candidate_id,
      organization_id,
      faction_id,
      alliance_id
    ) = 1
  ),
  CONSTRAINT contestant_requests_nomination_check CHECK ((kind = 'parent') = (nomination_id IS NOT NULL)),
  CONSTRAINT contestant_requests_decided_check CHECK ((status = 'pending') = (decided_at IS NULL)),
  -- Only a name request waits for a decision; only a parent outcome is `removed`.
  CONSTRAINT contestant_requests_status_kind_check CHECK (
    (
      kind = 'name'
      AND status <> 'removed'
    )
    OR (
      kind = 'parent'
      AND status <> 'pending'
    )
  )
);

-- One pending name request per entity: a new request replaces the old one.
CREATE UNIQUE INDEX contestant_requests_one_pending_name ON public.contestant_requests (
  COALESCE(
    candidate_id,
    organization_id,
    faction_id,
    alliance_id
  )
)
WHERE
  kind = 'name'
  AND status = 'pending';

-- The project's requests by kind and status. It leads with project_id, so it also serves the project's foreign key.
CREATE INDEX idx_contestant_requests_project ON public.contestant_requests (project_id, kind, status);

CREATE INDEX idx_contestant_requests_candidate ON public.contestant_requests (candidate_id);

CREATE INDEX idx_contestant_requests_organization ON public.contestant_requests (organization_id);

CREATE INDEX idx_contestant_requests_faction ON public.contestant_requests (faction_id);

CREATE INDEX idx_contestant_requests_alliance ON public.contestant_requests (alliance_id);

CREATE INDEX idx_contestant_requests_nomination ON public.contestant_requests (nomination_id);

CREATE INDEX idx_contestant_requests_created_by ON public.contestant_requests (created_by);

CREATE INDEX idx_contestant_requests_decided_by ON public.contestant_requests (decided_by);

CREATE TRIGGER set_updated_at
BEFORE UPDATE ON public.contestant_requests FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at ();

REVOKE ALL ON TABLE public.contestant_requests
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
SELECT
  ON TABLE public.contestant_requests TO authenticated;

--------------------------------------------------------------------------------
-- contestant_notice_field_changed: a decided notice ends when the contestant changes the field it is about
--
-- An AFTER UPDATE trigger function. On public.nominations it sets `dismissed_at` on the undismissed decided parent rows of the updated nomination; on public.candidates and public.organizations, on the undismissed decided name rows of the updated entity. Each trigger's WHEN fires it only when the field's value changed. A writer that decides a request updates the nomination or the entity first and writes its row after, so its own row is never dismissed.
--
-- SECURITY DEFINER because no API role may update public.contestant_requests. EXECUTE is revoked from every API role in 509-admin-nomination-review-rpcs.sql, after the blanket grant of 301-auth-functions.sql; a trigger fires without it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.contestant_notice_field_changed () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF TG_TABLE_NAME = 'nominations' THEN
    UPDATE public.contestant_requests r
    SET dismissed_at = now()
    WHERE r.nomination_id = NEW.id
      AND r.kind = 'parent'
      AND r.status <> 'pending'
      AND r.dismissed_at IS NULL;
  ELSE
    UPDATE public.contestant_requests r
    SET dismissed_at = now()
    WHERE COALESCE(r.candidate_id, r.organization_id, r.faction_id, r.alliance_id) = NEW.id
      AND r.entity_type = CASE TG_TABLE_NAME
        WHEN 'candidates' THEN 'candidate'::public.entity_type
        WHEN 'organizations' THEN 'organization'::public.entity_type
      END
      AND r.kind = 'name'
      AND r.status <> 'pending'
      AND r.dismissed_at IS NULL;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER cleanup_contestant_parent_notice
AFTER UPDATE OF parent_nomination_id,
custom_data ON public.nominations FOR EACH ROW WHEN (
  OLD.parent_nomination_id IS DISTINCT FROM NEW.parent_nomination_id
  OR OLD.custom_data -> 'requestedParentOrganization' IS DISTINCT FROM NEW.custom_data -> 'requestedParentOrganization'
)
EXECUTE FUNCTION private.contestant_notice_field_changed ();

CREATE TRIGGER cleanup_contestant_name_notice
AFTER UPDATE OF first_name,
last_name ON public.candidates FOR EACH ROW WHEN (
  OLD.first_name IS DISTINCT FROM NEW.first_name
  OR OLD.last_name IS DISTINCT FROM NEW.last_name
)
EXECUTE FUNCTION private.contestant_notice_field_changed ();

CREATE TRIGGER cleanup_contestant_name_notice
AFTER UPDATE OF name,
short_name ON public.organizations FOR EACH ROW WHEN (
  OLD.name IS DISTINCT FROM NEW.name
  OR OLD.short_name IS DISTINCT FROM NEW.short_name
)
EXECUTE FUNCTION private.contestant_notice_field_changed ();

--------------------------------------------------------------------------------
-- requested_name_key: the form in which two requested names are compared
--
-- Applies Unicode NFKC, so full-width and compatibility forms compare equal, trims leading and trailing white space of any kind, collapses every inner run of white space to one space, and folds case. A blank name and NULL give NULL, which is "no request", as public.nomination_requests_parent reads it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.requested_name_key (p_name text) RETURNS text LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT NULLIF(
    lower(
      regexp_replace(
        regexp_replace(normalize(p_name, NFKC), '^[[:space:]]+|[[:space:]]+$', '', 'g'),
        '[[:space:]]+', ' ', 'g'
      )
    ),
    ''
  );
$$;

-- The grant the private schema's blanket grant gives the functions defined before it.
GRANT
EXECUTE ON FUNCTION private.requested_name_key (text) TO anon,
authenticated,
service_role;

ALTER TABLE public.contestant_requests ENABLE ROW LEVEL SECURITY;

-- Read by whoever may administer the project's contestants. There is no INSERT, UPDATE or DELETE policy and no anon policy: rows are written only through the definer functions of 509-admin-nomination-review-rpcs.sql and the trigger of 111-contestant-requests.sql, and a reason is never public.
CREATE POLICY "admin_select_contestant_requests" ON public.contestant_requests FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        user_can ('project', project_id, 'project.edit_entities')
    )
  );

-- Read by the editors of the row's entity, through their own editor grant. `user_can` is not asked: through the child-nominee hop it would let a parent organization's editor read its candidates' requests and reasons.
CREATE POLICY "entity_select_contestant_requests" ON public.contestant_requests FOR
SELECT
  TO authenticated USING (
    COALESCE(
      candidate_id,
      organization_id,
      faction_id,
      alliance_id
    ) IN (
      SELECT
        private.caller_entity_ids (project_id, entity_type)
    )
  );

--------------------------------------------------------------------------------
-- nomination_is_placeholder: is this parent nomination a placeholder a contestant created?
--
-- True for an unconfirmed organization or alliance nomination whose `created_by` is set and is an account holding no privileged grant on the nomination's project (private.admin_account_privileged): a parent a contestant created for its own nomination. A parent nomination an administrator created, through an admin action or acting as a contestant, carries the administrator's id in `created_by` and is not a placeholder; nor is a row with no creator, which the service role or the owner wrote.
--
-- SECURITY DEFINER because it reads public.grants. It reveals whether an account holds a privileged grant, so no API role holds EXECUTE: the definer reads call it directly, and a SECURITY INVOKER caller reaches it only through a private definer helper that first checks the caller's `nomination.confirm` on the project.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_is_placeholder (n public.nominations) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (n.organization_id IS NOT NULL OR n.alliance_id IS NOT NULL)
    AND NOT n.confirmed
    AND n.created_by IS NOT NULL
    AND NOT private.admin_account_privileged(n.project_id, n.created_by),
    false
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.nomination_is_placeholder (public.nominations)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

-- A trigger fires without EXECUTE, so the trigger function's is revoked from every API role.
REVOKE
EXECUTE ON FUNCTION private.contestant_notice_field_changed ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- entity_notices_projection: the pending name request and the undismissed decided notices of one entity
--
-- Returns `{ "pending", "notices" }`. `pending` is `{ id, updated_at, requested }` of the entity's pending name request, `requested` being the names it asks for, or a JSON null. `notices` is an array, newest decision first, of `{ id, kind, status, nomination_id, details, reason, decided_at }` for every decided row of the entity that has not been dismissed: name outcomes and the parent outcomes of its nominations.
--
-- The answer get_entity_notices and admin_get_entity_notices return, stated once. It asks no authority question, so only those two call it, after their own gate, and no API role holds EXECUTE.
--
-- SECURITY DEFINER so that the two gates, not the table's policies, decide what is read.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.entity_notices_projection (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object(
    'pending', (
      SELECT jsonb_build_object('id', r.id, 'updated_at', r.updated_at, 'requested', r.details)
      FROM public.contestant_requests r
      WHERE r.project_id = p_project_id
        AND r.entity_type = p_entity_type
        AND COALESCE(r.candidate_id, r.organization_id, r.faction_id, r.alliance_id) = p_entity_id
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
          AND COALESCE(r.candidate_id, r.organization_id, r.faction_id, r.alliance_id) = p_entity_id
          AND r.status <> 'pending'
          AND r.dismissed_at IS NULL
      ),
      '[]'::jsonb
    )
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.entity_notices_projection (uuid, public.entity_type, uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- request_entity_name_change: an entity's own editor asks for a change of the entity's names
--
-- Arguments: the project, the entity's type and id, and p_names, the names asked for. A candidate's p_names is exactly `{ first_name, last_name }`, each a non-blank string of at most 200 characters. An organization's is `{ name, short_name? }`, each a localized string object whose values are at most 200 characters, `name` holding a non-blank entry in the project's default locale. The names are stored trimmed. Only candidates and organizations are served, though the table names all four entity types.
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
       OR btrim(p_names ->> 'first_name') = ''
       OR btrim(p_names ->> 'last_name') = ''
       OR char_length(btrim(p_names ->> 'first_name')) > 200
       OR char_length(btrim(p_names ->> 'last_name')) > 200 THEN
      RAISE EXCEPTION 'request_entity_name_change: a candidate asks for a non-blank first_name and last_name of at most 200 characters'
        USING ERRCODE = '22023';
    END IF;

    v_details := jsonb_build_object(
      'first_name', btrim(p_names ->> 'first_name'),
      'last_name', btrim(p_names ->> 'last_name'));
  ELSIF p_entity_type = 'organization' THEN
    v_locale := public.project_default_locale(p_project_id);

    IF NOT v_keys <@ ARRAY['name', 'short_name']
       OR NOT public.is_localized_string(p_names -> 'name')
       OR COALESCE(btrim(p_names -> 'name' ->> v_locale), '') = ''
       OR (p_names ? 'short_name' AND NOT public.is_localized_string(p_names -> 'short_name'))
       OR EXISTS (
         SELECT 1
         FROM jsonb_each_text(p_names -> 'name') v
         WHERE char_length(btrim(v.value)) > 200
       )
       OR EXISTS (
         SELECT 1
         FROM jsonb_each_text(CASE WHEN p_names ? 'short_name' THEN p_names -> 'short_name' ELSE '{}'::jsonb END) v
         WHERE char_length(btrim(v.value)) > 200
       ) THEN
      RAISE EXCEPTION 'request_entity_name_change: an organization asks for a localized name with an entry in the project default locale, and optionally a localized short_name, each value at most 200 characters'
        USING ERRCODE = '22023';
    END IF;

    v_details := jsonb_build_object(
      'name', (SELECT jsonb_object_agg(v.key, btrim(v.value)) FROM jsonb_each_text(p_names -> 'name') v));

    IF p_names ? 'short_name' THEN
      v_details := v_details || jsonb_build_object(
        'short_name', (SELECT jsonb_object_agg(v.key, btrim(v.value)) FROM jsonb_each_text(p_names -> 'short_name') v));
    END IF;
  ELSE
    RAISE EXCEPTION 'request_entity_name_change: the entity type must be candidate or organization'
      USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.contestant_requests r
  WHERE r.project_id = p_project_id
    AND r.entity_type = p_entity_type
    AND COALESCE(r.candidate_id, r.organization_id, r.faction_id, r.alliance_id) = p_entity_id
    AND r.kind = 'name'
    AND r.status = 'pending';

  UPDATE public.contestant_requests r
  SET dismissed_at = now()
  WHERE r.project_id = p_project_id
    AND r.entity_type = p_entity_type
    AND COALESCE(r.candidate_id, r.organization_id, r.faction_id, r.alliance_id) = p_entity_id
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

REVOKE
EXECUTE ON FUNCTION public.request_entity_name_change (uuid, public.entity_type, uuid, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.request_entity_name_change (uuid, public.entity_type, uuid, jsonb) TO authenticated;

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
     OR (
       COALESCE(v_row.candidate_id, v_row.organization_id, v_row.faction_id, v_row.alliance_id)
         IN (SELECT private.caller_entity_ids(p_project_id, v_row.entity_type))
     ) IS NOT TRUE THEN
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

REVOKE
EXECUTE ON FUNCTION public.dismiss_contestant_notice (uuid, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.dismiss_contestant_notice (uuid, uuid) TO authenticated;

--------------------------------------------------------------------------------
-- get_entity_notices: the pending name request and the notices of ONE entity the caller edits
--
-- Returns private.entity_notices_projection for the entity named by p_entity_type and p_entity_id in p_project_id.
--
-- The gate is the caller's own editor grant on the entity (private.caller_entity_ids), as get_entity_nominations asks it: `user_can` would answer yes to the editor of a parent organization through the child-nominee hop, who would then read its candidates' requests and reasons. An administrator asks admin_get_entity_notices.
--
-- Returns NULL -- never raises -- when a parameter is NULL and when the caller holds no editor grant on the named entity in the named project.
--
-- SECURITY DEFINER for the projection's reason. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_entity_notices (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_entity_type IS NULL OR p_entity_id IS NULL
     OR (p_entity_id IN (SELECT private.caller_entity_ids(p_project_id, p_entity_type))) IS NOT TRUE THEN
    RETURN NULL;
  END IF;

  RETURN private.entity_notices_projection(p_project_id, p_entity_type, p_entity_id);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.get_entity_notices (uuid, public.entity_type, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.get_entity_notices (uuid, public.entity_type, uuid) TO authenticated;

--------------------------------------------------------------------------------
-- admin_get_entity_notices: the pending name request and the notices of ONE entity of a project the caller administers
--
-- What get_entity_notices answers the entity's own editor, for a caller who holds `project.edit_entities` on p_project_id when the entity lies in that project: a project, account or global admin and a project editor.
--
-- Returns NULL -- never raises -- when a parameter is NULL, when the entity is not in p_project_id or does not exist, and to a caller without the permission, which covers the entity's own editor.
--
-- SECURITY DEFINER for the projection's reason. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_get_entity_notices (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_entity_type IS NULL OR p_entity_id IS NULL
     OR (
       private.entity_project_id(p_entity_type, p_entity_id) = p_project_id
       AND COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false)
     ) IS NOT TRUE THEN
    RETURN NULL;
  END IF;

  RETURN private.entity_notices_projection(p_project_id, p_entity_type, p_entity_id);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_get_entity_notices (uuid, public.entity_type, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_get_entity_notices (uuid, public.entity_type, uuid) TO authenticated;

--------------------------------------------------------------------------------
-- admin_get_nomination_panel: the nominations of ONE entity of a project the caller administers, with each one's parent status
--
-- The array private.entity_nominations_projection returns, in its order, each element extended with:
-- - `parent_status`: `requested` when the nomination names a requested parent (public.nomination_requests_parent), else `placeholder` when its parent nomination is a placeholder a contestant created (private.nomination_is_placeholder), else `linked` when it has a parent nomination, else `none`;
-- - `parent_nomination_id` and `parent_confirmed`: the parent nomination's id and confirmation, or JSON nulls;
-- - `parent_required`: whether the election's nomination shape requires the entity's nomination to have a parent.
--
-- For a caller who holds `project.edit_nominations` on p_project_id when the candidate or organization named lies in that project. Returns NULL -- never raises -- when a parameter is NULL, when the type is not served, when the entity is not in the project or does not exist, and to a caller without the permission, which covers the entity's own editor.
--
-- SECURITY DEFINER for the projection's reason, and because the placeholder test reads public.grants. EXECUTE is authenticated only.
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
       p_entity_type IN ('candidate', 'organization')
       AND private.entity_project_id(p_entity_type, p_entity_id) = p_project_id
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
            WHEN private.nomination_is_placeholder(p) THEN 'placeholder'
            ELSE 'linked'
          END,
          'parent_nomination_id', p.id,
          'parent_confirmed', p.confirmed,
          'parent_required', COALESCE(public.nomination_shape_rule(e.nomination_shape, n.entity_type) = 'parent_required', false))
        ORDER BY x.ordinality)
      FROM jsonb_array_elements(private.entity_nominations_projection(p_project_id, p_entity_type, p_entity_id))
        WITH ORDINALITY AS x (value, ordinality)
      JOIN public.nominations n ON n.id = (x.value ->> 'id')::uuid
      JOIN public.elections e ON e.id = n.election_id
      LEFT JOIN public.nominations p ON p.id = n.parent_nomination_id
    ),
    '[]'::jsonb
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_get_nomination_panel (uuid, public.entity_type, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_get_nomination_panel (uuid, public.entity_type, uuid) TO authenticated;
