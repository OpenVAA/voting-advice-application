#!/usr/bin/env bash
# Self-test of 190.1.1-15-staging-secrets-sitting.sh. Run it as
#   /bin/bash <path to this file>
# It runs the sitting under the system's bash 3.2 against a fixture
# repository root, a real Git repository, with stubs for terraform (init,
# output, the plans of the staging Supabase root, the plan JSON and the
# apply of a saved plan; every call records the GODEBUG it was given, the
# directory it ran in and the variables it carries), aws (the session, the
# parameters, the rollout and its tasks), psql (one database whose password
# the Management API stub changes), curl (the Management API, the served
# page, /api/health and identity-callback), gh, node (the probe), openssl
# (the random values, from a fixed list), caffeinate, sleep and pbcopy. git,
# jq, shasum and the text tools run for real. No AWS, GitHub, Supabase or
# Terraform call leaves this script, and the fixture values and hosts are
# built here at run time. The library is phase 189.1.2's, sourced from its
# evidence directory.

HERE=$(cd "$(dirname "$0")" && pwd)
SITTING=$HERE/190.1.1-15-staging-secrets-sitting.sh
LIB=$HERE/../../189.1.2-move-the-deployment-to-supabase-publishable-and-secret-keys/evidence/189.1.2-sitting-selftest-lib.sh
. "$LIB"

st_init

# ---- fixture secrets and values, built at run time --------------------------

SB=sb
SBP=sbp
POOL=pooler
FX_TOKEN="${SBP}_fixtureAccess0Token1Value2For3Tests"
FX_DBPASS="fixture-database-Pass4:Value5"
FX_PUB="${SB}_publishable_fixtureServed0Public1Value2"
FX_SMTPUSER="fixture-smtp-User9Value0"
FX_SMTPPASS="fixture-smtp-Pass1Value2"
FX_JWKS='{"keys":[{"kty":"RSA","d":"fixture-jwks-Private3Part"}]}'
FX_CALLBACK="fixture-callback-Value4For5Tests6Only"
FX_HOST="aws-1-eu-north-1.$POOL.supabase.com"
# What the openssl stub prints, one value per call, in order.
FX_RAND1=$(printf 'c1%.0s' 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 \
  21 22 23 24 25 26 27 28 29 30 31 32)
FX_RAND2=$(printf 'd2%.0s' 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 \
  21 22 23 24 25 26 27 28 29 30 31 32)
FX_RAND3=$(printf 'e3%.0s' 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 \
  21 22 23 24 25 26 27 28 29 30 31 32)
FX_B64="fixtureNew0Db1Password2Value3For4Tests5Only6+Extra7/Chars8Here9Ab"
SECRETS="$FX_TOKEN $FX_DBPASS $FX_PUB $FX_SMTPUSER $FX_SMTPPASS"
SECRETS="$SECRETS fixture-jwks-Private3Part $FX_CALLBACK $FX_HOST"
SECRETS="$SECRETS $FX_RAND1 $FX_RAND2 $FX_RAND3 fixtureNew0Db1Password2Value3"
REF=cofbsatfrdysyphajsky
PID=00000000-0000-0000-0000-000000000001
FS=module.supabase.supabase_edge_function_secrets.this
SET=module.supabase.supabase_settings.this
for v in token:FX_TOKEN dbpass:FX_DBPASS pub:FX_PUB host:FX_HOST \
  smtpuser:FX_SMTPUSER smtppass:FX_SMTPPASS jwks:FX_JWKS \
  callback:FX_CALLBACK rand1:FX_RAND1 rand2:FX_RAND2 rand3:FX_RAND3 b64:FX_B64; do
  eval "printf '%s' \"\$${v#*:}\" > \"\$ST_STATE/fx-${v%%:*}\""
done
DEPLOY=$(printf 'a%.0s' 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 \
  21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40)
export SC_SERVED_BUILD=$DEPLOY SC_FS=$FS SC_SET=$SET

# ---- stubs ------------------------------------------------------------------

