#!/usr/bin/env bash
# Self-test of 210-session.sh. Run it as
#   bash <path to this file>
# It runs the session against stubs for aws, terraform, gh, git, curl, psql,
# security, node, openssl and docker, and against a stub tree in place of
# infra/scripts (contestant-access.sql, running-image-digest.sh,
# request-loop.sh, posthog-read.sh). jq, perl, sed, awk, grep and the other
# text tools run for real. No call leaves this machine, and the fixture
# secrets are built here at run time. The library is phase 189.1.2's, sourced
# from its evidence directory, as 207-session-1-selftest.sh sources it.
#
# The cases are named functions listed in CASES, so a later part adds its
# cases beside these. Each case prints its checks as PASS or FAIL; the last
# lines give the count, and the exit status is 1 when any check failed.

HERE=$(cd "$(dirname "$0")" && pwd)
SESSION=$HERE/210-session.sh
LIB=$HERE/../../../../deployment/phases/189.1.2-move-the-deployment-to-supabase-publishable-and-secret-keys/evidence/189.1.2-sitting-selftest-lib.sh
. "$LIB"

st_init

# ---- fixture secrets and values, built at run time --------------------------

SB=sb
FX_TOKEN="${SB}p_fixture6Access7Token8"
FX_PG="fixture-pg-Password3Value4"
FX_PH="phx_fixture5Posthog6Key7"
FX_OTHER="fixture-unlisted-Name8Value9"
FX_CODE1="FXQA-WERT-YUIP"
FX_CODE2="FXSD-FGHJ-KLZX"
FX_CODE3="FXCV-BNMQ-WERT"
FX_CODE4="FXYU-IOPA-SDFG"
FX_EMAIL="smoke-fixture-candidate7@example.invalid"
FX_PUB="${SB}_publishable_fixture3Key4Value5"
PROD_REF=prodfixturerefqwxyzk
PROD_PROJECT=1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d
OTHER_REF=otherfixturerefabcde
SECRETS="$FX_TOKEN $FX_PG $FX_PH $FX_OTHER $FX_CODE1 $FX_CODE2 $FX_CODE3 $FX_CODE4"
rep() { local i=0 s=; while [ "$i" -lt "$2" ]; do s="$s$1"; i=$((i + 1)); done; printf '%s' "$s"; }
TAG_R=$(rep a 40)
TAG_P=$(rep b 40)
DIGEST_R=sha256:$(rep c 64)
DIGEST_P=sha256:$(rep d 64)
REF=$(sed -n 's/^project_ref *= *"\([^"]*\)".*/\1/p' "$ST_REPO/infra/envs/staging/supabase/terraform.tfvars")
PROJECT=00000000-0000-0000-0000-000000000001
printf '%s' "$FX_PG" > "$ST_STATE/fx-pg"
printf '%s' "$FX_PH" > "$ST_STATE/fx-ph"
export SC_TR=$TAG_R SC_TP=$TAG_P SC_DR=$DIGEST_R SC_DP=$DIGEST_P SC_REF=$REF SC_PROJECT=$PROJECT
export SC_PROD_REF=$PROD_REF SC_PROD_PROJECT=$PROD_PROJECT SC_UPSTREAM=$(rep e 40) SC_DOWNSTREAM=$(rep f 40)

# ---- the stub tree in place of infra/scripts --------------------------------

T=$ST_SCRATCH/scripts
mkdir -p "$T"
: > "$T/contestant-access.sql"
: > "$T/check-deployment-settings.sql"
# A repository script: logs its call, then runs BODY.
repo_script() {
  {
    echo '#!/bin/bash'
    echo "printf '%s\n' \"$1 \$*\" >> \"\$ST_CALLS\""
    printf '%s\n' "$2"
  } > "$T/$1"
  chmod 700 "$T/$1"
}
repo_script running-image-digest.sh '
echo "running_task_definition=arn:aws:ecs:td/app:7"
echo "running_image_digest=$(cat "$ST_STATE/served-digest")"'
# The loop runs until its stop file appears; a stop file that exists at its start is refused.
repo_script request-loop.sh '
stop= out=
while [ $# -gt 0 ]; do case $1 in --until) stop=$2; shift 2 ;; --out) out=$2; shift 2 ;; *) shift ;; esac; done
[ -n "$stop" ] && [ ! -e "$stop" ] && [ -n "$out" ] || { echo "usage"; exit 2; }
: > "$out"
i=0
while [ ! -e "$stop" ] && [ "$i" -lt 400 ]; do sleep 0.05; i=$((i + 1)); done
echo "requests=12 non_2xx=0 first_utc=2026-12-09T00:00:00Z last_utc=2026-12-09T00:00:12Z"'
# PostHog: 0 on the first STUB_PH_AT - 1 polls, then 1; the key must be in the environment.
repo_script posthog-read.sh '
[ "${POSTHOG_PERSONAL_API_KEY:-}" = "$(cat "$ST_STATE/fx-ph")" ] || { echo "ph_query_status=401"; exit 1; }
n=$(cat "$ST_STATE/ph-n" 2> /dev/null || echo 0); n=$((n + 1)); echo $n > "$ST_STATE/ph-n"
if [ "$n" -lt "${STUB_PH_AT:-2}" ]; then echo "ph_exception_events=0"; else echo "ph_exception_events=1"; fi'

# ---- stubs ------------------------------------------------------------------

st_stub aws '
case "$1 $2" in
  "sts get-caller-identity") echo 471112560111 ;;
  "ecr describe-images")
    case "$*" in
      *"imageDigest=$SC_DR"*) echo "$SC_TR" ;;
      *"imageDigest=$SC_DP"*) echo "$SC_TP" ;;
      *"imageTag=$SC_TP"*) echo "$SC_DP" ;;
      *imageTag=*) echo "ImageNotFoundException" >&2; exit 254 ;;
      *) printf "%s\t%s\n%s\t%s\n" "$SC_TR" "$SC_DR" "$SC_TP" "$SC_DP" ;;
    esac ;;
  "ecs wait")
    n=$(cat "$ST_STATE/wait-n" 2> /dev/null || echo 0); n=$((n + 1)); echo $n > "$ST_STATE/wait-n"
    [ "${STUB_WAIT_FAIL_AT:-0}" = "$n" ] && exit 255
    exit 0 ;;
  "logs start-query")
    if [ "${STUB_LOGS_NOT_FOUND:-}" = yes ]; then
      echo "An error occurred (ResourceNotFoundException) when calling the StartQuery operation: Log group does not exist" >&2
      exit 254
    fi
    case "$*" in *"base locale is"*) echo q-base ;; *) echo q-1 ;; esac ;;
  "logs get-query-results")
    case "$*" in
      *q-base*) echo "{\"status\":\"Complete\",\"results\":[[{\"field\":\"n\",\"value\":\"${STUB_BASE_N:-0}\"}]]}" ;;
      *) echo "{\"status\":\"Complete\",\"results\":[[{\"field\":\"attributes.app\",\"value\":\"voter\"},{\"field\":\"n\",\"value\":\"${STUB_CW_N:-1}\"}]]}" ;;
    esac ;;
  *) echo "aws stub: unknown $*" >&2; exit 97 ;;
esac'

# terraform: the service runs the digest in served-digest; a plan with that
# digest has no changes, any other replaces the task definition and updates
# the service. STUB_PLAN_EXTRA=rollback|restore adds a third change to that
# plan, STUB_APPLY_FAIL=rollback|restore fails that apply.
st_stub terraform '
case $1 in -chdir=*) shift ;; esac
sub=$1
last=
for a in "$@"; do last=$a; done
kind_of() { if [ "$1" = "$SC_DR" ]; then echo restore; else echo rollback; fi; }
case $sub in
  version) echo "Terraform v1.17.2" ;;
  init) case " $* " in *" -lockfile=readonly "*) ;; *) exit 96 ;; esac ;;
  output)
    case "$*" in
      *"-raw cluster_name"*) printf openvaa-staging ;;
      *"-raw service_name"*) printf openvaa-staging-frontend ;;
      *"-raw log_group_name"*) printf /openvaa/staging/frontend ;;
      *) exit 1 ;;
    esac ;;
  plan)
    out= dig= det=no
    for a in "$@"; do
      case $a in -out=*) out=${a#-out=} ;; image_digest=*) dig=${a#image_digest=} ;; -detailed-exitcode) det=yes ;; esac
    done
    [ -n "$out" ] && echo "$dig" > "$out"
    if [ "$dig" = "$(cat "$ST_STATE/served-digest")" ]; then echo "No changes."; exit 0; fi
    echo "Plan: 1 to add, 1 to change, 1 to destroy."
    [ "$det" = yes ] && exit 2
    exit 0 ;;
  show)
    kind=$(kind_of "$(cat "$last")")
    extra=
    [ "${STUB_PLAN_EXTRA:-}" = "$kind" ] && extra=",{\"address\":\"module.frontend.aws_appautoscaling_target.app\",\"change\":{\"actions\":[\"update\"]}}"
    echo "{\"resource_changes\":[{\"address\":\"module.frontend.aws_ecs_task_definition.app\",\"change\":{\"actions\":[\"delete\",\"create\"]}},{\"address\":\"module.frontend.aws_ecs_service.app\",\"change\":{\"actions\":[\"update\"]}},{\"address\":\"module.frontend.aws_lb.app\",\"change\":{\"actions\":[\"no-op\"]}}$extra]}" ;;
  apply)
    dig=$(cat "$last")
    [ "${STUB_APPLY_FAIL:-}" = "$(kind_of "$dig")" ] && exit 1
    echo "$dig" > "$ST_STATE/served-digest" ;;
  *) exit 97 ;;
esac'

st_stub gh '
case "$*" in
  *"run list"*) echo "${STUB_ACTIVE:-0}" ;;
  *) exit 97 ;;
esac'

