-- Email helper functions for transactional email template variable resolution
--
-- Depends on:
-- - 100-tenancy.sql (projects)
-- - 101-elections.sql (elections, constituencies)
-- - 102-entities.sql (candidates, organizations)
-- - 104-nominations.sql (nominations)
-- - 106-app-settings.sql (app_settings)
-- - 300-auth-tables.sql (grants)
-- - 301-auth-functions.sql (private.entity_project_id)
-- - 512-project-settings-rpcs.sql (project_admin_contact)
--
-- Functions:
-- - private.localized_in_locales: a localized value narrowed to a project's locale subset
-- - resolve_email_variables: the recipients, locales and template variables of a send-email request
-- - account_access_mail_settings: the default locale, locale subset, mail translation overrides, light branding, display name and public contact a project's mails read
--------------------------------------------------------------------------------
-- localized_in_locales: a localized value narrowed to a project's locale subset
--
-- Answers the value unchanged for a NULL subset, which offers every supported locale, and for a value that is not a JSON object. Otherwise it answers the object with only the keys of the subset's language families: a key is kept when its language subtag, compared without case, is that of a code in the subset, so `fi-FI` is kept for an offered `fi` and `es` for an offered `es-CO`, as the frontend's offered-locales filter keeps them. An object left with no key is `{}`.
--
-- Only public.resolve_email_variables calls it, as its SECURITY DEFINER owner, so no API role executes it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.localized_in_locales (p_val jsonb, p_locales text[]) RETURNS jsonb LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN p_locales IS NULL OR jsonb_typeof(p_val) IS DISTINCT FROM 'object' THEN p_val
    ELSE COALESCE(
      (
        SELECT jsonb_object_agg(e.key, e.value)
        FROM jsonb_each(p_val) AS e (key, value)
        WHERE lower(split_part(e.key, '-', 1)) IN (
          SELECT lower(split_part(l.code, '-', 1)) FROM unnest(p_locales) AS l (code)
        )
      ),
      '{}'::jsonb
    )
  END;
$$;

REVOKE
EXECUTE ON FUNCTION private.localized_in_locales (jsonb, text[])
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- resolve_email_variables: resolve template variables for a set of users
--
-- For each user_id, looks up their entity context in the grant map and resolves the template variables "candidate.first_name", "candidate.last_name", "organization.name", "nomination.constituency.name" and "nomination.election.name".
--
-- Returns a row per user with their email, preferred_locale, the project's default_locale, and a flat JSONB object of resolved variables.
--
-- A key is present exactly when the recipient has the candidate, organization or nomination it names. A candidate's name is a string, which belongs to every language. The three localized names are answered as stored, an object of locale to text with only the locales the project offers (private.localized_in_locales), or null for a row with no name: the function picks no language and falls back to none, because a mail is written in one language throughout and its sender chooses that language (`renderInOneLanguage` of the send-email Edge Function). So a name with no text in a language is told apart from an entity the recipient does not have.
--
-- preferred_locale is the user's stored `preferred_locale` metadata when it is a well-formed locale code (`^[a-z]{2,3}(-[A-Z]{2})?$`) and one the project offers, that is, the project stores no locale subset or the code is in it; else the project's default locale: any signed-in user can write their own user metadata through the auth API, so the stored value is checked before use.
--
-- p_project_id is required and carries no DEFAULT: every entity lookup below is qualified by it, so a caller that omits it gets an undefined_function error rather than another project's names rendered into an email.
--
-- SECURITY DEFINER: it reads auth.users, which regular authenticated users cannot read.
--------------------------------------------------------------------------------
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

-- service_role only. The function is SECURITY DEFINER, reads auth.users and checks nothing about its caller, so any role that can EXECUTE it can read the email address of any user id it names, and user ids are readable from a public column (nominations.created_by). Its one caller, the send-email Edge Function, calls it through a service-role client after its own authority check. Supabase's default privileges grant EXECUTE on every new public function to anon and authenticated, so the REVOKE names them as well as PUBLIC.
REVOKE
EXECUTE ON FUNCTION public.resolve_email_variables (uuid, uuid[], text, text)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.resolve_email_variables (uuid, uuid[], text, text) TO service_role;

