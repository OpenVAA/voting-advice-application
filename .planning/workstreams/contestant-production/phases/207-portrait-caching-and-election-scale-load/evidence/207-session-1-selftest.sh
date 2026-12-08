#!/usr/bin/env bash
# Self-test of 207-session-1.sh. Run it as
#   bash <path to this file>
# It runs the session against stubs for aws, terraform, curl, docker, gh, git
# (push and rev-parse), psql, yarn (dev-seed, the seed, the deployed smoke),
# node (the journey extractor), openssl, uuidgen and unzip, and against a stub
# tree in place of infra/scripts (running-image-digest.sh, load-check.sh,
# candidate-load-check.sh, common.sh, the committed journey, check-seed.sql).
# jq, sed, awk, grep and the other text tools run for real. No call leaves
# this machine, and the fixture secrets are built here at run time. The
# library is phase 189.1.2's, sourced from its evidence directory.

HERE=$(cd "$(dirname "$0")" && pwd)
SESSION=$HERE/207-session-1.sh
LIB=$HERE/../../../../deployment/phases/189.1.2-move-the-deployment-to-supabase-publishable-and-secret-keys/evidence/189.1.2-sitting-selftest-lib.sh
. "$LIB"

st_init

# ---- fixture secrets and values, built at run time --------------------------

SB=sb
FX_SECRET="${SB}_secret_fixture0Privileged1Value2"
FX_PUB="${SB}_publishable_fixture3Public4Value5"
FX_TOKEN="${SB}p_fixture6Access7Token8"
FX_PASS="fixture9Candidate0Password1Value2"
FX_PG="fixture-pg-Password3Value4"
FX_SMOKE="fixture-smoke-Password5Value6"
FX_LEGACY="fixture-legacy-Anon7Value8"
SECRETS="$FX_SECRET $FX_PUB $FX_TOKEN $FX_PASS $FX_PG $FX_SMOKE $FX_LEGACY"
DEPLOY=$(printf 'b%.0s' 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 \
  21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40)
DIGEST=sha256:$(printf 'c%.0s' 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 \
  21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40 41 42 43 44 45 46 \
  47 48 49 50 51 52 53 54 55 56 57 58 59 60 61 62 63 64)
REF=cofbsatfrdysyphajsky
LOADID=11111111-2222-4333-8444-555555555555
printf '%s' "$FX_PASS" > "$ST_STATE/fx-pass"
export SC_DEPLOY=$DEPLOY SC_DIGEST=$DIGEST SC_LOADID=$LOADID SC_REF=$REF
export SC_SECRETS="$SECRETS" SC_SMOKE="$FX_SMOKE"

# ---- the stub tree in place of infra/scripts --------------------------------

T=$ST_SCRATCH/scripts
mkdir -p "$T/load-check"
cat > "$T/load-check/common.sh" <<'EOF'
K6_IMAGE="grafana/k6:2.4.0@sha256:d41bb79cd8de5a7ad619b53570e3712633e8bff0937010a5c6c57a4747e7a276"
EOF
cat > "$T/load-check/staging-journey.json" <<EOF
{"base":"https://staging.openvaa.org","requests":[
 {"method":"GET","url":"https://staging.openvaa.org/","kind":"page"},
 {"method":"GET","url":"https://$REF.supabase.co/storage/v1/render/image/public/public-assets/p/a.jpg?width=100&height=100&resize=cover","kind":"data"},
 {"method":"GET","url":"https://$REF.supabase.co/storage/v1/render/image/public/public-assets/p/b.jpg?width=100&height=100&resize=cover","kind":"data"}]}
EOF
: > "$T/check-seed.sql"
# A repository script: logs its call, refuses a secret in its arguments.
repo_script() {
  {
    echo '#!/bin/bash'
    echo "printf '%s\n' \"$1 \$*\" >> \"\$ST_CALLS\""
    printf '%s\n' "$2"
  } > "$3"
  chmod 700 "$3"
}
repo_script running-image-digest.sh 'echo "running_task_definition=arn:aws:ecs:td/app:7"; echo "running_image_digest=$SC_DIGEST"' \
  "$T/running-image-digest.sh"
repo_script load-check.sh '
[ "$SUPABASE_PUBLISHABLE_KEY" = "$(cat "$ST_STATE/fx-pub")" ] || { echo "no key in the environment"; exit 2; }
echo "k6_exit=0"
echo "bytes_received_per_journey=1200000"
echo "storage_bytes_per_journey=170000"' "$T/load-check.sh"
repo_script candidate-load-check.sh '
[ "$LOAD_CANDIDATE_PASSWORD" = "$(cat "$ST_STATE/fx-pass")" ] || { echo "no password in the environment"; exit 2; }
[ -n "$SUPABASE_PUBLISHABLE_KEY" ] || exit 2
f=${STUB_FIGURE:-50}
echo "k6_exit=0"
echo "step=1 rate_per_min=5 signed_in_sessions=26 signin_p95_ms=410 save_p95_ms=80 page_p95_ms=120 signin_success=1.0000 error_rate=0.0000 save_changed=0 dropped=0 met=yes"
echo "step=2 rate_per_min=50 signed_in_sessions=251 signin_p95_ms=900 save_p95_ms=95 page_p95_ms=150 signin_success=1.0000 error_rate=0.0000 save_changed=0 dropped=0 met=yes"
echo "figure_sessions_per_minute=$f"
echo "figure_step=2"
echo "figure_meets_assumed_peak=yes"
echo "assumed_candidates=5000"' "$T/load-check/candidate-load-check.sh"
printf '%s' "$FX_PUB" > "$ST_STATE/fx-pub"

