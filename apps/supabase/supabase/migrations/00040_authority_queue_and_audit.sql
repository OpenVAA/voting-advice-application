--------------------------------------------------------------------------------
-- Authority, queue and audit
--
-- WHAT IT ADDS. public.admin_audit_log takes rows without an entity: project_id, entity_type and entity_id become nullable, and three columns are appended, account_id (the account an account's row or a project's creation belongs to), subject_user_id (whose grant was claimed, revoked or assigned) and details (a JSON object built from named columns, never an address). admin_audit_log_action_check keeps its 24 contestant actions and binds them to rows with an entity; admin_audit_log_scope_action_check admits fourteen access, project, host and settings actions on rows without one; admin_audit_log_shape_check keeps the entity pair together, gives an entity row a project and requires details to be an object. Three indexes serve the two new foreign keys and a project's log without entities. The service role loses INSERT, UPDATE, DELETE and TRUNCATE on the table and keeps SELECT. The read policy admin_select_admin_audit_log takes four arms: an entity row with `project.edit_entities` on its project, a project row without an entity with `project.manage_editors` on it, an account's row with `account.manage_admins` on it, and a row with neither by a global admin. private.audit_append writes one row without an entity, storing an actor who is no user as NULL; it checks nothing about its caller, and no API role executes it. Four AFTER triggers named record_audit write through it: on public.projects (`project.create`, written twice, a row of the project and an account's row naming the project in `details` that outlives it, and `project.status`), on public.project_domains after every INSERT, UPDATE and DELETE (`domain.insert`, `domain.primary`, `domain.verify`, `domain.unverify`, `domain.delete`, a move to another project, a new host or a new kind written as a delete on the old row's project and an insert on the new one's), on public.invitations (`invitation.insert`, `invitation.delete`) and on public.app_settings (`settings.write`, `customization.write`), with the session's user as actor, NULL for the service role and the owner, and nothing written for a row whose project is gone. public.claim_invitations is re-issued with one `grant.claim` row per grant it writes, the claimer as actor and subject and the invitation's and the grant's ids in `details`, none for an invitation whose grant the claimer already held; nothing else in its body changes. Two read calls for a signed-in user, `authenticated` alone executing either: get_user_projects lists the projects the caller's grants reach, each with the widest grant and the verbs user_can answers true for there; admin_project_people lists one project's own grants, with their holders' addresses, and its unclaimed invitations under the invitation read map, an expired one flagged, for a caller who holds `project.manage_editors` on it, filtered by scope and paged. One write, admin_revoke_grant, deletes one project-scope or entity-scope grant of a project under the invitation insert map (an entity editor's with `project.edit_entities`, a project editor's with `project.manage_editors`, a project admin's with `account.manage_admins` on the account, any other shape by nobody), refuses with OV106 a caller whose own revoked grant was what authorised the call, and writes one `grant.revoke` row. One more read, admin_pending_tasks_across, answers one page of pending tasks over every project the caller reaches or a given list, each row naming its project, ordered and paged by one query under the rules of admin_pending_tasks, a project where the caller lacks `project.edit_entities` contributing nothing and raising nothing.
--
-- WHAT IT LEAVES. public.grant_role_permissions, public.user_can, the invitation policies, public.admin_pending_tasks, the 24 contestant actions and the three writers of entity rows, private.audit_record, private.audit_record_as and private.audit_acting_write.
--------------------------------------------------------------------------------
ALTER TABLE public.admin_audit_log
ALTER COLUMN project_id
DROP NOT NULL;

ALTER TABLE public.admin_audit_log
ALTER COLUMN entity_type
DROP NOT NULL;

ALTER TABLE public.admin_audit_log
ALTER COLUMN entity_id
DROP NOT NULL;

ALTER TABLE public.admin_audit_log
ADD COLUMN account_id uuid REFERENCES public.accounts (id) ON DELETE CASCADE;

ALTER TABLE public.admin_audit_log
ADD COLUMN subject_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL;

ALTER TABLE public.admin_audit_log
ADD COLUMN details jsonb NOT NULL DEFAULT '{}';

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
  OR entity_id IS NULL
);

ALTER TABLE public.admin_audit_log
ADD CONSTRAINT admin_audit_log_scope_action_check CHECK (
  entity_id IS NOT NULL
  OR action IN (
    'grant.claim',
    'grant.revoke',
    'grant.assign',
    'invitation.insert',
    'invitation.delete',
    'project.create',
    'project.status',
    'domain.insert',
    'domain.primary',
    'domain.verify',
    'domain.unverify',
    'domain.delete',
    'settings.write',
    'customization.write'
  )
);

ALTER TABLE public.admin_audit_log
ADD CONSTRAINT admin_audit_log_shape_check CHECK (
  (entity_type IS NULL) = (entity_id IS NULL)
  AND (
    entity_id IS NULL
    OR project_id IS NOT NULL
  )
  AND jsonb_typeof(details) = 'object'
);

