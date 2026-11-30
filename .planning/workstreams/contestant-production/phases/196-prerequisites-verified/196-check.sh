#!/usr/bin/env bash
# Read-only prerequisite checker for phase 196 (OPS-01, OPS-02, criterion 3); writes nothing; exit 0 = GATE=pass, 1 = GATE=blocked, 2 = not in a git checkout.
set -u

TOP=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "196-check: not inside a git work tree" >&2; exit 2; }
cd "$TOP" || { echo "196-check: cannot enter $TOP" >&2; exit 2; }

D=.planning/workstreams/deployment
P=$D/phases/189.1.2-move-the-deployment-to-supabase-publishable-and-secret-keys
E=$P/evidence
V178=.planning/phases/178-sign-in-email-code-registration/178-VERIFICATION.md
V179=.planning/phases/179-identity-provider-registration-coverage-close/179-VERIFICATION.md
ROOT_ROADMAP=.planning/ROADMAP.md
ROOT_STATE=.planning/STATE.md
TODO_NAME=2026-10-11-migrate-to-supabase-publishable-keys-after-streams-merge.md
REQS=.planning/workstreams/contestant-production/REQUIREMENTS.md
CLOSED_NOTE=2026-10-21-179-identity-lookup-pages-every-auth-user.md
TFVARS=infra/envs/staging/supabase/terraform.tfvars

TOTAL=0
FAILED=0
DETAIL=""

# check <ID> <owner> <command...>: the command sets DETAIL on failure; its output is discarded.
check() {
  local id=$1 owner=$2
  shift 2
  DETAIL=""
  TOTAL=$((TOTAL + 1))
  if "$@" >/dev/null 2>&1; then
    echo "CHECK_${id}=pass"
  else
    FAILED=$((FAILED + 1))
    echo "CHECK_${id}=fail owner=${owner} ${DETAIL:-failed}"
  fi
}

# Frontmatter block: lines between the first two '---' lines.
frontmatter() {
  [ -f "$1" ] || return 1
  awk '/^---[[:space:]]*$/{n++; if (n==2) exit; next} n==1' "$1"
}

fm_value() {
  frontmatter "$1" 2>/dev/null | awk -v k="$2" '{ line=$0; sub(/^[[:space:]]+/, "", line) } index(line, k ": ")==1 { v=substr(line, length(k)+3); gsub(/^["'\'' ]+|["'\'' ]+$/, "", v); print v; exit }'
}

has_line() {
  # has_line <file> <exact line>
  [ -f "$1" ] || { DETAIL="missing $1"; return 1; }
  grep -qx -- "$2" "$1" || { DETAIL="no line '$2' in $1"; return 1; }
}

has_pattern() {
  # has_pattern <file> <anchored ERE> <label>
  [ -f "$1" ] || { DETAIL="missing $1"; return 1; }
  grep -qE -- "$2" "$1" || { DETAIL="no line matching $3 in $1"; return 1; }
}

observation_date() {
  git log --format=%cs -S'STAGING_ON_NEW_KEYS_WITH_LEGACY_DISABLED=observed' -- "$E/189.1.2-15-disable-legacy.md" 2>/dev/null | tail -n 1
}

merge_needed_count() {
  if git rev-parse --verify -q origin/feat/deployment-terraform-supabase >/dev/null 2>&1; then
    git rev-list --count HEAD..origin/feat/deployment-terraform-supabase 2>/dev/null || echo 0
  else
    echo 0
  fi
}

