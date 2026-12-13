--------------------------------------------------------------------------------
-- Tenancy data model
--
-- WHAT IT ADDS. The enum types public.project_status (`active`, `suspended`, `archived`) and public.project_domain_kind (`subdomain`, `custom`). The column public.projects.status, NOT NULL and `active` by default, which is outside the UPDATE column grant of `authenticated`. private.dns_labels_valid(text[]), IMMUTABLE, executable by the owner alone. Three columns of private.deployment_settings, each with a CHECK: `tenant_zone`, NULL or a lower-case host; `reserved_subdomains`, a list of lower-case DNS labels, empty by default; and `default_served_entity_types`, a valid `contestantApp.servedEntityTypes`, candidates with no registration mode by default.
--
-- WHAT IT LEAVES. Every existing row: a project reads `active` and the settings row takes the three defaults. Every policy, grant and function, and every other table.
--------------------------------------------------------------------------------
CREATE TYPE public.project_status AS ENUM('active', 'suspended', 'archived');

CREATE TYPE public.project_domain_kind AS ENUM('subdomain', 'custom');

ALTER TABLE public.projects
ADD COLUMN status public.project_status NOT NULL DEFAULT 'active';

CREATE OR REPLACE FUNCTION private.dns_labels_valid (p_labels text[]) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM unnest(p_labels) AS l (label)
    WHERE l.label IS NULL OR l.label !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.dns_labels_valid (text[])
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

ALTER TABLE private.deployment_settings
ADD COLUMN tenant_zone text CONSTRAINT deployment_settings_tenant_zone_check CHECK (
  length(tenant_zone) <= 253
  AND tenant_zone ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$'
),
ADD COLUMN reserved_subdomains text[] NOT NULL DEFAULT '{}' CONSTRAINT deployment_settings_reserved_subdomains_check CHECK (private.dns_labels_valid (reserved_subdomains)),
ADD COLUMN default_served_entity_types jsonb NOT NULL DEFAULT '{"candidate": {"registrationModes": []}}' CONSTRAINT deployment_settings_default_served_entity_types_check CHECK (
  jsonb_typeof(default_served_entity_types) = 'object'
  AND private.contestant_app_served_entity_types_valid (
    jsonb_build_object(
      'contestantApp',
      jsonb_build_object('servedEntityTypes', default_served_entity_types)
    )
  )
);
