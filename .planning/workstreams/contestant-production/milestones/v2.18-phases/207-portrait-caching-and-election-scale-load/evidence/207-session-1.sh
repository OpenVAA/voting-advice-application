#!/usr/bin/env bash
# Phase 207, operator session 1 (plan 08 writes it; plan 09 runs it): the
# whole of the first sitting in one script, in order. It deploys the phase's
# tree to staging, records the stack's configuration (D-85), measures the
# portrait headers and the voter egress (PERF-04), makes a load project and
# its accounts, points the staging frontend at it, runs the candidate load
# test (LOAD-05), restores the frontend, tears everything down, makes Phase
# 202's served column walk, and writes the LOAD-06 decision line.
#
# Run it from anywhere, on the operator's workstation (macOS bash 3.2 is fine):
#   bash <path to this file> --record FILE --copy override|served \
#     --deploy-commit SHA [--candidates N] [--first-hour-share F]
#     [--peak-factor K] [--steps LIST] [--max-rate R] [--step-seconds S]
#     [--first-sign-in] [--load-project-id UUID] [--from STEP]
#     [--secrets-file F [--approval-timeout S]] [--bound NAME]
#     [--apply-auth-limits] [--session N] [--skip-steps LIST]
#   bash <path to this file> --secrets-check --secrets-file F --copy override|served
#
# --apply-auth-limits makes step 2 WRITES (after y): it plans the staging
# Supabase root, applies it only when the plan's one change is the auth key
# rate_limit_token_refresh of module.supabase.supabase_settings.this set to
# the value in infra/envs/staging/supabase/terraform.tfvars, plans again to
# No changes and reads the served value back through the Management API. It
# needs SUPABASE_ACCESS_TOKEN and SUPABASE_DB_PASSWORD (or PGPASSWORD); the
# SMTP user and password come from the dns-mail root's outputs and the two
# identity secrets from SSM under the AWS root's parameter_path, and all of
# them reach terraform through its environment only. --session N (1 to 9,
# default 1) names the sitting in the record. --skip-steps LIST skips any of
# steps 3, 4 and 10 (a comma list; no later step reads what they record),
# recorded as stepN_skipped=yes reason=flag.
#
# Unattended (--secrets-file F): the secrets come from F, NAME=value lines,
# mode 600 or 400, outside the working tree unless Git ignores it. Only the
# names the steps read are taken from it (SUPABASE_ACCESS_TOKEN,
# SUPABASE_SECRET_KEY, SUPABASE_PUBLISHABLE_KEY, SUPABASE_DB_PASSWORD,
# SUPABASE_URL, PGHOST, PGPORT, PGUSER, PGDATABASE, PGPASSWORD, PGSSLMODE,
# PGSSLROOTCERT, SMOKE_CONTESTANT_EMAIL, SMOKE_CONTESTANT_PASSWORD); the file
# is parsed, never sourced, and no value is printed. What it lacks is derived
# where that is safe: SUPABASE_URL from the staging ref, PGPASSWORD from
# SUPABASE_DB_PASSWORD, the session pooler's host from the Management API
# (user postgres.<ref>, port 5432, verify-full against the committed root),
# the smoke contestant from the keychain item
# openvaa-staging-smoke-contestant (30 s bound). A name still missing stops
# the script before step 0 with SECRETS_MISSING=<names> (exit 2). AWS SSO and
# gh stay the workstation's own. Unattended, the terminal is never opened:
# every WRITES confirmation is answered y and recorded
# (stepN_confirmed=y unattended=yes); step 0 confirms the peak only when
# --candidates, --first-hour-share and --peak-factor are all on the command
# line; any other question stops the session (GATE_FAIL ... reason=
# unattended-question, exit 3), as does every failed gate. Two questions are
# not asked: a step-2 configuration value the API does not give is recorded
# as unknown, and step 7 records BOUND=unnamed for whoever reads the record
# to name, with --from 11 --bound NAME. Step 1 does not approve the deploy:
# it prints AWAITING_STAGING_APPROVAL run=<id> environment_id=<id> once the
# run waits on the staging environment, and polls until someone else
# approves it, for --approval-timeout seconds (default 3600) in all.
# --secrets-check loads and derives as above, prints SECRETS_FROM_FILE,
# SECRETS_DERIVED and SECRETS_MISSING (names only), and exits 0 or 2.
#
# Steps (each marked "Reads only" or "WRITES (after y)"; a WRITES step does
# nothing to a hosted system until the operator types y at that step):
#   0  Preconditions and choices. Reads only. Prints PEAK_PER_MINUTE (the
#      --candidates x --first-hour-share / 60 x --peak-factor peak) and the
#      steps, and asks the operator to confirm both; checks the tools, the AWS
#      account (aws sts), terraform version, the k6 image pulled by the digest
#      in common.sh, no deploy.yml run active (gh), the deploy commit equal to
#      HEAD; terraform init of infra/envs/staging/aws (lock file read-only) and
#      its outputs. On an arm64 host it stops when terraform is not an arm64
#      build (terraform-not-native: the x86_64 AWS provider crashes under
#      Rosetta). Needs AWS SSO and gh. Records COPY, FIRST_SIGN_IN,
#      PEAK_PER_MINUTE, PEAK_CONFIRMED, ACCOUNT_OK, K6_DIGEST_OK,
#      NO_RUN_ACTIVE, CLUSTER, SERVICE, LOG_GROUP, LOAD_PROJECT_ID.
#   1  Deploy. WRITES (after y): builds a snapshot commit, the deploy commit's
#      tree without .planning/ (in a temporary index, never the real one),
#      parented on the fetched deploy/staging tip, checks it equals the deploy
#      commit outside .planning/ and holds nothing under it, and pushes it to
#      deploy/staging without force (a tip that already holds the tree is
#      reused, with no push). Waits for the deploy.yml run, which the operator
#      approves in GitHub (the staging environment); then reads /api/health
#      twice 30 s apart, each naming the snapshot, and the ECS rollout. Needs
#      gh with push rights and environment approval, AWS SSO. Records
#      DEPLOY_SNAPSHOT, DEPLOY_SNAPSHOT_REUSED, DEPLOY_RUN_ID, DEPLOY_RUN_EXIT,
#      SERVED_BUILD, ROLLOUT. SITTING_CLAUDE_SESSION, when set, adds a
#      Claude-Session trailer to the snapshot's message.
#   2  The stack's configuration (D-85). Reads only, but WRITES (after y)
#      with --apply-auth-limits: the auth limit's plan, one-change gate,
#      apply, re-plan and read-back above. Then ECS desired and running
#      count, task cpu and memory, the autoscaling floor, ceiling and target,
#      the Supabase plan and compute, PostgREST and pooler settings and the
#      Auth rate limits through the Management API (SUPABASE_ACCESS_TOKEN);
#      a value the API does not give is asked of the operator and recorded
#      with source=operator. Records AUTH_BUDGET_PER_MINUTE, from
#      rate_limit_token_refresh / 5 (the key that binds a password sign-in),
#      VERIFY_BUDGET_PER_MINUTE beside the steps, and PEAK_WITHIN_AUTH_BUDGET.
#   3  Portrait headers (PERF-04). Reads only, but for one WRITES (after y):
#      the committed journey's render URLs in two passes at least 60 s apart
#      (RENDER_STATUS, CDN_STATUS_P2); then a probe object uploaded to
#      public-assets/207-probe/<uuid>.jpg with cacheControl
#      "31536000, immutable", its object and render headers read, the object
#      deleted and a 404 read back. Needs SUPABASE_SECRET_KEY for the probe.
#      Records CACHE_CONTROL_NEW_UPLOAD, RENDER_STATUS_NEW_UPLOAD,
#      PROBE_REMOVED.
#   4  Voter egress (PERF-04). Reads only: re-records the voter journey from
#      the deployed build (the deployed voter smoke with a trace, then
#      journey-from-trace.mjs), checks it holds render URLs and no
#      /object/public/, then load-check.sh --no-relay --steps 2
#      --step-seconds 120 --max-rate 40. Needs SUPABASE_PUBLISHABLE_KEY.
#      Records bytes_received_per_journey, storage_bytes_per_journey and
#      BASELINE_188_18.
#   5  The load project and its accounts. WRITES (after y). Gate first: the
#      exported SUPABASE_URL must be https://<project_ref>.supabase.co of
#      infra/envs/staging/supabase/terraform.tfvars. --copy override:
#      ensure-project, the load template, a one-account probe, then the
#      accounts; --copy served: SERVED_SETTINGS_MD5 read, the load-served
#      template into the served project, the accounts with --served-project.
#      Before the probe, step 9's load-accounts teardown of the
#      load-207- prefix removes the accounts an earlier, stopped attempt
#      left, so --from 5 can follow a partial create (ACCOUNTS_PRECLEAN_EXIT,
#      ACCOUNTS_PRECLEAN_REMOVED). A failed seed, pre-clean, probe or create
#      records its first error lines (SEED_ERROR, ACCOUNTS_PRECLEAN_ERROR,
#      ACCOUNT_PROBE_ERROR, ACCOUNTS_CREATE_ERROR), keys and the accounts'
#      password redacted.
#      Every load-accounts call carries --allow-remote --confirm-ref <ref>.
#      LOAD_CANDIDATE_PASSWORD is generated here (openssl rand -base64 24)
#      and kept in a mode-600 file of the session directory. Needs
#      SUPABASE_URL, SUPABASE_SECRET_KEY, PG* with PGPASSWORD (served path).
#      Records ACCOUNTS_CREATED.
#   6  The PUBLIC_PROJECT_ID override (override only). WRITES (after y):
#      running-image-digest.sh, a hand plan of infra/envs/staging/aws with the
#      digest and environment_overrides; gate: the plan replaces the task
#      definition and updates the service and nothing else; the apply; the
#      service stable; the served page naming the load project. AWS SSO.
#   7  The candidate load. Reads staging, generates load: the README's staging
#      command of candidate-load-check.sh, the generator's own load each
#      minute (its k6 container, named openvaa-k6-...), per step the refused
#      sign-ins k6 counted (the count of record), the ECS CPU and memory from
#      CloudWatch and, after a wait for log ingestion, a Logs Insights count
#      of the frontend's `Contestant sign-in` lines by message (a lower
#      bound); the bound asked of the operator. Needs AWS SSO,
#      SUPABASE_PUBLISHABLE_KEY. Records the figure lines,
#      signin_refused_step<i>, FIGURE_SESSIONS_PER_MINUTE and BOUND.
#   8  The restore (override only). WRITES (after y): a plain apply with the
#      digest alone, a plan reading No changes, the deployed smoke run
#      (SMOKE_EXIT=0). Needs AWS SSO and the smoke contestant's two inputs.
#   9  Teardown. WRITES (after y), then gated read-backs: load-accounts
#      teardown, db:seed:teardown of load_, drop-project (override only),
#      verify-clean; psql reads of users, candidates, the project row, the
#      accounts balance and (served) the settings checksum, each a gate; then
#      check-seed.sql; the session directory removed. Needs
#      SUPABASE_SECRET_KEY and PG*. Records LOAD_USERS_LEFT=0,
#      LOAD_CANDIDATES_LEFT=0, LOAD_PROJECT_LEFT=0, ACCOUNTS_BALANCE_OK,
#      SERVED_SETTINGS_UNCHANGED, CHECK_SEED_EXIT. Each attempt records
#      ACCOUNTS_REMOVED (0 when no count can be read) and
#      ACCOUNTS_REMOVED_COUNT=read|partial|unread, and a failed teardown,
#      seed teardown, drop-project or verify-clean its first error lines
#      (ACCOUNTS_TEARDOWN_ERROR, TEARDOWN_ERROR, DROP_PROJECT_ERROR,
#      VERIFY_CLEAN_ERROR), redacted as in step 5. The balance sums every
#      attempt's removals since the last ACCOUNTS_CREATED, so --from 9 can
#      follow a failed teardown: basis=count when every count is exact,
#      basis=readback (with ACCOUNTS_UNACCOUNTED) when one is not, which
#      passes only with LOAD_USERS_LEFT=0 and the removals not above the
#      accounts created.
#   10 Phase 202's served column walk. WRITES (after y), reversible: a
#      temporary election of the served project, default_locale set to fi,
#      sv and back to en with the served page and the disagreement lines read
#      after each, the election deleted and both reads repeated. Outside the
#      override window. Needs PG* and AWS SSO (the log reads).
#   11 The decision. Reads only: PEAK_MET and the LOAD06_NEEDED line.
#
# The record: key=value lines in FILE, which must lie outside the repository
# and must not exist on a fresh run. A failed gate prints GATE_FAIL step=N
# reason=... and exits 3; resume with --from N, which appends to the same
# record and reads earlier values back from it. Every exit status is read on
# the line after its command. No secret is written to the record or printed,
# and none is put on a command line: keys reach curl as headers on standard
# input, and every other tool through its environment.
#
# The session directory, FILE.d (mode 700, beside the record), holds the
# accounts file, the synthetic accounts' password, the k6 output and the
# generator log between steps; step 9 removes it.
#
# Exit: 0 when the steps ran to the end; 2 on a usage error; 3 on a gate or a
# declined write.
#
# SITTING_TTY, SITTING_ROOT, SITTING_SCRIPTS and SITTING_NO_WAIT replace the
# terminal, the repository root, infra/scripts and the waits for the
# self-test (207-session-1-selftest.sh); an operator sets none of them.

set -u
umask 077

STAGING=https://staging.openvaa.org
DEFAULT_PROJECT=00000000-0000-0000-0000-000000000001
AWS_ACCOUNT=471112560111
ACCOUNT_PREFIX=load-207-
ACCOUNT_DOMAIN=example.org
BASELINE_188_18=30277970
PROBE_CACHE_CONTROL="31536000, immutable"
# A 16x16 grey JPEG, the step-3 probe object.
PROBE_JPEG_B64='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCSiiitjE//2Q=='

usage() {
  echo "usage: bash $0 --record FILE --copy override|served --deploy-commit SHA" >&2
  echo "         [--candidates N] [--first-hour-share F] [--peak-factor K]" >&2
  echo "         [--steps LIST] [--max-rate R] [--step-seconds S] [--first-sign-in]" >&2
  echo "         [--load-project-id UUID] [--from STEP]" >&2
  echo "         [--secrets-file F [--approval-timeout S]] [--bound NAME]" >&2
  echo "         [--apply-auth-limits] [--session N] [--skip-steps LIST]" >&2
  echo "       bash $0 --secrets-check --secrets-file F --copy override|served" >&2
  exit 2
}
refuse() { echo "REFUSED: $*" >&2; exit 2; }

