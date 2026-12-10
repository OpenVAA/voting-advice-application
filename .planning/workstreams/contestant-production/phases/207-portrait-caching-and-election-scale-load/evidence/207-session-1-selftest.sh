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
# The workstation's own TF_VAR_ names would blur which root saw which variable.
for v in $(env | sed -n 's/^\(TF_VAR_[A-Za-z0-9_]*\)=.*/\1/p'); do unset "$v"; done

# ---- fixture secrets and values, built at run time --------------------------

SB=sb
FX_SECRET="${SB}_secret_fixture0Privileged1Value2"
FX_PUB="${SB}_publishable_fixture3Public4Value5"
FX_TOKEN="${SB}p_fixture6Access7Token8"
FX_PASS="fixture9Candidate0Password1Value2"
FX_PG="fixture-pg-Password3Value4"
FX_SMOKE="fixture-smoke-Password5Value6"
FX_LEGACY="fixture-legacy-Anon7Value8"
FX_SMTP_USER="fixture-smtp-User9Value0"
FX_SMTP_PASS="fixture-smtp-Password1Value2"
FX_JWKS="fixture-jwks-Private3Value4"
FX_CALLBACK="fixture-callback-Secret5Value6"
JW=eyJ
FX_JWT="${JW}fixture7Bearer8Jwt9Value0"
SECRETS="$FX_SECRET $FX_PUB $FX_TOKEN $FX_PASS $FX_PG $FX_SMOKE $FX_LEGACY $FX_SMTP_USER $FX_SMTP_PASS $FX_JWKS $FX_CALLBACK $FX_JWT"
DEPLOY=$(printf 'b%.0s' 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 \
  21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40)
DIGEST=sha256:$(printf 'c%.0s' 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 \
  21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40 41 42 43 44 45 46 \
  47 48 49 50 51 52 53 54 55 56 57 58 59 60 61 62 63 64)
REF=cofbsatfrdysyphajsky
LOADID=11111111-2222-4333-8444-555555555555
printf '%s' "$FX_PASS" > "$ST_STATE/fx-pass"
printf '%s' "$FX_TOKEN" > "$ST_STATE/fx-token"
printf '%s' "$FX_SMTP_USER" > "$ST_STATE/fx-smtp-user"
printf '%s' "$FX_SMTP_PASS" > "$ST_STATE/fx-smtp-pass"
printf '%s' "$FX_JWKS" > "$ST_STATE/fx-jwks"
printf '%s' "$FX_CALLBACK" > "$ST_STATE/fx-callback"
printf '%s' "$FX_JWT" > "$ST_STATE/fx-jwt"
hex40() { printf "$1%.0s" 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 \
  31 32 33 34 35 36 37 38 39 40; }
TIP=$(hex40 d)
SNAP=$(hex40 a)
export SC_DEPLOY=$DEPLOY SC_DIGEST=$DIGEST SC_LOADID=$LOADID SC_REF=$REF
export SC_TIP=$TIP SC_SNAP=$SNAP SC_TREE=$(hex40 e) SC_TIPTREE=$(hex40 f)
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
echo "step=1 rate_per_min=5 signed_in_sessions=26 signin_p95_ms=410 save_p95_ms=80 page_p95_ms=120 signin_success=1.0000 signin_attempts=26 signin_refused=0 error_rate=0.0000 save_changed=0 journey_failed=0 dropped=0 met=yes"
echo "step=2 rate_per_min=50 signed_in_sessions=251 signin_p95_ms=900 save_p95_ms=95 page_p95_ms=150 signin_success=1.0000 signin_attempts=251 signin_refused=0 error_rate=0.0000 save_changed=0 journey_failed=0 dropped=0 met=yes"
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
  "ssm get-parameter")
    case " $* " in *" --with-decryption "*) ;; *) exit 254 ;; esac
    case " $* " in
      *" --name /openvaa/staging/frontend/IDENTITY_PROVIDER_DECRYPTION_JWKS "*) cat "$ST_STATE/fx-jwks"; echo ;;
      *" --name /openvaa/staging/frontend/IDENTITY_CALLBACK_SERVER_SECRET "*) cat "$ST_STATE/fx-callback"; echo ;;
      *) exit 254 ;;
    esac ;;
  "logs start-query") echo q-1 ;;
  "logs get-query-results")
    echo "{\"status\":\"Complete\",\"results\":[[{\"field\":\"n\",\"value\":\"3\"},{\"field\":\"m\",\"value\":\"Contestant sign-in failed: Request rate limit reached\"}]]}" ;;
  *) echo "aws stub: unknown $*" >&2; exit 97 ;;
esac'

# terraform: the AWS root as before; the dns-mail root's two SMTP outputs; the
# Supabase root's plan (2 before an apply, 0 after; STUB_SB_PLAN_EXIT overrides
# the first), its plan JSON (one update of the settings resource, plus a change
# of rate_limit_otp with STUB_SB_PLAN_EXTRA=otp, and a fixture secret in a
# no-op resource) and its apply, which sets the value the curl stub serves
# unless STUB_READBACK_STALE=yes. Every call logs its root, subcommand and the
# TF_VAR_ names in its environment to tf-env; the Supabase root's calls log
# whether its secrets were the fixtures to sb-values.
st_stub terraform '
dir=.
case $1 in -chdir=*) dir=${1#-chdir=}; shift ;; esac
sub=$1
tfv=$(env | sed -n "s/^\(TF_VAR_[a-z_]*\)=.*/\1/p" | sort | tr "\n" " " | sed "s/ $//")
echo "${dir##*/} $sub ${tfv:-none}" >> "$ST_STATE/tf-env"
case $sub in
  version)
    case " $* " in
      *" -json "*) echo "{\"terraform_version\":\"1.17.2\",\"platform\":\"${STUB_TF_PLATFORM:-darwin_arm64}\"}" ;;
      *) echo "Terraform v1.17.2" ;;
    esac
    exit 0 ;;
  init) case " $* " in *" -lockfile=readonly "*) exit 0 ;; *) exit 96 ;; esac ;;
