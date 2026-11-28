#!/usr/bin/env bash
# Self-test of 189.1.2-15-disable-legacy-sitting.sh (script B). Run it as
#   /bin/bash <path to this file>
# It runs the sitting under the system's bash 3.2 against a fixture
# repository root holding the staging Supabase root's variables with the
# committed switch, the AWS root's variables, the task environment list, the
# committed root's file and a placeholder for the probe, with stubs for
# terraform (the init, the plans, the plan JSON from fixture files that hold
# a marked sensitive value, the apply of a saved plan, and the dns-mail
# root's outputs; every call records the GODEBUG it was given and checks the
# variables it carries), aws, psql, curl, gh, git, node (the probe), sleep
# and pbcopy. jq, shasum, base64 and the text tools run for real. No AWS,
# GitHub, Supabase or Terraform call leaves this script, and the fixture
# keys, values and hosts are built here at run time.

HERE=$(cd "$(dirname "$0")" && pwd)
SITTING=$HERE/189.1.2-15-disable-legacy-sitting.sh
. "$HERE/189.1.2-sitting-selftest-lib.sh"

st_init

# ---- fixture secrets and values, built at run time --------------------------

b64url() { printf '%s' "$1" | base64 | tr -d '=\n' | tr '+/' '-_'; }
jwt_of() {
  printf '%s.%s.%s' "$(b64url '{"alg":"HS256","typ":"JWT"}')" \
    "$(b64url "{\"role\":\"$1\"}")" "$(b64url "signature-$1")"
}
SB=sb
SBP=sbp
POOL=pooler
FX_TOKEN="${SBP}_fixtureAccess0Token1Value2For3Tests"
FX_DBPASS="fixture-database-Pass4Value5"
FX_PUB="${SB}_publishable_fixturePublic0Value1For2Tests"
FX_SEC="${SB}_secret_fixturePrivileged6Value7For8Tests"
FX_LEGACY=$(jwt_of anon)
FX_SERVICE=$(jwt_of service_role)
FX_SMTPUSER="fixture-smtp-User9Value0"
FX_SMTPPASS="fixture-smtp-Pass1Value2"
FX_JWKS='{"keys":[{"kty":"RSA","d":"fixture-jwks-Private3Part"}]}'
FX_CALLBACK="fixture-callback-Value4For5Tests6Only"
FX_MARK="fixture-plan-sensitive-Mark7Value8"
FX_HOST="aws-1-eu-north-1.$POOL.supabase.com"
SECRETS="$FX_TOKEN $FX_DBPASS $FX_PUB $FX_SEC $FX_LEGACY $FX_SERVICE"
SECRETS="$SECRETS $FX_SMTPUSER $FX_SMTPPASS fixture-jwks-Private3Part"
SECRETS="$SECRETS $FX_CALLBACK $FX_MARK $FX_HOST"
DEPLOY=$(printf 'a%.0s' 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 \
  21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40)
HEAD_SHA=$(printf '%s' "$DEPLOY" | tr a c)
REF=cofbsatfrdysyphajsky
PID=00000000-0000-0000-0000-000000000001
URL="https://$REF.supabase.co"
ADDR=module.supabase.supabase_project.this
for v in pub:FX_PUB sec:FX_SEC host:FX_HOST url:URL token:FX_TOKEN \
  dbpass:FX_DBPASS legacy:FX_LEGACY smtpuser:FX_SMTPUSER \
  smtppass:FX_SMTPPASS jwks:FX_JWKS callback:FX_CALLBACK; do
  eval "printf '%s' \"\$${v#*:}\" > \"\$ST_STATE/fx-${v%%:*}\""
done
DB=$ST_STATE/db
export SC_SERVED_BUILD=$DEPLOY SC_HEAD=$HEAD_SHA

# ---- the plan JSON fixtures -------------------------------------------------