RECORD=
COPY=
CANDIDATES=5000
SHARE=0.20
FACTOR=3
STEPS=5,10,25,50,75
MAX_RATE=75
STEP_SECONDS=300
FIRST_SIGN_IN=off
LOAD_PROJECT_ID=
DEPLOY_COMMIT=
DEPLOY_SNAPSHOT=
FROM=0
SECRETS_FILE=
SECRETS_CHECK=no
APPROVAL_TIMEOUT=3600
APPROVAL_POLL=15
BOUND_FLAG=
GIVEN_CANDIDATES=no
GIVEN_SHARE=no
GIVEN_FACTOR=no
APPLY_AUTH_LIMITS=no
SESSION_NO=1
GIVEN_SESSION=no
SKIP_STEPS=

while [ $# -gt 0 ]; do
  case $1 in
    --record) [ $# -ge 2 ] || usage; RECORD=$2; shift 2 ;;
    --copy) [ $# -ge 2 ] || usage; COPY=$2; shift 2 ;;
    --candidates) [ $# -ge 2 ] || usage; CANDIDATES=$2; GIVEN_CANDIDATES=yes; shift 2 ;;
    --first-hour-share) [ $# -ge 2 ] || usage; SHARE=$2; GIVEN_SHARE=yes; shift 2 ;;
    --peak-factor) [ $# -ge 2 ] || usage; FACTOR=$2; GIVEN_FACTOR=yes; shift 2 ;;
    --secrets-file) [ $# -ge 2 ] || usage; SECRETS_FILE=$2; shift 2 ;;
    --secrets-check) SECRETS_CHECK=yes; shift ;;
    --approval-timeout) [ $# -ge 2 ] || usage; APPROVAL_TIMEOUT=$2; shift 2 ;;
    --bound) [ $# -ge 2 ] || usage; BOUND_FLAG=$2; shift 2 ;;
    --steps) [ $# -ge 2 ] || usage; STEPS=$2; shift 2 ;;
    --max-rate) [ $# -ge 2 ] || usage; MAX_RATE=$2; shift 2 ;;
    --step-seconds) [ $# -ge 2 ] || usage; STEP_SECONDS=$2; shift 2 ;;
    --first-sign-in) FIRST_SIGN_IN=on; shift ;;
    --load-project-id) [ $# -ge 2 ] || usage; LOAD_PROJECT_ID=$2; shift 2 ;;
    --deploy-commit) [ $# -ge 2 ] || usage; DEPLOY_COMMIT=$2; shift 2 ;;
    --from) [ $# -ge 2 ] || usage; FROM=$2; shift 2 ;;
    --apply-auth-limits) APPLY_AUTH_LIMITS=yes; shift ;;
    --session) [ $# -ge 2 ] || usage; SESSION_NO=$2; GIVEN_SESSION=yes; shift 2 ;;
    --skip-steps) [ $# -ge 2 ] || usage; SKIP_STEPS=$2; shift 2 ;;
    *) usage ;;
  esac
done

# ---- arguments ----------------------------------------------------------------

if [ "$SECRETS_CHECK" = yes ]; then
  [ -n "$SECRETS_FILE" ] || refuse "--secrets-check needs --secrets-file F"
else
  [ -n "$RECORD" ] || refuse "--record FILE is required"
fi
case $COPY in override | served) ;; *) refuse "--copy must be override or served" ;; esac
case $FROM in 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11) ;; *) refuse "--from must be a step, 0 to 11" ;; esac
case $SESSION_NO in [1-9]) ;; *) refuse "--session must be one digit, 1 to 9" ;; esac
if [ -n "$SKIP_STEPS" ]; then
  echo "$SKIP_STEPS" | grep -Eq '^(3|4|10)(,(3|4|10))*$' || refuse "--skip-steps admits 3, 4 and 10"
fi
case $CANDIDATES in '' | *[!0-9]*) refuse "--candidates must be a whole number" ;; esac
case $MAX_RATE in '' | *[!0-9]*) refuse "--max-rate must be a whole number" ;; esac
case $STEP_SECONDS in '' | *[!0-9]*) refuse "--step-seconds must be a whole number" ;; esac
case $APPROVAL_TIMEOUT in '' | *[!0-9]*) refuse "--approval-timeout must be a whole number of seconds" ;; esac
[ "$APPROVAL_TIMEOUT" -gt 0 ] || refuse "--approval-timeout must be above 0"
echo "$SHARE" | grep -Eq '^(0(\.[0-9]+)?|1(\.0+)?)$' || refuse "--first-hour-share must be between 0 and 1"
echo "$FACTOR" | grep -Eq '^[0-9]+(\.[0-9]+)?$' || refuse "--peak-factor must be a number"
echo "$STEPS" | grep -Eq '^[1-9][0-9]*(,[1-9][0-9]*)*$' || refuse "--steps must be a comma-separated list of rates"
PREV=0
for r in $(echo "$STEPS" | tr ',' ' '); do
  [ "$r" -gt "$PREV" ] || refuse "--steps must rise strictly"
  [ "$r" -le "$MAX_RATE" ] || refuse "step $r is above --max-rate $MAX_RATE"
  PREV=$r
done
STEP_COUNT=$(echo "$STEPS" | tr ',' '\n' | awk 'END { print NR }')
if [ -n "$DEPLOY_COMMIT" ]; then
  echo "$DEPLOY_COMMIT" | grep -Eq '^[0-9a-f]{40}$' || refuse "--deploy-commit must be a full 40-hex commit id"
fi
if [ -n "$LOAD_PROJECT_ID" ]; then
  echo "$LOAD_PROJECT_ID" | grep -Eq '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' \
    || refuse "--load-project-id must be a lower-case UUID"
  [ "$LOAD_PROJECT_ID" != "$DEFAULT_PROJECT" ] || refuse "--load-project-id must not be the served project"
fi
if [ -n "$BOUND_FLAG" ]; then
  case $BOUND_FLAG in auth | task-cpu | database | generator | none) ;;
    *) refuse "--bound must be auth, task-cpu, database, generator or none" ;;
  esac
  [ "$FROM" = 11 ] || refuse "--bound is given with --from 11, after reading step 7's per-step lines"
fi
PEAK_FLAGS_GIVEN=no
[ "$GIVEN_CANDIDATES$GIVEN_SHARE$GIVEN_FACTOR" = yesyesyes ] && PEAK_FLAGS_GIVEN=yes

if [ -n "${SITTING_ROOT:-}" ]; then
  REPO=$SITTING_ROOT
else
  REPO=$(cd "$(dirname "$0")" && git rev-parse --show-toplevel 2> /dev/null) \
    || refuse "run this file from a clone of the repository"
fi
REPO=$(cd "$REPO" && pwd -P) || refuse "no repository root"
SCRIPTS=${SITTING_SCRIPTS:-$REPO/infra/scripts}
AWS_ROOT=$REPO/infra/envs/staging/aws
SUPABASE_ROOT=$REPO/infra/envs/staging/supabase
DNS_MAIL_ROOT=$REPO/infra/envs/staging/dns-mail
SB_SETTINGS_ADDR=module.supabase.supabase_settings.this
REF=$(sed -n 's/^project_ref *= *"*\([^"]*\)"*.*/\1/p' "$REPO/infra/envs/staging/supabase/terraform.tfvars" 2> /dev/null \
  | head -n 1 | tr -d ' ')
[ -n "$REF" ] || refuse "no project_ref in infra/envs/staging/supabase/terraform.tfvars"

SCRATCH=$(mktemp -d "${TMPDIR:-/tmp}/207-session-1.XXXXXX") || refuse "no scratch directory"
MONITOR_PID=
cleanup() {
  [ -n "$MONITOR_PID" ] && kill "$MONITOR_PID" 2> /dev/null
  rm -rf "$SCRATCH"
}
trap cleanup EXIT
trap 'cleanup; exit 130' INT TERM

# ---- unattended: the secrets file ---------------------------------------------

SECRET_NAMES="SUPABASE_ACCESS_TOKEN SUPABASE_SECRET_KEY SUPABASE_PUBLISHABLE_KEY SUPABASE_DB_PASSWORD
  SUPABASE_URL PGHOST PGPORT PGUSER PGDATABASE PGPASSWORD PGSSLMODE PGSSLROOTCERT
  SMOKE_CONTESTANT_EMAIL SMOKE_CONTESTANT_PASSWORD"
SECRET_NAMES=$(echo $SECRET_NAMES)
UNATTENDED=no
SECRETS_FROM_FILE=0
SECRETS_DERIVED=
SMOKE_ITEM=openvaa-staging-smoke-contestant
PG_ROOT_CA=$REPO/infra/certs/supabase-root-2021-ca.crt

mode_of() { stat -c %a "$1" 2> /dev/null || stat -f %Lp "$1" 2> /dev/null; }
derived() { SECRETS_DERIVED="${SECRETS_DERIVED:+$SECRETS_DERIVED,}$1"; }
is_set() { eval "[ -n \"\${$1:-}\" ]"; }
# Runs a command for at most $1 seconds (perl's alarm); fails when perl is absent.
bounded() {
  local s=$1
  shift
  command -v perl > /dev/null 2>&1 || return 1
  perl -e 'alarm shift; exec @ARGV or exit 127' "$s" "$@"
}

# The allowed NAME=value lines of the secrets file, exported; never sourced.
load_secrets() {
  local line name value
  while IFS= read -r line || [ -n "$line" ]; do
    line=${line%$'\r'}
    case $line in '' | '#'*) continue ;; esac
    line=${line#export }
    name=${line%%=*}
    [ "$name" != "$line" ] || continue
    case " $SECRET_NAMES " in *" $name "*) ;; *) continue ;; esac
    value=${line#*=}
    [ -n "$value" ] || continue
    export "$name=$value"
    SECRETS_FROM_FILE=$((SECRETS_FROM_FILE + 1))
  done < "$SECRETS_FILE"
  value=
}

# What the file lacks and can be derived safely; names only are recorded.
derive_secrets() {
  local host v
  if ! is_set SUPABASE_URL; then
    export SUPABASE_URL="https://$REF.supabase.co"
    derived SUPABASE_URL
  fi
  if ! is_set PGPASSWORD && is_set SUPABASE_DB_PASSWORD; then
    export PGPASSWORD="$SUPABASE_DB_PASSWORD"
    derived PGPASSWORD
  fi
  if ! is_set PGHOST && is_set SUPABASE_ACCESS_TOKEN; then
    printf 'Authorization: Bearer %s\n' "$SUPABASE_ACCESS_TOKEN" \
      | curl -sS -m 30 -o "$SCRATCH/pooler-pre.json" -H @- \
        "https://api.supabase.com/v1/projects/$REF/config/database/pooler" 2> /dev/null
    host=$(jq -r '[.[]? | select(.database_type == "PRIMARY")][0].db_host // empty' \
      "$SCRATCH/pooler-pre.json" 2> /dev/null)
    rm -f "$SCRATCH/pooler-pre.json"
    if printf '%s' "$host" | grep -Eq '^[a-z0-9-]+[.]pooler[.]supabase[.]com$'; then
      unset PGHOSTADDR PGSERVICE
      export PGHOST="$host"
      derived PGHOST
      if ! is_set PGUSER; then
        export PGUSER="postgres.$REF"
        derived PGUSER
      fi
    fi
  fi
  if is_set PGHOST; then
    is_set PGPORT || { export PGPORT=5432; derived PGPORT; }
    is_set PGDATABASE || { export PGDATABASE=postgres; derived PGDATABASE; }
    if ! is_set PGSSLMODE && [ -f "$PG_ROOT_CA" ]; then
      export PGSSLMODE=verify-full PGSSLROOTCERT="$PG_ROOT_CA"
      derived PGSSLMODE
    fi
    export PGCONNECT_TIMEOUT=${PGCONNECT_TIMEOUT:-10}
  fi
  if [ "$COPY" = override ] && [ "$FROM" -le 8 ] \
    && { ! is_set SMOKE_CONTESTANT_EMAIL || ! is_set SMOKE_CONTESTANT_PASSWORD; }; then
    v=$(bounded 30 security find-generic-password -s "$SMOKE_ITEM" -w 2> /dev/null)
    if [ -n "$v" ] && ! is_set SMOKE_CONTESTANT_PASSWORD; then
      export SMOKE_CONTESTANT_PASSWORD="$v"
      derived SMOKE_CONTESTANT_PASSWORD
    fi
    v=$(bounded 30 security find-generic-password -s "$SMOKE_ITEM" 2> /dev/null \
      | sed -n 's/^ *"acct"<blob>="\(.*\)"$/\1/p')
    if [ -n "$v" ] && ! is_set SMOKE_CONTESTANT_EMAIL; then
      export SMOKE_CONTESTANT_EMAIL="$v"
      derived SMOKE_CONTESTANT_EMAIL
    fi
    v=
  fi
}

# The names the steps from --from on read.
required_secrets() {
  local n=
  [ "$FROM" -le 2 ] && n="$n SUPABASE_ACCESS_TOKEN"
  [ "$APPLY_AUTH_LIMITS" = yes ] && [ "$FROM" -le 2 ] && ! is_set PGPASSWORD && n="$n SUPABASE_DB_PASSWORD"
  [ "$FROM" -le 9 ] && n="$n SUPABASE_URL SUPABASE_SECRET_KEY"
  [ "$FROM" -le 7 ] && n="$n SUPABASE_PUBLISHABLE_KEY"
  [ "$FROM" -le 10 ] && n="$n PGHOST PGUSER PGPASSWORD"
  [ "$COPY" = override ] && [ "$FROM" -le 8 ] && n="$n SMOKE_CONTESTANT_EMAIL SMOKE_CONTESTANT_PASSWORD"
  echo $n
}

