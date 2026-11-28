#!/usr/bin/env bash
# Self-test of 189.1.2-14-switch-keys-sitting.sh (script A). Run it as
#   /bin/bash <path to this file>
# It runs the sitting under the system's bash 3.2 against a fixture
# repository root holding the staging Supabase root's variables, the
# committed root's file and placeholders for the scripts the sitting runs,
# with stubs for psql (an in-memory database in the scratch directory, which
# also checks the environment each run of the bootstrap carries), curl
# (which also checks the headers each request carries), gh, git, node,
# uuidgen, sleep and pbcopy. jq, shasum, base64 and the text tools run for
# real. No AWS, GitHub or Supabase call leaves this script, and the fixture
# keys, addresses and hosts are built here at run time.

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
FX_OTHER_SEC="${SB}_secret_fixtureOther9Value0For1Tests"
FX_JWT=$(jwt_of anon)
FX_LEGACY=$(jwt_of service_role)
FX_HOST="aws-1-eu-north-1.$POOL.supabase.com"
SECRETS="$FX_TOKEN $FX_DBPASS $FX_PUB $FX_SEC $FX_OTHER_SEC $FX_JWT $FX_LEGACY"
SECRETS="$SECRETS $FX_HOST"
DEPLOY=$(printf 'a%.0s' 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 \
  21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40)
OTHER_COMMIT=$(printf '%s' "$DEPLOY" | tr a b)
REF=cofbsatfrdysyphajsky
PID=00000000-0000-0000-0000-000000000001
URL="https://$REF.supabase.co"
printf '%s' "$FX_PUB" > "$ST_STATE/fx-pub"
printf '%s' "$FX_SEC" > "$ST_STATE/fx-sec"
printf '%s' "$FX_HOST" > "$ST_STATE/fx-host"
printf '%s' "$URL" > "$ST_STATE/fx-url"
DB=$ST_STATE/db
export SC_DEPLOY_REF=$DEPLOY SC_SERVED_BUILD=$DEPLOY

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
  *) echo "psql stub: unexpected query" >&2; exit 97 ;;
esac
exit 0'

st_stub curl '
out=
url=
hdr=
while [ $# -gt 0 ]; do
  case $1 in
    -o) out=$2; shift ;;
    -H) case $2 in @*) hdr=${2#@} ;; esac; shift ;;
    -w | --max-time | -X | --data-binary | --data-urlencode | -D) shift ;;
    https://*) url=$1 ;;
  esac
  shift
done
reply() {
  if [ -n "$out" ]; then cat > "$out"; else cat > /dev/null; fi
  printf "%s" "$1"
}
case $url in
  https://staging.openvaa.org/api/health)
    printf "{\"status\":\"ok\",\"build\":\"%s\"}" "$SC_SERVED_BUILD" \
      | reply "${SC_HEALTH_STATUS:-200}" ;;
  https://staging.openvaa.org/)
    v=$(cat "$ST_STATE/fx-pub")
    n=${SC_SERVED_NAME:-PUBLIC_SUPABASE_PUBLISHABLE_KEY}
    {
      printf "<!doctype html>\n<html lang=\"en\">\n<body>\n\t\t<script>\n"
      printf "\t\t\t\t__sveltekit_x = {\n"
      printf "\t\t\t\t\t\tenv: {\"PUBLIC_SUPABASE_URL\":\"%s\",\"%s\":\"%s\"},\n" \
        "$(cat "$ST_STATE/fx-url")" "$n" "$v"
      printf "\t\t\t\t\t};\n\t\t</script>\n</body>\n</html>\n"
    } | reply 200 ;;
  *) echo "curl stub: unexpected URL" >&2; printf "000"; exit 6 ;;
esac'

st_stub gh '
case "$1 $2" in
  "auth status") exit 0 ;;
  "variable get")
    [ "$*" = "variable get SUPABASE_POOLER_HOST --env staging" ] || exit 97
    cat "$ST_STATE/fx-host"; echo ;;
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
case $1 in
  --version) echo v24.21.0 ;;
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
# legacy JWT under secret_key, unless rows are given.
fresh_db() {
  rm -rf "$DB"
  mkdir -p "$DB"
  echo "00001 00002 00003 00004 00005 00006" > "$DB/versions"
  echo present > "$DB/pgnet_table"
  printf '%s' "$URL" > "$DB/url"
  echo true > "$DB/behind"
  if [ $# -eq 0 ]; then
    printf '%s' "$FX_LEGACY" > "$DB/row_secret_key"
  fi
  while [ $# -ge 2 ]; do
    printf '%s' "$2" > "$DB/row_$1"
    shift 2
  done
  rm -f "$ST_STATE/boot-env"
}
row_is_sec() { cmp -s "$DB/row_secret_key" "$ST_STATE/fx-sec"; }
boot_env_ok() { test "$(cat "$ST_STATE/boot-env" 2> /dev/null)" = ok; }
reply_matches() { grep -qE "$1" "$ST_REPLY"; }
BOOT='^psql -X -w -f infra/scripts/bootstrap.sql'
KEYS() { st_tty "$FX_TOKEN" "$FX_DBPASS" "$FX_PUB" "$FX_SEC" "$@"; }

st_attempt 189.1.2-09-a-selftest
A=$ST_ATTEMPT_ID
run() { st_run "$1" "$SITTING" --attempt "$A" --deploy-commit "$DEPLOY" "${@:2}"; }

# ---- 1: the happy path ------------------------------------------------------

st_scenario happy-path
fresh_db
KEYS y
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
  temp_removed=yes; do
  st_assert_line "$l"
done
st_assert_no_line stopped_at=
st_check "one bootstrap run" test "$(grep -c "$BOOT" "$ST_CALLS")" = 1
st_check "the bootstrap ran with the typed secret key, the stored address," \
  boot_env_ok
st_check "the secret_key row holds the typed key" row_is_sec
st_assert_called '^gh variable get SUPABASE_POOLER_HOST --env staging'
st_assert_not_called 'put-parameter|delete-parameter'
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
KEYS y
run former
st_assert_status 0
for l in s4_rows=1 s4_row=service_role_key s4_row_shape=jwt \
  s5_bootstrap_exit=0 s5_row_shape=sb_secret s5_row_equals_typed=yes \
  s5_former_row=absent; do
  st_assert_line "$l"
done
st_check "the bootstrap ran with the typed secret key, the stored address," \
  boot_env_ok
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
KEYS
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
KEYS
run resume6 --from 6
st_assert_status 0
st_assert_line s0_resumed_from=6
st_assert_line s4_row_equals_typed=yes
st_assert_no_line 's5_'
st_assert_not_called "$BOOT"
st_general $SECRETS

st_end