# --- A1: 189.1.2 record ---
c_a1_1() {
  [ -f "$D/ROADMAP.md" ] || { DETAIL="missing $D/ROADMAP.md"; return 1; }
  grep -q '^- \[x\] \*\*Phase 189\.1\.2:' "$D/ROADMAP.md" || { DETAIL="Phase 189.1.2 unticked in $D/ROADMAP.md"; return 1; }
}
c_a1_2() {
  [ -f "$P/189.1.2-VERIFICATION.md" ] || { DETAIL="missing $P/189.1.2-VERIFICATION.md"; return 1; }
  frontmatter "$P/189.1.2-VERIFICATION.md" | grep -qE '^status: passed[[:space:]]*$' || { DETAIL="frontmatter status is not 'passed' in $P/189.1.2-VERIFICATION.md"; return 1; }
}
c_a1_3() {
  local plans=0 sums=0 first="" f s
  [ -d "$P" ] || { DETAIL="missing $P"; return 1; }
  for f in "$P"/189.1.2-[0-9][0-9]-PLAN.md; do
    [ -f "$f" ] || continue
    plans=$((plans + 1))
    s=${f%-PLAN.md}-SUMMARY.md
    if [ -f "$s" ]; then sums=$((sums + 1)); elif [ -z "$first" ]; then first=$(basename "$f"); fi
  done
  if [ "$plans" -eq 0 ]; then DETAIL="no 189.1.2 plan found in $P"; return 1; fi
  if [ -n "$first" ]; then DETAIL="first plan without summary: $first (summaries ${sums}/${plans})"; return 1; fi
}
c_a1_4() {
  if [ -f ".planning/todos/pending/$TODO_NAME" ]; then DETAIL="todo still in .planning/todos/pending/$TODO_NAME"; return 1; fi
  [ -f ".planning/todos/completed/$TODO_NAME" ] || { DETAIL="missing .planning/todos/completed/$TODO_NAME"; return 1; }
}

# --- A2: dated staging observation ---
c_a2_1a() { has_line "$E/189.1.2-15-disable-legacy.md" 'LEGACY_ANON_STATUS_AFTER=401'; }
c_a2_1b() {
  local f=$E/189.1.2-15-disable-legacy.md
  [ -f "$f" ] || { DETAIL="missing $f"; return 1; }
  if grep -qx 'SITTING_B=rolled-back' "$f"; then DETAIL="rolled-back"; return 1; fi
  grep -qx 'SITTING_B=complete' "$f" || { DETAIL="no line 'SITTING_B=complete' in $f"; return 1; }
}
c_a2_1c() {
  has_line "$E/189.1.2-15-disable-legacy.md" 'STAGING_ON_NEW_KEYS_WITH_LEGACY_DISABLED=observed' || return 1
  has_pattern "$E/189.1.2-15-disable-legacy.md" '^PUBLIC_READ_AFTER=20[06]$' 'PUBLIC_READ_AFTER=200|206'
}
c_a2_1d() {
  local d
  d=$(observation_date)
  printf '%s' "$d" | grep -qE '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' || { DETAIL="observation-date-unresolved"; return 1; }
}
c_a2_2a() { has_line "$E/189.1.2-14-switch-keys.md" 'TRIGGER_DELETE_STATUS=200'; }
c_a2_2b() { has_line "$E/189.1.2-13-deploy.md" 'RUN_CONCLUSION=success'; }
c_a2_2c() { has_line "$E/189.1.2-13-deploy.md" 'SERVED_KEY_SHAPE_AFTER=sb_publishable'; }
c_a2_3a() { has_line "$E/189.1.2-16-closing-gates.md" 'TRACE_FUT_02=complete'; }
c_a2_3b() { has_line "$E/189.1.2-16-closing-e2e.md" 'E2E_GATE=green'; }
c_a2_3c() { has_line "$E/189.1.2-16-closing-gates.md" 'RESIDUE_UNCLASSIFIED=none'; }
c_a2_4() { has_pattern "$TFVARS" '^legacy_api_keys_enabled *= *false *$' 'legacy_api_keys_enabled = false'; }
c_a2_5() { has_pattern "$E/189.1.2-19-ci-evidence.md" '^CI_RUN_ID=[0-9]+$' 'CI_RUN_ID=<digits>'; }

