#!/usr/bin/env bash
# Self-test of 189.1.2-14-switch-keys-sitting.sh (script A). Run it as
#   /bin/bash <path to this file>
# It runs the sitting under the system's bash 3.2 against a fixture
# repository root holding the staging Supabase root's variables, the
# committed root's file and placeholders for the scripts the sitting runs,
# with stubs for psql (an in-memory database in the scratch directory, with
# Storage objects, pg_net's response rows and the cleanup trigger's header
# rule; it also checks the environment each run of the bootstrap carries),
# curl (the served page, Storage, Auth, send-email and the Management API's
# logs, each checking the headers it is sent), gh (the pooler host, the
# branch head, the runs and the dispatch), git, node (the probe), uuidgen,
# sleep and pbcopy. jq, shasum, base64 and the text tools run for real. No
# AWS, GitHub or Supabase call leaves this script, and the fixture keys,
# addresses and hosts are built here at run time.

HERE=$(cd "$(dirname "$0")" && pwd)
SITTING=$HERE/189.1.2-14-switch-keys-sitting.sh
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
AT=@
FX_TOKEN="${SBP}_fixtureAccess0Token1Value2For3Tests"
FX_DBPASS="fixture-database-Pass4Value5"
FX_PUB="${SB}_publishable_fixturePublic0Value1For2Tests"
FX_SEC="${SB}_secret_fixturePrivileged6Value7For8Tests"
FX_JWT=$(jwt_of anon)
FX_LEGACY=$(jwt_of service_role)
FX_SESSION=$(jwt_of authenticated)
FX_HOST="aws-1-eu-north-1.$POOL.supabase.com"
FX_ADDR="smoke-admin${AT}example.org"
FX_APASS="fixture-admin-Pass6Value7"
SECRETS="$FX_TOKEN $FX_DBPASS $FX_PUB $FX_SEC $FX_JWT $FX_LEGACY $FX_SESSION"
SECRETS="$SECRETS $FX_HOST $FX_ADDR $FX_APASS"
DEPLOY=$(printf 'a%.0s' 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 \
  21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40)
OTHER_COMMIT=$(printf '%s' "$DEPLOY" | tr a b)
REF=cofbsatfrdysyphajsky
PID=00000000-0000-0000-0000-000000000001
CAND=5a0c1f2e-3d4b-4c6a-8e9f-0a1b2c3d4e5f
OBJ="$PID/candidates/$CAND/0f1e2d3c-4b5a-4978-8695-a4b3c2d1e0f9.png"
URL="https://$REF.supabase.co"
for v in pub:FX_PUB sec:FX_SEC host:FX_HOST url:URL token:FX_TOKEN \
  addr:FX_ADDR apass:FX_APASS session:FX_SESSION; do
  eval "printf '%s' \"\$${v#*:}\" > \"\$ST_STATE/fx-${v%%:*}\""
done
DB=$ST_STATE/db
export SC_DEPLOY_REF=$DEPLOY SC_SERVED_BUILD=$DEPLOY SC_BRANCH_HEAD=$DEPLOY

# ---- stubs ------------------------------------------------------------------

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
shape() {
  case $(cat "$1") in
    sb_secret_*) echo sb_secret ;;
    eyJ*) echo jwt ;;
    *) echo other ;;
  esac
}
dig() { shasum -a 256 < "$1" | cut -d" " -f1; }
case $file in
  infra/scripts/bootstrap.sql)
    if [ "$SUPABASE_SECRET_KEY" = "$(cat "$ST_STATE/fx-sec")" ] \
      && [ "$BOOTSTRAP_STORAGE_URL" = "$(cat "$db/url")" ] \
      && [ "$BOOTSTRAP_BEHIND_CLOUDFLARE" = true ] \
      && [ "$PUBLIC_PROJECT_ID" = 00000000-0000-0000-0000-000000000001 ] \
      && [ -z "${SUPABASE_SERVICE_ROLE_KEY:-}" ] \
      && [ -z "${BOOTSTRAP_ACCESS_CALLER_MAX:-}" ]; then
      echo ok > "$ST_STATE/boot-env"
    else
      echo bad > "$ST_STATE/boot-env"
    fi
    if [ "${SC_BOOT_RC:-0}" -ne 0 ]; then
      echo "bootstrap: SUPABASE_SECRET_KEY is not set" >&2
      echo "psql:infra/scripts/bootstrap.sql:161: ERROR:  bootstrap: required" \
        "environment variables are not set or malformed, and nothing was written" >&2
      exit "$SC_BOOT_RC"
    fi
    printf "%s" "$SUPABASE_SECRET_KEY" > "$db/row_secret_key"
    rm -f "$db/row_service_role_key"
    printf "%s" "$BOOTSTRAP_STORAGE_URL" > "$db/url"
    echo true > "$db/behind"
    exit 0 ;;
  infra/scripts/check-deployment-settings.sql)
    if [ "${SC_SETTINGS_RC:-0}" -ne 0 ]; then
      echo "psql:infra/scripts/check-deployment-settings.sql:39: ERROR:" \
        "check-deployment-settings: behind_cloudflare is false" >&2
    fi
    exit "${SC_SETTINGS_RC:-0}" ;;
  infra/scripts/check-seed.sql) exit "${SC_SEED_RC:-0}" ;;
  "") ;;
  *) echo "psql stub: unexpected file" >&2; exit 97 ;;
