#!/usr/bin/env bash
#
# check-bootstrap.sh -- Run infra/scripts/bootstrap.sql against a fresh database of its own, more than once, and assert the rows it writes.
#
# The bootstrap script is otherwise run only against a deployment's database, so a defect in it would first be met there. This check builds a database from apps/supabase/supabase/migrations in an isolated instance (apps/supabase/scripts/isolated-instance.sh, instance `bootstrap-check`, ports from PORT_BASE_BOOTSTRAP), runs the script against it four times and reads the five tables it writes: public.accounts, public.projects, public.app_settings, public.storage_config and private.deployment_settings.
#
# What it asserts, in order:
#   1. A run with BOOTSTRAP_ACCESS_CALLER_MAX set to a non-number exits 3 and leaves every row of the five tables as the fresh database had it.
#   2. A first run with BOOTSTRAP_ACCESS_CALLER_MAX not set exits 0 and writes the account, the project and its settings row, both storage_config rows with the given values, and the deployment settings with the given `behind_cloudflare` and `access_caller_max` left at 30.
#   3. After an administrator's change (`open_for_voters` set to true), a second run with a changed BOOTSTRAP_STORAGE_URL exits 0, adds no row, keeps the account, project and settings rows exactly as they were and writes the new address.
#   4. A run with BOOTSTRAP_ACCESS_CALLER_MAX=45 exits 0 and writes 45.
#
# How it connects. Every PG* variable is unset when the check starts, and every statement runs through `docker exec` in the database container of the instance this check started, so no other database can be reached. Each value the bootstrap script reads is made up by the check: a fresh project id, an address and a secret key generated for the run, which is never printed. A value is passed to the container by name with `docker exec -e NAME`, never on a command line, and the script is read from standard input.
#
# Usage:
#   ```sh
#   infra/scripts/check-bootstrap.sh
#   infra/scripts/check-bootstrap.sh --script <path>
#   ```
#
#   --script <path>   OPTIONAL. The bootstrap script to run. Default: infra/scripts/bootstrap.sql. A relative path is resolved against the REPO ROOT, never against $PWD.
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
HARNESS="$REPO_ROOT/apps/supabase/scripts/isolated-instance.sh"
MIGRATIONS_DIR="$REPO_ROOT/apps/supabase/supabase/migrations"

INSTANCE="bootstrap-check"
PORT_BASE_BOOTSTRAP=55600
# isolated-instance.sh names an instance's database container with this prefix and the instance's name.
CONTAINER_PREFIX="supabase_db_openvaa-iso-"
DB_ROLE="postgres"
DB_NAME="postgres"
# The account every project of a deployment belongs to; bootstrap.sql writes it under this id.
ACCOUNT_ID="00000000-0000-0000-0000-000000000001"
# The variables bootstrap.sql reads, passed by name to each run that sets them.
PASSED_VARIABLES="PUBLIC_PROJECT_ID BOOTSTRAP_STORAGE_URL SUPABASE_SECRET_KEY BOOTSTRAP_BEHIND_CLOUDFLARE BOOTSTRAP_ACCESS_CALLER_MAX"

SCRIPT_UNDER_TEST="$REPO_ROOT/infra/scripts/bootstrap.sql"
WORK_DIR=""
CONTAINER=""
OWNS_INSTANCE=0
FAILED=0
RUN_EXIT=0

main() {
  local name
  for name in $(compgen -v PG || true) $(compgen -v BOOTSTRAP_ || true) PUBLIC_PROJECT_ID SUPABASE_SECRET_KEY SUPABASE_SERVICE_ROLE_KEY; do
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
  if [ ! -f "$HARNESS" ]; then
    fatal "the instance harness is not at $HARNESS" 2
  fi
  if ! command -v docker >/dev/null 2>&1; then
    fatal "docker is not on PATH" 2
  fi

  trap on_exit EXIT
  trap on_interrupt INT TERM HUP

  local tmp_base="${TMPDIR:-/tmp}"
  WORK_DIR="$(mktemp -d "${tmp_base%/}/openvaa-bootstrap-check.XXXXXX")" || fatal "could not create a working directory under $tmp_base" 2

  start_instance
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

# Status 0 when the harness lists the instance, 1 when it does not, 2 when the harness could not say.
instance_exists() {
  local listed name
  listed="$(bash "$HARNESS" list </dev/null)" || return 2
  for name in $listed; do
    if [ "$name" = "$INSTANCE" ]; then
      return 0
    fi
  done
  return 1
}

start_instance() {
  local exists=0 status=0
  instance_exists || exists=$?
  if [ "$exists" -eq 0 ]; then
    fatal "an instance named '$INSTANCE' already exists. Another run of this check may be in progress; if none is, run: bash $HARNESS stop --name $INSTANCE" 2
  fi
  if [ "$exists" -ne 1 ]; then
    fatal "the harness could not list its instances" 2
  fi
  # Claimed before the start, so that a start cut short by a signal is torn down as well.
  OWNS_INSTANCE=1
  bash "$HARNESS" start --name "$INSTANCE" --port-base "$PORT_BASE_BOOTSTRAP" --migrations "$MIGRATIONS_DIR" </dev/null >&2 || status=$?
  if [ "$status" -eq 4 ]; then
    # The harness refused before it started anything, so nothing here is this run's to stop.
    OWNS_INSTANCE=0
  fi
  if [ "$status" -eq 130 ]; then
    exit 130
  fi
  if [ "$status" -ne 0 ]; then
    fatal "the database could not be built from $MIGRATIONS_DIR: the harness exited $status and its output is above" 2
  fi

  # Only the container's name is taken from the harness's `env` output; the rest of it holds the local database password.
  CONTAINER="$(bash "$HARNESS" env --name "$INSTANCE" </dev/null | sed -n 's/^ISO_DB_CONTAINER=//p')" || fatal "the harness could not describe the instance '$INSTANCE'" 2
  if [ "$CONTAINER" != "$CONTAINER_PREFIX$INSTANCE" ]; then
    fatal "the harness names the database container as '$CONTAINER', expected '$CONTAINER_PREFIX$INSTANCE'" 2
  fi
}

# Stops the instance when it is listed. A start that failed has removed its own instance, and that is not an error here.
stop_instance() {
  local exists=0
  instance_exists || exists=$?
  case "$exists" in
    0) ;;
    1) return 0 ;;
    *) return 1 ;;
  esac
  bash "$HARNESS" stop --name "$INSTANCE" </dev/null >&2
}

