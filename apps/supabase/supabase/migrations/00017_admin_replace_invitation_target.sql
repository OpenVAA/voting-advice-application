--------------------------------------------------------------------------------
-- An administrator's replacement of an invitation names the project and the entity it is made for
--
-- WHAT IT CHANGES. public.admin_replace_invitation takes the project, the entity type and the entity id before the invitation, and refuses with 42501 an invitation that is not of that project or not to that entity, as it refuses one the caller cannot read. Because its signature changes, the three-argument function is dropped and the six-argument one created, so no overload is left; EXECUTE is revoked from PUBLIC and anon and granted to authenticated.
--
-- WHAT IT LEAVES. Every table, policy and trigger, and every other function.
--------------------------------------------------------------------------------

DROP FUNCTION public.admin_replace_invitation (uuid, text, timestamptz);

--------------------------------------------------------------------------------
-- admin_replace_invitation: replace an unclaimed entity-editor invitation of a named entity of a named project
--
-- The caller names the project, the entity and the invitation, so a request made from one contestant's page cannot reach another contestant's invitation or another project's. Deletes the invitation and creates one for the same project, entity and role through create_invitations, bound to p_email when it is given and to the old binding otherwise, expiring at p_expires_at (NULL: never). An email invitation is replaced by one to the given or the same address; a code invitation is replaced by one with a new code, which the answer carries once.
--
-- Returns `{ "invitation_id", "code" }`, the code null for an email invitation.
--
-- Refused with SQLSTATE 42501 for an invitation the caller cannot read, one that is not of p_project_id or not to the entity named by p_entity_type and p_entity_id, and one whose project the caller does not hold `project.edit_entities` on; with 22023 for a claimed invitation, one that is not an entity editor's, an address given for a code invitation, and a blank, malformed or placeholder address. Records `invitation.address` when the address changed and `invitation.reissue` otherwise, with no fields.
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
  v_deleted integer;
  v_item jsonb;
  v_result jsonb;
BEGIN
  SELECT i.id, i.project_id, i.scope, i.target_type, i.target_id, i.role, i.email, i.claimed_at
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

REVOKE
EXECUTE ON FUNCTION public.admin_replace_invitation (
  uuid,
  public.entity_type,
  uuid,
  uuid,
  text,
  timestamptz
)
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
) TO authenticated;