# ---- stubs ------------------------------------------------------------------

st_stub aws '
case "$1 $2" in
  "sts get-caller-identity") echo 471112560111 ;;
  "ecs describe-services")
    case "$*" in
      *rolloutState*) echo COMPLETED ;;
      *taskDefinition]*) printf "1\t1\tarn:aws:ecs:td/app:7\n" ;;
      *) printf "1\t1\n" ;;
    esac ;;
  "ecs describe-task-definition") printf "512\t1024\t00000000-0000-0000-0000-000000000001\n" ;;
  "ecs wait") ;;
  "cloudwatch get-metric-statistics") echo "{\"Datapoints\":[{\"Maximum\":41.5,\"Average\":30.1},{\"Maximum\":55,\"Average\":40}]}" ;;
  "logs start-query") echo q-1 ;;
  "logs get-query-results")
    echo "{\"status\":\"Complete\",\"results\":[[{\"field\":\"n\",\"value\":\"3\"},{\"field\":\"m\",\"value\":\"Contestant sign-in failed: Request rate limit reached\"}]]}" ;;
  *) echo "aws stub: unknown $*" >&2; exit 97 ;;
esac'

st_stub terraform '
dir=.
case $1 in -chdir=*) dir=${1#-chdir=}; shift ;; esac
sub=$1
case $sub in
  version) echo "Terraform v1.17.2" ;;
  init) case " $* " in *" -lockfile=readonly "*) ;; *) exit 96 ;; esac ;;
  output) echo "{\"cluster_name\":{\"value\":\"openvaa-staging\"},\"service_name\":{\"value\":\"openvaa-staging-frontend\"},\"log_group_name\":{\"value\":\"/ecs/openvaa-staging\"},\"distribution_id\":{\"value\":\"E123\"}}" ;;
  plan)
    out=
    for a in "$@"; do case $a in -out=*) out=${a#-out=} ;; esac; done
    echo "Plan: 1 to add, 1 to change, 1 to destroy."
    if [ -n "$out" ]; then
      echo plan > "$out"
      case " $* " in *" -detailed-exitcode "*) exit 2 ;; esac
    fi
    exit 0 ;;
  show)
    extra=
    [ "${STUB_PLAN_EXTRA:-}" = yes ] && extra=",{\"address\":\"module.frontend.aws_appautoscaling_target.app\",\"change\":{\"actions\":[\"update\"]}}"
    echo "{\"resource_changes\":[{\"address\":\"module.frontend.aws_ecs_task_definition.app\",\"change\":{\"actions\":[\"delete\",\"create\"]}},{\"address\":\"module.frontend.aws_ecs_service.app\",\"change\":{\"actions\":[\"update\"]}},{\"address\":\"module.frontend.aws_lb.app\",\"change\":{\"actions\":[\"no-op\"]}}$extra]}" ;;
  apply) ;;
  *) exit 97 ;;
esac'

# curl: the health read, the render and object reads, the Management API and
# Storage. The headers it is sent on standard input are kept for the checks.
st_stub curl '
out=/dev/null dump= wfmt= url= method=GET stdin=no
while [ $# -gt 0 ]; do
  case $1 in
    -o) out=$2; shift 2 ;;
    -D) dump=$2; shift 2 ;;
    -w) wfmt=$2; shift 2 ;;
    -X) method=$2; shift 2 ;;
    -H) [ "$2" = @- ] && stdin=yes; shift 2 ;;
    -m | -F | --form-string) shift 2 ;;
    http*) url=$1; shift ;;
    *) shift ;;
  esac
