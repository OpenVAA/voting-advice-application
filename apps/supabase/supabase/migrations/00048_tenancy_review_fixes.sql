--------------------------------------------------------------------------------
-- Project audit, column grants, reserved labels, the authority of the project functions, the rate limits, the pending tasks, the support tickets and the bulk mail's names
--
-- WHAT IT ADDS. private.require_project_permission(), the one gate of the functions that act on a named project. private.access_throttle_take_swept(), one take of a rate limit followed by the sweep of its key form; private.access_caller_take_in(), the one body of the two per-caller limits; private.pending_tasks_page(), the one query of the two pending-task lists; private.platform_request(), the base URL and key header of a request the database sends; private.is_direct_project_admin(); private.is_mail_address(); and private.support_ticket_categories(), the closed category list; no API role executes any of the eight. public.effective_contestant_editing(), the contestant editing the database applies in a project, and public.get_public_app_branding(), the publisher name and logo a project stores; both are executable by anon and authenticated. Two CHECKs of public.support_tickets, which hold `status` to `resolved_at` and `notify_state` to the claim time. Two actions of the audit log's rows without an entity: `project.delete`, one row of the account when a project is deleted, and `project.open`, one row when `open_for_voters` changes.
--
-- WHAT IT CHANGES.
-- - public.record_project_audit() writes both, its trigger fires on DELETE and on an UPDATE of `open_for_voters` too, and a `project.locales` row names the default `default_locale` in `details`, as in `fields`.
-- - `authenticated` inserts only `id`, `account_id`, `name`, `default_locale` and `open_for_voters` of public.projects.
-- - public.validate_project_domain() holds the six labels reserved in every deployment itself, and private.project_domain_reserved_labels() is dropped; it also locks one host the project already has when another arrives, so that a delete of the primary host at the same moment cannot leave the project without one.
-- - public.set_project_status(), public.set_project_features(), public.set_project_locales(), public.project_features() and public.admin_project_people() ask that gate, with the refusals they had.
-- - public.project_features() asks `project.read_entities`, so an entity editor is refused, and answers no list of its own for a deployment without a settings row.
-- - public.admin_project_host() asks `project.read_entities` through public.user_can.
-- - public.admin_project_people() finds the entity grants from the project's entities and shows an address as private.shown_email does.
-- - public.admin_revoke_grant() also records `editor.detach` on the entity whose grant it revokes, and refuses a grant whose entity is gone as one that is not of the project.
-- - public.check_feedback_rate_limit(), public.file_support_ticket() and public.support_ticket_claim_notification() take and sweep their limits through private.access_throttle_take_swept(), with the keys, limits and windows they had.
-- - public.access_caller_take() and public.access_caller_take_central() answer through private.access_caller_take_in(), as before.
-- - private.email_link_slot_key() answers the `link-central:` key for a null project, where it answered null; public.admin_recovery_link_request() and public.admin_recovery_link_release() take and give back their slots through the shared helpers, under the same keys and limits.
-- - public.admin_pending_tasks() and public.admin_pending_tasks_across() read their page from private.pending_tasks_page(), with the same replies.
-- - public.support_tickets: the column `notified_at` is `notify_claimed_at`, in the queue's rows too, and the trigger that moves `updated_at` is `set_updated_at`.
-- - public.file_support_ticket() takes its reference from private.generate_invitation_code() and waits, on an advisory lock, for an earlier filing of the same client token.
-- - private.purge_support_tickets() erases the resolution note too, also a note added to a ticket already purged, and the index idx_support_tickets_purge covers such a ticket.
-- - public.admin_resolve_support_tickets() keeps the resolution time and resolver of a ticket already closed, answers `not-found` where it answered `missing`, and records `support.update` where it recorded `support.resolve`; the stored audit rows are renamed with it.
-- - public.delete_storage_object() and private.support_notify_enqueue() build their request through private.platform_request(); private.project_contact_recipients(), public.end_admin_contact_opt_in() and public.admin_support_tickets() ask private.is_direct_project_admin(); public.project_admin_contact() and public.file_support_ticket() ask private.is_mail_address(); public.file_support_ticket(), public.admin_support_tickets() and public.admin_support_tickets_across() read private.support_ticket_categories(); each with the answers it had.
-- - public.resolve_email_variables() picks the recipient's entity among those of the project asked for, and answers the organization, constituency and election names by locale, in the locales the project offers, where it answered one text chosen with a fallback; a key is present whenever the recipient has the row it names. Its signature and grants stay.
-- - public.jsonb_recursive_merge() answers an empty object for two empty objects, nested ones included, where it answered null.
-- - The service role loses EXECUTE on public.set_project_status() and public.create_project().
--
-- WHAT IT LEAVES. Every other audit row already written; every policy and the UPDATE column grant of public.projects; which labels are reserved; every other function and trigger.
--------------------------------------------------------------------------------
ALTER TABLE public.admin_audit_log
DROP CONSTRAINT admin_audit_log_scope_action_check;

UPDATE public.admin_audit_log
SET
  action = 'support.update'
WHERE
  action = 'support.resolve';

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
    'support.update',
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
  v_first boolean := false;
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

  -- The lock makes a delete of that host wait for this transaction, and this statement wait for a delete already in flight, so a project never loses its last other host while this one arrives as not primary.
  IF v_arrives THEN
    PERFORM 1
    FROM public.project_domains d
    WHERE d.project_id = NEW.project_id AND (TG_OP = 'INSERT' OR d.host <> OLD.host)
    LIMIT 1
    FOR KEY SHARE;

    v_first := NOT FOUND;
  END IF;

  IF v_first THEN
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

  -- IS NOT TRUE, because the condition is NULL for a grant that does not exist and for one whose entity is gone.
  IF (
    (v_grant.scope = 'project' AND v_grant.target_id = p_project_id)
    OR (v_grant.scope = 'entity' AND private.entity_project_id(v_grant.target_type, v_grant.target_id) = p_project_id)
  ) IS NOT TRUE THEN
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

