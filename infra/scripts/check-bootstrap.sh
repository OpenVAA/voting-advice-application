#!/usr/bin/env bash
#
# check-bootstrap.sh -- Run the deployment bootstrap against a fresh database of its own, as one command and step by step, and assert the rows it writes.
#
# The bootstrap scripts are otherwise run only against a deployment's database, so a defect in them would first be met there. This check builds a database from apps/supabase/supabase/migrations in an isolated instance (apps/supabase/scripts/isolated-instance.sh, instance `bootstrap-check`, ports from PORT_BASE_BOOTSTRAP) and runs these scripts against it: infra/scripts/bootstrap.sql, the one command; the two steps it includes, bootstrap-deployment.sql and bootstrap-project.sql; the two grant scripts, grant-global-admin.sql and grant-project-admin.sql; and check-deployment-settings.sql, which only reads. It reads the seven tables the others write: public.accounts, public.projects, public.app_settings, public.project_domains, public.grants, public.storage_config and private.deployment_settings; and public.admin_audit_log, where the grant scripts record each new grant.
#
# What it asserts, in order. The one command:
#   1. A run with BOOTSTRAP_ACCESS_CALLER_MAX set to a non-number exits 3 and leaves every row of the seven tables as the fresh database had it, and so does a run with BOOTSTRAP_ADMIN_SECOND_FACTOR set to a word that is neither `global` nor `all`, or with BOOTSTRAP_CONTESTANT_SECOND_FACTOR set to a word that is none of `off`, `optional` and `required`.
#   2. A run whose PUBLIC_PROJECT_ID is not a uuid, which the project step refuses after the deployment step has written, exits 3 and leaves every row as the fresh database had it.
#   3. A first run with BOOTSTRAP_ACCESS_CALLER_MAX not set exits 0 and writes the account, the project and its settings row, both storage_config rows with the given values, and the deployment settings with the given `behind_cloudflare`, `access_caller_max` left at 30 and `admin_second_factor` left at `all`. The project is `active` with no locale subset and no host, and its settings hold only `contestantApp.servedEntityTypes.candidate.registrationModes`, empty.
#   4. After an administrator's change (`open_for_voters` set to true), a second run with a changed BOOTSTRAP_STORAGE_URL exits 0, adds no row, keeps the account, project and settings rows exactly as they were and writes the new address.
#   5. A run with BOOTSTRAP_ACCESS_CALLER_MAX=45 exits 0 and writes 45. A run with BOOTSTRAP_ADMIN_SECOND_FACTOR=global exits 0 and writes `global`, a run without it keeps `global`, and a run with `all` writes `all` again. A run with BOOTSTRAP_CONTESTANT_SECOND_FACTOR=optional exits 0 and writes `optional`, and a run without it keeps `optional`. One with a CONNECTED_PROGRAMS_SECRET of 31 characters exits 3 and stores no hash, one with a longer secret exits 0 and stores its hash, and a run without it keeps the hash. A BOOTSTRAP_SUPPORTED_LOCALES with an entry that is no locale code exits 3, a good one is stored with each code once, and a run without it keeps the list.
# Each step by itself:
#   6. The deployment step with PUBLIC_PROJECT_ID not set exits 0, adds no row and keeps the account, project, settings and host rows exactly as they were.
#   7. The project step with a second project id exits 0, adds one project row and one settings row and keeps the first project's rows exactly as they were; a second identical run adds nothing; and a run with PUBLIC_PROJECT_ID not set exits 3 and writes nothing.
# The settings of a deployment with a tenant zone:
#   8. The deployment step with only BOOTSTRAP_TENANT_ZONE set stores the zone and exits 0. With the zone, BOOTSTRAP_RESERVED_SUBDOMAINS and BOOTSTRAP_CANDIDATE_REGISTRATION_MODES set it stores all three, each list entry once in the order given. A run with the three not set keeps all three. A run with a malformed zone exits 3 and changes nothing.
#   9. The project step with a third project id, BOOTSTRAP_PROJECT_SUBDOMAIN and BOOTSTRAP_PROJECT_LOCALES writes the project with that locale subset, a settings row holding the deployment's registration modes, and the subdomain under the tenant zone as the project's verified primary host. The settings of the first two projects are unchanged. A second run with another label exits 0, warns that the subdomain was not written and leaves every host as it was. The deployment step with that project's label among the reserved ones exits 0 and warns of one host that breaks the stored settings. The project step with the first project's id, which has no host, exits 0 and warns that host mode answers 404 for it; with BOOTSTRAP_PROJECT_DOMAIN set it exits 0 without that warning and public.project_for_host answers the project for that host; a second run changes no row; and a run with the same host for the second project, with a host under the tenant zone or with a malformed host exits 3 and changes no row. check-deployment-settings.sql then exits 0 with EXPECTED_HOST not set, blank or naming that host, and 3 naming the finding for a host with no row.
#  10. The project step with a fourth project id and a reserved label as its subdomain exits 3 and leaves no row that names that id. The deployment step with the zone shortened to its parent and that label alone reserved exits 0 and warns of one host that breaks the stored settings, the third project's, now two labels deep. The project step with the third project's id and a new subdomain then exits 0 without the warning that the subdomain was not written, and that subdomain under the parent zone is the project's verified primary host.
# The first global admin:
#  11. grant-global-admin.sql, with ADMIN_EMAIL naming a user the check created in another letter case, exits 0, prints the one line `global_admin_grants=1` and leaves that user exactly one grant, `global` and `admin` with no target; a second run exits 0 and adds nothing; a run with an address no user holds, a run with ADMIN_EMAIL not set, a run with an address two users hold in different letter cases and a run with an address that is not confirmed each exit 3 and leave public.grants as it was. The first run also writes one `grant.assign` row in public.admin_audit_log with that user as its subject and no actor, project or account, and the later runs add none. No output of a run holds the address it was given.
# The first project administrator:
#  12. grant-project-admin.sql, with ADMIN_EMAIL naming another user the check created and PUBLIC_PROJECT_ID the first project, exits 0, prints the one line `grants_on_project=1`, leaves that user exactly one grant, `project` and `admin` on that project with no target type, and writes one `grant.assign` row with that project and that user as its subject and no actor or account; a second run exits 0, and a run with a project id no project has and a run with an address that is not confirmed each exit 3; all three leave public.grants as it was, and the second run and the run with the unknown project add no audit row. No output of a run holds the address it was given.
# A database without the audit writer, last because it drops a function:
#  13. With private.audit_append dropped, grant-global-admin.sql and grant-project-admin.sql, each for a user of its own, exit 0, leave the user the grant and warn on standard error that it is not recorded.
#
# How it connects. Every PG* variable is unset when the check starts, and every statement runs through `docker exec` in the database container of the instance this check started, so no other database can be reached. Each value the scripts read is made up by the check: fresh project ids, a storage address, and a secret key and an administrator's address generated for the run, neither of which is ever printed. A value is passed to the container by name with `docker exec -e NAME`, never on a command line. The scripts are copied into a directory of the container that the check creates, and each is run by its path there, because the one command includes its steps from the directory it is in.
#
# Usage:
#   ```sh
#   infra/scripts/check-bootstrap.sh
#   infra/scripts/check-bootstrap.sh --script <path>
#   ```
#
#   --script <path>   OPTIONAL. The one-command script to run. Default: infra/scripts/bootstrap.sql. The two step scripts, the two grant scripts and check-deployment-settings.sql are taken from the same directory. A relative path is resolved against the REPO ROOT, never against $PWD.
#   -h, --help        Print this header and exit 0.
#
# Output: on standard output, one `name=value` line for each measurement and a last line `bootstrap_check=pass` or `bootstrap_check=fail`. A failed assertion is named on standard error, with its number from the list above. Progress and the harness's output go to standard error.
#
# Prerequisites. This script ASSERTS them; it never performs them:
#   1. `yarn install` has run: isolated-instance.sh uses the CLI in node_modules of the repository root.
#   2. Docker is running. psql is the one inside the database container.
#   3. No instance named `bootstrap-check` exists, and the ports the harness takes from PORT_BASE_BOOTSTRAP up, one per port key of config.toml, are free.
#
# The instance is stopped on every way out, an interrupt included.
#
# Exit codes -- the caller must be able to branch on the status alone:
#   0:  every assertion held
#   1:  an assertion failed; each failure is named on standard error
#   2:  the check could not run: a usage error, Docker or the harness unavailable, an instance that already exists, a start, a query or a stop that failed
#   130:  interrupted (SIGINT/SIGTERM/SIGHUP). Never 0.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd -P)"
# shellcheck source=../../apps/supabase/scripts/lib/cli.sh
. "$REPO_ROOT/apps/supabase/scripts/lib/cli.sh"
# shellcheck source=../../apps/supabase/scripts/lib/isolated-client.sh
. "$REPO_ROOT/apps/supabase/scripts/lib/isolated-client.sh"
MIGRATIONS_DIR="$REPO_ROOT/apps/supabase/supabase/migrations"