st_stub git '
case "$*" in
  *"check-ignore"*) [ "${STUB_IGNORED:-}" = yes ] ;;
  *"rev-parse --show-toplevel"*) echo "$SITTING_ROOT" ;;
  *"/downstream"*"rev-parse HEAD"*) echo "$SC_DOWNSTREAM" ;;
  *"rev-parse HEAD"*) echo "$SC_UPSTREAM" ;;
  *) exit 97 ;;
esac'

# curl: /api/health serves the tag of served-digest; /en and the sign-in page
# embed the fetched settings as escaped JSON, with underMaintenance as stored
# (false with STUB_NOT_SERVED=yes; absent on a closed project); the client error endpoint
# answers 204, or 403 first without Sec-Fetch-Site (STUB_POST_403_FIRST=yes);
# the Management API answers the pooler. Headers sent on standard input are kept.
# A config on standard input (-K -) gives the url and headers. The email sign-in
# form answers 400, or 429 from attempt STUB_EMAIL_429_FROM on; the code sign-in
# of account-access answers invalid-credentials, or 429 from STUB_CODE_429_FROM
# on; identity-callback answers 401 refused. Every method and url is kept in
# curl-urls; the passwords and codes a body carried are kept in the state only.
st_stub curl '
out=/dev/null wfmt= url= method=GET stdin=no hdrs= data= cfg=no
while [ $# -gt 0 ]; do
  case $1 in
    -o) out=$2; shift 2 ;;
    -w) wfmt=$2; shift 2 ;;
    -X) method=$2; shift 2 ;;
    -H) if [ "$2" = @- ]; then stdin=yes; else hdrs="$hdrs|$2"; fi; shift 2 ;;
    -K) [ "$2" = - ] && cfg=yes; shift 2 ;;
    --data-binary) data=$2; shift 2 ;;
    -m) shift 2 ;;
    http*) url=$1; shift ;;
    *) shift ;;
  esac
done
[ "$stdin" = yes ] && cat >> "$ST_STATE/curl-stdin"
if [ "$cfg" = yes ]; then
  cat > "$ST_STATE/curl-cfg"
  url=$(sed -n "s/^url = \"\(.*\)\"$/\1/p" "$ST_STATE/curl-cfg")
  while IFS= read -r h; do hdrs="$hdrs|$h"; done < <(sed -n "s/^header = \"\(.*\)\"$/\1/p" "$ST_STATE/curl-cfg")
fi
body_in=
case $data in @*) body_in=$(cat "${data#@}") ;; esac
echo "$method $url" >> "$ST_STATE/curl-urls"
code=200 body=
maint=$(cat "$ST_STATE/maint" 2> /dev/null || echo false)
title="OpenVAA"
case $url in
  */api/health)
    d=$(cat "$ST_STATE/served-digest")
    if [ "$d" = "$SC_DR" ]; then t=$SC_TR; else t=$SC_TP; fi
    body="{\"status\":\"ok\",\"build\":\"$t\"}" ;;
  */en/contestant/login | */en)
    m=$maint
    [ "${STUB_NOT_SERVED:-}" = yes ] && m=false
    if [ "${STUB_OPEN:-true}" = true ]; then
      settings="{\\\"access\\\": {\\\"underMaintenance\\\": $m}}"
    else
      settings="{\\\"contestantApp\\\": {}}"
    fi
    body="<html><head>
<title>$title</title></head><script type=\"application/json\" data-sveltekit-fetched>{\"body\":\"[{\\\"settings\\\":$settings}]\"}</script></html>" ;;
  */contestant/login/email)
    printf "%s\n" "$body_in" | sed -n "s/.*password=\([^&]*\).*/\1/p" >> "$ST_STATE/seen-passwords"
    printf "%s\n" "$body_in" | sed -n "s/^email=\([^&]*\)&.*/\1/p" >> "$ST_STATE/seen-emails"
    echo "$method $hdrs" >> "$ST_STATE/email-posts"
    n=$(cat "$ST_STATE/email-n" 2> /dev/null || echo 0); n=$((n + 1)); echo $n > "$ST_STATE/email-n"
    code=400
    body="<html><title>Sign in</title></html>"
    if [ -n "${STUB_EMAIL_429_FROM:-}" ] && [ "$n" -ge "$STUB_EMAIL_429_FROM" ]; then code=429; fi ;;
  "https://$SC_REF.supabase.co/functions/v1/account-access")
    printf "%s" "$body_in" | jq -r .password >> "$ST_STATE/seen-passwords"
    printf "%s" "$body_in" | jq -r .code >> "$ST_STATE/codes-seen"
    printf "%s" "$body_in" | jq -r "[.operation, .project_id] | join(\" \")" >> "$ST_STATE/code-ops"
    n=$(cat "$ST_STATE/code-n" 2> /dev/null || echo 0); n=$((n + 1)); echo $n > "$ST_STATE/code-n"
    body="{\"result\":\"invalid-credentials\"}"
    if [ -n "${STUB_CODE_429_FROM:-}" ] && [ "$n" -ge "$STUB_CODE_429_FROM" ]; then
      code=429; body="{\"error\":\"too-many-requests\"}"
    fi ;;
  https://*.supabase.co/functions/v1/identity-callback)
    echo "$method $hdrs" >> "$ST_STATE/callback-posts"
    code=401; body="{\"result\":\"refused\"}" ;;
  */api/client-error)
    echo "$method $hdrs" >> "$ST_STATE/posts"
    code=204
    if [ "${STUB_POST_403_FIRST:-}" = yes ]; then
      case $hdrs in *"Sec-Fetch-Site: same-origin"*) ;; *) code=403 ;; esac
    fi ;;
  https://api.supabase.com/v1/projects/*/config/database/pooler)
    body="[{\"database_type\":\"PRIMARY\",\"db_host\":\"aws-0-eu-north-1.pooler.supabase.com\"}]" ;;
  https://api.supabase.com/v1/projects/*/api-keys[?]reveal=false)
    body="[{\"type\":\"secret\",\"api_key\":\"sb_secret_masked\"},{\"type\":\"publishable\",\"api_key\":\"${STUB_PUB:-}\"}]" ;;
  *) code=404 ;;
esac
[ -n "$body" ] && [ "$out" != /dev/null ] && printf "%s" "$body" > "$out"
[ "$wfmt" = "%{http_code}" ] && printf "%s" "$code"
exit 0'

# psql: select 1, show default_transaction_read_only, the settings command (-f)
# over an in-memory underMaintenance, the deployment settings check and the
# carried reads (a file under the run's scratch directory); STUB_OPEN gives
# open_for_voters. Each call's PGOPTIONS and whether CONTESTANT_ACCESS_SET was
# in its environment are kept in psql-env; the server refuses a write in a
# read-only transaction as a real one would.
st_stub psql '
sql= file= ro_set=
while [ $# -gt 0 ]; do
  case $1 in
    -c) case $2 in "set default_transaction_read_only = on") ro_set=on ;; *) sql=$2 ;; esac; shift 2 ;;
    -f) file=$2; shift 2 ;;
    -v) shift 2 ;;
    *) shift ;;
  esac
done
printf "opts=%s cas=%s\n" "${PGOPTIONS:-}" "${CONTESTANT_ACCESS_SET+set}" >> "$ST_STATE/psql-env"
[ "${PGPASSWORD:-}" = "$(cat "$ST_STATE/fx-pg")" ] || { echo "no PGPASSWORD" >&2; exit 2; }
printf "%s@%s:%s/%s sslmode=%s\n" "${PGUSER:-}" "${PGHOST:-}" "${PGPORT:-}" "${PGDATABASE:-}" "${PGSSLMODE:-}" >> "$ST_STATE/pg-conn"
ro=$(printf "%s" "${PGOPTIONS:-}" | grep -o "default_transaction_read_only=[a-z]*" | tail -n 1 | cut -d= -f2)
[ "${STUB_POOLER_DROPS_OPTIONS:-}" = yes ] && ro=
[ -n "$ro_set" ] && ro=$ro_set
if [ -n "$file" ]; then
  case $file in
    */contestant-access.sql) ;;
    */check-deployment-settings.sql) echo "access_caller_max=40"; exit 0 ;;
    */carry.sql)
      [ "${PUBLIC_PROJECT_ID:-}" = "$SC_PROD_PROJECT" ] || { echo "no project" >&2; exit 3; }
      grep -q "projects" "$file" && echo "default_locale=fi"
      grep -q "translationOverrides" "$file" && echo "app_name_override=true"
      exit 0 ;;
    *) exit 97 ;;
  esac
  case ${PUBLIC_PROJECT_ID:-} in "$SC_PROJECT" | "$SC_PROD_PROJECT") ;; *) echo "contestant-access: no project" >&2; exit 3 ;; esac
  echo "${CONTESTANT_ACCESS_SET:-read} ${PGOPTIONS:-}" >> "$ST_STATE/settings-calls"
  m=$(cat "$ST_STATE/maint" 2> /dev/null || echo false)
  o=${STUB_OPEN:-true}
  lines() {
    echo "${1}contestant_app=true source=default"
    echo "${1}contestant_editing=open source=default"
    echo "${1}under_maintenance=$2 source=stored"
    echo "${1}candidate_registration_modes=email,code source=stored"
  }
  if [ -z "${CONTESTANT_ACCESS_SET:-}" ]; then
    lines "" "$m"
    echo "open_for_voters=$o"
    exit 0
  fi
  [ "$ro" = on ] && { echo "ERROR: cannot execute UPDATE in a read-only transaction" >&2; exit 3; }
  case $CONTESTANT_ACCESS_SET in underMaintenance=true | underMaintenance=false) ;; *) exit 3 ;; esac
  new=${CONTESTANT_ACCESS_SET#underMaintenance=}
  lines before_ "$m"
  echo "$new" > "$ST_STATE/maint"
  lines after_ "$new"
  echo "open_for_voters=$o"
  if [ "$m" = "$new" ]; then echo "changed=no"; else echo "changed=yes"; fi
  exit 0
fi
case $sql in
  "select 1") echo 1 ;;
  "show default_transaction_read_only") echo "${ro:-off}" ;;
  *) echo "psql stub: unknown $sql" >&2; exit 97 ;;