# plan_json NAME BEFORE AFTER ACTIONS [EXTRA]: a plan's JSON in the file
# plan-NAME.json; BEFORE and AFTER are the project's switch, ACTIONS its
# actions as a JSON array, EXTRA "two" for a second changed resource or
# "attr" for a second differing attribute. Every resource carries the marked
# sensitive value.
plan_json() {
  jq -n --arg m "$FX_MARK" --argjson b "$2" --argjson f "$3" \
    --argjson act "$4" --arg extra "${5:-}" '
    def project($l; $n): {id: "cofbsatfrdysyphajsky",
      organization_id: "gulgrbzofwnwepdnrgrl", name: $n, region: "eu-north-1",
      database_password: $m, legacy_api_keys_enabled: $l};
    {format_version: "1.2", resource_changes: [
      {address: "module.supabase.supabase_project.this",
       change: {actions: $act, before: project($b; "openvaa-staging"),
         after: project($f; (if $extra == "attr" then "openvaa-renamed"
           else "openvaa-staging" end)),
         after_unknown: {}, before_sensitive: {database_password: true},
         after_sensitive: {database_password: true}}},
      {address: "module.supabase.supabase_settings.this",
       change: {actions: ["no-op"], before: {project_ref: "cofbsatfrdysyphajsky"},
         after: {project_ref: "cofbsatfrdysyphajsky"}, after_unknown: {}}},
      {address: "module.supabase.supabase_edge_function_secrets.this",
       change: {actions: (if $extra == "two" then ["update"] else ["no-op"] end),
         before: {secrets: [{name: "SMTP_PASS", value: $m}]},
         after: {secrets: [{name: "SMTP_PASS", value: (if $extra == "two"
           then ($m + "-changed") else $m end)}]}, after_unknown: {}}}]}' \
    > "$ST_STATE/plan-$1.json"
}
plan_json disable-one true false '["update"]'
plan_json disable-two true false '["update"]' two
plan_json disable-attr true false '["update"]' attr
plan_json disable-replace true false '["delete","create"]'
plan_json disable-after-true false true '["update"]'
plan_json disable-none false false '["no-op"]'
plan_json unmanaged-drift true true '["update"]' attr
plan_json rb-one false true '["update"]'
plan_json rb-two false true '["update"]' two
plan_json rb-attr false true '["update"]' attr
plan_json rb-after-false true false '["update"]'
plan_json rb-none true true '["no-op"]'

# ---- stubs ------------------------------------------------------------------

st_stub terraform '
dir=.
case $1 in -chdir=*) dir=${1#-chdir=}; shift ;; esac
sub=$1
shift
printf "%s\n" "GODEBUG=${GODEBUG:-unset}" >> "$ST_STATE/tf-env"
fx() { cat "$ST_STATE/fx-$1"; }
bad() { printf "%s\n" "$*" >> "$ST_STATE/tf-bad"; }
legacy=$(cat "$ST_STATE/legacy")
envok() {
  [ "$SUPABASE_ACCESS_TOKEN" = "$(fx token)" ] \
    && [ "$TF_VAR_database_password" = "$(fx dbpass)" ] \
    && [ "$TF_VAR_smtp_user" = "$(fx smtpuser)" ] \
    && [ "$TF_VAR_smtp_password" = "$(fx smtppass)" ] \
    && [ "$TF_VAR_identity_provider_decryption_jwks" = "$(fx jwks)" ] \
    && [ "$TF_VAR_identity_callback_server_secret" = "$(fx callback)" ] \
    && [ -z "${TF_VAR_legacy_api_keys_enabled:-}" ]
}
case $sub in
  version) echo "Terraform v${SC_TF_VERSION:-1.16.5}"; echo "on darwin_amd64"; exit 0 ;;
  init)
    case " $* " in *" -lockfile=readonly "*) ;; *) bad "init without a read-only lock" ;; esac
    case " $* " in *" -reconfigure "* | *" -migrate-state "* | *" -upgrade "*)
      bad "init changes the backend or the providers" ;; esac
    if [ "$dir" = infra/envs/staging/supabase ] && [ "${SC_INIT_RC:-0}" -ne 0 ]; then
      echo "Error: Failed to get existing workspaces: operation error S3" >&2
      exit "$SC_INIT_RC"
    fi
    echo "Terraform has been successfully initialized!"; exit 0 ;;
  output)
    [ "$dir" = infra/envs/staging/dns-mail ] || { bad "output of $dir"; exit 97; }
    case "$*" in
      "-raw smtp_username") fx smtpuser ;;
      "-raw smtp_password") fx smtppass ;;
      *) exit 97 ;;
    esac
    exit 0 ;;
