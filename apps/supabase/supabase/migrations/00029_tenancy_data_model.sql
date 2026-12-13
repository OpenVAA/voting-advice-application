--------------------------------------------------------------------------------
-- Tenancy data model
--
-- WHAT IT ADDS. The enum types public.project_status (`active`, `suspended`, `archived`) and public.project_domain_kind (`subdomain`, `custom`). The column public.projects.status, NOT NULL and `active` by default, which is outside the UPDATE column grant of `authenticated`. private.dns_labels_valid(text[]), IMMUTABLE, executable by the owner alone. Three columns of private.deployment_settings, each with a CHECK: `tenant_zone`, NULL or a lower-case host; `reserved_subdomains`, a list of lower-case DNS labels, empty by default; and `default_served_entity_types`, a valid `contestantApp.servedEntityTypes`, candidates with no registration mode by default. The table public.project_domains, which maps a unique lower-case host to one project with a kind, one primary host per project and `verified_at`, with its two indexes, its `set_updated_at` trigger, private.project_domain_reserved_labels(), the SECURITY DEFINER trigger functions public.validate_project_domain() (BEFORE INSERT OR UPDATE; refusals OV101, OV102, OV103 and OV104) and public.enforce_project_domain_primary() (BEFORE DELETE; OV104), row-level security with four policies for `authenticated` and none for `anon`, and its grants: `authenticated` reads, deletes, inserts `host`, `project_id`, `kind` and `is_primary` and updates `is_primary`; the service role reads; `anon` holds nothing. public.project_for_host(text), STABLE and SECURITY DEFINER with EXECUTE for `anon` and `authenticated`: the project of a verified host whose project is not archived, with the argument trimmed, lower-cased and stripped of its port and trailing dots, and NULL otherwise.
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

--------------------------------------------------------------------------------
-- Project domains: the hosts a project is served at, and the one lookup from a host to its project
--
-- `public.project_domains` maps a host to exactly one project. A `subdomain` host is one label under the deployment's tenant zone (`private.deployment_settings.tenant_zone`) and is verified when it is written; a `custom` host is any other host and is unverified until the owner sets `verified_at`. A project that has any host has exactly one primary host.
--
-- Who may do what. An account admin of the project's account and a global admin insert a subdomain host, promote a host to primary and delete a host. A project admin reads its project's hosts and writes none. A project editor, a signed-in user with no grant and `anon` read nothing: the table deliberately has no `anon` policy and `anon` holds no privilege on it, so an anonymous caller learns a host's project only through `public.project_for_host`. The service role reads and does not write. `verified_at` is in no column grant, so no API role verifies a host.
--
-- The read asks `project.edit_project_settings` and the writes ask `account.manage_projects` of the project's account, so the two permission sets stay apart.
CREATE TABLE public.project_domains (
  -- Lower-case, with no port and no trailing dot.
  host text PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  kind public.project_domain_kind NOT NULL,
  -- The host the project's own links use. The triggers below keep exactly one per project.
  is_primary boolean NOT NULL DEFAULT false,
  -- When the host was shown to reach this deployment. An unverified host resolves to no project.
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT project_domains_host_shape_check CHECK (
    length(host) <= 253
    AND host ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$'
  )
);

-- At most one primary host per project. The validation trigger demotes the current primary before a new one is written, so a promotion never meets this index.
CREATE UNIQUE INDEX project_domains_one_primary_key ON public.project_domains (project_id)
WHERE
  is_primary;

CREATE INDEX idx_project_domains_project_id ON public.project_domains (project_id);

CREATE TRIGGER set_updated_at
BEFORE UPDATE ON public.project_domains FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at ();

--------------------------------------------------------------------------------
-- project_domain_reserved_labels: the labels no project may take in any deployment
--
-- The deployment adds its own in `private.deployment_settings.reserved_subdomains`. Only the SECURITY DEFINER trigger function below calls it, so no API role holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.project_domain_reserved_labels () RETURNS text[] LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT ARRAY['www', 'admin', 'auth', 'api', 'origin', 'mail'];
$$;

