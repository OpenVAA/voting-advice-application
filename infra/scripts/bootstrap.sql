-- Bootstrap: the rows a deployment needs that no migration can write
--
-- A migration is the same text for every deployment, and two of these rows hold a deployment's own address and key. This script writes them in one transaction:
--   - the account `00000000-0000-0000-0000-000000000001`, the project named by PUBLIC_PROJECT_ID and that project's settings row. A row that already exists is left exactly as it is, so a second run never undoes what an administrator has changed since, `open_for_voters` included.
--   - the two rows of public.storage_config, `supabase_url` and `secret_key`, and the row of private.deployment_settings. These are overwritten on every run, so a rotated key or a corrected address is applied by running the script again. The one exception is `access_caller_max`, which a run writes only when BOOTSTRAP_ACCESS_CALLER_MAX is set, and otherwise leaves at its current value, 30 on a new database. A storage_config row under the former key name `service_role_key` is deleted once public.delete_storage_object reads `secret_key`, as it does from migration 00006 on; before that the row is kept, with a warning on standard error.
--
-- It does not create the first administrator. That is a separate, one-off step.
--
-- Run:
--   psql -X -f infra/scripts/bootstrap.sql
--
-- Run it by itself. Included from another script with `\i`, a failure ends this script only, and the status is the including script's.
--
-- Two rules for whoever runs it:
--   1. The connection comes from the libpq variables PGHOST, PGPORT, PGUSER, PGDATABASE and PGPASSWORD, and is a direct connection as `postgres`, the owner of the five tables. private.deployment_settings is closed to every API role, the service role included.
--   2. No value is ever given with `-v` or in a connection URL argument. Both put it on the command line, where the process list shows it. The script reads the environment itself and discards a psql variable set from outside.
--
-- Environment. A value is used exactly as given; one that is empty or holds only whitespace counts as not set.
--   Required:
--     PUBLIC_PROJECT_ID:           The project's id, a uuid. The frontend is scoped to the same value under the same name.
--     BOOTSTRAP_STORAGE_URL:       The address the database uses to reach the Storage API, stored as the storage_config key `supabase_url`. On a hosted project it is the project's own URL; on a local stack it is the gateway's address inside the Docker network, the value seed.sql writes.
--     SUPABASE_SECRET_KEY:         The project's secret key, or a legacy service-role JWT where a deployment still uses one, stored as the storage_config key `secret_key`. The storage cleanup triggers send it to the Storage API, so any other kind of key, a publishable key or an anon JWT among them, is refused. It replaces SUPABASE_SERVICE_ROLE_KEY, which the script does not read: a shell that sets only that name is refused, with both names on standard error.
--     BOOTSTRAP_BEHIND_CLOUDFLARE: `true` when every request reaches the API through Cloudflare, otherwise `false`.
--   Optional, with the value used when not set:
--     BOOTSTRAP_ACCOUNT_NAME:      Default Account
--     BOOTSTRAP_PROJECT_NAME:      Default Project
--     BOOTSTRAP_DEFAULT_LOCALE:    en
--     BOOTSTRAP_OPEN_FOR_VOTERS:   false
--     BOOTSTRAP_CANDIDATE_REGISTRATION_MODES:  none
--                                  A comma-separated list of the modes by which a candidate may claim an invitation: any of `identity_provider`, `email` and `code`. With none, no candidate invitation can be claimed until an administrator allows a mode. It is written into the settings row, as `contestantApp.servedEntityTypes.candidate.registrationModes`, only when that row is created.
--     BOOTSTRAP_ACCESS_CALLER_MAX:  the current value of `access_caller_max`
--                                  The anonymous account-access requests (`check-code`, `request-link` and `request-recovery` together) one caller is admitted per project per ten minutes, a whole number from 1 to 999999999. A larger number suits a deployment where many contestants register from one network at once.
--
-- Exit status, which is psql's own:
--   0:  every row is in place
--   2:  the connection was refused or lost
--   3:  a required variable is not set, SUPABASE_SECRET_KEY is neither a secret key nor a service-role JWT, BOOTSTRAP_CANDIDATE_REGISTRATION_MODES names an unknown mode or BOOTSTRAP_ACCESS_CALLER_MAX is not a whole number from 1 to 999999999, each named on standard error, or another value is malformed. Nothing has been written.
--
-- The script holds no secret and prints no value it was given, except that psql quotes a malformed project id or boolean in its error. The key travels as a bound parameter and is in no statement's text. A server that is set to log the parameters of statements that succeed, or of slow ones, logs it all the same; those settings are the server's and this script cannot change them.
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