esac
[ "$dir" = infra/envs/staging/supabase ] || { bad "$sub in $dir"; exit 97; }
envok || bad "$sub without the fixture token and variables"
case $sub in
  plan)
    out=
    var=
    for a in "$@"; do
      case $a in
        -out=*) out=${a#-out=} ;;
        legacy_api_keys_enabled=*) var=${a#legacy_api_keys_enabled=} ;;
        -target* | -auto-approve | -replace*) bad "plan with $a" ;;
      esac
    done
    case "$var:$out" in
      null:*) rc=${SC_UNMANAGED_RC:-0}; v=none
        [ "$rc" = 2 ] && v=unmanaged-drift ;;
      true:?*)
        if [ "$legacy" = disabled ]; then rc=2; v=${SC_RB_VARIANT:-rb-one}
        else rc=0; v=rb-none; fi ;;
      true:)
        rc=${SC_RB_AFTER_RC:-}
        [ -n "$rc" ] || { [ "$legacy" = enabled ] && rc=0 || rc=2; }
        [ "${SC_KILL_AT:-}" = rb-plan-after ] && kill -TERM "$PPID" ;;
      :?*)
        if [ "$legacy" = enabled ]; then rc=2; v=${SC_DISABLE_VARIANT:-disable-one}
        else rc=0; v=disable-none; fi ;;
      :)
        rc=${SC_PLAN_AFTER_RC:-}
        [ -n "$rc" ] || { [ "$legacy" = disabled ] && rc=0 || rc=2; }
        [ "${SC_KILL_AT:-}" = plan-after ] && kill -TERM "$PPID" ;;
      *) bad "plan with legacy_api_keys_enabled=$var"; exit 97 ;;
    esac
    [ -n "$out" ] && printf "%s\n" "$v" > "$out"
    echo "Plan: the fixture plan"
    exit "$rc" ;;
  show)
    [ "$1" = -json ] || { bad "show without -json"; exit 97; }
    eval "f=\${$#}"
    cat "$ST_STATE/plan-$(cat "$f").json"
    exit 0 ;;
  apply)
    eval "f=\${$#}"
    for a in "$@"; do
      case $a in -target* | -auto-approve | -replace* | -var*) bad "apply with $a" ;; esac
    done
    case $f in
      "$TMPDIR"/openvaa-sitting.*/*.tfplan) ;;
      *) bad "apply of something other than a saved plan in the temporary directory" ;;
    esac
    v=$(cat "$f")
    printf "%s\n" "$v" >> "$ST_STATE/applied"
    if [ "${SC_APPLY_RC:-0}" -ne 0 ]; then
      echo "module.supabase.supabase_project.this: Modifying..."
      echo "Error: failed to update legacy api keys: unexpected status 500" \
        "for project cofbsatfrdysyphajsky"
      exit "$SC_APPLY_RC"
    fi
    case $v in
      disable-*) echo disabled > "$ST_STATE/legacy" ;;
      rb-*) echo enabled > "$ST_STATE/legacy" ;;
    esac
    echo "Apply complete! Resources: 0 added, 1 changed, 0 destroyed."
    exit 0 ;;
esac
bad "unexpected terraform $sub"
exit 97'

st_stub aws '
fx() { cat "$ST_STATE/fx-$1"; }
name=
for a in "$@"; do
  case $prev in --name | --task-definition) name=$a ;; esac
  case $a in Key=Name,Values=*) name=${a#Key=Name,Values=} ;; esac
  prev=$a
done
case "$1 $2" in
  "sts get-caller-identity")
    if [ "${SC_AWS_RC:-0}" -ne 0 ]; then
      echo "An error occurred (ExpiredToken) when calling the GetCallerIdentity" \
        "operation: The security token included in the request is expired" >&2
      exit "$SC_AWS_RC"
    fi
    echo "${SC_ACCOUNT:-471112560111}" ;;
  "ssm get-parameter")
    case " $* " in *" --with-decryption "*) ;; *) exit 97 ;; esac
    case $name in
      /openvaa/staging/frontend/IDENTITY_PROVIDER_DECRYPTION_JWKS) fx jwks; echo ;;
      /openvaa/staging/frontend/IDENTITY_CALLBACK_SERVER_SECRET) fx callback; echo ;;
      *) echo "An error occurred (ParameterNotFound)" >&2; exit 254 ;;
    esac ;;
  "ssm describe-parameters")
    if [ "$name" = /openvaa/staging/frontend/PUBLIC_SUPABASE_ANON_KEY ] \
      && [ -f "$ST_STATE/former-param" ]; then
      printf "{\"Parameters\":[{\"Name\":\"%s\",\"Type\":\"SecureString\"}]}\n" "$name"
    else
      echo "{\"Parameters\":[]}"
    fi ;;
  "ssm delete-parameter")
    [ "$name" = /openvaa/staging/frontend/PUBLIC_SUPABASE_ANON_KEY ] || exit 97
    if [ "${SC_DELETE_RC:-0}" -ne 0 ]; then
      echo "An error occurred (AccessDeniedException) when calling the" \
        "DeleteParameter operation: User arn:aws:sts::471112560111:assumed-role/x/y" \
        "is not authorized" >&2
      exit "$SC_DELETE_RC"
    fi
    rm -f "$ST_STATE/former-param" ;;
  "ecs describe-services") cat "$ST_STATE/services.json" ;;
  "ecs describe-task-definition") cat "$ST_STATE/taskdef.json" ;;
  *) echo "aws stub: unexpected call" >&2; exit 97 ;;
esac'

st_stub psql '
db=$ST_STATE/db
file=
cmd=
while [ $# -gt 0 ]; do
  case $1 in
    --version) echo "psql (PostgreSQL) ${SC_PSQL_MAJOR:-17}.2"; exit 0 ;;
    -c) cmd=$2; shift ;;
    -f) file=$2; shift ;;
  esac
  shift
done
if [ "$PGSSLMODE" != verify-full ] || [ ! -s "$PGSSLROOTCERT" ] \
  || [ "$PGHOST" != "$(cat "$ST_STATE/fx-host")" ] \
  || [ "$PGPASSWORD" != "$(cat "$ST_STATE/fx-dbpass")" ] \
  || [ "$PGUSER" != postgres.cofbsatfrdysyphajsky ]; then
  echo "psql stub: not the verified pooler connection" >&2
  exit 98
fi
if [ "${SC_CONN_RC:-0}" -ne 0 ]; then
  echo "psql: error: connection to server at \"$PGHOST\" (10.1.2.3), port" \
    "5432 failed: FATAL:  password authentication failed for user \"$PGUSER\"" >&2
  exit "$SC_CONN_RC"
fi
if [ -n "$cmd" ]; then echo 1; exit 0; fi
[ -z "$file" ] || { echo "psql stub: unexpected file" >&2; exit 97; }
shape() {
  case $(cat "$1") in
    sb_secret_*) echo sb_secret ;;
    eyJ*) echo jwt ;;
    *) echo other ;;
  esac
}
dig() { shasum -a 256 < "$1" | cut -d" " -f1; }
sql=$(cat)
q=$(printf "%s\n" "$sql" | sed -n "s/^-- q:\([a-z-]*\).*/\1/p" | head -n 1)
printf "%s\n" "psql-q $q" >> "$ST_CALLS"
case $q in
  row)
    if [ -f "$db/row_secret_key" ]; then
      echo "s4_row_shape=$(shape "$db/row_secret_key")"
    else
      echo "s4_row_shape=absent"
    fi
    if [ -f "$db/row_service_role_key" ]; then
      echo "s4_former_row=present"
    else
      echo "s4_former_row=absent"
    fi
    [ -f "$db/row_secret_key" ] && echo "d_digest=$(dig "$db/row_secret_key")"
    echo "d_url=$(cat "$db/url")" ;;
  *) echo "psql stub: unexpected query" >&2; exit 97 ;;
