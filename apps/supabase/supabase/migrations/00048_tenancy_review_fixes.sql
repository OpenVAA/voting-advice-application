--------------------------------------------------------------------------------
-- Project audit, column grants and reserved labels
--
-- WHAT IT ADDS. Two actions of the audit log's rows without an entity: `project.delete`, one row of the account when a project is deleted, and `project.open`, one row when `open_for_voters` changes.
--
-- WHAT IT CHANGES.
-- - public.record_project_audit() writes both, its trigger fires on DELETE and on an UPDATE of `open_for_voters` too, and a `project.locales` row names the default `default_locale` in `details`, as in `fields`.
-- - `authenticated` inserts only `id`, `account_id`, `name`, `default_locale` and `open_for_voters` of public.projects.
-- - public.validate_project_domain() holds the six labels reserved in every deployment itself, and private.project_domain_reserved_labels() is dropped.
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
