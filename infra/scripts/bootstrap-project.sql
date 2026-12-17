-- Bootstrap, the first-project step: one project of a deployment, made with no signed-in user
--
-- Creates the project named by PUBLIC_PROJECT_ID in the account `00000000-0000-0000-0000-000000000001`, by one call of private.project_create, the function public.create_project calls for a signed-in administrator. That function writes the project row, its settings row holding the deployment's default served entity types and, with a subdomain, the project's primary host under the tenant zone. A row that already exists is left exactly as it is, so a second run never undoes what an administrator has changed since, `open_for_voters` included. This script writes nothing itself.
--
-- It needs the account row and the deployment settings that infra/scripts/bootstrap-deployment.sql writes. infra/scripts/bootstrap.sql runs that step and this one in one transaction.
--
-- It does not create the first administrator. That is a separate, one-off step.
--
-- Run:
--   psql -X -f infra/scripts/bootstrap-project.sql
--
-- Run it by itself or through infra/scripts/bootstrap.sql. It opens and commits its own transaction unless the psql variable `bootstrap_one_transaction` is defined, which bootstrap.sql defines before it includes this file, so that both steps share that script's transaction. A statement that fails here ends the including script too, with status 3.
--
-- Two rules for whoever runs it:
--   1. The connection comes from the libpq variables PGHOST, PGPORT, PGUSER, PGDATABASE and PGPASSWORD, and is a direct connection as `postgres`, the only role that can execute private.project_create.
--   2. No value is ever given with `-v` or in a connection URL argument. Both put it on the command line, where the process list shows it. The script reads the environment itself and discards a psql variable set from outside.
--
-- Environment. A value is used exactly as given; one that is empty or holds only whitespace counts as not set.
--   Required:
--     PUBLIC_PROJECT_ID:           The project's id, a uuid. The frontend is scoped to the same value under the same name.
--   Optional, with the value used when not set:
--     BOOTSTRAP_PROJECT_NAME:      Default Project
--     BOOTSTRAP_DEFAULT_LOCALE:    en
--                                  The project's default locale, the one served without a prefix: any locale of `supportedLocales` in instance/staticSettings.json that the project offers. A default the project does not offer is served as the instance's default locale instead, or the first offered locale. It is written only when the project is created; public.set_project_locales changes it later.
--     BOOTSTRAP_OPEN_FOR_VOTERS:   false
--     BOOTSTRAP_PROJECT_LOCALES:   No subset is stored, and the project offers every locale the application supports. When set, a comma-separated list of the locale codes the project offers, each kept once in the order given. It must hold the default locale.
--     BOOTSTRAP_PROJECT_SUBDOMAIN: No host is written. When set, one DNS label: the project's primary host becomes that label under the deployment's tenant zone, which bootstrap-deployment.sql stores from BOOTSTRAP_TENANT_ZONE.
--
-- Exit status, which is psql's own:
--   0:  the project and its rows are in place. On a database that does not have private.project_create yet, a project that already exists is left as it is, with a warning on standard error.
--   2:  the connection was refused or lost
--   3:  PUBLIC_PROJECT_ID is not set or BOOTSTRAP_PROJECT_LOCALES holds an entry that is not a locale code, each named on standard error; the account row does not exist, or private.project_create does not exist and neither does the project; the locale list lacks the default locale; the subdomain is not one label, is reserved, is taken, or the deployment has no tenant zone; or another value is malformed. Nothing has been written.
--
-- The script holds no secret and prints no value it was given, except that an error the database raises can quote the value it refuses.
\set ON_ERROR_STOP on

-- A statement that fails is logged with its text. This keeps its bound parameters out of that log entry whatever the server's default is.
SET log_parameter_max_length_on_error = 0;

-- Each value is read into a psql variable of the script's own. `\unset` comes first, so a variable given from outside is never used. A variable the environment does not define becomes the empty value, which the test below treats as not set.
\unset missing

\unset project_id
\getenv project_id PUBLIC_PROJECT_ID
\if :{?project_id}
\else
  \set project_id ''
\endif

\unset project_name
\getenv project_name BOOTSTRAP_PROJECT_NAME
\if :{?project_name}
\else
  \set project_name ''
\endif

