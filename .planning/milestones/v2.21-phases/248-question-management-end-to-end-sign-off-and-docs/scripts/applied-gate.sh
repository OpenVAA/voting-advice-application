#!/usr/bin/env bash
# applied-gate.sh <label> <last|has> <version>
#
# Compares the migration versions applied to the local database
# (supabase_migrations.schema_migrations) with the five-digit prefixes of this
# worktree's apps/supabase/supabase/migrations/ files.
#
#   last  - ok when the two lists are equal and the last applied version is <version>
#   has   - ok when the two lists are equal, <version> is applied exactly once and
#           `git status --porcelain -- apps/supabase/supabase/migrations` is empty
#
# Appends one line (UTC time, short HEAD, label, mode:version, applied, files,
# verdict) to ../evidence/248-applied-versions.txt and prints it.
# Reads only; never resets. DB defaults to the local Supabase Postgres.
#
# Exit codes: 0 ok, 3 mismatch, 2 usage error.
set -euo pipefail

if [ "$#" -ne 3 ]; then
  echo "usage: $0 <label> <last|has> <version>" >&2
  exit 2
fi
LABEL="$1"
MODE="$2"
VERSION="$3"
case "$MODE" in
  last | has) ;;
  *)
    echo "mode must be last or has" >&2
    exit 2
    ;;
esac

cd "$(git rev-parse --show-toplevel)"
DB="${DB:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
EVIDENCE=.planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/evidence/248-applied-versions.txt
mkdir -p "$(dirname "$EVIDENCE")"

A="$(psql "$DB" -X -tAc "select coalesce(string_agg(version, ',' order by version), '') from supabase_migrations.schema_migrations")"
F="$(ls apps/supabase/supabase/migrations | sed -nE 's/^([0-9]{5})_.*/\1/p' | sort | paste -sd, -)"

VERDICT=FAIL
if [ "$A" = "$F" ]; then
  if [ "$MODE" = last ]; then
    if [ "${A##*,}" = "$VERSION" ]; then VERDICT=ok; fi
  else
    N="$(psql "$DB" -X -tAc "select count(*) from supabase_migrations.schema_migrations where version = '$VERSION'")"
    S="$(git status --porcelain -- apps/supabase/supabase/migrations)"
    if [ "$N" = 1 ] && [ -z "$S" ]; then VERDICT=ok; fi
  fi
fi

LINE="$(date -u +%Y-%m-%dT%H:%M:%SZ) $(git rev-parse --short HEAD) $LABEL $MODE:$VERSION applied=$A files=$F verdict=$VERDICT"
echo "$LINE" >> "$EVIDENCE"
echo "$LINE"
[ "$VERDICT" = ok ] || exit 3
