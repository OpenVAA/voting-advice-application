-- Access functions: the audit log's writer for rows without an entity, and the triggers that record writes to a project, its hosts, its invitations and its settings
--
-- Functions:
-- - private.audit_append() - write one row of public.admin_audit_log that names no entity
-- - record_project_audit() - record a project's creation and its status changes
-- - record_project_domain_audit() - record a host inserted, promoted to primary or deleted
-- - record_invitation_audit() - record an invitation created or deleted
-- - record_app_settings_audit() - record a write of a project's settings or customization
--
-- This file sorts after 301-auth-functions.sql, so the blanket EXECUTE grant on the private schema there does not reach the functions defined here.
--
-- The triggers record every write, whichever path it takes: an RPC, a direct table write under row-level security, the service role or the owner. Each takes its actor from the session's user, which is NULL for the service role and the owner. Each builds `details` from named columns, and none copies a row whole, so no address enters the log.
--
-- Depends on:
-- - 100-tenancy.sql (public.projects)
-- - 106-app-settings.sql (public.app_settings)
-- - 110-admin-audit-log.sql (public.admin_audit_log)
-- - 305-invitations.sql (public.invitations)
-- - 306-project-domains.sql (public.project_domains)
--------------------------------------------------------------------------------
-- private.audit_append: write one row of public.admin_audit_log that names no entity
--
-- One INSERT of its arguments: the actor, the project, the account, the action, the names of what changed, the details and the user whose grant the row concerns. A NULL `p_fields` or `p_details` is stored as an empty array or an empty object, and an actor who is no user is stored as NULL, so a session that outlives its user never has its write refused by the log's foreign key. The table's checks hold the row to an action of rows without an entity and to details that are a JSON object; the caller builds the details from named columns and never puts an address in them.
--------------------------------------------------------------------------------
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

-- It checks nothing about its caller, so it is reachable only from the owner's functions and from `postgres`. PostgreSQL gives PUBLIC EXECUTE on every new function, so every right is taken away by name.
REVOKE
EXECUTE ON FUNCTION private.audit_append (uuid, uuid, uuid, text, text[], jsonb, uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- record_project_audit: record a project's creation and its status changes
--
-- After an INSERT, one `project.create` row naming the project and its account. After an UPDATE of `status` that changed it, one `project.status` row with `fields` `{status}` and the old and the new status in `details`. The actor is the session's user, NULL for the service role and the owner.
--
-- SECURITY DEFINER because it calls private.audit_append, which no API role can execute.
--------------------------------------------------------------------------------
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

-- Not an RPC. A trigger fires whatever EXECUTE its function carries, so nothing is lost by revoking it from the API roles.
REVOKE
EXECUTE ON FUNCTION public.record_project_audit ()
FROM
  PUBLIC,
  anon,
  authenticated;

CREATE TRIGGER record_audit
AFTER INSERT OR UPDATE OF status ON public.projects FOR EACH ROW
EXECUTE FUNCTION public.record_project_audit ();

--------------------------------------------------------------------------------
-- record_project_domain_audit: record a host inserted, promoted to primary or deleted
--
-- One `domain.insert` row after an INSERT, one `domain.primary` row after an UPDATE that turned `is_primary` from false to true, and one `domain.delete` row after a DELETE, each with the host, its kind and whether it is primary in `details`. The demotion of the old primary, which validate_project_domain writes when another host is promoted, is not a row. The actor is the session's user, NULL for the service role and the owner.
--
-- SECURITY DEFINER because it calls private.audit_append, which no API role can execute.
--------------------------------------------------------------------------------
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

-- Not an RPC. A trigger fires whatever EXECUTE its function carries, so nothing is lost by revoking it from the API roles.
REVOKE
EXECUTE ON FUNCTION public.record_project_domain_audit ()
FROM
  PUBLIC,
  anon,
  authenticated;

CREATE TRIGGER record_audit
AFTER INSERT OR DELETE OR UPDATE OF is_primary ON public.project_domains FOR EACH ROW
EXECUTE FUNCTION public.record_project_domain_audit ();

--------------------------------------------------------------------------------
-- record_invitation_audit: record an invitation created or deleted
--
-- One `invitation.insert` row after an INSERT and one `invitation.delete` row after a DELETE. `details` holds exactly the invitation's id and the grant it promises: `invitation_id`, `scope`, `role`, `target_type` and `target_id`. The invited address and the code are never read. The actor is the session's user, NULL for the service role and the owner.
--
-- SECURITY DEFINER because it calls private.audit_append, which no API role can execute.
--------------------------------------------------------------------------------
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

-- Not an RPC. A trigger fires whatever EXECUTE its function carries, so nothing is lost by revoking it from the API roles.
REVOKE
EXECUTE ON FUNCTION public.record_invitation_audit ()
FROM
  PUBLIC,
  anon,
  authenticated;

CREATE TRIGGER record_audit
AFTER INSERT OR DELETE ON public.invitations FOR EACH ROW
EXECUTE FUNCTION public.record_invitation_audit ();

--------------------------------------------------------------------------------
-- record_app_settings_audit: record a write of a project's settings or customization
--
-- After an UPDATE, one `settings.write` row when `settings` changed and one `customization.write` row when `customization` changed. `fields` holds the sorted top-level keys whose values differ, a key present on one side only included; a value that is not a JSON object counts as an empty one, and no row is written when no key differs. After an INSERT, one row for each of the two columns whose value is neither NULL nor an empty object, with its top-level keys. The keys are the writer's own key names, never values. `details` is empty. The actor is the session's user, NULL for the service role and the owner.
--
-- SECURITY DEFINER because it calls private.audit_append, which no API role can execute.
--------------------------------------------------------------------------------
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

-- Not an RPC. A trigger fires whatever EXECUTE its function carries, so nothing is lost by revoking it from the API roles.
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
