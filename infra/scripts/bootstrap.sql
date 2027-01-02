-- Bootstrap: the rows a deployment needs that no migration can write
--
-- A migration is the same text for every deployment, and these rows hold a deployment's own address, key, settings and first project. This script writes them in one transaction, by running two steps that are scripts of their own beside it:
--   1. infra/scripts/bootstrap-deployment.sql, the deployment step: the account `00000000-0000-0000-0000-000000000001`, which is left exactly as it is when it exists; the two rows of public.storage_config, `supabase_url` and `secret_key`, and the row of private.deployment_settings, which are overwritten on every run, so a rotated key or a corrected address is applied by running the script again. Four settings are exceptions, each written only when its variable is set and otherwise left at its current value: `access_caller_max`, `tenant_zone`, `reserved_subdomains` and the candidate registration modes of `default_served_entity_types`.
--   2. infra/scripts/bootstrap-project.sql, the first-project step: the project named by PUBLIC_PROJECT_ID, its settings row and its optional hosts: a subdomain under the tenant zone and a domain outside it. An existing project's own row and settings are left as they are. With `BOOTSTRAP_PROJECT_SUBDOMAIN` set, a project that has no subdomain yet is given that host as its primary one, in place of an earlier primary; a project that has one keeps its hosts.
--
-- Either step can be run by itself, the same way: the deployment step to rotate a key or change a deployment setting, the project step to create the project at another time. Each step's header describes its rows and its variables in full.
--
-- It does not create the first administrator. That is a separate, one-off step.
--
-- Run:
--   psql -X -f infra/scripts/bootstrap.sql
--
-- Run it with `-f` and a path, not from standard input: it includes the two steps with `\ir`, which looks for them beside this file. A statement that fails in either step ends this script with status 3 before its COMMIT, so nothing either step wrote is kept.
--
-- Two rules for whoever runs it:
--   1. The connection comes from the libpq variables PGHOST, PGPORT, PGUSER, PGDATABASE and PGPASSWORD, and is a direct connection as `postgres`, the owner of the tables and the only role that can execute private.project_create. private.deployment_settings is closed to every API role, the service role included.
--   2. No value is ever given with `-v` or in a connection URL argument. Both put it on the command line, where the process list shows it. Each step reads the environment itself and discards a psql variable set from outside.
--
-- Environment. A value is used exactly as given; one that is empty or holds only whitespace counts as not set.
--   Required, by the deployment step:
--     BOOTSTRAP_STORAGE_URL:       The address the database uses to reach the Storage API, stored as the storage_config key `supabase_url`. On a hosted project it is the project's own URL; on a local stack it is the gateway's address inside the Docker network, the value seed.sql writes.
--     SUPABASE_SECRET_KEY:         The project's secret key, or a legacy service-role JWT where a deployment still uses one, stored as the storage_config key `secret_key`. Any other kind of key is refused. It replaces SUPABASE_SERVICE_ROLE_KEY, which no step reads.
--     BOOTSTRAP_BEHIND_CLOUDFLARE: `true` when every request reaches the API through Cloudflare, otherwise `false`.
--   Required, by the project step:
--     PUBLIC_PROJECT_ID:           The project's id, a uuid. The frontend is scoped to the same value under the same name.
--   Optional, by the deployment step, with the value used when not set:
--     BOOTSTRAP_ACCOUNT_NAME:      Default Account
--     BOOTSTRAP_ACCESS_CALLER_MAX:  the current value of `access_caller_max`, 30 on a new database
--     BOOTSTRAP_CANDIDATE_REGISTRATION_MODES:  the current value of `default_served_entity_types`, candidates with no mode on a new database
--                                  A comma-separated list of the modes by which a candidate may claim an invitation in a project created from now on: any of `identity_provider`, `email` and `code`. A project that exists keeps its own settings.
--     BOOTSTRAP_ADMIN_SECOND_FACTOR:  the current value of `admin_second_factor`, `all` on a new database
--     BOOTSTRAP_CONTESTANT_SECOND_FACTOR:  the current value of `contestant_second_factor`, `off` on a new database
--     BOOTSTRAP_TENANT_ZONE:       the current value of `tenant_zone`, none on a new database
--     BOOTSTRAP_RESERVED_SUBDOMAINS:  the current value of `reserved_subdomains`, empty on a new database
--     BOOTSTRAP_SUPPORTED_LOCALES:  the current value of `supported_locales`, none on a new database
--     CONNECTED_PROGRAMS_SECRET:   the current value of `program_secret_hash`, none on a new database
--   Optional, by the project step, with the value used when not set:
--     BOOTSTRAP_PROJECT_NAME:      Default Project
--     BOOTSTRAP_DEFAULT_LOCALE:    en
--                                  The project's default locale, the one served without a prefix: any locale of `supportedLocales` in instance/staticSettings.json that the project offers. A default the project does not offer is served as the instance's default locale instead, or the first offered locale. It is written only when the project is created; public.set_project_locales changes it later.
--     BOOTSTRAP_OPEN_FOR_VOTERS:   false
--     BOOTSTRAP_PROJECT_LOCALES:   no subset is stored
--     BOOTSTRAP_PROJECT_SUBDOMAIN: no subdomain is written
--     BOOTSTRAP_PROJECT_DOMAIN:    no domain is written
--                                  One lower-case host outside the tenant zone that the project is served at, such as the deployment's own `domain`. It is written as a verified `custom` host.
--
-- A deployment with one project sets none of BOOTSTRAP_TENANT_ZONE, BOOTSTRAP_RESERVED_SUBDOMAINS, BOOTSTRAP_PROJECT_LOCALES, BOOTSTRAP_PROJECT_SUBDOMAIN and BOOTSTRAP_PROJECT_DOMAIN.
--
-- Exit status, which is psql's own:
--   0:  every row is in place. Each step's header names the warnings it can print on standard error.
--   2:  the connection was refused or lost
--   3:  a step refused: a required variable is not set or a value is malformed, each named on standard error, or the database refused a row. Nothing has been written.
--
-- The script holds no secret and prints no value it was given, except that an error the database raises can quote the value it refuses. The key travels as a bound parameter and is in no statement's text. A server that is set to log the parameters of statements that succeed, or of slow ones, logs it all the same; those settings are the server's and this script cannot change them.
\set ON_ERROR_STOP on

-- A statement that fails is logged with its text. This keeps its bound parameters out of that log entry whatever the server's default is.
SET log_parameter_max_length_on_error = 0;

-- Defined here and nowhere else: each step opens and commits a transaction of its own only when this variable is not defined.
\set bootstrap_one_transaction true

BEGIN;

\ir bootstrap-deployment.sql
\ir bootstrap-project.sql

COMMIT;
