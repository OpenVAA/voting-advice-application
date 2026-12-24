--------------------------------------------------------------------------------
-- Tenancy data model
--
-- WHAT IT ADDS. The enum types public.project_status (`active`, `suspended`, `archived`) and public.project_domain_kind (`subdomain`, `custom`). The column public.projects.status, NOT NULL and `active` by default, which is outside the UPDATE column grant of `authenticated`. private.dns_labels_valid(text[]), IMMUTABLE, executable by the owner alone. Three columns of private.deployment_settings, each with a CHECK: `tenant_zone`, NULL or a lower-case host; `reserved_subdomains`, a list of lower-case DNS labels, empty by default; and `default_served_entity_types`, a valid `contestantApp.servedEntityTypes`, candidates with no registration mode by default. The table public.project_domains, which maps a unique lower-case host to one project with a kind, one primary host per project and `verified_at`, with its two indexes, its `set_updated_at` trigger, private.project_domain_reserved_labels(), the SECURITY DEFINER trigger functions public.validate_project_domain() (BEFORE INSERT OR UPDATE; refusals OV101, OV102, OV103 and OV104) and public.enforce_project_domain_primary() (BEFORE DELETE; OV104), row-level security with four policies for `authenticated` and none for `anon`, and its grants: `authenticated` reads, deletes, inserts `host`, `project_id`, `kind` and `is_primary` and updates `is_primary`; the service role reads; `anon` holds nothing. public.project_for_host(text), STABLE and SECURITY DEFINER with EXECUTE for `anon` and `authenticated`: the project of a verified host whose project is not archived, with the argument trimmed, lower-cased and stripped of its port and trailing dots, and NULL otherwise. public.set_project_status(uuid, public.project_status), SECURITY DEFINER with EXECUTE for `authenticated` and not for `anon`: the one writer of `projects.status` for an API role, 42501 unless the caller holds `account.manage_projects` on the project's account, P0002 for a project that does not exist when the caller holds the permission at global scope. The column public.projects.locales, a nullable list of locale codes outside the UPDATE column grant of `authenticated`, with the constraint `projects_locales_check` through private.project_locales_valid(text[], text), IMMUTABLE and executable by `anon`, `authenticated` and `service_role`: NULL stores no subset, and a stored list has at least one entry, no NULL and no repeat, only well-formed codes and the row's `default_locale` among them. private.project_create(uuid, uuid, text, text, text[], boolean, text), executable by the owner alone: it writes a project row, its settings row holding the deployment's `default_served_entity_types`, and with a subdomain its primary host, and leaves a row that exists as it is. public.create_project(uuid, text, text, text[], text), SECURITY DEFINER with EXECUTE for `authenticated` and not for `anon`: 42501 unless the caller holds `account.manage_projects` on the account, P0002 for an account that does not exist, then one call of private.project_create with a new id and `open_for_voters` false.
--
-- WHAT IT CHANGES. Four functions are re-issued with the lifecycle status in their bodies, their signatures and grants unchanged: public.project_open_for_voters answers false, private.project_contestant_editing answers `locked` and private.project_contestant_app_closed answers true for a project whose status is not `active`, and public.storage_path_can refuses an entity-scope write in such a project.
--
-- WHAT IT LEAVES. Every existing row: a project reads `active` and the settings row takes the three defaults. Every policy and every existing grant, every function it does not name, and every other table.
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

-- The frontend server asks over PostgREST with the anon client, and a signed-in browser may ask as authenticated, so the grant is declared here rather than inherited from default privileges. 85-project-domains.test.sql asserts both rights.
GRANT
EXECUTE ON FUNCTION public.project_for_host (text) TO anon,
authenticated;

--------------------------------------------------------------------------------
-- The four functions that read the lifecycle status. Each is described in schema/.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.project_open_for_voters (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (SELECT p.open_for_voters AND p.status = 'active' FROM public.projects p WHERE p.id = p_project_id),
    false
  );
$$;

CREATE OR REPLACE FUNCTION private.project_contestant_editing (p_project_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT COALESCE(
        (SELECT private.contestant_editing_in(s.settings)
           FROM public.app_settings s
          WHERE s.project_id = p.id),
        'open'
      )
      FROM public.projects p
      WHERE p.id = p_project_id
        AND p.status = 'active'
    ),
    'locked'
  );
$$;