# The plan JSON the terraform stub's show prints: the function secrets with
# the callback value the plan would send and the one in place, and the
# settings resource changed only under SC_PLAN_EXTRA.
cat > "$ST_STATE/plan.jq" <<'PLANJQ'
def sec($c): [{name: "PUBLIC_PROJECT_ID", value: "00000000-0000-0000-0000-000000000001"},
  {name: "SMTP_PASS", value: $m},
  {name: "IDENTITY_CALLBACK_SERVER_SECRET", value: $c}];
{format_version: "1.2", resource_changes: [
  {address: $fs, change: {
    actions: (if $cur == $tgt then ["no-op"] else ["update"] end),
    before: {project_ref: "cofbsatfrdysyphajsky", secrets: sec($cur)},
    after: {project_ref: "cofbsatfrdysyphajsky",
      secrets: (sec($tgt) + (if $drop == "yes" then [] else [] end))},
    after_unknown: {}, before_sensitive: {secrets: true},
    after_sensitive: {secrets: true}}},
  {address: $set, change: {
    actions: (if $extra == "yes" then ["update"] else ["no-op"] end),
    before: {project_ref: "cofbsatfrdysyphajsky", api: "a"},
    after: {project_ref: "cofbsatfrdysyphajsky",
      api: (if $extra == "yes" then "b" else "a" end)},
    after_unknown: {}}}]}
PLANJQ

st_stub terraform '
dir=.
case $1 in -chdir=*) dir=${1#-chdir=}; shift ;; esac
sub=$1
shift
printf "%s\n" "GODEBUG=${GODEBUG:-unset}" >> "$ST_STATE/tf-env"
fx() { cat "$ST_STATE/fx-$1"; }
bad() { printf "%s\n" "$*" >> "$ST_STATE/tf-bad"; }
case $sub in version) echo "Terraform v1.17.2"; echo "on darwin_amd64"; exit 0 ;; esac
case $dir in
  "$TMPDIR"/openvaa-sitting.*/tree/infra/envs/staging/*) ;;
  *) bad "$sub outside the sitting worktree"; exit 97 ;;
esac
[ -w "$dir/.terraform.lock.hcl" ] && bad "$sub with a writable lock file"
case $sub in
  init)
    case " $* " in *" -lockfile=readonly "*) ;; *) bad "init without a read-only lock" ;; esac
    case " $* " in *" -reconfigure "* | *" -migrate-state "* | *" -upgrade "*)
      bad "init changes the backend or the providers" ;; esac
    echo "Terraform has been successfully initialized!"; exit 0 ;;
  output)
    case $dir in */dns-mail) ;; *) bad "output of $dir"; exit 97 ;; esac
    case "$*" in
      "-raw smtp_username") fx smtpuser ;;
      "-raw smtp_password") fx smtppass ;;
      *) exit 97 ;;
    esac
    exit 0 ;;
esac
case $dir in */supabase) ;; *) bad "$sub in $dir"; exit 97 ;; esac
[ "$SUPABASE_ACCESS_TOKEN" = "$(fx token)" ] \
  && [ "$TF_VAR_database_password" = "$(cat "$ST_STATE/db-pass")" ] \
  && [ "$TF_VAR_smtp_user" = "$(fx smtpuser)" ] \
  && [ "$TF_VAR_smtp_password" = "$(fx smtppass)" ] \
  && [ "$TF_VAR_identity_provider_decryption_jwks" = "$(fx jwks)" ] \
  && [ -n "$TF_VAR_identity_callback_server_secret" ] \
  || bad "$sub without the fixture token and variables"
