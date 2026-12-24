--------------------------------------------------------------------------------
-- Per-project settings
--
-- WHAT IT ADDS. private.feature_keywords_valid answers whether a list of feature keywords is one a project or a deployment may store: no NULL entry, no repeat, every entry one lower-case letter followed by at most 31 lower-case letters, digits, underscores and hyphens, the empty list included; the keywords themselves are not fixed in the database. public.projects gains `features text[]`, appended last and NULL by default, a NULL list following the deployment's default, with projects_features_check refusing a malformed list with 23514; the table-level INSERT of `authenticated` on public.projects becomes a column grant of every column but `features`, so no API role sets a list in a new row. private.deployment_settings gains `default_features text[] NOT NULL DEFAULT '{llm}'`, appended last, with deployment_settings_default_features_check, so the existing row and every project with no list of its own keep `llm` enabled. public.set_project_features, the only writer of the column for an API role, `authenticated` alone executing it, sets a project's list or resets it to the default with NULL for a caller who holds `account.manage_projects` on the project's account, an account admin or a global admin: 42501 for every other caller, P0002 for a project that does not exist only to a global holder, 22023 for a NULL project id, 23514 for a malformed list. public.project_features, `authenticated` alone executing it, answers the project's list, else the deployment's `default_features`, else `{llm}` when the deployment has no settings row, to a caller who holds `project.read_structure` on the project: 42501 for every other caller, P0002 for a project that does not exist only to a global holder, 22023 for a NULL project id. admin_audit_log_scope_action_check admits `project.features` on a row without an entity, its other fourteen actions kept. public.record_project_audit is re-issued and its trigger re-created to fire after an UPDATE of `features` as well: one `project.features` row with `fields` `{features}` and the old and the new list in `details` when the list changed, independently of the `project.status` row, so an UPDATE that changed both writes both. private.admin_contact_opt_ins, keyed by project and user with the time of the first opt-in, records the project admins who ask to be notified of the project's support requests, and holds no address; row-level security is on with no policy and every API role's privileges are revoked. public.set_admin_contact_opt_in, `authenticated` alone executing it, writes or deletes the caller's own row for a caller who holds a direct `(project, admin)` grant on the project, locking that grant row FOR KEY SHARE so that a concurrent deletion of it waits and its trigger ends the opt-in: 42501 for every other caller, an account or a global admin included, 22023 for a NULL argument; each change of the state writes one `contact.opt_in` audit row naming the caller as actor and subject, with `{opted_in}` in its details, which admin_audit_log_scope_action_check admits after `project.features`. private.project_contact_recipients, which no API role executes, lists for the owner's code the trimmed addresses of the opted-in users who still hold a direct `(project, admin)` grant on the project, with a confirmed, non-blank address off the placeholder domain, in the order of their first opt-in, then by user id; it is the only reader of an admin's address for the opt-in. public.project_admin_contact, executed by anon, authenticated and the service role, answers `{"email": ...}` for the project's explicit `admin.email` when it is a string of at most 254 characters passing the zod address rule, which admits no character that adds a parameter, a recipient or a fragment to a `mailto:` link, else NULL, a NULL id and an id naming no project included; it reads public.app_settings alone, never an opted-in admin. The trigger end_admin_contact_opt_in on public.grants, AFTER DELETE or UPDATE OF user_id, scope, role and target_id, through the definer function of the same name, deletes a user's opt-in for a project when their last `(project, admin)` grant there is deleted or updated into another grant. public.get_public_app_settings is re-issued with its signature, volatility, definer mode and grants unchanged, answering `analytics.enabled`, `analytics.consentMode` and `analytics.visitIdMode` beside `analytics.trackEvents`: each as stored when it is a boolean or a JSON null for the switch, `gated`, `free` or a JSON null for the consent mode, `memory`, `none` or a JSON null for the visit-id mode, else the JSON string `invalid`; no other member of `analytics` is answered. public.account_access_mail_settings is re-issued in PL/pgSQL, its signature, volatility, invoker mode and grants unchanged, answering `senderName` and `adminContact` beside `defaultLocale` and `overrides`: `senderName` is the stored `mail.senderName` when it is a JSON string of 1 to 64 characters with no control character (U+0001 to U+001F, U+007F to U+009F), none of `<`, `>`, `"` and backslash, and not made of white space alone as JavaScript's `trim` reads it, else null; `adminContact` is the answer of public.project_admin_contact, the explicit contact or null, never an opted-in admin's address.
--
-- WHAT IT LEAVES. The UPDATE column grant on public.projects, which does not name `features`, so with the INSERT column grant no API role writes the column through the table; public.set_project_status; public.create_project and private.project_create, which do not write the column, so a new project follows the deployment's default. The `project.create` and `project.status` rows of public.record_project_audit, written as before; private.audit_append; the 23 contestant actions of admin_audit_log_action_check. public.grants and its other triggers; public.admin_project_people and public.admin_revoke_grant; the other four settings values and the nine `customization` members public.get_public_app_settings answers, and their rules; the `defaultLocale` and `overrides` of public.account_access_mail_settings, and its NULL for an unknown project. Its `branding` object is left out here and answered again by 00046_per_project_locales.sql. No published answer holds an opted-in admin's address.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.feature_keywords_valid (p_features text[]) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(
    p_features IS NOT NULL
    AND (cardinality(p_features) = 0 OR array_ndims(p_features) = 1)
    AND NOT EXISTS (
      SELECT 1 FROM unnest(p_features) AS f (keyword)
      WHERE f.keyword IS NULL OR f.keyword !~ '^[a-z][a-z0-9_-]{0,31}$'
    )
    AND (SELECT count(DISTINCT f.keyword) FROM unnest(p_features) AS f (keyword)) = cardinality(p_features),
    false
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.feature_keywords_valid (text[])
FROM
  PUBLIC;

GRANT
EXECUTE ON FUNCTION private.feature_keywords_valid (text[]) TO anon,
authenticated,
service_role;

ALTER TABLE public.projects
ADD COLUMN features text[];

ALTER TABLE public.projects
ADD CONSTRAINT projects_features_check CHECK (
  features IS NULL
  OR private.feature_keywords_valid (features)
);

REVOKE INSERT ON public.projects
FROM
  authenticated;

GRANT INSERT (
  id,
  account_id,
  name,
  default_locale,
  open_for_voters,
  created_at,
  updated_at,
  status,
  locales
) ON public.projects TO authenticated;

ALTER TABLE private.deployment_settings
ADD COLUMN default_features text[] NOT NULL DEFAULT '{llm}' CONSTRAINT deployment_settings_default_features_check CHECK (private.feature_keywords_valid (default_features));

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
    'contact.opt_in'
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

DROP TRIGGER IF EXISTS record_audit ON public.projects;

CREATE TRIGGER record_audit
AFTER INSERT OR UPDATE OF status, features ON public.projects FOR EACH ROW
EXECUTE FUNCTION public.record_project_audit ();

CREATE OR REPLACE FUNCTION public.set_project_features (p_project_id uuid, p_features text[]) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_account_id uuid;
BEGIN
  IF p_project_id IS NULL THEN
    RAISE EXCEPTION 'set_project_features: p_project_id must be stated'
      USING ERRCODE = '22023';
  END IF;

  v_account_id := private.project_account_id(p_project_id);

  -- user_can denies a NULL target at account scope for every caller, so a missing project is asked at global scope.
  IF v_account_id IS NULL THEN
    IF COALESCE(public.user_can('global', NULL, 'account.manage_projects'), false) THEN
      RAISE EXCEPTION 'set_project_features: the project does not exist'
        USING ERRCODE = 'P0002';
    END IF;

    RAISE EXCEPTION 'set_project_features: the caller does not hold account.manage_projects on the project''s account'
      USING ERRCODE = '42501';
  END IF;

  IF NOT COALESCE(public.user_can('account', v_account_id, 'account.manage_projects'), false) THEN
    RAISE EXCEPTION 'set_project_features: the caller does not hold account.manage_projects on the project''s account'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.projects SET features = p_features WHERE id = p_project_id;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.set_project_features (uuid, text[])
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.set_project_features (uuid, text[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.project_features (p_project_id uuid) RETURNS text[] LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_features text[];
  v_found boolean;
BEGIN
  IF p_project_id IS NULL THEN
    RAISE EXCEPTION 'project_features: p_project_id must be stated'
      USING ERRCODE = '22023';
  END IF;

  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.read_structure'), false) THEN
    RAISE EXCEPTION 'project_features: the caller does not hold project.read_structure on the project'
      USING ERRCODE = '42501';
  END IF;

  SELECT p.features, true INTO v_features, v_found FROM public.projects p WHERE p.id = p_project_id;

  IF v_found IS NULL THEN
    RAISE EXCEPTION 'project_features: the project does not exist'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN COALESCE(
    v_features,
    (SELECT ds.default_features FROM private.deployment_settings ds),
    '{llm}'::text[]
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.project_features (uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.project_features (uuid) TO authenticated;

CREATE TABLE private.admin_contact_opt_ins (
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  opted_in_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, user_id)
);

CREATE INDEX idx_admin_contact_opt_ins_user_id ON private.admin_contact_opt_ins (user_id);

ALTER TABLE private.admin_contact_opt_ins ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.admin_contact_opt_ins
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION public.set_admin_contact_opt_in (p_project_id uuid, p_opt_in boolean) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_changed integer;
BEGIN
  IF p_project_id IS NULL OR p_opt_in IS NULL THEN
    RAISE EXCEPTION 'set_admin_contact_opt_in: p_project_id and p_opt_in must be stated'
      USING ERRCODE = '22023';
  END IF;

  -- The grant is locked until this transaction ends, so a concurrent deletion of it waits for the opt-in to commit and its trigger then ends the opt-in; a deletion that came first leaves no row to lock.
  PERFORM 1
  FROM public.grants g
  WHERE g.user_id = (SELECT auth.uid())
    AND g.scope = 'project'
    AND g.role = 'admin'
    AND g.target_id = p_project_id
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'set_admin_contact_opt_in: the caller does not hold a project admin grant on the project'
      USING ERRCODE = '42501';
  END IF;

  IF p_opt_in THEN
    INSERT INTO private.admin_contact_opt_ins (project_id, user_id)
    VALUES (p_project_id, (SELECT auth.uid()))
    ON CONFLICT (project_id, user_id) DO NOTHING;
  ELSE
    DELETE FROM private.admin_contact_opt_ins o
    WHERE o.project_id = p_project_id
      AND o.user_id = (SELECT auth.uid());
  END IF;

  GET DIAGNOSTICS v_changed = ROW_COUNT;

  IF v_changed > 0 THEN
    PERFORM private.audit_append(
      (SELECT auth.uid()),
      p_project_id,
      NULL,
      'contact.opt_in',
      '{}',
      jsonb_build_object('opted_in', p_opt_in),
      (SELECT auth.uid())
    );
  END IF;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.set_admin_contact_opt_in (uuid, boolean)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.set_admin_contact_opt_in (uuid, boolean) TO authenticated;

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
    AND EXISTS (
      SELECT 1
      FROM public.grants g
      WHERE g.user_id = o.user_id
        AND g.scope = 'project'
        AND g.role = 'admin'
        AND g.target_id = o.project_id
    );
$$;

REVOKE
EXECUTE ON FUNCTION private.project_contact_recipients (uuid)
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
    AND (s.settings #>> '{admin,email}') ~ '^([A-Za-z0-9_''+-]+\.)*[A-Za-z0-9_''+-]*[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$'
    AND length(s.settings #>> '{admin,email}') <= 254;
$$;

REVOKE
EXECUTE ON FUNCTION public.project_admin_contact (uuid)
FROM
  PUBLIC;

GRANT
EXECUTE ON FUNCTION public.project_admin_contact (uuid) TO anon,
authenticated,
service_role;

CREATE OR REPLACE FUNCTION public.end_admin_contact_opt_in () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF OLD.scope = 'project' AND OLD.role = 'admin' AND NOT EXISTS (
    SELECT 1
    FROM public.grants g
    WHERE g.user_id = OLD.user_id
      AND g.scope = 'project'
      AND g.role = 'admin'
      AND g.target_id = OLD.target_id
  ) THEN
    DELETE FROM private.admin_contact_opt_ins o
    WHERE o.project_id = OLD.target_id
      AND o.user_id = OLD.user_id;
  END IF;

  RETURN NULL;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.end_admin_contact_opt_in ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE TRIGGER end_admin_contact_opt_in
AFTER DELETE OR UPDATE OF user_id, scope, role, target_id ON public.grants FOR EACH ROW
EXECUTE FUNCTION public.end_admin_contact_opt_in ();

CREATE OR REPLACE FUNCTION public.get_public_app_settings (p_project_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  WITH
    stored AS (
      SELECT
        v.settings #> '{access,contestantApp}' AS contestant_app,
        v.settings #> '{access,contestantEditing}' AS contestant_editing,
        private.contestant_editing_in(v.settings) AS contestant_editing_word,
        v.settings #> '{analytics,trackEvents}' AS track_events,
        v.settings #> '{analytics,enabled}' AS analytics_enabled,
        v.settings #> '{analytics,consentMode}' AS consent_mode,
        v.settings #> '{analytics,visitIdMode}' AS visit_id_mode,
        v.settings #> '{contestantApp,servedEntityTypes}' AS served_entity_types,
        private.contestant_app_served_entity_types_valid(v.settings) AS served_entity_types_valid,
        v.customization
      FROM (
        SELECT
          (SELECT s.settings FROM public.app_settings s WHERE s.project_id = p_project_id) AS settings,
          (SELECT s.customization FROM public.app_settings s WHERE s.project_id = p_project_id) AS customization
      ) v
    )
  SELECT jsonb_build_object(
    'access', jsonb_build_object(
      'contestantApp', CASE WHEN a.contestant_app IS NULL OR jsonb_typeof(a.contestant_app) IN ('boolean', 'null') THEN a.contestant_app ELSE '"invalid"'::jsonb END,
      'contestantEditing', CASE WHEN a.contestant_editing IS NULL OR a.contestant_editing = 'null'::jsonb OR a.contestant_editing_word IS NOT NULL THEN a.contestant_editing ELSE '"invalid"'::jsonb END
    ),
    'analytics', jsonb_build_object(
      'trackEvents', CASE WHEN a.track_events IS NULL OR jsonb_typeof(a.track_events) IN ('boolean', 'null') THEN a.track_events ELSE '"invalid"'::jsonb END,
      'enabled', CASE WHEN a.analytics_enabled IS NULL OR jsonb_typeof(a.analytics_enabled) IN ('boolean', 'null') THEN a.analytics_enabled ELSE '"invalid"'::jsonb END,
      'consentMode', CASE WHEN a.consent_mode IS NULL OR a.consent_mode IN ('"gated"'::jsonb, '"free"'::jsonb, 'null'::jsonb) THEN a.consent_mode ELSE '"invalid"'::jsonb END,
      'visitIdMode', CASE WHEN a.visit_id_mode IS NULL OR a.visit_id_mode IN ('"memory"'::jsonb, '"none"'::jsonb, 'null'::jsonb) THEN a.visit_id_mode ELSE '"invalid"'::jsonb END
    ),
    'contestantApp', jsonb_build_object(
      'servedEntityTypes', CASE WHEN a.served_entity_types_valid THEN a.served_entity_types ELSE '"invalid"'::jsonb END
    ),
    'customization', (
      SELECT
        jsonb_object_agg(
          m.key,
          CASE WHEN m.value IS NULL OR jsonb_typeof(m.value) = 'object' OR (m.nullable AND jsonb_typeof(m.value) = 'null') THEN m.value ELSE '"invalid"'::jsonb END
        )
      FROM (
        SELECT k.key, k.nullable, a.customization -> k.key AS value
        FROM (
          VALUES
            ('theme', false),
            ('font', false),
            ('publisherName', false),
            ('favicon', true),
            ('publisherLogo', true),
            ('poster', true),
            ('contestantPoster', true),
            ('adminPoster', true),
            ('shareImage', true)
        ) AS k (key, nullable)
      ) m
    )
  )
  FROM stored a;
$$;

CREATE OR REPLACE FUNCTION public.account_access_mail_settings (p_project_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
BEGIN
  RETURN (
    SELECT
      jsonb_build_object(
        'defaultLocale', pr.default_locale,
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
