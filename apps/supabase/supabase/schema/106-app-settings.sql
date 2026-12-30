-- App settings: per-project application settings stored as JSONB
--
-- One row per project, enforced by UNIQUE constraint on project_id.
-- 312-app-settings-shape.sql holds what a write changes to the shape the app reads.
CREATE TABLE public.app_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL UNIQUE REFERENCES public.projects (id) ON DELETE CASCADE,
  -- `StoredSettings` from @openvaa/app-shared, the stored form of `DynamicSettings`; the Supabase data provider merges it over the shipped defaults.
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- `StoredCustomization` from @openvaa/app-shared: the project's branding (theme, font and image paths), localized publisher copy, translation overrides and the contestant-app FAQ.
  customization jsonb DEFAULT '{}'::jsonb,
  -- The import key bulk_import matches rows by; unique per project and unchangeable once set (500-external-id.sql).
  external_id text
);

CREATE TRIGGER set_updated_at
BEFORE UPDATE ON public.app_settings FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at ();

--------------------------------------------------------------------------------
-- contestant_app_served_entity_types_valid: is the stored `contestantApp.servedEntityTypes` one the Contestant App accepts?
--
-- `contestantApp.servedEntityTypes` declares both which entity types the Contestant App serves and which registration modes each allows: a type is served when it is a key of the object, and the key's value is `{"registrationModes": [...]}`. True when the member is absent or a JSON null, and when it is an object with at least one key, every key `candidate` or `organization`, every value an object whose only key is `registrationModes`, and every `registrationModes` a list of the strings `identity_provider`, `email` and `code`. False for every other value. False as well when `contestantApp` is an object holding a member other than `questions`, `nominations` and `servedEntityTypes`, such as a leftover `entityTypes`: the stored-settings schema of @openvaa/app-shared is strict at `contestantApp`, so the screens then drop the whole member, valid served entity types with it. What `questions` and `nominations` hold changes nothing, because the schema reads a refused `questions` or `nominations` as absent, and a `contestantApp` that is not an object stores no served entity types, so neither the screens nor the database allow any registration under it. It is that schema for `servedEntityTypes` and for the members beside it, so a value the screens refuse is one the database refuses too.
--
-- get_public_app_settings below answers "invalid" for the member when it is false, and private.registration_mode_allowed_in in 301-auth-functions.sql allows no registration at all.
--
-- It runs as its caller and reads no table. Both callers are definer functions, so no API role holds EXECUTE: the REVOKE here takes away the EXECUTE PostgreSQL gives PUBLIC on every new function, and 301-auth-functions.sql revokes what its grant on the `private` schema gives.
--------------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS private;