esac
sql=$(cat)
q=$(printf "%s\n" "$sql" | sed -n "s/^-- q:\([a-z-]*\).*/\1/p" | head -n 1)
printf "%s\n" "psql-q $q" >> "$ST_CALLS"
case $q in
  history) tr " " "\n" < "$db/versions" ;;
  pre)
    n=0
    for k in secret_key service_role_key; do
      [ -f "$db/row_$k" ] && n=$((n + 1))
    done
    echo "s4_rows=$n"
    for k in secret_key service_role_key; do
      [ -f "$db/row_$k" ] && echo "s4_row=$k"
    done
    for k in secret_key service_role_key; do
      [ -f "$db/row_$k" ] && echo "s4_row_shape=$(shape "$db/row_$k")"
    done
    echo "s4_pgnet_table=$(cat "$db/pgnet_table")"
    echo "d_url=$(cat "$db/url")"
    echo "d_behind=$(cat "$db/behind")"
    for k in secret_key service_role_key; do
      [ -f "$db/row_$k" ] && echo "d_digest=$k $(dig "$db/row_$k")"
    done ;;
  after)
    if [ -f "$db/row_secret_key" ]; then
      echo "s5_row_shape=$(shape "$db/row_secret_key")"
    else
      echo "s5_row_shape=absent"
    fi
    if [ -f "$db/row_service_role_key" ]; then
      echo "s5_former_row=present"
    else
      echo "s5_former_row=absent"
    fi
    [ -f "$db/row_secret_key" ] && echo "d_digest=$(dig "$db/row_secret_key")"
    echo "d_url=$(cat "$db/url")"
    echo "d_behind=$(cat "$db/behind")" ;;
  candidate) cat "$db/candidate" ;;
  object)
    name=$(printf "%s\n" "$sql" | sed -n "s/.*name = .\(.*\).;$/\1/p")
    grep -cxF "$name" "$db/objects" ;;
  pgnet-max) tail -n 1 "$db/pgnet" | cut -d" " -f1 ;;
  delete)
    path=$(printf "%s\n" "$sql" \
      | sed -n "s/.*delete_storage_object(.public-assets., .\(.*\).);$/\1/p")
    case $(cat "$db/row_secret_key") in
      sb_*) echo apikey > "$ST_STATE/trigger-branch" ;;
      *) echo bearer > "$ST_STATE/trigger-branch" ;;
    esac
    id=$(( $(tail -n 1 "$db/pgnet" | cut -d" " -f1) + 1 ))
    if [ "${SC_PGNET_STATUS:-200}" = 200 ]; then
      grep -vxF "$path" "$db/objects" > "$db/objects.new"
      mv "$db/objects.new" "$db/objects"
      echo "$id 200 {\"message\":\"Successfully deleted\"}" >> "$db/pgnet"
    else
      echo "$id $SC_PGNET_STATUS {\"statusCode\":\"403\",\"error\":\"Unauthorized\"," \
        "\"message\":\"Invalid Compact JWS\"}" >> "$db/pgnet"
    fi
    echo ;;
  pgnet-wait)
    after=$(printf "%s\n" "$sql" | sed -n "s/.*where id > \([0-9]*\) .*/\1/p" \
      | head -n 1)
    row=$(awk -v a="$after" "\$1 > a { print; exit }" "$db/pgnet")
    if [ -n "$row" ]; then
      echo "d_status=$(echo "$row" | cut -d" " -f2)"
      echo "d_content=$(echo "$row" | cut -d" " -f3-)"
      echo "d_error="
    fi ;;
  holders) echo "${SC_HOLDERS:-1}" ;;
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
    -w | --max-time | --data-urlencode | -D) shift ;;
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
case $url in
  https://staging.openvaa.org/api/health)
    printf "{\"status\":\"ok\",\"build\":\"%s\"}" "$SC_SERVED_BUILD" \
      | reply "${SC_HEALTH_STATUS:-200}" ;;
  https://staging.openvaa.org/)
    n=${SC_SERVED_NAME:-PUBLIC_SUPABASE_PUBLISHABLE_KEY}
    {
      printf "<!doctype html>\n<html lang=\"en\">\n<body>\n\t\t<script>\n"
      printf "\t\t\t\t__sveltekit_x = {\n"
      printf "\t\t\t\t\t\tenv: {\"PUBLIC_SUPABASE_URL\":\"%s\",\"%s\":\"%s\"},\n" \
        "$(fx url)" "$n" "$(fx pub)"
      printf "\t\t\t\t\t};\n\t\t</script>\n</body>\n</html>\n"
    } | reply 200 ;;
  "$(fx url)"/storage/v1/object/public-assets/*)
    path=${url#*/public-assets/}
    if [ "$(cat "$hdr")" = "apikey: $(fx sec)" ]; then
      echo "ok $(mode "$hdr")" > "$ST_STATE/storage-headers-$method"
    fi
    if [ "$method" = POST ]; then
      if [ "${SC_UPLOAD_STATUS:-200}" = 200 ]; then
        echo "$path" >> "$db/objects"
        printf "{\"Key\":\"public-assets/%s\"}" "$path" | reply 200
      else
        printf "{\"statusCode\":\"403\",\"error\":\"Unauthorized\"," \
          | reply "$SC_UPLOAD_STATUS"
      fi
    elif [ "$method" = DELETE ]; then
      grep -vxF "$path" "$db/objects" > "$db/objects.new"
      mv "$db/objects.new" "$db/objects"
      printf "[]" | reply 200
    fi ;;
  "$(fx url)/auth/v1/token?grant_type=password")
    body=$(cat)
    if [ "$(cat "$hdr")" = "apikey: $(fx pub)" ] \
      && [ "$(printf "%s" "$body" | jq -r .email)" = "$(fx addr)" ] \
      && [ "$(printf "%s" "$body" | jq -r .password)" = "$(fx apass)" ]; then
      f="{access_token: \$t, user: {id: \"7b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9\","
      f="$f email: \$a}}"
      jq -n --arg t "$(fx session)" --arg a "$(fx addr)" "$f" | reply 200
    else
      printf "{\"error_code\":\"invalid_credentials\"}" | reply 400
    fi ;;
  "$(fx url)/functions/v1/send-email")
    want=$(printf "apikey: %s\nAuthorization: Bearer %s" "$(fx pub)" "$(fx session)")
    b=${data#@}
    if [ "$(cat "$hdr")" = "$want" ] && [ "$(mode "$hdr")" = 600 ] \
      && jq -e ".dry_run == true and .project_id == \"00000000-0000-0000-0000-000000000001\"
        and .recipient_user_ids == [\"7b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9\"]" \
        "$b" > /dev/null; then
      f="{success: true, dry_run: true, results: [{user_id: \"u\", email: \$a,"
      f="$f subject: \"Dry run\", body: \"Dry run\"}]}"
      jq -n --arg a "$(fx addr)" "$f" | reply 200
    else
      printf "{\"error\":\"Forbidden\"}" | reply 403
    fi ;;
  "$(fx url)/auth/v1/logout") printf "" | reply 204 ;;
  "https://api.supabase.com/v1/projects/cofbsatfrdysyphajsky/analytics/endpoints/logs.all")
    if [ "$(cat "$hdr")" = "Authorization: Bearer $(fx token)" ]; then
      echo "ok $(mode "$hdr")" > "$ST_STATE/logs-headers"
    fi
    m="[api-keys] the secret key is read from"
    case ${SC_LOGS:-dictionary} in
      dictionary)
        printf "{\"result\":[{\"event_message\":\"%s SUPABASE_SECRET_KEYS\"}]}" "$m" \
          | reply 200 ;;
      legacy)
        printf "{\"result\":[{\"event_message\":\"%s SUPABASE_SERVICE_ROLE_KEY\"}]}" \
          "$m" | reply 200 ;;
      refused) printf "{\"message\":\"Unauthorized\"}" | reply 401 ;;
    esac ;;
  *) echo "curl stub: unexpected URL" >&2; printf "000"; exit 6 ;;