CREATE OR REPLACE FUNCTION private.project_contestant_app_closed (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT COALESCE(
        (SELECT s.settings #> '{access,contestantApp}' = 'false'::jsonb
           FROM public.app_settings s
          WHERE s.project_id = p.id),
        false
      )
      FROM public.projects p
      WHERE p.id = p_project_id
        AND p.status = 'active'
    ),
    true
  );
$$;

CREATE OR REPLACE FUNCTION public.storage_path_can (
  p_scope public.grant_scope_type,
  p_project text,
  p_type text,
  p_id text,
  p_verb public.storage_verb
) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_permission public.grant_permission;
  v_project_id uuid;
  v_entity_id uuid;
  v_row_project uuid;
  v_entity_type public.entity_type;
BEGIN
  IF p_scope IS NULL OR p_type IS NULL OR p_verb IS NULL THEN
    RETURN false;
  END IF;

  -- The mapping. Each arm's two permissions are the ones that segment's own table policies ask: the four entity tables ask entity.read_answers / entity.edit_answers at entity scope and project.read_entities / project.edit_entities at project scope; elections, constituencies and constituency_groups ask project.read_structure / project.edit_structure; questions and question_categories ask project.read_structure / project.edit_questions, and project.edit_questions for a read of a draft; nominations ask project.read_entities / project.edit_nominations; and the project-level path is app_settings' own pair, project.read_structure / project.edit_app_settings.
  IF p_scope = 'entity' THEN
    -- Only the four entity tables have an entity-scope answer. The other seven segments are reachable at project scope only, so here they fall through and deny.
    v_permission := CASE
      WHEN p_type IN ('candidates', 'organizations', 'factions', 'alliances') THEN
        (CASE p_verb WHEN 'read' THEN 'entity.read_answers' ELSE 'entity.edit_answers' END)
      ELSE NULL
    END::public.grant_permission;
    v_entity_type := CASE p_type
      WHEN 'candidates' THEN 'candidate'
      WHEN 'organizations' THEN 'organization'
      WHEN 'factions' THEN 'faction'
      WHEN 'alliances' THEN 'alliance'
    END::public.entity_type;
  ELSIF p_scope = 'project' THEN
    v_permission := CASE
      WHEN p_type IN ('candidates', 'organizations', 'factions', 'alliances') THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_entities' ELSE 'project.edit_entities' END)
      WHEN p_type IN ('elections', 'constituencies', 'constituency_groups') THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_structure' ELSE 'project.edit_structure' END)
      WHEN p_type IN ('questions', 'question_categories') THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_structure' ELSE 'project.edit_questions' END)
      WHEN p_type = 'nominations' THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_entities' ELSE 'project.edit_nominations' END)
      WHEN p_type = 'project' THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_structure' ELSE 'project.edit_app_settings' END)
      ELSE NULL
    END::public.grant_permission;
  ELSE
    -- account and global are not scopes a path names. A grant held at either still counts, because user_can asked at project or entity scope reaches down from the scopes above.
    RETURN false;
  END IF;

  -- The fall-through: an unrecognised type segment denies.
  IF v_permission IS NULL THEN
    RETURN false;
  END IF;

  v_project_id := p_project::uuid;

  -- The project-level path names no row, so there is nothing to pair it against.
  IF p_scope = 'project' AND p_type = 'project' THEN
    RETURN public.user_can('project', v_project_id, v_permission);
  END IF;

  v_entity_id := p_id::uuid;

  EXECUTE format('SELECT project_id FROM public.%I WHERE id = $1', p_type)
  INTO v_row_project
  USING v_entity_id;

  -- No row in the table the segment names: the type/id pairing refusal.
  IF v_row_project IS NULL THEN
    RETURN false;
  END IF;

  -- The row exists but lives in another project: the path-forgery refusal.
  IF v_row_project <> v_project_id THEN
    RETURN false;
  END IF;

  IF p_scope = 'entity' THEN
    -- Contestant editing: an entity-scope write is refused while it is `locked` in the project. The setting is read through the invoker helper `private.contestant_editing_in` rather than `private.project_contestant_editing`, so no second definer call is nested in this one.
    IF p_verb = 'write' AND EXISTS (
      SELECT 1
      FROM public.app_settings s
      WHERE s.project_id = v_project_id
        AND private.contestant_editing_in(s.settings) = 'locked'
    ) THEN
      RETURN false;
    END IF;

    -- The lifecycle status: an entity-scope write is refused while the project is not `active`. The status is read inline, like the setting above.
    IF p_verb = 'write' AND NOT EXISTS (
      SELECT 1
      FROM public.projects p
      WHERE p.id = v_project_id
        AND p.status = 'active'
    ) THEN
      RETURN false;
    END IF;

    RETURN public.user_can('entity', v_entity_id, v_permission, v_entity_type);
  END IF;

  -- A draft category, a draft question and a question of a draft category are read, as their tables read them, under `project.edit_questions` alone. The draft states are read here rather than through private.question_category_is_draft, so no second definer call is nested in this one.
  IF p_verb = 'read'
     AND (
       (p_type = 'question_categories' AND EXISTS (
         SELECT 1 FROM public.question_categories c WHERE c.id = v_entity_id AND c.draft
       ))
       OR (p_type = 'questions' AND EXISTS (
         SELECT 1
         FROM public.questions q
         LEFT JOIN public.question_categories c ON c.id = q.category_id
         WHERE q.id = v_entity_id
           AND (q.draft OR COALESCE(c.draft, true))
       ))
     ) THEN
    v_permission := 'project.edit_questions';
  END IF;

  RETURN public.user_can('project', v_project_id, v_permission);