case $sub in
  plan)
    out=
    for a in "$@"; do
      case $a in
        -out=*) out=${a#-out=} ;;
        -target* | -auto-approve | -replace* | -var-file* | -var) bad "plan with $a" ;;
      esac
    done
    rc=0
    [ "$TF_VAR_identity_callback_server_secret" != "$(cat "$ST_STATE/fn-callback")" ] && rc=2
    [ "${SC_PLAN_EXTRA:-no}" = yes ] && rc=2
    [ -n "$out" ] && printf "%s" "$TF_VAR_identity_callback_server_secret" > "$out"
    echo "Plan: the fixture plan"
    exit "$rc" ;;
  show)
    [ "$1" = -json ] || { bad "show without -json"; exit 97; }
    eval "f=\${$#}"
    jq -n --arg m "$(fx smtppass)" --arg cur "$(cat "$ST_STATE/fn-callback")" \
      --arg tgt "$(cat "$f")" --arg fs "$SC_FS" --arg set "$SC_SET" \
      --arg extra "${SC_PLAN_EXTRA:-no}" --arg drop no -f "$ST_STATE/plan.jq"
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
    [ "${SC_FN_STALE:-no}" = yes ] || cp "$f" "$ST_STATE/fn-callback"
    [ "${SC_PLAN_EXTRA:-no}" = yes ] && echo extra >> "$ST_STATE/applied"
    echo "Apply complete! Resources: 0 added, 1 changed, 0 destroyed."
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
CB=/openvaa/staging/frontend/IDENTITY_CALLBACK_SERVER_SECRET
case "$1 $2" in
  "sts get-caller-identity") echo 471112560111 ;;
  "ssm get-parameter")
    case " $* " in
      *" --with-decryption "*)
        case $name in
          /openvaa/staging/frontend/IDENTITY_PROVIDER_DECRYPTION_JWKS) fx jwks; echo ;;
          "$CB") cat "$ST_STATE/param-callback"; echo ;;
          *) echo "An error occurred (ParameterNotFound)" >&2; exit 254 ;;
        esac ;;
      *)
        [ "$name" = "$CB" ] || exit 97
        printf "{\"Parameter\": {\"Name\": \"%s\", \"Version\": %s, \"LastModifiedDate\": \"%s\"}}\n" \
          "$CB" "$(cat "$ST_STATE/param-version")" "$(cat "$ST_STATE/param-modified")" ;;
    esac ;;
  "ssm put-parameter")
    [ "$name" = "$CB" ] || exit 97
    case " $* " in *" --value file:///dev/stdin "*) ;; *) exit 97 ;; esac
    case " $* " in *" --overwrite "*) ;; *) exit 97 ;; esac
    case " $* " in *" --type SecureString "*) ;; *) exit 97 ;; esac
    if [ -s "$ST_STATE/put-fail" ]; then
      sed -i.bak 1d "$ST_STATE/put-fail"
      echo "An error occurred (ThrottlingException) when calling the PutParameter operation: Rate exceeded" >&2
      exit 254
    fi
    cat > "$ST_STATE/param-callback"
    echo $(( $(cat "$ST_STATE/param-version") + 1 )) > "$ST_STATE/param-version"
    date -u +%Y-%m-%dT%H:%M:%S.123000+00:00 > "$ST_STATE/param-modified"
    echo "{\"Version\": $(cat "$ST_STATE/param-version"), \"Tier\": \"Standard\"}" ;;
  "ecs update-service")
    case " $* " in *" --force-new-deployment "*) ;; *) exit 97 ;; esac
    cp "$ST_STATE/param-callback" "$ST_STATE/frontend-callback"
    echo $(( $(date -u +%s) + 5 )) > "$ST_STATE/task-started"
    echo openvaa-staging-frontend ;;
  "ecs wait") exit 0 ;;
  "ecs list-tasks")
    echo "[\"arn:aws:ecs:eu-north-1:471112560111:task/openvaa-staging/t1\"]" ;;
  "ecs describe-tasks")
    printf "{\"tasks\": [{\"lastStatus\": \"RUNNING\", \"startedAt\": %s.25}]}\n" \
      "$(cat "$ST_STATE/task-started")" ;;
  *) echo "aws stub: unexpected call" >&2; exit 97 ;;
esac'

st_stub psql '
case $1 in --version) echo "psql (PostgreSQL) 17.2"; exit 0 ;; esac
mode() { stat -f %Lp "$1" 2> /dev/null || stat -c %a "$1" 2> /dev/null; }
if [ "$PGSSLMODE" != verify-full ] || [ ! -s "$PGSSLROOTCERT" ] \
  || [ "$PGHOST" != "$(cat "$ST_STATE/fx-host")" ] \
  || [ -n "${PGPASSWORD:-}" ] || [ "$(mode "$PGPASSFILE")" != 600 ] \
  || [ "$PGUSER" != postgres.cofbsatfrdysyphajsky ]; then
  echo "psql stub: not the verified pooler connection" >&2
  exit 98
fi
pw=$(sed -n "s/^\*:\*:\*:\*://p" "$PGPASSFILE" | sed -e "s/\\\\:/:/g" -e "s/\\\\\\\\/\\\\/g")
if [ "$pw" != "$(cat "$ST_STATE/db-pass")" ]; then
  echo "psql: error: FATAL: password authentication failed for user" >&2
  exit 2
fi
echo 1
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
    -w | --max-time) shift ;;
    https://*) url=$1 ;;
  esac
  shift