--------------------------------------------------------------------------------
-- account_access_mail_settings: the settings the mails of a project read
--
-- Answers `{"defaultLocale": <projects.default_locale>, "locales": <projects.locales>, "overrides": {<key>: {<locale>: <text>}}, "branding": {"lightTheme": <object>, "lightLogoPath": <text>, "lightLogoPathByLocale": {<locale>: <text>}}, "senderName": <text or null>, "adminContact": {"email": <address>} or null}` for a project, or NULL for an unknown project. `locales` is the project's stored locale subset, a JSON null when it stores none and so offers every supported locale; a mail is written in a locale inside it.
--
-- `overrides` holds only the translation overrides the account-access mails read, `dynamic.appName` and the keys starting `accountAccess.`, from `app_settings.customization.translationOverrides`; each is an object of locale to text, so a value that is not an object is left out, a member that is not a string is dropped and an object left empty is dropped. A project with no settings row or no overrides answers an empty `overrides` object.
--
-- `branding` holds what the mails are drawn in: `lightTheme` is the light theme's inputs, `customization.theme.light`, when it is an object, and `lightLogoPath` is the light logo's storage path, `customization.publisherLogo.path`, when it is a string. Each is JSON null otherwise, a project with no settings row included. `lightLogoPathByLocale` holds the storage path of each locale's own light logo, `customization.publisherLogo.byLocale.<locale>.path`, when it is a string; an entry of any other shape is left out, and a `byLocale` that is absent or not an object answers an empty object. Only the JSON types are checked here; the Edge Functions validate the colours and every path before they use them. Nothing else of the customisation is answered: not the dark theme, the font, the favicon, a dark logo, a logo's size, the posters or the publisher name.
--
-- `senderName` and `adminContact` are what a mail of the project may carry as its sender's display name and its reply-to address; the sending address is the deployment's own. `senderName` is the stored `mail.senderName` when it is a JSON string of 1 to 64 characters, holding no control character (U+0001 to U+001F, U+007F to U+009F, so no CR, LF or tab) and none of `<`, `>`, `"` and backslash, and not made of white space alone: the rule `isMailSenderName` in @openvaa/app-shared applies to the same value. Both character sets are written as code points rather than as a locale's classes, so the rule does not change with the database's locale: the control characters are Unicode's `Cc`, and the white space is what JavaScript's `trim` removes, less the control characters already refused. Any other value is answered null, so a stored value that could break out of a From header never reaches one. `adminContact` is the answer of public.project_admin_contact: the project's explicit public contact, else null, on which the sender falls back to the deployment's static `admin.email`. It is never a project admin who opted in to support-request notifications: that function reads no address of a user.
--
-- The Edge Functions that send mail read it with a service-role client; account-access and contestant-admin use `branding`. No client needs it, so EXECUTE is the service role's alone, and the service role executes public.project_admin_contact; it runs with its caller's rights, which read both tables past row-level security.
--
-- PL/pgSQL rather than SQL because public.project_admin_contact is defined in 512-project-settings-rpcs.sql, after this file: a PL/pgSQL body resolves the call when it runs, where a SQL body would need the function to exist when this one is created.
--------------------------------------------------------------------------------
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
              'lightLogoPath', CASE WHEN jsonb_typeof(b.customization #> '{publisherLogo,path}') = 'string' THEN b.customization #> '{publisherLogo,path}' END,
              'lightLogoPathByLocale', COALESCE(
                (
                  SELECT jsonb_object_agg(l.key, l.value -> 'path')
                  FROM jsonb_each(
                    CASE
                      WHEN jsonb_typeof(b.customization #> '{publisherLogo,byLocale}') = 'object' THEN b.customization #> '{publisherLogo,byLocale}'
                      ELSE '{}'::jsonb
                    END
                  ) l
                  WHERE jsonb_typeof(l.value -> 'path') = 'string'
                ),
                '{}'::jsonb
              )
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

-- service_role only: Supabase's default privileges grant EXECUTE on every new public function to anon and authenticated, so the REVOKE names them as well as PUBLIC.
REVOKE
EXECUTE ON FUNCTION public.account_access_mail_settings (uuid)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.account_access_mail_settings (uuid) TO service_role;