esac
exit 0'

st_stub curl '
out=
url=
hdr=
method=GET
data=
while [ $# -gt 0 ]; do
  case $1 in
    -o) out=$2; shift ;;
    -H) case $2 in @*) hdr=${2#@} ;; esac; shift ;;
    -X) method=$2; shift ;;
    --data-binary) data=$2; shift ;;
    -w | --max-time | -D) shift ;;
    https://*) url=$1 ;;
  esac
  shift
done
db=$ST_STATE/db
mode() { stat -f %Lp "$1" 2> /dev/null || stat -c %a "$1" 2> /dev/null; }
reply() {
  if [ -n "$out" ]; then cat > "$out"; else cat > /dev/null; fi
  printf "%s" "$1"
}
fx() { cat "$ST_STATE/fx-$1"; }
h=$(cat "$hdr" 2> /dev/null)
legacy=$(cat "$ST_STATE/legacy")
case $url in
  https://staging.openvaa.org/api/health)
    printf "{\"status\":\"ok\",\"build\":\"%s\"}" "$SC_SERVED_BUILD" | reply 200 ;;
  https://staging.openvaa.org/)
    {
      printf "<!doctype html>\n<html lang=\"en\">\n<body>\n\t\t<script>\n"
      printf "\t\t\t\t__sveltekit_x = {\n"
      printf "\t\t\t\t\t\tenv: {\"PUBLIC_SUPABASE_URL\":\"%s\"," "$(fx url)"
      printf "\"PUBLIC_SUPABASE_PUBLISHABLE_KEY\":\"%s\"},\n" \
        "${SC_SERVED_PUB:-$(fx pub)}"
      printf "\t\t\t\t\t};\n\t\t</script>\n</body>\n</html>\n"
    } | reply 200 ;;
  "$(fx url)/rest/v1/nominations?select=id&project_id=eq.00000000-0000-0000-0000-000000000001&limit=1")
    [ "$(mode "$hdr")" = 600 ] || { printf "{}" | reply 400; exit 0; }
    if [ "$h" = "$(printf "apikey: %s\nAuthorization: Bearer %s" "$(fx legacy)" "$(fx legacy)")" ]; then
      echo legacy >> "$ST_STATE/rest-reads"
      if [ "$legacy" = enabled ] || [ "${SC_LEGACY_SERVED:-no}" = yes ]; then
        printf "[{\"id\":\"n1\"}]" | reply 206
      else
        { printf "{\"message\":\"Legacy API keys are disabled\",\"hint\":\"Re-enable"
          printf " them in the dashboard: Settings, API Keys (2026-12-01).\"}"
        } | reply 401
      fi
    elif [ "$h" = "apikey: $(fx pub)" ]; then
      echo publishable >> "$ST_STATE/rest-reads"
      if [ "${SC_PUB_STATUS:-206}" = 206 ]; then
        printf "[{\"id\":\"n1\"}]" | reply 206
      else
        printf "{\"message\":\"Invalid API key\"}" | reply "$SC_PUB_STATUS"
      fi
    else
      printf "{\"message\":\"No API key found in request\"}" | reply 401
    fi ;;
  *) echo "curl stub: unexpected URL" >&2; printf "000"; exit 6 ;;