esac
case $dir in
  */staging/dns-mail)
    case "$sub ${2:-} ${3:-}" in
      "output -raw smtp_username") cat "$ST_STATE/fx-smtp-user" ;;
      "output -raw smtp_password") cat "$ST_STATE/fx-smtp-pass" ;;
      *) exit 97 ;;
    esac
    exit 0 ;;
  */staging/supabase)
    ok=yes
    [ "${TF_VAR_database_password:-}" = "$(cat "$ST_STATE/fx-pg")" ] || ok=no
    [ "${TF_VAR_smtp_user:-}" = "$(cat "$ST_STATE/fx-smtp-user")" ] || ok=no
    [ "${TF_VAR_smtp_password:-}" = "$(cat "$ST_STATE/fx-smtp-pass")" ] || ok=no
    [ "${TF_VAR_identity_provider_decryption_jwks:-}" = "$(cat "$ST_STATE/fx-jwks")" ] || ok=no
    [ "${TF_VAR_identity_callback_server_secret:-}" = "$(cat "$ST_STATE/fx-callback")" ] || ok=no
    [ "${SUPABASE_ACCESS_TOKEN:-}" = "$(cat "$ST_STATE/fx-token")" ] || ok=no
    [ "${TF_IN_AUTOMATION:-}" = 1 ] && [ "${TF_INPUT:-}" = 0 ] || ok=no
    echo "$sub $ok" >> "$ST_STATE/sb-values"
    case $sub in
      plan)
        out=
        for a in "$@"; do case $a in -out=*) out=${a#-out=} ;; esac; done
        [ -n "$out" ] && echo sbplan > "$out"
        [ -f "$ST_STATE/sb-applied" ] && { echo "No changes."; exit 0; }
        echo "Plan: 0 to add, 1 to change, 0 to destroy."
        exit "${STUB_SB_PLAN_EXIT:-2}" ;;
      show)
        after=${STUB_SB_AFTER:-600} ob= oa= pw=$(cat "$ST_STATE/fx-smtp-pass")
        [ "${STUB_SB_PLAN_EXTRA:-}" = otp ] && ob=",\\\"rate_limit_otp\\\":30" oa=",\\\"rate_limit_otp\\\":60"
        cat <<JSON
{"resource_changes":[{"address":"module.supabase.supabase_settings.this","change":{"actions":["update"],
"before":{"project_ref":"x","api":"{}","auth":"{\"rate_limit_token_refresh\":150,\"site_url\":\"x\"$ob}"},
"after":{"project_ref":"x","api":"{}","auth":"{\"rate_limit_token_refresh\":$after,\"site_url\":\"x\"$oa}"},
"after_unknown":{"auth":false}}},
{"address":"module.supabase.terraform_data.smtp","change":{"actions":["no-op"],"before":{"input":"$pw"},"after":{"input":"$pw"}}}]}
JSON
        exit 0 ;;
      apply)
        case " $* " in *"/sbplan "*) ;; *) exit 95 ;; esac
        touch "$ST_STATE/sb-applied"
        [ "${STUB_READBACK_STALE:-}" = yes ] || echo "${STUB_SB_AFTER:-600}" > "$ST_STATE/sb-served"
        exit 0 ;;
      *) exit 97 ;;
    esac ;;
esac
case $sub in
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
  */api/health)
    b=$SC_SNAP
    [ "${STUB_SNAPSHOT_REUSE:-}" = yes ] && b=$SC_TIP
    body="{\"build\":\"$b\"}" ;;
  https://api.supabase.com/v1/projects/*/config/auth)
    tr=$(cat "$ST_STATE/sb-served" 2> /dev/null || echo 150)
    if [ "${STUB_NO_TOKEN_REFRESH:-}" = yes ]; then body="{\"rate_limit_otp\":30,\"rate_limit_verify\":30,\"site_url\":\"x\"}"
    elif [ "${STUB_NO_VERIFY:-}" = yes ]; then body="{\"rate_limit_otp\":30,\"rate_limit_token_refresh\":$tr,\"site_url\":\"x\"}"
    else body="{\"rate_limit_otp\":30,\"rate_limit_verify\":30,\"rate_limit_token_refresh\":$tr,\"site_url\":\"x\"}"; fi ;;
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
  stats)
    if [ "${STUB_K6_NAME:-}" = other ]; then echo "brave_turing 85.00% 1MB / 2MB"
    else echo "openvaa-k6-candidate-4242 85.00% 1MB / 2MB"; fi ;;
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
  *"run list"*"--branch deploy/staging"*)
    if [ "${STUB_SNAPSHOT_REUSE:-}" = yes ]; then echo "4242 $SC_TIP"; else echo "4242 $SC_SNAP"; fi ;;
  *"run list"*) echo 0 ;;
  *"run watch"*) echo "completed" ;;
  *) exit 97 ;;
esac'