if [ -n "$SECRETS_FILE" ]; then
  UNATTENDED=yes
  [ -f "$SECRETS_FILE" ] && [ -r "$SECRETS_FILE" ] || refuse "cannot read the secrets file"
  case $(mode_of "$SECRETS_FILE") in
    600 | 400) ;;
    *) refuse "the secrets file must be mode 600 or 400, readable by its owner only" ;;
  esac
  SF_DIR=$(cd "$(dirname "$SECRETS_FILE")" && pwd -P) || refuse "no directory for the secrets file"
  case "$SF_DIR/" in
    "$REPO"/*)
      git -C "$REPO" check-ignore -q "$SF_DIR/$(basename "$SECRETS_FILE")" 2> /dev/null \
        || refuse "the secrets file is inside the working tree and not ignored by Git" ;;
  esac
  load_secrets
  derive_secrets
  MISSING=
  for name in $(required_secrets); do
    is_set "$name" || MISSING="${MISSING:+$MISSING,}$name"
  done
  if [ "$SECRETS_CHECK" = yes ]; then
    echo "SECRETS_FROM_FILE=$SECRETS_FROM_FILE"
    echo "SECRETS_DERIVED=${SECRETS_DERIVED:-none}"
    echo "SECRETS_MISSING=${MISSING:-none}"
    [ -z "$MISSING" ] && exit 0
    exit 2
  fi
  if [ -n "$MISSING" ]; then
    echo "SECRETS_MISSING=$MISSING" >&2
    refuse "the secrets file and the derivations give no value for: $MISSING"
  fi
fi

REC_DIR=$(cd "$(dirname "$RECORD")" 2> /dev/null && pwd -P) || refuse "the record's directory does not exist"
RECORD=$REC_DIR/$(basename "$RECORD")
case "$RECORD/" in
  "$REPO"/*) refuse "the record file must lie outside the repository ($REPO)" ;;
esac
SESSION_DIR=$RECORD.d

if [ "$FROM" = 0 ]; then
  [ -n "$DEPLOY_COMMIT" ] || refuse "--deploy-commit SHA is required on a fresh run"
  [ ! -e "$RECORD" ] || refuse "the record file exists; resume with --from STEP or name a new file"
  [ ! -e "$SESSION_DIR" ] || refuse "$SESSION_DIR exists; name a new record file"
  : > "$RECORD" || refuse "cannot write the record file"
else
  [ -f "$RECORD" ] || refuse "--from needs the record file of the stopped session"
fi

# Unattended, the terminal is never opened: no answer is ever read.
if [ "$UNATTENDED" = yes ]; then
  exec 9< /dev/null
else
  TTY=${SITTING_TTY:-/dev/tty}
  exec 9< "$TTY" || refuse "no terminal to ask the operator on"
fi

# ---- helpers ------------------------------------------------------------------

emit() { echo "$1"; echo "$1" >> "$RECORD"; }
# The mode line; unattended, how many names came from the file and which were derived.
emit_mode() {
  if [ "$UNATTENDED" = yes ]; then
    emit "UNATTENDED=yes secrets_from_file=$SECRETS_FROM_FILE secrets_derived=${SECRETS_DERIVED:-none}"
  else
    emit "UNATTENDED=no"
  fi
}
WALK_DIRTY=no
gate() {
  [ "$WALK_DIRTY" = yes ] && walk_restore
  emit "GATE_FAIL step=$1 reason=$2"
  echo "The session stopped at step $1. Fix the cause, then resume with --from $1." >&2
  exit 3
}
# The last value of KEY in the record.
recall() { sed -n "s/^$1=//p" "$RECORD" | tail -n 1; }
nap() { [ -n "${SITTING_NO_WAIT:-}" ] || sleep "$1"; }
CUR_STEP=$FROM
# Unattended, a question stops the session: nothing is read and nothing guessed.
ask() {
  printf '%s ' "$1"
  ANSWER=
  if [ "$UNATTENDED" = yes ]; then
    echo
    emit "UNATTENDED_QUESTION=$(printf '%s' "$1" | tr -cd 'A-Za-z0-9 ._,()/-' | cut -c1-120)"
    gate "$CUR_STEP" unattended-question
  fi
  read -r ANSWER <&9 || ANSWER=
  echo
}
confirm() {
  local step=$1
  shift
  echo
  printf '  %s\n' "$@"
  if [ "$UNATTENDED" = yes ]; then
    echo "Step $step: y (unattended)"
    emit "step${step}_confirmed=y unattended=yes"
    return 0
  fi
  ask "Type y to make this write, anything else to stop:"
  [ "$ANSWER" = y ] || gate "$step" operator-declined
  emit "step${step}_confirmed=y"
}
need_env() {
  local step=$1 name
  shift
  for name in "$@"; do
    eval "[ -n \"\${$name:-}\" ]" || gate "$step" "missing-env-$name"
  done
}
# The value of one response header, case-insensitively, from a curl -D dump.
header() {
  awk -v want="$2" '{ sub(/\r$/, "") }
    tolower(substr($0, 1, length(want) + 1)) == tolower(want) ":" {
      v = substr($0, length(want) + 2); sub(/^[ \t]+/, "", v); val = v
    }
    END { print val }' "$1"
}
tally() { sort "$1" | uniq -c | awk '{ printf "%s%s:%s", (NR > 1 ? "," : ""), $2, $1 }'; }
iso() { date -u -r "$1" +%Y-%m-%dT%H:%M:%SZ 2> /dev/null || date -u -d "@$1" +%Y-%m-%dT%H:%M:%SZ; }
new_uuid() {
  if command -v uuidgen > /dev/null 2>&1; then uuidgen | tr 'A-F' 'a-f'; else node -e 'console.log(crypto.randomUUID())'; fi
}
health_build() {
  curl -sS -m 20 -o "$SCRATCH/health.json" "$STAGING/api/health" 2> /dev/null || return 1
  jq -r '.build // empty' "$SCRATCH/health.json"
}
# The build the deployed smoke expects: the served build, else the snapshot, else the deploy commit.
expected_build() {
  local b
  b=$(recall SERVED_BUILD)
  [ -n "$b" ] || b=$DEPLOY_SNAPSHOT
  [ -n "$b" ] || b=$DEPLOY_COMMIT
  echo "$b"
}
# A Management API GET; the token reaches curl on standard input.
mgmt() {
  printf 'Authorization: Bearer %s\n' "$SUPABASE_ACCESS_TOKEN" \
    | curl -sS -m 30 -o "$2" -w '%{http_code}' -H @- "https://api.supabase.com$1" 2> /dev/null
}
# A Storage call with the secret key as apikey, given on standard input.
storage() {
  local method=$1 path=$2
  shift 2
  printf 'apikey: %s\n' "$SUPABASE_SECRET_KEY" \
    | curl -sS -m 60 -o "$SCRATCH/storage.out" -w '%{http_code}' -X "$method" -H @- "$@" \
      "$SUPABASE_URL/storage/v1/object/$path" 2> /dev/null
}
sql() { psql -X -A -t -q -v ON_ERROR_STOP=1 -c "$1" 2> "$SCRATCH/psql.err"; }
tfvar() { sed -n "s/^$1 *= *\"*\([^\"]*\)\"*.*/\1/p" "$2" | head -n 1 | tr -d ' '; }
# The planned changes of a saved plan, one "<actions> <address>" line each, no values.
plan_changes() {
  terraform -chdir="$AWS_ROOT" show -json "$1" > "$SCRATCH/plan.json" 2> /dev/null || return 1
  jq -r '.resource_changes[] | select(.change.actions != ["no-op"] and .change.actions != ["read"])
    | "\(.change.actions | join("-")) \(.address)"' "$SCRATCH/plan.json" | sort
}
# The tracked value of the auth key rate_limit_token_refresh: the uncommented
# line of the staging Supabase root's tfvars.
auth_limit_in_tfvars() {
  sed -n 's/^[[:space:]]*rate_limit_token_refresh[[:space:]]*=[[:space:]]*\([0-9][0-9]*\)[[:space:]]*$/\1/p' \
    "$SUPABASE_ROOT/terraform.tfvars" 2> /dev/null | head -n 1
}
# The first Error: line of a log, cut to 200 characters, keys redacted.
error_line() {
  grep -m 1 'Error:' "$1" 2> /dev/null | sed 's/^.*Error:/Error:/' \
    | sed -E 's/(sb_(secret|publishable)_|sbp_|eyJ)[A-Za-z0-9._-]*/[redacted]/g' | tr -d '=' | cut -c1-200
}
# auth_budget_gate STEP LIMIT SOURCE: with --apply-auth-limits, stops when the
# sign-in budget LIMIT / 5 a minute is below the assumed peak.
auth_budget_gate() {
  local b
  [ "$APPLY_AUTH_LIMITS" = yes ] || return 0
  b=$(awk -v n="$2" 'BEGIN { printf "%g", n / 5 }')
  if ! awk -v p="$PEAK_PER_MINUTE" -v b="$b" 'BEGIN { exit !(p <= b) }'; then
    emit "PEAK_WITHIN_AUTH_BUDGET=no peak=$PEAK_PER_MINUTE budget=$b source=$3"
    gate "$1" auth-budget-below-peak
  fi
}
# The first three error lines of a log on one line, cut to 400 characters,
# with the keys and the accounts' password (LOAD_CANDIDATE_PASSWORD, given to
# awk through its environment) redacted before the cut.
log_errors() {
  grep -iE 'error|timeout|failed' "$1" 2> /dev/null | head -3 | tr '\n' ' ' \
    | PW=${LOAD_CANDIDATE_PASSWORD:-} awk '{
        pw = ENVIRON["PW"]
        if (pw != "") while ((i = index($0, pw)) > 0) $0 = substr($0, 1, i - 1) "[redacted]" substr($0, i + length(pw))
        print
      }' \
    | sed -E 's/(sb_(secret|publishable)_|sbp_|eyJ)[A-Za-z0-9._-]*/[redacted]/g' | cut -c1-400
}
dev_seed() { yarn workspace @openvaa/dev-seed load-accounts "$@" --allow-remote --confirm-ref "$REF"; }
# Logs Insights: the result rows of QUERY over [FROM, TO] as "count|message" lines.
logs_query() {
  local qid status i=0
  qid=$(aws logs start-query --log-group-name "$LOG_GROUP" --start-time "$1" --end-time "$2" \
    --query-string "$3" --query queryId --output text 2> /dev/null) || return 1
  while :; do
    i=$((i + 1))
    aws logs get-query-results --query-id "$qid" --output json > "$SCRATCH/q.json" 2> /dev/null || return 1
    status=$(jq -r '.status' "$SCRATCH/q.json")
    [ "$status" = Complete ] && break
    [ "$i" -lt 60 ] || return 1
    nap 2
  done
  jq -r '.results[] | (map({(.field): .value}) | add) | "\(.n // 0)|\(.m // "-")"' "$SCRATCH/q.json" \
    | tr -d '\r' | cut -c1-200
}
log_count() {
  local rows
  rows=$(logs_query "$1" "$2" "filter @message like \"$3\" | stats count() as n") || { echo unreadable; return; }
  echo "$rows" | awk -F'|' '{ s += $1 } END { printf "%d", s }'
}

# ---- the plan of this run -------------------------------------------------------

PEAK_PER_MINUTE=$(awk -v c="$CANDIDATES" -v s="$SHARE" -v f="$FACTOR" \
  'BEGIN { p = c * s / 60 * f; i = int(p); if (p > i) i++; print i }')

if [ "$FROM" -gt 0 ]; then
  emit "resumed_from=$FROM at=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  emit_mode
  [ "$(recall COPY)" = "$COPY" ] || refuse "--copy differs from the record's COPY=$(recall COPY)"
  LOAD_PROJECT_ID=$(recall LOAD_PROJECT_ID)
  [ -n "$DEPLOY_COMMIT" ] || DEPLOY_COMMIT=$(recall DEPLOY_COMMIT)
  DEPLOY_SNAPSHOT=$(recall DEPLOY_SNAPSHOT)
  DEPLOY_SNAPSHOT=${DEPLOY_SNAPSHOT%% *}
  CLUSTER=$(recall CLUSTER)
  SERVICE=$(recall SERVICE)
  LOG_GROUP=$(recall LOG_GROUP)
  FIRST_SIGN_IN=$(recall FIRST_SIGN_IN)
  PEAK_PER_MINUTE=$(recall PEAK_PER_MINUTE)
  if [ "$GIVEN_SESSION" = no ] && [ -n "$(recall SESSION)" ]; then SESSION_NO=$(recall SESSION); fi
  [ -d "$SESSION_DIR" ] || [ "$FROM" -ge 10 ] || refuse "the session directory $SESSION_DIR is gone"
fi
if [ "$COPY" = override ]; then TEARDOWN_PROJECT=$LOAD_PROJECT_ID; else TEARDOWN_PROJECT=$DEFAULT_PROJECT; fi

# ---- step 0: preconditions and choices (reads only) ---------------------------