done
[ "$stdin" = yes ] && cat >> "$ST_STATE/curl-stdin"
code=200 body= hdr="cache-control: max-age=3600"
case $url in
  */api/health) body="{\"build\":\"$SC_DEPLOY\"}" ;;
  https://api.supabase.com/v1/projects/*/config/auth)
    if [ "${STUB_NO_OTP:-}" = yes ]; then body="{\"rate_limit_token_refresh\":150}"
    else body="{\"rate_limit_otp\":30,\"rate_limit_verify\":30,\"rate_limit_token_refresh\":150,\"site_url\":\"x\"}"; fi ;;
  https://api.supabase.com/v1/projects/*/billing/addons) body="{\"selected_addons\":[{\"type\":\"compute_instance\",\"variant\":{\"identifier\":\"ci_micro\"}}]}" ;;
  https://api.supabase.com/v1/projects/*/postgrest) body="{\"db_pool\":null,\"max_rows\":1000}" ;;
  https://api.supabase.com/v1/projects/*/config/database/pooler) body="[{\"database_type\":\"PRIMARY\",\"db_host\":\"aws-0-eu-north-1.pooler.supabase.com\",\"pool_mode\":\"transaction\",\"default_pool_size\":20,\"max_client_conn\":200}]" ;;
  https://api.supabase.com/v1/projects/*) body="{\"subscription_tier\":\"pro\"}" ;;
  */storage/v1/object/public-assets/207-probe/*)
    echo "$method $url" >> "$ST_STATE/storage-calls"
    [ "$method" = DELETE ] && touch "$ST_STATE/probe-deleted" ;;
  */storage/v1/object/public/public-assets/207-probe/*)
    if [ -f "$ST_STATE/probe-deleted" ]; then code=400; else hdr="cache-control: max-age=31536000, immutable"; fi ;;
  */storage/v1/render/image/public/*) hdr="cache-control: max-age=31536000, immutable
cf-cache-status: HIT" ;;
  https://staging.openvaa.org/en/) body="<html>Kokeiluvaali FI Provval SV</html>" ;;
  https://staging.openvaa.org/) body="<html data-project-id=\"$SC_LOADID\">defaultLocale:\"fi\" defaultLocale:\"sv\" defaultLocale:\"en\"</html>" ;;
esac
[ -n "$body" ] && [ "$out" != /dev/null ] && printf "%s" "$body" > "$out"
[ -n "$dump" ] && printf "HTTP/2 %s\r\n%s\r\n" "$code" "$hdr" > "$dump"
case $wfmt in
  "%{http_code}") printf "%s" "$code" ;;
  "") ;;
  *) printf "%s 3400 image/jpeg" "$code" ;;
esac
exit 0'

st_stub docker '
case $1 in
  pull) echo "pulled" ;;
  stats) echo "k6-run 85.00% 1MB / 2MB" ;;
esac'

# gh: the pending staging environment shows after STUB_PENDING_BEFORE polls
# and for STUB_PENDING_POLLS polls (always with STUB_NEVER_APPROVE=yes).
st_stub gh '
case "$*" in
  "api repos/{owner}/{repo}/actions/runs/4242/pending_deployments "*)
    n=$(cat "$ST_STATE/pending-n" 2> /dev/null || echo 0); n=$((n + 1)); echo $n > "$ST_STATE/pending-n"
    b=${STUB_PENDING_BEFORE:-1}; p=${STUB_PENDING_POLLS:-2}
    if [ "${STUB_NEVER_APPROVE:-}" = yes ] || { [ "$n" -gt "$b" ] && [ "$n" -le $((b + p)) ]; }; then echo 77; fi ;;
  *"run view 4242 --json status"*) echo in_progress ;;
  *"run list"*"--branch deploy/staging"*) echo "4242 $SC_DEPLOY" ;;
  *"run list"*) echo 0 ;;
  *"run watch"*) echo "completed" ;;
  *) exit 97 ;;
esac'

st_stub git '
case "$*" in
  *"rev-parse HEAD"*) echo "$SC_DEPLOY" ;;
  *"push origin"*) echo "pushed" ;;
  *"check-ignore"*) [ "${STUB_IGNORED:-}" = yes ] ;;
  *"rev-parse --show-toplevel"*) echo "$SITTING_ROOT" ;;
  *) exit 97 ;;
esac'

# psql: an in-memory default_locale and the scenario counts.
st_stub psql '
sql= file=
while [ $# -gt 0 ]; do
  case $1 in
    -c) sql=$2; shift 2 ;;
    -f) file=$2; shift 2 ;;
    -v) shift 2 ;;
    *) shift ;;
  esac
done
[ "$PGPASSWORD" = "$(cat "$ST_STATE/fx-pg" 2> /dev/null)" ] || { echo "no PGPASSWORD" >&2; exit 2; }
[ -n "$file" ] && exit 0
printf "%s@%s:%s/%s sslmode=%s\n" "${PGUSER:-}" "${PGHOST:-}" "${PGPORT:-}" "${PGDATABASE:-}" "${PGSSLMODE:-}" >> "$ST_STATE/pg-conn"
loc=$(cat "$ST_STATE/locale" 2> /dev/null || echo en)
case $sql in
  "select 1") echo 1 ;;
  "select md5"*)
    if [ -f "$ST_STATE/md5-read" ]; then echo "${STUB_MD5_AFTER:-0123abcd}"; else touch "$ST_STATE/md5-read"; echo 0123abcd; fi ;;
  "select count(*) from auth.users"*) echo "${STUB_USERS_LEFT:-0}" ;;
  "select count(*) from public.candidates"*) echo "${STUB_CANDS_LEFT:-0}" ;;
  "select count(*) from public.projects"*) echo "${STUB_PROJECT_LEFT:-0}" ;;
  "select count(*) from public.elections"*) echo 0 ;;
  "select default_locale"*) echo "$loc" ;;
  "update public.projects set default_locale = "*)
    echo "$sql" | sed -n "s/.*default_locale = .\([a-z]*\).*/\1/p" > "$ST_STATE/locale" ;;
  "insert into public.elections"* | "delete from public.elections"*) ;;
  *) echo "psql stub: unknown $sql" >&2; exit 97 ;;
esac'
printf '%s' "$FX_PG" > "$ST_STATE/fx-pg"