# git: the deploy commit is HEAD; the deploy/staging tip is a fixture whose
# tree differs from the snapshot's unless STUB_SNAPSHOT_REUSE=yes; the index
# commands log the index they were given; commit-tree keeps its message; the
# diff outside .planning differs with STUB_SNAPSHOT_DIFF=yes.
st_stub git '
idx() { [ -n "${GIT_INDEX_FILE:-}" ] || exit 98; echo "$1 $GIT_INDEX_FILE" >> "$ST_STATE/git-index"; }
case "$*" in
  *"rev-parse HEAD"*) echo "$SC_DEPLOY" ;;
  *" fetch -q origin +refs/heads/deploy/staging:refs/remotes/origin/deploy/staging") ;;
  *" rev-parse --verify refs/remotes/origin/deploy/staging") echo "$SC_TIP" ;;
  *" rev-parse --verify $SC_TIP^{tree}")
    if [ "${STUB_SNAPSHOT_REUSE:-}" = yes ]; then echo "$SC_TREE"; else echo "$SC_TIPTREE"; fi ;;
  *" read-tree $SC_DEPLOY") idx read-tree ;;
  *" rm -r -q -f --cached --ignore-unmatch .planning") idx rm ;;
  *" write-tree") idx write-tree; echo "$SC_TREE" ;;
  *" commit-tree $SC_TREE -p $SC_TIP") cat > "$ST_STATE/commit-msg"; echo "$SC_SNAP" ;;
  *" diff --quiet $SC_DEPLOY "*" -- . :!.planning") [ "${STUB_SNAPSHOT_DIFF:-}" = yes ] && exit 1; exit 0 ;;
  *" ls-tree -r --name-only "*" -- .planning") ;;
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
# STUB_CREATE_FAIL=yes fails every create but the one-account probe, and
# STUB_TEARDOWN_FAIL=yes every teardown (=nocount: with an error that names
# no count), STUB_SEED_TEARDOWN_FAIL=yes the seed teardown and
# STUB_DROP_FAIL=yes drop-project, each with an Error: line on stderr that
# carries the secret key, a bearer token and the accounts' password.
st_stub yarn '
case "$*" in
  "workspace @openvaa/dev-seed load-accounts "*)
    [ -z "${SUPABASE_LEGACY_ANON_KEY:-}" ] || { echo "an unlisted name of the secrets file was exported"; exit 2; }
    [ -n "$SUPABASE_SECRET_KEY" ] && [ "$SUPABASE_URL" = "https://$SC_REF.supabase.co" ] || { echo "no staging env"; exit 2; }
    case " $* " in *" --allow-remote --confirm-ref $SC_REF "*) ;; *) echo "no confirm-ref"; exit 2 ;; esac
    sub=$4
    case $sub in teardown | verify-clean | create)
      case " $* " in *" --email-domain example.org "*) ;; *) echo "no email-domain"; exit 2 ;; esac ;;
    esac
    case $sub in
      ensure-project) echo "project_ensured=$SC_LOADID" ;;
      create)
        [ "$LOAD_CANDIDATE_PASSWORD" = "$(cat "$ST_STATE/fx-pass")" ] || { echo "no password"; exit 2; }
        set -- "$@"; n= o=
        while [ $# -gt 0 ]; do case $1 in --count) n=$2; shift 2 ;; --out) o=$2; shift 2 ;; *) shift ;; esac; done
        [ ! -e "$o" ] || exit 2
        if [ "${STUB_CREATE_FAIL:-}" = yes ] && [ "$n" != 1 ]; then
          echo "load-accounts create: starting"
          echo "Error: creating the accounts failed after 0 of $n: load-207-0001@example.org: fetch failed (apikey $SUPABASE_SECRET_KEY, Bearer $(cat "$ST_STATE/fx-jwt"), password $LOAD_CANDIDATE_PASSWORD). The accounts made so far remain; remove them with \`load-accounts teardown\`." >&2
          exit 1
        fi
        echo "{\"accounts\":[]}" > "$o"
        echo "accounts_created=$n"; echo "out=$o" ;;
      teardown)
        if [ "${STUB_TEARDOWN_FAIL:-}" = yes ]; then
          echo "Error: removing the accounts failed after 0 of 2: fetch failed (apikey $SUPABASE_SECRET_KEY, Bearer $(cat "$ST_STATE/fx-jwt"), password ${LOAD_CANDIDATE_PASSWORD:-})" >&2
          exit 1
        fi
        if [ "${STUB_TEARDOWN_FAIL:-}" = nocount ]; then
          echo "Error: listing the users failed: Service Unavailable (apikey $SUPABASE_SECRET_KEY, Bearer $(cat "$ST_STATE/fx-jwt"), password $(cat "$ST_STATE/fx-pass"))" >&2
          exit 1
        fi
        echo "accounts_removed=${STUB_REMOVED:-5000}" ;;
      drop-project)
        if [ "${STUB_DROP_FAIL:-}" = yes ]; then
          echo "Error: deleting the project row failed: Service Unavailable (apikey $SUPABASE_SECRET_KEY)" >&2
          exit 1
        fi
        echo "settings_dropped=1"; echo "project_dropped=1" ;;
      verify-clean) echo "clean_users=0"; echo "clean_candidates=0"; echo "clean_project=0" ;;
      *) exit 97 ;;
    esac ;;
  "db:seed:teardown --prefix load_ "*)
    if [ "${STUB_SEED_TEARDOWN_FAIL:-}" = yes ]; then
      echo "Error: deleting the rows failed: timeout (apikey $SUPABASE_SECRET_KEY, Bearer $(cat "$ST_STATE/fx-jwt"))" >&2
      exit 1
    fi
    echo "done" ;;
  "db:seed --template load"*) echo "done" ;;
  "test:e2e:deployed"*)
    [ -z "${SUPABASE_SECRET_KEY:-}" ] && [ -z "${PGPASSWORD:-}" ] && [ -z "${SUPABASE_ACCESS_TOKEN:-}" ] \
      || { echo "a refused variable reached the smoke run"; exit 1; }
    echo "${SMOKE_EXPECTED_SHA:-}" >> "$ST_STATE/smoke-sha"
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

# uname: the host's architecture, arm64 unless STUB_ARCH says otherwise.
st_stub uname '
case "$1" in
  -m) echo "${STUB_ARCH:-arm64}" ;;
  *) echo Darwin ;;
esac'