step0() {
  emit "session=207-session-$SESSION_NO started=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  emit "SESSION=$SESSION_NO"
  emit_mode
  emit "APPLY_AUTH_LIMITS=$APPLY_AUTH_LIMITS"
  emit "SKIP_STEPS=${SKIP_STEPS:-none}"
  mkdir -m 700 "$SESSION_DIR" || gate 0 session-dir
  emit "COPY=$COPY"
  emit "FIRST_SIGN_IN=$FIRST_SIGN_IN"
  emit "CANDIDATES=$CANDIDATES"
  emit "FIRST_HOUR_SHARE=$SHARE"
  emit "PEAK_FACTOR=$FACTOR"
  emit "PEAK_PER_MINUTE=$PEAK_PER_MINUTE"
  emit "STEPS=$STEPS"
  emit "MAX_RATE=$MAX_RATE"
  emit "STEP_SECONDS=$STEP_SECONDS"
  echo
  echo "  The assumed peak: $CANDIDATES candidates x $SHARE in the first hour / 60 x $FACTOR"
  echo "  = $PEAK_PER_MINUTE sign-ins a minute. The steps: $STEPS a minute, $STEP_SECONDS s each."
  echo "  The staging copy: $COPY. The invitation-link variant: $FIRST_SIGN_IN."
  if [ "$UNATTENDED" = yes ]; then
    # The operator's choice is the command line: all three peak flags on it.
    [ "$PEAK_FLAGS_GIVEN" = yes ] || {
      emit "PEAK_CONFIRMED=no unattended=yes"
      gate 0 peak-flags-not-on-the-command-line
    }
    emit "PEAK_CONFIRMED=yes"
    emit "step0_confirmed=y unattended=yes"
  else
    ask "Type y to confirm the peak and the steps, or type the figures you want instead:"
    if [ "$ANSWER" = y ]; then
      emit "PEAK_CONFIRMED=yes"
    else
      emit "PEAK_CONFIRMED=$(printf '%s' "$ANSWER" | tr -cd 'A-Za-z0-9 .,=/-' | cut -c1-120)"
      gate 0 peak-not-confirmed-rerun-with-the-flags
    fi
  fi

  local t
  for t in aws terraform curl docker gh git psql yarn node jq openssl awk sed; do
    command -v "$t" > /dev/null 2>&1 || gate 0 "missing-tool-$t"
  done
  emit "TOOLS_OK=yes"

  aws sts get-caller-identity --query Account --output text > "$SCRATCH/account" 2> /dev/null
  local rc=$?
  emit "aws_sts_exit=$rc"
  [ "$rc" = 0 ] || gate 0 aws-session
  [ "$(tr -d '[:space:]' < "$SCRATCH/account")" = "$AWS_ACCOUNT" ] || gate 0 aws-account-not-staging
  emit "ACCOUNT_OK=yes"

  if [ "$UNATTENDED" = yes ]; then
    # The database connection the later steps use, read once before any write.
    psql -X -w -A -t -q -c 'select 1' > "$SCRATCH/pg-pre" 2>&1
    rc=$?
    emit "pg_preflight_exit=$rc"
    [ "$rc" = 0 ] || gate 0 pg-connection
  fi

  terraform version > "$SCRATCH/tfv" 2>&1
  rc=$?
  emit "terraform_version_exit=$rc"
  [ "$rc" = 0 ] || gate 0 terraform-version
  emit "TERRAFORM_VERSION=$(head -n 1 "$SCRATCH/tfv" | sed 's/^Terraform v//')"
  local platform arch
  platform=$(terraform version -json 2> /dev/null | jq -r '.platform // empty' 2> /dev/null)
  arch=$(uname -m 2> /dev/null)
  emit "TERRAFORM_PLATFORM=${platform:-unknown}"
  emit "HOST_ARCH=${arch:-unknown}"
  # The x86_64 AWS provider crashed under Rosetta in session 1: an arm64 host runs an arm64 build.
  if [ "$arch" = arm64 ]; then
    case $platform in *_arm64) ;; *) gate 0 terraform-not-native ;; esac
  fi

  local image
  image=$(sed -n 's/^K6_IMAGE="\(.*\)"$/\1/p' "$SCRIPTS/load-check/common.sh")
  case $image in *@sha256:*) ;; *) gate 0 k6-image-not-pinned ;; esac
  docker pull -q "$image" > "$SCRATCH/pull" 2>&1
  rc=$?
  emit "k6_pull_exit=$rc"
  [ "$rc" = 0 ] || gate 0 k6-pull
  emit "K6_DIGEST_OK=yes"

  gh run list --workflow deploy.yml --limit 20 --json status \
    --jq '[.[] | select(.status != "completed")] | length' > "$SCRATCH/active" 2> /dev/null
  rc=$?
  emit "gh_run_list_exit=$rc"
  [ "$rc" = 0 ] || gate 0 gh-run-list
  [ "$(tr -d '[:space:]' < "$SCRATCH/active")" = 0 ] || gate 0 deploy-run-active
  emit "NO_RUN_ACTIVE=yes"

  local head
  head=$(git -C "$REPO" rev-parse HEAD 2> /dev/null)
  emit "DEPLOY_COMMIT=$DEPLOY_COMMIT"
  emit "HEAD=$head"
  [ "$head" = "$DEPLOY_COMMIT" ] || gate 0 deploy-commit-not-head

  terraform -chdir="$AWS_ROOT" init -input=false -no-color -lockfile=readonly > "$SCRATCH/init.log" 2>&1
  rc=$?
  emit "tf_init_exit=$rc"
  [ "$rc" = 0 ] || gate 0 terraform-init
  terraform -chdir="$AWS_ROOT" output -json > "$SCRATCH/out.json" 2> /dev/null
  rc=$?
  emit "tf_output_exit=$rc"
  [ "$rc" = 0 ] || gate 0 terraform-output
  CLUSTER=$(jq -r '.cluster_name.value // empty' "$SCRATCH/out.json")
  SERVICE=$(jq -r '.service_name.value // empty' "$SCRATCH/out.json")
  LOG_GROUP=$(jq -r '.log_group_name.value // empty' "$SCRATCH/out.json")
  [ -n "$CLUSTER" ] && [ -n "$SERVICE" ] && [ -n "$LOG_GROUP" ] || gate 0 terraform-outputs-missing
  emit "CLUSTER=$CLUSTER"
  emit "SERVICE=$SERVICE"
  emit "LOG_GROUP=$LOG_GROUP"
  emit "DISTRIBUTION_ID=$(jq -r '.distribution_id.value // "-"' "$SCRATCH/out.json")"
  emit "STAGING_REF=$REF"

  if [ "$APPLY_AUTH_LIMITS" = yes ]; then
    local wanted
    wanted=$(auth_limit_in_tfvars)
    [ -n "$wanted" ] || gate 0 no-auth-limit-in-tfvars
    emit "AUTH_LIMITS_WANTED=rate_limit_token_refresh=$wanted"
    # Before the deploy: a tracked value whose budget cannot serve the peak would spend the sitting.
    auth_budget_gate 0 "$wanted" tfvars
    terraform -chdir="$SUPABASE_ROOT" init -input=false -no-color -lockfile=readonly > "$SCRATCH/sb-init.log" 2>&1
    rc=$?
    emit "supabase_root_init_exit=$rc"
    [ "$rc" = 0 ] || gate 0 supabase-root-init
    terraform -chdir="$DNS_MAIL_ROOT" init -input=false -no-color -lockfile=readonly > "$SCRATCH/dm-init.log" 2>&1
    rc=$?
    emit "dns_mail_init_exit=$rc"
    [ "$rc" = 0 ] || gate 0 dns-mail-init
  fi

  if [ "$COPY" = override ]; then
    [ -n "$LOAD_PROJECT_ID" ] || LOAD_PROJECT_ID=$(new_uuid)
    TEARDOWN_PROJECT=$LOAD_PROJECT_ID
    emit "LOAD_PROJECT_ID=$LOAD_PROJECT_ID"
  else
    LOAD_PROJECT_ID=
    emit "LOAD_PROJECT_ID=none-served-project"
  fi
}

# ---- step 1: deploy (WRITES after y) ------------------------------------------

# Unattended: waits for the run to reach the staging environment, prints
# AWAITING_STAGING_APPROVAL with the ids an approver needs, and polls until
# the environment is no longer pending. The script never approves it.
await_staging_approval() {
  local run=$1 env rc status seen= i=0 max
  max=$(((APPROVAL_TIMEOUT + APPROVAL_POLL - 1) / APPROVAL_POLL))
  while :; do
    i=$((i + 1))
    env=$(gh api "repos/{owner}/{repo}/actions/runs/$run/pending_deployments" \
      --jq '[.[] | select(.environment.name == "staging") | .environment.id] | first // empty' 2> /dev/null)
    rc=$?
    if [ "$rc" = 0 ]; then
      if [ -n "$env" ]; then
        if [ -z "$seen" ]; then
          seen=$env
          emit "AWAITING_STAGING_APPROVAL run=$run environment_id=$env"
        fi
      elif [ -n "$seen" ]; then
        emit "STAGING_APPROVAL_PASSED=yes polls=$i"
        return 0
      else
        status=$(gh run view "$run" --json status --jq .status 2> /dev/null)
        if [ "$status" = completed ]; then
          emit "STAGING_APPROVAL_PASSED=no run-completed-before-the-environment"
          return 0
        fi
      fi
    fi
    [ "$i" -lt "$max" ] || gate 1 staging-approval-timeout
    nap "$APPROVAL_POLL"
  done
}

# A failed git command of the snapshot: its first error line, then the gate.
snapshot_fail() {
  emit "snapshot_error=$(grep -m 1 . "$1" 2> /dev/null | tr -d '=' | cut -c1-200)"
  gate 1 snapshot-build
}

# The snapshot of the deploy commit: its tree without .planning/, built in a
# temporary index, as a commit on the fetched deploy/staging tip, or that tip
# itself when it already holds the tree.
build_snapshot() {
  local idx=$SCRATCH/snapshot.index err=$SCRATCH/snapshot.err tip tree tiptree msg session_line= rc left
  git -C "$REPO" fetch -q origin +refs/heads/deploy/staging:refs/remotes/origin/deploy/staging > "$err" 2>&1 \
    || snapshot_fail "$err"
  tip=$(git -C "$REPO" rev-parse --verify refs/remotes/origin/deploy/staging 2> "$err") || snapshot_fail "$err"
  GIT_INDEX_FILE=$idx git -C "$REPO" read-tree "$DEPLOY_COMMIT" > "$err" 2>&1 || snapshot_fail "$err"
  GIT_INDEX_FILE=$idx git -C "$REPO" rm -r -q -f --cached --ignore-unmatch .planning > "$err" 2>&1 \
    || snapshot_fail "$err"
  tree=$(GIT_INDEX_FILE=$idx git -C "$REPO" write-tree 2> "$err") || snapshot_fail "$err"
  rm -f "$idx"
  tiptree=$(git -C "$REPO" rev-parse --verify "$tip^{tree}" 2> "$err") || snapshot_fail "$err"
  if [ "$tiptree" = "$tree" ]; then
    DEPLOY_SNAPSHOT=$tip
    emit "DEPLOY_SNAPSHOT=$DEPLOY_SNAPSHOT source=$DEPLOY_COMMIT parent=$tip"
    emit "DEPLOY_SNAPSHOT_REUSED=yes"
  else
    if [ -n "${SITTING_CLAUDE_SESSION:-}" ]; then
      session_line="Claude-Session: $(printf '%s' "$SITTING_CLAUDE_SESSION" | tr -cd 'A-Za-z0-9:/._-')"
    fi
    msg="deploy: phase 207 session $SESSION_NO source at $(printf '%s' "$DEPLOY_COMMIT" | cut -c1-9)

Source: $DEPLOY_COMMIT

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>${session_line:+
$session_line}"
    DEPLOY_SNAPSHOT=$(printf '%s\n' "$msg" | git -C "$REPO" commit-tree "$tree" -p "$tip" 2> "$err") \
      || snapshot_fail "$err"
    emit "DEPLOY_SNAPSHOT=$DEPLOY_SNAPSHOT source=$DEPLOY_COMMIT parent=$tip"
    emit "DEPLOY_SNAPSHOT_REUSED=no"
  fi
  git -C "$REPO" diff --quiet "$DEPLOY_COMMIT" "$DEPLOY_SNAPSHOT" -- . ':!.planning' > "$err" 2>&1
  rc=$?
  emit "snapshot_diff_outside_planning_exit=$rc"
  case $rc in 0) ;; 1) gate 1 snapshot-not-the-tree ;; *) snapshot_fail "$err" ;; esac
  left=$(git -C "$REPO" ls-tree -r --name-only "$DEPLOY_SNAPSHOT" -- .planning 2> "$err") || snapshot_fail "$err"
  [ -z "$left" ] || gate 1 snapshot-not-the-tree
  emit "SNAPSHOT_PLANNING_FILES=0"
}

step1() {
  build_snapshot
  local rc
  if [ "$(recall DEPLOY_SNAPSHOT_REUSED)" = yes ]; then
    confirm 1 "Step 1: deploy/staging already holds $DEPLOY_COMMIT's tree without .planning/ at" \
      "$DEPLOY_SNAPSHOT; nothing is pushed. The step waits for that commit's deploy run and" \
      "reads the served build."
    emit "DEPLOY_PUSH=skipped reused-tip"
  else
    confirm 1 "Step 1 WRITES: pushes the snapshot $DEPLOY_SNAPSHOT (the tree of $DEPLOY_COMMIT" \
      "without .planning/, on the deploy/staging tip) to deploy/staging, without force. The" \
      "deploy workflow then builds the image and applies infra/envs/staging/aws; you approve" \
      "its staging environment job in GitHub when it asks."
    git -C "$REPO" push origin "$DEPLOY_SNAPSHOT:refs/heads/deploy/staging" > "$SCRATCH/push.log" 2>&1
    rc=$?
    emit "DEPLOY_PUSH_EXIT=$rc"
    [ "$rc" = 0 ] || gate 1 push
  fi
  local run= i=0 line
  while [ -z "$run" ]; do
    i=$((i + 1))
    line=$(gh run list --workflow deploy.yml --branch deploy/staging --limit 1 \
      --json databaseId,headSha --jq '.[0] | "\(.databaseId) \(.headSha)"' 2> /dev/null)
    case $line in *" $DEPLOY_SNAPSHOT") run=${line%% *} ;; esac
    [ -n "$run" ] && break
    [ "$i" -lt 30 ] || gate 1 no-deploy-run-for-the-commit
    nap 10
  done
  emit "DEPLOY_RUN_ID=$run"
  if [ "$UNATTENDED" = yes ]; then
    await_staging_approval "$run"
  else
    echo "  Approve the staging environment of run $run in GitHub (gh run view $run --web)."
  fi
  gh run watch "$run" --exit-status > "$SCRATCH/watch.log" 2>&1
  rc=$?
  emit "DEPLOY_RUN_EXIT=$rc"
  [ "$rc" = 0 ] || gate 1 deploy-run-failed
  local b1 b2
  b1=$(health_build) || gate 1 health-read-1
  nap 30
  b2=$(health_build) || gate 1 health-read-2
  emit "health_build_1=$b1"
  emit "health_build_2=$b2"
  [ "$b1" = "$DEPLOY_SNAPSHOT" ] && [ "$b2" = "$DEPLOY_SNAPSHOT" ] || gate 1 served-build-not-the-commit
  emit "SERVED_BUILD=$b2"
  aws ecs describe-services --cluster "$CLUSTER" --services "$SERVICE" \
    --query 'services[0].deployments[?status==`PRIMARY`].rolloutState | [0]' --output text \
    > "$SCRATCH/rollout" 2> /dev/null
  rc=$?
  emit "describe_services_exit=$rc"
  [ "$rc" = 0 ] || gate 1 describe-services
  emit "ROLLOUT=$(tr -d '[:space:]' < "$SCRATCH/rollout")"
  [ "$(recall ROLLOUT)" = COMPLETED ] || gate 1 rollout-not-completed
}

# ---- step 2: the stack's configuration (reads only) ---------------------------

# KEY from the JSON FILE by the jq FILTER, or asked of the operator.
api_or_ask() {
  local key=$1 file=$2 filter=$3 prompt=$4 v=
  [ -s "$file" ] && v=$(jq -r "$filter // empty" "$file" 2> /dev/null)
  if [ -n "$v" ] && [ "$v" != null ]; then
    emit "$key=$v source=api"
  elif [ "$UNATTENDED" = yes ]; then
    emit "$key=unknown source=api-unset"
  else
    ask "$prompt (from the dashboard):"
    emit "$key=$(printf '%s' "$ANSWER" | tr -cd 'A-Za-z0-9 ._-' | cut -c1-60) source=operator"
  fi
}