esac'

# security: the PostHog read key, present with STUB_KEYCHAIN=yes.
st_stub security '
[ "${STUB_KEYCHAIN:-}" = yes ] || { echo "The specified item could not be found in the keychain." >&2; exit 44; }
case " $* " in
  *" -s openvaa-staging-posthog-read "*" -w "*) cat "$ST_STATE/fx-ph"; echo ;;
  *) exit 44 ;;
esac'

# node: the conformance probe. It needs the two Supabase names, reaches the
# catalog through psql (the stub, so the call's environment is kept), and
# reports a finding naming the production ref with STUB_PROBE_FAIL=yes.
st_stub node '
case "$*" in
  *"infra/scripts/probe-hosted.mjs --root "*)
    [ -n "${SUPABASE_ACCESS_TOKEN:-}" ] && [ -n "${SUPABASE_PUBLISHABLE_KEY:-}" ] || { echo "COULD NOT RUN management: no token"; exit 2; }
    "${PROBE_PSQL:-psql}" -X -w -A -t -q -c "select 1" > /dev/null 2>&1 || { echo "COULD NOT RUN catalog: psql"; exit 2; }
    echo "PASS management.preflight"
    echo "PASS auth.other-settings"
    if [ "${STUB_PROBE_FAIL:-}" = yes ]; then
      echo "FAIL functions.deployed: account-access is not deployed on $SC_PROD_REF"
      echo "NOTE key-model: issued publishable/default; legacy keys disabled"
      exit 1
    fi
    echo "NOTE key-model: issued publishable/default; legacy keys disabled"
    exit 0 ;;
  *) exit 97 ;;
esac'
st_stub openssl 'exit 97'
st_stub docker 'exit 97'

st_require aws terraform gh git curl psql security node openssl docker

# ---- helpers ----------------------------------------------------------------

export SITTING_ROOT=$ST_REPO
export SITTING_SCRIPTS=$T SITTING_NO_WAIT=1
REC_DIR=$ST_SCRATCH/records
mkdir -p "$REC_DIR"

fresh_state() {
  rm -f "$ST_STATE/curl-stdin" "$ST_STATE/pg-conn" "$ST_STATE/settings-calls" "$ST_STATE/posts" \
    "$ST_STATE/wait-n" "$ST_STATE/ph-n" "$ST_STATE/curl-urls" "$ST_STATE/curl-cfg" "$ST_STATE/seen-passwords" \
    "$ST_STATE/seen-emails" "$ST_STATE/email-posts" "$ST_STATE/email-n" "$ST_STATE/codes-seen" \
    "$ST_STATE/code-ops" "$ST_STATE/code-n" "$ST_STATE/callback-posts" "$ST_STATE/psql-env"
  echo false > "$ST_STATE/maint"
  echo "$DIGEST_R" > "$ST_STATE/served-digest"
  unset STUB_OPEN STUB_NOT_SERVED STUB_PLAN_EXTRA STUB_APPLY_FAIL STUB_WAIT_FAIL_AT STUB_ACTIVE STUB_IGNORED \
    STUB_KEYCHAIN STUB_POST_403_FIRST STUB_PH_AT STUB_CW_N STUB_EMAIL_429_FROM STUB_CODE_429_FROM \
    SMOKE_CONTESTANT_EMAIL STUB_PROBE_FAIL STUB_LOGS_NOT_FOUND STUB_BASE_N CONTESTANT_ACCESS_SET PGOPTIONS \
    SUPABASE_PUBLISHABLE_KEY PGHOSTADDR PGSERVICE
  export SITTING_ROOT=$ST_REPO
  unset SITTING_TTY
}
# Attended: the connection and the PostHog key in the shell's environment.
attended_env() {
  export PGHOST=aws-0-eu-north-1.pooler.supabase.com PGPORT=5432 PGUSER=postgres.$REF PGDATABASE=postgres
  export PGPASSWORD=$FX_PG POSTHOG_PERSONAL_API_KEY=$FX_PH
  unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD PGSSLMODE PGSSLROOTCERT
}
# Unattended: no secret in the environment, and no terminal (opening one would fail).
unattended_env() {
  unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD PGHOST PGPORT PGUSER PGDATABASE PGPASSWORD PGSSLMODE \
    PGSSLROOTCERT POSTHOG_PERSONAL_API_KEY FIXTURE_UNLISTED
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
    printf 'SUPABASE_DB_PASSWORD=%s\n' "$FX_PG"
    printf 'POSTHOG_PERSONAL_API_KEY=%s\n' "$FX_PH"
    printf 'FIXTURE_UNLISTED=%s\n' "$FX_OTHER"
  } > "$SF"
  for n in "$@"; do
    grep -v "^$n=" "$SF" > "$SF.tmp"
    cat "$SF.tmp" > "$SF"
    rm -f "$SF.tmp"
  done
  chmod 600 "$SF"
}
REC=
rec_new() { REC=$REC_DIR/$1.txt; rm -f "$REC"; }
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
# A record of a rehearsal that passed step 0.
rec_prepared() {
  rec_new "$1"
  {
    echo "part=rehearsal started=2026-12-09T00:00:00Z"
    echo "CLUSTER=openvaa-staging"
    echo "SERVICE=openvaa-staging-frontend"
    echo "LOG_GROUP=/openvaa/staging/frontend"
    echo "REPOSITORY=openvaa-frontend"
    echo "STAGING_PROJECT_ID=$PROJECT"
    echo "OPEN_FOR_VOTERS=${2:-true}"
    echo "step0_done=yes"
  } > "$REC"
}
# A record of a rehearsal that ran to its end and posted the client error.
rec_rehearsed() {
  rec_prepared "$1"
  {
    echo "step3_date=2026-12-09T00:10:00Z"
    echo "PROBE=probe-210-abcdefghijkl"
    echo "CLIENT_ERROR_POST=204 header=origin"
    echo "CW_CLIENT_ERRORS=1"
    echo "PH_EXCEPTION_EVENTS=not-read reason=no-key"
    echo "part=rehearsal done=2026-12-09T00:11:00Z"
  } >> "$REC"
}
# The record's last value of KEY.
rec_last() { sed -n "s/^$1=//p" "$REC" | tail -n 1; }
count_calls() { grep -cE -- "$1" "$ST_CALLS"; }
CODES=$ST_SCRATCH/secrets/budget-codes.txt
# The four fixture codes, one per line, mode 600, outside the working tree.
codes_file() {
  mkdir -p "$(dirname "$CODES")"
  printf '%s\n' "$FX_CODE1" "$FX_CODE2" "$FX_CODE3" "$FX_CODE4" > "$CODES"
  chmod 600 "$CODES"
}
# Attended staging-auth: the smoke contestant's address in the shell, no PG*.
auth_env() {
  unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD PGHOST PGPORT PGUSER PGDATABASE PGPASSWORD PGSSLMODE \
    PGSSLROOTCERT POSTHOG_PERSONAL_API_KEY
  export SMOKE_CONTESTANT_EMAIL=$FX_EMAIL
}
# No password a body carried, no code and no address in the output, the record or the call log.
no_budget_secret() {
  local v f found=0
  if [ -s "$ST_STATE/seen-passwords" ]; then
    while IFS= read -r v; do
      [ -n "$v" ] || continue
      for f in "$ST_OUT" "$REC" "$ST_CALLS"; do [ -f "$f" ] && grep -qF -- "$v" "$f" && found=$((found + 1)); done
    done < "$ST_STATE/seen-passwords"
  fi
  for v in $FX_CODE1 $FX_CODE2 $FX_CODE3 $FX_CODE4 $FX_EMAIL; do
    for f in "$ST_OUT" "$REC" "$ST_CALLS"; do [ -f "$f" ] && grep -qF -- "$v" "$f" && found=$((found + 1)); done
  done
  st_check "no sign-in password, code or address in the output, record or call log (0 found)" test "$found" = 0
}
DOWN=$ST_SCRATCH/downstream/infra/envs/nuorten-2027/supabase
# The downstream root: its terraform.tfvars names the production ref and project id ($1 and $2).
downstream_root() {
  mkdir -p "$DOWN"
  {
    echo "project_ref       = \"${1:-$PROD_REF}\""
    echo "public_origin     = \"https://production.example.invalid\""
    echo "public_project_id = \"${2:-$PROD_PROJECT}\""
  } > "$DOWN/terraform.tfvars"
}
# Attended production: the session pooler of the production ref, the two
# Supabase names, and a shell that sets a settings value and a writable
# transaction, both of which the part must override.
prod_env() {
  export PGHOST=aws-0-eu-north-1.pooler.supabase.com PGPORT=5432 PGUSER=postgres.$PROD_REF PGDATABASE=postgres
  export PGPASSWORD=$FX_PG SUPABASE_ACCESS_TOKEN=$FX_TOKEN SUPABASE_PUBLISHABLE_KEY=$FX_PUB
  export CONTESTANT_ACCESS_SET=contestantApp=false PGOPTIONS="-c default_transaction_read_only=off"
  unset SUPABASE_DB_PASSWORD PGSSLMODE PGSSLROOTCERT POSTHOG_PERSONAL_API_KEY SMOKE_CONTESTANT_EMAIL PGHOSTADDR PGSERVICE
  export SITTING_TTY=$ST_SCRATCH/no-such-terminal
  st_tty
}
# No production ref or project id in the output, the record or the call log.
no_production_id() {
  local f found=0
  for f in "$ST_OUT" "$REC" "$ST_CALLS"; do
    [ -f "$f" ] && grep -qF -e "$PROD_REF" -e "$PROD_PROJECT" "$f" && found=$((found + 1))
  done
  st_check "no production ref or project id in the output, record or call log (0 found)" test "$found" = 0
}
# Nothing but reads reached the production project.
no_production_call() {
  st_assert_not_called "^(psql|curl|node|aws|terraform|gh) "
}
# The number of lines of a state file, 0 when it is absent.
seen_n() { [ -f "$ST_STATE/$1" ] && wc -l < "$ST_STATE/$1" | tr -d " " || echo 0; }
maint_is() { st_check "staging's underMaintenance is $1 at the end" test "$(cat "$ST_STATE/maint")" = "$1"; }
served_is() { st_check "the service runs $2 at the end" test "$(cat "$ST_STATE/served-digest")" = "$1"; }
run() { st_run "$1" "$SESSION" "${@:2}"; }