done
fx() { cat "$ST_STATE/fx-$1"; }
mode() { stat -f %Lp "$1" 2> /dev/null || stat -c %a "$1" 2> /dev/null; }
reply() {
  if [ -n "$out" ]; then cat > "$out"; else cat > /dev/null; fi
  printf "%s" "$1"
}
api=https://api.supabase.com/v1/projects/cofbsatfrdysyphajsky
case $url in
  https://staging.openvaa.org/api/health)
    printf "{\"status\":\"ok\",\"build\":\"%s\"}" "$SC_SERVED_BUILD" | reply 200 ;;
  https://staging.openvaa.org/)
    {
      printf "<!doctype html>\n<html lang=\"en\">\n<body>\n\t\t<script>\n"
      printf "\t\t\t\t__sveltekit_x = {\n"
      printf "\t\t\t\t\t\tenv: {\"PUBLIC_SUPABASE_PUBLISHABLE_KEY\":\"%s\"},\n" "$(fx pub)"
      printf "\t\t\t\t\t};\n\t\t</script>\n</body>\n</html>\n"
    } | reply 200 ;;
  https://cofbsatfrdysyphajsky.supabase.co/functions/v1/identity-callback)
    v=$(sed -n "s/^x-identity-callback-secret: //p" "$hdr" 2> /dev/null | head -n 1)
    if [ "$method" != POST ] || [ "$(mode "$hdr")" != 600 ]; then
      printf "{\"result\":\"bad_request\"}" | reply 400; exit 0
    fi
    if [ "$v" = "$(cat "$ST_STATE/fn-callback")" ]; then
      printf "{\"result\":\"bad_request\"}" | reply 400
    else
      printf "{\"result\":\"refused\"}" | reply 401
    fi ;;
  "$api"/*)
    if [ "$(cat "$hdr" 2> /dev/null)" != "Authorization: Bearer $(fx token)" ] \
      || [ "$(mode "$hdr")" != 600 ]; then
      printf "{\"message\":\"Unauthorized\"}" | reply 401
      exit 0
    fi
    path=${url#"$api"/}
    case "$method $path" in
      "PATCH database/password")
        f=${data#@}
        [ "$(mode "$f")" = 600 ] || { printf "{}" | reply 400; exit 0; }
        pw=$(jq -r .password "$f")
        echo patch >> "$ST_STATE/patches"
        if [ -n "${SC_PATCH_RC:-}" ]; then
          printf "{\"message\":\"Failed to update database password\"}" | reply "$SC_PATCH_RC"
          exit 0
        fi
        if [ "${SC_DB_NEVER_NEW:-no}" = yes ] && [ "$pw" != "$(cat "$ST_STATE/db-orig")" ]; then
          :
        else
          printf "%s" "$pw" > "$ST_STATE/db-pass"
        fi
        printf "{\"message\":\"ok\"}" | reply 200 ;;
      *) printf "{\"message\":\"stub: unexpected\"}" | reply 404 ;;
    esac ;;
  *) echo "curl stub: unexpected URL" >&2; printf "000"; exit 6 ;;
esac'

st_stub gh '
R="--repo OpenVAA/voting-advice-application"
case "$1 $2" in
  "auth status") exit 0 ;;
  "variable get")
    [ "$*" = "variable get SUPABASE_POOLER_HOST --env staging $R" ] || exit 97
    cat "$ST_STATE/fx-host"; echo ;;
  "run list")
    case " $* " in *" $R "*) ;; *) exit 97 ;; esac
    case " $* " in
      *" --workflow ${SC_ACTIVE_RUN:-none}.yml "*) echo "[{\"status\":\"in_progress\"}]" ;;
      *) echo "[{\"status\":\"completed\"}]" ;;
    esac ;;
  "secret list")
    case " $* " in *" --env staging $R "*) ;; *) exit 97 ;; esac
    printf "[{\"name\":\"SUPABASE_ACCESS_TOKEN\",\"updatedAt\":\"2026-11-01T00:00:00Z\"},"
    printf "{\"name\":\"SUPABASE_DB_PASSWORD\",\"updatedAt\":\"%s\"}]\n" \
      "$(cat "$ST_STATE/gh-updated")" ;;
  "secret set")
    [ "$*" = "secret set SUPABASE_DB_PASSWORD --env staging $R" ] || exit 97
    if [ "${SC_GH_SET_FAIL:-no}" = yes ]; then
      cat > /dev/null
      echo "HTTP 403: Resource not accessible by integration" >&2
      exit 1
    fi
    cat > "$ST_STATE/gh-secret"
    date -u +%Y-%m-%dT%H:%M:%SZ > "$ST_STATE/gh-updated"
    echo "Set Actions secret SUPABASE_DB_PASSWORD for OpenVAA/voting-advice-application" ;;
  *) echo "gh stub: unexpected call" >&2; exit 97 ;;
esac'

st_stub node '
case "$*" in
  --version) echo v24.21.0 ;;
  "infra/scripts/probe-hosted.mjs --root infra/envs/staging/supabase")
    case $PWD in */openvaa-sitting.*/tree) ;; *) echo "probe outside the worktree" >&2; exit 97 ;; esac
    if [ "$SUPABASE_PUBLISHABLE_KEY" = "$(cat "$ST_STATE/fx-pub")" ] \
      && [ "$SUPABASE_ACCESS_TOKEN" = "$(cat "$ST_STATE/fx-token")" ] \
      && [ -n "$PGPASSFILE" ] && [ -z "${PGPASSWORD:-}" ] \
      && [ -z "${SUPABASE_SECRET_KEY:-}" ]; then
      echo ok >> "$ST_STATE/probe-env"
    else
      echo bad >> "$ST_STATE/probe-env"
    fi
    echo "PASS api.max-rows"
    echo "PASS auth.site-url"
    if [ "${SC_PROBE_FAIL:-no}" = yes ]; then
      echo "FAIL storage.policies: the policy reads another bucket"
    fi
    echo "NOTE key-model: issued legacy/anon, legacy/service_role, publishable/publishable_2026_11, secret/secret_2026_11; legacy keys disabled"
    [ "${SC_PROBE_FAIL:-no}" = yes ] && exit 1
    exit 0 ;;
  *) echo "node stub: unexpected call" >&2; exit 97 ;;