# The facts of the Supabase root's saved plan, from its JSON: the resources
# whose action is neither no-op nor read, their addresses and actions, the
# settings resource's changed top-level attributes, the auth keys whose decoded
# values differ (an unknown auth after counts as a change of every key), and
# the after value of rate_limit_token_refresh. Names and that one value only.
SB_FACTS_JQ='
def obj: if type == "object" then . else {} end;
def dec: if type == "string" then ((try fromjson catch {}) | obj) else obj end;
def list: if length == 0 then "none" else join(",") end;
[.resource_changes[]? | select(.change.actions != ["no-op"] and .change.actions != ["read"])] as $c
| ([$c[] | select(.address == $a)][0]) as $s
| (if $s == null then {} else $s.change end) as $ch
| ($ch.before | obj | .auth | dec) as $ba
| ($ch.after | obj | .auth | dec) as $aa
| (($ch.after_unknown | obj | .auth) == true) as $au
| "auth_limits_changed_resources=\($c | length)",
  "auth_limits_changed_address=\(if ($c | length) == 0 then "none" else ($c | map(.address) | join(" ")) end)",
  "auth_limits_actions=\(if ($c | length) == 0 then "none" else ($c | map(.change.actions | join("-")) | join(" ")) end)",
  "auth_limits_changed_attributes=\(if $s == null then "none" else
    ((($ch.before | obj) as $b | ($ch.after | obj) as $f | ($ch.after_unknown | obj) as $u
      | [($b + $f + $u) | keys[] | select($b[.] != $f[.] or $u[.] == true)]) | list) end)",
  "auth_limits_changed_auth_keys=\(if $au then (($ba + $aa) | keys | list)
    else ([($ba + $aa) | keys[] | select($ba[.] != $aa[.])] | list) end)",
  "auth_limits_after=\(if $s == null then "absent" elif $au then "unknown"
    else ($aa.rate_limit_token_refresh // "absent" | tostring) end)"'

# sb_tf ARGS: terraform in the staging Supabase root, with the access token
# and the root's sensitive variables in this one command's environment only.
sb_tf() {
  SUPABASE_ACCESS_TOKEN=$SUPABASE_ACCESS_TOKEN TF_VAR_database_password=$TFS_DB \
    TF_VAR_smtp_user=$TFS_SMTP_USER TF_VAR_smtp_password=$TFS_SMTP_PASS \
    TF_VAR_identity_provider_decryption_jwks=$TFS_JWKS \
    TF_VAR_identity_callback_server_secret=$TFS_CALLBACK \
    TF_IN_AUTOMATION=1 TF_INPUT=0 \
    terraform -chdir="$SUPABASE_ROOT" "$@"
}

# --apply-auth-limits: the plan, the one-change gate, the apply of the saved
# plan, the re-plan to No changes and the read-back of the served value.
apply_auth_limits() {
  local wanted rc s1 s2 pp missing= f
  local TFS_DB TFS_SMTP_USER TFS_SMTP_PASS TFS_JWKS TFS_CALLBACK
  wanted=$(recall AUTH_LIMITS_WANTED)
  wanted=${wanted#rate_limit_token_refresh=}
  if [ -z "$wanted" ]; then
    wanted=$(auth_limit_in_tfvars)
    [ -n "$wanted" ] || gate 2 no-auth-limit-in-tfvars
    emit "AUTH_LIMITS_WANTED=rate_limit_token_refresh=$wanted"
  fi
  auth_budget_gate 2 "$wanted" tfvars
  confirm 2 "Step 2 WRITES: plans infra/envs/staging/supabase and applies it only when its" \
    "one change is the auth key rate_limit_token_refresh of $SB_SETTINGS_ADDR, set to" \
    "$wanted; then a re-plan that must read No changes and a read-back of the served value."
  TFS_DB=${SUPABASE_DB_PASSWORD:-${PGPASSWORD:-}}
  TFS_SMTP_USER=$(terraform -chdir="$DNS_MAIL_ROOT" output -raw smtp_username 2> "$SCRATCH/smtp.err")
  rc=$?
  emit "smtp_username_output_exit=$rc"
  TFS_SMTP_PASS=$(terraform -chdir="$DNS_MAIL_ROOT" output -raw smtp_password 2>> "$SCRATCH/smtp.err")
  rc=$?
  emit "smtp_password_output_exit=$rc"
  pp=$(tfvar parameter_path "$AWS_ROOT/terraform.tfvars")
  emit "PARAMETER_PATH=${pp:-none}"
  if [ -n "$pp" ]; then
    TFS_JWKS=$(aws ssm get-parameter --with-decryption --name "$pp/IDENTITY_PROVIDER_DECRYPTION_JWKS" \
      --query Parameter.Value --output text 2> "$SCRATCH/ssm.err")
    rc=$?
    emit "ssm_identity_jwks_exit=$rc"
    TFS_CALLBACK=$(aws ssm get-parameter --with-decryption --name "$pp/IDENTITY_CALLBACK_SERVER_SECRET" \
      --query Parameter.Value --output text 2>> "$SCRATCH/ssm.err")
    rc=$?
    emit "ssm_identity_callback_exit=$rc"
  fi
  [ -n "$TFS_DB" ] || missing=database_password
  [ -n "$missing" ] || [ -n "$TFS_SMTP_USER" ] || missing=smtp_user
  [ -n "$missing" ] || [ -n "$TFS_SMTP_PASS" ] || missing=smtp_password
  [ -n "$missing" ] || [ -n "$TFS_JWKS" ] || missing=identity_provider_decryption_jwks
  [ -n "$missing" ] || [ -n "$TFS_CALLBACK" ] || missing=identity_callback_server_secret
  if [ -n "$missing" ]; then
    emit "TF_SECRET_UNREADABLE=$missing"
    gate 2 tf-secret-unreadable
  fi
  emit "tf_secrets_read=database_password,smtp_user,smtp_password,identity_provider_decryption_jwks,identity_callback_server_secret"

  sb_tf plan -input=false -no-color -lock-timeout=60s -detailed-exitcode -out="$SCRATCH/sbplan" \
    > "$SCRATCH/sbplan.log" 2>&1
  rc=$?
  emit "AUTH_LIMITS_PLAN_EXIT=$rc"
  case $rc in
    0)
      rm -f "$SCRATCH/sbplan"
      emit "AUTH_LIMITS_PLAN=no-changes"
      ;;
    2)
      emit "AUTH_LIMITS_PLAN=changes"
      # The plan's JSON carries the root's secrets: it goes through the pipe into jq, never to a file.
      sb_tf show -json "$SCRATCH/sbplan" 2> "$SCRATCH/sbshow.err" \
        | jq -r --arg a "$SB_SETTINGS_ADDR" "$SB_FACTS_JQ" > "$SCRATCH/sbfacts" 2> "$SCRATCH/sbjq.err"
      s1=${PIPESTATUS[0]} s2=${PIPESTATUS[1]}
      emit "auth_limits_show_exit=$s1"
      emit "auth_limits_facts_exit=$s2"
      if [ "$s1" != 0 ] || [ "$s2" != 0 ]; then
        rm -f "$SCRATCH/sbplan"
        gate 2 auth-limits-plan
      fi
      while IFS= read -r f; do emit "$f"; done < "$SCRATCH/sbfacts"
      if [ "$(sed -n 's/^auth_limits_changed_resources=//p' "$SCRATCH/sbfacts")" = 1 ] \
        && [ "$(sed -n 's/^auth_limits_changed_address=//p' "$SCRATCH/sbfacts")" = "$SB_SETTINGS_ADDR" ] \
        && [ "$(sed -n 's/^auth_limits_actions=//p' "$SCRATCH/sbfacts")" = update ] \
        && [ "$(sed -n 's/^auth_limits_changed_attributes=//p' "$SCRATCH/sbfacts")" = auth ] \
        && [ "$(sed -n 's/^auth_limits_changed_auth_keys=//p' "$SCRATCH/sbfacts")" = rate_limit_token_refresh ] \
        && [ "$(sed -n 's/^auth_limits_after=//p' "$SCRATCH/sbfacts")" = "$wanted" ]; then
        emit "AUTH_LIMITS_PLAN_OK=yes"
      else
        rm -f "$SCRATCH/sbplan"
        gate 2 auth-limits-plan-not-the-one-change
      fi
      sb_tf apply -input=false -no-color -lock-timeout=60s "$SCRATCH/sbplan" > "$SCRATCH/sbapply.log" 2>&1
      rc=$?
      rm -f "$SCRATCH/sbplan"
      emit "AUTH_LIMITS_APPLY_EXIT=$rc"
      if [ "$rc" != 0 ]; then
        emit "auth_limits_apply_error=$(error_line "$SCRATCH/sbapply.log")"
        gate 2 auth-limits-apply
      fi
      sb_tf plan -input=false -no-color -lock-timeout=60s -detailed-exitcode > "$SCRATCH/sbreplan.log" 2>&1
      rc=$?
      emit "AUTH_LIMITS_REPLAN_EXIT=$rc"
      [ "$rc" = 0 ] || gate 2 auth-limits-replan-not-empty
      ;;
    *)
      rm -f "$SCRATCH/sbplan"
      emit "auth_limits_plan_error=$(error_line "$SCRATCH/sbplan.log")"
      gate 2 auth-limits-plan
      ;;
  esac
  TFS_DB= TFS_SMTP_USER= TFS_SMTP_PASS= TFS_JWKS= TFS_CALLBACK=

  local code v
  code=$(mgmt "/v1/projects/$REF/config/auth" "$SCRATCH/auth.json")
  emit "auth_limit_readback_status=$code"
  v=$(jq -r '.rate_limit_token_refresh // empty' "$SCRATCH/auth.json" 2> /dev/null)
  emit "AUTH_LIMIT_READBACK=rate_limit_token_refresh=${v:-absent}"
  [ "$code" = 200 ] && [ "$v" = "$wanted" ] || gate 2 auth-limit-readback
  emit "AUTH_LIMIT_READBACK_OK=yes"
}

step2() {
  emit "config_read_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  emit "BUILD_SHA=$(health_build)"
  need_env 2 SUPABASE_ACCESS_TOKEN
  aws ecs describe-services --cluster "$CLUSTER" --services "$SERVICE" \
    --query 'services[0].[desiredCount,runningCount,taskDefinition]' --output text \
    > "$SCRATCH/svc" 2> /dev/null
  local rc=$?
  emit "describe_services_exit=$rc"
  [ "$rc" = 0 ] || gate 2 describe-services
  local desired running taskdef
  read -r desired running taskdef < "$SCRATCH/svc"
  emit "ECS_DESIRED_COUNT=$desired"
  emit "ECS_RUNNING_COUNT=$running"
  emit "TASK_DEFINITION=$taskdef"
  aws ecs describe-task-definition --task-definition "$taskdef" \
    --query 'taskDefinition.[cpu,memory,containerDefinitions[0].environment[?name==`PUBLIC_PROJECT_ID`].value | [0]]' \
    --output text > "$SCRATCH/td" 2> /dev/null
  rc=$?
  emit "describe_task_definition_exit=$rc"
  [ "$rc" = 0 ] || gate 2 describe-task-definition
  local cpu mem pid
  read -r cpu mem pid < "$SCRATCH/td"
  emit "TASK_CPU=$cpu"
  emit "TASK_MEMORY=$mem"
  emit "TASK_PUBLIC_PROJECT_ID=$pid"
  local tv=$AWS_ROOT/terraform.tfvars v
  v=$(tfvar task_floor "$tv"); emit "AUTOSCALING_FLOOR=${v:-1} source=tfvars"
  v=$(tfvar task_ceiling "$tv"); emit "AUTOSCALING_CEILING=${v:-2} source=tfvars"
  v=$(tfvar cpu_target_percent "$tv"); emit "AUTOSCALING_CPU_TARGET=${v:-60} source=${v:+tfvars}${v:-module-default}"

  local code
  code=$(mgmt "/v1/projects/$REF" "$SCRATCH/project.json"); emit "mgmt_project_status=$code"
  code=$(mgmt "/v1/projects/$REF/billing/addons" "$SCRATCH/addons.json"); emit "mgmt_addons_status=$code"
  code=$(mgmt "/v1/projects/$REF/postgrest" "$SCRATCH/postgrest.json"); emit "mgmt_postgrest_status=$code"
  code=$(mgmt "/v1/projects/$REF/config/database/pooler" "$SCRATCH/pooler.json"); emit "mgmt_pooler_status=$code"
  code=$(mgmt "/v1/projects/$REF/config/auth" "$SCRATCH/auth.json"); emit "mgmt_auth_status=$code"
  [ "$code" = 200 ] || gate 2 auth-config-unreadable
  api_or_ask SUPABASE_PLAN "$SCRATCH/project.json" '.subscription_tier // .plan' "The Supabase plan of the staging project"
  api_or_ask SUPABASE_COMPUTE "$SCRATCH/addons.json" \
    '[.selected_addons[]? | select(.type == "compute_instance") | .variant.identifier] | first' \
    "The compute size of the staging project"
  api_or_ask POSTGREST_DB_POOL "$SCRATCH/postgrest.json" '.db_pool' "PostgREST's connection pool size"
  api_or_ask POSTGREST_MAX_ROWS "$SCRATCH/postgrest.json" '.max_rows' "PostgREST's max rows"
  api_or_ask POOLER_POOL_MODE "$SCRATCH/pooler.json" '(if type == "array" then .[0] else . end) | .pool_mode' "The pooler's pool mode"
  api_or_ask POOLER_DEFAULT_POOL_SIZE "$SCRATCH/pooler.json" '(if type == "array" then .[0] else . end) | .default_pool_size' "The pooler's pool size"
  api_or_ask POOLER_MAX_CLIENT_CONN "$SCRATCH/pooler.json" '(if type == "array" then .[0] else . end) | .max_client_conn' "The pooler's client connection limit"
  [ "$APPLY_AUTH_LIMITS" = yes ] && apply_auth_limits
  jq -r 'to_entries[] | select(.key | startswith("rate_limit_")) | "AUTH_\(.key | ascii_upcase)=\(.value)"' \
    "$SCRATCH/auth.json" > "$SCRATCH/limits"
  while IFS= read -r line; do emit "$line source=api"; done < "$SCRATCH/limits"
  local refresh verify
  refresh=$(jq -r '.rate_limit_token_refresh // empty' "$SCRATCH/auth.json")
  if [ -z "$refresh" ]; then
    [ "$UNATTENDED" = yes ] && gate 2 no-rate-limit-token-refresh
    ask "Auth's rate_limit_token_refresh (password sign-ins and refreshes per 5 minutes per address):"
    refresh=$(printf '%s' "$ANSWER" | tr -cd '0-9')
    emit "AUTH_RATE_LIMIT_TOKEN_REFRESH=$refresh source=operator"
  fi
  verify=$(jq -r '.rate_limit_verify // empty' "$SCRATCH/auth.json")
  if [ -z "$verify" ] && [ "$UNATTENDED" = yes ] && [ "$FIRST_SIGN_IN" = off ]; then
    emit "AUTH_RATE_LIMIT_VERIFY=unknown source=api-unset"
  elif [ -z "$verify" ]; then
    ask "Auth's rate_limit_verify (link verifications per 5 minutes per address):"
    verify=$(printf '%s' "$ANSWER" | tr -cd '0-9')
    emit "AUTH_RATE_LIMIT_VERIFY=$verify source=operator"
  fi
  [ -n "$refresh" ] || gate 2 no-rate-limit-token-refresh
  local budget vbudget above= within
  budget=$(awk -v n="$refresh" 'BEGIN { printf "%g", n / 5 }')
  vbudget=$(awk -v n="${verify:-0}" 'BEGIN { printf "%g", n / 5 }')
  # A password sign-in spends the token endpoint's limit, 30 at once and then the per-5-minute rate.
  emit "AUTH_BUDGET_KEY=rate_limit_token_refresh"
  emit "AUTH_BUDGET_PER_MINUTE=$budget"
  emit "AUTH_BUDGET_BURST=30"
  emit "VERIFY_BUDGET_PER_MINUTE=$vbudget"
  emit "STEPS_BESIDE_BUDGET=$STEPS budget=$budget"
  above=$(echo "$STEPS" | tr ',' '\n' | awk -v b="$budget" 'NR > 1 && $1 > b { printf "%s%s", (n++ ? "," : ""), $1 }')
  local others
  others=$(echo "$STEPS" | tr ',' '\n' | awk 'NR > 1' | tr '\n' ',' | sed 's/,$//')
  if [ -n "$others" ] && [ "$above" = "$others" ]; then
    emit "AUTH_BUDGET_WARNING=every-step-after-the-first-is-above-the-budget"
    echo "  Every step after the first is above the sign-in budget: the first step carries the"
    echo "  stack's save and page latencies, the higher steps measure the Auth throttle."
  fi
  if awk -v p="$PEAK_PER_MINUTE" -v b="$budget" 'BEGIN { exit !(p <= b) }'; then within=yes; else within=no; fi
  emit "PEAK_WITHIN_AUTH_BUDGET=$within peak=$PEAK_PER_MINUTE budget=$budget"
  # Applying a value that cannot serve the peak would spend the run.
  [ "$APPLY_AUTH_LIMITS" = yes ] && [ "$within" = no ] && gate 2 auth-budget-below-peak
  return 0
}