esac'

st_stub gh '
case "$1 $2" in
  "auth status") exit 0 ;;
  "variable get")
    [ "$*" = "variable get SUPABASE_POOLER_HOST --env staging" ] || exit 97
    cat "$ST_STATE/fx-host"; echo ;;
  "run list") cat "$ST_STATE/runs.json" ;;
  *) echo "gh stub: unexpected call" >&2; exit 97 ;;
esac'
st_stub git '
case "$*" in
  "-C $SITTING_ROOT status --porcelain -- infra/envs/staging/supabase infra/modules/supabase")
    [ -n "${SC_GIT_STATUS:-}" ] && printf "%s\n" "$SC_GIT_STATUS"
    exit 0 ;;
  "-C $SITTING_ROOT rev-parse HEAD") echo "$SC_HEAD" ;;
  *) echo "git stub: unexpected call" >&2; exit 97 ;;
esac'
st_stub node '
case "$*" in
  --version) echo v24.21.0 ;;
  "infra/scripts/probe-hosted.mjs --root infra/envs/staging/supabase")
    if [ "$SUPABASE_PUBLISHABLE_KEY" = "$(cat "$ST_STATE/fx-pub")" ] \
      && [ "$SUPABASE_ACCESS_TOKEN" = "$(cat "$ST_STATE/fx-token")" ] \
      && [ -z "${SUPABASE_SECRET_KEY:-}" ]; then
      echo ok >> "$ST_STATE/probe-env"
    else
      echo bad >> "$ST_STATE/probe-env"
    fi
    legacy=$(cat "$ST_STATE/legacy")
    [ "${SC_PROBE_STUCK:-no}" = yes ] && legacy=enabled
    echo "PASS api.max-rows"
    echo "PASS auth.site-url"
    [ "${SC_PROBE_RC:-0}" -ne 0 ] \
      && echo "FAIL rows.read-whole: Content-Range 0-999/1001 stops short"
    echo "NOTE key-model: issued publishable/default, secret/default;" \
      "legacy keys $legacy"
    exit "${SC_PROBE_RC:-0}" ;;
  *) echo "node stub: unexpected call" >&2; exit 97 ;;