esac'

st_stub openssl '
n=$(( $(cat "$ST_STATE/rand-n" 2> /dev/null || echo 0) + 1 ))
echo "$n" > "$ST_STATE/rand-n"
case "$*" in
  "rand -hex 32") cat "$ST_STATE/fx-rand$(( (n - 1) % 3 + 1 ))"; echo ;;
  "rand -base64 48") cat "$ST_STATE/fx-b64"; echo ;;
  *) echo "openssl stub: unexpected call" >&2; exit 97 ;;
esac'
st_stub caffeinate 'exit 0'
st_stub sleep '[ "$1" = 1 ] && /bin/sleep 0.05; exit 0'
st_stub pbcopy 'cat > "$ST_STATE/clipboard"'
st_require terraform aws psql curl gh node openssl caffeinate sleep pbcopy

# ---- the fixture root, a Git repository -------------------------------------

FIX=$ST_SCRATCH/root
export SITTING_ROOT=$FIX
mkdir -p "$FIX/infra/envs/staging/supabase" "$FIX/infra/envs/staging/aws" \
  "$FIX/infra/envs/staging/dns-mail" "$FIX/infra/modules/supabase" \
  "$FIX/infra/certs" "$FIX/infra/scripts"
{
  echo '# the fixture'
  echo 'public_origin            = "https://staging.openvaa.org"'
  echo 'project_ref     = "cofbsatfrdysyphajsky"'
  echo 'public_project_id = "00000000-0000-0000-0000-000000000001"'
} > "$FIX/infra/envs/staging/supabase/terraform.tfvars"
{
  echo 'aws_account_id = "471112560111"'
  echo 'aws_region     = "eu-north-1"'
  echo 'environment    = "staging"'
  echo 'name_prefix        = "openvaa"'
  echo 'parameter_path     = "/openvaa/staging/frontend"'
} > "$FIX/infra/envs/staging/aws/terraform.tfvars"
echo '# lock' > "$FIX/infra/envs/staging/supabase/.terraform.lock.hcl"
echo '# lock' > "$FIX/infra/envs/staging/dns-mail/.terraform.lock.hcl"
echo 'fixture root certificate' > "$FIX/infra/certs/supabase-root-2021-ca.crt"
echo '// placeholder' > "$FIX/infra/scripts/probe-hosted.mjs"
echo '# placeholder' > "$FIX/infra/modules/supabase/main.tf"
echo 'tmp/' > "$FIX/.gitignore"
fgit() {
  PATH=$ST_REAL_PATH git -C "$FIX" -c user.name=fixture -c user.email=f@example.invalid \
    -c core.hooksPath=/dev/null -c commit.gpgsign=false "$@" > /dev/null
}
fgit init -q -b main
fgit add -A
fgit commit -q -m 'the fixture root'