# yarn: dev-seed load-accounts, the seed and its teardown, the deployed smoke.
st_stub yarn '
case "$*" in
  "workspace @openvaa/dev-seed load-accounts "*)
    [ -z "${SUPABASE_LEGACY_ANON_KEY:-}" ] || { echo "an unlisted name of the secrets file was exported"; exit 2; }
    [ -n "$SUPABASE_SECRET_KEY" ] && [ "$SUPABASE_URL" = "https://$SC_REF.supabase.co" ] || { echo "no staging env"; exit 2; }
    case " $* " in *" --allow-remote --confirm-ref $SC_REF "*) ;; *) echo "no confirm-ref"; exit 2 ;; esac
    sub=$4
    case $sub in
      ensure-project) echo "project_ensured=$SC_LOADID" ;;
      create)
        [ "$LOAD_CANDIDATE_PASSWORD" = "$(cat "$ST_STATE/fx-pass")" ] || { echo "no password"; exit 2; }
        set -- "$@"; n= o=
        while [ $# -gt 0 ]; do case $1 in --count) n=$2; shift 2 ;; --out) o=$2; shift 2 ;; *) shift ;; esac; done
        [ ! -e "$o" ] || exit 2
        echo "{\"accounts\":[]}" > "$o"
        echo "accounts_created=$n"; echo "out=$o" ;;
      teardown) echo "accounts_removed=${STUB_REMOVED:-5000}" ;;
      drop-project) echo "settings_dropped=1"; echo "project_dropped=1" ;;
      verify-clean) echo "clean_users=0"; echo "clean_candidates=0"; echo "clean_project=0" ;;
      *) exit 97 ;;
    esac ;;
  "db:seed --template load"* | "db:seed:teardown --prefix load_ "*) echo "done" ;;
  "test:e2e:deployed"*)
    [ -z "${SUPABASE_SECRET_KEY:-}" ] && [ -z "${PGPASSWORD:-}" ] && [ -z "${SUPABASE_ACCESS_TOKEN:-}" ] \
      || { echo "a refused variable reached the smoke run"; exit 1; }
    o=
    while [ $# -gt 0 ]; do case $1 in --output) o=$2; shift 2 ;; *) shift ;; esac; done
    case "$*" in *) mkdir -p "$o/voter"; echo zip > "$o/voter/trace.zip" ;; esac
    echo "1 passed" ;;
  *) echo "yarn stub: unknown $*" >&2; exit 97 ;;
esac'

st_stub node '
case "$1" in
  */journey-from-trace.mjs)
    cat > /dev/null
    echo "{\"requests\":[{\"url\":\"https://$SC_REF.supabase.co/storage/v1/render/image/public/public-assets/x.jpg?width=100\"}]}"
    echo "journey_requests=1" >&2 ;;
  *) exit 97 ;;
esac'

st_stub openssl '
case "$1" in
  rand) cat "$ST_STATE/fx-pass"; echo ;;
  *) exit 1 ;;
esac'

st_stub uuidgen '
n=$(cat "$ST_STATE/uuid-n" 2> /dev/null || echo 0); n=$((n + 1)); echo $n > "$ST_STATE/uuid-n"
printf "AAAAAAAA-BBBB-4CCC-8DDD-%012d\n" "$n"'

st_stub unzip '
d=
while [ $# -gt 0 ]; do case $1 in -d) d=$2; shift 2 ;; *) shift ;; esac; done
mkdir -p "$d/resources"; echo "{}" > "$d/1-trace.network"'

# security: the keychain item of the smoke contestant, present with STUB_KEYCHAIN=yes.
st_stub security '
[ "${STUB_KEYCHAIN:-}" = yes ] || { echo "The specified item could not be found in the keychain." >&2; exit 44; }
case " $* " in
  *" -w "*) printf "%s\n" "$SC_SMOKE" ;;
  *) printf "keychain: \"login\"\nattributes:\n    \"acct\"<blob>=\"smoke@example.org\"\n    \"svce\"<blob>=\"openvaa-staging-smoke-contestant\"\n" ;;
esac'

st_require aws terraform curl docker gh git psql yarn node openssl uuidgen unzip security

# ---- helpers ----------------------------------------------------------------

export SITTING_ROOT
SITTING_ROOT=$ST_REPO
export SITTING_SCRIPTS=$T SITTING_NO_WAIT=1
REC_DIR=$ST_SCRATCH/records
mkdir -p "$REC_DIR"