esac'
st_stub sleep 'exit 0'
st_stub pbcopy 'cat > "$ST_STATE/clipboard"'
st_require terraform aws psql curl gh git node sleep pbcopy

# ---- the fixture root -------------------------------------------------------

FIX=$ST_SCRATCH/root
export SITTING_ROOT=$FIX
mkdir -p "$FIX/infra/envs/staging/supabase" "$FIX/infra/envs/staging/aws" \
  "$FIX/infra/envs/staging/dns-mail" "$FIX/infra/modules/frontend-service" \
  "$FIX/infra/certs" "$FIX/infra/scripts"
write_sb_vars() {
  {
    echo '# the fixture'
    echo 'public_origin            = "https://staging.openvaa.org"'
    echo 'project_ref     = "cofbsatfrdysyphajsky"'
    echo 'public_project_id = "00000000-0000-0000-0000-000000000001"'
    [ -n "$1" ] && echo "$1"
  } > "$FIX/infra/envs/staging/supabase/terraform.tfvars"
}
write_sb_vars 'legacy_api_keys_enabled = false'
{
  echo 'aws_account_id = "471112560111"'
  echo 'aws_region     = "eu-north-1"'
  echo 'environment    = "staging"'
  echo 'name_prefix        = "openvaa"'
  echo 'parameter_path     = "/openvaa/staging/frontend"'
} > "$FIX/infra/envs/staging/aws/terraform.tfvars"
jq -n '{variables: [
  {name: "PUBLIC_SUPABASE_URL", source: "value", required: true},
  {name: "PUBLIC_SUPABASE_PUBLISHABLE_KEY", source: "parameter", required: true},
  {name: "PUBLIC_PROJECT_ID", source: "value", required: true}]}' \
  > "$FIX/infra/modules/frontend-service/task-environment.json"
echo 'fixture root certificate' > "$FIX/infra/certs/supabase-root-2021-ca.crt"
echo '// placeholder' > "$FIX/infra/scripts/probe-hosted.mjs"

# fresh FIXTURE: staging as plan 14 leaves it: the secret key under
# secret_key, the legacy keys enabled, the last deploy run of the commit
# green, the former parameter present, and the service on one completed
# deployment whose task definition names the new parameter.
fresh() {
  rm -rf "$DB"
  mkdir -p "$DB"
  printf '%s' "$URL" > "$DB/url"
  printf '%s' "$FX_SEC" > "$DB/row_secret_key"
  echo enabled > "$ST_STATE/legacy"
  : > "$ST_STATE/former-param"
  printf '[{"databaseId": 8800, "headSha": "%s", "status": "completed",' "$DEPLOY" \
    > "$ST_STATE/runs.json"
  printf ' "conclusion": "success"}]\n' >> "$ST_STATE/runs.json"
  rm -f "$ST_STATE/tf-env" "$ST_STATE/tf-bad" "$ST_STATE/applied" \
    "$ST_STATE/probe-env" "$ST_STATE/rest-reads"
}
applied_count() { grep -c . "$ST_STATE/applied" 2> /dev/null || echo 0; }
legacy_is() { test "$(cat "$ST_STATE/legacy")" = "$1"; }
reply_matches() { grep -qE "$1" "$ST_REPLY"; }
APPLY='^terraform -chdir=infra/envs/staging/supabase apply'
KEYS() { st_tty "$FX_TOKEN" "$FX_DBPASS" "$FX_PUB" "$FX_SEC" "$FX_LEGACY" "$@"; }