# ---- step 3: portrait headers and the fresh-upload probe ----------------------

step3() {
  local journey=$SCRIPTS/load-check/staging-journey.json
  jq -r '.requests[] | .url | select(contains("/storage/v1/render/image/public/"))' "$journey" > "$SCRATCH/render-urls" \
    || gate 3 journey-unreadable
  local n obj
  n=$(awk 'END { print NR }' "$SCRATCH/render-urls")
  obj=$(jq -r '[.requests[] | .url | select(contains("/storage/v1/object/public/"))] | length' "$journey")
  emit "render_urls=$n"
  emit "object_urls=$obj"
  [ "$n" -gt 0 ] && [ "$obj" = 0 ] || gate 3 journey-not-render-urls
  emit "# fields: status|bytes|content_type|cache_control|cf_cache_status"
  local pass i url w status bytes ctype cc cdn
  for pass in 1 2; do
    [ "$pass" = 2 ] && nap 60
    emit "pass${pass}_started=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    : > "$SCRATCH/p${pass}_status"
    : > "$SCRATCH/p${pass}_cdn"
    i=0
    while IFS= read -r url; do
      i=$((i + 1))
      w=$(curl -sS -m 60 -o /dev/null -D "$SCRATCH/h" -w '%{http_code} %{size_download} %{content_type}' "$url" 2> /dev/null) \
        || { w="000 0 -"; : > "$SCRATCH/h"; }
      set -- $w
      status=$1; bytes=$2; ctype=${3:--}
      cc=$(header "$SCRATCH/h" cache-control)
      cdn=$(header "$SCRATCH/h" cf-cache-status)
      emit "$(printf 'p%s_%02d=%s|%s|%s|%s|%s' "$pass" "$i" "$status" "$bytes" "$ctype" "${cc:--}" "${cdn:--}")"
      echo "$status" >> "$SCRATCH/p${pass}_status"
      echo "${cdn:-none}" >> "$SCRATCH/p${pass}_cdn"
    done < "$SCRATCH/render-urls"
  done
  emit "RENDER_STATUS=$(tally "$SCRATCH/p1_status")"
  emit "RENDER_STATUS_P2=$(tally "$SCRATCH/p2_status")"
  emit "CDN_STATUS_P1=$(tally "$SCRATCH/p1_cdn")"
  emit "CDN_STATUS_P2=$(tally "$SCRATCH/p2_cdn")"

  need_env 3 SUPABASE_URL SUPABASE_SECRET_KEY
  [ "${SUPABASE_URL%/}" = "https://$REF.supabase.co" ] || gate 3 not-staging
  SUPABASE_URL=${SUPABASE_URL%/}
  local id path code
  id=$(new_uuid)
  path=public-assets/207-probe/$id.jpg
  confirm 3 "Step 3 WRITES one probe object to staging's Storage, $path," \
    "with cacheControl \"$PROBE_CACHE_CONTROL\"; it changes no entity and is deleted" \
    "at once."
  emit "PROBE_OBJECT=$path"
  printf '%s' "$PROBE_JPEG_B64" | openssl base64 -d -A > "$SCRATCH/probe.jpg" 2> /dev/null
  [ -s "$SCRATCH/probe.jpg" ] || printf '%s' "$PROBE_JPEG_B64" | base64 -d > "$SCRATCH/probe.jpg" 2> /dev/null
  code=$(storage POST "$path" --form-string "cacheControl=$PROBE_CACHE_CONTROL" \
    -F "file=@$SCRATCH/probe.jpg;type=image/jpeg")
  emit "PROBE_UPLOAD_STATUS=${code:-000}"
  [ "$code" = 200 ] || gate 3 probe-upload
  curl -sS -m 30 -o /dev/null -D "$SCRATCH/ph" "$SUPABASE_URL/storage/v1/object/public/$path" 2> /dev/null
  emit "CACHE_CONTROL_NEW_UPLOAD=$(header "$SCRATCH/ph" cache-control)"
  code=$(curl -sS -m 60 -o /dev/null -D "$SCRATCH/rh" -w '%{http_code}' \
    "$SUPABASE_URL/storage/v1/render/image/public/$path?width=100&height=100&resize=cover" 2> /dev/null)
  emit "RENDER_STATUS_NEW_UPLOAD=${code:-000}"
  emit "RENDER_CACHE_CONTROL_NEW_UPLOAD=$(header "$SCRATCH/rh" cache-control)"
  code=$(storage DELETE "$path")
  emit "PROBE_DELETE_STATUS=${code:-000}"
  # The CDN keeps serving the deleted object under its plain URL (immutable),
  # so the read-back asks the origin with a query the cache has never seen.
  code=$(curl -sS -m 30 -o /dev/null -w '%{http_code}' "$SUPABASE_URL/storage/v1/object/public/$path?readback=$(date +%s)$$" 2> /dev/null)
  emit "PROBE_READBACK_STATUS=${code:-000}"
  case $code in 400 | 404) emit "PROBE_REMOVED=1" ;; *) gate 3 probe-not-removed ;; esac
}

# ---- step 4: voter egress (reads only) ----------------------------------------