# ---- cases --------------------------------------------------------------------

case_rehearsal_unattended_end_to_end() {
  st_scenario rehearsal-unattended-end-to-end
  fresh_state
  unattended_env
  secrets_file
  rec_new unattended
  echo "part=earlier started=2026-12-08T00:00:00Z" > "$REC"
  run unattended --part rehearsal --record "$REC" --secrets-file "$SF"
  st_assert_status 0
  st_check "the record was appended to, not truncated" test "$(head -n 1 "$REC")" = "part=earlier started=2026-12-08T00:00:00Z"
  rec_has_re "^part=rehearsal started=20[0-9-]+T[0-9:]+Z$"
  rec_has "UNATTENDED=yes secrets_from_file=3 secrets_derived=PGPASSWORD,PGHOST,PGUSER,PGPORT,PGDATABASE,PGSSLMODE"
  for n in 0 1 2 3; do rec_has_re "^step${n}_date=20[0-9-]+T[0-9:]+Z$"; done
  for n in 1 2 3; do rec_has "step${n}_confirmed=y unattended=yes"; done
  rec_has "ACCOUNT_OK=yes"
  rec_has "NO_RUN_ACTIVE=yes"
  rec_has "PG_REF_OK=yes"
  rec_has "STAGING_UNDER_MAINTENANCE=false source=stored"
  rec_has "OPEN_FOR_VOTERS=true"
  rec_has "SERVED_BUILD_START=$TAG_R"
  rec_has "MAINTENANCE_ON=yes"
  rec_has "MAINTENANCE_SERVED_EN=true"
  rec_has "MAINTENANCE_SERVED_SIGNIN=true"
  rec_has "MAINTENANCE_OFF=yes"
  rec_has "MAINTENANCE_SERVED_EN_AFTER=false"
  rec_has "MAINTENANCE_SERVED_SIGNIN_AFTER=false"
  rec_has "health_during=200"
  rec_has "RUNNING_DIGEST=$DIGEST_R"
  rec_has "RUNNING_TAG=$TAG_R"
  rec_has "ROLLBACK_TARGET_DIGEST=$DIGEST_P"
  rec_has "ROLLBACK_TARGET_TAG=$TAG_P"
  rec_has "ROLLBACK_TARGET_SOURCE=registry-newest-other"
  rec_has "rollback_change=delete-create module.frontend.aws_ecs_task_definition.app"
  rec_has "rollback_change=update module.frontend.aws_ecs_service.app"
  rec_has "LOOP_ROLLBACK=requests=12 non_2xx=0 first_utc=2026-12-09T00:00:00Z last_utc=2026-12-09T00:00:12Z"
  rec_has "ROLLBACK_BUILD_SERVED=$TAG_P"
  rec_has_re "^ROLLBACK_SECONDS=[0-9]+$"
  rec_has "ROLLBACK_APPLIED=yes"
  rec_has "RESTORE_BUILD_SERVED=$TAG_R"
  rec_has_re "^LOOP_RESTORE=requests=12 non_2xx=0 "
  rec_has "RESTORE_PLAN=No changes"
  rec_has "RESTORE_DONE=yes by=2"
  rec_has_re "^PROBE=probe-210-[a-z]{12}$"
  rec_has "CLIENT_ERROR_POST=204 header=origin"
  rec_has "CW_CLIENT_ERRORS=1"
  rec_has "CW_APP=voter"
  rec_has "PH_EXCEPTION_EVENTS=1"
  rec_has "PH_POLLS=2"
  rec_has_re "^PH_FIRST_SEEN_SECONDS=[0-9]+$"
  rec_has_re "^part=rehearsal done="
  rec_not "^GATE_FAIL|^RESTORE_PENDING|^TRAP_"
  st_check "two applies: the rollback and the restore" test "$(count_calls '^terraform .* apply ')" = 2
  st_assert_called "^terraform -chdir=[^ ]*/infra/envs/staging/aws plan .*image_digest=$DIGEST_P"
  st_assert_called "^terraform -chdir=[^ ]* plan .*-detailed-exitcode -var image_digest=$DIGEST_R"
  st_assert_called "^terraform -chdir=[^ ]* init .*-lockfile=readonly"
  st_assert_called "^running-image-digest.sh --cluster openvaa-staging --service openvaa-staging-frontend"
  st_assert_called "^request-loop.sh --url https://staging.openvaa.org/api/health "
  st_assert_called "^posthog-read.sh --project 347462 --mode exception-count --probe probe-210-[a-z]{12} --since "
  st_assert_called "^curl .*-H Origin: https://staging.openvaa.org .*https://staging.openvaa.org/api/client-error"
  st_assert_called "^curl -sS -L --max-redirs 5 .*https://staging.openvaa.org/en$"
  st_assert_called "^curl -sS -L --max-redirs 5 .*https://staging.openvaa.org/en/contestant/login$"
  st_assert_called "^aws logs start-query --log-group-name /openvaa/staging/frontend .*filter msg = \"Client error\" and attributes.clientBuild = \"probe-210-[a-z]{12}\" \| stats count\(\) as n by attributes.app"
  st_assert_not_called "Sec-GPC|sec-gpc"
  st_assert_not_called "^terraform .* output -json"
  st_assert_not_called "^(node|openssl|docker|security) "
  st_check "the settings read ran read-only" grep -qxF "read -c default_transaction_read_only=on" "$ST_STATE/settings-calls"
  st_check "the settings calls were read, true, false" \
    test "$(cut -d' ' -f1 "$ST_STATE/settings-calls" | tr '\n' ' ')" = "read underMaintenance=true underMaintenance=false "
  st_check "psql used the session pooler derived from the Management API" \
    grep -qxF "postgres.$REF@aws-0-eu-north-1.pooler.supabase.com:5432/postgres sslmode=verify-full" "$ST_STATE/pg-conn"
  st_check "the token reached curl on standard input" grep -qF "Authorization: Bearer $FX_TOKEN" "$ST_STATE/curl-stdin"
  st_assert_out "Step 1: y (unattended)"
  st_assert_not_out "Type y to"
  maint_is false
  served_is "$DIGEST_R" R
  st_assert_no_secret $SECRETS
  rec_no_secret
  st_assert_scratch_gone
}

case_closed_project_expectation() {
  st_scenario closed-project-uses-the-closed-expectation
  fresh_state
  attended_env
  export STUB_OPEN=false
  st_tty y y y y
  rec_new closed
  run closed --part rehearsal --record "$REC"
  st_assert_status 0
  rec_has "UNATTENDED=no"
  rec_has "OPEN_FOR_VOTERS=false"
  rec_has "MAINTENANCE_SERVED_SIGNIN=absent"
  rec_has "MAINTENANCE_SERVED_EN=absent"
  rec_has "MAINTENANCE_SERVED_SIGNIN_AFTER=absent"
  rec_has "MAINTENANCE_ANON_CLOSED_PROJECT=not-shown"
  rec_has "MAINTENANCE_OFF=yes"
  rec_has "step1_confirmed=y"
  rec_has "RESTORE_DONE=yes by=2"
  rec_has "PH_EXCEPTION_EVENTS=1"
  maint_is false
  st_assert_no_secret $SECRETS
  rec_no_secret
}

case_rollback_plan_with_a_third_change() {
  st_scenario rollback-plan-with-a-third-change-stops-step-2
  fresh_state
  unattended_env
  secrets_file
  export STUB_PLAN_EXTRA=rollback
  rec_prepared plan3
  run plan3 --part rehearsal --record "$REC" --from 2 --secrets-file "$SF"
  st_assert_status 3
  rec_has "rollback_change=update module.frontend.aws_appautoscaling_target.app"
  rec_has "GATE_FAIL step=2 reason=plan-changes-more-than-the-task-definition"
  rec_not "^ROLLBACK_APPLY_STARTED|^RESTORE_PENDING|^TRAP_DIGEST"
  st_assert_not_called "^terraform .* apply "
  served_is "$DIGEST_R" R
}

case_trap_switches_maintenance_off() {
  st_scenario trap-switches-maintenance-off-after-a-gate-between-the-writes
  fresh_state
  unattended_env
  secrets_file
  export STUB_NOT_SERVED=yes
  rec_prepared maint
  run maint --part rehearsal --record "$REC" --from 1 --secrets-file "$SF"
  st_assert_status 3
  rec_has "MAINTENANCE_ON=yes"
  rec_has "MAINTENANCE_SERVED_EN=false"
  rec_has "GATE_FAIL step=1 reason=maintenance-not-served"
  rec_has "TRAP_MAINTENANCE=restoring"
  rec_has "MAINTENANCE_OFF=yes by=trap"
  rec_not "^RESTORE_PENDING|^MAINTENANCE_RESTORE_PENDING"
  st_check "the settings calls were true, then false by the trap" \
    test "$(cut -d' ' -f1 "$ST_STATE/settings-calls" | tr '\n' ' ')" = "underMaintenance=true underMaintenance=false "
  maint_is false
  st_assert_not_called "running-image-digest|^terraform "
}

case_trap_restores_the_digest() {
  st_scenario trap-restores-the-digest-after-a-gate-after-the-rollback-apply
  fresh_state
  unattended_env
  secrets_file
  export STUB_WAIT_FAIL_AT=1
  rec_prepared restore
  run restore --part rehearsal --record "$REC" --from 2 --secrets-file "$SF"
  st_assert_status 3
  rec_has "ROLLBACK_APPLY_EXIT=0"
  rec_has "GATE_FAIL step=2 reason=rollback-not-stable"
  rec_has "TRAP_DIGEST=restoring"
  rec_has "restore_change=delete-create module.frontend.aws_ecs_task_definition.app"
  rec_has "RESTORE_APPLY_EXIT=0"
  rec_has "RESTORE_BUILD_SERVED=$TAG_R"
  rec_has "RESTORE_PLAN=No changes"
  rec_has "RESTORE_DONE=yes by=trap"
  rec_not "^RESTORE_PENDING"
  st_check "two applies: the rollback and the trap's restore" test "$(count_calls '^terraform .* apply ')" = 2
  served_is "$DIGEST_R" R
}