REVOKE
EXECUTE ON FUNCTION private.project_domain_reserved_labels ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- validate_project_domain: the label, zone and primary rules of a written host
--
-- A `subdomain` host, when it is inserted or its host or kind changes, must be exactly one lower-case DNS label of at most 63 characters, a dot and the tenant zone. It is refused with OV103 while the deployment has no tenant zone, with OV101 when it is not that shape, and with OV102 when the label is one of private.project_domain_reserved_labels() or of the deployment's `reserved_subdomains`. A `custom` host meets only the table's shape check.
--
-- On insert `verified_at` is set to now() for a subdomain host, which the zone's wildcard record already reaches, and to NULL for a custom host, whatever the statement said. An update leaves it as given.
--
-- Primary rules. A project's first host is primary whatever the statement said. A host written as primary demotes the project's current primary first. Changing `is_primary` from true to false directly is refused with OV104, and so is moving the primary host to another project while its project has other hosts.
--
-- The demotion is an UPDATE of this table, so it fires this trigger one level down. It is told apart from a client's own demotion by pg_trigger_depth(), which counts the triggers on the stack and which no statement can set.
--
-- SECURITY DEFINER because it reads private.deployment_settings, which no API role can read, and writes rows of the project the caller may not be able to update.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_project_domain () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_zone text;
  v_reserved text[];
  v_label text;
  v_arrives boolean;
BEGIN
  IF TG_OP = 'UPDATE' AND pg_trigger_depth() > 1 AND OLD.is_primary AND NOT NEW.is_primary THEN
    RETURN NEW;
  END IF;

  IF NEW.kind = 'subdomain'
    AND (TG_OP = 'INSERT' OR NEW.host IS DISTINCT FROM OLD.host OR NEW.kind IS DISTINCT FROM OLD.kind)
  THEN
    SELECT s.tenant_zone, s.reserved_subdomains INTO v_zone, v_reserved FROM private.deployment_settings s;

    IF v_zone IS NULL THEN
      RAISE EXCEPTION 'project_domains: a subdomain host is refused while the deployment has no tenant zone'
        USING ERRCODE = 'OV103';
    END IF;

    IF right(NEW.host, length(v_zone) + 1) IS DISTINCT FROM '.' || v_zone THEN
      RAISE EXCEPTION 'project_domains: a subdomain host must be one lower-case DNS label under the tenant zone'
        USING ERRCODE = 'OV101';
    END IF;

    v_label := left(NEW.host, length(NEW.host) - length(v_zone) - 1);

    IF v_label !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$' THEN
      RAISE EXCEPTION 'project_domains: a subdomain host must be one lower-case DNS label under the tenant zone'
        USING ERRCODE = 'OV101';
    END IF;

    IF v_label = ANY (private.project_domain_reserved_labels()) OR v_label = ANY (COALESCE(v_reserved, '{}')) THEN
      RAISE EXCEPTION 'project_domains: the label "%" is reserved', v_label
        USING ERRCODE = 'OV102';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.verified_at := CASE WHEN NEW.kind = 'subdomain' THEN now() END;
  END IF;

  -- True when the row comes into NEW.project_id with this statement: an insert, or a move from another project.
  v_arrives := TG_OP = 'INSERT' OR NEW.project_id IS DISTINCT FROM OLD.project_id;

  IF TG_OP = 'UPDATE' AND OLD.is_primary THEN
    IF NOT v_arrives AND NOT NEW.is_primary THEN
      RAISE EXCEPTION 'project_domains: the primary host cannot be demoted; promote another host instead'
        USING ERRCODE = 'OV104';
    END IF;

    IF v_arrives AND EXISTS (
      SELECT 1 FROM public.project_domains d WHERE d.project_id = OLD.project_id AND d.host <> OLD.host
    ) THEN
      RAISE EXCEPTION 'project_domains: the primary host cannot leave its project while the project has other hosts'
        USING ERRCODE = 'OV104';
    END IF;
  END IF;

  IF v_arrives AND NOT EXISTS (
    SELECT 1 FROM public.project_domains d
    WHERE d.project_id = NEW.project_id AND (TG_OP = 'INSERT' OR d.host <> OLD.host)
  ) THEN
    NEW.is_primary := true;
  ELSIF NEW.is_primary AND (v_arrives OR NOT OLD.is_primary) THEN
    UPDATE public.project_domains d
    SET is_primary = false
    WHERE d.project_id = NEW.project_id
      AND d.is_primary
      AND (TG_OP = 'INSERT' OR d.host <> OLD.host);
  END IF;

  RETURN NEW;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.validate_project_domain ()
FROM
  PUBLIC,
  anon,
  authenticated;