\unset storage_url
\getenv storage_url BOOTSTRAP_STORAGE_URL
\if :{?storage_url}
\else
  \set storage_url ''
\endif

\unset secret_key
\getenv secret_key SUPABASE_SECRET_KEY
\if :{?secret_key}
\else
  \set secret_key ''
\endif

\unset behind_cloudflare
\getenv behind_cloudflare BOOTSTRAP_BEHIND_CLOUDFLARE
\if :{?behind_cloudflare}
\else
  \set behind_cloudflare ''
\endif

\unset account_name
\getenv account_name BOOTSTRAP_ACCOUNT_NAME
\if :{?account_name}
\else
  \set account_name ''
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

\unset candidate_registration_modes
\getenv candidate_registration_modes BOOTSTRAP_CANDIDATE_REGISTRATION_MODES
\if :{?candidate_registration_modes}
\else
  \set candidate_registration_modes ''
\endif

\unset access_caller_max
\getenv access_caller_max BOOTSTRAP_ACCESS_CALLER_MAX
\if :{?access_caller_max}
\else
  \set access_caller_max ''
\endif

-- Statements that write nothing to the database: they say which required values are not set or malformed and give each optional value its default. The key is tested by itself, as a bound parameter, so that it is in no statement's text.
SELECT
  btrim(:'project_id') = '' AS project_id_missing,
  btrim(:'storage_url') = '' AS storage_url_missing,
  btrim(:'behind_cloudflare') = '' AS behind_cloudflare_missing,
  CASE WHEN btrim(:'account_name') = '' THEN 'Default Account' ELSE :'account_name' END AS account_name,
  CASE WHEN btrim(:'project_name') = '' THEN 'Default Project' ELSE :'project_name' END AS project_name,
  CASE WHEN btrim(:'default_locale') = '' THEN 'en' ELSE :'default_locale' END AS default_locale,
  CASE WHEN btrim(:'open_for_voters') = '' THEN 'false' ELSE :'open_for_voters' END AS open_for_voters,
  EXISTS (
    SELECT 1 FROM unnest(string_to_array(:'candidate_registration_modes', ',')) m
    WHERE btrim(m) NOT IN ('', 'identity_provider', 'email', 'code')
  ) AS candidate_registration_modes_malformed,
  btrim(:'access_caller_max') !~ '^([1-9][0-9]{0,8})?$' AS access_caller_max_malformed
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

\if :project_id_missing
  \warn 'bootstrap: PUBLIC_PROJECT_ID is not set'
  \set missing true
\endif
\if :storage_url_missing
  \warn 'bootstrap: BOOTSTRAP_STORAGE_URL is not set'
  \set missing true
\endif
\if :secret_key_missing
  \warn 'bootstrap: SUPABASE_SECRET_KEY is not set (it replaces SUPABASE_SERVICE_ROLE_KEY, which this script does not read)'
  \set missing true
\endif
\if :secret_key_not_secret
  \warn 'bootstrap: SUPABASE_SECRET_KEY is neither a secret key (sb_secret_) nor a JWT whose role is service_role; the storage cleanup needs the secret key, and the Storage API refuses a delete sent with a publishable key'
  \set missing true
\endif
\if :behind_cloudflare_missing
  \warn 'bootstrap: BOOTSTRAP_BEHIND_CLOUDFLARE is not set'
  \set missing true