EXCEPTION
  WHEN OTHERS THEN
    RETURN false;
END;
$$;

--------------------------------------------------------------------------------
-- set_project_status: change a project's lifecycle status
--
-- The only writer of public.projects.status for an API role: the column is outside every column grant, which is why the function is SECURITY DEFINER. It writes that column and nothing else, so `open_for_voters` keeps whatever the project's admin last chose. Every transition is allowed, `archived` back to `active` included.
--
-- The caller must hold `account.manage_projects` on the project's account, which an account admin and a global admin do and a project admin does not; any other caller is refused with 42501. Authority is asked before existence: a project that does not exist is reported, with P0002, only to a caller who holds the permission at global scope, and refused with 42501 to everyone else, so the function tells no one which project ids exist. A NULL argument is refused with 22023.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_project_status (p_project_id uuid, p_status public.project_status) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_account_id uuid;
BEGIN
  IF p_project_id IS NULL OR p_status IS NULL THEN
    RAISE EXCEPTION 'set_project_status: p_project_id and p_status must each be stated'
      USING ERRCODE = '22023';
  END IF;

  v_account_id := private.project_account_id(p_project_id);

  -- user_can denies a NULL target at account scope for every caller, so a missing project is asked at global scope.
  IF v_account_id IS NULL THEN
    IF COALESCE(public.user_can('global', NULL, 'account.manage_projects'), false) THEN
      RAISE EXCEPTION 'set_project_status: the project does not exist'
        USING ERRCODE = 'P0002';
    END IF;

    RAISE EXCEPTION 'set_project_status: the caller does not hold account.manage_projects on the project''s account'
      USING ERRCODE = '42501';
  END IF;

  IF NOT COALESCE(public.user_can('account', v_account_id, 'account.manage_projects'), false) THEN
    RAISE EXCEPTION 'set_project_status: the caller does not hold account.manage_projects on the project''s account'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.projects SET status = p_status WHERE id = p_project_id;
END;
$$;

-- Default privileges make a new `public` function executable by every API role, so the right is taken from anon and stated for authenticated.
REVOKE
EXECUTE ON FUNCTION public.set_project_status (uuid, public.project_status)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.set_project_status (uuid, public.project_status) TO authenticated;

--------------------------------------------------------------------------------
-- projects.locales and its check. The function is described in schema/.
--------------------------------------------------------------------------------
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

ALTER TABLE public.projects
ADD COLUMN locales text[],
ADD CONSTRAINT projects_locales_check CHECK (
  private.project_locales_valid (locales, default_locale)
);