CREATE INDEX idx_admin_audit_log_account ON public.admin_audit_log (account_id);

CREATE INDEX idx_admin_audit_log_subject ON public.admin_audit_log (subject_user_id);

CREATE INDEX idx_admin_audit_log_project_scope ON public.admin_audit_log (project_id, created_at DESC)
WHERE
  entity_id IS NULL;

REVOKE INSERT,
UPDATE,
DELETE,
TRUNCATE ON TABLE public.admin_audit_log
FROM
  service_role;

DROP POLICY "admin_select_admin_audit_log" ON public.admin_audit_log;

CREATE POLICY "admin_select_admin_audit_log" ON public.admin_audit_log FOR
SELECT
  TO authenticated USING (
    (
      entity_id IS NOT NULL
      AND (
        SELECT
          user_can ('project', project_id, 'project.edit_entities')
      )
    )
    OR (
      entity_id IS NULL
      AND project_id IS NOT NULL
      AND (
        SELECT
          user_can ('project', project_id, 'project.manage_editors')
      )
    )
    OR (
      project_id IS NULL
      AND account_id IS NOT NULL
      AND (
        SELECT
          user_can ('account', account_id, 'account.manage_admins')
      )
    )
    OR (
      project_id IS NULL
      AND account_id IS NULL
      AND (
        SELECT
          user_can ('global', NULL::uuid, 'account.manage_admins')
      )
    )
  );