# --- A3: delivered 189.1.2 code on this tree ---
c_a3_1() {
  local n m
  if git grep -q PUBLIC_SUPABASE_ANON_KEY -- apps/frontend/src; then
    n=$(git grep -l PUBLIC_SUPABASE_ANON_KEY -- apps/frontend/src | wc -l | tr -d ' ')
    DETAIL="PUBLIC_SUPABASE_ANON_KEY still named in ${n} files under apps/frontend/src"
    m=$(merge_needed_count)
    [ "${m:-0}" -gt 0 ] 2>/dev/null && DETAIL="$DETAIL merge-needed=$m"
    return 1
  fi
}
c_a3_2() {
  [ -f scripts/assert-env-names-current.mjs ] || { DETAIL="missing scripts/assert-env-names-current.mjs"; return 1; }
  node scripts/assert-env-names-current.mjs .env.example || { DETAIL="scripts/assert-env-names-current.mjs exits non-zero on the tracked template"; return 1; }
}
c_a3_3() {
  git grep -q PUBLIC_SUPABASE_PUBLISHABLE_KEY -- apps/frontend/src || { DETAIL="PUBLIC_SUPABASE_PUBLISHABLE_KEY named nowhere under apps/frontend/src"; return 1; }
}
c_a3_4() {
  compgen -G 'apps/supabase/supabase/migrations/00006_*.sql' >/dev/null || { DETAIL="missing apps/supabase/supabase/migrations/00006_*.sql"; return 1; }
}
c_a3_5() {
  local files
  files=$(git grep -lE 'sb_secret_[A-Za-z0-9_-]{10,}' -- . ':!.planning' 2>/dev/null | tr '\n' ' ')
  if [ -n "$files" ]; then DETAIL="secret-shaped literal in files: ${files% }"; return 1; fi
}

# --- B1: 178/179 record ---
c_roadmap_tick() {
  [ -f "$ROOT_ROADMAP" ] || { DETAIL="missing $ROOT_ROADMAP"; return 1; }
  grep -q "^- \[x\] \*\*Phase $1:" "$ROOT_ROADMAP" || { DETAIL="Phase $1 unticked in $ROOT_ROADMAP"; return 1; }
}
progress_col() {
  # progress_col <phase> <column index> : field of the progress row '| <phase>. ...'
  [ -f "$ROOT_ROADMAP" ] || return 1
  awk -F'|' -v p="| $1. " -v c="$2" 'index($0, p)==1 { v=$c; gsub(/^[[:space:]]+|[[:space:]]+$/, "", v); print v; exit }' "$ROOT_ROADMAP"
}
c_progress_complete() {
  local v
  [ -f "$ROOT_ROADMAP" ] || { DETAIL="missing $ROOT_ROADMAP"; return 1; }
  v=$(progress_col "$1" 4)
  case "$v" in
    Complete*) return 0 ;;
    "") DETAIL="no progress row for $1 in $ROOT_ROADMAP"; return 1 ;;
    *) DETAIL="progress row $1 reads '$v'"; return 1 ;;
  esac
}
c_verification_passed() {
  local s
  [ -f "$1" ] || { DETAIL="missing $1"; return 1; }
  if frontmatter "$1" | grep -qE '^status: passed[[:space:]]*$'; then return 0; fi
  s=$(fm_value "$1" status)
  DETAIL="frontmatter status: ${s:-absent} in $1"
  return 1
}

