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
-- - account_access_mail_settings: the default locale, locale subset, mail translation overrides, light branding, display name and public contact a project's mails read
--------------------------------------------------------------------------------
-- localized_in_locales: a localized value narrowed to a project's locale subset
--
-- Answers the value unchanged for a NULL subset, which offers every supported locale, and for a value that is not a JSON object. Otherwise it answers the object with only the keys of the subset's language families: a key is kept when its language subtag, compared without case, is that of a code in the subset, so `fi-FI` is kept for an offered `fi` and `es` for an offered `es-CO`, as the frontend's offered-locales filter keeps them. An object left with no key is `{}`.
--
-- Only private.mailing_variables (521-admin-mailing-rpcs.sql) calls it, as its SECURITY DEFINER owner, so no API role executes it.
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
-- account_access_mail_settings: the settings the mails of a project read
--
-- Answers `{"defaultLocale": <projects.default_locale>, "locales": <projects.locales>, "overrides": {<key>: {<locale>: <text>}}, "branding": {"lightTheme": <object>, "lightLogoPath": <text>, "lightLogoPathByLocale": {<locale>: <text>}}, "senderName": <text or null>, "adminContact": {"email": <address>} or null}` for a project, or NULL for an unknown project. `locales` is the project's stored locale subset, a JSON null when it stores none and so offers every supported locale; a mail is written in a locale inside it.
--
-- `overrides` holds only the translation overrides the account-access mails read, `dynamic.appName` and the keys starting `accountAccess.`, from `app_settings.customization.translationOverrides`; each is an object of locale to text, so a value that is not an object is left out, a member that is not a string is dropped and an object left empty is dropped. A project with no settings row or no overrides answers an empty `overrides` object.
--
-- `branding` holds what the mails are drawn in: `lightTheme` is the light theme's inputs, `customization.theme.light`, when it is an object, and `lightLogoPath` is the light logo's storage path, `customization.publisherLogo.path`, when it is a string. Each is JSON null otherwise, a project with no settings row included. `lightLogoPathByLocale` holds the storage path of each locale's own light logo, `customization.publisherLogo.byLocale.<locale>.path`, when it is a string; an entry of any other shape is left out, and a `byLocale` that is absent or not an object answers an empty object. Only the JSON types are checked here; the Edge Functions validate the colours and every path before they use them. All three are empty for a project that may not use `branding` (public.project_allowed_features). Nothing else of the customisation is answered: not the dark theme, the font, the favicon, a dark logo, a logo's size, the posters or the publisher name.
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
            SELECT (
              SELECT s.customization
              FROM public.app_settings s
              WHERE
                s.project_id = pr.id
                AND COALESCE('branding' = ANY (public.project_allowed_features(pr.id)), true)
            ) AS customization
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
