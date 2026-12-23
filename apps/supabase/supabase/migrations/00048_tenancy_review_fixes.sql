--------------------------------------------------------------------------------
-- Project audit, column grants, reserved labels and the authority of the project functions
--
-- WHAT IT ADDS. private.require_project_permission(), the one gate of the functions that act on a named project. Two actions of the audit log's rows without an entity: `project.delete`, one row of the account when a project is deleted, and `project.open`, one row when `open_for_voters` changes.
--
-- WHAT IT CHANGES.
-- - public.record_project_audit() writes both, its trigger fires on DELETE and on an UPDATE of `open_for_voters` too, and a `project.locales` row names the default `default_locale` in `details`, as in `fields`.
-- - `authenticated` inserts only `id`, `account_id`, `name`, `default_locale` and `open_for_voters` of public.projects.
-- - public.validate_project_domain() holds the six labels reserved in every deployment itself, and private.project_domain_reserved_labels() is dropped.
-- - public.set_project_status(), public.set_project_features(), public.set_project_locales(), public.project_features() and public.admin_project_people() ask that gate, with the refusals they had.
-- - public.project_features() asks `project.read_entities`, so an entity editor is refused, and answers no list of its own for a deployment without a settings row.
-- - public.admin_project_host() asks `project.read_entities` through public.user_can.
-- - public.admin_project_people() finds the entity grants from the project's entities and shows an address as private.shown_email does.
-- - public.admin_revoke_grant() also records `editor.detach` on the entity whose grant it revokes.
-- - The service role loses EXECUTE on public.set_project_status() and public.create_project().
--
-- WHAT IT LEAVES. The audit rows already written; every policy and the UPDATE column grant of public.projects; which labels are reserved; every other function and trigger.
--------------------------------------------------------------------------------
ALTER TABLE public.admin_audit_log
DROP CONSTRAINT admin_audit_log_scope_action_check;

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
    'customization.write',
    'project.features',
    'contact.opt_in',
    'project.locales',
    'project.open',
    'project.delete',
    'support.resolve',
    'support.delete'
  )
);

CREATE OR REPLACE FUNCTION public.record_project_audit () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    -- An account's cascade deletes its projects after the account row, and recording them would violate the log's foreign key.
    IF EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = OLD.account_id) THEN
      PERFORM private.audit_append(
        (SELECT auth.uid()),
        NULL,
        OLD.account_id,
        'project.delete',
        '{}',
        jsonb_build_object('project_id', OLD.id),
        NULL
      );
    END IF;
  ELSIF TG_OP = 'INSERT' THEN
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
  ELSE
    IF OLD.status IS DISTINCT FROM NEW.status THEN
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

    IF OLD.open_for_voters IS DISTINCT FROM NEW.open_for_voters THEN
      PERFORM private.audit_append(
        (SELECT auth.uid()),
        NEW.id,
        NULL,
        'project.open',
        ARRAY['open_for_voters'],
        jsonb_build_object('from', OLD.open_for_voters, 'to', NEW.open_for_voters),
        NULL
      );
    END IF;

    IF OLD.features IS DISTINCT FROM NEW.features THEN
      PERFORM private.audit_append(
        (SELECT auth.uid()),
        NEW.id,
        NULL,
        'project.features',
        ARRAY['features'],
        jsonb_build_object('from', to_jsonb(OLD.features), 'to', to_jsonb(NEW.features)),
        NULL
      );
    END IF;

    IF OLD.locales IS DISTINCT FROM NEW.locales OR OLD.default_locale IS DISTINCT FROM NEW.default_locale THEN
      PERFORM private.audit_append(
        (SELECT auth.uid()),
        NEW.id,
        NULL,
        'project.locales',
        array_remove(
          ARRAY[
            CASE WHEN OLD.locales IS DISTINCT FROM NEW.locales THEN 'locales' END,
            CASE WHEN OLD.default_locale IS DISTINCT FROM NEW.default_locale THEN 'default_locale' END
          ],
          NULL
        ),
        jsonb_build_object(
          'from', jsonb_build_object('locales', to_jsonb(OLD.locales), 'default_locale', OLD.default_locale),
          'to', jsonb_build_object('locales', to_jsonb(NEW.locales), 'default_locale', NEW.default_locale)
        ),
        NULL
      );
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS record_audit ON public.projects;

CREATE TRIGGER record_audit
AFTER INSERT OR DELETE OR UPDATE OF status,
open_for_voters,
features,
locales,
default_locale ON public.projects FOR EACH ROW
EXECUTE FUNCTION public.record_project_audit ();

REVOKE INSERT ON public.projects
FROM
  authenticated;

GRANT INSERT (
  id,
  account_id,
  name,
  default_locale,
  open_for_voters
) ON public.projects TO authenticated;