CREATE OR REPLACE FUNCTION private.access_throttle_take_swept (
  p_prefix text,
  p_key text,
  p_max integer,
  p_window interval
) RETURNS boolean LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_key text := p_prefix || p_key;
  v_admitted boolean;
BEGIN
  v_admitted := private.access_throttle_take(v_key, p_max, p_window);
  PERFORM private.access_throttle_sweep(p_prefix, v_key, p_window);
  RETURN v_admitted;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.access_throttle_take_swept (text, text, integer, interval)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION public.check_feedback_rate_limit () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  p_client_ip         text;
  p_behind_cloudflare boolean;
BEGIN
  -- A missing settings row reads as false, so cf-connecting-ip is then not trusted.
  p_behind_cloudflare := COALESCE((SELECT behind_cloudflare FROM private.deployment_settings), false);
  p_client_ip := private.feedback_client_ip(current_setting('request.headers', true)::json, p_behind_cloudflare);

  IF NOT private.access_throttle_take_swept('feedback:', p_client_ip, 5, interval '5 minutes') THEN
    RAISE EXCEPTION 'Rate limit exceeded. Please try again later.'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.email_link_slot_key (p_project_id uuid, p_email text) RETURNS text LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT COALESCE('link:' || p_project_id::text, 'link-central') || ':' || private.email_hash(p_email);
$$;

CREATE OR REPLACE FUNCTION private.access_caller_take_in (p_key_scope text, p_address text) RETURNS integer LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_window constant interval := interval '10 minutes';
  v_trusted boolean;
  v_max integer;
  v_caller text;
  v_start timestamptz;
BEGIN
  SELECT s.behind_cloudflare, s.access_caller_max INTO v_trusted, v_max FROM private.deployment_settings s;

  -- A missing settings row reads as false, so the address is then not trusted.
  IF NOT COALESCE(v_trusted, false) THEN
    RETURN 0;
  END IF;

  v_caller := private.client_address_bucket(p_address);
  IF v_caller IS NULL THEN
    RETURN 0;
  END IF;

  IF private.access_throttle_take_swept('caller:', p_key_scope || ':' || v_caller, v_max, v_window) THEN
    RETURN 0;
  END IF;

  SELECT t.window_start INTO v_start
  FROM private.access_throttle t
  WHERE t.key = 'caller:' || p_key_scope || ':' || v_caller;
  RETURN GREATEST(1, ceil(extract(epoch FROM (v_start + v_window - now())))::integer);
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.access_caller_take_in (text, text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION public.access_caller_take (p_project_id uuid, p_address text) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.projects p WHERE p.id = p_project_id) THEN
    RETURN 0;
  END IF;

  RETURN private.access_caller_take_in(p_project_id::text, p_address);
END;
$$;

CREATE OR REPLACE FUNCTION public.access_caller_take_central (p_address text) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  RETURN private.access_caller_take_in('central', p_address);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_recovery_link_request (p_email text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text := NULLIF(lower(btrim(p_email)), '');
  v_mail text;
BEGIN
  IF v_email IS NULL THEN
    RETURN NULL;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id IN (SELECT private.account_ids_with_email(v_email))
      AND u.email_confirmed_at IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.grants g
        WHERE g.user_id = u.id
          AND (
            (g.scope IN ('global', 'account') AND g.role = 'admin')
            OR (
              g.scope = 'project'
              AND g.role IN ('admin', 'editor')
              AND EXISTS (
                SELECT 1
                FROM public.projects p
                WHERE p.id = g.target_id
                  AND p.status <> 'archived'
              )
            )
          )
      )
  ) THEN
    v_mail := 'recovery';
  ELSIF EXISTS (
    SELECT 1
    FROM public.invitations i
    JOIN public.projects p ON p.id = i.project_id
    WHERE i.scope = 'project'
      AND i.email = v_email
      AND p.status <> 'archived'
      AND private.invitation_is_open(i)
  ) THEN
    v_mail := 'sign-in';
  ELSE
    RETURN NULL;
  END IF;

  IF NOT private.email_link_slots_take(NULL::uuid, v_email) THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object('email', v_email, 'mail', v_mail);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_recovery_link_release (p_email text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text := NULLIF(lower(btrim(p_email)), '');
BEGIN
  IF v_email IS NULL THEN
    RETURN;
  END IF;

  DELETE FROM private.access_throttle t
  WHERE t.key = private.email_link_slot_key(NULL::uuid, v_email);
END;
$$;

CREATE OR REPLACE FUNCTION private.pending_tasks_page (
  p_project_ids uuid[],
  p_kind text,
  p_election_id uuid,
  p_search text,
  p_offset integer,
  p_limit integer
) RETURNS jsonb LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 50);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_search text := NULLIF(lower(btrim(p_search)), '');
  v_result jsonb;
BEGIN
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
    WHERE n.project_id = ANY (p_project_ids)
      AND (p_election_id IS NULL OR n.election_id = p_election_id)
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
    WHERE r.project_id = ANY (p_project_ids)
      AND r.kind = 'name'
      AND r.status = 'pending'
      AND (c.id IS NOT NULL OR o.id IS NOT NULL)
      AND (
        p_election_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.nominations n
          WHERE n.project_id = r.project_id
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
        jsonb_build_object(
          'project_id', page.project_id,
          'task', jsonb_build_object('kind', page.kind, 'id', page.id, 'sort_at', page.sort_at) || page.body)
        ORDER BY page.sort_at, page.kind, page.id)
      FROM page
    ), '[]'::jsonb),
    'total', (SELECT count(*) FROM matched)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.pending_tasks_page (uuid[], text, uuid, text, integer, integer)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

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
  v_page jsonb;
