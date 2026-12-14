#!/usr/bin/env bash
# Self-test of 190.1-11-names-sitting.sh. Run it as
#   /bin/bash <path to this file>
# It runs the sitting under the system's bash 3.2 against a fixture
# repository root, a real Git repository holding a parent commit, HEAD and a
# source-only deploy commit under refs/evidence/190.1/deploy, with stubs for
# terraform (the init, the plans of the function secrets and the settings
# from the fixture's state, the plan JSON with a marked sensitive value, the
# apply of a saved plan; every call records the GODEBUG it was given and
# checks the variables it carries), aws (the session and the parameters),
# curl (the health route, the served page, the Management API's key list,
# function secrets, organisation and logs, and account-access), gh, node
# (the probe), sleep and pbcopy. git, jq and the text tools run for real.
# No AWS, GitHub, Supabase or Terraform call leaves this script, and the
# fixture values are built here at run time. The library is phase 189.1.2's,
# sourced from its evidence directory.

HERE=$(cd "$(dirname "$0")" && pwd)
SITTING=$HERE/190.1-11-names-sitting.sh
LIB=$HERE/../../189.1.2-move-the-deployment-to-supabase-publishable-and-secret-keys/evidence/189.1.2-sitting-selftest-lib.sh
. "$LIB"

st_init

# ---- fixture secrets and values, built at run time --------------------------

SB=sb
SBP=sbp
FX_TOKEN="${SBP}_fixtureAccess0Token1Value2For3Tests"
FX_DBPASS="fixture-database-Pass4Value5"
FX_PUB="${SB}_publishable_fixtureServed6Public7Value8"
FX_SMTPUSER="fixture-smtp-User9Value0"
FX_SMTPPASS="fixture-smtp-Pass1Value2"
FX_JWKS='{"keys":[{"kty":"RSA","d":"fixture-jwks-Private3Part"}]}'
FX_CALLBACK="fixture-callback-Value4For5Tests6Only"
FX_MARK="fixture-plan-sensitive-Mark7Value8"
FX_HOST="aws-9-fixture-north-1.pooler.supabase.com"
SECRETS="$FX_TOKEN $FX_DBPASS $FX_SMTPUSER $FX_SMTPPASS fixture-jwks-Private3Part"
SECRETS="$SECRETS $FX_CALLBACK $FX_MARK $FX_HOST"
REF=cofbsatfrdysyphajsky
PID=00000000-0000-0000-0000-000000000001
FS=module.supabase.supabase_edge_function_secrets.this
ST=module.supabase.supabase_settings.this
for v in token:FX_TOKEN dbpass:FX_DBPASS pub:FX_PUB smtpuser:FX_SMTPUSER \
  smtppass:FX_SMTPPASS jwks:FX_JWKS callback:FX_CALLBACK mark:FX_MARK \
  host:FX_HOST; do
  eval "printf '%s' \"\$${v#*:}\" > \"\$ST_STATE/fx-${v%%:*}\""
done
export SC_PID=$PID SC_FS=$FS SC_ST=$ST

# ---- the plan JSON ----------------------------------------------------------

# The plan JSON the terraform stub's show prints, from the state in place
# ($names, $hibp) and the fixture's switches ($extra, $value).
cat > "$ST_STATE/plan.jq" <<'PLANJQ'
def base: [{name: "PUBLIC_PROJECT_ID", value: $pid},
  {name: "SITE_URL", value: "https://staging.openvaa.org"},
  {name: "SMTP_PASS", value: $m}];
def named($v): [{name: "FUNCTIONS_SECRET_KEY_NAME", value: $v},
  {name: "FUNCTIONS_PUBLISHABLE_KEY_NAME", value: $v}];
def auth($h): {site_url: "https://staging.openvaa.org", password_min_length: 8,
  hook_custom_access_token_secrets: $m}
  + (if $h then {password_hibp_enabled: true} else {} end);
def digests($s): $s | map({key: .name,
  value: ($m + "-digest-" + .name + "-" + (.value | tostring))}) | from_entries;
(base + (if $names == "present" then named("default") else [] end)) as $sb
| (base + named($value)) as $sa
| (digests($sa) + (if $digest == "drift" then {PUBLIC_PROJECT_ID: ($m + "-drifted")}
    else {} end)) as $da