INSTANCE="bootstrap-check"
PORT_BASE_BOOTSTRAP=55600
DB_ROLE="postgres"
DB_NAME="postgres"
# The account every project of a deployment belongs to; bootstrap.sql writes it under this id.
ACCOUNT_ID="00000000-0000-0000-0000-000000000001"
# The variables the scripts read that this check sets, passed by name to each run that sets them.
PASSED_VARIABLES="PUBLIC_PROJECT_ID BOOTSTRAP_STORAGE_URL SUPABASE_SECRET_KEY BOOTSTRAP_BEHIND_CLOUDFLARE BOOTSTRAP_ACCESS_CALLER_MAX BOOTSTRAP_ADMIN_SECOND_FACTOR BOOTSTRAP_CONTESTANT_SECOND_FACTOR BOOTSTRAP_CANDIDATE_REGISTRATION_MODES BOOTSTRAP_TENANT_ZONE BOOTSTRAP_RESERVED_SUBDOMAINS BOOTSTRAP_SUPPORTED_LOCALES CONNECTED_PROGRAMS_SECRET BOOTSTRAP_PROJECT_LOCALES BOOTSTRAP_PROJECT_SUBDOMAIN BOOTSTRAP_PROJECT_DOMAIN EXPECTED_HOST ADMIN_EMAIL"
# The two steps the one command includes, by the names it includes them under.
DEPLOYMENT_STEP="bootstrap-deployment.sql"
PROJECT_STEP="bootstrap-project.sql"
# The scripts that make the first global admin and a project's administrator, taken from the same directory.
GRANT_SCRIPT="grant-global-admin.sql"
PROJECT_GRANT_SCRIPT="grant-project-admin.sql"
SETTINGS_CHECK="check-deployment-settings.sql"
# Where the scripts are copied to in the database container.
CONTAINER_SCRIPTS_DIR="/tmp/bootstrap-check-scripts"

SCRIPT_UNDER_TEST="$REPO_ROOT/infra/scripts/bootstrap.sql"
SCRIPTS_DIR=""
ONE_COMMAND=""
WORK_DIR=""
FAILED=0
RUN_EXIT=0

main() {
  local name
  for name in $(compgen -v PG || true) $(compgen -v BOOTSTRAP_ || true) PUBLIC_PROJECT_ID SUPABASE_SECRET_KEY SUPABASE_SERVICE_ROLE_KEY CONNECTED_PROGRAMS_SECRET EXPECTED_HOST; do
    unset "$name"
  done

  while [ $# -gt 0 ]; do
    case "$1" in
      --script)
        require_value "$1" "$#"
        SCRIPT_UNDER_TEST="$(resolve_path "$2")"
        shift 2
        ;;
      -h | --help)
        usage
        exit 0
        ;;
      *)
        usage_error "unknown argument: $1"
        ;;
    esac
  done

  if [ ! -f "$SCRIPT_UNDER_TEST" ]; then
    fatal "the bootstrap script is not a file: $SCRIPT_UNDER_TEST" 2
  fi
  SCRIPTS_DIR="$(dirname "$SCRIPT_UNDER_TEST")"
  ONE_COMMAND="$(basename "$SCRIPT_UNDER_TEST")"
  for name in "$DEPLOYMENT_STEP" "$PROJECT_STEP" "$GRANT_SCRIPT" "$PROJECT_GRANT_SCRIPT" "$SETTINGS_CHECK"; do
    if [ ! -f "$SCRIPTS_DIR/$name" ]; then
      fatal "the script is not a file: $SCRIPTS_DIR/$name" 2
    fi
  done
  if [ ! -f "$ISO_HARNESS" ]; then
    fatal "the instance harness is not at $ISO_HARNESS" 2
  fi
  if ! command -v docker >/dev/null 2>&1; then
    fatal "docker is not on PATH" 2
  fi

  trap on_exit EXIT
  trap on_interrupt INT TERM HUP

  local tmp_base="${TMPDIR:-/tmp}"
  WORK_DIR="$(mktemp -d "${tmp_base%/}/openvaa-bootstrap-check.XXXXXX")" || fatal "could not create a working directory under $tmp_base" 2

  start_owned_instance "$INSTANCE" "$PORT_BASE_BOOTSTRAP" "$MIGRATIONS_DIR"
  copy_into_instance "$CONTAINER_SCRIPTS_DIR" "$SCRIPTS_DIR/$ONE_COMMAND" "$SCRIPTS_DIR/$DEPLOYMENT_STEP" "$SCRIPTS_DIR/$PROJECT_STEP" "$SCRIPTS_DIR/$GRANT_SCRIPT" "$SCRIPTS_DIR/$PROJECT_GRANT_SCRIPT" "$SCRIPTS_DIR/$SETTINGS_CHECK"
  check_runs

  echo "bootstrap_check_seconds=$SECONDS"
  if [ "$FAILED" -ne 0 ]; then
    echo "bootstrap_check=fail"
    exit 1
  fi
  echo "bootstrap_check=pass"
  exit 0
}