st_require aws terraform curl docker gh git psql yarn node openssl uuidgen unzip security uname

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
    "$ST_STATE/curl-stdin" "$ST_STATE/pending-n" "$ST_STATE/pg-conn" "$ST_STATE/sb-applied" "$ST_STATE/sb-served" \
    "$ST_STATE/sb-values" "$ST_STATE/tf-env" "$ST_STATE/git-index" "$ST_STATE/commit-msg" "$ST_STATE/smoke-sha"
  unset SITTING_CLAUDE_SESSION
  unset STUB_FIGURE STUB_PLAN_EXTRA STUB_USERS_LEFT STUB_CANDS_LEFT STUB_PROJECT_LEFT STUB_REMOVED STUB_MD5_AFTER \
    STUB_NO_TOKEN_REFRESH STUB_NO_VERIFY STUB_SB_PLAN_EXIT STUB_SB_AFTER STUB_SB_PLAN_EXTRA STUB_READBACK_STALE \
    STUB_K6_NAME STUB_CREATE_FAIL STUB_TEARDOWN_FAIL STUB_SEED_TEARDOWN_FAIL STUB_DROP_FAIL STUB_TF_PLATFORM STUB_ARCH STUB_SNAPSHOT_REUSE STUB_SNAPSHOT_DIFF STUB_NEVER_APPROVE STUB_PENDING_BEFORE STUB_PENDING_POLLS STUB_IGNORED STUB_KEYCHAIN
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
rec_has "SERVED_BUILD=$SNAP"
rec_has "ROLLOUT=COMPLETED"
rec_has "SESSION=1"
rec_has "APPLY_AUTH_LIMITS=no"
rec_has "AUTH_BUDGET_KEY=rate_limit_token_refresh"
rec_has "AUTH_BUDGET_PER_MINUTE=30"
rec_has "AUTH_BUDGET_BURST=30"
rec_has "PEAK_WITHIN_AUTH_BUDGET=no peak=50 budget=30"
rec_not "^AUTH_BUDGET_WARNING="
rec_not "^AUTH_LIMITS_"
rec_has "POSTGREST_DB_POOL=15 source=operator"
rec_has "SUPABASE_PLAN=pro source=api"
rec_has "CDN_STATUS_P2=HIT:2"
rec_has "CACHE_CONTROL_NEW_UPLOAD=max-age=31536000, immutable"
rec_has "PROBE_REMOVED=1"
rec_has "JOURNEY_OBJECT_URLS=0"
rec_has "bytes_received_per_journey=1200000"
rec_has "BASELINE_188_18=30277970"
rec_has "ACCOUNTS_CREATED=5000"
rec_has "ACCOUNTS_PRECLEAN_EXIT=0"
rec_not "^ACCOUNTS_(PRECLEAN|CREATE)_ERROR=|^ACCOUNT_PROBE_ERROR="
rec_has "override_change=delete-create module.frontend.aws_ecs_task_definition.app"
rec_has "OVERRIDE_PROJECT_SERVED=yes"
rec_has "FIGURE_SESSIONS_PER_MINUTE=50"
rec_has "signin_log_lines_step1=3 rate_per_min=5"
rec_has "signin_log_step1_by_message=3|Contestant sign-in failed: Request rate limit reached"
rec_has "signin_refused_step1=0 attempts=26 source=k6"
rec_has "signin_refused_step2=0 attempts=251 source=k6"
rec_has "generator_k6_samples=1"
rec_has "generator_k6_cpu_max_pct=85"
rec_has "TERRAFORM_PLATFORM=darwin_arm64"
rec_has "HOST_ARCH=arm64"
rec_has "SKIP_STEPS=none"
rec_not "^signin_failed_"
rec_has_re "^ecs_step2_CPUUtilization=max=55 "
rec_has "BOUND=none"
rec_has "RESTORE_PLAN=No changes"
rec_has "SMOKE_EXIT=0"
rec_has "LOAD_USERS_LEFT=0"
rec_has "LOAD_CANDIDATES_LEFT=0"
rec_has "LOAD_PROJECT_LEFT=0"
rec_has "ACCOUNTS_BALANCE_OK=yes basis=count created=5000 removed=5000 attempts=1"
rec_has "ACCOUNTS_REMOVED_COUNT=read"
rec_has "CHECK_SEED_EXIT=0"
rec_has "SESSION_DIR_REMOVED=yes"
rec_has "WALK_START_DEFAULT_LOCALE=en"
rec_has "WALK_END_DEFAULT_LOCALE=en"
rec_has "WALK_ELECTION_LEFT=0"
rec_has "PEAK_MET=yes figure=50 peak=50"
rec_has "LOAD06_NEEDED=no BOUND=none"
rec_has "SESSION_COMPLETE=yes at=$(sed -n 's/^SESSION_COMPLETE=yes at=//p' "$REC")"
st_assert_called "git -C .* push origin $SNAP:refs/heads/deploy/staging"
rec_has "DEPLOY_SNAPSHOT=$SNAP source=$DEPLOY parent=$TIP"
st_check "the deployed smoke expected the served snapshot" test "$(tail -n 1 "$ST_STATE/smoke-sha")" = "$SNAP"
st_assert_called "environment_overrides=\{PUBLIC_PROJECT_ID=\"$LOADID\""
st_assert_not_called "staging/(supabase|dns-mail) "
st_assert_called "candidate-load-check.sh .*--steps 5,10,25,50,75 --max-rate 75"
st_assert_called "logs start-query .*filter @message like \"Contestant sign-in\" \|"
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
run below --record "$REC" --copy override --deploy-commit "$DEPLOY" --load-project-id "$LOADID" --steps 5,50,75
st_assert_status 0
rec_has "AUTH_BUDGET_WARNING=every-step-after-the-first-is-above-the-budget"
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

# The line number in the call log of the first call matching a pattern.
call_line() { grep -nE -- "$1" "$ST_CALLS" | head -n 1 | cut -d: -f1; }

st_scenario step-5-create-failure-records-the-error-redacted
fresh_state
unattended_env
secrets_file
rec_prepared override createfail
export STUB_CREATE_FAIL=yes STUB_REMOVED=2
run createfail --record "$REC" --copy override --from 5 --secrets-file "$SF"
st_assert_status 3
rec_has "ACCOUNTS_PRECLEAN_EXIT=0"
rec_has "ACCOUNTS_PRECLEAN_REMOVED=2"
rec_has "ACCOUNT_PROBE_EXIT=0"
rec_has "ACCOUNTS_CREATE_EXIT=1"
rec_has "ACCOUNTS_CREATED=1"
rec_has_re "^ACCOUNTS_CREATE_ERROR=Error: creating the accounts failed after 0 of 4999: load-207-0001@example[.]org: fetch failed [(]apikey \\[redacted\\], Bearer \\[redacted\\], password \\[redacted\\][)][.] The accounts made so far remain"
st_check "the error line is at most 400 characters" \
  test "$(sed -n 's/^ACCOUNTS_CREATE_ERROR=//p' "$REC" | awk '{ print length($0) }')" -le 400
rec_has "GATE_FAIL step=5 reason=accounts-create"
st_check "the pre-clean ran before the probe" \
  test "$(call_line "load-accounts teardown --prefix load-207- --email-domain example.org --project-id $LOADID --allow-remote --confirm-ref $REF")" \
  -lt "$(call_line "load-accounts create .*--count 1 --offset 0")"
st_assert_called "load-accounts create .*--count 4999 --offset 1"
st_assert_no_secret $SECRETS
rec_no_secret
st_assert_scratch_gone

st_scenario step-5-preclean-failure-stops-before-the-probe
fresh_state
rec_prepared override precleanfail
export STUB_TEARDOWN_FAIL=yes
st_tty y
run precleanfail --record "$REC" --copy override --from 5
st_assert_status 3
rec_has "SEED_EXIT=0"
rec_has "ACCOUNTS_PRECLEAN_EXIT=1"
rec_has_re "^ACCOUNTS_PRECLEAN_ERROR=Error: removing the accounts failed after 0 of 2: fetch failed [(]apikey \\[redacted\\], Bearer \\[redacted\\], password \\[redacted\\][)]"
rec_has "GATE_FAIL step=5 reason=accounts-preclean"
st_assert_called "load-accounts teardown --prefix load-207- --email-domain example.org --project-id $LOADID --allow-remote --confirm-ref $REF"
st_assert_not_called "load-accounts create"
rec_not "^ACCOUNT_PROBE_EXIT="
st_assert_no_secret $SECRETS
rec_no_secret
st_assert_scratch_gone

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
rec_has "ACCOUNTS_BALANCE_OK=no basis=count created=5000 removed=10 attempts=1"
rec_has "GATE_FAIL step=9 reason=accounts-removed-below-created"