\endif
\if :candidate_registration_modes_malformed
  \warn 'bootstrap: BOOTSTRAP_CANDIDATE_REGISTRATION_MODES names a mode other than identity_provider, email and code'
  \set missing true
\endif
\if :access_caller_max_malformed
  \warn 'bootstrap: BOOTSTRAP_ACCESS_CALLER_MAX is not a whole number from 1 to 999999999'
  \set missing true
\endif
\if :{?missing}
  DO $$ BEGIN RAISE EXCEPTION 'bootstrap: required environment variables are not set or malformed, and nothing was written'; END $$;
\endif

-- One transaction. The casts to uuid and boolean refuse a malformed value inside it, and psql then leaves without committing.
BEGIN;

-- The seeding tool attaches every project it creates to this account id, so the id is fixed.
INSERT INTO public.accounts (id, name)
VALUES ('00000000-0000-0000-0000-000000000001', :'account_name')
ON CONFLICT (id) DO NOTHING;

-- `open_for_voters` is written here and nowhere else in this script.
INSERT INTO public.projects (id, account_id, name, default_locale, open_for_voters)
VALUES (
  :'project_id'::uuid,
  '00000000-0000-0000-0000-000000000001',
  :'project_name',
  :'default_locale',
  :'open_for_voters'::boolean
)
ON CONFLICT (id) DO NOTHING;

-- A stored `servedEntityTypes` replaces the shipped map whole, so the project serves candidates only. Each mode is kept once, in the order given.
INSERT INTO public.app_settings (project_id, settings)
SELECT
  :'project_id'::uuid,
  jsonb_build_object(
    'contestantApp',
    jsonb_build_object(
      'servedEntityTypes',
      jsonb_build_object('candidate', jsonb_build_object('registrationModes', COALESCE(modes.list, '[]'::jsonb)))
    )
  )
FROM (
  SELECT jsonb_agg(u.mode ORDER BY u.first_position) AS list
  FROM (
    SELECT btrim(m) AS mode, min(position) AS first_position
    FROM unnest(string_to_array(:'candidate_registration_modes', ',')) WITH ORDINALITY AS t (m, position)
    WHERE btrim(m) <> ''
    GROUP BY btrim(m)
  ) u
) modes
ON CONFLICT (project_id) DO NOTHING;

INSERT INTO public.storage_config (key, value)
VALUES ('supabase_url', :'storage_url')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

-- The key is a bound parameter: the statement's text holds `$1` and never the key. `:secret_key` is given unquoted, because the quoted form would store the quote characters with it. The row 'secret_key' is the one public.delete_storage_object reads.
INSERT INTO public.storage_config (key, value)
VALUES ('secret_key', $1)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value \bind :secret_key \g

-- public.delete_storage_object reads the row under the former key name, `service_role_key`, until migration 00006 replaces it with the version that reads `secret_key`. That row is deleted only once the function in place reads `secret_key`; before that it is kept, so the storage cleanup does not lose its key, and a run after the migrations are pushed deletes it.
SELECT EXISTS (
  SELECT 1
  FROM pg_proc
  WHERE oid = to_regprocedure('public.delete_storage_object(text, text)')
    AND prosrc LIKE '%key = ''secret\_key''%'
) AS cleanup_reads_secret_key \gset

\if :cleanup_reads_secret_key
  DELETE FROM public.storage_config WHERE key = 'service_role_key';
\else
  \warn 'bootstrap: public.delete_storage_object does not read secret_key yet (migration 00006 is not applied), so the service_role_key row it reads is kept; run this script again after the migrations are pushed'
\endif

INSERT INTO private.deployment_settings (singleton, behind_cloudflare)
VALUES (true, :'behind_cloudflare'::boolean)
ON CONFLICT (singleton) DO UPDATE SET behind_cloudflare = EXCLUDED.behind_cloudflare;

UPDATE private.deployment_settings
SET access_caller_max = NULLIF(btrim(:'access_caller_max'), '')::integer
WHERE btrim(:'access_caller_max') <> '';

COMMIT;