| {format_version: "1.2", resource_changes: ([
  {address: $fs, change: {
    actions: (if $sb == $sa then ["no-op"] else ["update"] end),
    before: {project_ref: "cofbsatfrdysyphajsky", secrets: $sb,
      secret_digests: digests($sb)},
    after: ({project_ref: "cofbsatfrdysyphajsky", secrets: $sa}
      + (if $digest == "unknown" then {} else {secret_digests: $da} end)),
    after_unknown: (if $digest == "unknown" then {secret_digests: true} else {} end),
    before_sensitive: {secrets: true},
    after_sensitive: {secrets: true}}},
  {address: $st, change: {
    actions: (if $hibp == "on" then ["no-op"] else ["update"] end),
    before: {project_ref: "cofbsatfrdysyphajsky", api: "{\"max_rows\":1000}",
      auth: (auth($hibp == "on") | tojson)},
    after: {project_ref: "cofbsatfrdysyphajsky", api: "{\"max_rows\":1000}",
      auth: (auth(true) | tojson)},
    after_unknown: {}}}]
  + (if $extra == "yes" then [
  {address: "module.supabase.supabase_project.this", change: {
    actions: ["update"],
    before: {id: "cofbsatfrdysyphajsky", database_password: $m, name: "openvaa-staging"},
    after: {id: "cofbsatfrdysyphajsky", database_password: $m, name: "openvaa-renamed"},
    after_unknown: {}}}] else [] end))}
PLANJQ

# ---- stubs ------------------------------------------------------------------

st_stub terraform '
dir=.
case $1 in -chdir=*) dir=${1#-chdir=}; shift ;; esac
sub=$1
shift
printf "%s\n" "GODEBUG=${GODEBUG:-unset}" >> "$ST_STATE/tf-env"
fx() { cat "$ST_STATE/fx-$1"; }
bad() { printf "%s\n" "$*" >> "$ST_STATE/tf-bad"; }
envok() {
  [ "$SUPABASE_ACCESS_TOKEN" = "$(fx token)" ] \
    && [ "$TF_VAR_database_password" = "$(fx dbpass)" ] \
    && [ "$TF_VAR_smtp_user" = "$(fx smtpuser)" ] \
    && [ "$TF_VAR_smtp_password" = "$(fx smtppass)" ] \
    && [ "$TF_VAR_identity_provider_decryption_jwks" = "$(fx jwks)" ] \
    && [ "$TF_VAR_identity_callback_server_secret" = "$(fx callback)" ] \
    && [ -z "${TF_VAR_functions_publishable_key_name:-}" ] \
    && [ -z "${TF_VAR_functions_secret_key_name:-}" ]
}
case $sub in
  version) echo "Terraform v1.17.2"; echo "on darwin_amd64"; exit 0 ;;
  init)
    case " $* " in *" -lockfile=readonly "*) ;; *) bad "init without a read-only lock" ;; esac
    case " $* " in *" -reconfigure "* | *" -migrate-state "* | *" -upgrade "*)
      bad "init changes the backend or the providers" ;; esac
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
names=$(cat "$ST_STATE/names")
hibp=$(cat "$ST_STATE/hibp")
value=${SC_ADDED_VALUE:-default}
case $sub in
  plan)
    out=
    for a in "$@"; do
      case $a in
        -out=*) out=${a#-out=} ;;
        -target* | -auto-approve | -replace* | -var*) bad "plan with $a" ;;
      esac
    done
    rc=0
    [ "$names" = present ] && [ "$value" = default ] || rc=2
    [ "$hibp" = on ] || rc=2
    [ "${SC_PLAN_EXTRA:-no}" = yes ] && rc=2
    [ -n "$out" ] && printf "%s %s\n" "$names" "$hibp" > "$out"
    echo "Plan: the fixture plan"
    exit "$rc" ;;
  show)
    [ "$1" = -json ] || { bad "show without -json"; exit 97; }
    eval "f=\${$#}"
    read -r n h < "$f"
    jq -n --arg m "$(fx mark)" --arg pid "$SC_PID" --arg fs "$SC_FS" --arg st "$SC_ST" \
      --arg names "$n" --arg hibp "$h" --arg extra "${SC_PLAN_EXTRA:-no}" \
      --arg value "$value" --arg digest "${SC_DIGEST:-known}" -f "$ST_STATE/plan.jq"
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
    if [ "${SC_APPLY_RC:-0}" -ne 0 ]; then
      echo "Error: failed to update edge function secrets: unexpected status 500"
      exit "$SC_APPLY_RC"
    fi
    echo applied >> "$ST_STATE/applied"
    echo present > "$ST_STATE/names"
    echo on > "$ST_STATE/hibp"
    echo "Apply complete! Resources: 0 added, 2 changed, 0 destroyed."
    exit 0 ;;
esac
bad "unexpected terraform $sub"
exit 97'

st_stub aws '
fx() { cat "$ST_STATE/fx-$1"; }
name=
prev=
for a in "$@"; do
  case $prev in --name) name=$a ;; esac
  prev=$a