--------------------------------------------------------------------------------
-- project_create: write the rows a usable project needs
--
-- The one place a project is seeded. It reads no caller identity and checks no authority, and only the owner can execute it. Its two callers are public.create_project, which checks the caller's authority first, and the first-project step of the deployment bootstrap (`infra/scripts/bootstrap-project.sql`), which runs as the owner with no signed-in user.
--
-- It writes up to three rows, and leaves a row that already exists exactly as it is:
--   1. the public.projects row with the given id, account, name, default locale, locale subset and `open_for_voters`; `status` takes its default.
--   2. the project's public.app_settings row, holding only `contestantApp.servedEntityTypes`, which is the deployment's `default_served_entity_types`.
--   3. with a subdomain, the public.project_domains row `<label>.<tenant zone>`, a primary subdomain host. It is skipped only when that host already belongs to this project; a host that belongs to another project raises 23505. With no tenant zone set the insert is still made, with the bare label, so that the table's trigger refuses it with OV103.
--
-- It refuses a NULL id, a NULL account and a blank name with 22023 before it writes. Every other refusal is the tables' own: 23503 for an account that does not exist, 23514 for a locale list public.projects refuses, and OV101, OV102 and OV103 from the trigger of public.project_domains. A raise at any point leaves nothing behind, because the call is one statement to its caller.
--
-- A NULL `p_locales` stores no subset, a NULL `p_open_for_voters` is false and a NULL `p_subdomain` writes no host.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.project_create (
  p_project_id uuid,
  p_account_id uuid,
  p_name text,
  p_default_locale text,
  p_locales text[],
  p_open_for_voters boolean,
  p_subdomain text
) RETURNS uuid LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_zone text;
  v_served jsonb;
  v_host text;
BEGIN
  IF p_project_id IS NULL OR p_account_id IS NULL OR NULLIF(btrim(p_name), '') IS NULL THEN
    RAISE EXCEPTION 'project_create: p_project_id, p_account_id and a non-blank p_name must each be stated'
      USING ERRCODE = '22023';
  END IF;

  SELECT s.tenant_zone, s.default_served_entity_types INTO v_zone, v_served FROM private.deployment_settings s;

  INSERT INTO public.projects (id, account_id, name, default_locale, locales, open_for_voters)
  VALUES (p_project_id, p_account_id, p_name, p_default_locale, p_locales, COALESCE(p_open_for_voters, false))
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.app_settings (project_id, settings)
  VALUES (
    p_project_id,
    jsonb_build_object('contestantApp', jsonb_build_object('servedEntityTypes', v_served))
  )
  ON CONFLICT (project_id) DO NOTHING;

  IF p_subdomain IS NOT NULL THEN
    v_host := CASE WHEN v_zone IS NULL THEN p_subdomain ELSE p_subdomain || '.' || v_zone END;

    IF NOT EXISTS (
      SELECT 1 FROM public.project_domains d WHERE d.host = v_host AND d.project_id = p_project_id
    ) THEN
      INSERT INTO public.project_domains (host, project_id, kind, is_primary)
      VALUES (v_host, p_project_id, 'subdomain', true);
    END IF;
  END IF;

  RETURN p_project_id;
END;
$$;

-- The blanket grant on the `private` schema in 301-auth-functions.sql does not reach a function defined after it, and PostgreSQL gives PUBLIC EXECUTE on every new function, so every right is taken away by name.
REVOKE
EXECUTE ON FUNCTION private.project_create (uuid, uuid, text, text, text[], boolean, text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- create_project: create a usable project in an account
--
-- SECURITY DEFINER because the seeding reads private.deployment_settings and calls private.project_create, which only the owner can execute. What it checks is the caller's own grants: the caller must hold `account.manage_projects` on the account, which an account admin and a global admin do and a project admin does not; any other caller is refused with 42501. Authority is asked before existence, so an account that does not exist is reported, with P0002, only to a caller whose authority reaches every account.
--
-- It writes nothing itself. One call of private.project_create with a new id writes the project, its settings and, with a subdomain, its primary host; that function's refusals pass through unchanged. The project is created closed to voters, whatever the caller holds: its admin opens it through `open_for_voters`.
--
-- Returns the new project's id.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_project (
  p_account_id uuid,
  p_name text,
  p_default_locale text,
  p_locales text[] DEFAULT NULL,
  p_subdomain text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF NOT COALESCE(public.user_can('account', p_account_id, 'account.manage_projects'), false) THEN
    RAISE EXCEPTION 'create_project: the caller does not hold account.manage_projects on the account'
      USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = p_account_id) THEN
    RAISE EXCEPTION 'create_project: the account does not exist'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN private.project_create(
    gen_random_uuid(), p_account_id, p_name, p_default_locale, p_locales, false, p_subdomain
  );
END;
$$;

-- Default privileges make a new `public` function executable by every API role, so the right is taken from anon and stated for authenticated.
REVOKE
EXECUTE ON FUNCTION public.create_project (uuid, text, text, text[], text)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.create_project (uuid, text, text, text[], text) TO authenticated;