CREATE TRIGGER validate_project_domain
BEFORE INSERT OR UPDATE ON public.project_domains FOR EACH ROW
EXECUTE FUNCTION public.validate_project_domain ();

--------------------------------------------------------------------------------
-- enforce_project_domain_primary: a project that has hosts keeps its primary
--
-- Refuses, with OV104, the delete of a primary host while its project has another host. It passes when the project row itself is gone, so the cascade of a project's or an account's delete is never refused.
--
-- SECURITY DEFINER so that the answer does not depend on which rows of public.projects and of this table the caller can read.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_project_domain_primary () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF OLD.is_primary
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = OLD.project_id)
    AND EXISTS (SELECT 1 FROM public.project_domains d WHERE d.project_id = OLD.project_id AND d.host <> OLD.host)
  THEN
    RAISE EXCEPTION 'project_domains: the primary host cannot be deleted while the project has other hosts'
      USING ERRCODE = 'OV104';
  END IF;

  RETURN OLD;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.enforce_project_domain_primary ()
FROM
  PUBLIC,
  anon,
  authenticated;

CREATE TRIGGER enforce_project_domain_primary
BEFORE DELETE ON public.project_domains FOR EACH ROW
EXECUTE FUNCTION public.enforce_project_domain_primary ();

--------------------------------------------------------------------------------
-- RLS and privileges on project_domains
--
-- Default privileges give every API role every right on a new `public` table, so all of them are revoked first and each right is then granted by name.
--------------------------------------------------------------------------------
ALTER TABLE public.project_domains ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated_select_project_domains" ON public.project_domains FOR
SELECT
  TO authenticated USING (
    (
      SELECT
        user_can (
          'project',
          project_id,
          'project.edit_project_settings'
        )
    )
  );

CREATE POLICY "admin_insert_project_domains" ON public.project_domains FOR INSERT TO authenticated
WITH
  CHECK (
    kind = 'subdomain'
    AND (
      SELECT
        user_can (
          'account',
          private.project_account_id (project_id),
          'account.manage_projects'
        )
    )
  );

CREATE POLICY "admin_update_project_domains" ON public.project_domains
FOR UPDATE
  TO authenticated USING (
    (
      SELECT
        user_can (
          'account',
          private.project_account_id (project_id),
          'account.manage_projects'
        )
    )
  )
WITH
  CHECK (
    (
      SELECT
        user_can (
          'account',
          private.project_account_id (project_id),
          'account.manage_projects'
        )
    )
  );

CREATE POLICY "admin_delete_project_domains" ON public.project_domains FOR DELETE TO authenticated USING (
  (
    SELECT
      user_can (
        'account',
        private.project_account_id (project_id),
        'account.manage_projects'
      )
  )
);

REVOKE ALL ON TABLE public.project_domains
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

GRANT
SELECT
,
  DELETE ON TABLE public.project_domains TO authenticated;

GRANT INSERT (host, project_id, kind, is_primary) ON TABLE public.project_domains TO authenticated;

GRANT
UPDATE (is_primary) ON TABLE public.project_domains TO authenticated;

GRANT
SELECT
  ON TABLE public.project_domains TO service_role;

--------------------------------------------------------------------------------
-- project_for_host: the project a host serves
--
-- The one lookup from a request's host to its project. The frontend server calls it with the anon key and the Edge Functions call it too. `anon` cannot read public.project_domains, so SECURITY DEFINER is what lets a caller learn this one column.
--
-- It normalises the host itself, so its callers cannot disagree: the argument is trimmed, lower-cased, cut at the first colon and stripped of trailing dots before it is compared with the stored host.
--
-- Answers NULL alike for an unknown host, a host that is not verified and a host of an archived project, and for a NULL or empty argument. A suspended project still resolves, because it serves its closed page at its host.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.project_for_host (p_host text) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT d.project_id
  FROM public.project_domains d
  JOIN public.projects p ON p.id = d.project_id
  WHERE d.host = rtrim(split_part(lower(btrim(p_host)), ':', 1), '.')
    AND d.verified_at IS NOT NULL
    AND p.status <> 'archived';
$$;

-- The frontend server asks over PostgREST with the anon client, and a signed-in browser may ask as authenticated, so the grant is declared here rather than inherited from default privileges. 80-project-domains.test.sql asserts both rights.
GRANT
EXECUTE ON FUNCTION public.project_for_host (text) TO anon,
authenticated;
