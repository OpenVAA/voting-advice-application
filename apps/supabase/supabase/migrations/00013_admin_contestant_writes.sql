--------------------------------------------------------------------------------
-- The admin audit log, the identifier mask and the placeholder-address rule, and the administrator's write RPCs on contestants
--
-- WHAT IT ADDS. public.admin_audit_log, an append-only table of administrator actions on contestants (actor, entity, action and the names of the changed columns, never a value), with its two indexes, SELECT for `authenticated` and the read policy admin_select_admin_audit_log for holders of `project.edit_entities` on the row's project; no INSERT, UPDATE or DELETE privilege or policy. private.audit_record (the signed-in administrator's row, EXECUTE for authenticated) and private.audit_record_as (a named actor's row, executable by no API role). private.is_placeholder_email and private.mask_identity_value, pure IMMUTABLE helpers executable by authenticated and service_role. public.admin_update_entity, public.admin_replace_invitation and public.admin_create_invitation, SECURITY INVOKER, and public.admin_detach_entity_editor, SECURITY DEFINER with an in-body `project.edit_entities` gate, each executable by authenticated alone.
--
-- WHAT IT CHANGES. Nothing that exists.
--
-- WHAT IT LEAVES. Every existing table, policy and function.
--------------------------------------------------------------------------------

-- Admin audit log: one row per administrator action on a contestant
--
-- Append-only. A row is written only through private.audit_record and private.audit_record_as, in the transaction of the action it records; no API role holds INSERT, UPDATE or DELETE, and no policy admits any of them. A row names the actor, the entity, the action and the names of the columns the action changed, and never a value of a personal field: not a name, an address, a link nor an identifier.
--
-- The two helpers are defined in 507-admin-contestant-rpcs.sql, after 301-auth-functions.sql, whose blanket EXECUTE grant on the private schema reaches only the functions defined before it and must not reach them.
--
-- No automatic retention: the rows of a project go with the project. The row-level security, which lets a holder of `project.edit_entities` on the row's project read it, is in 302-rls.sql, because its policy calls user_can (301-auth-functions.sql).
CREATE TABLE public.admin_audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  -- The administrator who acted; set to null when the account is deleted, so the history stays.
  actor_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  entity_type public.entity_type NOT NULL,
  -- No foreign key: the history of an entity outlives a detach and the entity itself.
  entity_id uuid NOT NULL,
  action text NOT NULL CONSTRAINT admin_audit_log_action_check CHECK (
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
      'nominations.write'
    )
  ),
  -- The names of the columns or fields the action changed, never their values.
  fields text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- An entity's history, newest first. It leads with project_id, so it also serves the project's foreign key.
CREATE INDEX idx_admin_audit_log_entity ON public.admin_audit_log (project_id, entity_type, entity_id, created_at DESC);

CREATE INDEX idx_admin_audit_log_actor ON public.admin_audit_log (actor_id);

REVOKE ALL ON TABLE public.admin_audit_log
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
SELECT
  ON TABLE public.admin_audit_log TO authenticated;

-- =====================================================================
-- admin_audit_log (project_id, read-only for the project's administrators)
-- =====================================================================
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;

-- Read by whoever may administer the project's contestants. There is no INSERT, UPDATE or DELETE policy: rows are written only through private.audit_record and private.audit_record_as, and never changed or removed but with their project.
CREATE POLICY "admin_select_admin_audit_log" ON public.admin_audit_log FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        user_can ('project', project_id, 'project.edit_entities')
    )
  );