# Session 2's first teardown: a failure whose error names no count.
st_scenario step-9-teardown-failure-records-the-error-redacted-and-a-zero-count
fresh_state
unattended_env
secrets_file
rec_prepared override td9fail
export STUB_TEARDOWN_FAIL=nocount
run td9fail --record "$REC" --copy override --from 9 --secrets-file "$SF" --skip-steps 10
st_assert_status 3
rec_has "ACCOUNTS_TEARDOWN_EXIT=1"
rec_has "ACCOUNTS_REMOVED=0"
rec_has "ACCOUNTS_REMOVED_COUNT=unread"
rec_not "^ACCOUNTS_REMOVED=$"
rec_has_re "^ACCOUNTS_TEARDOWN_ERROR=Error: listing the users failed: Service Unavailable [(]apikey \\[redacted\\], Bearer \\[redacted\\], password \\[redacted\\][)]"
st_check "the error line is at most 400 characters" \
  test "$(sed -n 's/^ACCOUNTS_TEARDOWN_ERROR=//p' "$REC" | awk '{ print length($0) }')" -le 400
rec_has "GATE_FAIL step=9 reason=accounts-teardown"
rec_not "^TEARDOWN_EXIT="
st_assert_no_secret $SECRETS
rec_no_secret
st_assert_scratch_gone

st_scenario step-9-teardown-failure-with-a-count-records-it-as-partial
fresh_state
rec_prepared override td9partial
export STUB_TEARDOWN_FAIL=yes
st_tty y
run td9partial --record "$REC" --copy override --from 9
st_assert_status 3
rec_has "ACCOUNTS_REMOVED=0"
rec_has "ACCOUNTS_REMOVED_COUNT=partial"
rec_has_re "^ACCOUNTS_TEARDOWN_ERROR=Error: removing the accounts failed after 0 of 2: fetch failed [(]apikey \\[redacted\\], Bearer \\[redacted\\],"
rec_has "GATE_FAIL step=9 reason=accounts-teardown"
st_assert_no_secret $SECRETS
rec_no_secret