BEGIN
  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RETURN NULL;
  END IF;

  IF p_kind IS NOT NULL AND p_kind NOT IN ('requested-party', 'requested-alliance', 'provisional', 'unconfirmed', 'name-change') THEN
    RAISE EXCEPTION 'admin_pending_tasks: unknown kind'
      USING ERRCODE = '22023';
  END IF;

  v_page := private.pending_tasks_page(ARRAY[p_project_id], p_kind, p_election_id, p_search, p_offset, p_limit);

  RETURN jsonb_build_object(
    'rows', COALESCE((
      SELECT jsonb_agg(r.value -> 'task' ORDER BY r.position)
      FROM jsonb_array_elements(v_page -> 'rows') WITH ORDINALITY AS r (value, position)
    ), '[]'::jsonb),
    'total', v_page -> 'total',
    'may_resolve_nominations', COALESCE(public.user_can('project', p_project_id, 'nomination.confirm'), false),
    'may_resolve_names', COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false),
    'default_locale', public.project_default_locale(p_project_id),
    'elections', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', el.id, 'name', el.name) ORDER BY el.sort_order NULLS LAST, el.id)
      FROM public.elections el
      WHERE el.project_id = p_project_id
    ), '[]'::jsonb)
  );
END;
$$;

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
  v_projects uuid[];
  v_page jsonb;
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

  v_page := private.pending_tasks_page(v_projects, p_kind, NULL::uuid, p_search, p_offset, p_limit);

  RETURN jsonb_build_object(
    'rows', v_page -> 'rows',
    'total', v_page -> 'total',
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
  );
END;
$$;

ALTER TABLE public.support_tickets
RENAME COLUMN notified_at TO notify_claimed_at;

ALTER TABLE public.support_tickets
ADD CONSTRAINT support_tickets_resolved_check CHECK ((status = 'open') = (resolved_at IS NULL)),
ADD CONSTRAINT support_tickets_notify_check CHECK (
  (notify_claimed_at IS NOT NULL) = COALESCE(notify_state IN ('sending', 'sent'), false)
);

ALTER TRIGGER update_support_tickets_updated_at ON public.support_tickets
RENAME TO set_updated_at;

DROP INDEX public.idx_support_tickets_purge;

CREATE INDEX idx_support_tickets_purge ON public.support_tickets (resolved_at)
WHERE
  (
    purged_at IS NULL
    OR resolution_note IS NOT NULL
  )
  AND status <> 'open';

CREATE OR REPLACE FUNCTION private.platform_request (OUT base_url text, OUT headers jsonb) LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
DECLARE
  v_secret_key text;
BEGIN
  SELECT c.value INTO base_url FROM public.storage_config c WHERE c.key = 'supabase_url';
  SELECT c.value INTO v_secret_key FROM public.storage_config c WHERE c.key = 'secret_key';

  IF base_url IS NULL OR v_secret_key IS NULL THEN
    base_url := NULL;
    RETURN;
  END IF;

  headers := CASE
    WHEN left(v_secret_key, 3) = 'sb_' THEN jsonb_build_object('apikey', v_secret_key)
    ELSE jsonb_build_object('Authorization', 'Bearer ' || v_secret_key)
  END;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.platform_request ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION public.delete_storage_object (p_bucket text, p_file_path text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_base_url text;
  v_headers jsonb;
BEGIN
  -- The whitelist runs before anything reads the config or builds a URL.
  IF p_bucket IS NULL
    OR p_bucket NOT IN ('public-assets', 'private-assets')
    OR p_file_path IS NULL
    OR p_file_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(alliances|candidates|constituencies|constituency_groups|elections|factions|nominations|organizations|question_categories|questions)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp|gif|avif)$'
  THEN
    RAISE WARNING 'Storage cleanup refused a path outside the upload convention: bucket %, path %', p_bucket, p_file_path;
    RETURN;
  END IF;

  SELECT r.base_url, r.headers INTO v_base_url, v_headers FROM private.platform_request() r;

  IF v_base_url IS NULL THEN
    RAISE WARNING 'Storage cleanup skipped: missing supabase_url or secret_key in storage_config';
    RETURN;
  END IF;

  PERFORM net.http_delete(
    url := v_base_url || '/storage/v1/object/' || p_bucket || '/' || p_file_path,
    headers := v_headers
  );
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Storage cleanup failed for %/%: %', p_bucket, p_file_path, SQLERRM;
END;
$$;