case_trap_pending_when_the_restore_plan_differs() {
  st_scenario trap-applies-nothing-when-the-restore-plan-differs
  fresh_state
  unattended_env
  secrets_file
  export STUB_PLAN_EXTRA=restore
  rec_prepared differs
  run differs --part rehearsal --record "$REC" --from 2 --secrets-file "$SF"
  st_assert_status 3
  rec_has "ROLLBACK_APPLIED=yes"
  rec_has "RESTORE_PLAN_DIFFERS=yes by=2"
  rec_has "GATE_FAIL step=2 reason=restore"
  rec_has "TRAP_DIGEST=applies-nothing rollback_apply_exit=0 restore_apply_exit=none restore_plan_differs=yes"
  rec_has "RESTORE_PENDING=yes"
  rec_not "^RESTORE_DONE"
  st_check "one apply: the rollback only" test "$(count_calls '^terraform .* apply ')" = 1
  st_assert_out "restore it by hand"
  st_assert_out "image_digest=$DIGEST_R"
  served_is "$DIGEST_P" P
}

case_trap_pending_after_a_failed_apply() {
  st_scenario trap-applies-nothing-after-a-failed-apply
  fresh_state
  unattended_env
  secrets_file
  export STUB_APPLY_FAIL=rollback
  rec_prepared failed
  run failed --part rehearsal --record "$REC" --from 2 --secrets-file "$SF"
  st_assert_status 3
  rec_has "ROLLBACK_APPLY_EXIT=1"
  rec_has "GATE_FAIL step=2 reason=rollback-apply"
  rec_has "TRAP_DIGEST=applies-nothing rollback_apply_exit=1 restore_apply_exit=none restore_plan_differs=no"
  rec_has "RESTORE_PENDING=yes"
  st_check "one apply: the failed rollback only" test "$(count_calls '^terraform .* apply ')" = 1
  st_assert_not_called "^terraform .* plan .*image_digest=$DIGEST_R"
}

case_trap_pending_after_a_failed_restore_apply() {
  st_scenario trap-applies-nothing-after-a-failed-restore-apply
  fresh_state
  unattended_env
  secrets_file
  export STUB_APPLY_FAIL=restore
  rec_prepared failed2
  run failed2 --part rehearsal --record "$REC" --from 2 --secrets-file "$SF"
  st_assert_status 3
  rec_has "RESTORE_APPLY_EXIT=1"
  rec_has "GATE_FAIL step=2 reason=restore-apply"
  rec_has "TRAP_DIGEST=applies-nothing rollback_apply_exit=0 restore_apply_exit=1 restore_plan_differs=no"
  rec_has "RESTORE_PENDING=yes"
  st_check "two applies: the rollback and the failed restore" test "$(count_calls '^terraform .* apply ')" = 2
}

case_open_rollback_in_the_record_is_not_read_again() {
  st_scenario a-rollback-open-in-the-record-stops-step-2-before-any-read
  fresh_state
  unattended_env
  secrets_file
  rec_prepared open
  {
    echo "RUNNING_DIGEST=$DIGEST_R"
    echo "RUNNING_TAG=$TAG_R"
    echo "ROLLBACK_APPLY_STARTED=yes"
    echo "ROLLBACK_APPLY_EXIT=1"
    echo "RESTORE_PENDING=yes"
  } >> "$REC"
  echo "$DIGEST_P" > "$ST_STATE/served-digest"
  run open --part rehearsal --record "$REC" --from 2 --secrets-file "$SF"
  st_assert_status 3
  rec_has "GATE_FAIL step=2 reason=rollback-open-in-the-record"
  st_assert_not_called "running-image-digest|^terraform "
  st_check "RESTORE_PENDING=yes is recorded again" test "$(grep -c '^RESTORE_PENDING=yes$' "$REC")" = 2
}

case_client_error_403_then_204() {
  st_scenario client-error-post-403-then-204
  fresh_state
  unattended_env
  secrets_file
  export STUB_POST_403_FIRST=yes
  rec_prepared post
  run post --part rehearsal --record "$REC" --from 3 --secrets-file "$SF"
  st_assert_status 0
  rec_has "client_error_post_first=403"
  rec_has "CLIENT_ERROR_POST=204 header=sec-fetch-site"
  rec_has "CW_CLIENT_ERRORS=1"
  st_check "two posts, the second with Sec-Fetch-Site" test "$(grep -c 'Sec-Fetch-Site: same-origin' "$ST_STATE/posts")" = 1
  st_assert_not_called "Sec-GPC|sec-gpc"
}

case_client_error_not_in_the_log() {
  st_scenario a-client-error-missing-from-the-log-stops-step-3
  fresh_state
  unattended_env
  secrets_file
  export STUB_CW_N=0
  rec_prepared nolog
  run nolog --part rehearsal --record "$REC" --from 3 --secrets-file "$SF"
  st_assert_status 3
  rec_has "CW_CLIENT_ERRORS=0"
  rec_has "cw_polls=10"
  rec_has "GATE_FAIL step=3 reason=client-error-not-in-the-log"
  st_assert_not_called "^posthog-read.sh "
}

case_posthog_without_a_key() {
  st_scenario posthog-without-a-key-is-recorded-not-gated
  fresh_state
  unattended_env
  secrets_file POSTHOG_PERSONAL_API_KEY
  rec_prepared nokey
  run nokey --part rehearsal --record "$REC" --from 3 --secrets-file "$SF"
  st_assert_status 0
  rec_has "PH_EXCEPTION_EVENTS=not-read reason=no-key"
  st_assert_called "^security find-generic-password -s openvaa-staging-posthog-read -w"
  st_assert_not_called "^posthog-read.sh "
}

case_resume_from_2() {
  st_scenario resume-from-2-within-the-part
  fresh_state
  attended_env
  st_tty y y y
  rec_prepared from2
  run from2 --part rehearsal --record "$REC" --from 2
  st_assert_status 0
  rec_has "resumed_from=2"
  rec_has "RESTORE_DONE=yes by=2"
  rec_has "PH_EXCEPTION_EVENTS=1"
  rec_not "^step[01]_date="
  st_assert_not_called "sts get-caller-identity"
  st_assert_not_called "^terraform .* init "
  st_check "the settings command was not called" test ! -e "$ST_STATE/settings-calls"
  rec_no_secret
}

case_from_outside_the_part() {
  st_scenario a-step-outside-the-part-is-refused
  fresh_state
  attended_env
  rec_prepared outside
  run outside --part rehearsal --record "$REC" --from 4
  st_assert_status 2
  st_assert_out "is not a step of the part rehearsal"
  st_check "nothing ran" test ! -s "$ST_CALLS"
}

case_unknown_part() {
  st_scenario unknown-part-is-refused-before-any-call
  fresh_state
  attended_env
  rec_new unknown
  run unknown --part production-now --record "$REC"
  st_assert_status 2
  st_assert_out "unknown part"
  st_check "nothing ran" test ! -s "$ST_CALLS"
  st_check "no record was written" test ! -e "$REC"
}

case_record_inside_the_repository() {
  st_scenario record-inside-the-repository-is-refused
  fresh_state
  attended_env
  REC=$ST_REPO/210-session-selftest-record.txt
  run inside --part rehearsal --record "$REC"
  st_assert_status 2
  st_assert_out "must lie outside the working tree"
  st_check "no record was written in the repository" test ! -e "$REC"
  st_check "nothing ran" test ! -s "$ST_CALLS"
}

case_declined_write() {
  st_scenario attended-declined-write-stops-before-the-switch
  fresh_state
  attended_env
  st_tty n
  rec_prepared declined
  run declined --part rehearsal --record "$REC" --from 1
  st_assert_status 3
  rec_has "GATE_FAIL step=1 reason=operator-declined"
  rec_not "^MAINTENANCE_ON|^TRAP_"
  st_check "the settings command was not called" test ! -e "$ST_STATE/settings-calls"
}

case_secrets_file_mode_644() {
  st_scenario secrets-file-readable-by-others-is-refused
  fresh_state
  unattended_env
  secrets_file
  chmod 644 "$SF"
  rec_new mode
  run mode --part rehearsal --record "$REC" --secrets-file "$SF"
  st_assert_status 2
  st_assert_out "mode 600 or 400"
  st_check "nothing ran" test ! -s "$ST_CALLS"
  st_check "no record was written" test ! -e "$REC"
}

case_secrets_file_inside_the_tree() {
  st_scenario secrets-file-inside-the-tree-and-not-ignored-is-refused
  fresh_state
  unattended_env
  local fake=$ST_SCRATCH/fake-repo saved=$SF
  mkdir -p "$fake/infra/envs/staging/supabase" "$fake/secrets"
  echo "project_ref = \"$REF\"" > "$fake/infra/envs/staging/supabase/terraform.tfvars"
  SF=$fake/secrets/staging-sitting.env
  secrets_file
  export SITTING_ROOT=$fake
  rec_new intree
  run intree --part rehearsal --record "$REC" --secrets-file "$SF"
  st_assert_status 2
  st_assert_out "inside the working tree and not ignored"
  st_assert_called "^git -C .*/fake-repo check-ignore -q .*/fake-repo/secrets/staging-sitting.env$"
  st_assert_not_called "^(aws|terraform|curl|psql|gh) "
  st_check "no record was written" test ! -e "$REC"
  SF=$saved
}

