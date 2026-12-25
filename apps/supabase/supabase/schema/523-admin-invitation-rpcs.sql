-- Invitations as an administrator gives them: codes in bulk, a contestant with its invitation, and whom an announcement reaches
--
-- - private.require_inviting() - refuse a caller who may not invite, and a registration mode the project does not allow for the type
-- - admin_create_codes() - give each of the named contestants an invitation with a registration code
-- - admin_create_contestant() - create a candidate or an organization with its nomination and its invitation, all or nothing
-- - admin_invitation_counts() - how many of the named contestants have an account, a code or an invited address
--
-- Depends on:
-- - 300-auth-tables.sql, 301-auth-functions.sql (private.entity_project_id, private.registration_mode_allowed, private.project_contestant_app_closed)
-- - 305-invitations.sql, 506-invitation-rpcs.sql (create_invitations, private.invitation_is_open)
-- - 507-admin-contestant-rpcs.sql (private.audit_record, private.announcement_addresses, admin_create_invitation)
-- - 510-tenancy-rpcs.sql (private.require_project_permission), 515-admin-entity-rpcs.sql (admin_save_entity), 516-admin-nomination-rpcs.sql (admin_save_nomination)
--------------------------------------------------------------------------------
-- require_inviting: refuse a caller who may not invite, and a registration mode the project does not allow for the type
--
-- 42501 without `project.edit_entities`, 22023 for a type other than candidate and organization, and OV017 when private.registration_mode_allowed refuses the mode or the project's Contestant App is closed: an invitation of a mode that is not allowed is honoured nowhere.
--
-- SECURITY DEFINER because the settings are read of a project the caller may not read, after the permission is checked.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.require_inviting (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_mode text
) RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_project_permission('require_inviting', p_project_id, 'project.edit_entities');
  IF p_entity_type IS NULL OR p_entity_type NOT IN ('candidate', 'organization') THEN
    RAISE EXCEPTION 'Only candidates and organizations are invited' USING ERRCODE = '22023';
  END IF;
  IF private.project_contestant_app_closed(p_project_id)
     OR NOT private.registration_mode_allowed(p_project_id, p_entity_type::text, p_mode) THEN
    RAISE EXCEPTION 'The project does not allow the registration mode for the entity type' USING ERRCODE = 'OV017';
  END IF;
END;
$$;