# fresh: staging before the sitting.
fresh() {
  printf '%s' "$FX_DBPASS" > "$ST_STATE/db-pass"
  printf '%s' "$FX_DBPASS" > "$ST_STATE/db-orig"
  printf '%s' "$FX_CALLBACK" > "$ST_STATE/param-callback"
  printf '%s' "$FX_CALLBACK" > "$ST_STATE/fn-callback"
  printf '%s' "$FX_CALLBACK" > "$ST_STATE/frontend-callback"
  echo 3 > "$ST_STATE/param-version"
  echo 2026-11-01T00:00:00.000000+00:00 > "$ST_STATE/param-modified"
  echo 2026-11-01T00:00:00Z > "$ST_STATE/gh-updated"
  echo 0 > "$ST_STATE/task-started"
  echo 0 > "$ST_STATE/rand-n"
  : > "$ST_STATE/put-fail"
  rm -rf "$FIX/tmp"
  rm -f "$ST_STATE/tf-env" "$ST_STATE/tf-bad" "$ST_STATE/applied" \
    "$ST_STATE/patches" "$ST_STATE/probe-env" "$ST_STATE/clipboard" \
    "$ST_STATE/gh-secret"
  unset SC_PLAN_EXTRA SC_PROBE_FAIL SC_ACTIVE_RUN SC_DB_NEVER_NEW SC_GH_SET_FAIL \
    SC_FN_STALE SC_APPLY_RC SC_PATCH_RC
}

APPLY='^terraform -chdir=.* apply'
WRITES='^curl .* -X PATCH |^aws ssm put-parameter|^terraform .* apply|^aws ecs update-service|^gh secret set'
count() { grep -cE -- "$1" "$ST_CALLS"; }
reply_matches() { grep -qE "$1" "$ST_REPLY"; }

# godebug_every_call: every stubbed Terraform call carried
# GODEBUG=asyncpreemptoff=1, and there was at least one.
godebug_every_call() {
  local n m
  n=$(grep -c '^terraform ' "$ST_CALLS")
  m=$(grep -cx 'GODEBUG=asyncpreemptoff=1' "$ST_STATE/tf-env" 2> /dev/null)
  test "$n" -gt 0 && test "$n" = "${m:-0}" \
    && test "$n" = "$(grep -c . "$ST_STATE/tf-env")"
}

# worktree_gone: the fixture root lists its own worktree alone.
worktree_gone() {
  test "$(PATH=$ST_REAL_PATH git -C "$FIX" worktree list --porcelain \
    | grep -c '^worktree ')" = 1
}

# general: the library's checks, the Terraform environment, no forbidden
# Terraform flag, no Terraform call outside the worktree, the worktree gone.
general() {
  if grep -q '^terraform ' "$ST_CALLS"; then
    st_check "GODEBUG=asyncpreemptoff=1 in every Terraform call" godebug_every_call
  fi
  st_check "no Terraform call with a forbidden flag, outside the worktree or with a writable lock" \
    test ! -s "$ST_STATE/tf-bad"
  st_assert_not_called '-auto-approve|-target'
  st_check "the sitting's worktree is removed" worktree_gone
  st_general $SECRETS
}

st_attempt 190.1.1-15-selftest
A=$ST_ATTEMPT_ID
run() {
  st_run "$1" "$SITTING" --attempt "$A" "${@:2}"
}
SF=$ST_SCRATCH/secrets.env
secrets_file() {
  {
    printf 'SUPABASE_ACCESS_TOKEN=%s\n' "$FX_TOKEN"
    printf 'SUPABASE_DB_PASSWORD=%s\n' "$FX_DBPASS"
    printf 'OTHER_SETTING=kept-as-it-is\n'
  } > "$SF"
  chmod 600 "$SF"
}

# ---- check-root -------------------------------------------------------------