usage() {
  # Delimit the header block rather than hardcoding a line range, so the exit-code table is never truncated when the header grows.
  sed -n '2,/^set -euo pipefail/p' "${BASH_SOURCE[0]}" | sed '$d'
}

# --- the instance ------------------------------------------------------------------

on_exit() {
  local status=$?
  trap - EXIT
  # A signal during the teardown must not leave the instance half removed. An ignored signal stays ignored in the harness too.
  trap '' INT TERM HUP
  if [ -n "$ISO_OWNED_INSTANCES" ]; then
    if ! stop_instance "$INSTANCE"; then
      echo "check-bootstrap.sh: FATAL -- the instance this run started could not be stopped. Run: bash $ISO_HARNESS stop --name $INSTANCE" >&2
      if [ "$status" -ne 130 ]; then
        status=2
      fi
    fi
  fi
  if [ -n "$WORK_DIR" ]; then
    rm -rf -- "$WORK_DIR" || true
  fi
  exit "$status"
}

# The teardown itself runs in on_exit, which every exit passes through.
on_interrupt() {
  trap - INT TERM HUP
  echo "check-bootstrap.sh: FATAL -- interrupted" >&2
  exit 130
}

# --- the database ------------------------------------------------------------------

# Runs the SQL on standard input in the instance and prints its rows, unaligned and without headers. A query that fails ends the check with status 2. Call it as a plain assignment, never in a condition or a `local` declaration, so that the failure is not masked.
query() {
  local status=0
  { printf '\\set ON_ERROR_STOP on\n'; cat; } | docker exec -i "$ISO_DB_CONTAINER" psql -X -q -At -U "$DB_ROLE" -d "$DB_NAME" -f - 2>"$WORK_DIR/query.err" || status=$?
  if [ "$status" -ne 0 ]; then
    cat "$WORK_DIR/query.err" >&2 || true
    fatal "a query in the instance exited $status" 2
  fi
}

# Writes every row of the named tables to a file, one line per row, in a fixed order. A storage_config value that holds a key is written as its SHA-256 digest. $1 = file, the rest = tables.
snapshot() {
  local file="$1" table sql=""
  shift
  for table in "$@"; do
    case "$table" in
      public.storage_config)
        sql+="SELECT line FROM (SELECT '$table|' || key || '|' || CASE WHEN key LIKE '%key' THEN 'sha256:' || encode(sha256(convert_to(value, 'UTF8')), 'hex') ELSE value END AS line FROM $table) AS t ORDER BY line COLLATE \"C\";"$'\n'
        ;;
      *)
        sql+="SELECT line FROM (SELECT '$table|' || to_jsonb(t)::text AS line FROM $table AS t) AS r ORDER BY line COLLATE \"C\";"$'\n'
        ;;
    esac
  done
  ROWS="$(printf '%s' "$sql" | query)"
  printf '%s\n' "$ROWS" >"$file" || fatal "could not write $file" 2
}

ALL_TABLES="public.accounts public.projects public.app_settings public.project_domains public.grants public.storage_config private.deployment_settings"
# The rows a second run leaves exactly as they are.
KEPT_TABLES="public.accounts public.projects public.app_settings public.project_domains"

row_counts() {
  local sql="SELECT concat_ws(',',"
  local table first=1
  for table in $ALL_TABLES; do
    if [ "$first" -eq 0 ]; then sql+=","; fi
    sql+=" (SELECT count(*) FROM $table)"
    first=0
  done
  COUNTS="$(printf '%s);\n' "$sql" | query)"
}

# Writes the rows that name one project to a file: its project row, its settings row and its hosts. $1 = file, $2 = project id.
project_snapshot() {
  ROWS="$(
    query <<SQL
SELECT 'project|' || to_jsonb(p)::text FROM public.projects AS p WHERE p.id = '$2';
SELECT 'settings|' || to_jsonb(s)::text FROM public.app_settings AS s WHERE s.project_id = '$2';
SELECT 'host|' || to_jsonb(d)::text FROM public.project_domains AS d WHERE d.project_id = '$2' ORDER BY d.host COLLATE "C";
SQL
  )"
  printf '%s\n' "$ROWS" >"$1" || fatal "could not write $1" 2
}

# Runs one of the scripts in the instance by its path there, passing by name each variable that is set here. $1 = a label for the run's output files, $2 = the script's file name (default: the one command). Sets RUN_EXIT.
run_bootstrap() {
  local name
  local flags=()
  for name in $PASSED_VARIABLES; do
    if [ -n "${!name+x}" ]; then
      flags+=(-e "$name")
    fi
  done
  RUN_EXIT=0
  docker exec "${flags[@]}" "$ISO_DB_CONTAINER" psql -X -q -U "$DB_ROLE" -d "$DB_NAME" -f "$CONTAINER_SCRIPTS_DIR/${2:-$ONE_COMMAND}" </dev/null >"$WORK_DIR/$1.out" 2>"$WORK_DIR/$1.err" || RUN_EXIT=$?
  if [ -s "$WORK_DIR/$1.err" ]; then
    sed "s/^/check-bootstrap.sh: run '$1': /" "$WORK_DIR/$1.err" >&2 || true
  fi
}

# Prints true when either output stream of a run holds the text in any letter case. $1 = the run's label, $2 = the text.
run_printed() {
  if grep -qiF -- "$2" "$WORK_DIR/$1.out" "$WORK_DIR/$1.err"; then echo true; else echo false; fi
}

# Prints true when the standard error of a run holds the text. $1 = the run's label, $2 = the text.
run_warned() {
  if grep -qF -- "$2" "$WORK_DIR/$1.err"; then echo true; else echo false; fi
}

# Prints the measurement and records a failure when it differs from the expected value. $1 = assertion number, $2 = name, $3 = measured, $4 = expected.
expect() {
  echo "$2=$3"
  if [ "$3" != "$4" ]; then
    echo "check-bootstrap.sh: ASSERTION $1 FAILED -- $2 is '$3', expected '$4'" >&2
    FAILED=1
  fi
}

# $1 = file, $2 = file. Prints true when the two are byte-equal.
same_file() {
  if cmp -s "$1" "$2"; then echo true; else echo false; fi
}

# Sets VALUE to the result of one query. $1 = the query.
value_of() {
  VALUE="$(printf '%s\n' "$1" | query)"
}

