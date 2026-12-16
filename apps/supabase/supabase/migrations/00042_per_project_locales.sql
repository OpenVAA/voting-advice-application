--------------------------------------------------------------------------------
-- Per-project locales
--
-- WHAT IT ADDS. public.project_locale_settings, executed by anon, authenticated and the service role, answers `{"defaultLocale": ..., "locales": ...}` of a project from public.projects, the stored list in its order or a JSON null when the project stores no subset and so offers every supported locale, and SQL NULL for an id that names no project. public.set_project_locales, `authenticated` alone executing it, the only writer of `locales` after a project's creation, writes a project's `locales` and `default_locale` together and nothing else, for a caller who holds `project.edit_project_settings` on the project, a project admin, an admin of its account or a global admin: 42501 for every other caller, P0002 for a project that does not exist only to a global holder, 22023 for a NULL project id or a NULL default, 23514 for a list projects_locales_check refuses; a NULL list offers every locale again, and a localized value stored in a removed locale is kept. admin_audit_log_scope_action_check admits `project.locales` on a row without an entity, its other sixteen actions kept. public.record_project_audit is re-issued and its trigger re-created to fire after an UPDATE of `locales` or `default_locale` as well: one `project.locales` row whose `fields` name the changed columns of the two and whose `details` hold the old and the new `locales` and `defaultLocale`, independently of the `project.status` and `project.features` rows, so a direct UPDATE of `default_locale` through the column grant is recorded too.
--
-- WHAT IT LEAVES. The UPDATE column grant on public.projects, which does not name `locales` and names `default_locale`; public.project_default_locale, which the contestant service and nomination review functions call for the default alone; private.project_locales_valid and projects_locales_check, which check only the shape of a code; public.create_project and private.project_create. The `project.create`, `project.status` and `project.features` rows of public.record_project_audit, written as before; private.audit_append; the 24 contestant actions of admin_audit_log_action_check.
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
    'project.locales'
  )
);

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
          'from', jsonb_build_object('locales', to_jsonb(OLD.locales), 'defaultLocale', OLD.default_locale),
          'to', jsonb_build_object('locales', to_jsonb(NEW.locales), 'defaultLocale', NEW.default_locale)
        ),
        NULL
      );
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

-- Not an RPC. A trigger fires whatever EXECUTE its function carries, so nothing is lost by revoking it from every API role by name.
REVOKE
EXECUTE ON FUNCTION public.record_project_audit ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

DROP TRIGGER IF EXISTS record_audit ON public.projects;

CREATE TRIGGER record_audit
AFTER INSERT OR UPDATE OF status, features, locales, default_locale ON public.projects FOR EACH ROW
EXECUTE FUNCTION public.record_project_audit ();

CREATE OR REPLACE FUNCTION public.project_locale_settings (p_project_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object('defaultLocale', p.default_locale, 'locales', to_jsonb(p.locales))
  FROM public.projects p
  WHERE p.id = p_project_id;
$$;

-- The frontend server reads it with the anon client, the browser may read it as authenticated, and the mail functions read as the service role, so the grant is stated for the three.
REVOKE
EXECUTE ON FUNCTION public.project_locale_settings (uuid)
FROM
  PUBLIC;

GRANT
EXECUTE ON FUNCTION public.project_locale_settings (uuid) TO anon,
authenticated,
service_role;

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

  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_project_settings'), false) THEN
    RAISE EXCEPTION 'set_project_locales: the caller does not hold project.edit_project_settings on the project'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.projects SET locales = p_locales, default_locale = p_default_locale WHERE id = p_project_id;

  -- A grant that reaches a project id naming no project is a global one.
  IF NOT FOUND THEN
    RAISE EXCEPTION 'set_project_locales: the project does not exist'
      USING ERRCODE = 'P0002';
  END IF;
END;
$$;

-- Default privileges make a new `public` function executable by every API role, so the right is taken from anon and the service role and stated for authenticated.
REVOKE
EXECUTE ON FUNCTION public.set_project_locales (uuid, text[], text)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.set_project_locales (uuid, text[], text) TO authenticated;
