--------------------------------------------------------------------------------
-- Per-project settings
--
-- WHAT IT ADDS. private.feature_keywords_valid answers whether a list of feature keywords is one a project or a deployment may store: no NULL entry, no repeat, every entry one lower-case letter followed by at most 31 lower-case letters, digits, underscores and hyphens, the empty list included; the keywords themselves are not fixed in the database. public.projects gains `features text[]`, appended last and NULL by default, a NULL list following the deployment's default, with projects_features_check refusing a malformed list with 23514. private.deployment_settings gains `default_features text[] NOT NULL DEFAULT '{llm}'`, appended last, with deployment_settings_default_features_check, so the existing row and every project with no list of its own keep `llm` enabled.
--
-- WHAT IT LEAVES. The UPDATE column grant on public.projects, which does not name `features`, so no API role writes the column through the table; public.set_project_status; public.create_project and private.project_create, which do not write the column, so a new project follows the deployment's default.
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

ALTER TABLE private.deployment_settings
ADD COLUMN default_features text[] NOT NULL DEFAULT '{llm}' CONSTRAINT deployment_settings_default_features_check CHECK (private.feature_keywords_valid (default_features));