esac'

st_stub gh '
case "$1 $2" in
  "auth status") exit 0 ;;
  "variable get")
    [ "$*" = "variable get SUPABASE_POOLER_HOST --env staging" ] || exit 97
    cat "$ST_STATE/fx-host"; echo ;;
  "api repos/{owner}/{repo}/git/ref/heads/deploy/staging") echo "$SC_BRANCH_HEAD" ;;
  "run list") cat "$ST_STATE/runs.json" ;;
  "workflow run")
    [ "$*" = "workflow run deploy.yml --ref deploy/staging" ] || exit 97
    if [ "${SC_DISPATCH_RC:-0}" -ne 0 ]; then
      echo "could not create workflow dispatch event: HTTP 403: Resource not" \
        "accessible by integration" >&2
      exit "$SC_DISPATCH_RC"
    fi
    f=". + [{databaseId: 9001, headSha: \$h, status: \"queued\","
    f="$f createdAt: \"2026-11-28T18:00:00Z\", event: \"workflow_dispatch\"}]"
    jq --arg h "$SC_BRANCH_HEAD" "$f" "$ST_STATE/runs.json" > "$ST_STATE/runs.new"
    mv "$ST_STATE/runs.new" "$ST_STATE/runs.json" ;;
  *) echo "gh stub: unexpected call" >&2; exit 97 ;;