# --- B3: delivered 178/179 code ---
c_b3_1() {
  local p
  for p in \
    apps/frontend/src/lib/contestant/gates/gates.ts \
    apps/frontend/src/lib/contestant/gates/gateViews.ts \
    apps/frontend/src/lib/contestant/gates/IdentityProviderGate.svelte \
    apps/frontend/src/lib/contestant/gates/ContestantSetPasswordGate.svelte \
    apps/frontend/src/lib/server/contestant/registrationGuard.ts \
    apps/frontend/src/routes/api/auth/callback/+server.ts \
    apps/frontend/src/routes/api/oidc/authorize/+server.ts \
    apps/frontend/src/routes/api/oidc/callback/+server.ts \
    apps/frontend/src/routes/api/contestant/identity-provider/+server.ts \
    apps/frontend/src/routes/contestant/register/identity-provider/error \
    apps/supabase/supabase/functions/account-access/linkIssue.ts \
    apps/supabase/supabase/functions/account-access/addressConfirmation.ts \
    tests/tests/utils/mailedLink.ts \
    tests/tests/specs/contestant/contestant-code-registration.spec.ts \
    tests/tests/specs/contestant/contestant-email-registration.spec.ts \
    tests/tests/specs/contestant/contestant-identity-provider.spec.ts \
    scripts/assert-e2e-coverage-tags.mjs; do
    test -e "$p" || { DETAIL="missing $p"; return 1; }
  done
}
c_b3_2() {
  local files
  files=$(git grep -lE 'checkRegistrationKey|CheckRegistrationData|resetPasswordForEmail|toCallbackUrl|ContestantAppSetPassword' -- . ':!.planning' ':!tests/e2e-runs' 2>/dev/null | tr '\n' ' ')
  if [ -n "$files" ]; then DETAIL="legacy symbols in: ${files% }"; return 1; fi
}
c_b3_3() {
  local hits
  [ -d apps/frontend/src/routes ] || { DETAIL="missing apps/frontend/src/routes"; return 1; }
  hits=$(find apps/frontend/src/routes -ipath '*preregister*' 2>/dev/null | head -n 3 | tr '\n' ' ')
  if [ -n "$hits" ]; then DETAIL="preregister paths: ${hits% }"; return 1; fi
}
c_b3_4() {
  [ -f scripts/assert-e2e-coverage-tags.mjs ] || { DETAIL="missing scripts/assert-e2e-coverage-tags.mjs"; return 1; }
  node scripts/assert-e2e-coverage-tags.mjs || { DETAIL="scripts/assert-e2e-coverage-tags.mjs exits non-zero"; return 1; }
}
c_b3_5() {
  [ -f scripts/assert-no-preregister.mjs ] && return 0
  [ -f "$V179" ] && grep -q '^REG14_GUARD_RETIRED=' "$V179" && return 0
  DETAIL="missing scripts/assert-no-preregister.mjs and no REG14_GUARD_RETIRED= line in $V179"
  return 1
}

# --- C1: this workstream's todo citations ---
c_c1() {
  local n bad=""
  [ -f "$REQS" ] || { DETAIL="missing $REQS"; return 1; }
  for n in $(grep -oE '[0-9]{4}-[0-9]{2}-[0-9]{2}-[A-Za-z0-9._-]+\.md' "$REQS" | sort -u); do
    if [ "$n" = "$CLOSED_NOTE" ]; then
      [ -f ".planning/todos/completed/$n" ] || bad="$bad $n(closed-note-missing)"
    elif [ ! -f ".planning/todos/pending/$n" ]; then
      if [ -f ".planning/todos/completed/$n" ]; then
        # A todo this milestone closed is fine when every requirement citing it is ticked complete.
        grep -F "$n" "$REQS" | grep -qvE '^- \[x\] ' && bad="$bad $n(completed)"
      else bad="$bad $n(unresolved)"; fi
    fi
  done
  if [ -n "$bad" ]; then DETAIL="citations:$bad"; return 1; fi
}