--------------------------------------------------------------------------------
-- admin_create_codes: give each of the named candidates or organizations an invitation with a registration code
--
-- p_ids holds 1 to 1000 ids of one entity type. p_existing says what an entity that can already be reached gets:
-- - `skip`: nothing, when it has an editor's account or an open invitation.
-- - `replace`: a new code in place of its open codes, which stop working. One with an account or an open invitation by email gets nothing.
-- - `add`: a further code, whatever it has.
--
-- Returns an array in the order given, one `{"id", "outcome", "invitation_id", "code"}` per id: `created` with the code, or `account`, `invited` or `missing` (no such entity in the project) with nulls. The code is in the answer alone: the table holds its hash.
--
-- Refusals as private.require_inviting gives them for the mode `code`, and 22023 for an argument of another shape. Records `invitation.create` for each new code, or `invitation.reissue` for one that replaces another.
--
-- SECURITY DEFINER with an empty search_path, because no API role may read public.grants. The calls of one project wait for each other, so two of them never both find an entity without a code.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_create_codes (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_ids uuid[],
  p_existing text
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_reached jsonb;
  v_created jsonb;
  v_new uuid[];
  v_replaced uuid[];
BEGIN
  PERFORM private.require_inviting(p_project_id, p_entity_type, 'code');
  IF p_ids IS NULL OR cardinality(p_ids) NOT BETWEEN 1 AND 1000 OR array_position(p_ids, NULL) IS NOT NULL
     OR cardinality(p_ids) <> (SELECT count(DISTINCT x.id) FROM unnest(p_ids) AS x(id))
     OR p_existing IS NULL OR p_existing NOT IN ('skip', 'replace', 'add') THEN
    RAISE EXCEPTION 'admin_create_codes: 1 to 1000 different ids and one of skip, replace and add are needed' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('admin_create_codes:' || p_project_id::text, 0));

  SELECT jsonb_object_agg(x.id, CASE
      WHEN private.entity_project_id(p_entity_type, x.id) IS DISTINCT FROM p_project_id THEN 'missing'
      WHEN p_existing = 'add' THEN NULL
      WHEN EXISTS (
        SELECT 1 FROM public.grants g
        WHERE g.scope = 'entity' AND g.target_type = p_entity_type AND g.target_id = x.id AND g.role = 'editor'
      ) THEN 'account'
      WHEN EXISTS (
        SELECT 1 FROM public.invitations i
        WHERE i.scope = 'entity' AND i.target_type = p_entity_type AND i.target_id = x.id
          AND private.invitation_is_open(i)
          AND (p_existing = 'skip' OR i.email IS NOT NULL)
      ) THEN 'invited'
    END)
  INTO v_reached
  FROM unnest(p_ids) AS x(id);
  v_new := ARRAY(SELECT x.id FROM unnest(p_ids) WITH ORDINALITY AS x(id, n) WHERE v_reached ->> x.id::text IS NULL ORDER BY x.n);

  IF p_existing = 'replace' THEN
    WITH deleted AS (
      DELETE FROM public.invitations i
      WHERE i.scope = 'entity' AND i.target_type = p_entity_type AND i.target_id = ANY (v_new)
        AND i.project_id = p_project_id
        AND i.code_hash IS NOT NULL
        AND i.claimed_at IS NULL
      RETURNING i.target_id
    )
    SELECT array_agg(DISTINCT d.target_id) INTO v_replaced FROM deleted d;
  END IF;

  IF cardinality(v_new) > 0 THEN
    v_created := public.create_invitations(p_project_id, (
      SELECT jsonb_agg(jsonb_build_object('target_type', p_entity_type, 'target_id', x.id) ORDER BY x.n)
      FROM unnest(v_new) WITH ORDINALITY AS x(id, n)
    ), false);
    PERFORM private.audit_record(
      p_project_id, p_entity_type, x.id,
      CASE WHEN x.id = ANY (COALESCE(v_replaced, '{}'::uuid[])) THEN 'invitation.reissue' ELSE 'invitation.create' END,
      '{}')
    FROM unnest(v_new) AS x(id);
  END IF;

  RETURN (
    SELECT jsonb_agg(jsonb_build_object(
      'id', x.id,
      'outcome', COALESCE(v_reached ->> x.id::text, 'created'),
      'invitation_id', c.value -> 'id',
      'code', c.value -> 'code'
    ) ORDER BY x.n)
    FROM unnest(p_ids) WITH ORDINALITY AS x(id, n)
    LEFT JOIN jsonb_array_elements(COALESCE(v_created, '[]'::jsonb)) AS c(value) ON (c.value ->> 'target_id')::uuid = x.id
  );
END;
$$;