esac'
st_stub git '
case "$*" in
  "rev-parse --verify --quiet refs/evidence/189.1.2/deploy^{commit}")
    [ -n "${SC_DEPLOY_REF:-}" ] || exit 1
    echo "$SC_DEPLOY_REF" ;;
  *) echo "git stub: unexpected call" >&2; exit 97 ;;
esac'
st_stub node '
case "$*" in
  --version) echo v24.21.0 ;;
  "infra/scripts/probe-hosted.mjs --root infra/envs/staging/supabase")
    if [ "$SUPABASE_PUBLISHABLE_KEY" = "$(cat "$ST_STATE/fx-pub")" ] \
      && [ "$SUPABASE_ACCESS_TOKEN" = "$(cat "$ST_STATE/fx-token")" ] \
      && [ -n "$PGPASSWORD" ] && [ -z "${SUPABASE_SECRET_KEY:-}" ]; then
      echo ok > "$ST_STATE/probe-env"
    fi
    echo "PASS api.max-rows"
    echo "PASS auth.site-url"
    [ "${SC_PROBE_RC:-0}" -ne 0 ] \
      && echo "FAIL rows.read-whole: Content-Range 0-999/1001 stops short"
    echo "NOTE key-model: issued publishable/default, secret/default;" \
      "legacy keys ${SC_LEGACY:-enabled}"
    exit "${SC_PROBE_RC:-0}" ;;
  *) echo "node stub: unexpected call" >&2; exit 97 ;;
esac'
st_stub uuidgen 'echo 0F1E2D3C-4B5A-4978-8695-A4B3C2D1E0F9'
st_stub sleep 'exit 0'
st_stub pbcopy 'cat > "$ST_STATE/clipboard"'
st_require psql curl gh git node uuidgen sleep pbcopy

# ---- the fixture root -------------------------------------------------------

FIX=$ST_SCRATCH/root
export SITTING_ROOT=$FIX
mkdir -p "$FIX/infra/envs/staging/supabase" "$FIX/infra/certs" "$FIX/infra/scripts"
{
  echo '# the fixture'
  echo 'project_ref              = "cofbsatfrdysyphajsky"'
  echo 'public_origin            = "https://staging.openvaa.org"'
  echo 'public_project_id = "00000000-0000-0000-0000-000000000001"'
} > "$FIX/infra/envs/staging/supabase/terraform.tfvars"
echo 'fixture root certificate' > "$FIX/infra/certs/supabase-root-2021-ca.crt"
for f in bootstrap.sql check-deployment-settings.sql check-seed.sql \
  probe-hosted.mjs; do
  echo '-- placeholder' > "$FIX/infra/scripts/$f"
done