st_scenario 'check-root happy path'
fresh
secrets_file
run check --check-root --probe --secrets-file "$SF"
st_assert_status 0
for l in s0_mode=check s0_terraform=v1.17.2 s0_godebug=asyncpreemptoff=1 \
  s0_psql_major=17 s0_node=v24 s0_openssl=yes s0_unattended=yes \
  s1_worktree_exit=0 s1_worktree_at_tree_commit=yes s1_lock_files_read_only=2 \
  s2_secrets_read=2 s2_token_shape=ok s3_passfile_mode=600 s3_conn_exit=0 \
  s3_account_ok=yes s3_smtp_read=yes s3_identity_values_read=yes s3_init_exit=0 \
  s4_health_status=200 "s4_served_commit=$DEPLOY" s4_served_shape=publishable \
  s4_deploy_runs_active=0 s4_destroy_runs_active=0 s4_env_db_named=yes \
  s4_plan_exit=0 s4_changed_resources=0 s4_changed_address=none \
  's4_identity_current=400 bad_request' 's4_identity_wrong=401 refused' \
  s4_probe_exit=0 s4_probe_failed=0 \
  's4_key_model_note=issued legacy/anon, legacy/service_role, publishable/publishable_2026_11, secret/secret_2026_11; legacy keys disabled' \
  worktree_removed=yes temp_removed=yes; do
  st_assert_line "$l"
done
st_assert_no_line 'stopped_at='
st_assert_not_called "$WRITES"
st_check "the probe ran in the worktree with the served key and a password file" \
  test "$(cat "$ST_STATE/probe-env" 2> /dev/null)" = ok
st_assert_out 'The sitting finished.'
general

st_scenario 'check-root plan reads a change'
fresh
secrets_file
export SC_PLAN_EXTRA=yes
run change --check-root --probe --secrets-file "$SF"
st_assert_status 1
for l in s4_plan_exit=2 s4_changed_resources=1 "s4_changed_address=$SET" \
  s4_actions=update s4_probe_exit=0 stopped_at=4; do
  st_assert_line "$l"
done
st_assert_not_called "$WRITES"
st_assert_out 'The sitting stopped at step 4.'
general

st_scenario 'check-root probe failure stops'
fresh
secrets_file
export SC_PROBE_FAIL=yes
run probefail --check-root --probe --secrets-file "$SF"
st_assert_status 1
for l in s4_plan_exit=0 s4_probe_exit=1 s4_probe_failed=1 stopped_at=4 \
  's4_probe_line=FAIL storage.policies the policy reads another bucket'; do
  st_assert_line "$l"
done
st_assert_not_called "$WRITES"
general

st_scenario 'check-root with a deploy running'
fresh
secrets_file
export SC_ACTIVE_RUN=deploy
run active --check-root --secrets-file "$SF"
st_assert_status 1
st_assert_line s4_deploy_runs_active=1
st_assert_line stopped_at=4
st_assert_no_line 's4_probe_exit='
st_assert_not_called "$WRITES"
general

st_scenario 'check-root at a given tree commit'
fresh
secrets_file
TREE=$(PATH=$ST_REAL_PATH git -C "$FIX" rev-parse HEAD)
echo '# an uncommitted edit of the shared tree' >> "$FIX/infra/envs/staging/supabase/terraform.tfvars"
run tree --check-root --tree-commit "$TREE" --secrets-file "$SF"
st_assert_status 0
st_assert_line "s1_tree_commit=$TREE"
st_assert_line s1_worktree_at_tree_commit=yes
st_check "the shared tree's uncommitted edit is left as it was" \
  grep -q 'an uncommitted edit' "$FIX/infra/envs/staging/supabase/terraform.tfvars"
PATH=$ST_REAL_PATH git -C "$FIX" checkout -q -- infra/envs/staging/supabase/terraform.tfvars
general

# ---- the secrets file -------------------------------------------------------

st_scenario 'secrets file mode 644 refused'
fresh
secrets_file
chmod 644 "$SF"
run mode644 --check-root --secrets-file "$SF"
st_assert_status 2
st_assert_out 'the secrets file must be mode 600 or 400'
st_check "no stub was called" test ! -s "$ST_CALLS"
st_assert_scratch_gone
chmod 600 "$SF"

st_scenario 'secrets file inside the tree and not ignored refused'
fresh
IN=$FIX/secrets.env
cp "$SF" "$IN"
chmod 600 "$IN"
run intree --check-root --secrets-file "$IN"
st_assert_status 2
st_assert_out 'the secrets file is inside the tree and not ignored'
st_check "no stub was called" test ! -s "$ST_CALLS"
st_assert_scratch_gone
rm -f "$IN"

st_end