step4() {
  need_env 4 SUPABASE_PUBLISHABLE_KEY
  local w=$SESSION_DIR/egress rc build
  rm -rf "$w"
  mkdir -m 700 "$w" || gate 4 work-dir
  build=$(expected_build)
  (cd "$REPO" && env -u SUPABASE_SECRET_KEY -u SUPABASE_SERVICE_ROLE_KEY -u SUPABASE_ACCESS_TOKEN \
    -u SUPABASE_DB_PASSWORD -u TF_VAR_database_password -u PGPASSWORD \
    SMOKE_EXPECTED_SHA="$build" yarn test:e2e:deployed tests/tests/deployed/voter.smoke.ts \
    --trace on --output "$w/results" > "$w/record.log" 2>&1)
  rc=$?
  emit "RECORD_SMOKE_EXIT=$rc"
  [ "$rc" = 0 ] || gate 4 voter-smoke-recording
  local zip
  zip=$(find "$w/results" -name 'trace.zip' 2> /dev/null | head -n 1)
  [ -n "$zip" ] || gate 4 no-trace
  unzip -q "$zip" -d "$w/trace"
  rc=$?
  emit "unzip_exit=$rc"
  [ "$rc" = 0 ] || gate 4 unzip
  cat "$w/trace"/*.network | node "$SCRIPTS/load-check/journey-from-trace.mjs" \
    --base "$STAGING" --supabase "https://$REF.supabase.co" --resources "$w/trace/resources" \
    --route-id '/(voters)' --locale en > "$w/journey.json" 2> "$w/extract.err"
  rc=$?
  emit "extract_exit=$rc"
  [ "$rc" = 0 ] || gate 4 journey-extract
  rm -rf "$w/trace" "$w/results"
  emit "TRACE_DELETED=yes"
  local rn on
  rn=$(jq '[.requests[] | .url | select(contains("/storage/v1/render/image/public/"))] | length' "$w/journey.json")
  on=$(jq '[.requests[] | .url | select(contains("/storage/v1/object/public/"))] | length' "$w/journey.json")
  emit "JOURNEY_RENDER_URLS=$rn"
  emit "JOURNEY_OBJECT_URLS=$on"
  [ "$rn" -gt 0 ] && [ "$on" = 0 ] || gate 4 journey-not-render-urls
  "$SCRIPTS/load-check.sh" --base-url "$STAGING" --confirm-target "$STAGING" --journey "$w/journey.json" \
    --steps 2 --step-seconds 120 --max-rate 40 --no-relay --out "$w/run" > "$w/egress.txt" 2>&1
  rc=$?
  emit "EGRESS_EXIT=$rc"
  [ "$rc" = 0 ] || gate 4 egress-run
  local bytes storage
  bytes=$(sed -n 's/^bytes_received_per_journey=//p' "$w/egress.txt" | tail -n 1)
  storage=$(sed -n 's/^storage_bytes_per_journey=//p' "$w/egress.txt" | tail -n 1)
  emit "bytes_received_per_journey=${bytes:-none}"
  emit "storage_bytes_per_journey=${storage:-none}"
  emit "BASELINE_188_18=$BASELINE_188_18"
  case $bytes in '' | none | *[!0-9]*) emit "EGRESS_SHARE_OF_BASELINE=none" ;;
    *) emit "EGRESS_SHARE_OF_BASELINE=$(awk -v a="$bytes" -v b="$BASELINE_188_18" 'BEGIN { printf "%.4f", a / b }')" ;;
  esac
}

# ---- step 5: the load project and its accounts (WRITES after y) ---------------

step5() {
  need_env 5 SUPABASE_URL SUPABASE_SECRET_KEY
  local host=${SUPABASE_URL%/}
  [ "$host" = "https://$REF.supabase.co" ] || gate 5 not-staging
  export SUPABASE_URL=$host
  export SUPABASE_SECRET_KEY
  [ "$COPY" = served ] && need_env 5 PGHOST PGUSER PGPASSWORD
  local rc
  if [ ! -s "$SESSION_DIR/password" ]; then
    openssl rand -base64 24 > "$SESSION_DIR/password" 2> /dev/null
    rc=$?
    emit "password_generated_exit=$rc"
    [ "$rc" = 0 ] && [ -s "$SESSION_DIR/password" ] || gate 5 password
  fi
  if [ "$COPY" = override ]; then
    confirm 5 "Step 5 WRITES to the staging project: a load project $LOAD_PROJECT_ID, the" \
      "load template's rows in it (no portraits), and $CANDIDATES Auth accounts" \
      "$ACCOUNT_PREFIX<NNNN>@$ACCOUNT_DOMAIN with their grants and terms rows. Before the" \
      "accounts it deletes every Auth user $ACCOUNT_PREFIX<NNNN>@$ACCOUNT_DOMAIN an earlier attempt left."
  else
    confirm 5 "Step 5 WRITES to the served project $DEFAULT_PROJECT: the load-served" \
      "template's load_ rows (no settings) and $CANDIDATES Auth accounts" \
      "$ACCOUNT_PREFIX<NNNN>@$ACCOUNT_DOMAIN. They are visible on staging until step 9." \
      "Before the accounts it deletes every Auth user $ACCOUNT_PREFIX<NNNN>@$ACCOUNT_DOMAIN an earlier attempt left."
    sql "select md5(settings::text) from public.app_settings where project_id = '$DEFAULT_PROJECT'" > "$SCRATCH/md5"
    rc=$?
    emit "settings_md5_read_exit=$rc"
    [ "$rc" = 0 ] && [ -s "$SCRATCH/md5" ] || gate 5 settings-checksum
    emit "SERVED_SETTINGS_MD5=$(tr -d '[:space:]' < "$SCRATCH/md5")"
  fi
  LOAD_CANDIDATE_PASSWORD=$(cat "$SESSION_DIR/password")
  export LOAD_CANDIDATE_PASSWORD
  local served_flag= links=
  [ "$COPY" = served ] && served_flag=--served-project
  [ "$FIRST_SIGN_IN" = on ] && links=--link-tokens
  if [ "$COPY" = override ]; then
    dev_seed ensure-project --project-id "$LOAD_PROJECT_ID" > "$SCRATCH/ensure.log" 2>&1
    rc=$?
    emit "ENSURE_PROJECT_EXIT=$rc"
    [ "$rc" = 0 ] || gate 5 ensure-project
    (cd "$REPO" && yarn db:seed --template load --allow-remote --project-id "$LOAD_PROJECT_ID") > "$SCRATCH/seed.log" 2>&1
    rc=$?
  else
    (cd "$REPO" && yarn db:seed --template load-served --allow-remote --project-id "$DEFAULT_PROJECT") > "$SCRATCH/seed.log" 2>&1
    rc=$?
  fi
  emit "SEED_EXIT=$rc"
  if [ "$rc" != 0 ]; then
    emit "SEED_ERROR=$(log_errors "$SCRATCH/seed.log")"
    gate 5 seed
  fi
  # Step 9's teardown of the load prefix: an earlier attempt's accounts would
  # collide with the probe and the create.
  dev_seed teardown --prefix "$ACCOUNT_PREFIX" --email-domain "$ACCOUNT_DOMAIN" --project-id "$TEARDOWN_PROJECT" $served_flag > "$SCRATCH/preclean.log" 2>&1
  rc=$?
  emit "ACCOUNTS_PRECLEAN_EXIT=$rc"
  emit "ACCOUNTS_PRECLEAN_REMOVED=$(sed -n 's/^accounts_removed=//p' "$SCRATCH/preclean.log" | tail -n 1)"
  if [ "$rc" != 0 ]; then
    emit "ACCOUNTS_PRECLEAN_ERROR=$(log_errors "$SCRATCH/preclean.log")"
    gate 5 accounts-preclean
  fi
  rm -f "$SESSION_DIR/probe-accounts.json" "$SESSION_DIR/accounts.json"
  dev_seed create --project-id "$TEARDOWN_PROJECT" $served_flag $links --count 1 --offset 0 \
    --out "$SESSION_DIR/probe-accounts.json" --email-domain "$ACCOUNT_DOMAIN" > "$SCRATCH/probe.log" 2>&1
  rc=$?
  emit "ACCOUNT_PROBE_EXIT=$rc"
  if [ "$rc" != 0 ]; then
    emit "ACCOUNT_PROBE_ERROR=$(log_errors "$SCRATCH/probe.log")"
    gate 5 account-probe
  fi
  local p n
  p=$(sed -n 's/^accounts_created=//p' "$SCRATCH/probe.log" | tail -n 1)
  emit "ACCOUNT_PROBE_CREATED=${p:-0}"
  [ "${p:-0}" = 1 ] || gate 5 account-probe-count
  dev_seed create --project-id "$TEARDOWN_PROJECT" $served_flag $links --count $((CANDIDATES - 1)) --offset 1 \
    --out "$SESSION_DIR/accounts.json" --email-domain "$ACCOUNT_DOMAIN" > "$SCRATCH/create.log" 2>&1
  rc=$?
  emit "ACCOUNTS_CREATE_EXIT=$rc"
  n=$(sed -n 's/^accounts_created=//p' "$SCRATCH/create.log" | tail -n 1)
  emit "ACCOUNTS_CREATED=$((${p:-0} + ${n:-0}))"
  if [ "$rc" != 0 ]; then
    emit "ACCOUNTS_CREATE_ERROR=$(log_errors "$SCRATCH/create.log")"
    gate 5 accounts-create
  fi
}

# ---- step 6: the PUBLIC_PROJECT_ID override (override only; WRITES after y) ---

step6() {
  if [ "$COPY" = served ]; then emit "STEP6=skipped copy=served"; return; fi
  "$SCRIPTS/running-image-digest.sh" --cluster "$CLUSTER" --service "$SERVICE" > "$SCRATCH/digest" 2> /dev/null
  local rc=$?
  emit "running_digest_exit=$rc"
  [ "$rc" = 0 ] || gate 6 running-digest
  local digest
  digest=$(sed -n 's/^running_image_digest=//p' "$SCRATCH/digest")
  echo "$digest" | grep -Eq '^sha256:[0-9a-f]{64}$' || gate 6 digest-form
  emit "OVERRIDE_DIGEST=$digest"
  terraform -chdir="$AWS_ROOT" plan -input=false -no-color -var "image_digest=$digest" \
    -var "environment_overrides={PUBLIC_PROJECT_ID=\"$LOAD_PROJECT_ID\",ANALYTICS_PROVIDER=\"log\"}" \
    -out="$SCRATCH/tfplan" > "$SCRATCH/plan.log" 2>&1
  rc=$?
  emit "override_plan_exit=$rc"
  [ "$rc" = 0 ] || gate 6 plan
  emit "OVERRIDE_PLAN_LINE=$(grep -m1 -E '^(Plan:|No changes)' "$SCRATCH/plan.log")"
  plan_changes "$SCRATCH/tfplan" > "$SCRATCH/changes" || gate 6 plan-show
  while IFS= read -r line; do emit "override_change=$line"; done < "$SCRATCH/changes"
  printf '%s\n' "delete-create module.frontend.aws_ecs_task_definition.app" \
    "update module.frontend.aws_ecs_service.app" > "$SCRATCH/expected"
  cmp -s "$SCRATCH/changes" "$SCRATCH/expected" || gate 6 plan-changes-more-than-the-task-definition
  confirm 6 "Step 6 WRITES: applies the plan above. Staging then serves the load project" \
    "$LOAD_PROJECT_ID with the log analytics provider until step 8 restores it; the" \
    "deployed smoke gate fails in between."
  terraform -chdir="$AWS_ROOT" apply -input=false -no-color "$SCRATCH/tfplan" > "$SCRATCH/apply.log" 2>&1
  rc=$?
  rm -f "$SCRATCH/tfplan"
  emit "OVERRIDE_APPLY_EXIT=$rc"
  [ "$rc" = 0 ] || gate 6 apply
  aws ecs wait services-stable --cluster "$CLUSTER" --services "$SERVICE" > /dev/null 2>&1
  rc=$?
  emit "override_stable_exit=$rc"
  [ "$rc" = 0 ] || gate 6 not-stable
  curl -sS -m 30 -o "$SCRATCH/root.html" "$STAGING/" 2> /dev/null
  if grep -q "$LOAD_PROJECT_ID" "$SCRATCH/root.html"; then emit "OVERRIDE_PROJECT_SERVED=yes"; else gate 6 load-project-not-served; fi
}

# ---- step 7: the candidate load -----------------------------------------------

step7() {
  need_env 7 SUPABASE_PUBLISHABLE_KEY
  [ -s "$SESSION_DIR/accounts.json" ] || gate 7 no-accounts-file
  [ -s "$SESSION_DIR/password" ] || gate 7 no-password
  LOAD_CANDIDATE_PASSWORD=$(cat "$SESSION_DIR/password")
  export LOAD_CANDIDATE_PASSWORD SUPABASE_PUBLISHABLE_KEY
  rm -rf "$SESSION_DIR/candidate-run"
  local gen=$SESSION_DIR/generator.txt
  (while :; do
    date -u +%Y-%m-%dT%H:%M:%SZ
    docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.NetIO}}'
    if netstat -ib > /dev/null 2>&1; then netstat -ib; else cat /proc/net/dev; fi
    nap 60
    [ -n "${SITTING_NO_WAIT:-}" ] && break
  done) > "$gen" 2>&1 &
  MONITOR_PID=$!
  local t0 rc fsi=
  [ "$FIRST_SIGN_IN" = on ] && fsi=--first-sign-in
  t0=$(date -u +%s)
  emit "CANDIDATE_RUN_STARTED=$(iso "$t0")"
  "$SCRIPTS/load-check/candidate-load-check.sh" --base-url "$STAGING" --confirm-target "$STAGING" \
    --supabase-url "https://$REF.supabase.co" --accounts "$SESSION_DIR/accounts.json" \
    --steps "$STEPS" --max-rate "$MAX_RATE" --step-seconds "$STEP_SECONDS" $fsi \
    --out "$SESSION_DIR/candidate-run" > "$SESSION_DIR/candidate-run.txt" 2>&1
  rc=$?
  kill "$MONITOR_PID" 2> /dev/null
  MONITOR_PID=
  emit "CANDIDATE_EXIT=$rc"
  emit "CANDIDATE_RUN_ENDED=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  grep -E '^(k6_exit|step|figure_|assumed_|session_)[a-z_0-9]*=' "$SESSION_DIR/candidate-run.txt" > "$SCRATCH/fig"
  while IFS= read -r line; do emit "$line"; done < "$SCRATCH/fig"
  [ "$rc" = 0 ] || gate 7 candidate-run
  local figure
  figure=$(sed -n 's/^figure_sessions_per_minute=//p' "$SESSION_DIR/candidate-run.txt" | tail -n 1)
  [ -n "$figure" ] || gate 7 no-figure
  emit "FIGURE_SESSIONS_PER_MINUTE=$figure"
  # The refused sign-ins of each step, as k6 counted them: the count of record.
  local sl si sr sa
  grep '^step=' "$SCRATCH/fig" > "$SCRATCH/steplines"
  while IFS= read -r sl; do
    si=$(printf '%s\n' "$sl" | sed -n 's/^step=\([0-9][0-9]*\) .*/\1/p')
    sr=$(printf '%s\n' "$sl" | sed -n 's/.* signin_refused=\([0-9][0-9]*\).*/\1/p')
    sa=$(printf '%s\n' "$sl" | sed -n 's/.* signin_attempts=\([0-9][0-9]*\).*/\1/p')
    [ -n "$si" ] || continue
    if [ -n "$sr" ] && [ -n "$sa" ]; then
      emit "signin_refused_step${si}=$sr attempts=$sa source=k6"
    else
      emit "signin_refused_step${si}=unknown source=k6-line-without-the-field"
    fi
  done < "$SCRATCH/steplines"
  emit "generator_samples=$(grep -c '^20[0-9][0-9]-' "$gen")"
  # The k6 container is named openvaa-k6-<...> by the wrapper; none matched means no sample, never 0 %.
  emit "generator_k6_samples=$(awk '$1 ~ /^openvaa-k6-/ { n++ } END { printf "%d", n }' "$gen")"
  emit "generator_k6_cpu_max_pct=$(awk '$1 ~ /^openvaa-k6-/ { gsub(/%/, "", $2); v = $2 + 0; if (!n++ || v > m) m = v }
    END { if (n) printf "%g", m; else printf "none" }' "$gen")"
  emit "GENERATOR_LOG=$gen"

  # Logs Insights reads a line minutes after it is written.
  nap 120
  emit "log_ingestion_wait_s=120"
  emit "signin_log_reading=lower-bound count_of_record=k6"
  local i=0 a b cpu mem n
  for r in $(echo "$STEPS" | tr ',' ' '); do
    i=$((i + 1))
    a=$((t0 + (i - 1) * STEP_SECONDS))
    b=$((t0 + i * STEP_SECONDS))
    for metric in CPUUtilization MemoryUtilization; do
      aws cloudwatch get-metric-statistics --namespace AWS/ECS --metric-name "$metric" \
        --dimensions "Name=ClusterName,Value=$CLUSTER" "Name=ServiceName,Value=$SERVICE" \
        --start-time "$(iso "$a")" --end-time "$(iso "$b")" --period 60 --statistics Maximum Average \
        --output json > "$SCRATCH/cw.json" 2> /dev/null
      rc=$?
      if [ "$rc" = 0 ]; then
        emit "ecs_step${i}_${metric}=$(jq -r '[.Datapoints[].Maximum] as $m | [.Datapoints[].Average] as $v
          | "max=\(if ($m | length) > 0 then ($m | max) else "none" end) avg=\(if ($v | length) > 0 then (($v | add) / ($v | length) * 100 | round / 100) else "none" end)"' "$SCRATCH/cw.json")"
      else
        emit "ecs_step${i}_${metric}=unreadable exit=$rc"
      fi
    done
    if logs_query "$a" "$b" 'filter @message like "Contestant sign-in" | stats count() as n by @message as m | sort n desc | limit 10' > "$SCRATCH/signin"; then
      n=$(awk -F'|' '{ s += $1 } END { printf "%d", s }' "$SCRATCH/signin")
      emit "signin_log_lines_step${i}=$n rate_per_min=$r"
      while IFS= read -r line; do emit "signin_log_step${i}_by_message=$(printf '%s' "$line" | tr -d '=')"; done < "$SCRATCH/signin"
    else
      emit "signin_log_lines_step${i}=unreadable rate_per_min=$r"
    fi
  done
  aws ecs describe-services --cluster "$CLUSTER" --services "$SERVICE" \
    --query 'services[0].[desiredCount,runningCount]' --output text > "$SCRATCH/after" 2> /dev/null
  emit "ecs_counts_after_run=$(tr -s '[:space:]' ' ' < "$SCRATCH/after" | sed 's/ $//')"

  echo
  echo "  The per-step lines are above. Which resource bound the first step that was not met?"
  echo "  auth (sign-in refusals), task-cpu, database, generator, or none (every step met)."
  if [ "$UNATTENDED" = yes ]; then
    # Not asked: the record's reader names it, then reruns --from 11 --bound NAME.
    emit "BOUND=unnamed"
    emit "bound_unattended=deferred"
  else
    local tries=0
    while :; do
      tries=$((tries + 1))
      ask "BOUND:"
      case $ANSWER in auth | task-cpu | database | generator | none) break ;; esac
      [ "$tries" -lt 3 ] || gate 7 no-bound-named
    done
    emit "BOUND=$ANSWER"
  fi
  emit "ASSUMPTIONS=candidates:$CANDIDATES first_hour_share:$SHARE peak_factor:$FACTOR peak_per_minute:$PEAK_PER_MINUTE"
}

# ---- step 8: the restore (override only; WRITES after y) ----------------------

step8() {
  if [ "$COPY" = served ]; then emit "STEP8=skipped copy=served"; return; fi
  local digest rc
  digest=$(recall OVERRIDE_DIGEST)
  echo "$digest" | grep -Eq '^sha256:[0-9a-f]{64}$' || gate 8 no-override-digest
  terraform -chdir="$AWS_ROOT" plan -input=false -no-color -detailed-exitcode -var "image_digest=$digest" \
    -out="$SCRATCH/tfplan" > "$SCRATCH/plan.log" 2>&1
  rc=$?
  emit "restore_plan_exit=$rc"
  if [ "$rc" = 0 ]; then
    emit "RESTORE_ALREADY=yes"
  else
    [ "$rc" = 2 ] || gate 8 restore-plan
    plan_changes "$SCRATCH/tfplan" > "$SCRATCH/changes" || gate 8 plan-show
    while IFS= read -r line; do emit "restore_change=$line"; done < "$SCRATCH/changes"
    printf '%s\n' "delete-create module.frontend.aws_ecs_task_definition.app" \
      "update module.frontend.aws_ecs_service.app" > "$SCRATCH/expected"
    cmp -s "$SCRATCH/changes" "$SCRATCH/expected" || gate 8 restore-plan-changes-more-than-the-task-definition
    confirm 8 "Step 8 WRITES: a plain apply with the running digest alone, which puts" \
      "PUBLIC_PROJECT_ID and the analytics provider back."
    terraform -chdir="$AWS_ROOT" apply -input=false -no-color "$SCRATCH/tfplan" > "$SCRATCH/apply.log" 2>&1
    rc=$?
    rm -f "$SCRATCH/tfplan"
    emit "RESTORE_APPLY_EXIT=$rc"
    [ "$rc" = 0 ] || gate 8 restore-apply
    aws ecs wait services-stable --cluster "$CLUSTER" --services "$SERVICE" > /dev/null 2>&1
    rc=$?
    emit "restore_stable_exit=$rc"
    [ "$rc" = 0 ] || gate 8 not-stable
  fi
  terraform -chdir="$AWS_ROOT" plan -input=false -no-color -detailed-exitcode -var "image_digest=$digest" \
    > "$SCRATCH/plan2.log" 2>&1
  rc=$?
  emit "restore_check_plan_exit=$rc"
  [ "$rc" = 0 ] || gate 8 restore-plan-not-clean
  emit "RESTORE_PLAN=No changes"
  need_env 8 SMOKE_CONTESTANT_EMAIL SMOKE_CONTESTANT_PASSWORD
  local w=$SESSION_DIR/smoke
  rm -rf "$w"
  (cd "$REPO" && env -u SUPABASE_SECRET_KEY -u SUPABASE_SERVICE_ROLE_KEY -u SUPABASE_ACCESS_TOKEN \
    -u SUPABASE_DB_PASSWORD -u TF_VAR_database_password -u PGPASSWORD \
    SMOKE_EXPECTED_SHA="$(expected_build)" PLAYWRIGHT_JSON_OUTPUT_FILE="$w/results.json" \
    yarn test:e2e:deployed --output "$w/results" > "$SCRATCH/smoke.log" 2>&1)
  rc=$?
  emit "SMOKE_EXIT=$rc"
  [ "$rc" = 0 ] || gate 8 smoke
}