for f in SEED_TEARDOWN:TEARDOWN:seed-teardown DROP:DROP_PROJECT:drop-project; do
  st_scenario "step-9-${f##*:}-failure-records-the-error-redacted"
  fresh_state
  rec_prepared override "fail-${f%%:*}"
  export "STUB_${f%%:*}_FAIL=yes"
  st_tty y
  run "fail-${f%%:*}" --record "$REC" --copy override --from 9
  st_assert_status 3
  g=${f#*:}
  g=${g%%:*}
  rec_has "${g}_EXIT=1"
  rec_has_re "^${g}_ERROR=Error: [a-z ]+ failed: [A-Za-z ]+ [(]apikey \\[redacted\\]"
  rec_has "GATE_FAIL step=9 reason=${f##*:}"
  rec_not "^ACCOUNTS_BALANCE_OK="
  st_assert_no_secret $SECRETS
  rec_no_secret
done

st_scenario step-9-resume-after-a-teardown-without-a-count-balances-on-the-readback
fresh_state
unattended_env
secrets_file
rec_prepared override resume9
export STUB_TEARDOWN_FAIL=nocount
run resume9a --record "$REC" --copy override --from 9 --secrets-file "$SF" --skip-steps 10
st_assert_status 3
rec_has "GATE_FAIL step=9 reason=accounts-teardown"
unset STUB_TEARDOWN_FAIL
export STUB_REMOVED=4989
: > "$ST_CALLS"
run resume9b --record "$REC" --copy override --from 9 --secrets-file "$SF" --skip-steps 10
st_assert_status 0
rec_has "ACCOUNTS_REMOVED=4989"
rec_has "LOAD_USERS_LEFT=0"
rec_has "ACCOUNTS_BALANCE_OK=yes basis=readback created=5000 removed=4989 attempts=2 users_left=0"
rec_has "ACCOUNTS_UNACCOUNTED=11 counts_not_exact=1"
rec_not "^ACCOUNTS_BALANCE_OK=no"
rec_has "step9_done=yes"
rec_has "step10_skipped=yes reason=flag"
rec_has_re "^SESSION_COMPLETE=yes at="
st_check "the session directory is gone" test ! -e "$REC.d"
rec_no_secret

# Session 2's record as it stood: a teardown that recorded no count (the
# empty value of the earlier script), a rerun that removed the rest and
# stopped on the balance; resumed --from 9, the teardown removes 0.
st_scenario step-9-resume-of-the-session-2-record-passes-and-continues
fresh_state
unattended_env
secrets_file
rec_prepared override session2
cat >> "$REC" <<'REC2'
at_step=9 started=2026-12-09T20:10:20Z
step9_confirmed=y unattended=yes
ACCOUNTS_TEARDOWN_EXIT=1
ACCOUNTS_REMOVED=
GATE_FAIL step=9 reason=accounts-teardown
resumed_from=9 at=2026-12-09T20:10:58Z
at_step=9 started=2026-12-09T20:10:58Z
step9_confirmed=y unattended=yes
ACCOUNTS_TEARDOWN_EXIT=0
ACCOUNTS_REMOVED=4989
TEARDOWN_EXIT=0
DROP_PROJECT_EXIT=0
VERIFY_CLEAN_EXIT=0
clean_users=0
clean_candidates=0
clean_project=0
LOAD_USERS_LEFT=0
LOAD_CANDIDATES_LEFT=0
LOAD_PROJECT_LEFT=0
ACCOUNTS_BALANCE_OK=no created=5000 removed=4989
GATE_FAIL step=9 reason=accounts-removed-below-created
REC2
export STUB_REMOVED=0
run session2 --record "$REC" --copy override --from 9 --secrets-file "$SF" --skip-steps 10
st_assert_status 0
st_check "the third attempt removed 0, read" test "$(sed -n 's/^ACCOUNTS_REMOVED=//p' "$REC" | tail -n 1):$(sed -n 's/^ACCOUNTS_REMOVED_COUNT=//p' "$REC" | tail -n 1)" = 0:read
rec_has "ACCOUNTS_BALANCE_OK=yes basis=readback created=5000 removed=4989 attempts=3 users_left=0"
rec_has "ACCOUNTS_UNACCOUNTED=11 counts_not_exact=1"
st_assert_called "load-accounts teardown --prefix load-207- --email-domain example.org --project-id $LOADID"
st_assert_called "load-accounts drop-project --project-id $LOADID"
st_assert_called "load-accounts verify-clean"
rec_has "CHECK_SEED_EXIT=0"
rec_has "SESSION_DIR_REMOVED=yes"
rec_has "LOAD06_NEEDED=no BOUND=none"
rec_has_re "^SESSION_COMPLETE=yes at="
rec_no_secret

st_scenario step-9-resume-with-users-left-still-stops
fresh_state
rec_prepared override resumeleft
printf '%s\n' "ACCOUNTS_TEARDOWN_EXIT=1" "ACCOUNTS_REMOVED=0" "ACCOUNTS_REMOVED_COUNT=unread" \
  "GATE_FAIL step=9 reason=accounts-teardown" >> "$REC"
export STUB_REMOVED=4989 STUB_USERS_LEFT=1
st_tty y
run resumeleft --record "$REC" --copy override --from 9
st_assert_status 3
rec_has "LOAD_USERS_LEFT=1"
rec_has "GATE_FAIL step=9 reason=load-users-left"
rec_not "^ACCOUNTS_BALANCE_OK=yes"
rec_not "^ACCOUNTS_UNACCOUNTED="
st_assert_not_called "check-seed"

st_scenario step-9-resume-removing-more-than-created-on-the-readback-stops
fresh_state
rec_prepared override resumeabove
printf '%s\n' "ACCOUNTS_TEARDOWN_EXIT=1" "ACCOUNTS_REMOVED=0" "ACCOUNTS_REMOVED_COUNT=unread" \
  "GATE_FAIL step=9 reason=accounts-teardown" >> "$REC"
export STUB_REMOVED=5001
st_tty y
run resumeabove --record "$REC" --copy override --from 9
st_assert_status 3
rec_has "ACCOUNTS_BALANCE_OK=no basis=readback created=5000 removed=5001 attempts=2 users_left=0"
rec_has "GATE_FAIL step=9 reason=accounts-removed-above-created"

st_scenario step-9-exact-counts-across-attempts-balance-on-the-count
fresh_state
rec_prepared override resumeexact
printf '%s\n' "ACCOUNTS_REMOVED=7" "ACCOUNTS_REMOVED_COUNT=read" "ACCOUNTS_REMOVED=99" "ACCOUNTS_REMOVED_COUNT=unread" \
  "ACCOUNTS_CREATED=5000" "ACCOUNTS_TEARDOWN_EXIT=0" "ACCOUNTS_REMOVED=11" "ACCOUNTS_REMOVED_COUNT=read" \
  "GATE_FAIL step=9 reason=seed-teardown" >> "$REC"
export STUB_REMOVED=4989
st_tty y y
run resumeexact --record "$REC" --copy override --from 9
st_check "step 9 passed the balance" grep -qx "step9_done=yes" "$REC"
rec_has "ACCOUNTS_BALANCE_OK=yes basis=count created=5000 removed=5000 attempts=2"
rec_not "^ACCOUNTS_UNACCOUNTED="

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
rec_has "SERVED_BUILD=$SNAP"
rec_has "POSTGREST_DB_POOL=unknown source=api-unset"
rec_has "AUTH_BUDGET_PER_MINUTE=30"
rec_has "PROBE_REMOVED=1"
rec_has "OVERRIDE_PROJECT_SERVED=yes"
rec_has "BOUND=unnamed"
rec_has "RESTORE_PLAN=No changes"
rec_has "SMOKE_EXIT=0"
rec_has "LOAD_USERS_LEFT=0"
rec_has "ACCOUNTS_BALANCE_OK=yes basis=count created=5000 removed=5000 attempts=1"
rec_has "ACCOUNTS_REMOVED_COUNT=read"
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
sed -i.bak 's/^FIRST_SIGN_IN=off$/FIRST_SIGN_IN=on/' "$REC"
export STUB_NO_VERIFY=yes
run question --record "$REC" --copy override --from 2 --secrets-file "$SF"
st_assert_status 3
rec_has_re "^UNATTENDED_QUESTION=Auths rate_limit_verify"
rec_has "GATE_FAIL step=2 reason=unattended-question"
rec_not "^AUTH_RATE_LIMIT_VERIFY="
st_assert_not_called "render/image|running-image-digest"
st_assert_not_out "no terminal"
rec_no_secret

st_scenario missing-token-refresh-limit-is-asked-attended-and-stops-unattended
fresh_state
rec_prepared override norefresh
export STUB_NO_TOKEN_REFRESH=yes
st_tty 15 150
run norefresh --record "$REC" --copy override --from 2
st_assert_status 3
st_assert_out "Auth's rate_limit_token_refresh (password sign-ins and refreshes per 5 minutes per address):"
rec_has "AUTH_RATE_LIMIT_TOKEN_REFRESH=150 source=operator"
rec_has "AUTH_BUDGET_PER_MINUTE=30"
rec_has "GATE_FAIL step=3 reason=operator-declined"
fresh_state
unattended_env
secrets_file
rec_prepared override norefresh2
export STUB_NO_TOKEN_REFRESH=yes
: > "$ST_CALLS"
run norefresh2 --record "$REC" --copy override --from 2 --secrets-file "$SF"
st_assert_status 3
rec_has "GATE_FAIL step=2 reason=no-rate-limit-token-refresh"
rec_not "^UNATTENDED_QUESTION="
rec_not "^AUTH_BUDGET_PER_MINUTE="
st_assert_not_called "render/image|running-image-digest"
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

# ---- session 2: --apply-auth-limits ----------------------------------------------

# The Supabase root's calls carried every secret as a fixture, and no other root saw one.
sb_env_checks() {
  st_check "the Supabase root's plan saw the five TF_VAR_ names" grep -qxF \
    "supabase plan TF_VAR_database_password TF_VAR_identity_callback_server_secret TF_VAR_identity_provider_decryption_jwks TF_VAR_smtp_password TF_VAR_smtp_user" \
    "$ST_STATE/tf-env"
  st_check "the Supabase root's secrets were the fixtures" test -z "$(grep -v ' yes$' "$ST_STATE/sb-values")"
  st_check "no other root saw a TF_VAR_" test -z "$(grep -v '^supabase ' "$ST_STATE/tf-env" | grep TF_VAR_)"
}

st_scenario unattended-session-2-applies-the-auth-limit-and-meets-the-peak
fresh_state
unattended_env
secrets_file
export STUB_FIGURE=75
rec_new session2
run session2 --record "$REC" --copy override --deploy-commit "$DEPLOY" --load-project-id "$LOADID" \
  $PEAK_FLAGS --secrets-file "$SF" --session 2 --apply-auth-limits --skip-steps 3,4,10
st_assert_status 0
rec_has "SKIP_STEPS=3,4,10"
rec_has "step3_skipped=yes reason=flag"
rec_has "step4_skipped=yes reason=flag"
rec_has "step10_skipped=yes reason=flag"
rec_not "^step(3|4|10)_done="
rec_not "^at_step=(3|4|10) "
st_check "no storage upload was made" test ! -e "$ST_STATE/storage-calls"
st_assert_not_called "207-probe|test:e2e:deployed tests/tests/deployed/voter|insert into public.elections"
rec_has "signin_refused_step1=0 attempts=26 source=k6"
rec_has "generator_k6_cpu_max_pct=85"
rec_has "log_ingestion_wait_s=120"
rec_has_re "^session=207-session-2 started="
rec_has "SESSION=2"
rec_has "APPLY_AUTH_LIMITS=yes"
rec_has "AUTH_LIMITS_WANTED=rate_limit_token_refresh=600"
rec_has "supabase_root_init_exit=0"
rec_has "dns_mail_init_exit=0"
rec_has "step2_confirmed=y unattended=yes"
rec_has "tf_secrets_read=database_password,smtp_user,smtp_password,identity_provider_decryption_jwks,identity_callback_server_secret"
rec_has "AUTH_LIMITS_PLAN_EXIT=2"
rec_has "auth_limits_changed_resources=1"
rec_has "auth_limits_changed_address=module.supabase.supabase_settings.this"
rec_has "auth_limits_actions=update"
rec_has "auth_limits_changed_attributes=auth"
rec_has "auth_limits_changed_auth_keys=rate_limit_token_refresh"
rec_has "auth_limits_after=600"
rec_has "AUTH_LIMITS_PLAN_OK=yes"
rec_has "AUTH_LIMITS_APPLY_EXIT=0"
rec_has "AUTH_LIMITS_REPLAN_EXIT=0"
rec_has "AUTH_LIMIT_READBACK=rate_limit_token_refresh=600"
rec_has "AUTH_LIMIT_READBACK_OK=yes"
rec_has "AUTH_RATE_LIMIT_TOKEN_REFRESH=600 source=api"
rec_has "AUTH_BUDGET_KEY=rate_limit_token_refresh"
rec_has "AUTH_BUDGET_PER_MINUTE=120"
rec_has "AUTH_BUDGET_BURST=30"
rec_has "PEAK_WITHIN_AUTH_BUDGET=yes peak=50 budget=120"
rec_has "PEAK_MET=yes figure=75 peak=50"
rec_has "LOAD06_NEEDED=no BOUND=unnamed"
st_assert_called "^terraform -chdir=[^ ]*/staging/supabase init .*-lockfile=readonly"
st_assert_called "^terraform -chdir=[^ ]*/staging/dns-mail init .*-lockfile=readonly"
st_assert_called "^terraform -chdir=[^ ]*/staging/supabase plan .*-detailed-exitcode -out=[^ ]*/sbplan$"
st_assert_called "^terraform -chdir=[^ ]*/staging/supabase apply .*/sbplan$"
st_assert_called "^aws ssm get-parameter --with-decryption --name /openvaa/staging/frontend/IDENTITY_CALLBACK_SERVER_SECRET "
sb_env_checks
st_assert_no_secret $SECRETS
rec_no_secret
st_assert_scratch_gone

st_scenario auth-limits-plan-with-another-key-stops-before-the-apply
fresh_state
unattended_env
secrets_file
rec_prepared override otherkey
export STUB_SB_PLAN_EXTRA=otp
run otherkey --record "$REC" --copy override --from 2 --secrets-file "$SF" --apply-auth-limits
st_assert_status 3
rec_has "AUTH_LIMITS_WANTED=rate_limit_token_refresh=600"
rec_has "auth_limits_changed_auth_keys=rate_limit_otp,rate_limit_token_refresh"
rec_has "GATE_FAIL step=2 reason=auth-limits-plan-not-the-one-change"
rec_not "^AUTH_LIMITS_PLAN_OK="
rec_not "^AUTH_LIMITS_APPLY_EXIT="
st_assert_not_called "staging/supabase apply"
st_assert_not_called "render/image|207-probe|ensure-project|environment_overrides|push origin|load-accounts"
st_assert_no_secret $SECRETS
rec_no_secret
st_assert_scratch_gone

st_scenario auth-limits-already-applied-plans-no-changes
fresh_state
unattended_env
secrets_file
rec_prepared override applied
export STUB_SB_PLAN_EXIT=0
echo 600 > "$ST_STATE/sb-served"
run applied --record "$REC" --copy override --from 2 --secrets-file "$SF" --apply-auth-limits
st_assert_status 0
rec_has "AUTH_LIMITS_PLAN_EXIT=0"
rec_has "AUTH_LIMITS_PLAN=no-changes"
rec_not "^AUTH_LIMITS_APPLY_EXIT="
rec_has "AUTH_LIMIT_READBACK_OK=yes"
rec_has "PEAK_WITHIN_AUTH_BUDGET=yes peak=50 budget=120"
st_assert_not_called "staging/supabase apply"
rec_no_secret

st_scenario auth-limit-readback-mismatch-stops
fresh_state
unattended_env
secrets_file
rec_prepared override stale
export STUB_READBACK_STALE=yes
run stale --record "$REC" --copy override --from 2 --secrets-file "$SF" --apply-auth-limits
st_assert_status 3
rec_has "AUTH_LIMITS_APPLY_EXIT=0"
rec_has "AUTH_LIMITS_REPLAN_EXIT=0"
rec_has "AUTH_LIMIT_READBACK=rate_limit_token_refresh=150"
rec_has "GATE_FAIL step=2 reason=auth-limit-readback"
rec_not "^AUTH_LIMIT_READBACK_OK="
st_assert_not_called "render/image|207-probe"
rec_no_secret

st_scenario auth-budget-below-the-peak-stops-before-the-apply
fresh_state
unattended_env
secrets_file
rec_new budget
run budget --record "$REC" --copy override --deploy-commit "$DEPLOY" --load-project-id "$LOADID" \
  --candidates 50000 --first-hour-share 0.20 --peak-factor 3 --secrets-file "$SF" --apply-auth-limits
st_assert_status 3
rec_has "PEAK_PER_MINUTE=500"
rec_has "PEAK_WITHIN_AUTH_BUDGET=no peak=500 budget=120 source=tfvars"
rec_has_re "^GATE_FAIL step=[02] reason=auth-budget-below-peak$"
st_assert_not_called "staging/supabase (plan|apply)"
st_assert_not_called "push origin"
rec_no_secret

# ---- the generator, the native terraform and the skipped steps ---------------

st_scenario amd64-terraform-on-an-arm64-host-stops-at-step-0
fresh_state
unattended_env
secrets_file
export STUB_TF_PLATFORM=darwin_amd64
rec_new amd64
run amd64 --record "$REC" --copy override --deploy-commit "$DEPLOY" --load-project-id "$LOADID" \
  $PEAK_FLAGS --secrets-file "$SF" --apply-auth-limits --session 2
st_assert_status 3
rec_has "TERRAFORM_PLATFORM=darwin_amd64"
rec_has "HOST_ARCH=arm64"
rec_has "GATE_FAIL step=0 reason=terraform-not-native"
st_assert_not_called "push origin"
st_assert_not_called "terraform -chdir=[^ ]* (plan|apply)"
st_assert_not_called "docker pull"
rec_no_secret

st_scenario monitor-without-a-k6-container-records-none
fresh_state
rec_prepared override nok6
export STUB_K6_NAME=other
st_tty none y y y
run nok6 --record "$REC" --copy override --from 7
st_assert_status 0
rec_has "generator_k6_samples=0"
rec_has "generator_k6_cpu_max_pct=none"
rec_not "^generator_k6_cpu_max_pct=0$"
rec_has "generator_samples=1"

st_scenario skip-steps-outside-3-4-10-is-refused
fresh_state
rec_new skip5
st_tty y
run skip5 --record "$REC" --copy override --deploy-commit "$DEPLOY" --skip-steps 5
st_assert_status 2
st_assert_out "--skip-steps admits 3, 4 and 10"
st_check "nothing ran" test ! -s "$ST_CALLS"
st_check "no record was written" test ! -e "$REC"

# ---- step 1: the deploy snapshot ----------------------------------------------

st_scenario deploy-pushes-a-snapshot-without-planning
fresh_state
unattended_env
secrets_file
export SITTING_CLAUDE_SESSION=https://claude.ai/code/session_fixture
rec_new snapshot
run snapshot --record "$REC" --copy override --deploy-commit "$DEPLOY" --load-project-id "$LOADID" \
  $PEAK_FLAGS --secrets-file "$SF" --session 2 --skip-steps 3,4,10
st_assert_status 0
rec_has "DEPLOY_SNAPSHOT=$SNAP source=$DEPLOY parent=$TIP"
rec_has "DEPLOY_SNAPSHOT_REUSED=no"
rec_has "SNAPSHOT_PLANNING_FILES=0"
rec_has "SERVED_BUILD=$SNAP"
rec_has "health_build_2=$SNAP"
st_assert_called "^git -C [^ ]* fetch -q origin \+refs/heads/deploy/staging:refs/remotes/origin/deploy/staging$"
st_assert_called "^git -C [^ ]* commit-tree $SC_TREE -p $TIP$"
st_assert_called "^git -C [^ ]* rm -r -q -f --cached --ignore-unmatch \.planning$"
st_assert_called "^git -C [^ ]* push origin $SNAP:refs/heads/deploy/staging$"
st_assert_not_called "push(.*[[:space:]]|[[:space:]])(--force|-f([[:space:]]|$)|[+])"
st_check "the index commands used a temporary index of the sitting" \
  test "$(grep -c " $ST_SCRATCH/tmp/" "$ST_STATE/git-index")" = 3
st_check "the snapshot's message names the session" grep -qx "deploy: phase 207 session 2 source at bbbbbbbbb" "$ST_STATE/commit-msg"
st_check "the snapshot's message names its source" grep -qx "Source: $DEPLOY" "$ST_STATE/commit-msg"
st_check "the snapshot's message carries the co-author trailer" \
  grep -qx "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" "$ST_STATE/commit-msg"
st_check "the snapshot's message carries the session trailer" \
  grep -qx "Claude-Session: https://claude.ai/code/session_fixture" "$ST_STATE/commit-msg"
st_check "the deployed smoke expected the snapshot" test "$(tail -n 1 "$ST_STATE/smoke-sha")" = "$SNAP"
rec_no_secret

st_scenario snapshot-reused-when-the-tip-holds-the-tree
fresh_state
unattended_env
secrets_file
export STUB_SNAPSHOT_REUSE=yes
rec_new reuse
run reuse --record "$REC" --copy override --deploy-commit "$DEPLOY" --load-project-id "$LOADID" \
  $PEAK_FLAGS --secrets-file "$SF" --skip-steps 3,4,10
st_assert_status 0
rec_has "DEPLOY_SNAPSHOT_REUSED=yes"
rec_has "DEPLOY_PUSH=skipped reused-tip"
rec_has "SERVED_BUILD=$TIP"
st_assert_not_called "push origin"
st_assert_not_called "commit-tree"

st_scenario snapshot-that-differs-outside-planning-stops-before-the-push
fresh_state
unattended_env
secrets_file
export STUB_SNAPSHOT_DIFF=yes
rec_new snapdiff
run snapdiff --record "$REC" --copy override --deploy-commit "$DEPLOY" --load-project-id "$LOADID" \
  $PEAK_FLAGS --secrets-file "$SF"
st_assert_status 3
rec_has "snapshot_diff_outside_planning_exit=1"
rec_has "GATE_FAIL step=1 reason=snapshot-not-the-tree"
st_assert_not_called "push origin"
rec_not "^step1_confirmed="

st_end
