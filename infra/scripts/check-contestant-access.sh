#!/usr/bin/env bash
#
# check-contestant-access.sh -- Run infra/scripts/contestant-access.sql against a database of its own, seeded by infra/scripts/bootstrap.sql, and assert what it reads, writes and refuses.
#
# The settings command is otherwise run only against a deployment's database, whose settings row bootstrap.sql wrote without an `access` member. This check builds a database from apps/supabase/supabase/migrations in an isolated instance (apps/supabase/scripts/isolated-instance.sh, instance `contestant-access-check`, ports from PORT_BASE_CONTESTANT_ACCESS), runs bootstrap.sql once and then the command, and after every run reads the settings row itself: its `md5(settings::text)`, the value at the path the run set, the members beside it and `updated_at`. The command's exit status alone is never taken as the result.
#
# What it asserts, in order:
#   1. bootstrap.sql runs once and exits 0, and its settings row holds no `access` member and the registration modes it was given.
#   2. The read form (CONTESTANT_ACCESS_SET not set) exits 0, prints the shipped defaults for the three `access` values with `source=default`, the stored registration modes with `source=stored` and `open_for_voters=false`, never prints the project id, and leaves the row byte-identical with the same `updated_at`.
#   3. `underMaintenance=true` exits 0, prints the value before and after and `changed=yes`, stores `true` at `access.underMaintenance` and leaves every other member of `settings` as it was; `underMaintenance=false` then stores `false`.
#   4. `contestantEditing=locked`, then `nominationsLocked`, then `open`, each exits 0, and private.project_contestant_editing answers the word set.
#   5. `contestantApp=false` exits 0 and private.project_contestant_app_closed answers true; `contestantApp=true` then answers false.
#   6. With an `organization` entry planted in `contestantApp.servedEntityTypes`, `candidateRegistrationModes=identity_provider` exits 0, public.get_public_app_settings answers `["identity_provider"]` for the candidate type and the `organization` entry is unchanged; the empty value then stores `[]`.
#   7. `candidateRegistrationModes=email,identity_provider,email` stores `["identity_provider", "email"]`: each mode once, in the order identity_provider, email, code.
#   8. Each of these exits 3, says why on standard error in a message that begins `contestant-access:`, and leaves the settings row byte-identical with the same `updated_at`: an unknown key, a value outside its key's words for each of the four keys, a value with no `=`, a malformed project id, an id that names no project, a project with no settings row and a settings row whose `settings` is a JSON array.
#   9. A second `underMaintenance=true` right after the first prints `changed=no` and leaves the row byte-identical with the same `updated_at`.
#  10. With `"closed"` planted at `access.contestantEditing` and `false` at `access.underMaintenance`, the read form prints `contestant_editing="closed" source=invalid`, and `underMaintenance=true`, which writes before the database's readers refuse the row, exits 3, says why on standard error in a message that begins `contestant-access:` and leaves the row byte-identical with the same `updated_at`. The row is then restored.
#
# How it connects. Every PG* variable is unset when the check starts, and every statement runs through `docker exec` in the database container of the instance this check started, so no other database can be reached. Each value a script reads is passed to the container by name with `docker exec -e NAME`, never on a command line, and each script is read from standard input.
#
# Usage:
#   ```sh
#   infra/scripts/check-contestant-access.sh
#   infra/scripts/check-contestant-access.sh --script <path>
#   ```
#
#   --script <path>   OPTIONAL. The settings command to run. Default: infra/scripts/contestant-access.sql. A relative path is resolved against the REPO ROOT, never against $PWD.
#   -h, --help        Print this header and exit 0.
#
# Output: on standard output, one `name=value` line for each measurement and a last line `contestant_access_check=pass` or `contestant_access_check=fail`. A failed assertion is named on standard error, with its number from the list above. Progress and the harness's output go to standard error.
#
# Prerequisites. This script ASSERTS them; it never performs them:
#   1. `yarn install` has run: isolated-instance.sh uses the CLI in node_modules of the repository root.
#   2. Docker is running. psql is the one inside the database container.
#   3. No instance named `contestant-access-check` exists, and the ports from PORT_BASE_CONTESTANT_ACCESS to ten above it are free.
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
SEED_SCRIPT="$REPO_ROOT/infra/scripts/bootstrap.sql"
# The two steps bootstrap.sql includes by a path relative to its own.
SEED_STEPS=("bootstrap-deployment.sql" "bootstrap-project.sql")
# Where the bootstrap scripts are copied to in the database container.
CONTAINER_SCRIPTS_DIR="/tmp/contestant-access-check-scripts"