# ---- step 9: teardown (WRITES after y, then gated read-backs) ------------------

# The removals of every step-9 attempt since the last ACCOUNTS_CREATED, as
# "removed attempts unread": the summed ACCOUNTS_REMOVED values, how many
# attempts recorded one, and how many of those counts are not exact (an empty
# value, or ACCOUNTS_REMOVED_COUNT partial or unread).
removals_since_create() {
  awk '
    /^ACCOUNTS_CREATED=/ { sum = 0; attempts = 0; unread = 0; next }
    /^ACCOUNTS_REMOVED=/ {
      v = substr($0, 18); attempts++
      if (v ~ /^[0-9]+$/) sum += v; else unread++
      next
    }
    /^ACCOUNTS_REMOVED_COUNT=/ { if (substr($0, 24) != "read") unread++ }
    END { print sum + 0, attempts + 0, unread + 0 }' "$RECORD"
}
# The accounts balance, given the users-left readback. With every count exact
# (basis=count): the removals summed across attempts cover the accounts
# created. With a count an earlier, failed attempt could not give
# (basis=readback): no account under the prefix is left and the summed
# removals do not exceed the accounts created; ACCOUNTS_UNACCOUNTED names the
# difference.
accounts_balance() {
  local users_left=$1 created removed attempts unread
  created=$(recall ACCOUNTS_CREATED)
  read -r removed attempts unread <<< "$(removals_since_create)"
  case $created in '' | *[!0-9]*)
    emit "ACCOUNTS_BALANCE_OK=no created=none removed=$removed attempts=$attempts"
    gate 9 accounts-removed-below-created ;;
  esac
  if [ "$unread" = 0 ]; then
    if [ "$removed" -ge "$created" ]; then
      emit "ACCOUNTS_BALANCE_OK=yes basis=count created=$created removed=$removed attempts=$attempts"
      return
    fi
    emit "ACCOUNTS_BALANCE_OK=no basis=count created=$created removed=$removed attempts=$attempts"
    gate 9 accounts-removed-below-created
  fi
  if [ "$users_left" != 0 ]; then
    emit "ACCOUNTS_BALANCE_OK=no basis=readback created=$created removed=$removed attempts=$attempts users_left=$users_left"
    gate 9 accounts-removed-below-created
  fi
  if [ "$removed" -gt "$created" ]; then
    emit "ACCOUNTS_BALANCE_OK=no basis=readback created=$created removed=$removed attempts=$attempts users_left=0"
    gate 9 accounts-removed-above-created
  fi
  emit "ACCOUNTS_BALANCE_OK=yes basis=readback created=$created removed=$removed attempts=$attempts users_left=0"
  emit "ACCOUNTS_UNACCOUNTED=$((created - removed)) counts_not_exact=$unread"
}

step9() {
  need_env 9 SUPABASE_URL SUPABASE_SECRET_KEY PGHOST PGUSER PGPASSWORD
  local host=${SUPABASE_URL%/}
  [ "$host" = "https://$REF.supabase.co" ] || gate 9 not-staging
  export SUPABASE_URL=$host
  confirm 9 "Step 9 WRITES: deletes every Auth user $ACCOUNT_PREFIX<NNNN>@$ACCOUNT_DOMAIN, the load_ rows of" \
    "project $TEARDOWN_PROJECT$([ "$COPY" = override ] && echo ", and the load project itself")."
  local served_flag= rc
  [ "$COPY" = served ] && served_flag=--served-project
  # Read for log_errors' redaction only; a resumed session has not read it yet.
  if [ -z "${LOAD_CANDIDATE_PASSWORD:-}" ] && [ -f "$SESSION_DIR/password" ]; then
    LOAD_CANDIDATE_PASSWORD=$(cat "$SESSION_DIR/password")
  fi
  dev_seed teardown --prefix "$ACCOUNT_PREFIX" --email-domain "$ACCOUNT_DOMAIN" --project-id "$TEARDOWN_PROJECT" $served_flag > "$SCRATCH/td.log" 2>&1
  rc=$?
  emit "ACCOUNTS_TEARDOWN_EXIT=$rc"
  # The count: accounts_removed= on success; on a failure, the deletions the
  # error line names as done before it, a lower bound; else 0, unread.
  local removed_now count_kind=read
  removed_now=$(sed -n 's/^accounts_removed=//p' "$SCRATCH/td.log" | tail -n 1)
  if [ "$rc" != 0 ]; then
    removed_now=$(sed -n 's/.*removing the accounts failed after \([0-9][0-9]*\) of .*/\1/p' "$SCRATCH/td.log" | tail -n 1)
    count_kind=partial
  fi
  if [ -z "$removed_now" ]; then removed_now=0 count_kind=unread; fi
  emit "ACCOUNTS_REMOVED=$removed_now"
  emit "ACCOUNTS_REMOVED_COUNT=$count_kind"
  if [ "$rc" != 0 ]; then
    emit "ACCOUNTS_TEARDOWN_ERROR=$(log_errors "$SCRATCH/td.log")"
    gate 9 accounts-teardown
  fi
  (cd "$REPO" && yarn db:seed:teardown --prefix load_ --allow-remote --project-id "$TEARDOWN_PROJECT") > "$SCRATCH/st.log" 2>&1
  rc=$?
  emit "TEARDOWN_EXIT=$rc"
  if [ "$rc" != 0 ]; then
    emit "TEARDOWN_ERROR=$(log_errors "$SCRATCH/st.log")"
    gate 9 seed-teardown
  fi
  if [ "$COPY" = override ]; then
    dev_seed drop-project --project-id "$LOAD_PROJECT_ID" > "$SCRATCH/drop.log" 2>&1
    rc=$?
    emit "DROP_PROJECT_EXIT=$rc"
    if [ "$rc" != 0 ]; then
      emit "DROP_PROJECT_ERROR=$(log_errors "$SCRATCH/drop.log")"
      gate 9 drop-project
    fi
  fi
  dev_seed verify-clean --prefix "$ACCOUNT_PREFIX" --email-domain "$ACCOUNT_DOMAIN" --project-id "$TEARDOWN_PROJECT" $served_flag > "$SCRATCH/vc.log" 2>&1
  rc=$?
  emit "VERIFY_CLEAN_EXIT=$rc"
  grep -E '^clean_[a-z]+=' "$SCRATCH/vc.log" > "$SCRATCH/vc"
  while IFS= read -r line; do emit "$line"; done < "$SCRATCH/vc"
  if [ "$rc" != 0 ]; then
    emit "VERIFY_CLEAN_ERROR=$(log_errors "$SCRATCH/vc.log")"
    gate 9 verify-clean
  fi

  local v users_left
  v=$(sql "select count(*) from auth.users where lower(email) like '$ACCOUNT_PREFIX%'") || gate 9 users-read
  emit "LOAD_USERS_LEFT=$v"
  [ "$v" = 0 ] || gate 9 load-users-left
  users_left=$v
  v=$(sql "select count(*) from public.candidates where project_id = '$TEARDOWN_PROJECT' and external_id like 'load\\_%'") \
    || gate 9 candidates-read
  emit "LOAD_CANDIDATES_LEFT=$v"
  [ "$v" = 0 ] || gate 9 load-candidates-left
  if [ "$COPY" = override ]; then
    v=$(sql "select count(*) from public.projects where id = '$LOAD_PROJECT_ID'") || gate 9 project-read
    emit "LOAD_PROJECT_LEFT=$v"
    [ "$v" = 0 ] || gate 9 load-project-left
  fi
  accounts_balance "$users_left"
  if [ "$COPY" = served ]; then
    v=$(sql "select md5(settings::text) from public.app_settings where project_id = '$DEFAULT_PROJECT'") || gate 9 settings-read
    emit "SERVED_SETTINGS_MD5_AFTER=$v"
    if [ "$v" = "$(recall SERVED_SETTINGS_MD5)" ]; then
      emit "SERVED_SETTINGS_UNCHANGED=yes"
    else
      gate 9 served-settings-changed
    fi
  fi
  psql -X -f "$SCRIPTS/check-seed.sql" > "$SCRATCH/cs.log" 2>&1
  rc=$?
  emit "CHECK_SEED_EXIT=$rc"
  [ "$rc" = 0 ] || gate 9 check-seed
  unset LOAD_CANDIDATE_PASSWORD
  rm -rf "$SESSION_DIR"
  if [ -e "$SESSION_DIR" ]; then gate 9 session-dir-left; fi
  emit "SESSION_DIR_REMOVED=yes"
}

# ---- step 10: Phase 202's served column walk (WRITES after y) -----------------

WALK_ELECTION_ID=
walk_restore() {
  WALK_DIRTY=no
  sql "update public.projects set default_locale = 'en' where id = '$DEFAULT_PROJECT'" > /dev/null
  emit "walk_restore_locale_exit=$?"
  if [ -n "$WALK_ELECTION_ID" ]; then
    sql "delete from public.elections where id = '$WALK_ELECTION_ID'" > /dev/null
    emit "walk_restore_election_exit=$?"
  fi
}
# Sets the column, waits out the 60 s memo, reads / and /en/ and the log lines since $1.
walk_to() {
  local locale=$1 name=$2 since rc
  since=$(date -u +%s)
  sql "update public.projects set default_locale = '$locale' where id = '$DEFAULT_PROJECT'" > /dev/null
  rc=$?
  emit "WALK_SET_${locale}_EXIT=$rc"
  [ "$rc" = 0 ] || gate 10 "set-$locale"
  nap 65
  curl -sS -m 30 -o "$SCRATCH/w1.html" "$STAGING/" 2> /dev/null
  curl -sS -m 30 -o "$SCRATCH/w2.html" "$STAGING/" 2> /dev/null
  curl -sS -m 30 -o "$SCRATCH/wen.html" "$STAGING/en/" 2> /dev/null
  emit "WALK_${locale}_DEFAULT_LOCALE_SERVED=$(cat "$SCRATCH/w1.html" "$SCRATCH/w2.html" | grep -c "defaultLocale:\"$locale\"")"
  if [ -n "$name" ]; then
    emit "WALK_${locale}_EN_SHOWS_NAME=$(grep -c "$name" "$SCRATCH/wen.html")"
  fi
  nap 30
  emit "WALK_${locale}_DISAGREEMENT_LINES=$(log_count "$since" "$(date -u +%s)" "but this build's base locale is")"
}

step10() {
  need_env 10 PGHOST PGUSER PGPASSWORD
  local v rc
  v=$(sql "select default_locale from public.projects where id = '$DEFAULT_PROJECT'") || gate 10 locale-read
  emit "WALK_START_DEFAULT_LOCALE=$v"
  [ "$v" = en ] || gate 10 start-locale-not-en
  emit "WALK_START_BUILD=$(health_build)"
  WALK_ELECTION_ID=$(new_uuid)
  emit "WALK_ELECTION_ID=$WALK_ELECTION_ID"
  confirm 10 "Step 10 WRITES to the served project: one temporary election" \
    "$WALK_ELECTION_ID named {fi: Kokeiluvaali FI, sv: Provval SV}, and default_locale set" \
    "to fi, then sv, then back to en (about 5 minutes); the election is deleted at the end."
  WALK_DIRTY=yes
  sql "insert into public.elections (id, project_id, name) values ('$WALK_ELECTION_ID', '$DEFAULT_PROJECT', '{\"fi\":\"Kokeiluvaali FI\",\"sv\":\"Provval SV\"}'::jsonb)" > /dev/null
  rc=$?
  emit "WALK_INSERT_EXIT=$rc"
  [ "$rc" = 0 ] || gate 10 election-insert
  walk_to fi "Kokeiluvaali FI"
  walk_to sv "Provval SV"
  walk_to en ""
  sql "delete from public.elections where id = '$WALK_ELECTION_ID'" > /dev/null
  rc=$?
  emit "WALK_DELETE_EXIT=$rc"
  [ "$rc" = 0 ] || gate 10 election-delete
  WALK_DIRTY=no
  v=$(sql "select count(*) from public.elections where id = '$WALK_ELECTION_ID'") || gate 10 election-read
  emit "WALK_ELECTION_LEFT=$v"
  [ "$v" = 0 ] || gate 10 election-left
  v=$(sql "select default_locale from public.projects where id = '$DEFAULT_PROJECT'") || gate 10 locale-read
  emit "WALK_END_DEFAULT_LOCALE=$v"
  [ "$v" = en ] || gate 10 end-locale-not-en
  emit "WALK_END_BUILD=$(health_build)"
}

# ---- step 11: the decision (reads only) ---------------------------------------

step11() {
  local figure bound met needed route
  if [ -n "$BOUND_FLAG" ]; then
    emit "BOUND=$BOUND_FLAG"
    emit "bound_source=flag"
  fi
  figure=$(recall FIGURE_SESSIONS_PER_MINUTE)
  bound=$(recall BOUND)
  case $figure in '' | *[!0-9]*) gate 11 no-figure-recorded ;; esac
  if [ "$figure" -ge "$PEAK_PER_MINUTE" ]; then met=yes; else met=no; fi
  emit "PEAK_MET=$met figure=$figure peak=$PEAK_PER_MINUTE"
  if [ "$met" = yes ]; then
    needed=no; route=none
  elif [ "$bound" = generator ]; then
    needed=yes; route=rerun-with-more-generators-or-a-lower-rate-per-generator
  elif [ "$bound" = unnamed ]; then
    needed=yes; route=name-the-bound-then-rerun-from-11-with-bound
  else
    needed=yes; route=gaps-round-and-session-2
  fi
  emit "LOAD06_NEEDED=$needed BOUND=${bound:-none}"
  emit "LOAD06_ROUTE=$route"
  echo
  echo "  The phase must not close with LOAD-06 Pending: LOAD06_NEEDED=yes routes to"
  echo "  /gsd-plan-phase 207 --gaps and an operator session 2."
  echo "  BOUND=generator is not a stack limit: it routes to a re-run with more generators or"
  echo "  a lower rate per generator, not to a stack mitigation."
  emit "SESSION_COMPLETE=yes at=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "Send the record file back: $RECORD"
}

# ---- the run --------------------------------------------------------------------

s=$FROM
while [ "$s" -le 11 ]; do
  echo
  echo "==== step $s"
  CUR_STEP=$s
  case ",$SKIP_STEPS," in
    *",$s,"*)
      emit "step${s}_skipped=yes reason=flag"
      s=$((s + 1))
      continue
      ;;
  esac
  emit "at_step=$s started=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  "step$s"
  emit "step${s}_done=yes"
  s=$((s + 1))
done
exit 0
