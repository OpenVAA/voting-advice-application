--------------------------------------------------------------------------------
-- Authority, queue and audit
--
-- WHAT IT ADDS. public.admin_audit_log takes rows without an entity: project_id, entity_type and entity_id become nullable, and three columns are appended, account_id (the account an account's row or a project's creation belongs to), subject_user_id (whose grant was claimed, revoked or assigned) and details (a JSON object built from named columns, never an address). admin_audit_log_action_check keeps its 24 contestant actions and binds them to rows with an entity; admin_audit_log_scope_action_check admits twelve access, project, host and settings actions on rows without one; admin_audit_log_shape_check keeps the entity pair together, gives an entity row a project and requires details to be an object. Three indexes serve the two new foreign keys and a project's log without entities. The service role loses INSERT, UPDATE, DELETE and TRUNCATE on the table and keeps SELECT. The read policy admin_select_admin_audit_log takes four arms: an entity row with `project.edit_entities` on its project, a project row without an entity with `project.manage_editors` on it, an account's row with `account.manage_admins` on it, and a row with neither by a global admin. private.audit_append writes one row without an entity, storing an actor who is no user as NULL; it checks nothing about its caller, and no API role executes it. Four AFTER triggers named record_audit write through it: on public.projects (`project.create`, `project.status`), on public.project_domains (`domain.insert`, `domain.primary`, `domain.delete`), on public.invitations (`invitation.insert`, `invitation.delete`) and on public.app_settings (`settings.write`, `customization.write`), with the session's user as actor, NULL for the service role and the owner, and nothing written for a row whose project is gone. public.claim_invitations is re-issued with one `grant.claim` row per claimed invitation, the claimer as actor and subject; nothing else in its body changes.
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
  authenticated;

CREATE TRIGGER record_audit
AFTER INSERT OR UPDATE OF status ON public.projects FOR EACH ROW
EXECUTE FUNCTION public.record_project_audit ();

CREATE OR REPLACE FUNCTION public.record_project_domain_audit () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_row public.project_domains%ROWTYPE;
  v_action text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_row := OLD;
    v_action := 'domain.delete';
  ELSIF TG_OP = 'INSERT' THEN
    v_row := NEW;
    v_action := 'domain.insert';
  ELSIF NOT OLD.is_primary AND NEW.is_primary THEN
    v_row := NEW;
    v_action := 'domain.primary';
  ELSE
    RETURN NULL;
  END IF;

  -- A project's cascade deletes its hosts after the project row, and recording them would violate the log's foreign key.
  IF NOT EXISTS (SELECT 1 FROM public.projects p WHERE p.id = v_row.project_id) THEN
    RETURN NULL;
  END IF;

  PERFORM private.audit_append(
    (SELECT auth.uid()),
    v_row.project_id,
    NULL,
    v_action,
    '{}',
    jsonb_build_object('host', v_row.host, 'kind', v_row.kind, 'is_primary', v_row.is_primary),
    NULL
  );

  RETURN NULL;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.record_project_domain_audit ()
FROM
  PUBLIC,
  anon,
  authenticated;

CREATE TRIGGER record_audit
AFTER INSERT OR DELETE OR UPDATE OF is_primary ON public.project_domains FOR EACH ROW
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
  authenticated;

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
  authenticated;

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

    IF v_row.scope = 'entity'
       AND private.entity_project_id(v_row.target_type, v_row.target_id) IS DISTINCT FROM v_row.project_id THEN
      v_skip_reason := 'target_not_in_project';
    ELSE
      BEGIN
        INSERT INTO public.grants (user_id, scope, target_type, target_id, role)
        VALUES (v_uid, v_row.scope, v_row.target_type, v_row.target_id, v_row.role)
        ON CONFLICT ON CONSTRAINT grants_user_scope_target_role_key DO NOTHING;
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
      PERFORM private.audit_append(v_uid, v_row.project_id, NULL, 'grant.claim', '{}', v_spec, v_uid);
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