-- Admin contestant RPC functions
--
-- Functions:
-- - private.audit_record(), private.audit_record_as() - write one row of public.admin_audit_log, for the signed-in caller or for a named actor
-- - private.is_placeholder_email() - whether an address is on the placeholder domain of identity-provider accounts
-- - private.mask_identity_value() - an identifier with its middle replaced by a mask, under a display spec
-- - admin_update_entity() - an administrator's edit of a candidate's or an organization's names, image and confirmation, guarded by the row's version
-- - admin_detach_entity_editor() - remove one user's editor grant on an entity
-- - admin_replace_invitation() - replace an unclaimed entity-editor invitation, with a new address or the same one
-- - admin_create_invitation() - invite an address to edit an entity
--
-- Every write is authorized by `project.edit_entities` on the entity's project and recorded in public.admin_audit_log, in the same transaction, by private.audit_record.
--
-- Depends on:
-- - 102-entities.sql (public.candidates, public.organizations)
-- - 110-admin-audit-log.sql (public.admin_audit_log)
-- - 300-auth-tables.sql (public.grants)
-- - 301-auth-functions.sql (user_can, private.entity_project_id)
-- - 305-invitations.sql (public.invitations and its policies)
-- - 506-invitation-rpcs.sql (create_invitations)
--------------------------------------------------------------------------------
-- audit_record: write one audit row for the signed-in caller
--
-- The actor is `auth.uid()`, never an argument, so a caller cannot record an action as somebody else. Refused with SQLSTATE 42501 when there is no signed-in user, and when the caller does not hold `project.edit_entities` on p_project_id, so a caller can record only in a project they administer. A NULL p_fields is written as an empty array. The action CHECK refuses an unknown action with 23514.
--
-- SECURITY DEFINER because no API role may insert into public.admin_audit_log. The admin RPCs that run with their caller's rights call it, so `authenticated` holds EXECUTE; PostgREST does not serve the private schema.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.audit_record (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_action text,
  p_fields text[]
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'audit_record: there is no signed-in user'
      USING ERRCODE = '42501';
  END IF;

  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'audit_record: the caller does not administer the project'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.admin_audit_log (project_id, actor_id, entity_type, entity_id, action, fields)
  VALUES (p_project_id, v_actor, p_entity_type, p_entity_id, p_action, COALESCE(p_fields, '{}'));
END;
$$;

--------------------------------------------------------------------------------
-- audit_record_as: write one audit row for a named actor
--
-- For the SECURITY DEFINER functions the service role calls, which act for an administrator the Edge Function has already authorized and so have no `auth.uid()` of their own. It checks nothing about the actor beyond its presence: a NULL p_actor is refused with SQLSTATE 22023. No API role and not the service role may execute it; only definer functions owned by the schema owner call it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.audit_record_as (
  p_actor uuid,
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_action text,
  p_fields text[]
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_actor IS NULL THEN
    RAISE EXCEPTION 'audit_record_as: the actor is required'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.admin_audit_log (project_id, actor_id, entity_type, entity_id, action, fields)
  VALUES (p_project_id, p_actor, p_entity_type, p_entity_id, p_action, COALESCE(p_fields, '{}'));
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.audit_record (uuid, public.entity_type, uuid, text, text[]),
private.audit_record_as (uuid, uuid, public.entity_type, uuid, text, text[])
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION private.audit_record (uuid, public.entity_type, uuid, text, text[]) TO authenticated;

--------------------------------------------------------------------------------
-- is_placeholder_email: is an address on the placeholder domain
--
-- True when the address, trimmed and lower-cased, has a non-empty part before its last `@` and the domain `bank-auth.placeholder` after it. NULL and every other address are false. The same rule as `isPlaceholderEmail` in the Edge Functions' `_shared/placeholderEmail.ts`, whose spec holds the domain literal of this copy equal to its own.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.is_placeholder_email (p_email text) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(
    length(lower(btrim(p_email))) > length('@bank-auth.placeholder')
      AND right(lower(btrim(p_email)), length('@bank-auth.placeholder')) = '@bank-auth.placeholder',
    false
  );
$$;

