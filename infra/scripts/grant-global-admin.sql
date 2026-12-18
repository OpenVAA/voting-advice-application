-- The first global admin: one global-scope `admin` grant
--
-- Gives one existing user the global `admin` grant: authority over every account and project of the deployment. It is the grant public.create_project and public.set_project_status ask for when the caller holds no grant on the account, and the one the writes of public.project_domains ask for at global scope. A deployment that serves one project does not need it.
--
-- A new grant is recorded in the same transaction by one `grant.assign` row of public.admin_audit_log, with the user as its subject and no actor, project or account; a run that adds no grant records nothing. A database without private.audit_append, the audit writer, gets the grant alone.
--
-- The user is created first, in the dashboard, with the address confirmed at creation. Never by an invitation mail: the send-email hook takes the auth service's own mail and sends none. This script is the only way the first global admin is made, because no invitation can promise a global or an account grant.
--
-- Run:
--   psql -X -f infra/scripts/grant-global-admin.sql
--
-- Run it by itself. Included from another script that has not set ON_ERROR_STOP, a failure ends this script only, and the status is the including script's.
--
-- Two rules for whoever runs it:
--   1. The connection comes from the libpq variables PGHOST, PGPORT, PGUSER, PGDATABASE and PGPASSWORD, and is a direct or session-pooler connection as `postgres`, which reads auth.users and owns public.grants.
--   2. No value is ever given with `-v` or in a connection URL argument. Both put it on the command line, where the process list shows it. The script reads the environment itself and discards a psql variable set from outside.
--
-- Environment. A value is used exactly as given; one that is empty or holds only whitespace counts as not set.
--   Required:
--     ADMIN_EMAIL:  The user's address. It is compared with each user's address case-insensitively, and exactly one user must match.
--
-- Exit status, which is psql's own:
--   0:  the user holds the grant. A second run adds nothing.
--   2:  the connection was refused or lost
--   3:  ADMIN_EMAIL is not set, named on standard error, or no user or more than one user has the address. Nothing has been written.
--
-- Output: one line, `global_admin_grants=<n>`, the number of global `admin` grants the user holds, which is 1. The address is never printed: it travels as a bound parameter and is in no statement's text, and no error names it. A server that is set to log the parameters of statements that succeed, or of slow ones, logs it all the same; those settings are the server's and this script cannot change them.
\set ON_ERROR_STOP on
\set QUIET on

-- A statement that fails is logged with its text. This keeps its bound parameters out of that log entry whatever the server's default is.
SET log_parameter_max_length_on_error = 0;

-- The value is read into a psql variable of the script's own. `\unset` comes first, so a variable given from outside is never used. A variable the environment does not define becomes the empty value, which the test below treats as not set.
\unset missing

\unset admin_email
\getenv admin_email ADMIN_EMAIL
\if :{?admin_email}
\else
  \set admin_email ''
\endif

-- The address is tested by itself, as a bound parameter, so that it is in no statement's text.
SELECT btrim(coalesce($1, '')) = '' AS admin_email_missing \bind :admin_email \gset

\if :admin_email_missing
  \warn 'grant-global-admin: ADMIN_EMAIL is not set'
  \set missing true
\endif
\if :{?missing}
  DO $$ BEGIN RAISE EXCEPTION 'grant-global-admin: required environment variables are not set, and nothing was written'; END $$;
\endif

-- Whether the database has the audit writer. One that predates it gets the grant alone.
SELECT to_regprocedure('private.audit_append(uuid,uuid,uuid,text,text[],jsonb,uuid)') IS NOT NULL AS can_audit \gset

-- One transaction. Each refusal below raises inside it, and psql then leaves without committing.
BEGIN;

-- The user's id. From the insert below to the commit, the grant's foreign key keeps the user row from being deleted.
SELECT count(*) = 0 AS no_user, count(*) > 1 AS many_users, min(id::text) AS user_id
FROM auth.users
WHERE lower(email) = lower($1) \bind :admin_email \gset

\if :no_user
  DO $$ BEGIN RAISE EXCEPTION 'grant-global-admin: no user has the address ADMIN_EMAIL names, and nothing was written'; END $$;
\endif
\if :many_users
  DO $$ BEGIN RAISE EXCEPTION 'grant-global-admin: more than one user has the address ADMIN_EMAIL names, and nothing was written'; END $$;
\endif

-- Arbitrated on grants_user_scope_target_role_key, so a second run inserts nothing. The named constraint is load-bearing: both target columns are NULL on a global grant, and only this NULLS NOT DISTINCT constraint treats two such rows as equal.
\if :can_audit
  -- One `grant.assign` row for the grant the insert returned, so a second run records nothing. Its output is discarded, so the one line below stays the script's only output.
  \o /dev/null
  WITH inserted AS (
    INSERT INTO public.grants (user_id, scope, target_type, target_id, role)
    VALUES (:'user_id'::uuid, 'global', NULL, NULL, 'admin')
    ON CONFLICT ON CONSTRAINT grants_user_scope_target_role_key DO NOTHING
    RETURNING user_id
  )
  SELECT private.audit_append(NULL, NULL, NULL, 'grant.assign', '{}', jsonb_build_object('scope', 'global', 'role', 'admin', 'target_type', NULL, 'target_id', NULL), user_id)
  FROM inserted;
  \o
\else
  INSERT INTO public.grants (user_id, scope, target_type, target_id, role)
  VALUES (:'user_id'::uuid, 'global', NULL, NULL, 'admin')
  ON CONFLICT ON CONSTRAINT grants_user_scope_target_role_key DO NOTHING;
\endif

COMMIT;

SELECT count(*) AS global_admin_grants
FROM public.grants
WHERE user_id = :'user_id'::uuid
  AND scope = 'global'
  AND role = 'admin' \gset

\echo global_admin_grants=:global_admin_grants
