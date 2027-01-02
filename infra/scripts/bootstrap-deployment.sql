-- Bootstrap, the deployment step: the rows of a deployment that belong to no one project
--
-- A migration is the same text for every deployment, and these rows hold a deployment's own address, key and settings. This script writes them in one transaction:
--   - the account `00000000-0000-0000-0000-000000000001`. A row that already exists is left exactly as it is.
--   - the two rows of public.storage_config, `supabase_url` and `secret_key`, and `behind_cloudflare` in the row of private.deployment_settings. These are overwritten on every run, so a rotated key or a corrected address is applied by running the script again.
--   - eight more columns of private.deployment_settings, each written only when its variable is set and otherwise left at its current value: `access_caller_max` (30 on a new database), `tenant_zone` (none), `reserved_subdomains` (empty), `admin_second_factor` (`all`), `contestant_second_factor` (`off`), `program_secret_hash` (none, so every connected program is refused), `supported_locales` (none, so a project's locales are not checked) and the `candidate` member of `default_served_entity_types` (candidates with no registration mode).
--
-- It writes no project: that is infra/scripts/bootstrap-project.sql. infra/scripts/bootstrap.sql runs this step and that one in one transaction.
--
-- Run:
--   psql -X -f infra/scripts/bootstrap-deployment.sql
--
-- Run it by itself or through infra/scripts/bootstrap.sql. It opens and commits its own transaction unless the psql variable `bootstrap_one_transaction` is defined, which bootstrap.sql defines before it includes this file, so that both steps share that script's transaction. A statement that fails here ends the including script too, with status 3.
--
-- Two rules for whoever runs it:
--   1. The connection comes from the libpq variables PGHOST, PGPORT, PGUSER, PGDATABASE and PGPASSWORD, and is a direct connection as `postgres`, the owner of the tables. private.deployment_settings is closed to every API role, the service role included.
--   2. No value is ever given with `-v` or in a connection URL argument. Both put it on the command line, where the process list shows it. The script reads the environment itself and discards a psql variable set from outside.
--
-- Environment. A value is used exactly as given; one that is empty or holds only whitespace counts as not set.
--   Required:
--     BOOTSTRAP_STORAGE_URL:       The address the database uses to reach the Storage API, stored as the storage_config key `supabase_url`. On a hosted project it is the project's own URL; on a local stack it is the gateway's address inside the Docker network, the value seed.sql writes.
--     SUPABASE_SECRET_KEY:         The project's secret key, or a legacy service-role JWT where a deployment still uses one, stored as the storage_config key `secret_key`. The storage cleanup triggers send it to the Storage API, so any other kind of key, a publishable key or an anon JWT among them, is refused. It replaces SUPABASE_SERVICE_ROLE_KEY, which the script does not read: a shell that sets only that name is refused, with both names on standard error.
--     BOOTSTRAP_BEHIND_CLOUDFLARE: `true` when every request reaches the API through Cloudflare, otherwise `false`.
--   Optional, with the value used when not set:
--     BOOTSTRAP_ACCOUNT_NAME:      Default Account
--     BOOTSTRAP_ACCESS_CALLER_MAX:  the current value of `access_caller_max`
--                                  The anonymous account-access requests (`check-code`, `request-link` and `request-recovery` together) one caller is admitted per project per ten minutes, a whole number from 1 to 999999999. A larger number suits a deployment where many contestants register from one network at once.
--     BOOTSTRAP_CANDIDATE_REGISTRATION_MODES:  the current value of `default_served_entity_types`
--                                  A comma-separated list of the modes by which a candidate may claim an invitation in a project created from now on: any of `identity_provider`, `email` and `code`, each kept once in the order given. With none, no candidate invitation can be claimed in a new project until an administrator allows a mode. A project that exists keeps its own settings.
--     BOOTSTRAP_ADMIN_SECOND_FACTOR:  the current value of `admin_second_factor`, `all` on a new database
--                                  Whose administrative grants count only in a session that gave a second factor: `global`, the holders of a global grant, or `all`, every administrator.
--     BOOTSTRAP_CONTESTANT_SECOND_FACTOR:  the current value of `contestant_second_factor`, `off` on a new database
--                                  The least a project may ask of its contestants at sign-in: `off`, `optional`, a contestant who has set a second factor up gives it, or `required`, every contestant sets one up. A project's own setting can ask for more, never less.
--     BOOTSTRAP_TENANT_ZONE:       the current value of `tenant_zone`
--                                  The host under which each project of a multi-project deployment gets a subdomain: lower-case DNS labels joined by dots, with no trailing dot. A deployment with one project needs none.
--     BOOTSTRAP_RESERVED_SUBDOMAINS:  the current value of `reserved_subdomains`
--                                  A comma-separated list of the labels under the tenant zone that no project may take, each kept once in the order given. It must name the label of every deployment host inside the tenant zone unless that label is one of `www`, `admin`, `auth`, `api`, `origin` and `mail`, which are reserved in every deployment.
--     BOOTSTRAP_SUPPORTED_LOCALES:  the current value of `supported_locales`
--                                  A comma-separated list of the locales the deployment's application is built with, the codes of `supportedLocales` in instance/staticSettings.json or else in upstream's static settings, each kept once in the order given. A project may offer no other. Give the new list when a build adds or drops a locale: before a build that drops one, after a build that adds one.
--     CONNECTED_PROGRAMS_SECRET:   the current value of `program_secret_hash`
--                                  The secret with which the frontend server proves that a connected program's request comes through it, at least 32 characters. Only its SHA-256 is stored. A new secret takes effect at once, so programs are refused until the frontend server runs with it too.
--
-- Exit status, which is psql's own:
--   0:  every row is in place. With a tenant zone stored, a warning on standard error counts the projects' subdomain hosts that are not one label under the zone or whose label is in `reserved_subdomains`: they stay in place, break the stored settings and must be replaced.
--   2:  the connection was refused or lost
--   3:  a required variable is not set, SUPABASE_SECRET_KEY is neither a secret key nor a service-role JWT, BOOTSTRAP_CANDIDATE_REGISTRATION_MODES names an unknown mode, BOOTSTRAP_ACCESS_CALLER_MAX is not a whole number from 1 to 999999999, BOOTSTRAP_ADMIN_SECOND_FACTOR is neither `global` nor `all`, BOOTSTRAP_CONTESTANT_SECOND_FACTOR is none of `off`, `optional` and `required`, BOOTSTRAP_TENANT_ZONE is not a host name, BOOTSTRAP_RESERVED_SUBDOMAINS holds an entry that is not one DNS label, BOOTSTRAP_SUPPORTED_LOCALES holds an entry that is no locale code or CONNECTED_PROGRAMS_SECRET is shorter than 32 characters, each named on standard error, or another value is malformed. Nothing has been written.
--
-- The script holds no secret and prints no value it was given, except that psql quotes a malformed boolean in its error. The key travels as a bound parameter and is in no statement's text. A server that is set to log the parameters of statements that succeed, or of slow ones, logs it all the same; those settings are the server's and this script cannot change them.
\set ON_ERROR_STOP on

-- A statement that fails is logged with its text. This keeps its bound parameters out of that log entry whatever the server's default is.
SET log_parameter_max_length_on_error = 0;

-- Each value is read into a psql variable of the script's own. The variable is set to the empty value first, so one given from outside is never used, and `\getenv` leaves it empty when the environment does not define the name. The test below treats an empty value as not set.
\unset missing

\set storage_url ''
\getenv storage_url BOOTSTRAP_STORAGE_URL
\set secret_key ''
\getenv secret_key SUPABASE_SECRET_KEY
\set behind_cloudflare ''
\getenv behind_cloudflare BOOTSTRAP_BEHIND_CLOUDFLARE
\set account_name ''
\getenv account_name BOOTSTRAP_ACCOUNT_NAME
\set access_caller_max ''
\getenv access_caller_max BOOTSTRAP_ACCESS_CALLER_MAX
\set admin_second_factor ''
\getenv admin_second_factor BOOTSTRAP_ADMIN_SECOND_FACTOR
\set contestant_second_factor ''
\getenv contestant_second_factor BOOTSTRAP_CONTESTANT_SECOND_FACTOR
\set candidate_registration_modes ''
\getenv candidate_registration_modes BOOTSTRAP_CANDIDATE_REGISTRATION_MODES
\set tenant_zone ''
\getenv tenant_zone BOOTSTRAP_TENANT_ZONE
\set reserved_subdomains ''
\getenv reserved_subdomains BOOTSTRAP_RESERVED_SUBDOMAINS
\set supported_locales ''
\getenv supported_locales BOOTSTRAP_SUPPORTED_LOCALES
\set program_secret ''
\getenv program_secret CONNECTED_PROGRAMS_SECRET

-- Statements that write nothing to the database: they say which required values are not set or malformed, which optional settings were given, and give the account name its default. The key and the secret are tested by themselves, as bound parameters, so that neither is in a statement's text.
SELECT
  btrim(:'storage_url') = '' AS storage_url_missing,
  btrim(:'behind_cloudflare') = '' AS behind_cloudflare_missing,
  CASE WHEN btrim(:'account_name') = '' THEN 'Default Account' ELSE :'account_name' END AS account_name,
  btrim(:'access_caller_max') !~ '^([1-9][0-9]{0,8})?$' AS access_caller_max_malformed,
  btrim(:'admin_second_factor') NOT IN ('', 'global', 'all') AS admin_second_factor_malformed,
  btrim(:'contestant_second_factor') NOT IN ('', 'off', 'optional', 'required') AS contestant_second_factor_malformed,
  btrim(:'candidate_registration_modes') <> '' AS candidate_registration_modes_given,
  EXISTS (
    SELECT 1 FROM unnest(string_to_array(:'candidate_registration_modes', ',')) m
    WHERE btrim(m) NOT IN ('', 'identity_provider', 'email', 'code')
  ) AS candidate_registration_modes_malformed,
  btrim(:'tenant_zone') <> '' AS tenant_zone_given,
  btrim(:'tenant_zone') <> '' AND NOT (
    length(btrim(:'tenant_zone')) <= 253
    AND btrim(:'tenant_zone') ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$'
  ) AS tenant_zone_malformed,
  btrim(:'reserved_subdomains') <> '' AS reserved_subdomains_given,
  EXISTS (
    SELECT 1 FROM unnest(string_to_array(:'reserved_subdomains', ',')) l
    WHERE btrim(l) <> '' AND btrim(l) !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'
  ) AS reserved_subdomains_malformed,
  btrim(:'supported_locales') <> '' AS supported_locales_given,
  EXISTS (
    SELECT 1 FROM unnest(string_to_array(:'supported_locales', ',')) l
    WHERE btrim(l) <> '' AND NOT private.project_locales_valid(ARRAY[btrim(l)], btrim(l))
  ) AS supported_locales_malformed
\gset

-- The storage cleanup needs a key the Storage API accepts for a delete: a secret key, or a JWT whose role is `service_role`. The shape test is a function of this session's temporary schema, gone when the session ends, so that a value that does not decode is refused rather than raising an error that would quote it.
CREATE FUNCTION pg_temp.bootstrap_is_secret_key (key text) RETURNS boolean LANGUAGE plpgsql AS $fn$
DECLARE
  payload text;
BEGIN
  IF key LIKE 'sb\_secret\_%' THEN
    RETURN true;
  END IF;
  IF key !~ '^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$' THEN
    RETURN false;
  END IF;
  payload := translate(split_part(key, '.', 2), '-_', '+/');
  payload := payload || repeat('=', (4 - length(payload) % 4) % 4);
  RETURN coalesce((convert_from(decode(payload, 'base64'), 'UTF8')::jsonb ->> 'role') = 'service_role', false);
EXCEPTION
  WHEN OTHERS THEN
    RETURN false;
END
$fn$;

SELECT
  btrim($1) = '' AS secret_key_missing,
  btrim($1) <> '' AND NOT pg_temp.bootstrap_is_secret_key(btrim($1)) AS secret_key_not_secret
\bind :secret_key \gset

SELECT
  btrim($1) <> '' AS program_secret_given,
  btrim($1) <> '' AND length(btrim($1)) < 32 AS program_secret_short
\bind :program_secret \gset

\if :storage_url_missing
  \warn 'bootstrap-deployment: BOOTSTRAP_STORAGE_URL is not set'
  \set missing true
\endif
\if :secret_key_missing
  \warn 'bootstrap-deployment: SUPABASE_SECRET_KEY is not set (it replaces SUPABASE_SERVICE_ROLE_KEY, which this script does not read)'
  \set missing true
\endif
\if :secret_key_not_secret
  \warn 'bootstrap-deployment: SUPABASE_SECRET_KEY is neither a secret key (sb_secret_) nor a JWT whose role is service_role; the storage cleanup needs the secret key, and the Storage API refuses a delete sent with a publishable key'
  \set missing true
\endif
\if :behind_cloudflare_missing
  \warn 'bootstrap-deployment: BOOTSTRAP_BEHIND_CLOUDFLARE is not set'
  \set missing true
\endif
\if :candidate_registration_modes_malformed
  \warn 'bootstrap-deployment: BOOTSTRAP_CANDIDATE_REGISTRATION_MODES names a mode other than identity_provider, email and code'
  \set missing true
\endif
\if :access_caller_max_malformed
  \warn 'bootstrap-deployment: BOOTSTRAP_ACCESS_CALLER_MAX is not a whole number from 1 to 999999999'
  \set missing true
\endif
\if :admin_second_factor_malformed
  \warn 'bootstrap-deployment: BOOTSTRAP_ADMIN_SECOND_FACTOR is neither global nor all'
  \set missing true
\endif
\if :contestant_second_factor_malformed
  \warn 'bootstrap-deployment: BOOTSTRAP_CONTESTANT_SECOND_FACTOR is none of off, optional and required'
  \set missing true
\endif
\if :tenant_zone_malformed
  \warn 'bootstrap-deployment: BOOTSTRAP_TENANT_ZONE is not a host name of lower-case DNS labels joined by dots'
  \set missing true
\endif
\if :reserved_subdomains_malformed
  \warn 'bootstrap-deployment: BOOTSTRAP_RESERVED_SUBDOMAINS holds an entry that is not one lower-case DNS label'
  \set missing true
\endif
\if :supported_locales_malformed
  \warn 'bootstrap-deployment: BOOTSTRAP_SUPPORTED_LOCALES holds an entry that is no locale code'
  \set missing true
\endif
\if :program_secret_short
  \warn 'bootstrap-deployment: CONNECTED_PROGRAMS_SECRET is shorter than 32 characters'
  \set missing true
\endif
\if :{?missing}
  DO $$ BEGIN RAISE EXCEPTION 'bootstrap-deployment: required environment variables are not set or malformed, and nothing was written'; END $$;
\endif

-- One transaction: this script's own, or the including script's. The cast to boolean refuses a malformed value inside it, and psql then leaves without committing.
\if :{?bootstrap_one_transaction}
\else
  BEGIN;
\endif

-- The seeding tool attaches every project it creates to this account id, so the id is fixed.
INSERT INTO public.accounts (id, name)
VALUES ('00000000-0000-0000-0000-000000000001', :'account_name')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.storage_config (key, value)
VALUES ('supabase_url', :'storage_url')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

-- The key is a bound parameter: the statement's text holds `$1` and never the key. `:secret_key` is given unquoted, because the quoted form would store the quote characters with it. The row 'secret_key' is the one public.delete_storage_object reads.
INSERT INTO public.storage_config (key, value)
VALUES ('secret_key', $1)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value \bind :secret_key \g

INSERT INTO private.deployment_settings (singleton, behind_cloudflare)
VALUES (true, :'behind_cloudflare'::boolean)
ON CONFLICT (singleton) DO UPDATE SET behind_cloudflare = EXCLUDED.behind_cloudflare;

UPDATE private.deployment_settings
SET access_caller_max = NULLIF(btrim(:'access_caller_max'), '')::integer
WHERE btrim(:'access_caller_max') <> '';

UPDATE private.deployment_settings
SET admin_second_factor = btrim(:'admin_second_factor')
WHERE btrim(:'admin_second_factor') <> '';

UPDATE private.deployment_settings
SET contestant_second_factor = btrim(:'contestant_second_factor')
WHERE btrim(:'contestant_second_factor') <> '';

\if :tenant_zone_given
  UPDATE private.deployment_settings SET tenant_zone = btrim(:'tenant_zone');
\endif

-- The server trims the secret it sends, so the hash is of the trimmed value.
\if :program_secret_given
  UPDATE private.deployment_settings
  SET program_secret_hash = encode(sha256(convert_to(btrim($1), 'UTF8')), 'hex') \bind :program_secret \g
\endif

-- Each label is kept once, in the order given.
\if :reserved_subdomains_given
  UPDATE private.deployment_settings
  SET reserved_subdomains = COALESCE(
    (
      SELECT array_agg(u.label ORDER BY u.first_position)
      FROM (
        SELECT btrim(l) AS label, min(position) AS first_position
        FROM unnest(string_to_array(:'reserved_subdomains', ',')) WITH ORDINALITY AS t (l, position)
        WHERE btrim(l) <> ''
        GROUP BY btrim(l)
      ) u
    ),
    '{}'
  );
\endif

\if :supported_locales_given
  UPDATE private.deployment_settings
  SET supported_locales = (
    SELECT array_agg(u.code ORDER BY u.first_position)
    FROM (
      SELECT btrim(l) AS code, min(position) AS first_position
      FROM unnest(string_to_array(:'supported_locales', ',')) WITH ORDINALITY AS t (l, position)
      WHERE btrim(l) <> ''
      GROUP BY btrim(l)
    ) u
  );
\endif

-- A stored `servedEntityTypes` replaces the shipped map whole in a project's settings, so only the `candidate` member is written here and any other member of the default is kept. Each mode is kept once, in the order given.
\if :candidate_registration_modes_given
  UPDATE private.deployment_settings
  SET default_served_entity_types = default_served_entity_types || jsonb_build_object(
    'candidate',
    jsonb_build_object(
      'registrationModes',
      COALESCE(
        (
          SELECT jsonb_agg(u.mode ORDER BY u.first_position)
          FROM (
            SELECT btrim(m) AS mode, min(position) AS first_position
            FROM unnest(string_to_array(:'candidate_registration_modes', ',')) WITH ORDINALITY AS t (m, position)
            WHERE btrim(m) <> ''
            GROUP BY btrim(m)
          ) u
        ),
        '[]'::jsonb
      )
    )
  );
\endif

-- public.project_domains checks a host against the zone and the reserved labels only when the host is written, so a change of either setting leaves the hosts that break it in place. They are counted here and the run still succeeds, so that the key and the address are written.
SELECT count(*) AS breaking_hosts, count(*) > 0 AS has_breaking_hosts
FROM public.project_domains d
CROSS JOIN private.deployment_settings s
WHERE d.kind = 'subdomain'
  AND s.tenant_zone IS NOT NULL
  AND (
    substr(d.host, strpos(d.host, '.') + 1) <> s.tenant_zone
    OR split_part(d.host, '.', 1) = ANY (s.reserved_subdomains)
  )
\gset
\if :has_breaking_hosts
  \warn 'bootstrap-deployment: subdomain hosts that break the stored tenant zone or reserved labels and must be replaced:' :breaking_hosts
\endif

\if :{?bootstrap_one_transaction}
\else
  COMMIT;
\endif