case_secrets_file_substitution_not_run() {
  st_scenario secrets-file-command-substitution-is-not-executed
  fresh_state
  unattended_env
  local mark=$ST_SCRATCH/substitution-ran
  secrets_file SUPABASE_DB_PASSWORD
  {
    printf 'PGPASSWORD=$(touch %s)\n' "$mark"
    printf 'SUPABASE_DB_PASSWORD=`touch %s`\n' "$mark"
    printf 'PGHOST=$(touch %s).example\n' "$mark"
  } >> "$SF"
  run subst --part rehearsal --secrets-check --secrets-file "$SF"
  st_check "the marker file was not created" test ! -e "$mark"
  st_assert_status 2
  st_assert_out "SECRETS_FROM_FILE=5"
  st_assert_out "SECRETS_MISSING=PGUSER"
  st_assert_not_called "^(aws|terraform|psql|gh) "
}

case_secrets_check_names_missing() {
  st_scenario secrets-check-names-the-missing-names
  fresh_state
  unattended_env
  secrets_file SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD
  run missing --part rehearsal --secrets-check --secrets-file "$SF"
  st_assert_status 2
  st_assert_out "SECRETS_MISSING=PGHOST,PGUSER,PGPASSWORD"
  st_assert_no_secret $SECRETS
}

case_deploy_run_active() {
  st_scenario a-deploy-run-active-stops-step-0
  fresh_state
  unattended_env
  secrets_file
  export STUB_ACTIVE=1
  rec_new active
  run active --part rehearsal --record "$REC" --secrets-file "$SF"
  st_assert_status 3
  rec_has "GATE_FAIL step=0 reason=deploy-run-active"
  st_assert_not_called "^terraform .* (plan|apply)"
  st_check "the settings command was not called" test ! -e "$ST_STATE/settings-calls"
}

# ---- the staging-auth part -----------------------------------------------------

case_staging_auth_budget_shared() {
  st_scenario staging-auth-email-half-shared
  fresh_state
  auth_env
  st_tty completed y rate-limited skip
  rec_new auth-shared
  run auth-shared --part staging-auth --budget email --record "$REC"
  st_assert_status 0
  rec_has "UNATTENDED=no"
  rec_has_re "^step4_date=20[0-9-]+T[0-9:]+Z$"
  rec_has "CHECK4_BANK_SIGN_IN=completed"
  rec_has "step5_confirmed=y"
  rec_has "BUDGET_EMAIL_FIRST_CLIENT=0/31"
  rec_has "budget_email_answers=refused:31 rate-limited:0 signed-in:0 other:0"
  rec_has_re "^BUDGET_EMAIL_STARTED=20[0-9-]+T[0-9:]+Z$"
  rec_has "BUDGET_EMAIL_IN_WINDOW=yes"
  rec_has "BUDGET_EMAIL_OTHER_NETWORK=rate-limited"
  rec_has "BUDGET_EMAIL_AUTH_LOG_429=not-read"
  rec_has "BUDGET_EMAIL=shared"
  rec_has_re "^BUDGET_WINDOW_END=20[0-9-]+T[0-9:]+Z$"
  rec_has_re "^part=staging-auth done="
  rec_not "^BUDGET_CODE|^GATE_FAIL"
  st_check "31 email sign-in posts" test "$(seen_n email-posts)" = 31
  st_check "each post carried Origin: https://staging.openvaa.org" \
    test "$(grep -c "^POST .*|Origin: https://staging.openvaa.org" "$ST_STATE/email-posts")" = 31
  st_check "each post named the smoke contestant's address" \
    test "$(sort -u "$ST_STATE/seen-emails")" = "$(printf '%s' "$FX_EMAIL" | sed 's/@/%40/')"
  st_assert_not_called "^curl .*(-L|--location)"
  st_assert_called "^curl .*https://staging.openvaa.org/contestant/login/email$"
  st_assert_out "https://staging.openvaa.org/en/contestant/login"
  st_assert_not_called "^(aws|terraform|psql|gh|node|security) "
  no_budget_secret
  st_assert_no_secret $SECRETS
}

case_staging_auth_budget_per_client() {
  st_scenario staging-auth-code-half-per-client
  fresh_state
  auth_env
  codes_file
  export STUB_CODE_429_FROM=31
  st_tty failed y signed-in skip
  rec_new auth-per-client
  run auth-per-client --part staging-auth --budget code --budget-codes "$CODES" --record "$REC"
  st_assert_status 0
  rec_has "CHECK4_BANK_SIGN_IN=failed"
  rec_has "BUDGET_CODE_FIRST_CLIENT=1/31"
  rec_has "budget_code_answers=refused:30 rate-limited:1 signed-in:0 other:0"
  rec_has "BUDGET_CODE_OTHER_NETWORK=signed-in"
  rec_has "BUDGET_CODE=per-client"
  rec_has_re "^BUDGET_WINDOW_END=20[0-9-]+T[0-9:]+Z$"
  rec_not "^BUDGET_EMAIL"
  st_check "31 code sign-ins" test "$(seen_n codes-seen)" = 31
  st_check "the codes were tried 8, 8, 8 and 7 times" \
    test "$(for c in $FX_CODE1 $FX_CODE2 $FX_CODE3 $FX_CODE4; do grep -cxF "$c" "$ST_STATE/codes-seen"; done | tr '\n' ' ')" = "8 8 8 7 "
  st_check "every body was a code-sign-in of staging's project" \
    test "$(sort -u "$ST_STATE/code-ops")" = "code-sign-in $PROJECT"
  st_check "31 passwords sent, none empty" \
    test "$(seen_n seen-passwords) $(grep -c "^$" "$ST_STATE/seen-passwords")" = "31 0"
  st_assert_called "^curl .*https://$REF.supabase.co/functions/v1/account-access$"
  no_budget_secret
  st_assert_no_secret $SECRETS
}

case_staging_auth_budget_inconclusive() {
  st_scenario staging-auth-both-halves-inconclusive-and-no-codes-file
  fresh_state
  auth_env
  st_tty completed y signed-in no
  rec_new auth-inconclusive
  run auth-inconclusive --part staging-auth --budget both --record "$REC"
  st_assert_status 0
  rec_has "BUDGET_EMAIL_FIRST_CLIENT=0/31"
  rec_has "BUDGET_EMAIL_OTHER_NETWORK=signed-in"
  rec_has "BUDGET_EMAIL_AUTH_LOG_429=no"
  rec_has "BUDGET_EMAIL=inconclusive"
  rec_has "BUDGET_CODE=not-run reason=no-codes-file"
  st_check "no code sign-in was sent" test ! -e "$ST_STATE/codes-seen"
  no_budget_secret
}

case_staging_auth_per_client_by_the_auth_log() {
  st_scenario staging-auth-email-half-per-client-by-the-auth-log
  fresh_state
  auth_env
  st_tty completed y signed-in yes
  rec_new auth-log
  run auth-log --part staging-auth --budget email --record "$REC"
  st_assert_status 0
  rec_has "BUDGET_EMAIL_FIRST_CLIENT=0/31"
  rec_has "BUDGET_EMAIL_AUTH_LOG_429=yes"
  rec_has "BUDGET_EMAIL=per-client"
  no_budget_secret
}

case_staging_auth_budget_none_from_5() {
  st_scenario staging-auth-from-5-with-budget-none
  fresh_state
  auth_env
  st_tty
  rec_new auth-from5
  {
    echo "part=staging-auth started=2026-12-09T00:00:00Z"
    echo "CHECK4_BANK_SIGN_IN=completed"
    echo "step4_done=yes"
  } > "$REC"
  run auth-from5 --part staging-auth --budget none --from 5 --record "$REC"
  st_assert_status 0
  rec_has "resumed_from=5"
  rec_has "BUDGET=not-run reason=settled-by-207-09"
  rec_has_re "^step5_date="
  st_check "step 4 did not run again" test "$(grep -c "^step4_date=" "$REC")" = 0
  rec_not "^step5_confirmed"
  st_check "nothing was sent" test ! -s "$ST_CALLS"
}

case_staging_auth_refuses_a_secrets_file() {
  st_scenario staging-auth-refuses-a-secrets-file-before-opening-it
  fresh_state
  unattended_env
  secrets_file
  rec_new auth-sf
  run auth-sf --part staging-auth --budget none --record "$REC" --secrets-file "$SF"
  st_assert_status 2
  st_assert_out "attended only"
  st_check "nothing ran" test ! -s "$ST_CALLS"
  st_check "no record was written" test ! -e "$REC"
  run auth-sf-missing --part staging-auth --budget none --record "$REC" --secrets-file "$ST_SCRATCH/no-such-file"
  st_assert_status 2
  st_assert_out "attended only"
  st_assert_not_out "cannot read the secrets file"
  run auth-sc --part staging-auth --budget none --secrets-check --secrets-file "$SF"
  st_assert_status 2
  st_assert_out "attended only"
  st_assert_not_out "SECRETS_FROM_FILE"
  st_check "nothing ran" test ! -s "$ST_CALLS"
  auth_env
  run auth-nobudget --part staging-auth --record "$REC"
  st_assert_status 2
  st_assert_out "--budget"
  codes_file
  chmod 644 "$CODES"
  run auth-codes644 --part staging-auth --budget code --budget-codes "$CODES" --record "$REC"
  st_assert_status 2
  st_assert_out "mode 600 or 400"
  st_check "nothing ran" test ! -s "$ST_CALLS"
  st_check "no record was written" test ! -e "$REC"
  st_assert_no_secret $SECRETS
}

case_production_refuses_a_secrets_file() {
  st_scenario production-refuses-a-secrets-file-before-opening-it
  fresh_state
  unattended_env
  secrets_file
  rec_new prod-sf
  run prod-sf --part production --record "$REC" --secrets-file "$SF"
  st_assert_status 2
  st_assert_out "attended only"
  run prod-sf-missing --part production --record "$REC" --secrets-file "$ST_SCRATCH/no-such-file"
  st_assert_status 2
  st_assert_out "attended only"
  st_assert_not_out "cannot read the secrets file"
  run prod-sc --part production --secrets-check --secrets-file "$SF"
  st_assert_status 2
  st_assert_out "attended only"
  st_check "nothing ran" test ! -s "$ST_CALLS"
  st_check "no record was written" test ! -e "$REC"
  st_assert_no_secret $SECRETS
}