# godebug_every_call: every stubbed Terraform call carried
# GODEBUG=asyncpreemptoff=1, and there was at least one.
godebug_every_call() {
  local n m
  n=$(grep -c '^terraform ' "$ST_CALLS")
  m=$(grep -cx 'GODEBUG=asyncpreemptoff=1' "$ST_STATE/tf-env" 2> /dev/null)
  test "$n" -gt 0 && test "$n" = "${m:-0}" \
    && test "$n" = "$(grep -c . "$ST_STATE/tf-env")"
}

# general: the library's checks, the Terraform environment, and no stubbed
# Terraform call made with a forbidden flag or without its variables.
general() {
  if grep -q '^terraform ' "$ST_CALLS"; then
    st_check "GODEBUG=asyncpreemptoff=1 in every Terraform call" godebug_every_call
  fi
  st_check "no Terraform call with a forbidden flag, a lock change or no variables" \
    test ! -s "$ST_STATE/tf-bad"
  st_assert_not_called '-auto-approve|-target'
  st_general $SECRETS
}

st_attempt 189.1.2-10-b-selftest
A=$ST_ATTEMPT_ID
run() { st_run "$1" "$SITTING" --attempt "$A" --deploy-commit "$DEPLOY" "${@:2}"; }

# ---- 1: the happy path ------------------------------------------------------

st_scenario happy-path
fresh
KEYS y
run happy
st_assert_status 0
for l in s0_terraform=v1.16.5 s0_godebug=asyncpreemptoff=1 s0_psql_major=17 \
  s0_node=v24 s0_aws=yes s0_gh_signed_in=yes s0_attempt_shape=ok \
  s1_project_ref=$REF s1_project_id=$PID s1_region=eu-north-1 \
  s1_parameter_path=/openvaa/staging/frontend s1_account_read=yes \
  s1_tfvars_false=yes s1_status_exit=0 s1_tree_clean=yes \
  s1_uncommitted_files=0 "s1_head=$HEAD_SHA" s2_secrets_read=5 \
  s2_publishable_shape=ok s2_privileged_shape=ok s2_legacy_shape=jwt \
  s2_legacy_role=anon s3_pooler_read_exit=0 s3_conn_exit=0 \
  s3_account_read_exit=0 s3_account_ok=yes s3_dns_mail_init_exit=0 \
  s3_smtp_output_exit=0 s3_smtp_read=yes s3_identity_read_exit=0 \
  s3_identity_values_read=yes s4_health_status=200 s4_served_build_ok=yes \
  s4_page_status=200 s4_served_env_read=yes s4_served_equals_typed=yes \
  s4_row_exit=0 s4_row_shape=sb_secret s4_row_equals_typed=yes \
  s4_former_row=absent s4_storage_url_ok=yes s4_probe_exit=0 \
  s4_probe_failed=0 s4_legacy_state=enabled s4_runs_read_exit=0 \
  s4_last_run=success s4_legacy_status=206 s4_publishable_status=206 \
  s5_init_exit=0 s5_plan_unmanaged_exit=0 s6_plan_exit=2 s6_show_exit=0 \
  s6_facts_exit=0 s6_changed_resources=1 "s6_changed_address=$ADDR" \
  s6_actions=update s6_changed_attributes=legacy_api_keys_enabled \
  s6_after=false s7_confirmed=yes s7_apply_exit=0 s7_plan_after_exit=0 \
  temp_removed=yes; do
  st_assert_line "$l"
done
st_assert_no_line stopped_at=
st_assert_no_line s7_already=
st_check "one apply, of the gated disable plan" \
  test "$(cat "$ST_STATE/applied" 2> /dev/null)" = disable-one
st_check "the legacy keys are disabled" legacy_is disabled
st_assert_called '^terraform -chdir=infra/envs/staging/supabase init -input=false -no-color -lockfile=readonly$'
st_assert_called '^terraform -chdir=infra/envs/staging/supabase plan .*-detailed-exitcode -var legacy_api_keys_enabled=null'
st_assert_called '^terraform -chdir=infra/envs/staging/supabase show -json .*/disable[.]tfplan$'
st_assert_called '^terraform -chdir=infra/envs/staging/dns-mail init .*-lockfile=readonly'
st_check "the probe had the publishable key, the token and no secret key" \
  test "$(sort -u "$ST_STATE/probe-env")" = ok