CREATE OR REPLACE FUNCTION private.audit_append (
  p_actor uuid,
  p_project_id uuid,
  p_account_id uuid,
  p_action text,
  p_fields text[],
  p_details jsonb,
  p_subject_user_id uuid
) RETURNS void LANGUAGE sql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
  INSERT INTO public.admin_audit_log (project_id, actor_id, action, fields, account_id, subject_user_id, details)
  VALUES (
    p_project_id,
    (SELECT u.id FROM auth.users u WHERE u.id = p_actor),
    p_action,
    coalesce(p_fields, '{}'::text[]),
    p_account_id,
    p_subject_user_id,
    coalesce(p_details, '{}'::jsonb)
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.audit_append (uuid, uuid, uuid, text, text[], jsonb, uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION public.record_project_audit () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM private.audit_append((SELECT auth.uid()), NEW.id, NEW.account_id, 'project.create', '{}', '{}', NULL);
    PERFORM private.audit_append(
      (SELECT auth.uid()),
      NULL,
      NEW.account_id,
      'project.create',
      '{}',
      jsonb_build_object('project_id', NEW.id),
      NULL
    );
  ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
    PERFORM private.audit_append(
      (SELECT auth.uid()),
      NEW.id,
      NULL,
      'project.status',
      ARRAY['status'],
      jsonb_build_object('from', OLD.status, 'to', NEW.status),
      NULL
    );
  END IF;

  RETURN NULL;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.record_project_audit ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE TRIGGER record_audit
AFTER INSERT OR UPDATE OF status ON public.projects FOR EACH ROW
EXECUTE FUNCTION public.record_project_audit ();

CREATE OR REPLACE FUNCTION public.record_project_domain_audit () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  -- Each entry is the row it describes, `old` or `new`, a colon and the action.
  v_events text[] := '{}';
  v_event text;
  v_row public.project_domains%ROWTYPE;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_events := ARRAY['old:domain.delete'];
  ELSIF TG_OP = 'INSERT' THEN
    v_events := ARRAY['new:domain.insert'];
  ELSIF OLD.project_id IS DISTINCT FROM NEW.project_id
     OR OLD.host IS DISTINCT FROM NEW.host
     OR OLD.kind IS DISTINCT FROM NEW.kind THEN
    v_events := ARRAY['old:domain.delete', 'new:domain.insert'];
  ELSE
    IF OLD.verified_at IS NULL AND NEW.verified_at IS NOT NULL THEN
      v_events := v_events || 'new:domain.verify'::text;
    ELSIF OLD.verified_at IS NOT NULL AND NEW.verified_at IS NULL THEN
      v_events := v_events || 'new:domain.unverify'::text;
    END IF;

    IF NOT OLD.is_primary AND NEW.is_primary THEN
      v_events := v_events || 'new:domain.primary'::text;
    END IF;
  END IF;

  FOREACH v_event IN ARRAY v_events LOOP
    IF split_part(v_event, ':', 1) = 'old' THEN
      v_row := OLD;
    ELSE
      v_row := NEW;
    END IF;

    -- A project's cascade deletes its hosts after the project row, and recording them would violate the log's foreign key.
    CONTINUE WHEN NOT EXISTS (SELECT 1 FROM public.projects p WHERE p.id = v_row.project_id);

    PERFORM private.audit_append(
      (SELECT auth.uid()),
      v_row.project_id,
      NULL,
      split_part(v_event, ':', 2),
      '{}',
      jsonb_build_object('host', v_row.host, 'kind', v_row.kind, 'is_primary', v_row.is_primary),
      NULL
    );
  END LOOP;

  RETURN NULL;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.record_project_domain_audit ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE TRIGGER record_audit
AFTER INSERT OR DELETE OR UPDATE ON public.project_domains FOR EACH ROW
EXECUTE FUNCTION public.record_project_domain_audit ();

CREATE OR REPLACE FUNCTION public.record_invitation_audit () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_row public.invitations%ROWTYPE;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_row := OLD;
  ELSE
    v_row := NEW;
  END IF;

  -- A project's cascade deletes its invitations after the project row, and recording them would violate the log's foreign key.
  IF NOT EXISTS (SELECT 1 FROM public.projects p WHERE p.id = v_row.project_id) THEN
    RETURN NULL;
  END IF;

  PERFORM private.audit_append(
    (SELECT auth.uid()),
    v_row.project_id,
    NULL,
    CASE WHEN TG_OP = 'DELETE' THEN 'invitation.delete' ELSE 'invitation.insert' END,
    '{}',
    jsonb_build_object(
      'invitation_id', v_row.id,
      'scope', v_row.scope,
      'role', v_row.role,
      'target_type', v_row.target_type,
      'target_id', v_row.target_id
    ),
    NULL
  );

  RETURN NULL;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.record_invitation_audit ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE TRIGGER record_audit
AFTER INSERT OR DELETE ON public.invitations FOR EACH ROW
EXECUTE FUNCTION public.record_invitation_audit ();

CREATE OR REPLACE FUNCTION public.record_app_settings_audit () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_column text;
  v_old jsonb;
  v_new jsonb;
  v_keys text[];
BEGIN
  -- A project's cascade deletes its settings after the project row; an insert or update of a gone project is not recorded either, which would violate the log's foreign key.
  IF NOT EXISTS (SELECT 1 FROM public.projects p WHERE p.id = NEW.project_id) THEN
    RETURN NULL;
  END IF;

  FOREACH v_column IN ARRAY ARRAY['settings', 'customization'] LOOP
    IF v_column = 'settings' THEN
      v_new := NEW.settings;
      v_old := CASE WHEN TG_OP = 'UPDATE' THEN OLD.settings END;
    ELSE
      v_new := NEW.customization;
      v_old := CASE WHEN TG_OP = 'UPDATE' THEN OLD.customization END;
    END IF;

    IF jsonb_typeof(v_new) IS DISTINCT FROM 'object' THEN
      v_new := '{}'::jsonb;
    END IF;
    IF jsonb_typeof(v_old) IS DISTINCT FROM 'object' THEN
      v_old := '{}'::jsonb;
    END IF;

    SELECT coalesce(array_agg(k.key ORDER BY k.key), '{}')
    INTO v_keys
    FROM (
      SELECT jsonb_object_keys(v_old) AS key
      UNION
      SELECT jsonb_object_keys(v_new)
    ) k
    WHERE v_old -> k.key IS DISTINCT FROM v_new -> k.key;

    IF cardinality(v_keys) > 0 THEN
      PERFORM private.audit_append(
        v_actor,
        NEW.project_id,
        NULL,
        CASE WHEN v_column = 'settings' THEN 'settings.write' ELSE 'customization.write' END,
        v_keys,
        '{}',
        NULL
      );
    END IF;
  END LOOP;

  RETURN NULL;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.record_app_settings_audit ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE TRIGGER record_audit
AFTER INSERT OR UPDATE OF settings,
customization ON public.app_settings FOR EACH ROW
EXECUTE FUNCTION public.record_app_settings_audit ();

CREATE OR REPLACE FUNCTION public.claim_invitations (p_project_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_email text;
  v_row public.invitations%ROWTYPE;
  v_spec jsonb;
  v_grant_id uuid;
  v_constraint text;
  v_skip_reason text;
  v_claimed jsonb := '[]'::jsonb;
  v_skipped jsonb := '[]'::jsonb;
BEGIN
  IF v_uid IS NOT NULL THEN
    SELECT lower(btrim(u.email)) INTO v_email
    FROM auth.users u
    WHERE u.id = v_uid
      AND u.email_confirmed_at IS NOT NULL
      AND u.raw_app_meta_data ->> 'identity_provider' IS NULL
      AND NULLIF(btrim(u.email), '') IS NOT NULL;
  END IF;

  IF v_email IS NULL OR p_project_id IS NULL THEN
    RETURN jsonb_build_object('claimed', v_claimed, 'skipped', v_skipped);
  END IF;

  FOR v_row IN
    SELECT i.*
    FROM public.invitations i
    WHERE i.project_id = p_project_id
      AND private.invitation_is_open(i)
      AND (i.email = v_email OR (i.code_hash IS NOT NULL AND i.pending_email = v_email))
      AND private.invitation_mode_allowed(i)
    ORDER BY i.created_at, i.id
    FOR UPDATE
  LOOP
    v_spec := jsonb_build_object(
      'scope', v_row.scope,
      'target_type', v_row.target_type,
      'target_id', v_row.target_id,
      'role', v_row.role
    );
    v_skip_reason := NULL;
    v_grant_id := NULL;

    IF v_row.scope = 'entity'
       AND private.entity_project_id(v_row.target_type, v_row.target_id) IS DISTINCT FROM v_row.project_id THEN
      v_skip_reason := 'target_not_in_project';
    ELSE
      BEGIN
        INSERT INTO public.grants (user_id, scope, target_type, target_id, role)
        VALUES (v_uid, v_row.scope, v_row.target_type, v_row.target_id, v_row.role)
        ON CONFLICT ON CONSTRAINT grants_user_scope_target_role_key DO NOTHING
        RETURNING id INTO v_grant_id;
      EXCEPTION
        WHEN unique_violation THEN
          GET STACKED DIAGNOSTICS v_constraint = CONSTRAINT_NAME;
          IF v_constraint = 'idx_grants_one_candidate_editor' THEN
            v_skip_reason := 'candidate_has_editor';
          ELSE
            RAISE;
          END IF;
      END;
    END IF;

    IF v_skip_reason IS NOT NULL THEN
      v_skipped := v_skipped || jsonb_build_array(v_spec || jsonb_build_object('reason', v_skip_reason));
    ELSE
      UPDATE public.invitations i
      SET claimed_by = v_uid, claimed_at = now(), pending_email = NULL, pending_email_at = NULL
      WHERE i.id = v_row.id;
      IF v_grant_id IS NOT NULL THEN
        PERFORM private.audit_append(
          v_uid,
          v_row.project_id,
          NULL,
          'grant.claim',
          '{}',
          v_spec || jsonb_build_object('invitation_id', v_row.id, 'grant_id', v_grant_id),
          v_uid
        );
      END IF;
      v_claimed := v_claimed || jsonb_build_array(v_spec);
    END IF;
  END LOOP;

  RETURN jsonb_build_object('claimed', v_claimed, 'skipped', v_skipped);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.claim_invitations (uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.claim_invitations (uuid) TO authenticated;

--------------------------------------------------------------------------------
-- The access RPCs
--------------------------------------------------------------------------------
--------------------------------------------------------------------------------
-- get_user_projects: the projects the caller reaches, with the widest grant and the permissions in each
--
-- Any signed-in user may call it, and it answers only about the caller's own grants. It returns one jsonb array entry per project that one of the caller's grants reaches by private.grant_reaches_project, the reach rule get_user_project_grants asks too, ordered by name and then id: `project_id`, `account_id`, `name`, `status`, `default_locale`, `role` and `permissions`. A caller who reaches nothing receives `[]`. Suspended and archived projects are listed with their status.
--
-- `role` is the widest reaching grant as `{ "scope", "role" }`: global before account before project before entity, and within a scope `admin` before `editor`.
--
-- `permissions` is the set of verbs `user_can('project', <project>, <verb>)` answers true for, in the enum's order, and 88-user-projects.test.sql pins it equal to that answer for every fixture identity. It is computed as user_can decides: a global, account or project grant contributes its whole matrix row, and an entity grant contributes `project.read_structure` alone, and only when its own row holds that verb (user_can's project-read branch). A project reached only by grants that contribute nothing is listed with `[]`.
--
-- SECURITY DEFINER because public.grants is revoked from every API role and the reach hops read public.projects and the entity tables, which the caller's own row-level security would filter. It reads the table, keyed on (SELECT auth.uid()), never the token's `grants` claim. `authenticated` alone holds EXECUTE: anon and the service role have no caller.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_user_projects () RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  WITH reach AS (
    SELECT
      p.id AS project_id,
      g.scope,
      g.role,
      g.target_type,
      CASE g.scope WHEN 'global' THEN 0 WHEN 'account' THEN 1 WHEN 'project' THEN 2 ELSE 3 END AS scope_rank,
      CASE g.role WHEN 'admin' THEN 0 ELSE 1 END AS role_rank
    FROM public.grants g
    JOIN public.projects p
      ON private.grant_reaches_project(g.scope, g.target_type, g.target_id, p.id)
    WHERE g.user_id = (SELECT auth.uid())
  ),
  widest AS (
    SELECT DISTINCT ON (r.project_id) r.project_id, r.scope, r.role
    FROM reach r
    ORDER BY r.project_id, r.scope_rank, r.role_rank
  ),
  verbs AS (
    SELECT DISTINCT r.project_id, v.permission
    FROM reach r
    CROSS JOIN LATERAL unnest(
      CASE
        WHEN r.scope <> 'entity' THEN public.grant_role_permissions(r.scope, r.role, NULL)
        WHEN 'project.read_structure' = ANY (public.grant_role_permissions(r.scope, r.role, r.target_type))
          THEN ARRAY['project.read_structure']::public.grant_permission[]
        ELSE ARRAY[]::public.grant_permission[]
      END
    ) AS v (permission)
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'project_id', p.id,
        'account_id', p.account_id,
        'name', p.name,
        'status', p.status,
        'default_locale', p.default_locale,
        'role', jsonb_build_object('scope', w.scope, 'role', w.role),
        'permissions', (
          SELECT COALESCE(jsonb_agg(vb.permission ORDER BY vb.permission), '[]'::jsonb)
          FROM verbs vb
          WHERE vb.project_id = w.project_id
        )
      )
      ORDER BY p.name, p.id
    ),
    '[]'::jsonb
  )
  FROM widest w
  JOIN public.projects p ON p.id = w.project_id;
$$;

REVOKE
EXECUTE ON FUNCTION public.get_user_projects ()
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.get_user_projects () TO authenticated;

--------------------------------------------------------------------------------
-- admin_project_people: a project's own grants and its unclaimed invitations, for a caller who manages its people
--
-- The caller must hold `project.manage_editors` on the project, which a project admin, an account admin and a global admin do. A project editor and an entity editor are refused with 42501, because the list names the project's admins and their addresses. Authority is asked before existence: a project that does not exist is reported, with P0002, only to a caller who holds the permission at global scope, and refused with 42501 to everyone else. A NULL project, or a scope filter other than `project` or `entity`, is refused with 22023.
--
-- It returns `{ "grants": { "rows", "total" }, "invitations": { "rows", "total" } }`.
--
-- The grants are the project's own: its project-scope grants, admins included, and the editor grants on its entities. An admin grant on an entity is not listed: the matrix gives it no permission, and admin_revoke_grant revokes no such grant, so a list that showed it would offer a control that always fails. A grant that reaches the project from an account or the deployment is never listed, so a project admin does not learn the addresses of the account's or the deployment's admins. Each row is `grant_id`, `user_id`, `email`, `scope`, `role`, `target_type`, `target_id` and `created_at`, ordered project before entity, admin before editor, then by `created_at` and id. `email` is the holder's address, NULL when it is on the placeholder domain an identity provider's account is given.
--
-- The invitations are the unclaimed ones the caller could read through the table, under the read map of 305-invitations.sql: an entity editor's promise with `project.read_entities`, a project editor's with `project.manage_editors`, a project admin's with `account.manage_admins` on the project's account, so a project admin does not see an unclaimed project admin's invitation. An expired invitation is listed too, because it holds its address and target in invitations_email_target_key until it is deleted, and a new invitation for them is refused until then. Each row is `id`, `scope`, `role`, `target_type`, `target_id`, `email`, `expires_at`, `expired` (whether `expires_at` has passed) and `created_at`, ordered by `created_at` and id. No row carries the code hash, the pending address or its time, the creator or the claimant.
--
-- `p_scope` filters both lists. `p_limit` is clamped to 1..200 with NULL read as 50, `p_offset` to 0 and up, and each `total` counts its filtered list before paging.
--
-- SECURITY DEFINER because public.grants and auth.users are closed to every API role; the in-body user_can checks are the authority gate. `authenticated` alone holds EXECUTE: anon and the service role have no caller.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_project_people (
  p_project_id uuid,
  p_scope public.grant_scope_type DEFAULT NULL,
  p_offset integer DEFAULT 0,
  p_limit integer DEFAULT 50
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_offset integer := greatest(COALESCE(p_offset, 0), 0);
  v_limit integer := least(greatest(COALESCE(p_limit, 50), 1), 200);
  v_reads_entities boolean;
  v_manages_admins boolean;
  v_grants jsonb;
  v_invitations jsonb;
BEGIN
  IF p_project_id IS NULL OR (p_scope IS NOT NULL AND p_scope NOT IN ('project', 'entity')) THEN
    RAISE EXCEPTION 'admin_project_people: p_project_id must be stated and p_scope must be project, entity or NULL'
      USING ERRCODE = '22023';
  END IF;

  IF private.project_account_id(p_project_id) IS NULL THEN
    IF COALESCE(public.user_can('global', NULL, 'project.manage_editors'), false) THEN
      RAISE EXCEPTION 'admin_project_people: the project does not exist'
        USING ERRCODE = 'P0002';
    END IF;

    RAISE EXCEPTION 'admin_project_people: the caller does not hold project.manage_editors on the project'
      USING ERRCODE = '42501';
  END IF;

  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.manage_editors'), false) THEN
    RAISE EXCEPTION 'admin_project_people: the caller does not hold project.manage_editors on the project'
      USING ERRCODE = '42501';
  END IF;

  v_reads_entities := COALESCE(public.user_can('project', p_project_id, 'project.read_entities'), false);
  v_manages_admins := COALESCE(
    public.user_can('account', private.project_account_id(p_project_id), 'account.manage_admins'),
    false
  );

  WITH listed AS (
    SELECT
      g.id,
      g.user_id,
      CASE WHEN private.is_placeholder_email(u.email) THEN NULL ELSE u.email END AS email,
      g.scope,
      g.role,
      g.target_type,
      g.target_id,
      g.created_at,
      CASE g.scope WHEN 'project' THEN 0 ELSE 1 END AS scope_rank,
      CASE g.role WHEN 'admin' THEN 0 ELSE 1 END AS role_rank
    FROM public.grants g
    LEFT JOIN auth.users u ON u.id = g.user_id
    WHERE (
        (g.scope = 'project' AND g.target_id = p_project_id)
        OR (
          g.scope = 'entity'
          AND g.role = 'editor'
          AND private.entity_project_id(g.target_type, g.target_id) = p_project_id
        )
      )
      AND (p_scope IS NULL OR g.scope = p_scope)
  )
  SELECT jsonb_build_object(
    'rows', (
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'grant_id', pg.id,
            'user_id', pg.user_id,
            'email', pg.email,
            'scope', pg.scope,
            'role', pg.role,
            'target_type', pg.target_type,
            'target_id', pg.target_id,
            'created_at', pg.created_at
          )
          ORDER BY pg.scope_rank, pg.role_rank, pg.created_at, pg.id
        ),
        '[]'::jsonb
      )
      FROM (
        SELECT l.*
        FROM listed l
        ORDER BY l.scope_rank, l.role_rank, l.created_at, l.id
        OFFSET v_offset
        LIMIT v_limit
      ) pg
    ),
    'total', (SELECT count(*) FROM listed)
  )
  INTO v_grants;

  WITH listed AS (
    SELECT
      i.id,
      i.scope,
      i.role,
      i.target_type,
      i.target_id,
      i.email,
      i.expires_at,
      (i.expires_at IS NOT NULL AND i.expires_at <= now()) AS expired,
      i.created_at
    FROM public.invitations i
    WHERE i.project_id = p_project_id
      AND i.claimed_at IS NULL
      AND (p_scope IS NULL OR i.scope = p_scope)
      AND (
        (
          i.scope = 'entity'
          AND i.role = 'editor'
          AND private.entity_project_id(i.target_type, i.target_id) = i.project_id
          AND v_reads_entities
        )
        OR (i.scope = 'project' AND i.role = 'editor' AND i.target_id = i.project_id)
        OR (i.scope = 'project' AND i.role = 'admin' AND i.target_id = i.project_id AND v_manages_admins)
      )
  )
  SELECT jsonb_build_object(
    'rows', (
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'id', pi.id,
            'scope', pi.scope,
            'role', pi.role,
            'target_type', pi.target_type,
            'target_id', pi.target_id,
            'email', pi.email,
            'expires_at', pi.expires_at,
            'expired', pi.expired,
            'created_at', pi.created_at
          )
          ORDER BY pi.created_at, pi.id
        ),
        '[]'::jsonb
      )
      FROM (
        SELECT l.*
        FROM listed l
        ORDER BY l.created_at, l.id
        OFFSET v_offset
        LIMIT v_limit
      ) pi
    ),
    'total', (SELECT count(*) FROM listed)
  )
  INTO v_invitations;

  RETURN jsonb_build_object('grants', v_grants, 'invitations', v_invitations);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_project_people (uuid, public.grant_scope_type, integer, integer)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.admin_project_people (uuid, public.grant_scope_type, integer, integer) TO authenticated;