--------------------------------------------------------------------------------
-- mask_identity_value: an identifier shown with its middle masked
--
-- The spec is an object `{ "keepStart", "keepEnd", "mask" }`: the number of leading and trailing characters kept and the text shown in place of the rest. The default spec is `{ "keepStart": 7, "keepEnd": 1, "mask": "***" }`, which shows a Finnish personal identity code `010190-123X` as `010190-***X`. Each field falls back to its default on its own when the spec is not an object, or the field is absent or of another JSON type; a number is floored and clamped to 0..64, and a mask longer than 16 characters falls back to `***`.
--
-- The value is trimmed. A NULL or blank value gives `''`. A value of at least keepStart + keepEnd + 1 characters gives its first keepStart characters, the mask and its last keepEnd characters; a shorter one gives the mask alone, so no value is ever shown whole.
--
-- It never raises: it uses no computed substring length, casts only a value whose JSON type was checked, and has no exception block, so one malformed value or spec cannot fail a page of rows.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mask_identity_value (p_value text, p_spec jsonb) RETURNS text LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  WITH spec AS (
    SELECT
      CASE
        WHEN jsonb_typeof(p_spec) = 'object' AND jsonb_typeof(p_spec -> 'keepStart') = 'number'
          THEN greatest(0, least(floor((p_spec -> 'keepStart')::numeric), 64))::integer
        ELSE 7
      END AS keep_start,
      CASE
        WHEN jsonb_typeof(p_spec) = 'object' AND jsonb_typeof(p_spec -> 'keepEnd') = 'number'
          THEN greatest(0, least(floor((p_spec -> 'keepEnd')::numeric), 64))::integer
        ELSE 1
      END AS keep_end,
      CASE
        WHEN jsonb_typeof(p_spec) = 'object' AND jsonb_typeof(p_spec -> 'mask') = 'string'
          AND length(p_spec ->> 'mask') <= 16
          THEN p_spec ->> 'mask'
        ELSE '***'
      END AS mask
  ), val AS (
    SELECT COALESCE(btrim(p_value), '') AS v
  )
  SELECT CASE
    WHEN val.v = '' THEN ''
    WHEN length(val.v) >= spec.keep_start + spec.keep_end + 1
      THEN left(val.v, spec.keep_start) || spec.mask || right(val.v, spec.keep_end)
    ELSE spec.mask
  END
  FROM spec, val;
$$;

