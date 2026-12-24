--------------------------------------------------------------------------------
-- The account-access mails can be drawn in the project's branding
--
-- WHAT IT ADDS. Nothing.
--
-- WHAT IT CHANGES. public.account_access_mail_settings(uuid) answers, beside `defaultLocale` and `overrides`, a `branding` object with exactly two members: `theme`, the project's `customization.theme.light` when it is an object, and `logo`, its `customization.publisherLogo.path` when it is a string, each JSON null otherwise. No other member of the customisation is reachable. The function keeps its signature, volatility, search_path, security and grants.
--
-- WHAT IT LEAVES. Every table, policy, trigger and other function.
--------------------------------------------------------------------------------


--------------------------------------------------------------------------------
-- account_access_mail_settings: the settings the account-access mails read
--
-- Answers `{"defaultLocale": <projects.default_locale>, "overrides": {<key>: {<locale>: <text>}}, "branding": {"theme": <object>, "logo": <text>}}` for a project, or NULL for an unknown project. `overrides` holds only the translation overrides the account-access mails read, `dynamic.appName` and the keys starting `accountAccess.`, from `app_settings.customization.translationOverrides`; each is an object of locale to text, so a value that is not an object is left out, a member that is not a string is dropped and an object left empty is dropped. A project with no settings row or no overrides answers an empty `overrides` object.
--
-- `branding` holds what the mails are drawn in: `theme` is the light theme's inputs, `customization.theme.light`, when it is an object, and `logo` is the light logo's storage path, `customization.publisherLogo.path`, when it is a string. Each is JSON null otherwise, a project with no settings row included. Only the JSON types are checked here; the Edge Function validates the colours and the path before it uses them. Nothing else of the customisation is answered: not the dark theme, the font, the favicon, the dark logo, the posters or the publisher name.
--
-- Its one caller is the account-access Edge Function's service-role client, which reads it in the background work of an anonymous request. No API role needs it, so EXECUTE is the service role's alone; it runs with its caller's rights, which read both tables past row-level security.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.account_access_mail_settings (p_project_id uuid) RETURNS jsonb LANGUAGE sql STABLE
SET
  search_path = '' AS $$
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
      'branding', (
        SELECT
          jsonb_build_object(
            'theme', CASE WHEN jsonb_typeof(b.customization) = 'object' THEN
              CASE WHEN jsonb_typeof(b.customization -> 'theme') = 'object' THEN
                CASE WHEN jsonb_typeof(b.customization #> '{theme,light}') = 'object' THEN b.customization #> '{theme,light}' END
              END
            END,
            'logo', CASE WHEN jsonb_typeof(b.customization) = 'object' THEN
              CASE WHEN jsonb_typeof(b.customization -> 'publisherLogo') = 'object' THEN
                CASE WHEN jsonb_typeof(b.customization #> '{publisherLogo,path}') = 'string' THEN b.customization #> '{publisherLogo,path}' END
              END
            END
          )
        FROM (
          SELECT (SELECT s.customization FROM public.app_settings s WHERE s.project_id = pr.id) AS customization
        ) b
      )
    )
  FROM public.projects pr
  WHERE pr.id = p_project_id;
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