secrets_env() {
  export SUPABASE_URL="https://$REF.supabase.co"
  export SUPABASE_SECRET_KEY=$FX_SECRET SUPABASE_PUBLISHABLE_KEY=$FX_PUB
  export SUPABASE_ACCESS_TOKEN=$FX_TOKEN PGHOST=db.example PGUSER=postgres PGPASSWORD=$FX_PG
  export SMOKE_CONTESTANT_EMAIL=smoke@example.org SMOKE_CONTESTANT_PASSWORD=$FX_SMOKE
}
fresh_state() {
  rm -f "$ST_STATE/locale" "$ST_STATE/md5-read" "$ST_STATE/probe-deleted" "$ST_STATE/storage-calls" \
    "$ST_STATE/curl-stdin" "$ST_STATE/pending-n" "$ST_STATE/pg-conn"
  unset STUB_FIGURE STUB_PLAN_EXTRA STUB_USERS_LEFT STUB_CANDS_LEFT STUB_PROJECT_LEFT STUB_REMOVED STUB_MD5_AFTER \
    STUB_NO_OTP STUB_NEVER_APPROVE STUB_PENDING_BEFORE STUB_PENDING_POLLS STUB_IGNORED STUB_KEYCHAIN
  export SITTING_ROOT=$ST_REPO
  secrets_env
}
# Unattended: no secret in the environment, and no terminal (opening one would fail).
unattended_env() {
  unset SUPABASE_URL SUPABASE_SECRET_KEY SUPABASE_PUBLISHABLE_KEY SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD \
    PGHOST PGPORT PGUSER PGDATABASE PGPASSWORD PGSSLMODE PGSSLROOTCERT SMOKE_CONTESTANT_EMAIL \
    SMOKE_CONTESTANT_PASSWORD SUPABASE_LEGACY_ANON_KEY
  export SITTING_TTY=$ST_SCRATCH/no-such-terminal
}
SF=$ST_SCRATCH/secrets/staging-sitting.env
# The fixture secrets file, mode 600, without the names given.
secrets_file() {
  local n
  mkdir -p "$(dirname "$SF")"
  {
    echo "# staging sitting fixture"
    printf 'SUPABASE_ACCESS_TOKEN=%s\n' "$FX_TOKEN"
    printf 'SUPABASE_SECRET_KEY=%s\n' "$FX_SECRET"
    printf 'SUPABASE_PUBLISHABLE_KEY=%s\n' "$FX_PUB"
    printf 'SUPABASE_DB_PASSWORD=%s\n' "$FX_PG"
    printf 'SUPABASE_LEGACY_ANON_KEY=%s\n' "$FX_LEGACY"
    printf 'SMOKE_CONTESTANT_EMAIL=%s\n' smoke@example.org
    printf 'SMOKE_CONTESTANT_PASSWORD=%s\n' "$FX_SMOKE"
  } > "$SF"
  for n in "$@"; do
    grep -v "^$n=" "$SF" > "$SF.tmp"
    cat "$SF.tmp" > "$SF"
    rm -f "$SF.tmp"
  done
  chmod 600 "$SF"
}
PEAK_FLAGS="--candidates 5000 --first-hour-share 0.20 --peak-factor 3"
REC=
rec_new() { REC=$REC_DIR/$1.txt; rm -rf "$REC" "$REC.d"; }
rec_has() { st_check "record holds '$1'" grep -qxF -- "$1" "$REC"; }
rec_has_re() { st_check "record matches /$1/" grep -qE -- "$1" "$REC"; }
rec_not() {
  if grep -qE -- "$1" "$REC" 2> /dev/null; then st_bad "record holds no /$1/"; else st_ok "record holds no /$1/"; fi
}
rec_no_secret() {
  local v found=0
  for v in $SECRETS; do grep -qF -- "$v" "$REC" 2> /dev/null && found=$((found + 1)); done
  st_check "the record holds no fixture secret (0 found)" test "$found" = 0
}
# A record of a session stopped before STEP, with its session directory.
rec_prepared() {
  local copy=$1
  rec_new "$2"
  mkdir -m 700 "$REC.d"
  echo '{"accounts":[]}' > "$REC.d/accounts.json"
  cat "$ST_STATE/fx-pass" > "$REC.d/password"
  {
    echo "COPY=$copy"
    echo "FIRST_SIGN_IN=off"
    echo "PEAK_PER_MINUTE=50"
    echo "DEPLOY_COMMIT=$DEPLOY"
    echo "CLUSTER=openvaa-staging"
    echo "SERVICE=openvaa-staging-frontend"
    echo "LOG_GROUP=/ecs/openvaa-staging"
    if [ "$copy" = override ]; then echo "LOAD_PROJECT_ID=$LOADID"; else echo "LOAD_PROJECT_ID=none-served-project"; fi
    echo "SERVED_SETTINGS_MD5=0123abcd"
    echo "ACCOUNTS_CREATED=5000"
    echo "OVERRIDE_DIGEST=$DIGEST"
    echo "FIGURE_SESSIONS_PER_MINUTE=50"
    echo "BOUND=none"
  } > "$REC"
}
run() { st_run "$1" "$SESSION" "${@:2}"; }

# ---- scenarios --------------------------------------------------------------

st_scenario override-path-to-load06-no
fresh_state
rec_new override
st_tty y y 15 y y y none y y y
run override --record "$REC" --copy override --deploy-commit "$DEPLOY" --load-project-id "$LOADID"
st_assert_status 0
rec_has "PEAK_PER_MINUTE=50"
rec_has "PEAK_CONFIRMED=yes"
rec_has "ACCOUNT_OK=yes"
rec_has "K6_DIGEST_OK=yes"
rec_has "NO_RUN_ACTIVE=yes"
rec_has "SERVED_BUILD=$DEPLOY"
rec_has "ROLLOUT=COMPLETED"
rec_has "AUTH_BUDGET_PER_MINUTE=6"
rec_has "AUTH_BUDGET_WARNING=every-step-after-the-first-is-above-the-budget"
rec_has "POSTGREST_DB_POOL=15 source=operator"
rec_has "SUPABASE_PLAN=pro source=api"
rec_has "CDN_STATUS_P2=HIT:2"
rec_has "CACHE_CONTROL_NEW_UPLOAD=max-age=31536000, immutable"
rec_has "PROBE_REMOVED=1"
rec_has "JOURNEY_OBJECT_URLS=0"
rec_has "bytes_received_per_journey=1200000"
rec_has "BASELINE_188_18=30277970"
rec_has "ACCOUNTS_CREATED=5000"
rec_has "override_change=delete-create module.frontend.aws_ecs_task_definition.app"
rec_has "OVERRIDE_PROJECT_SERVED=yes"
rec_has "FIGURE_SESSIONS_PER_MINUTE=50"
rec_has_re "^signin_failed_step1_count=3 "
rec_has_re "^ecs_step2_CPUUtilization=max=55 "
rec_has "BOUND=none"
rec_has "RESTORE_PLAN=No changes"
rec_has "SMOKE_EXIT=0"
rec_has "LOAD_USERS_LEFT=0"
rec_has "LOAD_CANDIDATES_LEFT=0"
rec_has "LOAD_PROJECT_LEFT=0"
rec_has "ACCOUNTS_BALANCE_OK=yes"
rec_has "CHECK_SEED_EXIT=0"
rec_has "SESSION_DIR_REMOVED=yes"
rec_has "WALK_START_DEFAULT_LOCALE=en"
rec_has "WALK_END_DEFAULT_LOCALE=en"
rec_has "WALK_ELECTION_LEFT=0"
rec_has "PEAK_MET=yes figure=50 peak=50"
rec_has "LOAD06_NEEDED=no BOUND=none"
rec_has "SESSION_COMPLETE=yes at=$(sed -n 's/^SESSION_COMPLETE=yes at=//p' "$REC")"
st_assert_called "git -C .* push origin $DEPLOY:refs/heads/deploy/staging"
st_assert_called "environment_overrides=\{PUBLIC_PROJECT_ID=\"$LOADID\""
st_assert_called "candidate-load-check.sh .*--steps 5,10,25,50,75 --max-rate 75"
st_assert_called "load-check.sh .*--no-relay"
st_assert_called "load-accounts ensure-project --project-id $LOADID --allow-remote --confirm-ref $REF"
st_assert_called "load-accounts create .*--count 1 --offset 0"
st_assert_called "load-accounts drop-project"
st_check "the probe object was deleted" grep -q "^DELETE .*207-probe/" "$ST_STATE/storage-calls"
st_check "the record file lies outside the repository" test "${REC#"$ST_REPO"/}" = "$REC"
st_check "the session directory is gone" test ! -e "$REC.d"
st_check "the keys reached curl on standard input" grep -qF "apikey: $FX_SECRET" "$ST_STATE/curl-stdin"
st_assert_not_called "$FX_SECRET"
st_assert_no_secret $SECRETS
rec_no_secret
st_assert_scratch_gone