on_exit() {
  local status=$?
  trap - EXIT
  # A signal during the teardown must not leave the instance half removed. An ignored signal stays ignored in the harness too.
  trap '' INT TERM HUP
  if [ "$OWNS_INSTANCE" -eq 1 ]; then
    if stop_instance; then
      OWNS_INSTANCE=0
    else
      echo "check-bootstrap.sh: FATAL -- the instance this run started could not be stopped. Run: bash $HARNESS stop --name $INSTANCE" >&2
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
  { printf '\\set ON_ERROR_STOP on\n'; cat; } | docker exec -i "$CONTAINER" psql -X -q -At -U "$DB_ROLE" -d "$DB_NAME" -f - 2>"$WORK_DIR/query.err" || status=$?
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

ALL_TABLES="public.accounts public.projects public.app_settings public.storage_config private.deployment_settings"
# The rows a second run leaves exactly as they are.
KEPT_TABLES="public.accounts public.projects public.app_settings"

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

# Runs the bootstrap script in the instance, passing by name each of its variables that is set here. $1 = a label for the run's output files. Sets RUN_EXIT.
run_bootstrap() {
  local name
  local flags=()
  for name in $PASSED_VARIABLES; do
    if [ -n "${!name+x}" ]; then
      flags+=(-e "$name")
    fi
  done
  RUN_EXIT=0
  docker exec -i "${flags[@]}" "$CONTAINER" psql -X -q -U "$DB_ROLE" -d "$DB_NAME" -f - <"$SCRIPT_UNDER_TEST" >"$WORK_DIR/$1.out" 2>"$WORK_DIR/$1.err" || RUN_EXIT=$?
  if [ -s "$WORK_DIR/$1.err" ]; then
    sed "s/^/check-bootstrap.sh: run '$1': /" "$WORK_DIR/$1.err" >&2 || true
  fi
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
  local project_id secret_digest first_url second_url counts_before

  value_of 'SELECT gen_random_uuid();'
  project_id="$VALUE"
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

  # 2. The first run, with the limit not set.
  unset BOOTSTRAP_ACCESS_CALLER_MAX
  run_bootstrap first
  expect 2 first_run_exit "$RUN_EXIT" 0
  value_of "SELECT count(*) FROM public.accounts WHERE id = '$ACCOUNT_ID';"
  expect 2 account_rows "$VALUE" 1
  value_of "SELECT count(*) FROM public.projects WHERE id = '$project_id' AND account_id = '$ACCOUNT_ID';"
  expect 2 project_rows "$VALUE" 1
  value_of "SELECT count(*) FROM public.app_settings WHERE project_id = '$project_id';"
  expect 2 settings_rows "$VALUE" 1
  value_of "SELECT value FROM public.storage_config WHERE key = 'supabase_url';"
  expect 2 supabase_url "$VALUE" "$first_url"
  value_of "SELECT count(*) FROM public.storage_config WHERE key = 'secret_key' AND encode(sha256(convert_to(value, 'UTF8')), 'hex') = '$secret_digest';"
  expect 2 secret_key_matches "$VALUE" 1
  value_of 'SELECT behind_cloudflare FROM private.deployment_settings;'
  expect 2 behind_cloudflare "$VALUE" t
  value_of 'SELECT access_caller_max FROM private.deployment_settings;'
  expect 2 access_caller_max "$VALUE" 30

  # 3. An administrator's change, then a second run with another storage address.
  value_of "UPDATE public.projects SET open_for_voters = true WHERE id = '$project_id' RETURNING open_for_voters;"
  row_counts
  counts_before="$COUNTS"
  snapshot "$WORK_DIR/kept-before.rows" $KEPT_TABLES
  export BOOTSTRAP_STORAGE_URL="$second_url"
  run_bootstrap second
  expect 3 second_run_exit "$RUN_EXIT" 0
  row_counts
  expect 3 row_counts "$COUNTS" "$counts_before"
  value_of "SELECT open_for_voters FROM public.projects WHERE id = '$project_id';"
  expect 3 open_for_voters "$VALUE" t
  value_of "SELECT value FROM public.storage_config WHERE key = 'supabase_url';"
  expect 3 supabase_url_after_second_run "$VALUE" "$second_url"
  snapshot "$WORK_DIR/kept-after.rows" $KEPT_TABLES
  expect 3 kept_rows_unchanged "$(same_file "$WORK_DIR/kept-before.rows" "$WORK_DIR/kept-after.rows")" true

  # 4. A number is written.
  export BOOTSTRAP_ACCESS_CALLER_MAX=45
  run_bootstrap caller-max
  expect 4 caller_max_run_exit "$RUN_EXIT" 0
  value_of 'SELECT access_caller_max FROM private.deployment_settings;'
  expect 4 access_caller_max_after_caller_max_run "$VALUE" 45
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