-- Pure functions. The admin RPCs below run with their caller's rights and call is_placeholder_email, so `authenticated` holds EXECUTE on both; PostgREST does not serve the private schema.
REVOKE
EXECUTE ON FUNCTION private.is_placeholder_email (text),
private.mask_identity_value (text, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.is_placeholder_email (text),
private.mask_identity_value (text, jsonb) TO authenticated,
service_role;

--------------------------------------------------------------------------------
-- admin_update_entity: an administrator's edit of one candidate or organization
--
-- p_changes is an object of the columns to set. A candidate takes `first_name` and `last_name` (non-blank strings), `short_name` and `image` (an object or null) and `confirmed` (a boolean); an organization takes `name`, `short_name` and `image` (an object or null) and `confirmed`. A key the object does not hold keeps its stored value.
--
-- p_expected_version is the `updated_at` the caller read. The write is made only while the row still holds it: a row updated since is refused with SQLSTATE OV007 and `admin_update_entity: the entity has changed since it was read`, and nothing is written.
--
-- Returns `{ "updated_at", "changed" }`: the row's version after the call and the names of the columns whose value changed. A call that changes no value writes nothing and records nothing, and answers the stored version.
--
-- Refused with SQLSTATE 22023, before anything is read: a NULL version, changes that are not an object or hold a key the type does not take or a value of another shape, and an entity type other than candidate and organization. Refused with 42501: an entity the caller cannot read, a caller without `project.edit_entities` on the entity's project, and an update the row's policies refuse. The contestant editing lock does not bind an administrator. enforce_entity_immutability still applies; a holder of `project.edit_entities` holds `entity.confirm` and `entity.edit_immutable`.
--
-- Records, in the same transaction: `entity.update` with the changed name columns, `entity.image` when the image changed, and `entity.confirm` or `entity.unconfirm` when the confirmation changed.
--
-- SECURITY INVOKER: the row is read and written as the caller, so the entity tables' policies, column grants and triggers decide as they do for a direct update.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_entity (
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_changes jsonb,
  p_expected_version timestamptz
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_allowed text[];
  v_key text;
  v_old jsonb;
  v_project uuid;
  v_changed text[] := '{}'::text[];
  v_names text[];
  v_version timestamptz;
BEGIN
  IF p_expected_version IS NULL THEN
    RAISE EXCEPTION 'admin_update_entity: p_expected_version is required'
      USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(p_changes) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'admin_update_entity: p_changes must be an object'
      USING ERRCODE = '22023';
  END IF;

  v_allowed := CASE p_entity_type
    WHEN 'candidate' THEN ARRAY['first_name', 'last_name', 'short_name', 'image', 'confirmed']
    WHEN 'organization' THEN ARRAY['name', 'short_name', 'image', 'confirmed']
  END;

  IF v_allowed IS NULL THEN
    RAISE EXCEPTION 'admin_update_entity: the entity type must be candidate or organization'
      USING ERRCODE = '22023';
  END IF;

  FOR v_key IN SELECT jsonb_object_keys(p_changes) LOOP
    IF NOT v_key = ANY (v_allowed) THEN
      RAISE EXCEPTION 'admin_update_entity: % is not a column this function sets', v_key
        USING ERRCODE = '22023';
    END IF;

    IF NOT (CASE
      WHEN v_key IN ('first_name', 'last_name') THEN
        jsonb_typeof(p_changes -> v_key) = 'string' AND btrim(p_changes ->> v_key) <> ''
      WHEN v_key = 'confirmed' THEN jsonb_typeof(p_changes -> v_key) = 'boolean'
      ELSE jsonb_typeof(p_changes -> v_key) IN ('object', 'null')
    END) THEN
      RAISE EXCEPTION 'admin_update_entity: the value of % has the wrong shape', v_key
        USING ERRCODE = '22023';
    END IF;
  END LOOP;

  v_old := CASE p_entity_type
    WHEN 'candidate' THEN (SELECT to_jsonb(c) FROM public.candidates c WHERE c.id = p_entity_id)
    WHEN 'organization' THEN (SELECT to_jsonb(o) FROM public.organizations o WHERE o.id = p_entity_id)
  END;
  v_project := (v_old ->> 'project_id')::uuid;

  IF v_project IS NULL OR NOT COALESCE(public.user_can('project', v_project, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'admin_update_entity: the entity cannot be edited by the caller'
      USING ERRCODE = '42501';
  END IF;

  IF (v_old ->> 'updated_at')::timestamptz IS DISTINCT FROM p_expected_version THEN
    RAISE EXCEPTION 'admin_update_entity: the entity has changed since it was read'
      USING ERRCODE = 'OV007';
  END IF;

  SELECT COALESCE(array_agg(k ORDER BY array_position(v_allowed, k)), '{}')
  INTO v_changed
  FROM jsonb_object_keys(p_changes) AS k
  WHERE (p_changes -> k) IS DISTINCT FROM COALESCE(v_old -> k, 'null'::jsonb);

  IF cardinality(v_changed) = 0 THEN
    RETURN jsonb_build_object('updated_at', p_expected_version, 'changed', '[]'::jsonb);
  END IF;

  CASE p_entity_type
    WHEN 'candidate' THEN
      UPDATE public.candidates
      SET
        first_name = CASE WHEN p_changes ? 'first_name' THEN p_changes ->> 'first_name' ELSE first_name END,
        last_name = CASE WHEN p_changes ? 'last_name' THEN p_changes ->> 'last_name' ELSE last_name END,
        short_name = CASE WHEN p_changes ? 'short_name' THEN NULLIF(p_changes -> 'short_name', 'null'::jsonb) ELSE short_name END,
        image = CASE WHEN p_changes ? 'image' THEN NULLIF(p_changes -> 'image', 'null'::jsonb) ELSE image END,
        confirmed = CASE WHEN p_changes ? 'confirmed' THEN (p_changes ->> 'confirmed')::boolean ELSE confirmed END
      WHERE id = p_entity_id
        AND updated_at = p_expected_version
      RETURNING updated_at INTO v_version;
    WHEN 'organization' THEN
      UPDATE public.organizations
      SET
        name = CASE WHEN p_changes ? 'name' THEN NULLIF(p_changes -> 'name', 'null'::jsonb) ELSE name END,
        short_name = CASE WHEN p_changes ? 'short_name' THEN NULLIF(p_changes -> 'short_name', 'null'::jsonb) ELSE short_name END,
        image = CASE WHEN p_changes ? 'image' THEN NULLIF(p_changes -> 'image', 'null'::jsonb) ELSE image END,
        confirmed = CASE WHEN p_changes ? 'confirmed' THEN (p_changes ->> 'confirmed')::boolean ELSE confirmed END
      WHERE id = p_entity_id
        AND updated_at = p_expected_version
      RETURNING updated_at INTO v_version;
  END CASE;

  IF v_version IS NULL THEN
    -- No row was written: a newer version answers OV007, and a row that still holds the version was refused by a policy.
    v_version := CASE p_entity_type
      WHEN 'candidate' THEN (SELECT c.updated_at FROM public.candidates c WHERE c.id = p_entity_id)
      WHEN 'organization' THEN (SELECT o.updated_at FROM public.organizations o WHERE o.id = p_entity_id)
    END;
    IF v_version IS NOT NULL AND v_version <> p_expected_version THEN
      RAISE EXCEPTION 'admin_update_entity: the entity has changed since it was read'
        USING ERRCODE = 'OV007';
    END IF;
    RAISE EXCEPTION 'admin_update_entity: the entity cannot be edited by the caller'
      USING ERRCODE = '42501';
  END IF;

  v_names := ARRAY(SELECT k FROM unnest(v_changed) AS k WHERE k IN ('first_name', 'last_name', 'name', 'short_name'));
  IF cardinality(v_names) > 0 THEN
    PERFORM private.audit_record(v_project, p_entity_type, p_entity_id, 'entity.update', v_names);
  END IF;
  IF 'image' = ANY (v_changed) THEN
    PERFORM private.audit_record(v_project, p_entity_type, p_entity_id, 'entity.image', ARRAY['image']);
  END IF;
  IF 'confirmed' = ANY (v_changed) THEN
    PERFORM private.audit_record(
      v_project, p_entity_type, p_entity_id,
      CASE WHEN (p_changes ->> 'confirmed')::boolean THEN 'entity.confirm' ELSE 'entity.unconfirm' END,
      ARRAY['confirmed']
    );
  END IF;

  RETURN jsonb_build_object('updated_at', v_version, 'changed', to_jsonb(v_changed));
END;
$$;

--------------------------------------------------------------------------------
-- admin_detach_entity_editor: remove one user's editor grant on an entity
--
-- Deletes exactly the `(entity, p_entity_type, p_entity_id, editor)` grant of p_user_id, and nothing else: the account, the entity and its answers stay. An identity provider's sign-in of that user then finds the entity `gone` and does not recreate the grant (identity_entity_find_or_create).
--
-- Refused with SQLSTATE 22023 for an entity type other than candidate and organization, with 42501 when the entity names no row or the caller does not hold `project.edit_entities` on its project, and with P0002 when the user holds no such grant. Records `editor.detach` with no fields.
--
-- SECURITY DEFINER because no API role may write public.grants; the in-body user_can check is the authority gate.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_detach_entity_editor (
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_user_id uuid
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_project uuid;
  v_deleted integer;
BEGIN
  IF p_entity_type IS NULL OR p_entity_type NOT IN ('candidate', 'organization') THEN
    RAISE EXCEPTION 'admin_detach_entity_editor: the entity type must be candidate or organization'
      USING ERRCODE = '22023';
  END IF;

  v_project := private.entity_project_id(p_entity_type, p_entity_id);

  IF v_project IS NULL OR NOT COALESCE(public.user_can('project', v_project, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'admin_detach_entity_editor: the entity cannot be edited by the caller'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.grants g
  WHERE g.scope = 'entity'
    AND g.target_type = p_entity_type
    AND g.target_id = p_entity_id
    AND g.user_id = p_user_id
    AND g.role = 'editor';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  IF v_deleted = 0 THEN
    RAISE EXCEPTION 'admin_detach_entity_editor: the user is no editor of the entity'
      USING ERRCODE = 'P0002';
  END IF;

  PERFORM private.audit_record(v_project, p_entity_type, p_entity_id, 'editor.detach', '{}');
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_detach_entity_editor (public.entity_type, uuid, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_detach_entity_editor (public.entity_type, uuid, uuid) TO authenticated;

--------------------------------------------------------------------------------
-- admin_replace_invitation: replace an unclaimed entity-editor invitation
--
-- Deletes the invitation and creates one for the same project, entity and role through create_invitations, bound to p_email when it is given and to the old binding otherwise, expiring at p_expires_at (NULL: never). An email invitation is replaced by one to the given or the same address; a code invitation is replaced by one with a new code, which the answer carries once.
--
-- Returns `{ "invitation_id", "code" }`, the code null for an email invitation.
--
-- Refused with SQLSTATE 42501 for an invitation the caller cannot read or one whose project the caller does not hold `project.edit_entities` on; with 22023 for a claimed invitation, one that is not an entity editor's, an address given for a code invitation, and a blank, malformed or placeholder address. Records `invitation.address` when the address changed and `invitation.reissue` otherwise, with no fields.
--
-- SECURITY INVOKER: the invitation is read, deleted and created as the caller, so the policies of public.invitations decide as they do for a direct delete and insert.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_replace_invitation (
  p_invitation_id uuid,
  p_email text DEFAULT NULL,
  p_expires_at timestamptz DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_inv record;
  v_email text := NULLIF(lower(btrim(p_email)), '');
  v_deleted integer;
  v_item jsonb;
  v_result jsonb;
BEGIN
  SELECT i.id, i.project_id, i.scope, i.target_type, i.target_id, i.role, i.email, i.claimed_at
  INTO v_inv
  FROM public.invitations i
  WHERE i.id = p_invitation_id;

  IF v_inv.id IS NULL OR NOT COALESCE(public.user_can('project', v_inv.project_id, 'project.edit_entities'), false) THEN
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
    IF v_email IS NULL OR v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' OR private.is_placeholder_email(v_email) THEN
      RAISE EXCEPTION 'admin_replace_invitation: the address is not one an invitation can be sent to'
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

  v_item := jsonb_strip_nulls(jsonb_build_object(
    'scope', 'entity',
    'role', 'editor',
    'target_type', v_inv.target_type,
    'target_id', v_inv.target_id,
    'email', COALESCE(v_email, v_inv.email),
    'expires_at', p_expires_at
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
-- Refused with SQLSTATE 22023 for a blank, malformed or placeholder address and an entity type other than candidate and organization, and with 42501 for an entity the caller cannot read or whose project the caller does not hold `project.edit_entities` on. An open invitation of the same address to the same entity is refused by the table's unique index (23505). Records `invitation.create` with no fields.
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
  IF v_email IS NULL OR v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' OR private.is_placeholder_email(v_email) THEN
    RAISE EXCEPTION 'admin_create_invitation: the address is not one an invitation can be sent to'
      USING ERRCODE = '22023';
  END IF;

  IF p_entity_type IS NULL OR p_entity_type NOT IN ('candidate', 'organization') THEN
    RAISE EXCEPTION 'admin_create_invitation: the entity type must be candidate or organization'
      USING ERRCODE = '22023';
  END IF;

  v_project := CASE p_entity_type
    WHEN 'candidate' THEN (SELECT c.project_id FROM public.candidates c WHERE c.id = p_entity_id)
    WHEN 'organization' THEN (SELECT o.project_id FROM public.organizations o WHERE o.id = p_entity_id)
  END;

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

-- The three run with their caller's rights, so the tables' policies decide; only a signed-in user may call them.
REVOKE
EXECUTE ON FUNCTION public.admin_update_entity (public.entity_type, uuid, jsonb, timestamptz),
public.admin_replace_invitation (uuid, text, timestamptz),
public.admin_create_invitation (public.entity_type, uuid, text, timestamptz)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_update_entity (public.entity_type, uuid, jsonb, timestamptz),
public.admin_replace_invitation (uuid, text, timestamptz),
public.admin_create_invitation (public.entity_type, uuid, text, timestamptz) TO authenticated;