--------------------------------------------------------------------------------
-- admin_create_contestant: create one candidate or organization, with its nomination and its invitation
--
-- p_values as admin_save_entity takes it for a new row. p_nomination as admin_save_nomination takes it, or null for none. p_invitation is `{"mode": "email", "email"}`, `{"mode": "code"}` or null for none. Everything is written or nothing is, and nothing is sent.
--
-- Returns `{"id", "updated_at", "code", "parents_created"}`, the code null but for an invitation by code, which is shown nowhere else.
--
-- Refusals as admin_save_entity, admin_save_nomination, private.require_inviting and, for the address, admin_create_invitation give them, and 22023 for an invitation of another shape.
--
-- SECURITY INVOKER: each of the functions it calls decides what the caller may do.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_create_contestant (
  p_project_id uuid,
  p_collection text,
  p_values jsonb,
  p_nomination jsonb DEFAULT NULL,
  p_invitation jsonb DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_type public.entity_type;
  v_saved jsonb;
  v_id uuid;
  v_nomination jsonb;
  v_code jsonb := 'null'::jsonb;
BEGIN
  IF p_collection IS NULL OR p_collection NOT IN ('candidates', 'organizations')
     OR COALESCE(p_invitation ->> 'mode', 'code') NOT IN ('code', 'email')
     OR (jsonb_typeof(p_invitation) <> 'null' AND p_invitation ->> 'mode' IS NULL) THEN
    RAISE EXCEPTION 'admin_create_contestant: a contestant of a known type and mode of invitation is needed' USING ERRCODE = '22023';
  END IF;
  v_type := left(p_collection, -1)::public.entity_type;

  v_saved := public.admin_save_entity(p_project_id, p_collection, NULL, p_values);
  v_id := (v_saved ->> 'id')::uuid;
  IF jsonb_typeof(p_nomination) <> 'null' THEN
    v_nomination := public.admin_save_nomination(p_project_id, v_type, v_id, p_nomination);
  END IF;
  CASE p_invitation ->> 'mode'
    WHEN 'code' THEN
      v_code := public.admin_create_codes(p_project_id, v_type, ARRAY[v_id], 'skip') -> 0 -> 'code';
    WHEN 'email' THEN
      PERFORM private.require_inviting(p_project_id, v_type, 'email');
      PERFORM public.admin_create_invitation(v_type, v_id, p_invitation ->> 'email');
    ELSE NULL;
  END CASE;

  RETURN v_saved || jsonb_build_object('code', v_code, 'parents_created', COALESCE(v_nomination -> 'parents_created', '0'::jsonb));
END;
$$;

--------------------------------------------------------------------------------
-- admin_invitation_counts: how the named candidates or organizations can be reached
--
-- Returns the counts `{"entities", "accounts", "codes", "emails", "addresses"}`: the entities of the project among p_ids; those with an editor's account; those of the rest with an open invitation by code; those with one by email, with an account or not; and the different addresses an announcement is mailed to.
--
-- Refusals: 42501 without `project.edit_entities`, 22023 for another type of entity or more than 5000 ids.
--
-- SECURITY DEFINER with an empty search_path, because no API role may read public.grants.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_invitation_counts (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_ids uuid[]
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_project_permission('admin_invitation_counts', p_project_id, 'project.edit_entities');
  IF p_entity_type IS NULL OR p_entity_type NOT IN ('candidate', 'organization') OR p_ids IS NULL OR cardinality(p_ids) > 5000 THEN
    RAISE EXCEPTION 'admin_invitation_counts: candidates or organizations are needed, at most 5000' USING ERRCODE = '22023';
  END IF;

  RETURN (
    WITH reach AS (
      SELECT
        EXISTS (
          SELECT 1 FROM public.grants g
          WHERE g.scope = 'entity' AND g.target_type = p_entity_type AND g.target_id = x.id AND g.role = 'editor'
        ) AS account,
        EXISTS (
          SELECT 1 FROM public.invitations i
          WHERE i.scope = 'entity' AND i.target_type = p_entity_type AND i.target_id = x.id AND i.code_hash IS NOT NULL
            AND private.invitation_is_open(i)
        ) AS code,
        EXISTS (
          SELECT 1 FROM public.invitations i
          WHERE i.scope = 'entity' AND i.target_type = p_entity_type AND i.target_id = x.id AND i.email IS NOT NULL
            AND private.invitation_is_open(i)
        ) AS email
      FROM (SELECT DISTINCT u.id FROM unnest(p_ids) AS u(id)) x
      WHERE private.entity_project_id(p_entity_type, x.id) = p_project_id
    )
    SELECT jsonb_build_object(
      'entities', count(*),
      'accounts', count(*) FILTER (WHERE r.account),
      'codes', count(*) FILTER (WHERE r.code AND NOT r.account),
      'emails', count(*) FILTER (WHERE r.email),
      'addresses', (SELECT count(DISTINCT a.email) FROM private.announcement_addresses(p_project_id, p_entity_type, p_ids) a)
    )
    FROM reach r
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.require_inviting (uuid, public.entity_type, text),
public.admin_create_codes (uuid, public.entity_type, uuid[], text),
public.admin_create_contestant (uuid, text, jsonb, jsonb, jsonb),
public.admin_invitation_counts (uuid, public.entity_type, uuid[])
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

-- The private function is called by functions that run as their caller.
GRANT
EXECUTE ON FUNCTION private.require_inviting (uuid, public.entity_type, text),
public.admin_create_codes (uuid, public.entity_type, uuid[], text),
public.admin_create_contestant (uuid, text, jsonb, jsonb, jsonb),
public.admin_invitation_counts (uuid, public.entity_type, uuid[]) TO authenticated;