# fresh_db [KEY VALUE]...: the database as plan 13's deploy leaves it, the
# legacy JWT under secret_key, unless rows are given; no open deploy run.
fresh_db() {
  rm -rf "$DB"
  mkdir -p "$DB"
  echo "00001 00002 00003 00004 00005 00006" > "$DB/versions"
  echo present > "$DB/pgnet_table"
  printf '%s' "$URL" > "$DB/url"
  echo true > "$DB/behind"
  echo "$CAND" > "$DB/candidate"
  : > "$DB/objects"
  echo "41 200 {}" > "$DB/pgnet"
  if [ $# -eq 0 ]; then
    printf '%s' "$FX_LEGACY" > "$DB/row_secret_key"
  fi
  while [ $# -ge 2 ]; do
    printf '%s' "$2" > "$DB/row_$1"
    shift 2
  done
  printf '[{"databaseId": 8700, "headSha": "%s", "status": "completed",' "$DEPLOY" \
    > "$ST_STATE/runs.json"
  printf ' "createdAt": "2026-11-28T12:00:00Z"}]\n' >> "$ST_STATE/runs.json"
  rm -f "$ST_STATE/boot-env" "$ST_STATE/trigger-branch" "$ST_STATE/probe-env" \
    "$ST_STATE/logs-headers" "$ST_STATE"/storage-headers-*
}
row_is_sec() { cmp -s "$DB/row_secret_key" "$ST_STATE/fx-sec"; }
state_is() { test "$(cat "$ST_STATE/$1" 2> /dev/null)" = "$2"; }
no_objects() { test ! -s "$DB/objects"; }
reply_matches() { grep -qE "$1" "$ST_REPLY"; }
BOOT='^psql -X -w -f infra/scripts/bootstrap.sql'
DISPATCH='^gh workflow run'
UPLOAD="^curl .* -X POST .*/storage/v1/object/public-assets/$OBJ\$"
CLEANUP="^curl .* -X DELETE .*/storage/v1/object/public-assets/$OBJ\$"
KEYS() { st_tty "$FX_TOKEN" "$FX_DBPASS" "$FX_PUB" "$FX_SEC" "$@"; }

st_attempt 189.1.2-09-a-selftest
A=$ST_ATTEMPT_ID
run() { st_run "$1" "$SITTING" --attempt "$A" --deploy-commit "$DEPLOY" "${@:2}"; }

# ---- 1: the happy path ------------------------------------------------------

st_scenario happy-path
fresh_db
KEYS y y "$FX_ADDR" "$FX_APASS" y
run happy
st_assert_status 0
for l in s0_psql_major=17 s0_node=v24 s0_jq=yes s0_curl=yes s0_shasum=yes \
  s0_gh_signed_in=yes s0_attempt_shape=ok s0_deploy_commit_shape=ok \
  s1_project_ref=$REF s1_project_id=$PID \
  s1_public_origin=https://staging.openvaa.org s1_scripts_present=yes \
  s1_deploy_commit_ok=yes s2_secrets_read=4 s2_publishable_shape=ok \
  s2_privileged_shape=ok s3_pooler_host_read=yes s3_root_present=yes \
  s3_sslmode=verify-full s3_conn_exit=0 s4_history_exit=0 \
  "s4_versions=00001 00002 00003 00004 00005 00006" s4_health_status=200 \
  "s4_served_build_head=$DEPLOY" s4_served_build_ok=yes s4_page_status=200 \
  s4_served_env_read=yes s4_served_publishable_present=yes \
  s4_served_equals_typed=yes s4_served_retired_name=absent s4_rows=1 \
  s4_row=secret_key s4_row_shape=jwt s4_row_equals_typed=no \
  s4_pgnet_table=present s4_storage_url_ok=yes s4_behind_cloudflare=true \
  s5_confirmed=yes s5_bootstrap_exit=0 s5_after_exit=0 s5_row_shape=sb_secret \
  s5_row_equals_typed=yes s5_former_row=absent s5_storage_url_same=yes \
  s5_behind_cloudflare=true s5_settings_exit=0 s5_seed_exit=0 \
  s6_candidate_exit=0 s6_candidate_read=yes s6_path_admitted=yes \
  s6_confirmed=yes s6_upload_curl_exit=0 s6_upload_status=200 \
  s6_object_rows_before_exit=0 s6_object_rows_before=1 s6_pgnet_max_exit=0 \
  s6_delete_call_exit=0 s6_wait_exit=0 s6_delete_status=200 \
  s6_object_rows_after_exit=0 s6_object_rows_after=0 s6_object_gone=yes \
  s7_holders_exit=0 s7_holders=1 s7_signin_curl_exit=0 s7_signin_status=200 \
  s7_send_email_curl_exit=0 s7_send_email=200 \
  s7_dry_run_answer=yes s7_dry_run_results=1 s7_signout_status=204 \
  s8_probe_exit=0 s8_probe_passed=2 s8_probe_failed=0 s8_legacy_state=enabled \
  s8_logs_since=deploy-run s8_logs_curl_exit=0 s8_logs_status=200 \
  s8_source_lines_dictionary=1 \
  s8_source_lines_legacy=0 s8_function_source=dictionary \
  s9_branch_read_exit=0 s9_branch_head_ok=yes s9_runs_read_exit=0 \
  s9_confirmed=yes s9_dispatch_exit=0 s9_run_id=9001 "s9_run_head=$DEPLOY" \
  temp_removed=yes; do
  st_assert_line "$l"
done
st_assert_no_line stopped_at=
st_assert_no_line s6_cleanup_status=
st_check "one bootstrap run" test "$(grep -c "$BOOT" "$ST_CALLS")" = 1
st_check "the bootstrap ran with the typed secret key and the stored values" \
  state_is boot-env ok
st_check "the secret_key row holds the typed key" row_is_sec
st_check "the upload sent the secret key as apikey alone, from a mode-600 file" \
  state_is storage-headers-POST "ok 600"
st_check "the trigger took its sb_ branch (apikey)" state_is trigger-branch apikey
st_check "no object is left in public-assets" no_objects
st_check "the probe had the publishable key, the token and no secret key" \
  state_is probe-env ok
st_check "the logs read sent the token as the Bearer, from a mode-600 file" \
  state_is logs-headers "ok 600"
st_check "one dispatch" test "$(grep -c "$DISPATCH" "$ST_CALLS")" = 1
st_assert_called '^gh variable get SUPABASE_POOLER_HOST --env staging'
st_assert_called "$UPLOAD"
st_assert_called 'psql-q delete'
st_assert_not_called "$CLEANUP"
st_assert_not_called 'put-parameter|delete-parameter'
st_assert_out 'the cleanup row can be put back on'
st_general $SECRETS

# ---- 2: a secret key with the wrong prefix ----------------------------------

st_scenario secret-key-wrong-prefix
fresh_db
st_tty "$FX_TOKEN" "$FX_DBPASS" "$FX_PUB" "$FX_PUB"
run wrongsec
st_assert_status 1
st_assert_line s2_privileged_shape=publishable
st_assert_line stopped_at=2
st_assert_not_called '^curl'
st_assert_not_called '^psql -X'
st_assert_not_called '^gh variable'
st_general $SECRETS

# ---- 3: a JWT typed for the secret key --------------------------------------

st_scenario jwt-for-secret-key
fresh_db
st_tty "$FX_TOKEN" "$FX_DBPASS" "$FX_PUB" "$FX_LEGACY"
run jwtsec
st_assert_status 1
st_assert_line s2_privileged_shape=jwt
st_assert_line stopped_at=2
st_assert_not_called '^curl'
st_assert_not_called '^psql -X'
st_general $SECRETS

# ---- 4: the connection refused ----------------------------------------------

st_scenario connection-refused
fresh_db
KEYS n
SC_CONN_RC=2 run conn
st_assert_status 1
st_assert_line s3_conn_exit=2
st_check "the reply holds the scrubbed connection error" reply_matches \
  '^answer_s3_conn_line=psql error connection to server at "\(POOLER\)" \(\(IP\)\)'
st_assert_line stopped_at=3
st_assert_not_called 'psql-q'
st_general $SECRETS

# ---- 5: a history that ends at 00005 ----------------------------------------

st_scenario history-ends-00005
fresh_db
echo "00001 00002 00003 00004 00005" > "$DB/versions"
KEYS n
run h5
st_assert_status 1
st_assert_line "s4_versions=00001 00002 00003 00004 00005"
st_assert_line stopped_at=4
st_assert_not_called "$BOOT"
st_general $SECRETS

# ---- 6: a served page still on the retired name -----------------------------

st_scenario served-retired-name
fresh_db
KEYS n
SC_SERVED_NAME=PUBLIC_SUPABASE_ANON_KEY run retired
st_assert_status 1
st_assert_line s4_served_retired_name=present
st_assert_line s4_served_publishable_present=no
st_assert_line stopped_at=4
st_assert_not_called "$BOOT"
st_general $SECRETS

# ---- 7: a served build that is not the deploy commit ------------------------

st_scenario served-build-differs
fresh_db
KEYS n
SC_SERVED_BUILD=$OTHER_COMMIT run build
st_assert_status 1
st_assert_line s4_served_build_ok=no
st_assert_line "s4_served_build_head=$OTHER_COMMIT"
st_assert_line stopped_at=4
st_assert_not_called "$BOOT"
st_general $SECRETS

# ---- 8: both rows present ---------------------------------------------------

st_scenario both-rows
fresh_db secret_key "$FX_LEGACY" service_role_key "$FX_LEGACY"
KEYS n
run both
st_assert_status 1
st_assert_line s4_rows=2
st_assert_line stopped_at=4
st_assert_not_called "$BOOT"
st_general $SECRETS

# ---- 9: the row under its former key alone ----------------------------------

st_scenario former-row-alone
fresh_db service_role_key "$FX_LEGACY"
KEYS y y "$FX_ADDR" "$FX_APASS" y
run former
st_assert_status 0
for l in s4_rows=1 s4_row=service_role_key s4_row_shape=jwt \
  s5_bootstrap_exit=0 s5_row_shape=sb_secret s5_row_equals_typed=yes \
  s5_former_row=absent s6_delete_status=200; do
  st_assert_line "$l"
done
st_check "the bootstrap ran with the typed secret key and the stored values" \
  state_is boot-env ok
st_general $SECRETS

# ---- 10: the bootstrap exits 3 ----------------------------------------------

st_scenario bootstrap-exit-3
fresh_db
KEYS y n
SC_BOOT_RC=3 run boot3
st_assert_status 1
st_assert_line s5_bootstrap_exit=3
st_check "the reply holds the bootstrap's first error line" reply_matches \
  '^answer_s5_bootstrap_line=psql infra/scripts/bootstrap.sql 161 ERROR bootstrap required'
st_assert_line s5_row_shape=jwt
st_assert_line stopped_at=5
st_assert_not_called "$UPLOAD"
st_general $SECRETS

# ---- 11: step 5 declined ----------------------------------------------------

st_scenario bootstrap-declined
fresh_db
KEYS n
run decline5
st_assert_status 1
st_assert_line s5_confirmed=no
st_assert_line stopped_at=5
st_assert_not_called "$BOOT"
st_general $SECRETS

# ---- 12: the row already equal to the typed key -----------------------------

st_scenario row-already-equal
fresh_db secret_key "$FX_SEC"
KEYS y "$FX_ADDR" "$FX_APASS" y
run equal
st_assert_status 0
for l in s4_row=secret_key s4_row_shape=sb_secret s4_row_equals_typed=yes \
  s5_already=yes s5_row_equals_typed=yes s5_settings_exit=0 s5_seed_exit=0; do
  st_assert_line "$l"
done
st_assert_no_line s5_confirmed=
st_assert_not_called "$BOOT"
st_general $SECRETS

# ---- 13: a resume at step 6 -------------------------------------------------

st_scenario resume-from-6
fresh_db secret_key "$FX_SEC"
KEYS y "$FX_ADDR" "$FX_APASS" y
run resume6 --from 6
st_assert_status 0
st_assert_line s0_resumed_from=6
st_assert_line s4_row_equals_typed=yes
st_assert_line s6_object_gone=yes
st_assert_no_line 's5_'
st_assert_not_called "$BOOT"
st_general $SECRETS

# ---- 14: pg_net answers 400 -------------------------------------------------

st_scenario pgnet-400-cleaned-up
fresh_db
KEYS y y n
SC_PGNET_STATUS=400 run pg400
st_assert_status 1
st_assert_line s6_delete_status=400
st_check "the reply holds the response content's first line" reply_matches \
  '^answer_s6_delete_line=.*Invalid Compact JWS'
st_assert_line s6_object_gone=no
st_assert_line stopped_at=6
st_assert_called "$CLEANUP"
st_assert_line s6_cleanup_status=200
st_check "the clean-up left no object in public-assets" no_objects
st_check "the clean-up sent the secret key as apikey alone" \
  state_is storage-headers-DELETE "ok 600"
st_assert_not_called 'psql-q holders'
st_general $SECRETS

# ---- 15: the upload refused -------------------------------------------------

st_scenario upload-refused
fresh_db
KEYS y y n
SC_UPLOAD_STATUS=403 run up403
st_assert_status 1
st_assert_line s6_upload_status=403
st_check "the reply holds the refusal's text" reply_matches \
  '^answer_s6_upload_line=.*Unauthorized'
st_assert_line stopped_at=6
st_assert_not_called 'psql-q delete'
st_assert_not_called "$CLEANUP"
st_general $SECRETS

# ---- 16: D-04, no holder: skipped -------------------------------------------

st_scenario send-email-skipped-no-holder
fresh_db
KEYS y y y
SC_HOLDERS=0 run noholder
st_assert_status 0
st_assert_line s7_holders=0
st_assert_line s7_send_email=skipped
st_check "the reply holds the reason" reply_matches \
  '^answer_s7_skip_reason=no user holds project.edit_entities'
st_assert_not_called 'auth/v1/token'
st_assert_not_called 'send-email'
st_assert_not_out 'address: '
st_general $SECRETS

# ---- 17: D-04, a holder: the dry run ----------------------------------------

st_scenario send-email-dry-run-holder
fresh_db
KEYS y y "$FX_ADDR" "$FX_APASS" y
SC_HOLDERS=2 run holder
st_assert_status 0
for l in s7_holders=2 s7_signin_status=200 s7_send_email=200 \
  s7_dry_run_answer=yes s7_dry_run_results=1 s7_signout_status=204; do
  st_assert_line "$l"
done
st_assert_called 'functions/v1/send-email'
st_assert_called 'auth/v1/logout'
st_general $SECRETS

# ---- 17b: D-04, a holder whose sign-in is refused ---------------------------

st_scenario send-email-sign-in-refused
fresh_db
KEYS y y "$FX_ADDR" wrong-password n
run signin
st_assert_status 1
st_assert_line s7_signin_status=400
st_check "the reply holds the refusal's text" reply_matches \
  '^answer_s7_signin_line=.*invalid_credentials'
st_assert_not_called 'functions/v1/send-email'
st_assert_line stopped_at=7
st_general $SECRETS

# ---- 18: the probe exits 1 --------------------------------------------------

st_scenario probe-exit-1
fresh_db
KEYS y y "$FX_ADDR" "$FX_APASS" n
SC_PROBE_RC=1 run probe1
st_assert_status 1
st_assert_line s8_probe_exit=1
st_assert_line s8_probe_failed=1
st_check "the reply holds the failing check" reply_matches \
  '^answer_s8_probe_line=FAIL rows.read-whole Content-Range'
st_assert_line stopped_at=8
st_assert_not_called "$DISPATCH"
st_general $SECRETS

# ---- 19: the functions logged the fallback: stopped -------------------------

st_scenario function-source-legacy-stops
fresh_db
KEYS y y "$FX_ADDR" "$FX_APASS" y
SC_LOGS=legacy run legacy
st_assert_status 1
st_assert_line s8_source_lines_legacy=1
st_assert_line s8_function_source=legacy
st_assert_line stopped_at=8
st_assert_not_called "$DISPATCH"
st_assert_not_out 'SUPABASE_SERVICE_ROLE_KEY"'
st_general $SECRETS

# ---- 20: the logs refused to the token: unreadable, going on ----------------

st_scenario function-source-unreadable-goes-on
fresh_db
KEYS y y "$FX_ADDR" "$FX_APASS" y
SC_LOGS=refused run unreadable
st_assert_status 0
st_assert_line s8_logs_status=401
st_check "the reply holds the refusal's text" reply_matches \
  '^answer_s8_logs_line=.*Unauthorized'
st_assert_line s8_function_source=unreadable
st_assert_line "s8_source_note=script B proves the source by a call straight after its apply"
st_assert_line s9_dispatch_exit=0
st_general $SECRETS

# ---- 21: a run already in progress ------------------------------------------

st_scenario run-already-open
fresh_db
printf '[{"databaseId": 8800, "headSha": "%s", "status": "in_progress"}]\n' \
  "$DEPLOY" > "$ST_STATE/runs.json"
KEYS y y "$FX_ADDR" "$FX_APASS"
run open
st_assert_status 0
st_assert_line s9_already=yes
st_assert_line s9_run_id=8800
st_assert_line "s9_run_head=$DEPLOY"
st_assert_no_line s9_confirmed=
st_assert_not_called "$DISPATCH"
st_general $SECRETS

# ---- 22: the dispatch refused -----------------------------------------------

st_scenario dispatch-fails
fresh_db
KEYS y y "$FX_ADDR" "$FX_APASS" y n
SC_DISPATCH_RC=1 run dispatch
st_assert_status 1
st_assert_line s9_dispatch_exit=1
st_check "the reply holds the dispatch's error line" reply_matches \
  '^answer_s9_dispatch_line=could not create workflow dispatch event HTTP 403'
st_assert_line s9_run_id=none
st_assert_line stopped_at=9
st_general $SECRETS

# ---- 23: a resume at step 9 -------------------------------------------------

st_scenario resume-from-9
fresh_db secret_key "$FX_SEC"
KEYS y
run resume9 --from 9
st_assert_status 0
st_assert_line s0_resumed_from=9
st_assert_line s9_dispatch_exit=0
st_assert_line s9_run_id=9001
st_assert_no_line 's[5678]_'
st_assert_not_called "$BOOT"
st_assert_not_called "$UPLOAD"
st_assert_not_called 'psql-q delete'
st_assert_not_called 'probe-hosted'
st_general $SECRETS

# ---- 24: an interrupt inside a helper whose output goes to a log ------------
# A cut that forwards to the real one sends TERM to the sitting while step 8
# runs scrub with its output redirected to a log the clean-up removes. It
# fires on the first cut once step 8's s8-bad.txt exists, which is that
# scrub's: every earlier scrub runs inside a command substitution. The reply
# must still reach the terminal, the clipboard and the reply file. This cut
# is not left in the stub directory after the scenario: every other scenario
# runs the real one.

st_scenario interrupt-in-redirected-helper
fresh_db
KEYS y y "$FX_ADDR" "$FX_APASS" y
REAL_CUT=$(PATH=$ST_REAL_PATH command -v cut)
cat > "$ST_STUBS/cut" <<STUB
#!/bin/bash
if [ "\$1" = -c ] && [ ! -e "\$ST_STATE/killed" ]; then
  for f in "$ST_SCRATCH"/tmp/openvaa-sitting.*/s8-bad.txt; do
    if [ -e "\$f" ]; then
      : > "\$ST_STATE/killed"
      kill -TERM "\$PPID"
    fi
  done
fi
exec "$REAL_CUT" "\$@"
STUB
chmod 700 "$ST_STUBS/cut"
rm -f "$ST_STATE/killed"
run interrupt
rm -f "$ST_STUBS/cut"
st_check "the interrupt arrived inside the redirected helper" \
  test -e "$ST_STATE/killed"
st_assert_status 130
st_assert_out 'Interrupted.'
st_assert_out '---- the reply ----'
st_assert_out 'The sitting stopped at step 8.'
st_check "the reply was saved and named in the output" \
  test -n "$ST_REPLY" -a -f "$ST_REPLY"
st_check "the clipboard holds the reply" \
  cmp -s "$ST_STATE/clipboard" "$ST_REPLY"
for l in s6_object_gone=yes s8_probe_exit=0 s8_probe_passed=2 \
  s8_probe_failed=0 stopped_at=8 temp_removed=yes; do
  st_assert_line "$l"
done
st_assert_no_line s8_legacy_state=
st_assert_no_line s9_
st_check "no object is left in public-assets" no_objects
st_assert_not_called "$DISPATCH"
st_general $SECRETS

st_end