done
case "$1 $2" in
  "sts get-caller-identity") echo 471112560111 ;;
  "ssm get-parameter")
    case " $* " in *" --with-decryption "*) ;; *) exit 97 ;; esac
    case $name in
      /openvaa/staging/frontend/IDENTITY_PROVIDER_DECRYPTION_JWKS) fx jwks; echo ;;
      /openvaa/staging/frontend/IDENTITY_CALLBACK_SERVER_SECRET) fx callback; echo ;;
      *) echo "An error occurred (ParameterNotFound)" >&2; exit 254 ;;
    esac ;;
  *) echo "aws stub: unexpected call" >&2; exit 97 ;;
esac'

st_stub curl '
out=
url=
hdr=
method=GET
data=
get=no
while [ $# -gt 0 ]; do
  case $1 in
    -o) out=$2; shift ;;
    -H) case $2 in @*) hdr=${2#@} ;; esac; shift ;;
    -X) method=$2; shift ;;
    --data-binary) data=${2#@}; shift ;;
    --data-urlencode) shift ;;
    -G) get=yes ;;
    -w | --max-time) shift ;;
    https://*) url=$1 ;;
  esac
  shift
done
[ -z "${PGPASSWORD:-}${PGHOST:-}" ] || echo "curl $url" >> "$ST_STATE/pg-leak"
fx() { cat "$ST_STATE/fx-$1"; }
mode() { stat -f %Lp "$1" 2> /dev/null || stat -c %a "$1" 2> /dev/null; }
reply() {
  if [ -n "$out" ]; then cat > "$out"; else cat > /dev/null; fi
  printf "%s" "$1"
}
api=https://api.supabase.com/v1
case $url in
  https://staging.openvaa.org/api/health)
    printf "{\"status\":\"ok\",\"build\":\"%s\"}" "$(cat "$ST_STATE/served-build")" | reply 200 ;;
  https://staging.openvaa.org/)
    {
      printf "<!doctype html>\n<html lang=\"en\">\n<body>\n\t\t<script>\n"
      printf "\t\t\t\t__sveltekit_x = {\n"
      printf "\t\t\t\t\t\tenv: {\"PUBLIC_SUPABASE_URL\":\"https://cofbsatfrdysyphajsky.supabase.co\","
      printf "\"PUBLIC_SUPABASE_PUBLISHABLE_KEY\":\"%s\"},\n" "$(fx pub)"
      printf "\t\t\t\t\t};\n\t\t</script>\n</body>\n</html>\n"
    } | reply 200 ;;
  "$api"/*)
    if [ "$(cat "$hdr" 2> /dev/null)" != "Authorization: Bearer $(fx token)" ] \
      || [ "$(mode "$hdr")" != 600 ]; then
      printf "{\"message\":\"Unauthorized\"}" | reply 401
      exit 0
    fi
    path=${url#"$api"/}
    case "$method $path" in
      "GET projects/cofbsatfrdysyphajsky/api-keys?reveal=false")
        printf "[{\"type\":\"publishable\",\"name\":\"default\",\"id\":\"p1\"},{\"type\":\"secret\",\"name\":\"default\",\"id\":\"s1\"}]" \
          | reply 200 ;;
      "GET projects/cofbsatfrdysyphajsky/secrets")
        {
          echo PUBLIC_PROJECT_ID; echo SITE_URL; echo SMTP_PASS
          echo SUPABASE_SECRET_KEYS; echo SUPABASE_PUBLISHABLE_KEYS
          case $(cat "$ST_STATE/names") in
            present) echo FUNCTIONS_SECRET_KEY_NAME; echo FUNCTIONS_PUBLISHABLE_KEY_NAME ;;
            partial) echo FUNCTIONS_SECRET_KEY_NAME ;;
          esac
        } | jq -R --arg m "$(fx mark)" "{name: ., value: \$m}" | jq -s . | reply 200 ;;
      "GET organizations/gulgrbzofwnwepdnrgrl")
        printf "{\"id\":\"gulgrbzofwnwepdnrgrl\",\"name\":\"OpenVAA\",\"plan\":\"pro\"}" | reply 200 ;;
      "GET projects/cofbsatfrdysyphajsky/analytics/endpoints/logs")
        [ "$get" = yes ] || { printf "{}" | reply 400; exit 0; }
        if [ "${SC_LOG_410:-no}" = yes ]; then
          printf "{\"message\":\"The logs endpoint has been removed\"}" | reply 410
          exit 0
        fi
        jq -R "split(\"|\") | {timestamp: (.[0] | tonumber), event_message: .[1]}" \
          "$ST_STATE/fnlog" | jq -s "{result: ., error: null}" | reply 200 ;;
      *) printf "{\"message\":\"stub: unexpected\"}" | reply 404 ;;
    esac ;;
  https://cofbsatfrdysyphajsky.supabase.co/functions/v1/account-access)
    # The function as deployed: check-code takes a caller slot and reads the
    # code with the secret key and never reads the publishable key;
    # confirm-address reads the caller from its bearer token with the
    # publishable key, and a token that is not an access token is refused
    # with 401 before anything else is read. Each kind is logged once.
    k=$(sed -n "s/^apikey: //p" "$hdr" 2> /dev/null | head -n 1)
    b=$(sed -n "s/^Authorization: Bearer //p" "$hdr" 2> /dev/null | head -n 1)
    op=$(jq -r "select(.project_id == \"$SC_PID\") | .operation // empty" "$data" 2> /dev/null)
    if [ "$method" != POST ] || [ "$(mode "$hdr")" != 600 ]; then op=; fi
    case $op in
      check-code) ;;
      confirm-address)
        jq -e "(.email | type) == \"string\" and (.email | contains(\"@\"))" "$data" \
          > /dev/null 2>&1 || op= ;;
      *) op= ;;
    esac
    [ -n "$op" ] || { printf "{\"error\":\"bad-request\"}" | reply 400; exit 0; }
    [ "$k" = "$(fx pub)" ] || { printf "{\"message\":\"Invalid API key\"}" | reply 401; exit 0; }
    logl() {
      grep -qF "|$1" "$ST_STATE/fnlog" 2> /dev/null \
        || printf "%s|%s\n" "$(date -u +%s)000000" "$1" >> "$ST_STATE/fnlog"
    }
    if [ "$(cat "$ST_STATE/names")" != present ]; then
      printf "{\"error\":\"FUNCTIONS_SECRET_KEY_NAME is not set\"}" | reply 500
    elif [ "$op" = check-code ]; then
      logl "[api-keys] the secret key is read from SUPABASE_SECRET_KEYS entry default"
      printf "{\"status\":\"unknown\"}" | reply 200
    elif [ -n "$b" ]; then
      logl "[api-keys] the publishable key is read from SUPABASE_PUBLISHABLE_KEYS entry default"
      printf "{\"error\":\"unauthenticated\"}" | reply 401
    else
      printf "{\"error\":\"unauthenticated\"}" | reply 401
    fi ;;
  *) echo "curl stub: unexpected URL" >&2; printf "000"; exit 6 ;;
esac'

st_stub gh '
[ -z "${PGPASSWORD:-}${PGHOST:-}" ] || echo "gh $1 $2" >> "$ST_STATE/pg-leak"
case "$1 $2" in
  "auth status") exit 0 ;;
  "variable get")
    case " $* " in
      " variable get SUPABASE_POOLER_HOST --env staging ")
        if [ "${SC_NO_HOST:-no}" = yes ]; then
          echo "variable SUPABASE_POOLER_HOST was not found" >&2; exit 1
        fi
        cat "$ST_STATE/fx-host"; echo ;;
      *) echo "gh stub: unexpected variable" >&2; exit 97 ;;
    esac ;;
  "run list")
    case " $* " in
      *" --workflow ${SC_ACTIVE_RUN:-none}.yml "*) echo "[{\"status\":\"in_progress\"}]" ;;
      *) echo "[{\"status\":\"completed\"}]" ;;
    esac ;;
  *) echo "gh stub: unexpected call" >&2; exit 97 ;;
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
    # The catalog connection, as the probe checks it before psql is called,
    # and the password psql reads from the environment.
    if [ -z "${PGHOST:-}" ]; then
      echo "COULD NOT RUN catalog PGHOST is not set; it must be db.cofbsatfrdysyphajsky.supabase.co or a session pooler host"
      exit 2
    fi
    if [ "$PGHOST" != "$(cat "$ST_STATE/fx-host")" ] \
      || [ "${PGUSER:-}" != postgres.cofbsatfrdysyphajsky ] || [ "${PGPORT:-}" != 5432 ] \
      || [ "${PGDATABASE:-}" != postgres ] || [ "${PGSSLMODE:-}" != verify-full ] \
      || [ ! -s "${PGSSLROOTCERT:-/nonexistent}" ] \
      || [ -n "${PGHOSTADDR:-}${PGSERVICE:-}" ]; then
      echo "COULD NOT RUN catalog the connection is not the verified session pooler"
      exit 2
    fi
    if [ "${PGPASSWORD:-}" != "$(cat "$ST_STATE/fx-dbpass")" ]; then
      echo "FAIL catalog.preflight password authentication failed"
      exit 1
    fi
    echo "PASS catalog.preflight"
    echo "PASS api.max-rows"
    echo "PASS auth.other-settings"
    echo "NOTE key-model: issued publishable/default, secret/default; legacy keys disabled"
    exit 0 ;;
  *) echo "node stub: unexpected call" >&2; exit 97 ;;
esac'
st_stub sleep 'exit 0'
st_stub pbcopy 'cat > "$ST_STATE/clipboard"'
st_require terraform aws curl gh node sleep pbcopy

# ---- the fixture root, a Git repository -------------------------------------

FIX=$ST_SCRATCH/root
export SITTING_ROOT=$FIX
ADV_DIR=.planning/workstreams/deployment/phases/190.1-address-tech-debt-key-rotation-security-advisories/evidence
mkdir -p "$FIX/infra/envs/staging/supabase" "$FIX/infra/envs/staging/aws" \
  "$FIX/infra/envs/staging/dns-mail" "$FIX/infra/modules/supabase" \
  "$FIX/infra/scripts" "$FIX/infra/certs" "$FIX/$ADV_DIR" "$FIX/apps"
SBV=$FIX/infra/envs/staging/supabase/terraform.tfvars
{
  echo '# the fixture'
  echo 'public_origin            = "https://staging.openvaa.org"'
  echo 'project_ref     = "cofbsatfrdysyphajsky"'
  echo 'organization_id = "gulgrbzofwnwepdnrgrl"'
  echo 'public_project_id = "00000000-0000-0000-0000-000000000001"'
  echo 'legacy_api_keys_enabled = false'
} > "$SBV"
{
  echo 'aws_account_id = "471112560111"'
  echo 'aws_region     = "eu-north-1"'
  echo 'parameter_path     = "/openvaa/staging/frontend"'
} > "$FIX/infra/envs/staging/aws/terraform.tfvars"
{
  echo '      { name = "FUNCTIONS_SECRET_KEY_NAME", value = var.functions_secret_key_name },'
  echo '      { name = "FUNCTIONS_PUBLISHABLE_KEY_NAME", value = var.functions_publishable_key_name },'
} > "$FIX/infra/modules/supabase/function-secrets.tf"
echo '// placeholder' > "$FIX/infra/scripts/probe-hosted.mjs"
echo 'the fixture root certificate' > "$FIX/infra/certs/supabase-root-2021-ca.crt"
echo 'tmp/' > "$FIX/.gitignore"
echo 'the parent' > "$FIX/apps/code.txt"
fgit() {
  PATH=$ST_REAL_PATH git -C "$FIX" -c user.name=fixture -c user.email=f@example.invalid \
    -c core.hooksPath=/dev/null -c commit.gpgsign=false "$@"
}
fgit init -q -b main > /dev/null
fgit add -A > /dev/null
fgit commit -q -m 'the parent' > /dev/null
PARENT=$(fgit rev-parse HEAD)
echo 'the phase' > "$FIX/apps/code.txt"
write_advisor() {
  {
    echo '# the fixture'
    echo 'ADVISOR_MIGRATIONS=00007_advisor_fixes.sql'
    echo "ADVISOR_SETTINGS_KEYS=$1"
  } > "$FIX/$ADV_DIR/190.1-03-advisor.md"
}
write_advisor password_hibp_enabled
fgit add -A > /dev/null
fgit commit -q -m 'the phase' > /dev/null
TREE=$(fgit ls-tree HEAD | grep -v '	.planning$' | fgit mktree)
DEPLOY=$(printf 'deploy: staging\n' | fgit commit-tree "$TREE" -p "$PARENT")
fgit update-ref refs/evidence/190.1/deploy "$DEPLOY"

# fresh: staging before the sitting: no name secret, leaked-password
# protection off, the parent served.
fresh() {
  echo absent > "$ST_STATE/names"
  echo off > "$ST_STATE/hibp"
  printf '%s' "$PARENT" > "$ST_STATE/served-build"
  : > "$ST_STATE/fnlog"
  write_advisor password_hibp_enabled
  rm -rf "$FIX/tmp"
  rm -f "$ST_STATE/tf-env" "$ST_STATE/tf-bad" "$ST_STATE/applied" \
    "$ST_STATE/probe-env" "$ST_STATE/clipboard" "$ST_STATE/pg-leak"
}

APPLY='^terraform -chdir=infra/envs/staging/supabase apply'
count() { grep -cE -- "$1" "$ST_CALLS"; }
state_is() { test "$(cat "$ST_STATE/$1" 2> /dev/null)" = "$2"; }

godebug_every_call() {
  local n m
  n=$(grep -c '^terraform ' "$ST_CALLS")
  m=$(grep -cx 'GODEBUG=asyncpreemptoff=1' "$ST_STATE/tf-env" 2> /dev/null)
  test "$n" -gt 0 && test "$n" = "${m:-0}" \
    && test "$n" = "$(grep -c . "$ST_STATE/tf-env")"
}

general() {
  if grep -q '^terraform ' "$ST_CALLS"; then
    st_check "GODEBUG=asyncpreemptoff=1 in every Terraform call" godebug_every_call
  fi
  st_check "no Terraform call with a forbidden flag, a lock change or no variables" \
    test ! -s "$ST_STATE/tf-bad"
  st_assert_not_called '-auto-approve|-target'
  st_check "no connection variable reached curl or gh" test ! -s "$ST_STATE/pg-leak"
  st_general $SECRETS
}

st_attempt 190.1-11-selftest
A=$ST_ATTEMPT_ID
run() {
  st_run "$1" "$SITTING" --attempt "$A" --deploy-commit "$DEPLOY" "${@:2}"
}
SF=$ST_SCRATCH/secrets.env
{
  printf 'SUPABASE_ACCESS_TOKEN=%s\n' "$FX_TOKEN"
  printf 'SUPABASE_DB_PASSWORD=%s\n' "$FX_DBPASS"
  printf 'OTHER_SETTING=kept-as-it-is\n'
} > "$SF"
chmod 600 "$SF"

# ---- 1: the happy path, unattended ------------------------------------------

st_scenario 'happy path'
fresh
st_tty
run happy --secrets-file "$SF"
st_assert_status 0
for l in s0_terraform=v1.17.2 s0_godebug=asyncpreemptoff=1 s0_node=v24 \
  s0_unattended=yes s1_tfvars_names=absent s1_module_names_sent=2 \
  s1_tree_clean=yes s1_deploy_commit_present=yes "s1_deploy_commit=$DEPLOY" \
  s1_evidence_ref=equal "s1_parent_sha=$PARENT" s1_deploy_planning_paths=0 \
  s1_deploy_tree_ok=yes s1_advisor_settings=password_hibp_enabled \
  s2_secrets_read=2 s2_token_shape=ok s3_account_ok=yes s3_smtp_read=yes \
  s3_identity_values_read=yes s3_init_exit=0 s4_health_status=200 \
  s4_served_build=parent s4_deploy_runs_active=0 s4_destroy_runs_active=0 \
  s4_keys_status=200 s4_publishable_default_listed=yes \
  s4_secret_default_listed=yes s4_secrets_status=200 s4_names_state=absent \
  s4_org_plan=pro s5_plan_exit=2 s5_show_exit=0 s5_facts_exit=0 \
  s5_changed_resources=2 "s5_changed_address=$FS $ST" 's5_actions=update update' \
  s5_fs_changed_attributes=secret_digests,secrets \
  s5_digest_names_added=FUNCTIONS_PUBLISHABLE_KEY_NAME,FUNCTIONS_SECRET_KEY_NAME \
  s5_digest_names_removed=none s5_digest_values_changed=none \
  s5_names_added=FUNCTIONS_PUBLISHABLE_KEY_NAME,FUNCTIONS_SECRET_KEY_NAME \
  s5_names_removed=none s5_values_changed=none s5_added_default=yes \
  s5_settings_changed_attributes=auth s5_settings_auth_changed=password_hibp_enabled \
  s5_settings_api_changed=none 's5_settings_auth_after=password_hibp_enabled true' \
  s6_confirmed=yes s6_apply_exit=0 s6_plan_after_exit=0 s6_secrets_status=200 \
  s6_names_state=present next=push temp_removed=yes; do
  st_assert_line "$l"
done
st_check "s6_names_after lists both names" grep -qE \
  '^answer_s6_names_after=.*FUNCTIONS_PUBLISHABLE_KEY_NAME.*FUNCTIONS_SECRET_KEY_NAME' "$ST_REPLY"
st_assert_no_line stopped_at
st_check "one apply" test "$(count "$APPLY")" = 1
st_check "the names are present and the setting on" state_is names present
st_assert_not_called 'account-access'
general

# ---- 2: a third change stops before the apply -------------------------------

st_scenario 'a third change stops before the apply'
fresh
SC_PLAN_EXTRA=yes run third --secrets-file "$SF"
st_assert_status 1
st_assert_line stopped_at=5
st_assert_line "s5_changed_address=$FS module.supabase.supabase_project.this $ST"
st_assert_line s5_changed_resources=3
st_assert_no_line s6_
st_check "no apply" test "$(count "$APPLY")" = 0
st_check "the names stay absent" state_is names absent
general

# ---- 3: an added value other than default stops before the apply -----------

st_scenario 'an added value other than default stops'
fresh
SC_ADDED_VALUE=rotated_2026_12 run value --secrets-file "$SF"
st_assert_status 1
st_assert_line stopped_at=5
st_assert_line s5_added_default=no
st_check "no apply" test "$(count "$APPLY")" = 0
st_assert_not_out rotated_2026_12
general

# ---- 3a: --plan-only reads and gates the plan and applies nothing ----------

st_scenario 'plan only'
fresh
run planonly --plan-only --secrets-file "$SF"
st_assert_status 0
for l in s0_plan_only=yes s5_plan_exit=2 s5_fs_changed_attributes=secret_digests,secrets \
  s5_digest_values_changed=none next=apply; do
  st_assert_line "$l"
done
st_assert_no_line s6_
st_assert_no_line stopped_at
st_check "no apply" test "$(count "$APPLY")" = 0
st_check "the names stay absent" state_is names absent
general

# ---- 3b: a digest already there that changes stops before the apply --------

st_scenario 'a changed digest stops'
fresh
SC_DIGEST=drift run drift --secrets-file "$SF"
st_assert_status 1
st_assert_line stopped_at=5
st_assert_line s5_values_changed=none
st_assert_line s5_digest_values_changed=PUBLIC_PROJECT_ID
st_check "no apply" test "$(count "$APPLY")" = 0
general

# ---- 3c: digests known only after the apply ---------------------------------

st_scenario 'digests known only after the apply'
fresh
SC_DIGEST=unknown run unknown --secrets-file "$SF"
st_assert_status 0
st_assert_line s5_fs_changed_attributes=secret_digests,secrets
st_assert_line s5_digest_names_added=unknown
st_assert_line s6_apply_exit=0
st_check "one apply" test "$(count "$APPLY")" = 1
general

# ---- 4: the names already present -------------------------------------------

st_scenario 'the names already present'
fresh
echo present > "$ST_STATE/names"
echo on > "$ST_STATE/hibp"
run already --secrets-file "$SF"
st_assert_status 0
for l in s4_names_state=present s5_plan_exit=0 s5_changed_resources=0 \
  s4_already=yes s6_plan_after_exit=0 s6_names_state=present next=push; do
  st_assert_line "$l"
done
st_assert_no_line s6_confirmed
st_check "no apply" test "$(count "$APPLY")" = 0
general

# ---- 4a: the names present, only the settings left: a half-landed apply ----

st_scenario 'the names present, the settings left'
fresh
echo present > "$ST_STATE/names"
run settingsonly --secrets-file "$SF"
st_assert_status 0
for l in s4_names_state=present s5_plan_exit=2 s5_changed_resources=1 \
  "s5_changed_address=$ST" s5_actions=update s5_fs_changed_attributes=none \
  s5_names_added=none s5_names_removed=none s5_values_changed=none \
  s5_settings_changed_attributes=auth s5_settings_auth_changed=password_hibp_enabled \
  s5_settings_api_changed=none s6_confirmed=yes s6_apply_exit=0 \
  s6_plan_after_exit=0 s6_names_state=present next=push; do
  st_assert_line "$l"
done
st_assert_no_line s4_already
st_assert_no_line stopped_at
st_check "one apply" test "$(count "$APPLY")" = 1
st_check "the setting is on" state_is hibp on
general

# ---- 4b: the names present, the settings and a third change stop -----------

st_scenario 'the names present, the settings and a third change'
fresh
echo present > "$ST_STATE/names"
SC_PLAN_EXTRA=yes run settingsextra --secrets-file "$SF"
st_assert_status 1
st_assert_line stopped_at=5
st_assert_line "s5_changed_address=module.supabase.supabase_project.this $ST"
st_assert_no_line s6_
st_check "no apply" test "$(count "$APPLY")" = 0
st_check "the setting stays off" state_is hibp off
general

# ---- 4c: the names present, a settings change plan 03 did not name -------

st_scenario 'the names present, plan 03 named no settings key'
fresh
echo present > "$ST_STATE/names"
write_advisor none
run settingsnone --secrets-file "$SF"
st_assert_status 1
st_assert_line stopped_at=5
st_assert_line "s5_changed_address=$ST"
st_assert_no_line s6_
st_check "no apply" test "$(count "$APPLY")" = 0
general

# ---- 5: one name present stops at the prechecks -----------------------------

st_scenario 'one name present stops at the prechecks'
fresh
echo partial > "$ST_STATE/names"
run partial --secrets-file "$SF"
st_assert_status 1
st_assert_line stopped_at=4
st_assert_line s4_names_state=partial
st_assert_not_called 'supabase plan'
general

# ---- 6: attended, settings already applied, typed secrets -------------------

st_scenario 'attended, the setting already on'
fresh
echo on > "$ST_STATE/hibp"
st_tty "$FX_TOKEN" "$FX_DBPASS" y
run attended
st_assert_status 0
for l in s0_unattended=no s2_secrets_read=2 s5_changed_resources=1 \
  "s5_changed_address=$FS" s5_actions=update s5_settings_auth_changed=none \
  s6_confirmed=yes s6_apply_exit=0 s6_plan_after_exit=0 next=push; do
  st_assert_line "$l"
done
st_check "one apply" test "$(count "$APPLY")" = 1
general

# ---- 7: attended, n at the confirmation -------------------------------------

st_scenario 'attended, n at the confirmation'
fresh
st_tty "$FX_TOKEN" "$FX_DBPASS" n
run declined
st_assert_status 1
st_assert_line s6_confirmed=no
st_assert_line stopped_at=6
st_check "no apply" test "$(count "$APPLY")" = 0
general

# ---- 8: staging not on the parent stops at the prechecks --------------------

st_scenario 'staging not on the parent'
fresh
printf '%s' "$DEPLOY" > "$ST_STATE/served-build"
SC_ACTIVE_RUN=deploy run served --secrets-file "$SF"
st_assert_status 1
st_assert_line stopped_at=4
st_assert_line s4_served_build=deploy
st_assert_line s4_deploy_runs_active=1
st_check "no apply" test "$(count "$APPLY")" = 0
general

# ---- 9: after the deploy, the log route read --------------------------------

st_scenario 'after the deploy, the log read'
fresh
echo present > "$ST_STATE/names"
echo on > "$ST_STATE/hibp"
printf '%s' "$DEPLOY" > "$ST_STATE/served-build"
# Connection variables the workstation's shell may carry: the sitting must
# drop them, so that none reaches curl or gh and the probe gets only its own.
PGHOST=stray.example.invalid PGPASSWORD=stray-password PGHOSTADDR=10.9.9.9 \
  run after --from 7 --secrets-file "$SF"
st_assert_status 0
for l in s0_resumed_from=7 s2_secrets_read=2 s7_health_status=200 \
  s7_served_build_ok=yes s7_page_status=200 s7_served_shape=publishable \
  check_code_status=200 s7_confirm_status=401 s7_access_5xx=0 \
  s7_log_status=200 log_source=api s7_pooler_read_exit=0 \
  s7_pooler_host_read=yes s7_root_present=yes s7_probe_passed=3 \
  'log_line=[api-keys] the publishable key is read from SUPABASE_PUBLISHABLE_KEYS entry default' \
  'log_line=[api-keys] the secret key is read from SUPABASE_SECRET_KEYS entry default' \
  s7_log_entry_seen=yes names_deployed=default s7_log_legacy=0 s7_probe_exit=0 \
  s7_probe_failed=0 's7_key_model_issued=publishable/default, secret/default' \
  s7_legacy_state=disabled; do
  st_assert_line "$l"
done
st_assert_no_line stopped_at
st_assert_not_called '^terraform -chdir'
st_assert_not_called '^aws '
st_check "the probe got the served key and the token only" \
  test "$(cat "$ST_STATE/probe-env" 2> /dev/null)" = ok
st_assert_not_out "$FX_PUB"
general
st_assert_no_secret "$FX_PUB"

# ---- 10: after the deploy, the log route answering 410 ----------------------

st_scenario 'after the deploy, the log route gone'
fresh
echo present > "$ST_STATE/names"
echo on > "$ST_STATE/hibp"
printf '%s' "$DEPLOY" > "$ST_STATE/served-build"
SC_LOG_410=yes run gone --from 7 --secrets-file "$SF"
st_assert_status 0
for l in s7_log_status=410 log_source=unreadable names_deployed=unread \
  check_code_status=200 s7_confirm_status=401 s7_probe_exit=0; do
  st_assert_line "$l"
done
st_assert_no_line log_line
st_assert_no_line s7_log_entry_seen
st_check "one round only, of the two calls" \
  test "$(count 'functions/v1/account-access')" = 2
general

# ---- 11: after the deploy, functions answering 500 --------------------------

st_scenario 'after the deploy, functions answering 500'
fresh
printf '%s' "$DEPLOY" > "$ST_STATE/served-build"
run five --from 7 --secrets-file "$SF"
st_assert_status 1
st_assert_line stopped_at=7
st_assert_line check_code_status=500
st_assert_line s7_log_entry_seen=no
general

# ---- 12: after the deploy, the pooler host not read -------------------------

st_scenario 'after the deploy, the pooler host not read'
fresh
echo present > "$ST_STATE/names"
echo on > "$ST_STATE/hibp"
printf '%s' "$DEPLOY" > "$ST_STATE/served-build"
SC_NO_HOST=yes run nohost --from 7 --secrets-file "$SF"
st_assert_status 1
st_assert_line stopped_at=7
st_assert_line s7_pooler_host_read=no
st_assert_line s7_log_entry_seen=yes
st_check "the probe did not run without its connection" \
  test "$(count 'probe-hosted')" = 0
general

st_end