# ---- the production part -------------------------------------------------------

case_production_no_write() {
  st_scenario production_no_write
  fresh_state
  prod_env
  downstream_root
  rec_new prod-full
  run prod-full --part production --downstream-root "$DOWN" --record "$REC"
  st_assert_status 0
  rec_has "UNATTENDED=no"
  for n in 6 7 8 9 10 11; do rec_has_re "^step${n}_date=20[0-9-]+T[0-9:]+Z$"; done
  rec_has "PRODUCTION_REF_SHA8=$(printf '%s' "$PROD_REF" | shasum -a 256 | cut -c1-8)"
  rec_has "PG_REF_OK=yes"
  rec_has "PG_READ_ONLY=on"
  rec_has "SUPABASE_NAMES_OK=yes"
  rec_has "AWS_REACHABLE=yes"
  rec_has "PROBE_UPSTREAM_COMMIT=$(rep e 40)"
  rec_has "DOWNSTREAM_COMMIT=$(rep f 40)"
  rec_has "PROBE_EXIT=0"
  rec_has "PROBE_PASSED=2"
  rec_has "PROBE_FAILED=none"
  rec_has "CHECK1_STATUS=401"
  rec_has "CHECK1_RESULT=refused"
  rec_has "SETTINGS_CHECK_EXIT=0"
  rec_has "ACCESS_CALLER_MAX=40"
  rec_has "DEFAULT_LOCALE=fi"
  rec_has "APP_NAME_OVERRIDE=present"
  rec_has "BASE_LOCALE_LINES_30D=0"
  rec_has "LAUNCH_READ_EXIT=0"
  rec_has "LAUNCH_CONTESTANT_APP=true source=default"
  rec_has "LAUNCH_CONTESTANT_EDITING=open source=default"
  rec_has "LAUNCH_UNDER_MAINTENANCE=false source=stored"
  rec_has "LAUNCH_CANDIDATE_REGISTRATION_MODES=email,code source=stored"
  rec_has "LAUNCH_OPEN_FOR_VOTERS=true"
  st_check "the record ends the part with PRODUCTION_WRITES=none" \
    test "$(tail -n 2 "$REC" | head -n 1)" = "PRODUCTION_WRITES=none"
  rec_has_re "^part=production done="
  rec_not "^GATE_FAIL"
  # Every database call ran in a read-only transaction, with no settings value set.
  st_check "psql was called at least six times" test "$(seen_n psql-env)" -ge 6
  st_check "every psql call saw default_transaction_read_only=on last in PGOPTIONS" \
    test "$(grep -vc "^opts=-c default_transaction_read_only=on cas=$" "$ST_STATE/psql-env")" = 0
  st_check "the probe's own psql call opened its session read-only too" \
    test "$(grep -c "^psql -q -c set default_transaction_read_only = on -X -w -A -t -q -c select 1$" "$ST_CALLS")" -ge 2
  st_check "the settings command ran once, as a read" \
    test "$(cat "$ST_STATE/settings-calls")" = "read -c default_transaction_read_only=on"
  st_assert_not_called "^terraform "
  st_check "aws was asked only sts get-caller-identity, logs start-query and logs get-query-results" \
    test "$(grep "^aws " "$ST_CALLS" | grep -vcE "^aws (sts get-caller-identity|logs start-query|logs get-query-results) ")" = 0
  st_assert_called "^aws logs start-query --log-group-name /openvaa/nuorten-2027/frontend .*but this build's base locale is"
  st_check "curl made one request, a POST to the production project's identity-callback" \
    test "$(cat "$ST_STATE/curl-urls")" = "POST https://$PROD_REF.supabase.co/functions/v1/identity-callback"
  st_check "that POST carried a wrong x-identity-callback-secret" \
    grep -qE "^POST .*\|x-identity-callback-secret: wrong-[0-9a-f]{32}" "$ST_STATE/callback-posts"
  st_assert_called "^node infra/scripts/probe-hosted.mjs --root /.*/downstream/infra/envs/nuorten-2027/supabase$"
  st_assert_not_called "^(security|gh|docker|openssl) "
  no_production_id
  st_assert_no_secret $SECRETS $FX_PUB
}

case_production_findings_are_recorded_not_gated() {
  st_scenario production-findings-are-recorded-and-redacted-not-gated
  fresh_state
  prod_env
  export PGHOST=db.$PROD_REF.supabase.co PGUSER=postgres
  export STUB_PROBE_FAIL=yes STUB_LOGS_NOT_FOUND=yes
  downstream_root
  rec_new prod-findings
  run prod-findings --part production --downstream-root "$DOWN" --record "$REC" \
    --production-log-group /openvaa/elsewhere/frontend
  st_assert_status 0
  rec_has "PROBE_EXIT=1"
  rec_has "PROBE_FAILED=functions.deployed"
  rec_has "LOG_READ=not-found"
  rec_has "BASE_LOCALE_LINES_30D=not-read"
  rec_has "PRODUCTION_WRITES=none"
  st_assert_out "account-access is not deployed on <production-ref>"
  st_assert_called "^aws logs start-query --log-group-name /openvaa/elsewhere/frontend "
  st_assert_not_called "^aws logs get-query-results"
  no_production_id
}

case_production_asks_for_what_the_shell_lacks() {
  st_scenario production-asks-for-what-the-shell-lacks
  fresh_state
  prod_env
  export STUB_PUB=$FX_PUB
  unset PGHOST PGPORT PGUSER PGDATABASE PGPASSWORD SUPABASE_ACCESS_TOKEN SUPABASE_PUBLISHABLE_KEY
  export PGPASSFILE=$ST_SCRATCH/no-pgpass
  st_tty "$FX_TOKEN" "$FX_PG" y y y y
  downstream_root
  rec_new prod-asked
  run prod-asked --part production --downstream-root "$DOWN" --record "$REC"
  st_assert_status 0
  rec_has "ENV_ASKED=SUPABASE_ACCESS_TOKEN,PGPASSWORD"
  rec_has "ENV_DERIVED=PGHOST,PGUSER,PGPORT,PGDATABASE,SUPABASE_PUBLISHABLE_KEY"
  rec_has "PG_REF_OK=yes"
  rec_has "SUPABASE_NAMES_OK=yes"
  rec_has "PRODUCTION_WRITES=none"
  st_assert_no_secret $SECRETS
  rec_no_secret
  st_check "no production ref or project id in the output or the record" \
    sh -c '! grep -qF -e "$1" -e "$2" "$3" "$4"' _ "$PROD_REF" "$PROD_PROJECT" "$ST_OUT" "$REC"
  unset PGPASSFILE STUB_PUB
}

case_production_read_only_through_a_pooler_that_drops_options() {
  st_scenario production-is-read-only-through-a-pooler-that-drops-startup-options
  fresh_state
  prod_env
  export STUB_POOLER_DROPS_OPTIONS=yes
  downstream_root
  rec_new prod-pooler
  run prod-pooler --part production --downstream-root "$DOWN" --record "$REC"
  st_assert_status 0
  rec_has "PG_READ_ONLY=on"
  rec_has "PRODUCTION_WRITES=none"
  unset STUB_POOLER_DROPS_OPTIONS
}

case_production_refuses_staging_ref() {
  st_scenario production-refuses-a-connection-on-staging-s-ref
  fresh_state
  prod_env
  export PGUSER=postgres.$REF
  downstream_root
  rec_new prod-staging
  run prod-staging --part production --downstream-root "$DOWN" --record "$REC"
  st_assert_status 3
  rec_has "GATE_FAIL step=6 reason=pg-is-staging"
  rec_not "^PG_REF_OK"
  no_production_call
  no_production_id
}

case_production_refuses_another_ref() {
  st_scenario production-refuses-a-ref-other-than-the-downstream-root-s
  fresh_state
  prod_env
  export PGHOST=db.$OTHER_REF.supabase.co PGUSER=postgres
  downstream_root
  rec_new prod-other
  run prod-other --part production --downstream-root "$DOWN" --record "$REC"
  st_assert_status 3
  rec_has "GATE_FAIL step=6 reason=pg-not-the-downstream-ref"
  no_production_call
  no_production_id
}

case_production_refuses_port_6543() {
  st_scenario production-refuses-the-transaction-pooler-port
  fresh_state
  prod_env
  export PGPORT=6543
  downstream_root
  rec_new prod-6543
  run prod-6543 --part production --downstream-root "$DOWN" --record "$REC"
  st_assert_status 3
  rec_has "GATE_FAIL step=6 reason=pg-transaction-pooler-port"
  no_production_call
  no_production_id
}

case_production_refuses_other_unsafe_starts() {
  st_scenario production-refuses-a-staging-downstream-root-a-secret-key-and-no-root
  fresh_state
  prod_env
  downstream_root "$REF" "$PROJECT"
  export PGUSER=postgres.$REF
  rec_new prod-root-staging
  run prod-root-staging --part production --downstream-root "$DOWN" --record "$REC"
  st_assert_status 3
  rec_has "GATE_FAIL step=6 reason=production-ref-is-staging"
  no_production_call
  fresh_state
  prod_env
  downstream_root
  export SUPABASE_PUBLISHABLE_KEY="${SB}_secret_fixture9Key0Value1"
  rec_new prod-secret-key
  run prod-secret-key --part production --downstream-root "$DOWN" --record "$REC"
  st_assert_status 3
  rec_has "GATE_FAIL step=6 reason=publishable-key-not-publishable"
  st_assert_not_out "_secret_fixture9Key0Value1"
  no_production_call
  fresh_state
  prod_env
  export PGHOSTADDR=192.0.2.10
  rec_new prod-hostaddr
  run prod-hostaddr --part production --downstream-root "$DOWN" --record "$REC"
  st_assert_status 3
  rec_has "GATE_FAIL step=6 reason=pghostaddr-or-pgservice-set"
  no_production_call
  fresh_state
  prod_env
  rec_new prod-noroot
  run prod-noroot --part production --record "$REC"
  st_assert_status 2
  st_assert_out "--downstream-root"
  st_check "nothing ran" test ! -s "$ST_CALLS"
  st_check "no record was written" test ! -e "$REC"
  no_production_id
}