CREATE OR REPLACE FUNCTION public.validate_project_domain () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_fixed_labels constant text[] := ARRAY['www', 'admin', 'auth', 'api', 'origin', 'mail'];
  v_zone text;
  v_reserved text[];
  v_label text;
  v_arrives boolean;
BEGIN
  IF TG_OP = 'UPDATE' AND pg_trigger_depth() > 1 AND OLD.is_primary AND NOT NEW.is_primary THEN
    RETURN NEW;
  END IF;

  IF NEW.kind = 'subdomain'
    AND (TG_OP = 'INSERT' OR NEW.host IS DISTINCT FROM OLD.host OR NEW.kind IS DISTINCT FROM OLD.kind)
  THEN
    SELECT s.tenant_zone, s.reserved_subdomains INTO v_zone, v_reserved FROM private.deployment_settings s;

    IF v_zone IS NULL THEN
      RAISE EXCEPTION 'project_domains: a subdomain host is refused while the deployment has no tenant zone'
        USING ERRCODE = 'OV103';
    END IF;

    IF right(NEW.host, length(v_zone) + 1) IS DISTINCT FROM '.' || v_zone THEN
      RAISE EXCEPTION 'project_domains: a subdomain host must be one lower-case DNS label under the tenant zone'
        USING ERRCODE = 'OV101';
    END IF;

    v_label := left(NEW.host, length(NEW.host) - length(v_zone) - 1);

    IF v_label !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$' THEN
      RAISE EXCEPTION 'project_domains: a subdomain host must be one lower-case DNS label under the tenant zone'
        USING ERRCODE = 'OV101';
    END IF;

    IF v_label = ANY (v_fixed_labels) OR v_label = ANY (COALESCE(v_reserved, '{}')) THEN
      RAISE EXCEPTION 'project_domains: the label "%" is reserved', v_label
        USING ERRCODE = 'OV102';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.verified_at := CASE WHEN NEW.kind = 'subdomain' THEN now() END;
  END IF;

  -- True when the row comes into NEW.project_id with this statement: an insert, or a move from another project.
  v_arrives := TG_OP = 'INSERT' OR NEW.project_id IS DISTINCT FROM OLD.project_id;

  IF TG_OP = 'UPDATE' AND OLD.is_primary THEN
    IF NOT v_arrives AND NOT NEW.is_primary THEN
      RAISE EXCEPTION 'project_domains: the primary host cannot be demoted; promote another host instead'
        USING ERRCODE = 'OV104';
    END IF;

    IF v_arrives AND EXISTS (
      SELECT 1 FROM public.project_domains d WHERE d.project_id = OLD.project_id AND d.host <> OLD.host
    ) THEN
      RAISE EXCEPTION 'project_domains: the primary host cannot leave its project while the project has other hosts'
        USING ERRCODE = 'OV104';
    END IF;
  END IF;

  IF v_arrives AND NOT EXISTS (
    SELECT 1 FROM public.project_domains d
    WHERE d.project_id = NEW.project_id AND (TG_OP = 'INSERT' OR d.host <> OLD.host)
  ) THEN
    NEW.is_primary := true;
  ELSIF NEW.is_primary AND (v_arrives OR NOT OLD.is_primary) THEN
    UPDATE public.project_domains d
    SET is_primary = false
    WHERE d.project_id = NEW.project_id
      AND d.is_primary
      AND (TG_OP = 'INSERT' OR d.host <> OLD.host);
  END IF;

  RETURN NEW;
END;
$$;

DROP FUNCTION private.project_domain_reserved_labels ();

CREATE OR REPLACE FUNCTION private.require_project_permission (
  p_function text,
  p_project_id uuid,
  p_permission public.grant_permission,
  p_on_account boolean DEFAULT false
) RETURNS void LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
DECLARE
  v_account_id uuid := private.project_account_id(p_project_id);
  v_allowed boolean;
