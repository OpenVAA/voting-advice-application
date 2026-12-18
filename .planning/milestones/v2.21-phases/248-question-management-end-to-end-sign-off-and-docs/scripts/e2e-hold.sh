#!/usr/bin/env bash
# e2e-hold.sh <run-name> [<project>]
#
# The phase's only E2E entry point. Inside one hold of the shared stack lock it
#   1. resets the database to this worktree's migrations (`yarn db:reset`),
#   2. compares the applied versions with the worktree's migration prefixes and
#      appends one line to ../evidence/248-applied-versions.txt,
#   3. runs tests/scripts/e2e-run.sh into tests/e2e-runs/<run-name>
#      (--no-db-reset --no-watch, plus --project <project> when given),
#   4. derives summary.json with tests/scripts/e2e-evidence.mjs.
#
# Exit codes: the wrapper's status; 2 usage error (wrong worktree, no run name,
# run directory already present); 3 db:reset failed or the applied versions do
# not match the worktree's migrations (no run is made).
set -euo pipefail

WT=/home/user/voting-advice-application
LOCK=/tmp/claude-0/openvaa-stack.lock

TOP="$(git rev-parse --show-toplevel 2>/dev/null || true)"
if [ "$TOP" != "$WT" ]; then
  echo "e2e-hold.sh: must run inside $WT (top level is '${TOP:-none}')" >&2
  exit 2
fi
if [ "$#" -lt 1 ] || [ "$#" -gt 2 ] || [ -z "${1:-}" ]; then
  echo "usage: $0 <run-name> [<project>]" >&2
  exit 2
fi
RUN_NAME="$1"
PROJECT="${2:-}"
case "$RUN_NAME" in
  */* | . | ..)
    echo "e2e-hold.sh: <run-name> must be a plain directory name" >&2
    exit 2
    ;;
esac
if [ -e "$WT/tests/e2e-runs/$RUN_NAME" ]; then
  echo "e2e-hold.sh: tests/e2e-runs/$RUN_NAME already exists; every run gets a new directory" >&2
  exit 2
fi

export WT RUN_NAME PROJECT
export EVIDENCE="$WT/.planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/evidence/248-applied-versions.txt"
export DB="postgresql://postgres:postgres@127.0.0.1:54322/postgres"

mkdir -p "$(dirname "$LOCK")"
# -o: the lock fd is closed before the command runs, so dockerd started under the hold never inherits it.
flock -o /tmp/claude-0/openvaa-stack.lock bash -c '
  set -uo pipefail
  cd "$WT"
  if ! yarn db:reset; then
    echo "e2e-hold.sh: yarn db:reset failed; no run" >&2
    exit 3
  fi
  APPLIED="$(psql "$DB" -X -tAc "select version from supabase_migrations.schema_migrations order by version" | paste -sd, -)"
  FILES="$(for f in apps/supabase/supabase/migrations/*.sql; do b="$(basename "$f")"; echo "${b%%_*}"; done | sort | paste -sd, -)"
  VERDICT=MISMATCH
  if [ -n "$APPLIED" ] && [ "$APPLIED" = "$FILES" ]; then VERDICT=OK; fi
  mkdir -p "$(dirname "$EVIDENCE")"
  LINE="$(date -u +%Y-%m-%dT%H:%M:%SZ) HEAD=$(git rev-parse --short HEAD) run=$RUN_NAME applied=$APPLIED verdict=$VERDICT"
  echo "$LINE" >> "$EVIDENCE"
  echo "$LINE"
  if [ "$VERDICT" != OK ]; then
    echo "e2e-hold.sh: applied versions differ from the worktree migrations ($FILES); no run" >&2
    exit 3
  fi
  ARGS=(--run-dir "tests/e2e-runs/$RUN_NAME" --no-db-reset --no-watch)
  if [ -n "$PROJECT" ]; then ARGS+=(--project "$PROJECT"); fi
  set +e
  tests/scripts/e2e-run.sh "${ARGS[@]}"
  STATUS=$?
  node tests/scripts/e2e-evidence.mjs "tests/e2e-runs/$RUN_NAME"
  exit "$STATUS"
'