INSTANCE="contestant-access-check"
PORT_BASE_CONTESTANT_ACCESS=55700
# isolated-instance.sh names an instance's database container with this prefix and the instance's name.
CONTAINER_PREFIX="supabase_db_openvaa-iso-"
DB_ROLE="postgres"
DB_NAME="postgres"
# The registration modes bootstrap.sql is given, and the list it stores from them.
SEED_MODES="email"

SCRIPT_UNDER_TEST="$REPO_ROOT/infra/scripts/contestant-access.sql"
WORK_DIR=""
FAILED=0
RUN_EXIT=0
PROJECT_ID=""

main() {
  local name
  for name in $(compgen -v PG || true) $(compgen -v BOOTSTRAP_ || true) PUBLIC_PROJECT_ID CONTESTANT_ACCESS_SET SUPABASE_SECRET_KEY SUPABASE_SERVICE_ROLE_KEY; do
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
    fatal "the settings command is not a file: $SCRIPT_UNDER_TEST" 2
  fi
  if [ ! -f "$SEED_SCRIPT" ]; then
    fatal "the bootstrap script is not at $SEED_SCRIPT" 2
  fi
  for name in "${SEED_STEPS[@]}"; do
    [ -f "$(dirname "$SEED_SCRIPT")/$name" ] || fatal "the bootstrap step is not at $(dirname "$SEED_SCRIPT")/$name" 2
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
  WORK_DIR="$(mktemp -d "${tmp_base%/}/openvaa-contestant-access-check.XXXXXX")" || fatal "could not create a working directory under $tmp_base" 2

  start_owned_instance "$INSTANCE" "$PORT_BASE_CONTESTANT_ACCESS" "$MIGRATIONS_DIR"
  if [ "$ISO_DB_CONTAINER" != "$CONTAINER_PREFIX$INSTANCE" ]; then
    fatal "the harness names the database container as '$ISO_DB_CONTAINER', expected '$CONTAINER_PREFIX$INSTANCE'" 2
  fi
  check_runs

  echo "contestant_access_check_seconds=$SECONDS"
  if [ "$FAILED" -ne 0 ]; then
    echo "contestant_access_check=fail"
    exit 1
  fi
  echo "contestant_access_check=pass"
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
      echo "check-contestant-access.sh: FATAL -- the instance this run started could not be stopped. Run: bash $ISO_HARNESS stop --name $INSTANCE" >&2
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
  echo "check-contestant-access.sh: FATAL -- interrupted" >&2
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

# Sets VALUE to the result of one query. $1 = the query.
value_of() {
  VALUE="$(printf '%s\n' "$1" | query)"
}

# Sets STATE to the digest of the project's settings and its `updated_at`, or `no-row`. $1 = project id.
row_state() {
  value_of "SELECT coalesce((SELECT md5(settings::text) || '|' || updated_at::text FROM public.app_settings WHERE project_id = '$1'), 'no-row');"
  STATE="$VALUE"
}

# Copies bootstrap.sql and its steps into the database container and makes them readable for psql, which runs as another user than docker cp writes as.
copy_bootstrap() {
  local path
  docker exec "$ISO_DB_CONTAINER" mkdir -p "$CONTAINER_SCRIPTS_DIR" >&2 || fatal "could not create $CONTAINER_SCRIPTS_DIR in the database container" 2
  for path in "$SEED_SCRIPT" "${SEED_STEPS[@]/#/$(dirname "$SEED_SCRIPT")/}"; do
    docker cp "$path" "$ISO_DB_CONTAINER:$CONTAINER_SCRIPTS_DIR/$(basename "$path")" >&2 || fatal "could not copy $path into the database container" 2
  done
  docker exec -u 0 "$ISO_DB_CONTAINER" chmod -R a+rX "$CONTAINER_SCRIPTS_DIR" >&2 || fatal "could not make $CONTAINER_SCRIPTS_DIR readable in the database container" 2
}

# Runs bootstrap.sql in the instance with the variables it requires. Sets RUN_EXIT.
run_bootstrap() {
  RUN_EXIT=0
  PUBLIC_PROJECT_ID="$PROJECT_ID" \
    BOOTSTRAP_STORAGE_URL="http://kong:8000" \
    BOOTSTRAP_BEHIND_CLOUDFLARE=true \
    BOOTSTRAP_CANDIDATE_REGISTRATION_MODES="$SEED_MODES" \
    SUPABASE_SECRET_KEY="sb_secret_$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')" \
    docker exec -e PUBLIC_PROJECT_ID -e BOOTSTRAP_STORAGE_URL -e BOOTSTRAP_BEHIND_CLOUDFLARE -e BOOTSTRAP_CANDIDATE_REGISTRATION_MODES -e SUPABASE_SECRET_KEY \
    "$ISO_DB_CONTAINER" psql -X -q -U "$DB_ROLE" -d "$DB_NAME" -f "$CONTAINER_SCRIPTS_DIR/$(basename "$SEED_SCRIPT")" >"$WORK_DIR/bootstrap.out" 2>"$WORK_DIR/bootstrap.err" || RUN_EXIT=$?
  if [ -s "$WORK_DIR/bootstrap.err" ]; then
    sed "s/^/check-contestant-access.sh: bootstrap: /" "$WORK_DIR/bootstrap.err" >&2 || true
  fi
}

# Runs the settings command in the instance, as an operator runs it: `psql -X -f`. Sets RUN_EXIT; its standard output is in $WORK_DIR/<label>.out.
# $1 = a label for the run's output files, $2 = the project id, $3 = the value of CONTESTANT_ACCESS_SET, or the word `unset` to leave it out of the environment.
run_command() {
  RUN_EXIT=0
  local flags=(-e PUBLIC_PROJECT_ID)
  [ "$3" = "unset" ] || flags+=(-e CONTESTANT_ACCESS_SET)
  PUBLIC_PROJECT_ID="$2" CONTESTANT_ACCESS_SET="$3" docker exec -i "${flags[@]}" "$ISO_DB_CONTAINER" psql -X -U "$DB_ROLE" -d "$DB_NAME" -f - <"$SCRIPT_UNDER_TEST" >"$WORK_DIR/$1.out" 2>"$WORK_DIR/$1.err" || RUN_EXIT=$?
  if [ -s "$WORK_DIR/$1.err" ]; then
    sed "s/^/check-contestant-access.sh: run '$1': /" "$WORK_DIR/$1.err" >&2 || true
  fi
}

# Prints the lines of a run's standard output joined with `;`. $1 = label.
output_of() {
  tr '\n' ';' <"$WORK_DIR/$1.out" | sed 's/;$//'
}

# Prints the run's output line that begins with $2, or nothing. $1 = label.
output_line() {
  grep -E "^$2=" "$WORK_DIR/$1.out" || true
}

# Prints the measurement and records a failure when it differs from the expected value. $1 = assertion number, $2 = name, $3 = measured, $4 = expected.
expect() {
  echo "$2=$3"
  if [ "$3" != "$4" ]; then
    echo "check-contestant-access.sh: ASSERTION $1 FAILED -- $2 is '$3', expected '$4'" >&2
    FAILED=1
  fi
}

check_runs() {
  local state_before others_before

  value_of 'SELECT gen_random_uuid();'
  PROJECT_ID="$VALUE"

  # 1. The production-shaped row.
  copy_bootstrap
  run_bootstrap
  expect 1 bootstrap_exit "$RUN_EXIT" 0
  value_of "SELECT settings ? 'access' FROM public.app_settings WHERE project_id = '$PROJECT_ID';"
  expect 1 bootstrap_row_has_access "$VALUE" f
  value_of "SELECT settings #> '{contestantApp,servedEntityTypes,candidate,registrationModes}' FROM public.app_settings WHERE project_id = '$PROJECT_ID';"
  expect 1 bootstrap_registration_modes "$VALUE" '["email"]'

  # 2. The read form.
  row_state "$PROJECT_ID"
  state_before="$STATE"
  run_command read "$PROJECT_ID" unset
  expect 2 read_exit "$RUN_EXIT" 0
  expect 2 read_output "$(output_of read)" "contestant_app=true source=default;contestant_editing=open source=default;under_maintenance=false source=default;candidate_registration_modes=email source=stored;open_for_voters=false"
  expect 2 read_output_names_project "$(grep -c -F "$PROJECT_ID" "$WORK_DIR/read.out" || true)" 0
  row_state "$PROJECT_ID"
  expect 2 read_row_unchanged "$([ "$STATE" = "$state_before" ] && echo true || echo false)" true

  # 3. The maintenance page on and off, on a row with no `access` member.
  value_of "SELECT (settings - 'access')::text FROM public.app_settings WHERE project_id = '$PROJECT_ID';"
  others_before="$VALUE"
  run_command maintenance-on "$PROJECT_ID" "underMaintenance=true"
  expect 3 maintenance_on_exit "$RUN_EXIT" 0
  expect 3 maintenance_on_changed "$(output_line maintenance-on changed)" "changed=yes"
  expect 3 maintenance_on_before "$(output_line maintenance-on before_under_maintenance)" "before_under_maintenance=false source=default"
  expect 3 maintenance_on_after "$(output_line maintenance-on after_under_maintenance)" "after_under_maintenance=true source=stored"
  value_of "SELECT coalesce((settings #> '{access,underMaintenance}')::text, 'absent') FROM public.app_settings WHERE project_id = '$PROJECT_ID';"
  expect 3 maintenance_on_stored "$VALUE" true
  value_of "SELECT (settings - 'access')::text FROM public.app_settings WHERE project_id = '$PROJECT_ID';"
  expect 3 maintenance_on_others_unchanged "$([ "$VALUE" = "$others_before" ] && echo true || echo false)" true
  run_command maintenance-off "$PROJECT_ID" "underMaintenance=false"
  expect 3 maintenance_off_exit "$RUN_EXIT" 0
  value_of "SELECT coalesce((settings #> '{access,underMaintenance}')::text, 'absent') FROM public.app_settings WHERE project_id = '$PROJECT_ID';"
  expect 3 maintenance_off_stored "$VALUE" false

  # 4. Contestant editing, read back by the database's own reader.
  local word
  for word in locked nominationsLocked open; do
    run_command "editing-$word" "$PROJECT_ID" "contestantEditing=$word"
    expect 4 "editing_${word}_exit" "$RUN_EXIT" 0
    value_of "SELECT private.project_contestant_editing('$PROJECT_ID');"
    expect 4 "editing_${word}_read_by_database" "$VALUE" "$word"
  done

  # 5. The Contestant App switched off and on.
  run_command app-closed "$PROJECT_ID" "contestantApp=false"
  expect 5 app_closed_exit "$RUN_EXIT" 0
  value_of "SELECT private.project_contestant_app_closed('$PROJECT_ID');"
  expect 5 app_closed_read_by_database "$VALUE" t
  run_command app-open "$PROJECT_ID" "contestantApp=true"
  expect 5 app_open_exit "$RUN_EXIT" 0
  value_of "SELECT private.project_contestant_app_closed('$PROJECT_ID');"
  expect 5 app_open_read_by_database "$VALUE" f

  # 6. The candidate's registration modes, beside a served organization.
  local organization_before
  value_of "UPDATE public.app_settings SET settings = jsonb_set(settings, '{contestantApp,servedEntityTypes,organization}', '{\"registrationModes\": [\"email\"]}') WHERE project_id = '$PROJECT_ID' RETURNING (settings #> '{contestantApp,servedEntityTypes,organization}')::text;"
  organization_before="$VALUE"
  run_command modes-identity-provider "$PROJECT_ID" "candidateRegistrationModes=identity_provider"
  expect 6 modes_identity_provider_exit "$RUN_EXIT" 0
  value_of "SELECT (public.get_public_app_settings('$PROJECT_ID') #> '{contestantApp,servedEntityTypes,candidate,registrationModes}')::text;"
  expect 6 modes_identity_provider_public_answer "$VALUE" '["identity_provider"]'
  value_of "SELECT (settings #> '{contestantApp,servedEntityTypes,organization}')::text FROM public.app_settings WHERE project_id = '$PROJECT_ID';"
  expect 6 modes_organization_unchanged "$([ "$VALUE" = "$organization_before" ] && echo true || echo false)" true
  run_command modes-empty "$PROJECT_ID" "candidateRegistrationModes="
  expect 6 modes_empty_exit "$RUN_EXIT" 0
  value_of "SELECT (settings #> '{contestantApp,servedEntityTypes,candidate,registrationModes}')::text FROM public.app_settings WHERE project_id = '$PROJECT_ID';"
  expect 6 modes_empty_stored "$VALUE" '[]'

  # 7. Repeats and order.
  run_command modes-repeated "$PROJECT_ID" "candidateRegistrationModes=email,identity_provider,email"
  expect 7 modes_repeated_exit "$RUN_EXIT" 0
  value_of "SELECT (settings #> '{contestantApp,servedEntityTypes,candidate,registrationModes}')::text FROM public.app_settings WHERE project_id = '$PROJECT_ID';"
  expect 7 modes_repeated_stored "$VALUE" '["identity_provider", "email"]'

  # 8. Refusals. Each case is `<label> <project whose row is compared> <PUBLIC_PROJECT_ID> <CONTESTANT_ACCESS_SET>`.
  local bare_project array_project label row_project project input state_before
  value_of 'SELECT gen_random_uuid();'
  bare_project="$VALUE"
  value_of "INSERT INTO public.projects (id, account_id, name) VALUES ('$bare_project', '00000000-0000-0000-0000-000000000001', 'no settings row') RETURNING id;"
  value_of 'SELECT gen_random_uuid();'
  array_project="$VALUE"
  value_of "INSERT INTO public.projects (id, account_id, name) VALUES ('$array_project', '00000000-0000-0000-0000-000000000001', 'array settings') RETURNING id;"
  value_of "INSERT INTO public.app_settings (project_id, settings) VALUES ('$array_project', '[]'::jsonb) RETURNING project_id;"
  value_of 'SELECT gen_random_uuid();'
  while read -r label row_project project input; do
    row_state "$row_project"
    state_before="$STATE"
    run_command "refused-$label" "$project" "$input"
    expect 8 "refused_${label}_exit" "$RUN_EXIT" 3
    expect 8 "refused_${label}_says_why" "$(grep -q -F 'contestant-access:' "$WORK_DIR/refused-$label.err" && echo true || echo false)" true
    row_state "$row_project"
    expect 8 "refused_${label}_row_unchanged" "$([ "$STATE" = "$state_before" ] && echo true || echo false)" true
  done <<CASES
unknown_key $PROJECT_ID $PROJECT_ID voterApp=false
app_not_boolean $PROJECT_ID $PROJECT_ID contestantApp=no
editing_not_word $PROJECT_ID $PROJECT_ID contestantEditing=closed
maintenance_not_boolean $PROJECT_ID $PROJECT_ID underMaintenance=yes
mode_unknown $PROJECT_ID $PROJECT_ID candidateRegistrationModes=email,sms
no_equals $PROJECT_ID $PROJECT_ID underMaintenance
malformed_project_id $PROJECT_ID not-a-uuid underMaintenance=true
no_such_project $PROJECT_ID $VALUE underMaintenance=true
no_settings_row $bare_project $bare_project underMaintenance=true
settings_not_object $array_project $array_project underMaintenance=true
CASES

  # 9. A repeated set writes nothing.
  run_command repeat-first "$PROJECT_ID" "underMaintenance=true"
  expect 9 repeat_first_changed "$(output_line repeat-first changed)" "changed=yes"
  row_state "$PROJECT_ID"
  state_before="$STATE"
  run_command repeat-second "$PROJECT_ID" "underMaintenance=true"
  expect 9 repeat_second_exit "$RUN_EXIT" 0
  expect 9 repeat_second_changed "$(output_line repeat-second changed)" "changed=no"
  row_state "$PROJECT_ID"
  expect 9 repeat_second_row_unchanged "$([ "$STATE" = "$state_before" ] && echo true || echo false)" true

  # 10. A stored value the database's readers refuse: the set writes, is refused after the write, and the write is undone.
  local settings_before
  value_of "SELECT settings::text FROM public.app_settings WHERE project_id = '$PROJECT_ID';"
  settings_before="$VALUE"
  value_of "UPDATE public.app_settings SET settings = jsonb_set(jsonb_set(settings, '{access,contestantEditing}', '\"closed\"'), '{access,underMaintenance}', 'false') WHERE project_id = '$PROJECT_ID' RETURNING project_id;"
  row_state "$PROJECT_ID"
  state_before="$STATE"
  run_command invalid-read "$PROJECT_ID" unset
  expect 10 invalid_read_exit "$RUN_EXIT" 0
  expect 10 invalid_read_editing "$(output_line invalid-read contestant_editing)" 'contestant_editing="closed" source=invalid'
  run_command invalid-set "$PROJECT_ID" "underMaintenance=true"
  expect 10 invalid_set_exit "$RUN_EXIT" 3
  expect 10 invalid_set_says_why "$(grep -q -F 'contestant-access:' "$WORK_DIR/invalid-set.err" && echo true || echo false)" true
  row_state "$PROJECT_ID"
  expect 10 invalid_set_row_unchanged "$([ "$STATE" = "$state_before" ] && echo true || echo false)" true
  value_of "UPDATE public.app_settings SET settings = \$restore\$$settings_before\$restore\$::jsonb WHERE project_id = '$PROJECT_ID' RETURNING project_id;"
}

main "$@"