BEGIN
  -- Only a global grant reaches a project id that names no project.
  IF v_account_id IS NULL THEN
    v_allowed := public.user_can('global', NULL, p_permission);
  ELSIF p_on_account THEN
    v_allowed := public.user_can('account', v_account_id, p_permission);
  ELSE
    v_allowed := public.user_can('project', p_project_id, p_permission);
  END IF;

  IF v_allowed IS NOT TRUE THEN
    RAISE EXCEPTION '%: the caller does not hold % on the project%',
      p_function, p_permission, CASE WHEN p_on_account THEN '''s account' ELSE '' END
      USING ERRCODE = '42501';
  END IF;

  IF v_account_id IS NULL THEN
    RAISE EXCEPTION '%: the project does not exist', p_function
      USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.require_project_permission (text, uuid, public.grant_permission, boolean)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION public.set_project_status (p_project_id uuid, p_status public.project_status) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_status IS NULL THEN
    RAISE EXCEPTION 'set_project_status: p_project_id and p_status must each be stated'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.require_project_permission('set_project_status', p_project_id, 'account.manage_projects', true);

  UPDATE public.projects SET status = p_status WHERE id = p_project_id;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.set_project_status (uuid, public.project_status)
FROM
  service_role;

REVOKE
EXECUTE ON FUNCTION public.create_project (uuid, text, text, text[], text)
FROM
  service_role;

CREATE OR REPLACE FUNCTION public.admin_project_host (p_project_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT public.project_primary_host(p_project_id)
  WHERE public.user_can('project', p_project_id, 'project.read_entities');
$$;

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

  PERFORM private.require_project_permission('admin_project_people', p_project_id, 'project.manage_editors');

  v_reads_entities := COALESCE(public.user_can('project', p_project_id, 'project.read_entities'), false);
  v_manages_admins := COALESCE(
    public.user_can('account', private.project_account_id(p_project_id), 'account.manage_admins'),
    false
  );

  WITH entities AS (
    SELECT 'candidate'::public.entity_type AS entity_type, c.id FROM public.candidates c WHERE c.project_id = p_project_id
    UNION ALL
    SELECT 'organization', o.id FROM public.organizations o WHERE o.project_id = p_project_id
    UNION ALL
    SELECT 'faction', f.id FROM public.factions f WHERE f.project_id = p_project_id
    UNION ALL
    SELECT 'alliance', a.id FROM public.alliances a WHERE a.project_id = p_project_id
  ),
  own AS (
    SELECT g.*
    FROM public.grants g
    WHERE g.scope = 'project' AND g.target_type IS NULL AND g.target_id = p_project_id
    UNION ALL
    SELECT g.*
    FROM entities e
    JOIN public.grants g
      ON g.scope = 'entity' AND g.role = 'editor' AND g.target_type = e.entity_type AND g.target_id = e.id
  ),
  listed AS (
    SELECT
      g.scope,
      g.role,
      g.created_at,
      g.id,
      jsonb_build_object(
        'grant_id', g.id,
        'user_id', g.user_id,
        'email', private.shown_email(u.email),
        'scope', g.scope,
        'role', g.role,
        'target_type', g.target_type,
        'target_id', g.target_id,
        'created_at', g.created_at
      ) AS item
    FROM own g
    LEFT JOIN auth.users u ON u.id = g.user_id
    WHERE p_scope IS NULL OR g.scope = p_scope
  )
  SELECT jsonb_build_object(
    'rows', (
      SELECT COALESCE(jsonb_agg(pg.item ORDER BY pg.scope, pg.role, pg.created_at, pg.id), '[]'::jsonb)
      FROM (
        SELECT l.*
        FROM listed l
        ORDER BY l.scope, l.role, l.created_at, l.id
        OFFSET v_offset
        LIMIT v_limit
      ) pg
    ),
    'total', (SELECT count(*) FROM listed)
  )
  INTO v_grants;

  WITH listed AS (
    SELECT
      i.created_at,
      i.id,
      jsonb_build_object(
        'id', i.id,
        'scope', i.scope,
        'role', i.role,
        'target_type', i.target_type,
        'target_id', i.target_id,
        'email', i.email,
        'expires_at', i.expires_at,
        'expired', i.expires_at IS NOT NULL AND i.expires_at <= now(),
        'created_at', i.created_at
      ) AS item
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
      SELECT COALESCE(jsonb_agg(pi.item ORDER BY pi.created_at, pi.id), '[]'::jsonb)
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

  IF v_grant.scope = 'entity' THEN
    PERFORM private.audit_record(p_project_id, v_grant.target_type, v_grant.target_id, 'editor.detach', '{}');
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

CREATE OR REPLACE FUNCTION public.set_project_features (p_project_id uuid, p_features text[]) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL THEN
    RAISE EXCEPTION 'set_project_features: p_project_id must be stated'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.require_project_permission('set_project_features', p_project_id, 'account.manage_projects', true);

  UPDATE public.projects SET features = p_features WHERE id = p_project_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.project_features (p_project_id uuid) RETURNS text[] LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL THEN
    RAISE EXCEPTION 'project_features: p_project_id must be stated'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.require_project_permission('project_features', p_project_id, 'project.read_entities');

  RETURN (
    SELECT COALESCE(p.features, (SELECT ds.default_features FROM private.deployment_settings ds))
    FROM public.projects p
    WHERE p.id = p_project_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.set_project_locales (
  p_project_id uuid,
  p_locales text[],
  p_default_locale text
) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_default_locale IS NULL THEN
    RAISE EXCEPTION 'set_project_locales: p_project_id and p_default_locale must be stated'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.require_project_permission('set_project_locales', p_project_id, 'project.edit_project_settings');

  UPDATE public.projects SET locales = p_locales, default_locale = p_default_locale WHERE id = p_project_id;
END;
$$;