--------------------------------------------------------------------------------
-- admin_revoke_grant: take one grant of a project away
--
-- Deletes the grant p_grant_id when it is one of p_project_id's own: a project-scope grant on the project, or an entity-scope grant on one of its entities. An account or global grant, and a grant of another project, are never revoked through it.
--
-- Who may revoke which grant mirrors the INSERT policy of public.invitations (`admin_insert_invitations`, 305-invitations.sql), because whoever could have promised a grant may take it away: an entity editor's grant with `project.edit_entities` on the project, a project editor's with `project.manage_editors` on it, a project admin's with `account.manage_admins` on the project's account. A grant of any other scope and role is refused whoever asks, so a project admin cannot revoke another project admin, and a project editor cannot revoke another project editor.
--
-- The checks, in order, each with its SQLSTATE: a NULL argument is 22023, and a session with no user is 42501. Authority is asked before existence: a grant that does not exist or is not of the project is reported, with P0002, only to a caller who holds the permission of one of the three arms below on the project or its account, so a project editor, who may revoke entity editors' grants, learns that the grant is gone, and it is refused with 42501 to everyone else, so the function tells no one which grant ids exist. Then the arm's own question, 42501 when it is false.
--
-- No caller revokes the grant that authorises the call. When the grant is the caller's own, the arm's question is asked again after the delete, and OV106 is raised when it is now false; the raise undoes the delete. Asking after the delete holds whatever the matrix says: a caller who also holds a wider grant keeps the authority and may drop the narrower one.
--
-- Each revocation writes one `grant.revoke` audit row through private.audit_append, with the caller as actor, the project, the grant's holder as subject, and the grant's scope, role, target type and target id as details. Every policy reads public.grants, so the holder's next statement is refused at once; the `grants` claim of their token stays as it was until the token is refreshed, which affects only the frontend's app-entry gates.
--
-- SECURITY DEFINER because no API role may write public.grants; the in-body user_can checks are the authority gate. `authenticated` alone holds EXECUTE: anon and the service role have no caller.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_revoke_grant (p_project_id uuid, p_grant_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_grant public.grants;
  v_ask_scope public.grant_scope_type;
  v_ask_target uuid;
  v_ask_permission public.grant_permission;
BEGIN
  IF p_project_id IS NULL OR p_grant_id IS NULL THEN
    RAISE EXCEPTION 'admin_revoke_grant: p_project_id and p_grant_id must each be stated'
      USING ERRCODE = '22023';
  END IF;

  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'admin_revoke_grant: the call needs a signed-in caller'
      USING ERRCODE = '42501';
  END IF;

  SELECT g.* INTO v_grant FROM public.grants g WHERE g.id = p_grant_id FOR UPDATE;

  IF v_grant.id IS NULL OR NOT (
    (v_grant.scope = 'project' AND v_grant.target_id = p_project_id)
    OR (v_grant.scope = 'entity' AND private.entity_project_id(v_grant.target_type, v_grant.target_id) = p_project_id)
  ) THEN
    IF COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false)
       OR COALESCE(public.user_can('project', p_project_id, 'project.manage_editors'), false)
       OR COALESCE(public.user_can('account', private.project_account_id(p_project_id), 'account.manage_admins'), false) THEN
      RAISE EXCEPTION 'admin_revoke_grant: the grant is not one of the project'
        USING ERRCODE = 'P0002';
    END IF;

    RAISE EXCEPTION 'admin_revoke_grant: the caller may not revoke the grant'
      USING ERRCODE = '42501';
  END IF;

  IF v_grant.scope = 'entity' AND v_grant.role = 'editor' THEN
    v_ask_scope := 'project';
    v_ask_target := p_project_id;
    v_ask_permission := 'project.edit_entities';
  ELSIF v_grant.scope = 'project' AND v_grant.role = 'editor' THEN
    v_ask_scope := 'project';
    v_ask_target := p_project_id;
    v_ask_permission := 'project.manage_editors';
  ELSIF v_grant.scope = 'project' AND v_grant.role = 'admin' THEN
    v_ask_scope := 'account';
    v_ask_target := private.project_account_id(p_project_id);
    v_ask_permission := 'account.manage_admins';
  ELSE
    RAISE EXCEPTION 'admin_revoke_grant: no caller may revoke a grant of this scope and role'
      USING ERRCODE = '42501';
  END IF;

  IF NOT COALESCE(public.user_can(v_ask_scope, v_ask_target, v_ask_permission), false) THEN
    RAISE EXCEPTION 'admin_revoke_grant: the caller may not revoke the grant'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.grants g WHERE g.id = v_grant.id;

  IF v_grant.user_id = v_uid
     AND NOT COALESCE(public.user_can(v_ask_scope, v_ask_target, v_ask_permission), false) THEN
    RAISE EXCEPTION 'admin_revoke_grant: the grant is what authorises the caller to revoke it'
      USING ERRCODE = 'OV106';
  END IF;

  PERFORM private.audit_append(
    v_uid,
    p_project_id,
    NULL,
    'grant.revoke',
    '{}',
    jsonb_build_object(
      'scope', v_grant.scope,
      'role', v_grant.role,
      'target_type', v_grant.target_type,
      'target_id', v_grant.target_id
    ),
    v_grant.user_id
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_revoke_grant (uuid, uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.admin_revoke_grant (uuid, uuid) TO authenticated;

--------------------------------------------------------------------------------
-- admin_pending_tasks_across: one page of pending tasks over many projects, oldest first
--
-- Arguments: the projects, null for every project or a list (a NULL entry and a repeated id are ignored); the kind, null for every kind or one of `requested-party`, `requested-alliance`, `provisional`, `unconfirmed` and `name-change` (any other raises 22023, asked first); a free-text query; the offset, at least 0; and the page size, clamped to 1..50.
--
-- The working set is the projects asked for where the caller holds `project.edit_entities`, computed once before the query. A project outside it, listed or not, existing or not, contributes no row and raises nothing, so the reply tells no one which project ids exist.
--
-- Returns `{ "rows", "total", "projects" }`: the page, ordered by `sort_at`, kind and id across every project of the working set; the number of rows that pass the filters; and the working set, ordered by name and id, each `{ "id", "name", "default_locale", "may_resolve_nominations", "may_resolve_names" }`, whether the caller may resolve that project's nomination rows, holding `nomination.confirm` there, and its name-change rows, holding `project.edit_entities`, as admin_pending_tasks answers them. Each row is `{ "project_id", "task" }`, `task` being the row admin_pending_tasks returns for that task. An empty working set answers `{ "rows": [], "total": 0, "projects": [] }`.
--
-- The kinds, the grouping of requested parents, the accept effect's name match, the search and the order are those of admin_pending_tasks (509-admin-nomination-review-rpcs.sql), asked of each row's own project; 91-pending-tasks-across.test.sql pins the two equal for one project, so a change to one is a change to both. There is no election filter: an election belongs to one project, and the per-project call filters by election. It writes nothing.
--
-- SECURITY DEFINER for the reasons admin_pending_tasks is: the provisional test reads public.grants, and a parent's name is returned where the caller's policies might refuse it. `authenticated` alone holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_pending_tasks_across (
  p_project_ids uuid[],
  p_kind text,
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
  v_projects uuid[];
  v_result jsonb;
BEGIN
  IF p_kind IS NOT NULL AND p_kind NOT IN ('requested-party', 'requested-alliance', 'provisional', 'unconfirmed', 'name-change') THEN
    RAISE EXCEPTION 'admin_pending_tasks_across: unknown kind'
      USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(array_agg(p.id ORDER BY p.id), '{}')
  INTO v_projects
  FROM public.projects p
  WHERE (p_project_ids IS NULL OR p.id = ANY (p_project_ids))
    AND COALESCE(public.user_can('project', p.id, 'project.edit_entities'), false);

  IF cardinality(v_projects) = 0 THEN
    RETURN jsonb_build_object('rows', '[]'::jsonb, 'total', 0, 'projects', '[]'::jsonb);
  END IF;

  WITH noms AS (
    SELECT
      n.id,
      n.project_id,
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
    WHERE n.project_id = ANY (v_projects)
      AND private.nomination_writable(n, e, n.entity_type)
  ), grp AS (
    SELECT
      CASE WHEN noms.entity_type = 'candidate' THEN 'requested-party' ELSE 'requested-alliance' END AS kind,
      noms.election_id,
      noms.project_id,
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
    GROUP BY 1, 2, 3, 4
  ), tasks AS (
    SELECT
      grp.project_id,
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
          AND o.project_id = grp.project_id
          AND jsonb_typeof(o.name) = 'object'
          AND EXISTS (SELECT 1 FROM jsonb_each_text(o.name) AS v WHERE private.requested_name_key(v.value) = grp.name_key)
        UNION ALL
        SELECT a.id, a.name
        FROM public.alliances a
        WHERE grp.kind = 'requested-alliance'
          AND a.project_id = grp.project_id
          AND jsonb_typeof(a.name) = 'object'
          AND EXISTS (SELECT 1 FROM jsonb_each_text(a.name) AS v WHERE private.requested_name_key(v.value) = grp.name_key)
      ) m
    ) mt
    UNION ALL
    SELECT
      noms.project_id,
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
      noms.project_id,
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
      r.project_id,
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
    WHERE r.project_id = ANY (v_projects)
      AND r.kind = 'name'
      AND r.status = 'pending'
      AND (c.id IS NOT NULL OR o.id IS NOT NULL)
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
        jsonb_build_object(
          'project_id', page.project_id,
          'task', jsonb_build_object('kind', page.kind, 'id', page.id, 'sort_at', page.sort_at) || page.body)
        ORDER BY page.sort_at, page.kind, page.id)
      FROM page
    ), '[]'::jsonb),
    'total', (SELECT count(*) FROM matched),
    'projects', (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'name', p.name,
          'default_locale', public.project_default_locale(p.id),
          'may_resolve_nominations', COALESCE(public.user_can('project', p.id, 'nomination.confirm'), false),
          'may_resolve_names', COALESCE(public.user_can('project', p.id, 'project.edit_entities'), false))
        ORDER BY p.name, p.id)
      FROM public.projects p
      WHERE p.id = ANY (v_projects)
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_pending_tasks_across (uuid[], text, text, integer, integer)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.admin_pending_tasks_across (uuid[], text, text, integer, integer) TO authenticated;