CREATE OR REPLACE FUNCTION private.contestant_app_served_entity_types_valid (p_settings jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  -- CASE is nested wherever a JSON function needs a value of one type, so it never sees another.
  SELECT CASE
    WHEN CASE WHEN jsonb_typeof(c.root) = 'object' THEN c.root - 'questions' - 'nominations' - 'servedEntityTypes' <> '{}'::jsonb ELSE false END THEN false
    WHEN c.served IS NULL OR jsonb_typeof(c.served) = 'null' THEN true
    WHEN jsonb_typeof(c.served) <> 'object' THEN false
    ELSE c.served <> '{}'::jsonb AND NOT EXISTS (
      SELECT 1 FROM jsonb_each(c.served) t
      WHERE t.key NOT IN ('candidate', 'organization')
        OR CASE
          WHEN jsonb_typeof(t.value) <> 'object' THEN true
          WHEN t.value - 'registrationModes' <> '{}'::jsonb THEN true
          WHEN jsonb_typeof(t.value -> 'registrationModes') IS DISTINCT FROM 'array' THEN true
          ELSE EXISTS (
            SELECT 1 FROM jsonb_array_elements(t.value -> 'registrationModes') m
            WHERE jsonb_typeof(m) <> 'string' OR (m #>> '{}') NOT IN ('identity_provider', 'email', 'code')
          )
        END
    )
  END
  FROM (SELECT p_settings -> 'contestantApp' AS root, p_settings #> '{contestantApp,servedEntityTypes}' AS served) c;
$$;

REVOKE
EXECUTE ON FUNCTION private.contestant_app_served_entity_types_valid (jsonb)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- contestant_editing_in: the stored `access.contestantEditing`, when it is one of its three words
--
-- Answers `open`, `nominationsLocked` or `locked` when the settings hold that JSON string at `access.contestantEditing`, and NULL for every other value: a missing key, a JSON null, another string, a value of another type and an `access` member that is not an object. Each reader decides what NULL means for it: private.project_contestant_editing reads it as `open`, private.registration_mode_allowed_in and storage_path_can (400-storage.sql) refuse only on `locked`, and get_public_app_settings below answers "invalid" for a stored value that is neither a word nor null.
--
-- It runs as its caller and reads no table, so storage_path_can can ask it without nesting a definer call. Its callers are definer functions, so no API role holds EXECUTE: the REVOKE here takes away the EXECUTE PostgreSQL gives PUBLIC on every new function, and 301-auth-functions.sql revokes what its grant on the `private` schema gives.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.contestant_editing_in (p_settings jsonb) RETURNS text LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN p_settings #> '{access,contestantEditing}' IN ('"open"'::jsonb, '"nominationsLocked"'::jsonb, '"locked"'::jsonb)
      THEN p_settings #>> '{access,contestantEditing}'
  END;
$$;

REVOKE
EXECUTE ON FUNCTION private.contestant_editing_in (jsonb)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- get_public_app_settings: what may any visitor know about a project's Contestant app and its branding?
--
-- The entry screens of the Contestant app need eight stored settings values before anyone has signed in: whether the app is accessible, how far contestants may edit their entities, which entity types it serves with the registration modes each allows, whether the footer shows the OpenVAA credit, and the project's four analytics settings, so that the sign-in screen follows the stored tracking switch, the stored analytics switch and the stored consent and visit-id modes rather than the shipped defaults. The privacy page, which a visitor reaches from those screens, needs the publisher's privacy details, the `privacy` group. The entry screens of the Contestant app and the Admin app are also drawn in the project's branding: its theme, its font, its favicon, and its publisher logo with the publisher name that is the logo's accessible name. They also show the project's posters (the Voter App's, the Contestant App's and the Admin App's) and its partner logos, and a link to the project previews with its share image. A project is normally closed for voters while its contestants register, and a caller who can read no settings row of a closed project (anon, or a signed-in caller holding no grant there) gets those values from this function. The analytics relay reads the same function for every project, open or closed, so the browser and the server apply one answer of the project. SECURITY DEFINER is what lets it read past the row-level security of public.app_settings.
--
-- Returns one object with exactly eight settings values, placed at their storage paths: `access.contestantApp`, `access.contestantEditing`, `contestantApp.servedEntityTypes`, `analytics.trackEvents`, `analytics.enabled`, `analytics.consentMode`, `analytics.visitIdMode` and `footer.showCredit`; the whole `privacy` group, every member of which the privacy page publishes; and a `customization` object with exactly ten branding members of the `customization` column: `theme`, `font`, `favicon`, `publisherLogo`, `publisherName`, `poster`, `contestantPoster`, `adminPoster`, `shareImage` and `partnerLogos`. Null where unset. It never returns the row, and no other member of either column, no other member of `analytics` included, is reachable through it: the translation overrides and the FAQ may hold content not yet published.
--
-- The caller validates the values: it removes repeats, puts each list in canonical order and refuses a value of another shape, and it validates the branding members exactly as it validates those of a readable row, the schema first and then the theme's contrast. So a value is returned as stored when its shape is one the caller can accept: a boolean or a JSON null for the app's gate, the tracking switch, the analytics switch and the credit; `gated`, `free` or a JSON null for the consent mode; `memory`, `none` or a JSON null for the visit-id mode; one of the words private.contestant_editing_in accepts or a JSON null for contestant editing; an object for the `privacy` group; and for the served entity types a value private.contestant_app_served_entity_types_valid accepts, which it does not beside a `contestantApp` member the schema does not know, so that case is answered "invalid" just as the read of an open project's row drops the member. A branding member is returned as stored when it is an object, the partner logos when they are an array, and the favicon, the publisher logo and the four poster images, which the schema lets be null, also when it is a JSON null; partner logos stored as a JSON null are answered null too, which the caller reads as unset. Any other value is answered as the JSON string "invalid", which the caller refuses as it would refuse the stored value, so nothing stored under it leaves the database. A row older than the check on writes (312-app-settings-shape.sql) may hold anything.
--
-- It is no existence oracle: a project with no settings row, a project that declares none of the eight values, no `privacy` group and none of the ten branding members, and an id that names no project all answer the same all-null object.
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
        v.settings #> '{analytics,enabled}' AS analytics_enabled,
        v.settings #> '{analytics,consentMode}' AS consent_mode,
        v.settings #> '{analytics,visitIdMode}' AS visit_id_mode,
        v.settings #> '{footer,showCredit}' AS show_credit,
        v.settings -> 'privacy' AS privacy,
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
    'footer', jsonb_build_object(
      'showCredit', CASE WHEN a.show_credit IS NULL OR jsonb_typeof(a.show_credit) IN ('boolean', 'null') THEN a.show_credit ELSE '"invalid"'::jsonb END
    ),
    'privacy', CASE WHEN a.privacy IS NULL OR jsonb_typeof(a.privacy) = 'object' THEN a.privacy ELSE '"invalid"'::jsonb END,
    'customization', (
      SELECT
        jsonb_object_agg(
          m.key,
          CASE WHEN m.value IS NULL OR jsonb_typeof(m.value) = m.shape OR (m.nullable AND jsonb_typeof(m.value) = 'null') THEN m.value ELSE '"invalid"'::jsonb END
        )
      FROM (
        SELECT k.key, k.shape, k.nullable, a.customization -> k.key AS value
        FROM (
          VALUES
            ('theme', 'object', false),
            ('font', 'object', false),
            ('publisherName', 'object', false),
            ('favicon', 'object', true),
            ('publisherLogo', 'object', true),
            ('poster', 'object', true),
            ('contestantPoster', 'object', true),
            ('adminPoster', 'object', true),
            ('shareImage', 'object', true),
            ('partnerLogos', 'array', true)
        ) AS k (key, shape, nullable)
      ) m
    )
  )
  FROM stored a;
$$;

-- The frontend adapter calls this function over PostgREST, as anon and as authenticated, when the caller can read no settings row of a closed project, so the grant is declared here rather than inherited from default privileges. 38-get-public-app-settings.test.sql asserts both rights.
GRANT
EXECUTE ON FUNCTION public.get_public_app_settings (uuid) TO anon,
authenticated;
