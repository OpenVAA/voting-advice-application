--------------------------------------------------------------------------------
-- Per-project locales
--
-- WHAT IT ADDS. public.project_locale_settings, executed by anon, authenticated and the service role, answers `{"defaultLocale": ..., "locales": ...}` of a project from public.projects, the stored list in its order or a JSON null when the project stores no subset and so offers every supported locale, and SQL NULL for an id that names no project. public.set_project_locales, `authenticated` alone executing it, the only writer of `locales` after a project's creation, writes a project's `locales` and `default_locale` together and nothing else, for a caller who holds `project.edit_project_settings` on the project, a project admin, an admin of its account or a global admin: 42501 for every other caller, P0002 for a project that does not exist only to a global holder, 22023 for a NULL project id or a NULL default, 23514 for a list projects_locales_check refuses; a NULL list offers every locale again, and a localized value stored in a removed locale is kept. admin_audit_log_scope_action_check admits `project.locales` on a row without an entity, its other sixteen actions kept. public.record_project_audit is re-issued and its trigger re-created to fire after an UPDATE of `locales` or `default_locale` as well: one `project.locales` row whose `fields` name the changed columns of the two and whose `details` hold the old and the new `locales` and `defaultLocale`, independently of the `project.status` and `project.features` rows, so a direct UPDATE of `default_locale` through the column grant is recorded too. public.resolve_email_variables is re-issued with its signature, definer mode and grants unchanged, answering a recipient's stored `preferred_locale` only when it is well-formed and the project stores no subset or the code is in it, else the project's default locale. public.account_access_mail_settings is re-issued in PL/pgSQL, its signature, volatility, invoker mode and grants unchanged, answering `locales` beside `defaultLocale`: the project's stored subset, or a JSON null when it stores none; and the `branding` object of 00041_branding_read_cleanup.sql, its `lightTheme` and `lightLogoPath` with the values they have there.
--
-- WHAT IT LEAVES. The UPDATE column grant on public.projects, which does not name `locales` and names `default_locale`; public.project_default_locale, which the contestant service and nomination review functions call for the default alone; private.project_locales_valid and projects_locales_check, which check only the shape of a code; public.create_project and private.project_create. The `project.create`, `project.status` and `project.features` rows of public.record_project_audit, written as before; private.audit_append; the 24 contestant actions of admin_audit_log_action_check. The variables public.resolve_email_variables resolves and the locale of its localized names' fallback; the `defaultLocale`, `overrides`, `senderName` and `adminContact` of public.account_access_mail_settings, and its NULL for an unknown project.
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
  -- Candidate fields
  c_first_name text;
  c_last_name text;
  -- Organization fields
  org_name text;
  -- Nomination fields
  nom_constituency_name text;
  nom_election_name text;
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

    -- The user's first candidate or organization entity grant. public.grants has no project_id column, so the project predicate is applied to the entity rows target_id points at.
    --
    -- Only candidate and organization grants are resolved. The grant map also admits faction and alliance grants; this function ignores them, so their holders get no entity variables.
    --
    -- A user holding both kinds gets the candidate's variables. The grant map permits both rows for one user, but neither the seed nor the pgTAP fixture creates such a user, so no test pins this order.
    SELECT g.target_type, g.target_id
    INTO u_entity_kind, u_scope_id
    FROM public.grants g
    WHERE g.user_id = uid
      AND g.scope = 'entity'
      AND g.target_type IN ('candidate', 'organization')
    ORDER BY
      CASE g.target_type
        WHEN 'candidate' THEN 1
        WHEN 'organization' THEN 2
      END
    LIMIT 1;

    IF u_entity_kind = 'candidate' AND u_scope_id IS NOT NULL THEN
      -- Candidate fields. The project predicate is an unconditional equality rather than an `IS NULL OR` shape: there is no every-project case.
      SELECT c.first_name, c.last_name
      INTO c_first_name, c_last_name
      FROM public.candidates c
      WHERE c.id = u_scope_id
        AND c.project_id = p_project_id;

      IF c_first_name IS NOT NULL THEN
        vars := vars || jsonb_build_object(
          'candidate.first_name', c_first_name,
          'candidate.last_name', c_last_name
        );
      END IF;

      -- The nomination context (constituency, election and nominating organization), from the first nomination found for this candidate. The project predicate is on the nomination: the constituency and election are reached through it, and validate_nomination keeps them in the nomination's project. Which nomination supplies the names is whichever one LIMIT 1 returns; the pick is not deterministic.
      --
      -- The organization is the one on the parent nomination. Both parent joins are LEFT joins: a candidate nomination with no parent is legal, and an inner join would drop the constituency and election names along with the organization. A candidate with no nomination emits no organization key.
      SELECT
        public.get_localized(con.name, u_locale, v_default_locale),
        public.get_localized(el.name, u_locale, v_default_locale),
        public.get_localized(parent_org.name, u_locale, v_default_locale)
      INTO nom_constituency_name, nom_election_name, org_name
      FROM public.nominations n
      JOIN public.constituencies con ON con.id = n.constituency_id
      JOIN public.elections el ON el.id = n.election_id
      LEFT JOIN public.nominations parent_nom ON parent_nom.id = n.parent_nomination_id
      LEFT JOIN public.organizations parent_org ON parent_org.id = parent_nom.organization_id
        AND parent_org.project_id = p_project_id
      WHERE n.candidate_id = u_scope_id
        AND n.project_id = p_project_id
      LIMIT 1;

      IF nom_constituency_name IS NOT NULL THEN
        vars := vars || jsonb_build_object('nomination.constituency.name', nom_constituency_name);
      END IF;

      IF nom_election_name IS NOT NULL THEN
        vars := vars || jsonb_build_object('nomination.election.name', nom_election_name);
      END IF;

      IF org_name IS NOT NULL THEN
        vars := vars || jsonb_build_object('organization.name', org_name);
      END IF;

    ELSIF u_entity_kind = 'organization' AND u_scope_id IS NOT NULL THEN
      -- Resolve organization fields for the organization-scoped grantee
      SELECT public.get_localized(o.name, u_locale, v_default_locale)
      INTO org_name
      FROM public.organizations o
      WHERE o.id = u_scope_id
        AND o.project_id = p_project_id;

      IF org_name IS NOT NULL THEN
        vars := vars || jsonb_build_object('organization.name', org_name);
      END IF;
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