check_runs() {
  local project_id second_project_id third_project_id fourth_project_id secret_digest program_digest first_url second_url counts_before
  local admin_email admin_id run project_admin_email project_admin_id global_user_id project_user_id
  local unconfirmed_email unconfirmed_error="the address of the user ADMIN_EMAIL names is not confirmed"
  local unaudited_warning="private.audit_append does not exist yet, so a new grant is not recorded in public.admin_audit_log"
  local kept_host_warning="the subdomain of BOOTSTRAP_PROJECT_SUBDOMAIN was not written"
  local breaking_hosts_warning="break the stored tenant zone or reserved labels and must be replaced: 1"
  local unserved_warning="host mode answers 404 for this project"
  local empty_modes='{"contestantApp": {"servedEntityTypes": {"candidate": {"registrationModes": []}}}}'

  value_of 'SELECT gen_random_uuid();'
  project_id="$VALUE"
  value_of 'SELECT gen_random_uuid();'
  second_project_id="$VALUE"
  value_of 'SELECT gen_random_uuid();'
  third_project_id="$VALUE"
  value_of 'SELECT gen_random_uuid();'
  fourth_project_id="$VALUE"
  first_url="http://kong:8000"
  second_url="http://kong:8000/bootstrap-check-second-run"

  export PUBLIC_PROJECT_ID="$project_id"
  export BOOTSTRAP_STORAGE_URL="$first_url"
  export BOOTSTRAP_BEHIND_CLOUDFLARE=true
  # Generated for this run and never printed. The assertions compare its digest.
  SUPABASE_SECRET_KEY="sb_secret_$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')"
  export SUPABASE_SECRET_KEY
  secret_digest="$(printf '%s' "$SUPABASE_SECRET_KEY" | sha256_hex)"

  snapshot "$WORK_DIR/fresh.rows" $ALL_TABLES

  # 1. A non-number refuses the run before any write.
  export BOOTSTRAP_ACCESS_CALLER_MAX=abc
  run_bootstrap refused
  expect 1 refused_run_exit "$RUN_EXIT" 3
  snapshot "$WORK_DIR/refused.rows" $ALL_TABLES
  expect 1 refused_run_rows_unchanged "$(same_file "$WORK_DIR/fresh.rows" "$WORK_DIR/refused.rows")" true
  unset BOOTSTRAP_ACCESS_CALLER_MAX
  export BOOTSTRAP_ADMIN_SECOND_FACTOR=some
  run_bootstrap refused-second-factor
  expect 1 refused_second_factor_run_exit "$RUN_EXIT" 3
  snapshot "$WORK_DIR/refused-second-factor.rows" $ALL_TABLES
  expect 1 refused_second_factor_run_rows_unchanged "$(same_file "$WORK_DIR/fresh.rows" "$WORK_DIR/refused-second-factor.rows")" true
  unset BOOTSTRAP_ADMIN_SECOND_FACTOR
  export BOOTSTRAP_CONTESTANT_SECOND_FACTOR=always
  run_bootstrap refused-contestant-second-factor
  expect 1 refused_contestant_second_factor_run_exit "$RUN_EXIT" 3
  snapshot "$WORK_DIR/refused-contestant-second-factor.rows" $ALL_TABLES
  expect 1 refused_contestant_second_factor_run_rows_unchanged "$(same_file "$WORK_DIR/fresh.rows" "$WORK_DIR/refused-contestant-second-factor.rows")" true
  unset BOOTSTRAP_CONTESTANT_SECOND_FACTOR

  # 2. A refusal in the project step undoes what the deployment step wrote before it.
  export PUBLIC_PROJECT_ID=not-a-uuid
  run_bootstrap refused-project
  expect 2 refused_project_run_exit "$RUN_EXIT" 3
  snapshot "$WORK_DIR/refused-project.rows" $ALL_TABLES
  expect 2 refused_project_run_rows_unchanged "$(same_file "$WORK_DIR/fresh.rows" "$WORK_DIR/refused-project.rows")" true
  export PUBLIC_PROJECT_ID="$project_id"

  # 3. The first run, with the limit not set.
  run_bootstrap first
  expect 3 first_run_exit "$RUN_EXIT" 0
  value_of "SELECT count(*) FROM public.accounts WHERE id = '$ACCOUNT_ID';"
  expect 3 account_rows "$VALUE" 1
  value_of "SELECT count(*) FROM public.projects WHERE id = '$project_id' AND account_id = '$ACCOUNT_ID';"
  expect 3 project_rows "$VALUE" 1
  value_of "SELECT count(*) FROM public.app_settings WHERE project_id = '$project_id';"
  expect 3 settings_rows "$VALUE" 1
  value_of "SELECT settings::text FROM public.app_settings WHERE project_id = '$project_id';"
  expect 3 settings "$VALUE" "$empty_modes"
  value_of "SELECT format('status=%s locales_null=%s', status, locales IS NULL) FROM public.projects WHERE id = '$project_id';"
  expect 3 project_state "$VALUE" "status=active locales_null=t"
  value_of 'SELECT count(*) FROM public.project_domains;'
  expect 3 host_rows "$VALUE" 0
  value_of "SELECT value FROM public.storage_config WHERE key = 'supabase_url';"
  expect 3 supabase_url "$VALUE" "$first_url"
  value_of "SELECT count(*) FROM public.storage_config WHERE key = 'secret_key' AND encode(sha256(convert_to(value, 'UTF8')), 'hex') = '$secret_digest';"
  expect 3 secret_key_matches "$VALUE" 1
  value_of 'SELECT behind_cloudflare FROM private.deployment_settings;'
  expect 3 behind_cloudflare "$VALUE" t
  value_of 'SELECT access_caller_max FROM private.deployment_settings;'
  expect 3 access_caller_max "$VALUE" 30
  value_of 'SELECT admin_second_factor FROM private.deployment_settings;'
  expect 3 admin_second_factor "$VALUE" all

  # 4. An administrator's change, then a second run with another storage address.
  value_of "UPDATE public.projects SET open_for_voters = true WHERE id = '$project_id' RETURNING open_for_voters;"
  row_counts
  counts_before="$COUNTS"
  snapshot "$WORK_DIR/kept-before.rows" $KEPT_TABLES
  export BOOTSTRAP_STORAGE_URL="$second_url"
  run_bootstrap second
  expect 4 second_run_exit "$RUN_EXIT" 0
  row_counts
  expect 4 row_counts "$COUNTS" "$counts_before"
  value_of "SELECT open_for_voters FROM public.projects WHERE id = '$project_id';"
  expect 4 open_for_voters "$VALUE" t
  value_of "SELECT value FROM public.storage_config WHERE key = 'supabase_url';"
  expect 4 supabase_url_after_second_run "$VALUE" "$second_url"
  snapshot "$WORK_DIR/kept-after.rows" $KEPT_TABLES
  expect 4 kept_rows_unchanged "$(same_file "$WORK_DIR/kept-before.rows" "$WORK_DIR/kept-after.rows")" true

  # 5. A number is written.
  export BOOTSTRAP_ACCESS_CALLER_MAX=45
  run_bootstrap caller-max
  expect 5 caller_max_run_exit "$RUN_EXIT" 0
  value_of 'SELECT access_caller_max FROM private.deployment_settings;'
  expect 5 access_caller_max_after_caller_max_run "$VALUE" 45
  unset BOOTSTRAP_ACCESS_CALLER_MAX
  export BOOTSTRAP_ADMIN_SECOND_FACTOR=global
  run_bootstrap second-factor-global
  expect 5 second_factor_global_run_exit "$RUN_EXIT" 0
  value_of 'SELECT admin_second_factor FROM private.deployment_settings;'
  expect 5 admin_second_factor_after_global_run "$VALUE" global
  unset BOOTSTRAP_ADMIN_SECOND_FACTOR
  run_bootstrap second-factor-kept
  expect 5 second_factor_kept_run_exit "$RUN_EXIT" 0
  value_of 'SELECT admin_second_factor FROM private.deployment_settings;'
  expect 5 admin_second_factor_kept "$VALUE" global
  export BOOTSTRAP_ADMIN_SECOND_FACTOR=all
  run_bootstrap second-factor-all
  expect 5 second_factor_all_run_exit "$RUN_EXIT" 0
  value_of 'SELECT admin_second_factor FROM private.deployment_settings;'
  expect 5 admin_second_factor_after_all_run "$VALUE" all
  unset BOOTSTRAP_ADMIN_SECOND_FACTOR
  export BOOTSTRAP_CONTESTANT_SECOND_FACTOR=optional
  run_bootstrap contestant-second-factor-optional
  expect 5 contestant_second_factor_optional_run_exit "$RUN_EXIT" 0
  value_of 'SELECT contestant_second_factor FROM private.deployment_settings;'
  expect 5 contestant_second_factor_after_optional_run "$VALUE" optional
  unset BOOTSTRAP_CONTESTANT_SECOND_FACTOR
  run_bootstrap contestant-second-factor-kept
  expect 5 contestant_second_factor_kept_run_exit "$RUN_EXIT" 0
  value_of 'SELECT contestant_second_factor FROM private.deployment_settings;'
  expect 5 contestant_second_factor_kept "$VALUE" optional
  export CONNECTED_PROGRAMS_SECRET=0123456789012345678901234567890
  run_bootstrap short-program-secret
  expect 5 short_program_secret_run_exit "$RUN_EXIT" 3
  value_of 'SELECT program_secret_hash IS NULL FROM private.deployment_settings;'
  expect 5 short_program_secret_not_stored "$VALUE" t
  CONNECTED_PROGRAMS_SECRET="$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')"
  program_digest="$(printf '%s' "$CONNECTED_PROGRAMS_SECRET" | sha256_hex)"
  run_bootstrap program-secret
  expect 5 program_secret_run_exit "$RUN_EXIT" 0
  unset CONNECTED_PROGRAMS_SECRET
  run_bootstrap program-secret-kept
  value_of "SELECT program_secret_hash = '$program_digest' FROM private.deployment_settings;"
  expect 5 program_secret_hash_matches "$VALUE" t
  export BOOTSTRAP_SUPPORTED_LOCALES=en,english
  run_bootstrap malformed-locales
  expect 5 malformed_locales_run_exit "$RUN_EXIT" 3
  export BOOTSTRAP_SUPPORTED_LOCALES="en, fi ,en"
  run_bootstrap supported-locales
  expect 5 supported_locales_run_exit "$RUN_EXIT" 0
  unset BOOTSTRAP_SUPPORTED_LOCALES
  run_bootstrap supported-locales-kept
  value_of 'SELECT supported_locales FROM private.deployment_settings;'
  expect 5 supported_locales_kept "$VALUE" '{en,fi}'

  # 6. The deployment step by itself needs no project id and writes no project.
  unset PUBLIC_PROJECT_ID
  row_counts
  counts_before="$COUNTS"
  snapshot "$WORK_DIR/deployment-step-before.rows" $KEPT_TABLES
  run_bootstrap deployment-step "$DEPLOYMENT_STEP"
  expect 6 deployment_step_exit "$RUN_EXIT" 0
  row_counts
  expect 6 deployment_step_row_counts "$COUNTS" "$counts_before"
  snapshot "$WORK_DIR/deployment-step-after.rows" $KEPT_TABLES
  expect 6 deployment_step_kept_rows_unchanged "$(same_file "$WORK_DIR/deployment-step-before.rows" "$WORK_DIR/deployment-step-after.rows")" true

  # 7. The project step by itself adds one project and leaves the others alone.
  export PUBLIC_PROJECT_ID="$second_project_id"
  project_snapshot "$WORK_DIR/first-project-before.rows" "$project_id"
  run_bootstrap project-step "$PROJECT_STEP"
  expect 7 project_step_exit "$RUN_EXIT" 0
  value_of "SELECT format('projects=%s settings=%s hosts=%s', (SELECT count(*) FROM public.projects), (SELECT count(*) FROM public.app_settings), (SELECT count(*) FROM public.project_domains));"
  expect 7 project_step_rows "$VALUE" "projects=2 settings=2 hosts=0"
  value_of "SELECT settings::text FROM public.app_settings WHERE project_id = '$second_project_id';"
  expect 7 second_project_settings "$VALUE" "$empty_modes"
  project_snapshot "$WORK_DIR/first-project-after.rows" "$project_id"
  expect 7 first_project_rows_unchanged "$(same_file "$WORK_DIR/first-project-before.rows" "$WORK_DIR/first-project-after.rows")" true
  snapshot "$WORK_DIR/project-step-before.rows" $ALL_TABLES
  run_bootstrap project-step-again "$PROJECT_STEP"
  expect 7 project_step_second_run_exit "$RUN_EXIT" 0
  snapshot "$WORK_DIR/project-step-again.rows" $ALL_TABLES
  expect 7 project_step_second_run_rows_unchanged "$(same_file "$WORK_DIR/project-step-before.rows" "$WORK_DIR/project-step-again.rows")" true
  unset PUBLIC_PROJECT_ID
  run_bootstrap project-step-no-id "$PROJECT_STEP"
  expect 7 project_step_without_id_exit "$RUN_EXIT" 3
  snapshot "$WORK_DIR/project-step-no-id.rows" $ALL_TABLES
  expect 7 project_step_without_id_rows_unchanged "$(same_file "$WORK_DIR/project-step-before.rows" "$WORK_DIR/project-step-no-id.rows")" true

  # 8. The tenant zone, the reserved labels and the default registration modes.
  export BOOTSTRAP_TENANT_ZONE=vaa.example.org
  run_bootstrap zone-only "$DEPLOYMENT_STEP"
  expect 8 zone_only_exit "$RUN_EXIT" 0
  value_of 'SELECT tenant_zone FROM private.deployment_settings;'
  expect 8 tenant_zone_after_zone_only_run "$VALUE" vaa.example.org
  export BOOTSTRAP_RESERVED_SUBDOMAINS="central, admin2 ,central"
  export BOOTSTRAP_CANDIDATE_REGISTRATION_MODES="email,code,email"
  run_bootstrap zone-settings "$DEPLOYMENT_STEP"
  expect 8 zone_settings_exit "$RUN_EXIT" 0
  value_of "SELECT format('%s %s %s', tenant_zone, reserved_subdomains, default_served_entity_types) FROM private.deployment_settings;"
  expect 8 zone_settings "$VALUE" 'vaa.example.org {central,admin2} {"candidate": {"registrationModes": ["email", "code"]}}'
  unset BOOTSTRAP_TENANT_ZONE BOOTSTRAP_RESERVED_SUBDOMAINS BOOTSTRAP_CANDIDATE_REGISTRATION_MODES
  run_bootstrap zone-kept "$DEPLOYMENT_STEP"
  expect 8 zone_kept_exit "$RUN_EXIT" 0
  value_of "SELECT format('%s %s %s', tenant_zone, reserved_subdomains, default_served_entity_types) FROM private.deployment_settings;"
  expect 8 zone_settings_kept "$VALUE" 'vaa.example.org {central,admin2} {"candidate": {"registrationModes": ["email", "code"]}}'
  snapshot "$WORK_DIR/zone-before.rows" $ALL_TABLES
  export BOOTSTRAP_TENANT_ZONE=Not.A.Zone
  run_bootstrap zone-malformed "$DEPLOYMENT_STEP"
  expect 8 zone_malformed_exit "$RUN_EXIT" 3
  snapshot "$WORK_DIR/zone-malformed.rows" $ALL_TABLES
  expect 8 zone_malformed_rows_unchanged "$(same_file "$WORK_DIR/zone-before.rows" "$WORK_DIR/zone-malformed.rows")" true
  unset BOOTSTRAP_TENANT_ZONE

  # 9. A project with a locale subset and a subdomain under the tenant zone.
  export PUBLIC_PROJECT_ID="$third_project_id"
  export BOOTSTRAP_PROJECT_SUBDOMAIN=demo
  export BOOTSTRAP_PROJECT_LOCALES="en,fi"
  run_bootstrap project-with-host "$PROJECT_STEP"
  expect 9 project_with_host_exit "$RUN_EXIT" 0
  value_of "SELECT locales FROM public.projects WHERE id = '$third_project_id';"
  expect 9 third_project_locales "$VALUE" "{en,fi}"
  value_of "SELECT settings::text FROM public.app_settings WHERE project_id = '$third_project_id';"
  expect 9 third_project_settings "$VALUE" '{"contestantApp": {"servedEntityTypes": {"candidate": {"registrationModes": ["email", "code"]}}}}'
  value_of "SELECT string_agg(format('%s %s primary=%s verified=%s', host, kind, is_primary, verified_at IS NOT NULL), ';') FROM public.project_domains WHERE project_id = '$third_project_id';"
  expect 9 third_project_host "$VALUE" "demo.vaa.example.org subdomain primary=t verified=t"
  value_of "SELECT count(*) FROM public.app_settings WHERE project_id IN ('$project_id', '$second_project_id') AND settings::text = '$empty_modes';"
  expect 9 earlier_projects_settings_unchanged "$VALUE" 2
  snapshot "$WORK_DIR/hosts-before.rows" public.project_domains
  export BOOTSTRAP_PROJECT_SUBDOMAIN=other
  run_bootstrap project-other-label "$PROJECT_STEP"
  expect 9 project_other_label_exit "$RUN_EXIT" 0
  expect 9 project_other_label_warned "$(run_warned project-other-label "$kept_host_warning")" true
  snapshot "$WORK_DIR/hosts-other-label.rows" public.project_domains
  expect 9 project_other_label_hosts_unchanged "$(same_file "$WORK_DIR/hosts-before.rows" "$WORK_DIR/hosts-other-label.rows")" true
  unset BOOTSTRAP_PROJECT_SUBDOMAIN BOOTSTRAP_PROJECT_LOCALES
  # `central` stays reserved for assertion 10.
  export BOOTSTRAP_RESERVED_SUBDOMAINS="central,admin2,demo"
  run_bootstrap reserved-taken-label "$DEPLOYMENT_STEP"
  expect 9 reserved_taken_label_exit "$RUN_EXIT" 0
  expect 9 reserved_taken_label_warned "$(run_warned reserved-taken-label "$breaking_hosts_warning")" true
  unset BOOTSTRAP_RESERVED_SUBDOMAINS
  export PUBLIC_PROJECT_ID="$project_id"
  run_bootstrap project-without-host "$PROJECT_STEP"
  expect 9 project_without_host_exit "$RUN_EXIT" 0
  expect 9 project_without_host_warned "$(run_warned project-without-host "$unserved_warning")" true
  export BOOTSTRAP_PROJECT_DOMAIN=example.org
  run_bootstrap project-domain "$PROJECT_STEP"
  expect 9 project_domain_exit "$RUN_EXIT" 0
  expect 9 project_domain_warned "$(run_warned project-domain "$unserved_warning")" false
  value_of "SELECT public.project_for_host('example.org');"
  expect 9 project_for_domain "$VALUE" "$project_id"
  snapshot "$WORK_DIR/domain-before.rows" $ALL_TABLES
  run_bootstrap project-domain-again "$PROJECT_STEP"
  expect 9 project_domain_second_run_exit "$RUN_EXIT" 0
  snapshot "$WORK_DIR/domain-again.rows" $ALL_TABLES
  expect 9 project_domain_second_run_rows_unchanged "$(same_file "$WORK_DIR/domain-before.rows" "$WORK_DIR/domain-again.rows")" true
  export PUBLIC_PROJECT_ID="$second_project_id"
  run_bootstrap domain-taken "$PROJECT_STEP"
  expect 9 domain_taken_exit "$RUN_EXIT" 3
  export BOOTSTRAP_PROJECT_DOMAIN=second.vaa.example.org
  run_bootstrap domain-in-zone "$PROJECT_STEP"
  expect 9 domain_in_zone_exit "$RUN_EXIT" 3
  export BOOTSTRAP_PROJECT_DOMAIN=Not.A.Host
  run_bootstrap domain-malformed "$PROJECT_STEP"
  expect 9 domain_malformed_exit "$RUN_EXIT" 3
  snapshot "$WORK_DIR/domain-refused.rows" $ALL_TABLES
  expect 9 domain_refused_rows_unchanged "$(same_file "$WORK_DIR/domain-before.rows" "$WORK_DIR/domain-refused.rows")" true
  unset BOOTSTRAP_PROJECT_DOMAIN
  run_bootstrap settings-no-host "$SETTINGS_CHECK"
  expect 9 settings_no_host_exit "$RUN_EXIT" 0
  export EXPECTED_HOST=" "
  run_bootstrap settings-blank-host "$SETTINGS_CHECK"
  expect 9 settings_blank_host_exit "$RUN_EXIT" 0
  export EXPECTED_HOST=example.org
  run_bootstrap settings-served-host "$SETTINGS_CHECK"
  expect 9 settings_served_host_exit "$RUN_EXIT" 0
  export EXPECTED_HOST=unregistered.example.org
  run_bootstrap settings-unserved-host "$SETTINGS_CHECK"
  expect 9 settings_unserved_host_exit "$RUN_EXIT" 3
  expect 9 settings_unserved_host_named "$(run_warned settings-unserved-host "check-deployment-settings: the deployment's own domain")" true
  unset EXPECTED_HOST

  # 10. A reserved label is refused and leaves nothing behind.
  export PUBLIC_PROJECT_ID="$fourth_project_id"
  export BOOTSTRAP_PROJECT_SUBDOMAIN=central
  run_bootstrap project-reserved "$PROJECT_STEP"
  expect 10 project_reserved_exit "$RUN_EXIT" 3
  value_of "SELECT format('projects=%s settings=%s hosts=%s', (SELECT count(*) FROM public.projects WHERE id = '$fourth_project_id'), (SELECT count(*) FROM public.app_settings WHERE project_id = '$fourth_project_id'), (SELECT count(*) FROM public.project_domains WHERE project_id = '$fourth_project_id'));"
  expect 10 project_reserved_rows "$VALUE" "projects=0 settings=0 hosts=0"
  # `demo` is no longer reserved here, so only the zone rule can count demo.vaa.example.org.
  export BOOTSTRAP_TENANT_ZONE=example.org
  export BOOTSTRAP_RESERVED_SUBDOMAINS=central
  run_bootstrap parent-zone "$DEPLOYMENT_STEP"
  expect 10 parent_zone_exit "$RUN_EXIT" 0
  expect 10 parent_zone_warned "$(run_warned parent-zone "$breaking_hosts_warning")" true
  export PUBLIC_PROJECT_ID="$third_project_id"
  export BOOTSTRAP_PROJECT_SUBDOMAIN=moved
  run_bootstrap parent-zone-subdomain "$PROJECT_STEP"
  expect 10 parent_zone_subdomain_exit "$RUN_EXIT" 0
  expect 10 parent_zone_subdomain_warned "$(run_warned parent-zone-subdomain "$kept_host_warning")" false
  value_of "SELECT host FROM public.project_domains WHERE project_id = '$third_project_id' AND is_primary AND verified_at IS NOT NULL;"
  expect 10 parent_zone_primary_host "$VALUE" moved.example.org
  unset BOOTSTRAP_TENANT_ZONE BOOTSTRAP_RESERVED_SUBDOMAINS BOOTSTRAP_PROJECT_SUBDOMAIN

  # 11. The first global admin. The address is generated for this run and never printed.
  admin_email="bootstrap-check-$(od -An -N8 -tx1 /dev/urandom | tr -d ' \n')@example.org"
  new_user "$admin_email"
  admin_id="$VALUE"
  ADMIN_EMAIL="$(printf '%s' "$admin_email" | tr '[:lower:]' '[:upper:]')"
  export ADMIN_EMAIL
  run_bootstrap grant "$GRANT_SCRIPT"
  expect 11 grant_exit "$RUN_EXIT" 0
  expect 11 grant_output "$(cat "$WORK_DIR/grant.out")" "global_admin_grants=1"
  value_of "SELECT format('global_admin=%s all=%s', count(*) FILTER (WHERE scope = 'global' AND role = 'admin' AND target_type IS NULL AND target_id IS NULL), count(*)) FROM public.grants WHERE user_id = '$admin_id';"
  expect 11 grant_rows "$VALUE" "global_admin=1 all=1"
  local global_audit_sql="SELECT format('rows=%s actor_null=%s project_null=%s account_null=%s', count(*), bool_and(actor_id IS NULL), bool_and(project_id IS NULL), bool_and(account_id IS NULL)) FROM public.admin_audit_log WHERE action = 'grant.assign' AND subject_user_id = '$admin_id';"
  value_of "$global_audit_sql"
  expect 11 grant_audit_rows "$VALUE" "rows=1 actor_null=t project_null=t account_null=t"
  snapshot "$WORK_DIR/grants-before.rows" public.grants
  run_bootstrap grant-again "$GRANT_SCRIPT"
  expect 11 grant_second_run_exit "$RUN_EXIT" 0
  snapshot "$WORK_DIR/grants-again.rows" public.grants
  expect 11 grant_second_run_rows_unchanged "$(same_file "$WORK_DIR/grants-before.rows" "$WORK_DIR/grants-again.rows")" true
  export ADMIN_EMAIL="nobody-$admin_email"
  run_bootstrap grant-unknown "$GRANT_SCRIPT"
  expect 11 grant_unknown_address_exit "$RUN_EXIT" 3
  snapshot "$WORK_DIR/grants-unknown.rows" public.grants
  expect 11 grant_unknown_address_rows_unchanged "$(same_file "$WORK_DIR/grants-before.rows" "$WORK_DIR/grants-unknown.rows")" true
  unset ADMIN_EMAIL
  run_bootstrap grant-no-address "$GRANT_SCRIPT"
  expect 11 grant_without_address_exit "$RUN_EXIT" 3
  snapshot "$WORK_DIR/grants-no-address.rows" public.grants
  expect 11 grant_without_address_rows_unchanged "$(same_file "$WORK_DIR/grants-before.rows" "$WORK_DIR/grants-no-address.rows")" true
  new_user "$(printf '%s' "$admin_email" | tr '[:lower:]' '[:upper:]')"
  export ADMIN_EMAIL="$admin_email"
  run_bootstrap grant-two-users "$GRANT_SCRIPT"
  expect 11 grant_two_users_exit "$RUN_EXIT" 3
  snapshot "$WORK_DIR/grants-two-users.rows" public.grants
  expect 11 grant_two_users_rows_unchanged "$(same_file "$WORK_DIR/grants-before.rows" "$WORK_DIR/grants-two-users.rows")" true
  unconfirmed_email="bootstrap-check-$(od -An -N8 -tx1 /dev/urandom | tr -d ' \n')@example.org"
  new_user "$unconfirmed_email" NULL
  export ADMIN_EMAIL="$unconfirmed_email"
  run_bootstrap grant-unconfirmed "$GRANT_SCRIPT"
  expect 11 grant_unconfirmed_exit "$RUN_EXIT" 3
  expect 11 grant_unconfirmed_named "$(run_warned grant-unconfirmed "$unconfirmed_error")" true
  snapshot "$WORK_DIR/grants-unconfirmed.rows" public.grants
  expect 11 grant_unconfirmed_rows_unchanged "$(same_file "$WORK_DIR/grants-before.rows" "$WORK_DIR/grants-unconfirmed.rows")" true
  value_of "$global_audit_sql"
  expect 11 grant_audit_rows_after_later_runs "$VALUE" "rows=1 actor_null=t project_null=t account_null=t"
  for run in grant grant-again grant-unknown grant-no-address grant-two-users; do
    expect 11 "address_printed_by_${run//-/_}" "$(run_printed "$run" "$admin_email")" false
  done
  expect 11 address_printed_by_grant_unconfirmed "$(run_printed grant-unconfirmed "$unconfirmed_email")" false

  # 12. A project's administrator. Another address, generated for this run and never printed.
  project_admin_email="bootstrap-check-$(od -An -N8 -tx1 /dev/urandom | tr -d ' \n')@example.org"
  new_user "$project_admin_email"
  project_admin_id="$VALUE"
  export ADMIN_EMAIL="$project_admin_email"
  export PUBLIC_PROJECT_ID="$project_id"
  local project_audit_sql="SELECT format('rows=%s project=%s actor_null=%s account_null=%s', count(*), string_agg(DISTINCT project_id::text, ','), bool_and(actor_id IS NULL), bool_and(account_id IS NULL)) FROM public.admin_audit_log WHERE action = 'grant.assign' AND subject_user_id = '$project_admin_id';"
  run_bootstrap project-grant "$PROJECT_GRANT_SCRIPT"
  expect 12 project_grant_exit "$RUN_EXIT" 0
  expect 12 project_grant_output "$(cat "$WORK_DIR/project-grant.out")" "grants_on_project=1"
  value_of "SELECT format('project_admin=%s all=%s', count(*) FILTER (WHERE scope = 'project' AND role = 'admin' AND target_type IS NULL AND target_id = '$project_id'), count(*)) FROM public.grants WHERE user_id = '$project_admin_id';"
  expect 12 project_grant_rows "$VALUE" "project_admin=1 all=1"
  snapshot "$WORK_DIR/project-grants-before.rows" public.grants
  value_of "$project_audit_sql"
  expect 12 project_grant_audit_rows "$VALUE" "rows=1 project=$project_id actor_null=t account_null=t"
  run_bootstrap project-grant-again "$PROJECT_GRANT_SCRIPT"
  expect 12 project_grant_second_run_exit "$RUN_EXIT" 0
  snapshot "$WORK_DIR/project-grants-again.rows" public.grants
  expect 12 project_grant_second_run_rows_unchanged "$(same_file "$WORK_DIR/project-grants-before.rows" "$WORK_DIR/project-grants-again.rows")" true
  value_of "$project_audit_sql"
  expect 12 project_grant_audit_rows_after_second_run "$VALUE" "rows=1 project=$project_id actor_null=t account_null=t"
  export PUBLIC_PROJECT_ID="$fourth_project_id"
  run_bootstrap project-grant-unknown "$PROJECT_GRANT_SCRIPT"
  expect 12 project_grant_unknown_project_exit "$RUN_EXIT" 3
  snapshot "$WORK_DIR/project-grants-unknown.rows" public.grants
  expect 12 project_grant_unknown_project_rows_unchanged "$(same_file "$WORK_DIR/project-grants-before.rows" "$WORK_DIR/project-grants-unknown.rows")" true
  value_of "SELECT count(*) FROM public.admin_audit_log WHERE action = 'grant.assign' AND subject_user_id = '$project_admin_id';"
  expect 12 project_grant_audit_rows_after_unknown_project "$VALUE" 1
  export ADMIN_EMAIL="$unconfirmed_email"
  export PUBLIC_PROJECT_ID="$project_id"
  run_bootstrap project-grant-unconfirmed "$PROJECT_GRANT_SCRIPT"
  expect 12 project_grant_unconfirmed_exit "$RUN_EXIT" 3
  expect 12 project_grant_unconfirmed_named "$(run_warned project-grant-unconfirmed "$unconfirmed_error")" true
  snapshot "$WORK_DIR/project-grants-unconfirmed.rows" public.grants
  expect 12 project_grant_unconfirmed_rows_unchanged "$(same_file "$WORK_DIR/project-grants-before.rows" "$WORK_DIR/project-grants-unconfirmed.rows")" true
  for run in project-grant project-grant-again project-grant-unknown; do
    expect 12 "address_printed_by_${run//-/_}" "$(run_printed "$run" "$project_admin_email")" false
  done
  expect 12 address_printed_by_project_grant_unconfirmed "$(run_printed project-grant-unconfirmed "$unconfirmed_email")" false

  # 13. Without the audit writer, both scripts still grant. The triggers and claim_invitations call the writer by name when they run, so nothing depends on it in the catalogue.
  value_of 'DROP FUNCTION private.audit_append(uuid, uuid, uuid, text, text[], jsonb, uuid); SELECT 1;'
  ADMIN_EMAIL="bootstrap-check-$(od -An -N8 -tx1 /dev/urandom | tr -d ' \n')@example.org"
  export ADMIN_EMAIL
  new_user "$ADMIN_EMAIL"
  global_user_id="$VALUE"
  run_bootstrap grant-without-writer "$GRANT_SCRIPT"
  expect 13 grant_without_writer_exit "$RUN_EXIT" 0
  expect 13 grant_without_writer_warned "$(run_warned grant-without-writer "$unaudited_warning")" true
  value_of "SELECT count(*) FROM public.grants WHERE user_id = '$global_user_id' AND scope = 'global' AND role = 'admin';"
  expect 13 grant_without_writer_rows "$VALUE" 1
  ADMIN_EMAIL="bootstrap-check-$(od -An -N8 -tx1 /dev/urandom | tr -d ' \n')@example.org"
  export PUBLIC_PROJECT_ID="$project_id"
  new_user "$ADMIN_EMAIL"
  project_user_id="$VALUE"
  run_bootstrap project-grant-without-writer "$PROJECT_GRANT_SCRIPT"
  expect 13 project_grant_without_writer_exit "$RUN_EXIT" 0
  expect 13 project_grant_without_writer_warned "$(run_warned project-grant-without-writer "$unaudited_warning")" true
  value_of "SELECT count(*) FROM public.grants WHERE user_id = '$project_user_id' AND scope = 'project' AND target_id = '$project_id' AND role = 'admin';"
  expect 13 project_grant_without_writer_rows "$VALUE" 1
  unset ADMIN_EMAIL PUBLIC_PROJECT_ID
}

# Creates a user with the address and sets VALUE to its id. $1 = the address, $2 = the SQL value of email_confirmed_at (default: now(), a confirmed address).
new_user() {
  value_of "INSERT INTO auth.users (id, instance_id, email, encrypted_password, aud, role, email_confirmed_at, raw_user_meta_data, raw_app_meta_data, created_at, updated_at) VALUES (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', '$1', '', 'authenticated', 'authenticated', ${2:-now()}, '{}'::jsonb, '{}'::jsonb, now(), now()) RETURNING id;"
}

# Prints the hex SHA-256 digest of standard input.
sha256_hex() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum | cut -d' ' -f1
  else
    shasum -a 256 | cut -d' ' -f1
  fi
}

main "$@"
