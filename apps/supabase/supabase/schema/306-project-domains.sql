-- Project domains: the hosts a project is served at, the one lookup from a host to its project (public.project_for_host) and the one from a project to the host its own links use (public.project_primary_host)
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
-- private.subdomain_label_refusal: why no project may take a label under the tenant zone, or NULL when one may
--
-- `OV101` for what is not one lower-case DNS label of at most 63 characters. `OV102` for `www`, `admin`, `auth`, `api`, `origin` or `mail`, which no project may take in any deployment, and for one of the deployment's `reserved_subdomains`. Whether another project has the host is not asked.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.subdomain_label_refusal (p_label text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN p_label ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$' IS NOT TRUE THEN 'OV101'
    WHEN p_label = ANY (ARRAY['www', 'admin', 'auth', 'api', 'origin', 'mail']) THEN 'OV102'
    WHEN EXISTS (SELECT 1 FROM private.deployment_settings s WHERE p_label = ANY (s.reserved_subdomains)) THEN 'OV102'
  END;
$$;

REVOKE
EXECUTE ON FUNCTION private.subdomain_label_refusal (text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- validate_project_domain: the label, zone and primary rules of a written host
--
-- A `subdomain` host, when it is inserted or its host or kind changes, must be exactly one lower-case DNS label of at most 63 characters, a dot and the tenant zone. It is refused with OV103 while the deployment has no tenant zone, with OV101 when it is not that shape, and with OV102 when the label is reserved (private.subdomain_label_refusal). A `custom` host meets only the table's shape check.
--
-- On insert `verified_at` is set to now() for a subdomain host, which the zone's wildcard record already reaches, and to NULL for a custom host, whatever the statement said. An update leaves it as given.
--
-- Primary rules. A project's first host is primary whatever the statement said. A host that arrives in a project with hosts locks one of them until its transaction ends, so that host cannot be deleted before the new one is visible to enforce_project_domain_primary. A host written as primary demotes the project's current primary first. Changing `is_primary` from true to false directly is refused with OV104, and so is moving the primary host to another project while its project has other hosts.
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
  v_label text;
  v_refusal text;
  v_arrives boolean;
  v_first boolean := false;
BEGIN
  IF TG_OP = 'UPDATE' AND pg_trigger_depth() > 1 AND OLD.is_primary AND NOT NEW.is_primary THEN
    RETURN NEW;
  END IF;

  IF NEW.kind = 'subdomain'
    AND (TG_OP = 'INSERT' OR NEW.host IS DISTINCT FROM OLD.host OR NEW.kind IS DISTINCT FROM OLD.kind)
  THEN
    SELECT s.tenant_zone INTO v_zone FROM private.deployment_settings s;

    IF v_zone IS NULL THEN
      RAISE EXCEPTION 'project_domains: a subdomain host is refused while the deployment has no tenant zone'
        USING ERRCODE = 'OV103';
    END IF;

    IF right(NEW.host, length(v_zone) + 1) IS DISTINCT FROM '.' || v_zone THEN
      RAISE EXCEPTION 'project_domains: a subdomain host must be one lower-case DNS label under the tenant zone'
        USING ERRCODE = 'OV101';
    END IF;

    v_label := left(NEW.host, length(NEW.host) - length(v_zone) - 1);

    v_refusal := private.subdomain_label_refusal(v_label);
    IF v_refusal = 'OV101' THEN
      RAISE EXCEPTION 'project_domains: a subdomain host must be one lower-case DNS label under the tenant zone'
        USING ERRCODE = 'OV101';
    END IF;

    IF v_refusal = 'OV102' THEN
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

  -- The lock makes a delete of that host wait for this transaction, and this statement wait for a delete already in flight, so a project never loses its last other host while this one arrives as not primary.
  IF v_arrives THEN
    PERFORM 1
    FROM public.project_domains d
    WHERE d.project_id = NEW.project_id AND (TG_OP = 'INSERT' OR d.host <> OLD.host)
    LIMIT 1
    FOR KEY SHARE;

    v_first := NOT FOUND;
  END IF;

  IF v_first THEN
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
-- The one lookup from a request's host to its project. The frontend server calls it with the anon key. `anon` cannot read public.project_domains, so SECURITY DEFINER is what lets a caller learn this one column.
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

-- The frontend server asks over PostgREST with the anon client, and a signed-in browser may ask as authenticated, so the grant is declared here rather than inherited from default privileges. 85-project-domains.test.sql asserts both rights.
GRANT
EXECUTE ON FUNCTION public.project_for_host (text) TO anon,
authenticated;

--------------------------------------------------------------------------------
-- project_primary_host: the host a project's own links use
--
-- The Edge Functions build a project's mailed links on this host in a multi-project deployment. Answers the project's primary host when it is verified and the project is not archived; NULL for an unverified primary, a project with no host, an archived project, an unknown project and a NULL argument. A suspended project's host is answered, as public.project_for_host resolves it.
--
-- Its callers are the Edge Functions' service-role clients. The service role reads both tables itself, so the function runs with its caller's rights and EXECUTE is the service role's alone.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.project_primary_host (p_project_id uuid) RETURNS text LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT d.host
  FROM public.project_domains d
  JOIN public.projects p ON p.id = d.project_id
  WHERE d.project_id = p_project_id
    AND d.is_primary
    AND d.verified_at IS NOT NULL
    AND p.status <> 'archived';
$$;

-- service_role only: Supabase's default privileges grant EXECUTE on every new public function to anon and authenticated, so the REVOKE names them as well as PUBLIC. 97-project-primary-host.test.sql asserts the refusals.
REVOKE
EXECUTE ON FUNCTION public.project_primary_host (uuid)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.project_primary_host (uuid) TO service_role;