st_scenario served-path-skips-steps-6-and-8
fresh_state
rec_new served
st_tty y y 15 y y none y y
run served --record "$REC" --copy served --deploy-commit "$DEPLOY"
st_assert_status 0
rec_has "STEP6=skipped copy=served"
rec_has "STEP8=skipped copy=served"
rec_has "SERVED_SETTINGS_MD5=0123abcd"
rec_has "SERVED_SETTINGS_UNCHANGED=yes"
rec_has "LOAD_PROJECT_ID=none-served-project"
rec_not "^LOAD_PROJECT_LEFT="
rec_has "LOAD06_NEEDED=no BOUND=none"
st_assert_called "db:seed --template load-served --allow-remote --project-id 00000000-0000-0000-0000-000000000001"
st_assert_called "load-accounts create .*--served-project"
st_assert_not_called "terraform -chdir=[^ ]* plan"
st_assert_not_called "running-image-digest"
st_assert_not_called "ensure-project|drop-project"
rec_no_secret

st_scenario below-the-peak-needs-load06
fresh_state
export STUB_FIGURE=25
rec_new below
st_tty y y 15 y y y auth y y y
run below --record "$REC" --copy override --deploy-commit "$DEPLOY" --load-project-id "$LOADID"
st_assert_status 0
rec_has "PEAK_MET=no figure=25 peak=50"
rec_has "LOAD06_NEEDED=yes BOUND=auth"
rec_has "LOAD06_ROUTE=gaps-round-and-session-2"
st_assert_out "/gsd-plan-phase 207 --gaps"

st_scenario generator-bound-routes-to-a-rerun
fresh_state
rec_prepared override generator
sed -i.bak 's/^FIGURE_SESSIONS_PER_MINUTE=50$/FIGURE_SESSIONS_PER_MINUTE=10/; s/^BOUND=none$/BOUND=generator/' "$REC"
st_tty
run generator --record "$REC" --copy override --from 11
st_assert_status 0
rec_has "LOAD06_NEEDED=yes BOUND=generator"
rec_has "LOAD06_ROUTE=rerun-with-more-generators-or-a-lower-rate-per-generator"

st_scenario resume-from-7
fresh_state
rec_prepared override from7
st_tty none y y y
run from7 --record "$REC" --copy override --from 7
st_assert_status 0
rec_has "resumed_from=7 at=$(sed -n 's/^resumed_from=7 at=//p' "$REC")"
rec_has "LOAD06_NEEDED=no BOUND=none"
st_assert_not_called "push origin"
st_assert_not_called "sts get-caller-identity"
st_assert_not_called "ensure-project"
st_assert_not_called "environment_overrides"
st_assert_called "candidate-load-check.sh"
rec_no_secret

st_scenario record-inside-the-repository-is-refused
fresh_state
REC=$ST_REPO/207-session-1-selftest-record.txt
st_tty y
run inside --record "$REC" --copy override --deploy-commit "$DEPLOY"
st_assert_status 2
st_assert_out "must lie outside the repository"
st_check "no record was written in the repository" test ! -e "$REC"
st_assert_not_called "."

st_scenario plan-with-another-change-stops-step-6
fresh_state
rec_prepared override plan6
export STUB_PLAN_EXTRA=yes
st_tty y
run plan6 --record "$REC" --copy override --from 6
st_assert_status 3
rec_has "GATE_FAIL step=6 reason=plan-changes-more-than-the-task-definition"
rec_has "override_change=update module.frontend.aws_appautoscaling_target.app"
st_assert_not_called "terraform -chdir=[^ ]* apply"

st_scenario step-5-refuses-a-non-staging-supabase-url
fresh_state
rec_prepared override nonstaging
export SUPABASE_URL=https://abcdefghijklmnopqrst.supabase.co
st_tty y
run nonstaging --record "$REC" --copy override --from 5
st_assert_status 3
rec_has "GATE_FAIL step=5 reason=not-staging"
st_assert_not_called "^yarn "

for left in USERS:load-users-left CANDS:load-candidates-left PROJECT:load-project-left; do
  st_scenario "step-9-stops-on-${left#*:}"
  fresh_state
  rec_prepared override "left-${left%%:*}"
  export "STUB_${left%%:*}_LEFT=1"
  st_tty y y
  run "left-${left%%:*}" --record "$REC" --copy override --from 9
  st_assert_status 3
  rec_has "GATE_FAIL step=9 reason=${left#*:}"
  st_assert_not_called "check-seed"