st_assert_out '--rollback'
general

# ---- 2: the working tree differs from HEAD ----------------------------------

st_scenario tree-differs
fresh
st_tty n
SC_GIT_STATUS=' M infra/envs/staging/supabase/terraform.tfvars' run dirty
st_assert_status 1
st_assert_line s1_tree_clean=no
st_assert_line s1_uncommitted_files=1
st_assert_line stopped_at=1
st_assert_not_called '^terraform -chdir=infra/envs/staging/supabase'
st_assert_not_out '--rollback'
general

# ---- 3: the switch not committed --------------------------------------------

st_scenario tfvars-without-the-switch
fresh
write_sb_vars ''
st_tty n
run notfalse
write_sb_vars 'legacy_api_keys_enabled = false'
st_assert_status 1
st_assert_line s1_tfvars_false=no
st_assert_line stopped_at=1
st_assert_not_called "$APPLY"
general

# ---- 4: a legacy key that is not an anon JWT --------------------------------

st_scenario legacy-not-anon
fresh
st_tty "$FX_TOKEN" "$FX_DBPASS" "$FX_PUB" "$FX_SEC" "$FX_SERVICE"
run notanon
st_assert_status 1
st_assert_line s2_legacy_role=service_role
st_assert_line stopped_at=2
st_assert_not_called '^curl'
st_assert_not_called '^psql -X'
st_assert_not_called '^terraform -chdir=infra/envs/staging/supabase'
general

# ---- 5: the plan with the switch unmanaged exits 2 --------------------------

st_scenario unmanaged-plan-exit-2
fresh
KEYS
SC_UNMANAGED_RC=2 run unmanaged
st_assert_status 1
st_assert_line s5_plan_unmanaged_exit=2
st_assert_line "s5_changed_address=$ADDR"
st_assert_line s5_changed_attributes=name
st_assert_line stopped_at=5
st_assert_not_called "$APPLY"
st_assert_not_called 'disable[.]tfplan'
st_assert_not_out '--rollback'
general

# ---- 6 to 9: the disable plan's four refusals -------------------------------

refusal() {
  st_scenario "$1"
  fresh
  KEYS
  SC_DISABLE_VARIANT=$2 run "$1"
  st_assert_status 1
  st_assert_line s6_plan_exit=2
  st_assert_line "$3"
  st_assert_line stopped_at=6
  st_assert_not_called "$APPLY"
  st_check "nothing applied, the legacy keys still enabled" legacy_is enabled
  st_assert_not_out '--rollback'
  general
}
refusal plan-two-resources disable-two s6_changed_resources=2
refusal plan-second-attribute disable-attr \
  s6_changed_attributes=legacy_api_keys_enabled,name
refusal plan-replace disable-replace s6_actions=delete-create
refusal plan-after-true disable-after-true s6_after=true

# ---- 10: n at the confirmation ----------------------------------------------

st_scenario confirmation-declined
fresh
KEYS n
run declined
st_assert_status 1
st_assert_line s7_confirmed=no
st_assert_line stopped_at=7
st_assert_not_called "$APPLY"
st_check "nothing applied" test "$(applied_count)" = 0
st_assert_not_out '--rollback'
general

# ---- 11: the apply fails ----------------------------------------------------

st_scenario apply-fails
fresh
KEYS y
SC_APPLY_RC=1 run applyfail
st_assert_status 1
st_assert_line s7_apply_exit=1
st_check "the reply holds the apply's scrubbed error line" reply_matches \
  '^answer_s7_apply_line=Error failed to update legacy api keys unexpected status 500'
st_assert_line stopped_at=7
st_assert_out '--rollback'
general

# ---- 12: the plan's JSON is never shown or kept -----------------------------

st_scenario plan-json-kept-nowhere
fresh
KEYS y
run json
st_assert_status 0
st_check "the marked sensitive value is in the fixture plan the stub served" \
  grep -qF "$FX_MARK" "$ST_STATE/plan-disable-one.json"
st_assert_not_out "$FX_MARK"
st_assert_not_out 'resource_changes'
st_check "no reply line holds the plan's JSON" test -z "$(grep -E '[{}]' "$ST_REPLY")"
general

st_end