CREATE OR REPLACE FUNCTION private.is_direct_project_admin (p_user_id uuid, p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.grants g
    WHERE g.user_id = p_user_id
      AND g.scope = 'project'
      AND g.role = 'admin'
      AND g.target_id = p_project_id
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.is_direct_project_admin (uuid, uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION private.project_contact_recipients (p_project_id uuid) RETURNS text[] LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(array_agg(btrim(u.email) ORDER BY o.opted_in_at, o.user_id), '{}'::text[])
  FROM private.admin_contact_opt_ins o
  JOIN auth.users u ON u.id = o.user_id
  WHERE o.project_id = p_project_id
    AND u.email_confirmed_at IS NOT NULL
    AND btrim(COALESCE(u.email, '')) <> ''
    AND NOT private.is_placeholder_email(u.email)
    AND private.is_direct_project_admin(o.user_id, o.project_id);
$$;

CREATE OR REPLACE FUNCTION private.is_mail_address (p_value text) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT char_length(p_value) <= 254
    AND p_value ~ '^([A-Za-z0-9_''+-]+\.)*[A-Za-z0-9_''+-]*[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$';
$$;

REVOKE
EXECUTE ON FUNCTION private.is_mail_address (text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION public.project_admin_contact (p_project_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object('email', s.settings #>> '{admin,email}')
  FROM public.app_settings s
  WHERE s.project_id = p_project_id
    AND jsonb_typeof(s.settings #> '{admin,email}') = 'string'
    AND private.is_mail_address(s.settings #>> '{admin,email}');
$$;

CREATE OR REPLACE FUNCTION public.end_admin_contact_opt_in () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF OLD.scope = 'project' AND OLD.role = 'admin' AND NOT private.is_direct_project_admin(OLD.user_id, OLD.target_id) THEN
    DELETE FROM private.admin_contact_opt_ins o
    WHERE o.project_id = OLD.target_id
      AND o.user_id = OLD.user_id;
  END IF;

  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION private.support_ticket_categories () RETURNS text[] LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT ARRAY['sign-in', 'registration', 'profile', 'nominations', 'results', 'technical-error', 'accessibility', 'other']; -- parity: support-categories
$$;

REVOKE
EXECUTE ON FUNCTION private.support_ticket_categories ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION private.purge_support_tickets () RETURNS integer LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE public.support_tickets t
  SET message = NULL,
      reply_email = NULL,
      user_agent = NULL,
      reporter_user_id = NULL,
      entity_type = NULL,
      entity_id = NULL,
      context = '{}'::jsonb,
      resolution_note = NULL,
      purged_at = COALESCE(t.purged_at, now())
  WHERE t.status IN ('resolved', 'spam')
    AND t.resolved_at < now() - interval '180 days'
    AND (t.purged_at IS NULL OR t.resolution_note IS NOT NULL);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.file_support_ticket (
  p_project_id uuid,
  p_client_token uuid,
  p_category text,
  p_message text,
  p_reply_email text,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_user_agent text,
  p_context jsonb,
  p_trap text,
  p_fill_ms integer
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_context_keys constant text[] := ARRAY['app', 'route_id', 'locale', 'build', 'app_version', 'viewport', 'client_time', 'election_ids', 'constituency_ids', 'error_status', 'failure', 'client_errors', 'signed_in', 'has_password']; -- parity: support-context-keys
  v_failures constant text[] := ARRAY['read-failure', 'identity-provider', 'email-sent', 'sign-in', 'password-reset']; -- parity: support-failures
  v_uuid_rule constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
  v_message text;
  v_reply text;
  v_context jsonb := COALESCE(p_context, '{}'::jsonb);
  v_status integer;
  v_reference text;
  v_bucket text;
  v_uid uuid := auth.uid();
  v_entity_kept boolean := false;
  v_verified boolean := false;
  v_stored text;
BEGIN
  -- 1. Shape.
  IF p_client_token IS NULL THEN
    RAISE EXCEPTION 'A client token is required' USING ERRCODE = '22023';
  END IF;

  IF p_category IS NULL OR NOT (p_category = ANY (private.support_ticket_categories())) THEN
    RAISE EXCEPTION 'Unknown support ticket category' USING ERRCODE = '22023';
  END IF;

  v_message := regexp_replace(COALESCE(p_message, ''), '[\x01-\x08\x0b-\x1f\x7f]', '', 'g');
  v_message := regexp_replace(v_message, '^\s+|\s+$', '', 'g');
  IF char_length(v_message) NOT BETWEEN 1 AND 4000 THEN
    RAISE EXCEPTION 'The message must be 1 to 4000 characters' USING ERRCODE = '22023';
  END IF;

  v_reply := NULLIF(btrim(COALESCE(p_reply_email, '')), '');
  IF v_reply IS NOT NULL AND NOT private.is_mail_address(v_reply) THEN
    RAISE EXCEPTION 'The reply address is not an address' USING ERRCODE = '22023';
  END IF;

  IF p_user_agent IS NOT NULL AND char_length(p_user_agent) > 512 THEN
    RAISE EXCEPTION 'The user agent is too long' USING ERRCODE = '22023';
  END IF;

  IF (p_entity_type IS NULL) <> (p_entity_id IS NULL) THEN
    RAISE EXCEPTION 'An entity needs both its type and its id' USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(v_context) <> 'object' OR octet_length(v_context::text) > 4096 THEN
    RAISE EXCEPTION 'The context must be an object of at most 4096 bytes' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM jsonb_object_keys(v_context) AS k (key) WHERE NOT (k.key = ANY (v_context_keys))) THEN
    RAISE EXCEPTION 'The context holds a key outside the closed list' USING ERRCODE = '22023';
  END IF;

  IF v_context ? 'app' AND (
    jsonb_typeof(v_context -> 'app') <> 'string'
    OR NOT ((v_context ->> 'app') = ANY (ARRAY['voter', 'contestant', 'admin']))
  ) THEN
    RAISE EXCEPTION 'Unknown app in the context' USING ERRCODE = '22023';
  END IF;

  IF v_context ? 'error_status' THEN
    IF jsonb_typeof(v_context -> 'error_status') <> 'number' OR (v_context ->> 'error_status') !~ '^[0-9]{3}$' THEN
      RAISE EXCEPTION 'The error status must be an integer from 400 to 599' USING ERRCODE = '22023';
    END IF;
    v_status := (v_context ->> 'error_status')::integer;
    IF v_status NOT BETWEEN 400 AND 599 THEN
      RAISE EXCEPTION 'The error status must be an integer from 400 to 599' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(ARRAY['election_ids', 'constituency_ids']) AS f (key)
    WHERE v_context ? f.key
      AND (
        jsonb_typeof(v_context -> f.key) <> 'array'
        OR jsonb_array_length(v_context -> f.key) > 5
        OR EXISTS (
          SELECT 1
          FROM jsonb_array_elements(v_context -> f.key) AS e (value)
          WHERE jsonb_typeof(e.value) <> 'string' OR (e.value #>> '{}') !~ v_uuid_rule
        )
      )
  ) THEN
    RAISE EXCEPTION 'Election and constituency ids must be at most five uuids' USING ERRCODE = '22023';
  END IF;

  IF v_context ? 'client_errors' AND (
    jsonb_typeof(v_context -> 'client_errors') <> 'array'
    OR jsonb_array_length(v_context -> 'client_errors') > 5
    OR EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_context -> 'client_errors') AS e (value) WHERE jsonb_typeof(e.value) <> 'object'
    )
  ) THEN
    RAISE EXCEPTION 'Client errors must be at most five objects' USING ERRCODE = '22023';
  END IF;

  IF v_context ? 'failure' AND (
    jsonb_typeof(v_context -> 'failure') <> 'string'
    OR NOT ((v_context ->> 'failure') = ANY (v_failures))
  ) THEN
    RAISE EXCEPTION 'Unknown failure in the context' USING ERRCODE = '22023';
  END IF;

  -- 2. Project.
  IF p_project_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.projects p WHERE p.id = p_project_id AND p.status <> 'archived'
  ) THEN
    RAISE EXCEPTION 'The project takes no support tickets' USING ERRCODE = 'OV105';
  END IF;

  -- Eight random Crockford base32 symbols, the first eight of a fresh invitation code; a clash inside the project is refused by support_tickets_reference_unique. A bot is answered with one too.
  v_reference := translate(left(private.generate_invitation_code(), 9), '-', '');

  -- 3. Bots: answered as a success would be.
  IF COALESCE(p_trap, '') <> '' OR COALESCE(p_fill_ms, 0) < 3000 THEN
    RETURN jsonb_build_object('reference', v_reference);
  END IF;

  -- 4. A retried filing of one draft; the lock makes it wait for a first filing still in flight.
  PERFORM pg_advisory_xact_lock(hashtext('support-token:' || p_project_id::text || ':' || p_client_token::text));
  SELECT t.reference INTO v_stored
  FROM public.support_tickets t
  WHERE t.project_id = p_project_id AND t.client_token = p_client_token;
  IF FOUND THEN
    RETURN jsonb_build_object('reference', v_stored);
  END IF;

  -- 5. The limits.
  v_bucket := private.feedback_client_ip(
    NULLIF(current_setting('request.headers', true), '')::json,
    COALESCE((SELECT s.behind_cloudflare FROM private.deployment_settings s), false)
  );
  IF NOT private.access_throttle_take_swept('support:', p_project_id::text || ':' || v_bucket, 3, interval '10 minutes') THEN
    RAISE EXCEPTION 'Too many support tickets. Please try again later.' USING ERRCODE = 'OV107';
  END IF;

  IF NOT private.access_throttle_take_swept('support-project:', p_project_id::text, 30, interval '1 hour') THEN
    RAISE EXCEPTION 'Too many support tickets. Please try again later.' USING ERRCODE = 'OV107';
  END IF;

  -- 6. The retention purge.
  PERFORM private.purge_support_tickets();

  -- 7. The insert.
  IF p_entity_id IS NOT NULL THEN
    v_entity_kept := p_entity_id IN (SELECT private.caller_entity_ids(p_project_id, p_entity_type));
  END IF;

  IF v_uid IS NOT NULL AND v_reply IS NOT NULL THEN
    v_verified := EXISTS (
      SELECT 1
      FROM auth.users u
      WHERE u.id = v_uid
        AND u.email_confirmed_at IS NOT NULL
        AND lower(btrim(u.email)) = lower(v_reply)
    );
  END IF;

  INSERT INTO public.support_tickets (
    project_id,
    reference,
    client_token,
    category,
    message,
    reply_email,
    reply_verified,
    reporter_user_id,
    entity_type,
    entity_id,
    user_agent,
    context
  )
  VALUES (
    p_project_id,
    v_reference,
    p_client_token,
    p_category,
    v_message,
    v_reply,
    v_verified,
    v_uid,
    CASE WHEN v_entity_kept THEN p_entity_type END,
    CASE WHEN v_entity_kept THEN p_entity_id END,
    p_user_agent,
    v_context
  );

  RETURN jsonb_build_object('reference', v_reference);
END;
$$;

CREATE OR REPLACE FUNCTION private.support_ticket_row (t public.support_tickets) RETURNS jsonb LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT jsonb_build_object(
    'id', t.id,
    'reference', t.reference,
    'version', to_jsonb(t.updated_at),
    'created_at', t.created_at,
    'status', t.status,
    'category', t.category,
    'message', t.message,
    'reply_email', t.reply_email,
    'reply_verified', t.reply_verified,
    'reporter_signed_in', t.reporter_user_id IS NOT NULL,
    'entity', CASE
      WHEN t.entity_type IS NULL THEN NULL
      ELSE jsonb_build_object(
        'type', t.entity_type,
        'id', t.entity_id,
        'name', CASE t.entity_type
          WHEN 'candidate' THEN (SELECT to_jsonb(concat_ws(' ', c.first_name, c.last_name)) FROM public.candidates c WHERE c.id = t.entity_id)
          WHEN 'organization' THEN (SELECT o.name FROM public.organizations o WHERE o.id = t.entity_id)
          WHEN 'faction' THEN (SELECT f.name FROM public.factions f WHERE f.id = t.entity_id)
          WHEN 'alliance' THEN (SELECT a.name FROM public.alliances a WHERE a.id = t.entity_id)
        END)
    END,
    'context', t.context,
    'user_agent', t.user_agent,
    'notify_claimed_at', t.notify_claimed_at,
    'notify_state', t.notify_state,
    'resolved_at', t.resolved_at,
    'resolution_note', t.resolution_note,
    'purged', t.purged_at IS NOT NULL);
$$;

CREATE OR REPLACE FUNCTION public.admin_support_tickets (
  p_project_id uuid,
  p_status text,
  p_category text,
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
  v_uid uuid := auth.uid();
BEGIN
  IF p_status IS NOT NULL AND p_status NOT IN ('open', 'resolved', 'spam') THEN
    RAISE EXCEPTION 'admin_support_tickets: unknown status' USING ERRCODE = '22023';
  END IF;

  IF p_category IS NOT NULL AND NOT (p_category = ANY (private.support_ticket_categories())) THEN
    RAISE EXCEPTION 'admin_support_tickets: unknown category' USING ERRCODE = '22023';
  END IF;

  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'feedback.read'), false) THEN
    RAISE EXCEPTION 'admin_support_tickets: not permitted' USING ERRCODE = '42501';
  END IF;

  RETURN (
    WITH matched AS (
      SELECT t
      FROM public.support_tickets t
      WHERE t.project_id = p_project_id
        AND (p_status IS NULL OR t.status = p_status)
        AND (p_category IS NULL OR t.category = p_category)
        AND (v_search IS NULL OR strpos(lower(concat_ws(E'\n', t.reference, t.id::text, t.category, t.message, t.reply_email)), v_search) > 0)
    ), page AS (
      SELECT matched.t
      FROM matched
      ORDER BY (matched.t).created_at, (matched.t).id
      LIMIT v_limit OFFSET v_offset
    )
    SELECT jsonb_build_object(
      'rows', COALESCE((
        SELECT jsonb_agg(private.support_ticket_row(page.t) ORDER BY (page.t).created_at, (page.t).id)
        FROM page
      ), '[]'::jsonb),
      'total', (SELECT count(*) FROM matched),
      'may_resolve', COALESCE(public.user_can('project', p_project_id, 'feedback.manage'), false),
      'opted_in', EXISTS (
        SELECT 1 FROM private.admin_contact_opt_ins o WHERE o.project_id = p_project_id AND o.user_id = v_uid
      ),
      'may_opt_in', private.is_direct_project_admin(v_uid, p_project_id),
      'default_locale', public.project_default_locale(p_project_id))
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_support_tickets_across (
  p_project_ids uuid[],
  p_status text,
  p_category text,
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
BEGIN
  IF p_status IS NOT NULL AND p_status NOT IN ('open', 'resolved', 'spam') THEN
    RAISE EXCEPTION 'admin_support_tickets_across: unknown status' USING ERRCODE = '22023';
  END IF;

  IF p_category IS NOT NULL AND NOT (p_category = ANY (private.support_ticket_categories())) THEN
    RAISE EXCEPTION 'admin_support_tickets_across: unknown category' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(array_agg(p.id ORDER BY p.id), '{}')
  INTO v_projects
  FROM public.projects p
  WHERE (p_project_ids IS NULL OR p.id = ANY (p_project_ids))
    AND COALESCE(public.user_can('project', p.id, 'feedback.read'), false);

  IF cardinality(v_projects) = 0 THEN
    RETURN jsonb_build_object('rows', '[]'::jsonb, 'total', 0, 'projects', '[]'::jsonb);
  END IF;

  RETURN (
    WITH matched AS (
      SELECT t
      FROM public.support_tickets t
      WHERE t.project_id = ANY (v_projects)
        AND (p_status IS NULL OR t.status = p_status)
        AND (p_category IS NULL OR t.category = p_category)
        AND (v_search IS NULL OR strpos(lower(concat_ws(E'\n', t.reference, t.id::text, t.category, t.message, t.reply_email)), v_search) > 0)
    ), page AS (
      SELECT matched.t
      FROM matched
      ORDER BY (matched.t).created_at, (matched.t).id
      LIMIT v_limit OFFSET v_offset
    )
    SELECT jsonb_build_object(
      'rows', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object('project_id', (page.t).project_id, 'ticket', private.support_ticket_row(page.t))
          ORDER BY (page.t).created_at, (page.t).id)
        FROM page
      ), '[]'::jsonb),
      'total', (SELECT count(*) FROM matched),
      'projects', (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', p.id,
            'name', p.name,
            'default_locale', public.project_default_locale(p.id),
            'may_resolve', COALESCE(public.user_can('project', p.id, 'feedback.manage'), false))
          ORDER BY p.name, p.id)
        FROM public.projects p
        WHERE p.id = ANY (v_projects)
      ))
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_resolve_support_tickets (
  p_project_id uuid,
  p_items jsonb,
  p_status text,
  p_note text
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_item jsonb;
  v_id uuid;
  v_ticket public.support_tickets;
  v_resolved_at timestamptz;
  v_resolved_by uuid;
  v_note text;
  v_fields text[];
  v_out jsonb := '[]'::jsonb;
BEGIN
  IF p_status IS NULL OR p_status NOT IN ('open', 'resolved', 'spam') THEN
    RAISE EXCEPTION 'admin_resolve_support_tickets: unknown status' USING ERRCODE = '22023';
  END IF;

  IF p_note IS NOT NULL AND char_length(p_note) > 2000 THEN
    RAISE EXCEPTION 'admin_resolve_support_tickets: the note is at most 2000 characters' USING ERRCODE = '22023';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'admin_resolve_support_tickets: 1 to 50 items' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_items) AS e (value)
    WHERE jsonb_typeof(e.value) <> 'object'
      OR jsonb_typeof(e.value -> 'id') IS DISTINCT FROM 'string'
      OR (e.value ->> 'id') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      OR NOT (e.value ? 'version')
  ) THEN
    RAISE EXCEPTION 'admin_resolve_support_tickets: each item is an id and a version' USING ERRCODE = '22023';
  END IF;

  IF p_project_id IS NULL OR NOT COALESCE(public.user_can('project', p_project_id, 'feedback.manage'), false) THEN
    RAISE EXCEPTION 'admin_resolve_support_tickets: not permitted' USING ERRCODE = '42501';
  END IF;

  FOR v_item IN SELECT e.value FROM jsonb_array_elements(p_items) AS e (value) LOOP
    v_id := (v_item ->> 'id')::uuid;

    SELECT * INTO v_ticket
    FROM public.support_tickets t
    WHERE t.id = v_id AND t.project_id = p_project_id
    FOR UPDATE;

    IF NOT FOUND THEN
      v_out := v_out || jsonb_build_array(jsonb_build_object('id', v_id, 'outcome', 'not-found'));
      CONTINUE;
    END IF;

    IF to_jsonb(v_ticket.updated_at) IS DISTINCT FROM v_item -> 'version' THEN
      v_out := v_out || jsonb_build_array(jsonb_build_object('id', v_id, 'outcome', 'changed'));
      CONTINUE;
    END IF;

    IF p_status = 'open' THEN
      v_resolved_at := NULL;
      v_resolved_by := NULL;
    ELSIF v_ticket.status = 'open' THEN
      v_resolved_at := now();
      v_resolved_by := v_uid;
    ELSE
      v_resolved_at := v_ticket.resolved_at;
      v_resolved_by := v_ticket.resolved_by;
    END IF;

    v_note := COALESCE(p_note, v_ticket.resolution_note);
    v_fields := ARRAY[]::text[];
    IF v_ticket.status IS DISTINCT FROM p_status THEN
      v_fields := v_fields || 'status'::text;
    END IF;
    IF v_ticket.resolved_at IS DISTINCT FROM v_resolved_at THEN
      v_fields := v_fields || 'resolved_at'::text;
    END IF;
    IF v_ticket.resolved_by IS DISTINCT FROM v_resolved_by THEN
      v_fields := v_fields || 'resolved_by'::text;
    END IF;
    IF v_ticket.resolution_note IS DISTINCT FROM v_note THEN
      v_fields := v_fields || 'resolution_note'::text;
    END IF;

    IF cardinality(v_fields) > 0 THEN
      UPDATE public.support_tickets t
      SET status = p_status,
          resolved_at = v_resolved_at,
          resolved_by = v_resolved_by,
          resolution_note = v_note
      WHERE t.id = v_id;

      PERFORM private.audit_append(
        v_uid,
        p_project_id,
        NULL,
        'support.update',
        v_fields,
        jsonb_build_object('ticket_id', v_id, 'status', p_status),
        NULL
      );
    END IF;

    v_out := v_out || jsonb_build_array(jsonb_build_object('id', v_id, 'outcome', 'done'));
  END LOOP;

  RETURN v_out;