done

st_scenario step-9-stops-when-fewer-accounts-were-removed-than-created
fresh_state
rec_prepared override balance
export STUB_REMOVED=10
st_tty y
run balance --record "$REC" --copy override --from 9
st_assert_status 3
rec_has "ACCOUNTS_BALANCE_OK=no created=5000 removed=10"
rec_has "GATE_FAIL step=9 reason=accounts-removed-below-created"

st_scenario served-path-stops-when-the-settings-checksum-differs
fresh_state
rec_prepared served checksum
touch "$ST_STATE/md5-read"
export STUB_MD5_AFTER=ffff0000
st_tty y
run checksum --record "$REC" --copy served --from 9
st_assert_status 3
rec_has "SERVED_SETTINGS_MD5_AFTER=ffff0000"
rec_has "GATE_FAIL step=9 reason=served-settings-changed"

st_scenario declined-write-stops-before-the-push
fresh_state
rec_new declined
st_tty y n
run declined --record "$REC" --copy override --deploy-commit "$DEPLOY"
st_assert_status 3
rec_has "GATE_FAIL step=1 reason=operator-declined"
st_assert_not_called "push origin"

# ---- unattended (--secrets-file) ----------------------------------------------

st_scenario unattended-override-path-runs-to-the-end
fresh_state
unattended_env
secrets_file
rec_new unattended
run unattended --record "$REC" --copy override --deploy-commit "$DEPLOY" --load-project-id "$LOADID" \
  $PEAK_FLAGS --secrets-file "$SF"
st_assert_status 0
rec_has "UNATTENDED=yes secrets_from_file=6 secrets_derived=SUPABASE_URL,PGPASSWORD,PGHOST,PGUSER,PGPORT,PGDATABASE,PGSSLMODE"
rec_has "PEAK_CONFIRMED=yes"
for n in 0 1 3 5 6 8 9 10; do rec_has "step${n}_confirmed=y unattended=yes"; done
rec_has "pg_preflight_exit=0"
rec_has "AWAITING_STAGING_APPROVAL run=4242 environment_id=77"
st_check "the approval line is printed once" test "$(grep -c '^AWAITING_STAGING_APPROVAL run=4242 environment_id=77$' "$ST_OUT")" = 1
rec_has_re "^STAGING_APPROVAL_PASSED=yes polls=4$"
rec_has "SERVED_BUILD=$DEPLOY"
rec_has "POSTGREST_DB_POOL=unknown source=api-unset"
rec_has "AUTH_BUDGET_PER_MINUTE=6"
rec_has "PROBE_REMOVED=1"
rec_has "OVERRIDE_PROJECT_SERVED=yes"
rec_has "BOUND=unnamed"
rec_has "RESTORE_PLAN=No changes"
rec_has "SMOKE_EXIT=0"
rec_has "LOAD_USERS_LEFT=0"
rec_has "ACCOUNTS_BALANCE_OK=yes"
rec_has "CHECK_SEED_EXIT=0"
rec_has "WALK_END_DEFAULT_LOCALE=en"
rec_has "PEAK_MET=yes figure=50 peak=50"
rec_has "LOAD06_NEEDED=no BOUND=unnamed"
rec_not "^UNATTENDED_QUESTION="
st_assert_out "Step 1: y (unattended)"
st_assert_not_out "Type y to"
st_check "psql used the session pooler derived from the Management API" \
  grep -qxF "postgres.$REF@aws-0-eu-north-1.pooler.supabase.com:5432/postgres sslmode=verify-full" "$ST_STATE/pg-conn"
st_check "the token reached curl on standard input" grep -qF "Authorization: Bearer $FX_TOKEN" "$ST_STATE/curl-stdin"
st_assert_called "gh api repos/\{owner\}/\{repo\}/actions/runs/4242/pending_deployments"
st_assert_called "gh run watch 4242 --exit-status"
st_assert_not_called "^gh .*(-X POST|--method POST|state=approved)"
st_assert_not_called "security "
st_assert_no_secret $SECRETS
rec_no_secret
st_assert_scratch_gone

st_scenario unattended-without-the-peak-flags-stops-at-step-0
fresh_state
unattended_env
secrets_file
rec_new nopeak
run nopeak --record "$REC" --copy override --deploy-commit "$DEPLOY" --candidates 5000 --secrets-file "$SF"
st_assert_status 3
rec_has "PEAK_CONFIRMED=no unattended=yes"
rec_has "GATE_FAIL step=0 reason=peak-flags-not-on-the-command-line"
st_assert_not_called "sts get-caller-identity"
st_assert_not_called "push origin"

st_scenario unattended-secrets-file-readable-by-others-is-refused
fresh_state
unattended_env
secrets_file
chmod 644 "$SF"
rec_new mode
run mode --record "$REC" --copy override --deploy-commit "$DEPLOY" $PEAK_FLAGS --secrets-file "$SF"
st_assert_status 2
st_assert_out "mode 600 or 400"
st_check "nothing ran" test ! -s "$ST_CALLS"
st_check "no record was written" test ! -e "$REC"