CREATE OR REPLACE FUNCTION public.account_access_mail_settings (p_project_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
BEGIN
  RETURN (
    SELECT
      jsonb_build_object(
        'defaultLocale', pr.default_locale,
        'locales', to_jsonb(pr.locales),
        'overrides', COALESCE(
          (
            SELECT jsonb_object_agg(o.key, o.strings)
            FROM (
              SELECT
                t.key,
                (
                  SELECT jsonb_object_agg(m.key, m.value)
                  FROM jsonb_each(t.value) m
                  WHERE jsonb_typeof(m.value) = 'string'
                ) AS strings
              FROM
                public.app_settings s,
                jsonb_each(
                  CASE
                    WHEN jsonb_typeof(s.customization -> 'translationOverrides') = 'object' THEN s.customization -> 'translationOverrides'
                    ELSE '{}'::jsonb
                  END
                ) t
              WHERE
                s.project_id = pr.id
                AND (t.key = 'dynamic.appName' OR t.key LIKE 'accountAccess.%')
                AND jsonb_typeof(t.value) = 'object'
            ) o
            WHERE o.strings IS NOT NULL
          ),
          '{}'::jsonb
        ),
        'branding', (
          SELECT
            jsonb_build_object(
              'lightTheme', CASE WHEN jsonb_typeof(b.customization #> '{theme,light}') = 'object' THEN b.customization #> '{theme,light}' END,
              'lightLogoPath', CASE WHEN jsonb_typeof(b.customization #> '{publisherLogo,path}') = 'string' THEN b.customization #> '{publisherLogo,path}' END
            )
          FROM (
            SELECT (SELECT s.customization FROM public.app_settings s WHERE s.project_id = pr.id) AS customization
          ) b
        ),
        'senderName', (
          SELECT n.sender_name
          FROM public.app_settings s, LATERAL (SELECT s.settings #>> '{mail,senderName}' AS sender_name) n
          WHERE
            s.project_id = pr.id
            AND jsonb_typeof(s.settings #> '{mail,senderName}') = 'string'
            AND char_length(n.sender_name) BETWEEN 1 AND 64
            AND n.sender_name !~ '[\x01-\x1f\x7f-\x9f<>"\\]'
            AND n.sender_name !~ '^[ \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$'
        ),
        'adminContact', public.project_admin_contact(p_project_id)
      )
    FROM public.projects pr
    WHERE pr.id = p_project_id
  );
END;
$$;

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