END;
$$;

CREATE OR REPLACE FUNCTION private.support_notify_enqueue (p_ticket_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_base_url text;
  v_headers jsonb;
BEGIN
  SELECT r.base_url, r.headers INTO v_base_url, v_headers FROM private.platform_request() r;

  IF v_base_url IS NULL THEN
    RAISE WARNING 'Support notification skipped: missing supabase_url or secret_key in storage_config';
    RETURN;
  END IF;

  PERFORM net.http_post(
    url := v_base_url || '/functions/v1/support-notify',
    body := jsonb_build_object('ticket_id', p_ticket_id),
    headers := jsonb_build_object('Content-Type', 'application/json') || v_headers,
    timeout_milliseconds := 60000
  );
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Support notification request failed for ticket %: %', p_ticket_id, SQLERRM;
END;
$$;

CREATE OR REPLACE FUNCTION public.support_ticket_claim_notification (p_ticket_id uuid) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_ticket public.support_tickets;
  v_recipients text[];
  v_waiting integer;
BEGIN
  SELECT * INTO v_ticket
  FROM public.support_tickets t
  WHERE t.id = p_ticket_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('state', 'done');
  END IF;

  IF v_ticket.status <> 'open'
    OR (
      v_ticket.notify_claimed_at IS NOT NULL
      AND NOT (v_ticket.notify_state = 'sending' AND v_ticket.notify_claimed_at <= now() - interval '10 minutes')
    )
  THEN
    RETURN jsonb_build_object('state', 'done', 'project_id', v_ticket.project_id);
  END IF;

  SELECT COALESCE(array_agg(d.address ORDER BY d.position), '{}'::text[])
  INTO v_recipients
  FROM (
    SELECT DISTINCT ON (lower(a.address)) a.address, a.position
    FROM unnest(
      private.project_contact_recipients(v_ticket.project_id)
        || ARRAY[public.project_admin_contact(v_ticket.project_id) ->> 'email']
    ) WITH ORDINALITY AS a (address, position)
    WHERE btrim(COALESCE(a.address, '')) <> ''
    ORDER BY lower(a.address), a.position
  ) d;

  IF cardinality(v_recipients) = 0 THEN
    UPDATE public.support_tickets t
    SET notify_claimed_at = NULL,
        notify_state = 'no-recipient'
    WHERE t.id = p_ticket_id;
    RETURN jsonb_build_object('state', 'no-recipient', 'project_id', v_ticket.project_id);
  END IF;

  IF NOT private.access_throttle_take_swept('support-mail:', v_ticket.project_id::text, 10, interval '1 hour') THEN
    UPDATE public.support_tickets t
    SET notify_claimed_at = NULL,
        notify_state = 'deferred'
    WHERE t.id = p_ticket_id;
    RETURN jsonb_build_object('state', 'deferred', 'project_id', v_ticket.project_id);
  END IF;

  SELECT count(*)::integer
  INTO v_waiting
  FROM public.support_tickets t
  WHERE t.project_id = v_ticket.project_id
    AND t.id <> v_ticket.id
    AND t.status = 'open'
    AND t.notify_claimed_at IS NULL
    AND t.created_at < v_ticket.created_at;

  UPDATE public.support_tickets t
  SET notify_claimed_at = now(),
      notify_state = 'sending'
  WHERE t.id = p_ticket_id;

  RETURN jsonb_build_object(
    'state', 'send',
    'project_id', v_ticket.project_id,
    'recipients', to_jsonb(v_recipients),
    'waiting', v_waiting,
    'ticket', jsonb_build_object(
      'id', v_ticket.id,
      'reference', v_ticket.reference,
      'category', v_ticket.category,
      'message', v_ticket.message,
      'reply_email', v_ticket.reply_email,
      'reply_verified', v_ticket.reply_verified,
      'app', v_ticket.context -> 'app',
      'route_id', v_ticket.context -> 'route_id',
      'locale', v_ticket.context -> 'locale',
      'build', v_ticket.context -> 'build',
      'entity_type', v_ticket.entity_type,
      'entity_id', v_ticket.entity_id,
      'created_at', v_ticket.created_at));
END;
$$;

CREATE OR REPLACE FUNCTION public.support_ticket_notification_failed (p_ticket_id uuid) RETURNS void LANGUAGE sql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
  UPDATE public.support_tickets t
  SET notify_claimed_at = NULL,
      notify_state = 'failed'
  WHERE t.id = p_ticket_id
    AND t.notify_state = 'sending';
$$;

CREATE OR REPLACE FUNCTION public.effective_contestant_editing (p_project_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT private.project_contestant_editing(p_project_id);
$$;

GRANT
EXECUTE ON FUNCTION public.effective_contestant_editing (uuid) TO anon,
authenticated;

CREATE OR REPLACE FUNCTION public.get_public_app_branding (p_project_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object(
    'publisherName', v.customization -> 'publisherName',
    'publisherLogo', v.customization -> 'publisherLogo'
  )
  FROM (SELECT (SELECT s.customization FROM public.app_settings s WHERE s.project_id = p_project_id) AS customization) v;
$$;

GRANT
EXECUTE ON FUNCTION public.get_public_app_branding (uuid) TO anon,
authenticated;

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
  v_locales text[];
  u_entity_kind public.entity_type;
  u_scope_id uuid;
  vars jsonb;
  nomination_vars jsonb;
BEGIN
  -- p_template_body and p_template_subject are part of the published four-argument signature: PostgREST resolves overloads by named argument, the send-email Edge Function passes all four by name, and the grants below name the four-argument form. They do not narrow the resolved variables: the only caller passes empty strings, so filtering by template text would return no variables for any recipient. This PERFORM reads them so plpgsql_check does not report them unused.
  PERFORM p_template_body, p_template_subject;

  SELECT pr.default_locale, pr.locales
  INTO v_default_locale, v_locales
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
      WHEN u_stored_locale ~ '^[a-z]{2,3}(-[A-Z]{2})?$'
        AND (v_locales IS NULL OR u_stored_locale = ANY (v_locales)) THEN u_stored_locale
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

    -- The user's first candidate or organization entity grant in the project. public.grants has no project_id column, so the project is the one of the entity the grant names: a user may edit entities of several projects, and a grant of another project is never picked.
    --
    -- Only candidate and organization grants are resolved. The grant map also admits faction and alliance grants; this function ignores them, so their holders get no entity variables.
    --
    -- A user holding both kinds in the project gets the candidate's variables.
    SELECT g.target_type, g.target_id
    INTO u_entity_kind, u_scope_id
    FROM public.grants g
    WHERE g.user_id = uid
      AND g.scope = 'entity'
      AND g.target_type IN ('candidate', 'organization')
      AND private.entity_project_id (g.target_type, g.target_id) = p_project_id
    ORDER BY
      CASE g.target_type
        WHEN 'candidate' THEN 1
        WHEN 'organization' THEN 2
      END
    LIMIT 1;

    IF u_entity_kind = 'candidate' THEN
      SELECT jsonb_build_object(
        'candidate.first_name', c.first_name,
        'candidate.last_name', c.last_name
      )
      INTO vars
      FROM public.candidates c
      WHERE c.id = u_scope_id;

      -- The nomination context (constituency, election and nominating organization), from the first nomination found for this candidate. The project predicate is on the nomination: the constituency and election are reached through it, and validate_nomination keeps them in the nomination's project. Which nomination supplies the names is whichever one LIMIT 1 returns; the pick is not deterministic.
      --
      -- The organization is the one on the parent nomination. Both parent joins are LEFT joins: a candidate nomination with no parent is legal, and an inner join would drop the constituency and election names along with the organization. A candidate with no nomination, or with one under no organization, emits no organization key.
      SELECT
        jsonb_build_object(
          'nomination.constituency.name', private.localized_in_locales(con.name, v_locales),
          'nomination.election.name', private.localized_in_locales(el.name, v_locales)
        ) || CASE
          WHEN parent_org.id IS NULL THEN '{}'::jsonb
          ELSE jsonb_build_object('organization.name', private.localized_in_locales(parent_org.name, v_locales))
        END
      INTO nomination_vars
      FROM public.nominations n
      JOIN public.constituencies con ON con.id = n.constituency_id
      JOIN public.elections el ON el.id = n.election_id
      LEFT JOIN public.nominations parent_nom ON parent_nom.id = n.parent_nomination_id
      LEFT JOIN public.organizations parent_org ON parent_org.id = parent_nom.organization_id
        AND parent_org.project_id = p_project_id
      WHERE n.candidate_id = u_scope_id
        AND n.project_id = p_project_id
      LIMIT 1;

      vars := vars || COALESCE(nomination_vars, '{}'::jsonb);

    ELSIF u_entity_kind = 'organization' THEN
      SELECT jsonb_build_object('organization.name', private.localized_in_locales(o.name, v_locales))
      INTO vars
      FROM public.organizations o
      WHERE o.id = u_scope_id;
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

CREATE OR REPLACE FUNCTION public.jsonb_recursive_merge (p_base jsonb, p_patch jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN jsonb_typeof(p_base) = 'object' AND jsonb_typeof(p_patch) = 'object' THEN
      -- The aggregate is NULL when neither object has a key.
      COALESCE((SELECT jsonb_object_agg(
        COALESCE(k, pk),
        CASE
          WHEN k IS NOT NULL AND pk IS NOT NULL THEN public.jsonb_recursive_merge(p_base -> k, p_patch -> pk)
          WHEN pk IS NOT NULL THEN p_patch -> pk
          ELSE p_base -> k
        END
      )
      FROM (
        SELECT DISTINCT COALESCE(k, pk) AS key, k, pk
        FROM jsonb_object_keys(p_base) k
        FULL OUTER JOIN jsonb_object_keys(p_patch) pk ON k = pk
      ) keys), '{}'::jsonb)
    ELSE p_patch
  END;
$$;