st_scenario unattended-secrets-file-inside-the-tree-is-refused
fresh_state
unattended_env
FAKE=$ST_SCRATCH/fake-repo
mkdir -p "$FAKE/infra/envs/staging/supabase" "$FAKE/secrets"
echo "project_ref = \"$REF\"" > "$FAKE/infra/envs/staging/supabase/terraform.tfvars"
SF_SAVED=$SF
SF=$FAKE/secrets/staging-sitting.env
secrets_file
export SITTING_ROOT=$FAKE
rec_new intree
run intree --record "$REC" --copy override --deploy-commit "$DEPLOY" $PEAK_FLAGS --secrets-file "$SF"
st_assert_status 2
st_assert_out "inside the working tree and not ignored"
st_assert_not_called "^(aws|terraform|curl|docker|psql|yarn) "
st_check "no record was written" test ! -e "$REC"

st_scenario unattended-secrets-file-inside-the-tree-but-ignored-is-read
export STUB_IGNORED=yes
run intreeignored --secrets-check --secrets-file "$SF" --copy override
st_assert_status 0
st_assert_out "SECRETS_MISSING=none"
st_assert_called "^git -C .*/fake-repo check-ignore -q .*/fake-repo/secrets/staging-sitting.env$"
SF=$SF_SAVED

st_scenario unattended-missing-names-are-named-before-step-0
fresh_state
unattended_env
secrets_file SUPABASE_PUBLISHABLE_KEY SMOKE_CONTESTANT_EMAIL SMOKE_CONTESTANT_PASSWORD
rec_new missing
run missing --record "$REC" --copy override --deploy-commit "$DEPLOY" $PEAK_FLAGS --secrets-file "$SF"
st_assert_status 2
st_assert_out "SECRETS_MISSING=SUPABASE_PUBLISHABLE_KEY,SMOKE_CONTESTANT_EMAIL,SMOKE_CONTESTANT_PASSWORD"
st_check "no record was written" test ! -e "$REC"
st_assert_called "security find-generic-password -s openvaa-staging-smoke-contestant -w"
st_assert_not_called "^(aws|terraform|docker|psql|yarn) "
st_assert_not_called "push origin"
st_assert_no_secret $SECRETS

st_scenario secrets-check-derives-the-smoke-contestant-from-the-keychain
fresh_state
unattended_env
secrets_file SMOKE_CONTESTANT_EMAIL SMOKE_CONTESTANT_PASSWORD
export STUB_KEYCHAIN=yes
run check --secrets-check --secrets-file "$SF" --copy override
st_assert_status 0
st_assert_out "SECRETS_FROM_FILE=4"
st_assert_out "SECRETS_DERIVED=SUPABASE_URL,PGPASSWORD,PGHOST,PGUSER,PGPORT,PGDATABASE,PGSSLMODE,SMOKE_CONTESTANT_PASSWORD,SMOKE_CONTESTANT_EMAIL"
st_assert_out "SECRETS_MISSING=none"
st_assert_not_called "^(aws|terraform|docker|psql|yarn|git) "
st_assert_no_secret $SECRETS

st_scenario unattended-question-stops-without-reading-an-answer
fresh_state
unattended_env
secrets_file
rec_prepared override question
export STUB_NO_OTP=yes
run question --record "$REC" --copy override --from 2 --secrets-file "$SF"
st_assert_status 3
rec_has_re "^UNATTENDED_QUESTION=Auths rate_limit_otp"
rec_has "GATE_FAIL step=2 reason=unattended-question"
rec_not "^AUTH_RATE_LIMIT_OTP="
st_assert_not_called "render/image|running-image-digest"
st_assert_not_out "no terminal"
rec_no_secret

st_scenario unattended-approval-wait-times-out
fresh_state
unattended_env
secrets_file
export STUB_NEVER_APPROVE=yes
rec_new approval
run approval --record "$REC" --copy override --deploy-commit "$DEPLOY" $PEAK_FLAGS --secrets-file "$SF" \
  --approval-timeout 45
st_assert_status 3
rec_has "AWAITING_STAGING_APPROVAL run=4242 environment_id=77"
st_check "the approval line is printed once" test "$(grep -c '^AWAITING_STAGING_APPROVAL ' "$ST_OUT")" = 1
st_check "three polls in 45 s" test "$(cat "$ST_STATE/pending-n")" = 3
rec_has "GATE_FAIL step=1 reason=staging-approval-timeout"
st_assert_not_called "run watch"
st_assert_not_called "^gh .*(-X POST|--method POST|state=approved)"

st_scenario unnamed-bound-routes-to-naming-it-then-bound-flag-decides
fresh_state
rec_prepared override bound
sed -i.bak 's/^FIGURE_SESSIONS_PER_MINUTE=50$/FIGURE_SESSIONS_PER_MINUTE=25/; s/^BOUND=none$/BOUND=unnamed/' "$REC"
st_tty
run bound --record "$REC" --copy override --from 11
st_assert_status 0
rec_has "LOAD06_NEEDED=yes BOUND=unnamed"
rec_has "LOAD06_ROUTE=name-the-bound-then-rerun-from-11-with-bound"
run bound2 --record "$REC" --copy override --from 11 --bound auth
st_assert_status 0
rec_has "bound_source=flag"
rec_has "LOAD06_NEEDED=yes BOUND=auth"
st_check "the last route is the gaps round" test "$(sed -n 's/^LOAD06_ROUTE=//p' "$REC" | tail -n 1)" = gaps-round-and-session-2

st_scenario bound-flag-without-from-11-is-refused
fresh_state
rec_new boundearly
st_tty y
run boundearly --record "$REC" --copy override --deploy-commit "$DEPLOY" --bound auth
st_assert_status 2
st_assert_out "--bound is given with --from 11"
st_check "nothing ran" test ! -s "$ST_CALLS"

st_end