check A1_1 deployment-session c_a1_1
check A1_2 deployment-session c_a1_2
check A1_3 deployment-session c_a1_3
check A1_4 deployment-session c_a1_4
check A2_1a deployment-session c_a2_1a
check A2_1b deployment-session c_a2_1b
check A2_1c deployment-session c_a2_1c
check A2_1d deployment-session c_a2_1d
check A2_2a deployment-session c_a2_2a
check A2_2b deployment-session c_a2_2b
check A2_2c deployment-session c_a2_2c
check A2_3a deployment-session c_a2_3a
check A2_3b deployment-session c_a2_3b
check A2_3c deployment-session c_a2_3c
check A2_4 deployment-session c_a2_4
check A2_5 deployment-session c_a2_5
check A3_1 deployment-session c_a3_1
check A3_2 deployment-session c_a3_2
check A3_3 deployment-session c_a3_3
check A3_4 deployment-session c_a3_4
check A3_5 deployment-session c_a3_5
check B1_1 v2.16-session c_roadmap_tick 178
check B1_2 v2.16-session c_roadmap_tick 179
check B1_3a v2.16-session c_progress_complete 178
check B1_3b v2.16-session c_progress_complete 179
check B1_4 v2.16-session c_verification_passed "$V178"
check B1_5 v2.16-session c_verification_passed "$V179"
check B3_1 v2.16-session c_b3_1
check B3_2 v2.16-session c_b3_2
check B3_3 v2.16-session c_b3_3
check B3_4 v2.16-session c_b3_4
check B3_5 v2.16-session c_b3_5
check C1 contestant-production c_c1

# --- Non-gating information ---
if [ -f "$ROOT_STATE" ] && grep -q '178 and 179 remain open' "$ROOT_STATE"; then
  echo "INFO_B2_1=stale owner=v2.16-session ($ROOT_STATE still says 178 and 179 remain open)"
else
  echo "INFO_B2_1=ok"
fi
echo "INFO_A3_6=$(git grep -l SUPABASE_SERVICE_ROLE_KEY -- . ':!.planning' 2>/dev/null | wc -l | tr -d ' ')"
for ph in 178 179; do
  vf=$V178; [ "$ph" = 179 ] && vf=$V179
  if frontmatter "$vf" 2>/dev/null | grep -q '^operator_acceptance:'; then
    echo "INFO_B_ACCEPTANCE_${ph}=present"
  else
    echo "INFO_B_ACCEPTANCE_${ph}=absent"
  fi
done

# --- Facts ---
or_unknown() { if [ -n "${1:-}" ]; then printf '%s' "$1"; else printf 'unknown'; fi; }
echo "FACT_HEAD=$(or_unknown "$(git rev-parse HEAD 2>/dev/null)")"
echo "FACT_BRANCH=$(or_unknown "$(git branch --show-current 2>/dev/null)")"
echo "FACT_DATE_UTC=$(date -u +%FT%TZ)"
echo "FACT_SHALLOW=$(or_unknown "$(git rev-parse --is-shallow-repository 2>/dev/null)")"
if git rev-parse --verify -q origin/feat/deployment-terraform-supabase >/dev/null 2>&1; then
  echo "FACT_DEPLOY_BRANCH_AHEAD=$(or_unknown "$(git rev-list --count HEAD..origin/feat/deployment-terraform-supabase 2>/dev/null)")"
else
  echo "FACT_DEPLOY_BRANCH_AHEAD=no-ref"
fi
echo "FACT_A1_2_VERIFIED=$(or_unknown "$(fm_value "$P/189.1.2-VERIFICATION.md" verified)")"
echo "FACT_A2_1_OBSERVED=$(or_unknown "$(observation_date)")"
echo "FACT_B1_4_VERIFIED=$(or_unknown "$(fm_value "$V178" verified)")"
echo "FACT_B1_4_ACCEPTED=$(or_unknown "$(fm_value "$V178" accepted_at)")"
echo "FACT_B1_5_VERIFIED=$(or_unknown "$(fm_value "$V179" verified)")"
echo "FACT_B1_5_ACCEPTED=$(or_unknown "$(fm_value "$V179" accepted_at)")"
echo "FACT_B1_3A_DATE=$(or_unknown "$(progress_col 178 5)")"
echo "FACT_B1_3B_DATE=$(or_unknown "$(progress_col 179 5)")"

echo "CHECKS_TOTAL=${TOTAL} CHECKS_FAILED=${FAILED}"
if [ "$FAILED" -eq 0 ]; then
  echo "GATE=pass"
  exit 0
fi
echo "GATE=blocked"
exit 1
