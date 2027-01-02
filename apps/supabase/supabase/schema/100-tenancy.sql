-- Multi-tenant foundation: accounts and projects
--
-- All content tables reference projects via project_id FK with ON DELETE CASCADE.
CREATE TABLE public.accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Plain text, not a localized string.
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER set_updated_at
BEFORE UPDATE ON public.accounts FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at ();

--------------------------------------------------------------------------------
-- project_locales_valid: is this a locale subset a project may store?
--
-- True for a NULL list, which stores no subset. Otherwise the list has at least one entry, no NULL entry and no repeat, every entry is a well-formed locale code (two or three lower-case letters, optionally a hyphen and two upper-case letters), and the project's default locale is one of them. It is the CHECK of public.projects.locales.
--
-- Only the shape of a code is checked here. Whether a code is one the application supports is decided where that list is known, outside the database.
--
-- A CHECK runs its function as the role that writes the row, and `authenticated` and `service_role` both write public.projects through the table, so the API roles hold EXECUTE.
--------------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS private;

CREATE OR REPLACE FUNCTION private.project_locales_valid (p_locales text[], p_default_locale text) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT p_locales IS NULL OR COALESCE(
    cardinality(p_locales) > 0
    AND array_ndims(p_locales) = 1
    AND NOT EXISTS (
      SELECT 1 FROM unnest(p_locales) AS l (code)
      WHERE l.code IS NULL OR l.code !~ '^[a-z]{2,3}(-[A-Z]{2})?$'
    )
    AND (SELECT count(DISTINCT l.code) FROM unnest(p_locales) AS l (code)) = cardinality(p_locales)
    AND p_default_locale = ANY (p_locales),
    false
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.project_locales_valid (text[], text)
FROM
  PUBLIC;

GRANT
EXECUTE ON FUNCTION private.project_locales_valid (text[], text) TO anon,
authenticated,
service_role;

--------------------------------------------------------------------------------
-- feature_keywords_valid: is this a feature list a project or a deployment may store?
--
-- True when the list has no NULL entry and no repeat and every entry is a keyword of one lower-case letter followed by at most 31 lower-case letters, digits, underscores and hyphens, the rule `FEATURE_KEYWORD_PATTERN` states in @openvaa/app-shared. An empty list is valid; a NULL list is not, so a nullable column states its own NULL case. It is the CHECK of public.projects.features and of private.deployment_settings.default_features.
--
-- Only the shape of a keyword is checked here. Which keywords the application knows is decided outside the database, so a new keyword needs no schema change.
--
-- A CHECK runs its function as the role that writes the row, and `authenticated` and `service_role` both write public.projects through the table, so the API roles hold EXECUTE.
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

CREATE TABLE public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts (id) ON DELETE CASCADE,
  -- Plain text, not a localized string.
  name text NOT NULL,
  -- The locale code a localized string falls back to when it has no entry for the requested locale.
  default_locale text NOT NULL DEFAULT 'en',
  -- Whether voters can read the project: an anonymous reader sees a row only when this is true, its nomination is confirmed, and so are the entity it nominates and every nomination above it with its entity. A test contestant's row (`is_test`) is seen only by a request whose preview link opens the project. Defaults to false so a new project is not public. seed.sql sets it to true on the local stack's project, and SupabaseAdminClient.ensureProject on the project it ensures. A deployment's project row, this column included, is written by the bootstrap script `infra/scripts/bootstrap.sql`.
  open_for_voters boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- The lifecycle state, which an admin of the project's account or a global admin sets through public.set_project_status, separate from `open_for_voters`, which stays the project admin's switch. No API role writes it through the table: it is outside both the UPDATE and the INSERT column grant.
  status public.project_status NOT NULL DEFAULT 'active',
  -- The locales the project offers, out of those the application supports. NULL stores no subset, and every supported locale is offered. A stored list always holds `default_locale`. No API role writes it through the table: it is outside both the UPDATE and the INSERT column grant.
  locales text[],
  -- The project's enabled feature keywords. NULL follows the deployment's `default_features`. Its only writer for an API role is public.set_project_features: it is outside both the UPDATE and the INSERT column grant, so a new project starts with NULL.
  features text[],
  -- The steps of getting started that are marked as done rather than read off the project's rows: those an administrator marks by hand and those the setup marks when it saves them, each a name the application chooses. Its only writer for an API role is public.mark_getting_started_step: it is outside both the UPDATE and the INSERT column grant.
  getting_started_done text[] NOT NULL DEFAULT '{}',
  CONSTRAINT projects_locales_check CHECK (
    private.project_locales_valid (locales, default_locale)
  ),
  CONSTRAINT projects_features_check CHECK (
    features IS NULL
    OR private.feature_keywords_valid (features)
  ),
  CONSTRAINT projects_getting_started_done_check CHECK (
    cardinality(getting_started_done) <= 32
    AND private.feature_keywords_valid (getting_started_done)
  )
);

CREATE TRIGGER set_updated_at
BEFORE UPDATE ON public.projects FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at ();