\unset default_locale
\getenv default_locale BOOTSTRAP_DEFAULT_LOCALE
\if :{?default_locale}
\else
  \set default_locale ''
\endif

\unset open_for_voters
\getenv open_for_voters BOOTSTRAP_OPEN_FOR_VOTERS
\if :{?open_for_voters}
\else
  \set open_for_voters ''
\endif

\unset project_locales
\getenv project_locales BOOTSTRAP_PROJECT_LOCALES
\if :{?project_locales}
\else
  \set project_locales ''
\endif

\unset project_subdomain
\getenv project_subdomain BOOTSTRAP_PROJECT_SUBDOMAIN
\if :{?project_subdomain}
\else
  \set project_subdomain ''
\endif

-- A statement that writes nothing to the database: it says which values are not set or malformed and gives each optional value its default.
SELECT
  btrim(:'project_id') = '' AS project_id_missing,
  CASE WHEN btrim(:'project_name') = '' THEN 'Default Project' ELSE :'project_name' END AS project_name,
  CASE WHEN btrim(:'default_locale') = '' THEN 'en' ELSE :'default_locale' END AS default_locale,
  CASE WHEN btrim(:'open_for_voters') = '' THEN 'false' ELSE :'open_for_voters' END AS open_for_voters,
  EXISTS (
    SELECT 1 FROM unnest(string_to_array(:'project_locales', ',')) l
    WHERE btrim(l) <> '' AND btrim(l) !~ '^[a-z]{2,3}(-[A-Z]{2})?$'
  ) AS project_locales_malformed
\gset

\if :project_id_missing
  \warn 'bootstrap-project: PUBLIC_PROJECT_ID is not set'
  \set missing true
\endif
\if :project_locales_malformed
  \warn 'bootstrap-project: BOOTSTRAP_PROJECT_LOCALES holds an entry that is not a locale code such as en or en-GB'
  \set missing true
\endif
\if :{?missing}
  DO $$ BEGIN RAISE EXCEPTION 'bootstrap-project: required environment variables are not set or malformed, and nothing was written'; END $$;
\endif

-- One transaction: this script's own, or the including script's. The casts to uuid and boolean refuse a malformed value inside it, and psql then leaves without committing.
\if :{?bootstrap_one_transaction}
\else
  BEGIN;
\endif

SELECT
  to_regprocedure('private.project_create(uuid, uuid, text, text, text[], boolean, text)') IS NOT NULL AS can_create,
  EXISTS (SELECT 1 FROM public.projects WHERE id = :'project_id'::uuid) AS project_exists,
  EXISTS (SELECT 1 FROM public.accounts WHERE id = '00000000-0000-0000-0000-000000000001') AS account_exists
\gset

\if :can_create
  \if :account_exists
    -- The one write. Each locale is kept once, in the order given, and a list with no entry stores no subset. The result is taken into a variable so that nothing is printed.
    SELECT private.project_create(
      :'project_id'::uuid,
      '00000000-0000-0000-0000-000000000001',
      :'project_name',
      :'default_locale',
      (
        SELECT array_agg(u.code ORDER BY u.first_position)
        FROM (
          SELECT btrim(l) AS code, min(position) AS first_position
          FROM unnest(string_to_array(:'project_locales', ',')) WITH ORDINALITY AS t (l, position)
          WHERE btrim(l) <> ''
          GROUP BY btrim(l)
        ) u
      ),
      :'open_for_voters'::boolean,
      CASE WHEN btrim(:'project_subdomain') = '' THEN NULL ELSE :'project_subdomain' END
    ) AS created_project_id \gset
  \else
    DO $$ BEGIN RAISE EXCEPTION 'bootstrap-project: the account row does not exist; run infra/scripts/bootstrap-deployment.sql first. Nothing was written'; END $$;
  \endif
\else
  \if :project_exists
    \warn 'bootstrap-project: private.project_create does not exist yet (the migrations are not pushed) and the project already exists, so nothing was done; run this script again after the migrations are pushed'
  \else
    DO $$ BEGIN RAISE EXCEPTION 'bootstrap-project: private.project_create does not exist; push the migrations and run infra/scripts/bootstrap-deployment.sql first. Nothing was written'; END $$;
  \endif
\endif

\if :{?bootstrap_one_transaction}
\else
  COMMIT;
\endif
