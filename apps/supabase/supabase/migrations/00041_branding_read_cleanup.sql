--------------------------------------------------------------------------------
-- The two branding reads are stated more simply, and the mails' branding members say that they are the light ones
--
-- WHAT IT ADDS. Nothing.
--
-- WHAT IT CHANGES. public.account_access_mail_settings(uuid) names the two members of its `branding` object `lightTheme` and `lightLogoPath` in place of `theme` and `logo`; their values are the same, each checked for its JSON type once. public.get_public_app_settings(uuid) reads its nine branding members from one list of names, each with whether a JSON null is answered as stored; its answers are the same.
--
-- WHAT IT LEAVES. Every table, policy, trigger and other function, and the two functions' signatures, volatility, search_path, security and grants.
--------------------------------------------------------------------------------


--------------------------------------------------------------------------------
-- get_public_app_settings: what may any visitor know about a project's Contestant app and its branding?
--
-- The entry screens of the Contestant app need four stored settings values before anyone has signed in: whether the app is accessible, how far contestants may edit their entities, which entity types it serves with the registration modes each allows, and whether usage events are tracked, so that the sign-in screen follows the stored tracking setting rather than the shipped default. The entry screens of the Contestant app and the Admin app are also drawn in the project's branding: its theme, its font, its favicon, and its publisher logo with the publisher name that is the logo's accessible name. They also show the project's posters (the Voter App's, the Contestant App's and the Admin App's), and a link to the project previews with its share image. A project is normally closed for voters while its contestants register, and a caller who can read no settings row of a closed project (anon, or a signed-in caller holding no grant there) gets those values from this function. SECURITY DEFINER is what lets it read past the row-level security of public.app_settings.
--
-- Returns one object with exactly four settings values, placed at their storage paths: `access.contestantApp`, `access.contestantEditing`, `contestantApp.servedEntityTypes` and `analytics.trackEvents`; and a `customization` object with exactly nine branding members of the `customization` column: `theme`, `font`, `favicon`, `publisherLogo`, `publisherName`, `poster`, `contestantPoster`, `adminPoster` and `shareImage`. Null where unset. It never returns the row, and no other member of either column is reachable through it: the translation overrides, the FAQ and the partner logos may hold content not yet published.
--
-- The caller validates the values: it removes repeats, puts each list in canonical order and refuses a value of another shape, and it validates the branding members exactly as it validates those of a readable row, the schema first and then the theme's contrast. So a value is returned as stored when its shape is one the caller can accept: a boolean or a JSON null for the app's gate and the tracking switch, one of the words private.contestant_editing_in accepts or a JSON null for contestant editing, and for the served entity types a value private.contestant_app_served_entity_types_valid accepts, which it does not beside a `contestantApp` member the schema does not know, so that case is answered "invalid" just as the read of an open project's row drops the member. A branding member is returned as stored when it is an object, and the favicon, the publisher logo and the four poster images, which the schema lets be null, also when it is a JSON null. Any other value is answered as the JSON string "invalid", which the caller refuses as it would refuse the stored value, so nothing stored under it leaves the database. Nothing validates the columns on write, so a stored value may hold anything.
--
-- It is no existence oracle: a project with no settings row, a project that declares none of the four values and none of the nine branding members, and an id that names no project all answer the same all-null object.
--------------------------------------------------------------------------------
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
      'trackEvents', CASE WHEN a.track_events IS NULL OR jsonb_typeof(a.track_events) IN ('boolean', 'null') THEN a.track_events ELSE '"invalid"'::jsonb END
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

--------------------------------------------------------------------------------
-- account_access_mail_settings: the settings the account-access mails read
--
-- Answers `{"defaultLocale": <projects.default_locale>, "overrides": {<key>: {<locale>: <text>}}, "branding": {"lightTheme": <object>, "lightLogoPath": <text>}}` for a project, or NULL for an unknown project. `overrides` holds only the translation overrides the account-access mails read, `dynamic.appName` and the keys starting `accountAccess.`, from `app_settings.customization.translationOverrides`; each is an object of locale to text, so a value that is not an object is left out, a member that is not a string is dropped and an object left empty is dropped. A project with no settings row or no overrides answers an empty `overrides` object.
--
-- `branding` holds what the mails are drawn in: `lightTheme` is the light theme's inputs, `customization.theme.light`, when it is an object, and `lightLogoPath` is the light logo's storage path, `customization.publisherLogo.path`, when it is a string. Each is JSON null otherwise, a project with no settings row included. Only the JSON types are checked here; the Edge Function validates the colours and the path before it uses them. Nothing else of the customisation is answered: not the dark theme, the font, the favicon, the dark logo, the posters or the publisher name.
--
-- Its callers are the service-role clients of the account-access and contestant-admin Edge Functions; both use `branding`. No API role needs it, so EXECUTE is the service role's alone; it runs with its caller's rights, which read both tables past row-level security.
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
            'lightTheme', CASE WHEN jsonb_typeof(b.customization #> '{theme,light}') = 'object' THEN b.customization #> '{theme,light}' END,
            'lightLogoPath', CASE WHEN jsonb_typeof(b.customization #> '{publisherLogo,path}') = 'string' THEN b.customization #> '{publisherLogo,path}' END
          )
        FROM (
          SELECT (SELECT s.customization FROM public.app_settings s WHERE s.project_id = pr.id) AS customization
        ) b
      )
    )
  FROM public.projects pr
  WHERE pr.id = p_project_id;
$$;