case_production_resume_runs_the_safety_checks() {
  st_scenario production-from-9-runs-the-safety-checks-first
  fresh_state
  prod_env
  export PGUSER=postgres.$REF
  downstream_root
  rec_new prod-resume
  echo "part=production started=2026-12-09T00:00:00Z" > "$REC"
  run prod-resume-bad --part production --downstream-root "$DOWN" --record "$REC" --from 9
  st_assert_status 3
  rec_has "GATE_FAIL step=6 reason=pg-is-staging"
  no_production_call
  fresh_state
  prod_env
  run prod-resume --part production --downstream-root "$DOWN" --record "$REC" --from 9
  st_assert_status 0
  rec_has "resumed_from=9"
  rec_has "PG_READ_ONLY=on"
  rec_has "SETTINGS_CHECK_EXIT=0"
  rec_has "PRODUCTION_WRITES=none"
  st_check "steps 6 to 8 did not run" test "$(grep -cE "^step[678]_date=" "$REC")" = 0
  st_assert_not_called "^(node|curl) "
  st_check "every psql call ran read-only" \
    test "$(grep -vc "^opts=-c default_transaction_read_only=on cas=$" "$ST_STATE/psql-env")" = 0
  no_production_id
}

case_exception_count_reads_the_rehearsal_probe_unattended() {
  st_scenario exception-count-reads-the-rehearsal-probe-unattended
  fresh_state
  unattended_env
  secrets_file
  export STUB_PH_AT=1
  rec_rehearsed ph-read
  run ph-read --part exception-count --record "$REC" --secrets-file "$SF"
  st_assert_status 0
  st_check "the record was appended to, not truncated" \
    test "$(head -n 1 "$REC")" = "part=rehearsal started=2026-12-09T00:00:00Z"
  rec_has "PH_EXCEPTION_EVENTS=not-read reason=no-key"
  rec_has_re "^part=exception-count started=20[0-9-]+T[0-9:]+Z$"
  rec_has "UNATTENDED=yes secrets_from_file=3 secrets_derived=none"
  rec_has_re "^step12_date=20[0-9-]+T[0-9:]+Z$"
  rec_has "PH_PROBE=probe-210-abcdefghijkl"
  rec_has "PH_SINCE=2026-12-09T00:09:00Z"
  rec_has "PH_UNTIL=2026-12-09T01:10:00Z"
  rec_has "posthog_read_exit=0"
  rec_has "PH_EXCEPTION_EVENTS=1"
  st_check "the record's last PH_EXCEPTION_EVENTS is 1" test "$(rec_last PH_EXCEPTION_EVENTS)" = 1
  rec_has "step12_done=yes"
  rec_has_re "^part=exception-count done=20[0-9-]+T[0-9:]+Z$"
  rec_not "^GATE_FAIL"
  st_assert_called "^posthog-read.sh --project 347462 --mode exception-count --probe probe-210-abcdefghijkl --since 2026-12-09T00:09:00Z --until 2026-12-09T01:10:00Z$"
  st_check "one PostHog read" test "$(count_calls '^posthog-read.sh ')" = 1
  st_assert_not_called "^(psql|aws|terraform|gh|security|curl) "
  st_assert_not_out "SQL editor"
  st_assert_no_secret $SECRETS
  rec_no_secret
  st_assert_scratch_gone
}

case_exception_count_zero_is_recorded_not_gated() {
  st_scenario exception-count-zero-is-recorded-not-gated
  fresh_state
  attended_env
  export STUB_PH_AT=99
  st_tty
  rec_rehearsed ph-zero
  run ph-zero --part exception-count --record "$REC"
  st_assert_status 0
  rec_has "UNATTENDED=no"
  rec_has "posthog_read_exit=0"
  rec_has "PH_EXCEPTION_EVENTS=0"
  st_check "the record's last PH_EXCEPTION_EVENTS is 0" test "$(rec_last PH_EXCEPTION_EVENTS)" = 0
  rec_has_re "^part=exception-count done="
  rec_not "^GATE_FAIL"
  rec_not "SQL editor"
  st_assert_out "A count of 0 is checked in PostHog's SQL editor"
  st_assert_out "properties.clientBuild = 'probe-210-abcdefghijkl'"
  st_check "one PostHog read, no poll" test "$(count_calls '^posthog-read.sh ')" = 1
  st_assert_not_called "^(psql|aws|terraform|gh|security|curl) "
  st_assert_no_secret $SECRETS
  rec_no_secret
  st_assert_scratch_gone
}

case_exception_count_stops_without_the_rehearsal_probe() {
  st_scenario exception-count-stops-without-the-rehearsal-probe
  fresh_state
  unattended_env
  secrets_file
  rec_prepared ph-noprobe
  run ph-noprobe --part exception-count --record "$REC" --secrets-file "$SF"
  st_assert_status 3
  rec_has "GATE_FAIL step=12 reason=record-lacks-the-rehearsal-probe"
  rec_not "^PH_PROBE="
  rec_rehearsed ph-nodate
  sed '/^step3_date=/d' "$REC" > "$REC.tmp" && cat "$REC.tmp" > "$REC" && rm -f "$REC.tmp"
  run ph-nodate --part exception-count --record "$REC" --secrets-file "$SF"
  st_assert_status 3
  rec_has "GATE_FAIL step=12 reason=record-lacks-the-step-3-date"
  rec_rehearsed ph-nopost
  sed 's/^CLIENT_ERROR_POST=204 header=origin$/CLIENT_ERROR_POST=403 header=sec-fetch-site/' "$REC" > "$REC.tmp" \
    && cat "$REC.tmp" > "$REC" && rm -f "$REC.tmp"
  run ph-nopost --part exception-count --record "$REC" --secrets-file "$SF"
  st_assert_status 3
  rec_has "GATE_FAIL step=12 reason=the-rehearsal-posted-no-client-error"
  st_assert_not_called "^posthog-read.sh "
  st_assert_not_called "^(psql|aws|terraform|gh|security|curl) "
  st_assert_no_secret $SECRETS
  rec_no_secret
}

case_exception_count_stops_without_a_key() {
  st_scenario exception-count-stops-without-a-key
  fresh_state
  unattended_env
  secrets_file POSTHOG_PERSONAL_API_KEY
  rec_rehearsed ph-nokey
  local before
  before=$(cksum < "$REC")
  run ph-nokey-check --part exception-count --secrets-check --secrets-file "$SF"
  st_assert_status 2
  st_assert_out "SECRETS_FROM_FILE=2"
  st_assert_out "SECRETS_DERIVED=none"
  st_assert_out "SECRETS_MISSING=POSTHOG_PERSONAL_API_KEY"
  st_assert_called "^security find-generic-password -s openvaa-staging-posthog-read -w"
  run ph-nokey --part exception-count --record "$REC" --secrets-file "$SF"
  st_assert_status 2
  st_assert_out "SECRETS_MISSING=POSTHOG_PERSONAL_API_KEY"
  st_check "the record is unchanged" test "$(cksum < "$REC")" = "$before"
  attended_env
  unset POSTHOG_PERSONAL_API_KEY
  st_tty
  run ph-nokey-attended --part exception-count --record "$REC"
  st_assert_status 3
  rec_has "GATE_FAIL step=12 reason=no-posthog-key"
  rec_not "^PH_PROBE="
  st_assert_not_called "^posthog-read.sh "
  st_assert_not_called "^(psql|aws|terraform|gh|curl) "
  # A key PostHog refuses stops the part after its one read.
  export POSTHOG_PERSONAL_API_KEY=fixture-refused-key-value
  run ph-refused --part exception-count --record "$REC"
  st_assert_status 3
  rec_has "posthog_read_exit=1"
  rec_has "PH_EXCEPTION_EVENTS=not-read reason=ph_query_status=401"
  rec_has "GATE_FAIL step=12 reason=posthog-read-failed"
  st_assert_not_out "fixture-refused-key-value"
  rec_not "fixture-refused-key-value"
  st_assert_no_secret $SECRETS
  rec_no_secret
}

CASES="case_rehearsal_unattended_end_to_end case_closed_project_expectation
  case_rollback_plan_with_a_third_change case_trap_switches_maintenance_off case_trap_restores_the_digest
  case_trap_pending_when_the_restore_plan_differs case_trap_pending_after_a_failed_apply
  case_trap_pending_after_a_failed_restore_apply case_open_rollback_in_the_record_is_not_read_again
  case_client_error_403_then_204 case_client_error_not_in_the_log case_posthog_without_a_key case_resume_from_2 case_from_outside_the_part
  case_unknown_part case_record_inside_the_repository case_declined_write case_secrets_file_mode_644
  case_secrets_file_inside_the_tree case_secrets_file_substitution_not_run case_secrets_check_names_missing
  case_deploy_run_active
  case_staging_auth_budget_shared case_staging_auth_budget_per_client case_staging_auth_budget_inconclusive
  case_staging_auth_per_client_by_the_auth_log case_staging_auth_budget_none_from_5
  case_staging_auth_refuses_a_secrets_file case_production_refuses_a_secrets_file
  case_production_no_write case_production_findings_are_recorded_not_gated case_production_asks_for_what_the_shell_lacks
  case_production_read_only_through_a_pooler_that_drops_options case_production_refuses_staging_ref
  case_production_refuses_another_ref case_production_refuses_port_6543 case_production_refuses_other_unsafe_starts
  case_production_resume_runs_the_safety_checks
  case_exception_count_reads_the_rehearsal_probe_unattended case_exception_count_zero_is_recorded_not_gated
  case_exception_count_stops_without_the_rehearsal_probe case_exception_count_stops_without_a_key"

for c in $CASES; do
  "$c"
done

st_end
