-- Admin contestant RPC functions
--
-- Functions:
-- - private.audit_record(), private.audit_record_as() - write one row of public.admin_audit_log, for the signed-in caller or for a named actor
-- - private.audit_acting_write() - write one audit row for an entity writer's call, when the caller is an administrator acting as the entity's editor
-- - private.is_placeholder_email() - whether an address is on the placeholder domain of identity-provider accounts
-- - private.is_invitable_email() - whether an invitation can go to an address
-- - private.shown_email() - an account's address as an administrator is shown it: trimmed, null for a blank or placeholder address
-- - private.mask_identity_value() - an identifier with its middle replaced by a mask, under a display spec
-- - admin_detach_entity_editor() - remove one user's editor grant on an entity
-- - admin_remove_editor_second_factor() - remove the second factor of an editor account that lost it
-- - admin_replace_invitation() - replace an unclaimed entity-editor invitation, with a new address or the same one
-- - admin_create_invitation() - invite an address to edit an entity
-- - private.announcement_addresses() - the invited addresses of candidates or organizations, each with the entity it is invited to edit
--
-- Every write is authorized by `project.edit_entities` on the entity's project, the removal of a second factor by `project.manage_editors`, and recorded in public.admin_audit_log, in the same transaction, by private.audit_record. An administrator's edit of an entity's names, image, colour and confirmation goes through update_entity_properties (503-entity-rpcs.sql), which records it through private.audit_acting_write.
--
-- Depends on:
-- - 102-entities.sql (public.candidates, public.organizations)
-- - 110-admin-audit-log.sql (public.admin_audit_log)
-- - 300-auth-tables.sql (public.grants)
-- - 301-auth-functions.sql (user_can, private.entity_project_id, private.caller_entity_ids)
-- - 305-invitations.sql (public.invitations and its policies)
-- - 506-invitation-rpcs.sql (create_invitations, private.invitation_is_open, private.invitation_mode_allowed)
-- - 508-admin-contestant-service-rpcs.sql (private.admin_entity_editor_held, private.admin_account_privileged, at call time)
-- - 536-user-notices.sql (private.user_notice_enqueue, at call time)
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
-- For the SECURITY DEFINER functions the service role calls, which act for an administrator the Edge Function has already authorized and so have no `auth.uid()` of their own. p_details is what the action concerned beside its fields, and holds no personal value. It checks nothing about the actor beyond its presence: a NULL p_actor is refused with SQLSTATE 22023. No API role and not the service role may execute it; only definer functions owned by the schema owner call it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.audit_record_as (
  p_actor uuid,
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_action text,
  p_fields text[],
  p_details jsonb DEFAULT '{}'
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_actor IS NULL THEN
    RAISE EXCEPTION 'audit_record_as: the actor is required'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.admin_audit_log (project_id, actor_id, entity_type, entity_id, action, fields, details)
  VALUES (p_project_id, p_actor, p_entity_type, p_entity_id, p_action, COALESCE(p_fields, '{}'), COALESCE(p_details, '{}'));
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.audit_record (uuid, public.entity_type, uuid, text, text[]),
private.audit_record_as (
  uuid,
  uuid,
  public.entity_type,
  uuid,
  text,
  text[],
  jsonb
)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
EXECUTE ON FUNCTION private.audit_record (uuid, public.entity_type, uuid, text, text[]) TO authenticated;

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
-- is_invitable_email: can an invitation go to this address
--
-- True for an address, already trimmed and lower-cased, of the form `local@domain.tld` with no white space and one `@` that is not on the placeholder domain (private.is_placeholder_email). NULL is false.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.is_invitable_email (p_email text) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(p_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' AND NOT private.is_placeholder_email(p_email), false);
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

-- Pure functions. The insert trigger of public.invitations (public.prepare_invitation, 305-invitations.sql) runs with its writer's rights and calls is_invitable_email, so `authenticated` and `service_role` hold EXECUTE on all four; PostgREST does not serve the private schema.
REVOKE
EXECUTE ON FUNCTION private.is_placeholder_email (text),
private.is_invitable_email (text),
private.shown_email (text),
private.mask_identity_value (text, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.is_placeholder_email (text),
private.is_invitable_email (text),
private.shown_email (text),
private.mask_identity_value (text, jsonb) TO authenticated,
service_role;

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
-- admin_remove_editor_second_factor: remove the second factor of an editor account that lost it
--
-- Deletes every factor of p_user_id, verified or not, so that the account signs in with its password or a mailed link alone, in every project it edits in; where a project requires a factor, the account sets a new one up at its next sign-in. The account is signed out everywhere, so a lost device does not stay signed in; an access token already issued lasts until it expires. The account's owner is told by a notice (private.user_notice_enqueue), and the audit row `editor.second_factor_remove` names the entity, never the account.
--
-- Refused with SQLSTATE 22023 for an entity type other than candidate and organization, with 42501 when the entity names no row, when the caller does not hold `project.manage_editors` on its project, which a project's editor does not, and for an account that holds or waits for more than contestant editing (private.admin_account_beyond_contestants), whose factor guards an administrator's rights, and with P0002 when the user is no editor of the entity or has no factor.
--
-- SECURITY DEFINER because no API role may write auth.mfa_factors or auth.sessions; the in-body user_can check is the authority gate.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_remove_editor_second_factor (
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
    RAISE EXCEPTION 'admin_remove_editor_second_factor: the entity type must be candidate or organization'
      USING ERRCODE = '22023';
  END IF;

  v_project := private.entity_project_id(p_entity_type, p_entity_id);

  IF v_project IS NULL OR NOT COALESCE(public.user_can('project', v_project, 'project.manage_editors'), false) THEN
    RAISE EXCEPTION 'admin_remove_editor_second_factor: the caller does not manage the accounts of the entity''s project'
      USING ERRCODE = '42501';
  END IF;

  IF NOT private.admin_entity_editor_held(v_project, p_entity_type, p_entity_id, p_user_id) THEN
    RAISE EXCEPTION 'admin_remove_editor_second_factor: the user is no editor of the entity'
      USING ERRCODE = 'P0002';
  END IF;

  IF private.admin_account_beyond_contestants(p_user_id) THEN
    RAISE EXCEPTION 'admin_remove_editor_second_factor: the account holds more than contestant editing'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM auth.mfa_factors f
  WHERE f.user_id = p_user_id;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  IF v_deleted = 0 THEN
    RAISE EXCEPTION 'admin_remove_editor_second_factor: the account has no second factor'
      USING ERRCODE = 'P0002';
  END IF;

  DELETE FROM auth.sessions s
  WHERE s.user_id = p_user_id;

  PERFORM private.user_notice_enqueue(p_user_id, 'mfa_factor_unenrolled');
  PERFORM private.audit_record(v_project, p_entity_type, p_entity_id, 'editor.second_factor_remove', '{}');
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_remove_editor_second_factor (public.entity_type, uuid, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_remove_editor_second_factor (public.entity_type, uuid, uuid) TO authenticated;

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

-- The two run with their caller's rights, so the tables' policies decide; only a signed-in user may call them.
REVOKE
EXECUTE ON FUNCTION public.admin_replace_invitation (
  uuid,
  public.entity_type,
  uuid,
  uuid,
  text,
  timestamptz
),
public.admin_create_invitation (public.entity_type, uuid, text, timestamptz)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_replace_invitation (
  uuid,
  public.entity_type,
  uuid,
  uuid,
  text,
  timestamptz
),
public.admin_create_invitation (public.entity_type, uuid, text, timestamptz) TO authenticated;

--------------------------------------------------------------------------------
-- announcement_addresses: the invited addresses of candidates or organizations, each with the entity it is invited to edit
--
-- Those of the open invitations by email whose registration mode the project allows, so a mail that tells where to ask for a sign-in link is true. An address on the placeholder domain is no mailbox and is left out.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.announcement_addresses (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_ids uuid[]
) RETURNS TABLE (email text, entity_id uuid) LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT i.email, i.target_id
  FROM public.invitations i
  WHERE i.project_id = p_project_id
    AND i.scope = 'entity'
    AND i.target_type = p_entity_type
    AND i.target_id = ANY (p_ids)
    AND i.email IS NOT NULL
    AND NOT private.is_placeholder_email(i.email)
    AND private.invitation_is_open(i)
    AND private.invitation_mode_allowed(i);
$$;

REVOKE
EXECUTE ON FUNCTION private.announcement_addresses (uuid, public.entity_type, uuid[])
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;
