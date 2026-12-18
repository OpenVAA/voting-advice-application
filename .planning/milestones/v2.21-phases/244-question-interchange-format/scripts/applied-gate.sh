#!/usr/bin/env bash
# applied-gate.sh — the applied-version gate every stack hold of Phase 244 runs after its `yarn db:reset`.
#
# Usage (from /home/user/wt-244, inside the hold, right after the reset):
#   applied-gate.sh <label> <with-00029|without-00029>
#
# PASS only when
#   - the versions in supabase_migrations.schema_migrations equal the five-digit prefixes of this
#     worktree's apps/supabase/supabase/migrations/*.sql exactly;
#   - with-00029: 00029 is applied and is the last applied version; without-00029: no 00029 is applied;
#   - 00028 is applied if and only if a 00028_* migration is committed on this worktree's HEAD.
# Appends `<UTC time> <short HEAD> <label> applied=[<list>] <PASS|FAIL: reason>` to
# evidence/244-applied-versions.txt and exits non-zero on FAIL.
set -u

WT=/home/user/wt-244
PHASE_DIR=.planning/workstreams/admin-content/phases/244-question-interchange-format
LOG="$WT/$PHASE_DIR/evidence/244-applied-versions.txt"
DB_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"
QUERY="select coalesce(string_agg(version, ' ' order by version), '') from supabase_migrations.schema_migrations"

label="${1:-}"
mode="${2:-}"
if [ -z "$label" ] || { [ "$mode" != "with-00029" ] && [ "$mode" != "without-00029" ]; }; then
  echo "usage: applied-gate.sh <label> <with-00029|without-00029>" >&2
  exit 2
fi

toplevel=$(git rev-parse --show-toplevel 2>/dev/null || true)
if [ "$toplevel" != "$WT" ]; then
  echo "applied-gate: must run from $WT (toplevel is '$toplevel')" >&2
  exit 2
fi
mkdir -p "$(dirname "$LOG")"

if command -v psql >/dev/null 2>&1; then
  applied=$(psql "$DB_URL" -X -tAc "$QUERY" 2>&1)
  status=$?
else
  applied=$(docker exec supabase_db_openvaa-local psql -U postgres -X -tAc "$QUERY" 2>&1)
  status=$?
fi

expected=$(ls apps/supabase/supabase/migrations/*.sql 2>/dev/null | sed -E 's#.*/([0-9]{5})_.*#\1#' | sort | tr '\n' ' ' | sed 's/ $//')
head_has_00028=no
git ls-tree --name-only HEAD apps/supabase/supabase/migrations/ | command grep -q '/00028_' && head_has_00028=yes

reason=""
if [ "$status" -ne 0 ]; then
  reason="psql failed: $applied"
  applied=""
elif [ "$applied" != "$expected" ]; then
  reason="applied differs from worktree migrations [$expected]"
fi
last="${applied##* }"
if [ -z "$reason" ]; then
  if [ "$mode" = "with-00029" ] && [ "$last" != "00029" ]; then
    reason="00029 is not the last applied version"
  elif [ "$mode" = "without-00029" ] && [[ " $applied " == *" 00029 "* ]]; then
    reason="00029 is applied"
  fi
fi
if [ -z "$reason" ]; then
  applied_has_00028=no
  [[ " $applied " == *" 00028 "* ]] && applied_has_00028=yes
  if [ "$applied_has_00028" != "$head_has_00028" ]; then
    reason="00028 applied=$applied_has_00028 but committed on HEAD=$head_has_00028"
  fi
fi

verdict="PASS"
[ -n "$reason" ] && verdict="FAIL: $reason"
line="$(date -u +%Y-%m-%dT%H:%M:%SZ) $(git rev-parse --short HEAD) $label applied=[$applied] $verdict"
echo "$line" >> "$LOG"
echo "applied-gate: $line"
[ "$verdict" = "PASS" ]
