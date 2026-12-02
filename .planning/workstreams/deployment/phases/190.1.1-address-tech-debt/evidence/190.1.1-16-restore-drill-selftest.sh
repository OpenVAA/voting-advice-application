#!/usr/bin/env bash
# Self-test of 190.1.1-16-restore-drill-sitting.sh. Run it as
#   /bin/bash <path to this file>
# It runs the sitting under the system's bash 3.2 against a fixture
# repository root, a real Git repository holding the files the sitting reads
# (the staging and scratch tfvars, the AWS root's tfvars, config.toml, the
# migrations and their manifest, the functions, and a push-migrations.sh that
# only records its call), with stubs for terraform (the dns-mail outputs, the
# scratch root's init, plan, plan JSON and apply), aws, psql (the connection,
# the bootstrap, the history, the storage_config row and the object count),
# curl (the Management API's organisations, projects, project create and
# read, pooler config, functions and keys; the nominations read), the
# Supabase CLI (link and functions deploy), yarn (the seed), node (the probe),
# docker, gh, script, caffeinate, sleep and pbcopy. git, jq, openssl, shasum
# and the text tools run for real. No AWS, GitHub, Supabase or Terraform call
# leaves this script, and the fixture keys, values and hosts are built here
# at run time. The library is phase 189.1.2's, sourced from its evidence
# directory.

HERE=$(cd "$(dirname "$0")" && pwd)
SITTING=$HERE/190.1.1-16-restore-drill-sitting.sh
LIB=$HERE/../../189.1.2-move-the-deployment-to-supabase-publishable-and-secret-keys/evidence/189.1.2-sitting-selftest-lib.sh
. "$LIB"

st_init

# ---- fixture secrets and values, built at run time --------------------------

SB=sb
SBP=sbp
POOL=pooler
FX_TOKEN="${SBP}_fixtureDrill0Token1Value2For3Tests"
FX_PUB="${SB}_publishable_fixtureDrill4Public5Value6"
FX_SEC="${SB}_secret_fixtureDrill7Privileged8Value9"
FX_SMTPUSER="fixture-smtp-User1Value2"
FX_SMTPPASS="fixture-smtp-Pass3Value4"
FX_HOST="aws-1-eu-north-1.$POOL.supabase.com"
SECRETS="$FX_TOKEN $FX_PUB $FX_SEC $FX_SMTPUSER $FX_SMTPPASS $FX_HOST"
STAGING=stagingfixturerefabc
ORGF=fixtureorgslugabcdef
NEWREF=drillfixturerefabcde
HANDREF=handmadefixturerefab
PID=00000000-0000-0000-0000-000000000001
ACCOUNT=111122223333
for v in token:FX_TOKEN pub:FX_PUB sec:FX_SEC smtpuser:FX_SMTPUSER \
  smtppass:FX_SMTPPASS host:FX_HOST; do
  eval "printf '%s' \"\$${v#*:}\" > \"\$ST_STATE/fx-${v%%:*}\""
done
export SC_STAGING=$STAGING SC_ORG=$ORGF SC_NEWREF=$NEWREF SC_HANDREF=$HANDREF
export SC_PID=$PID SC_ACCOUNT=$ACCOUNT

# Shared by the stubs: the fixture values, the drill file's values and the
# record of a stub's complaint.
cat > "$ST_STATE/lib.sh" <<'STLIB'
fx() { cat "$ST_STATE/fx-$1"; }
bad() { printf '%s\n' "$*" >> "$ST_STATE/bad"; }
drill() {
  sed -n "s/^$1=//p" "$HOME/.config/openvaa/restore-drill/drill.env" 2> /dev/null \
    | tail -n 1
}
ref_now() { drill DRILL_REF; }
STLIB

# ---- stubs ------------------------------------------------------------------

st_stub terraform '
. "$ST_STATE/lib.sh"
dir=.
case $1 in -chdir=*) dir=${1#-chdir=}; shift ;; esac
sub=$1
shift
printf "%s\n" "GODEBUG=${GODEBUG:-unset}" >> "$ST_STATE/tf-env"
case $sub in
  version) echo "Terraform v1.17.2"; echo "on darwin_amd64"; exit 0 ;;
  init)
    case " $* " in *" -lockfile=readonly "*) ;; *) bad "init without a read-only lock" ;; esac
    case " $* " in *" -reconfigure "* | *" -migrate-state "* | *" -upgrade "*)
      bad "init changes the backend or the providers" ;; esac
    case $dir in
      */infra/envs/scratch/supabase)
        case " $* " in
          *" -backend-config=path=$HOME/.config/openvaa/restore-drill/scratch.tfstate "*) ;;
          *) bad "scratch init without the drill state path" ;;
        esac ;;
    esac
    echo "Terraform has been successfully initialized!"; exit 0 ;;
  output)
    case $dir in */infra/envs/staging/dns-mail) ;; *) bad "output of $dir"; exit 97 ;; esac
    case "$*" in
      "-no-color -raw smtp_username") fx smtpuser ;;
      "-no-color -raw smtp_password") fx smtppass ;;
      *) exit 97 ;;
    esac
    exit 0 ;;
esac
case $dir in */infra/envs/scratch/supabase) ;; *) bad "$sub in $dir"; exit 97 ;; esac
case $dir in "$TMPDIR"/openvaa-sitting.*/tree/*) ;; *) bad "$sub outside the worktree" ;; esac
[ "$SUPABASE_ACCESS_TOKEN" = "$(fx token)" ] || bad "$sub without the token"
[ -n "$TF_VAR_database_password" ] && [ "$TF_VAR_database_password" = "$(drill DRILL_DB_PASSWORD)" ] \
  || bad "$sub without the drill password"
[ "$TF_VAR_smtp_user" = "$(fx smtpuser)" ] && [ "$TF_VAR_smtp_password" = "$(fx smtppass)" ] \
  || bad "$sub without the SMTP values"
r=$(sed -n "s/^project_ref *= *\"\([a-z]*\)\".*/\1/p" "$dir/terraform.tfvars")
[ "$r" = "$(ref_now)" ] || bad "$sub with tfvars naming $r"
case $sub in
  plan)
    out=
    for a in "$@"; do
      case $a in
        -out=*) out=${a#-out=} ;;
        -target* | -auto-approve | -replace* | -var* | -destroy) bad "plan with $a" ;;
      esac
    done
    rc=2
    if [ -e "$ST_STATE/tf-applied" ]; then
      rc=0
      echo "No changes. Your infrastructure matches the configuration."
    else
      echo "Plan: 1 to import, 2 to add, 0 to change, 0 to destroy."
    fi
    [ -n "$out" ] && printf "%s\n" "$r" > "$out"
    exit "$rc" ;;
  show)
    [ "$1" = -json ] || { bad "show without -json"; exit 97; }
    eval "f=\${$#}"
    read -r pr < "$f"
    if [ -e "$ST_STATE/tf-applied" ]; then
      jq -n --arg r "$pr" "{format_version: \"1.2\", resource_changes: [
        {address: \"module.supabase.supabase_project.this\", change: {actions: [\"no-op\"]}},
        {address: \"module.supabase.supabase_settings.this\", change: {actions: [\"no-op\"]}}]}"
    else
      sa=create
      [ "${SC_PLAN_UPDATE:-no}" = yes ] && sa=update
      jq -n --arg r "$pr" --arg sa "$sa" "{format_version: \"1.2\", resource_changes: [
        {address: \"module.supabase.supabase_project.this\",
          change: {actions: [\"no-op\"], importing: {id: \$r}}},
        {address: \"module.supabase.supabase_settings.this\", change: {actions: [\$sa]}},
        {address: \"module.supabase.supabase_edge_function_secrets.this\",
          change: {actions: [\"create\"], after: {secrets: [{name: \"SMTP_PASS\",
          value: \"fixture-plan-Mark5Value6\"}]}}}]}"
    fi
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
    : > "$ST_STATE/tf-applied"
    : > "$HOME/.config/openvaa/restore-drill/scratch.tfstate"
    echo "Apply complete! Resources: 1 imported, 2 added, 0 changed, 0 destroyed."
    exit 0 ;;
esac
bad "unexpected terraform $sub"
exit 97'

st_stub aws '
case "$1 $2" in
  "sts get-caller-identity")
    [ "$AWS_PROFILE" = openvaa-admin ] || exit 97
    echo "$SC_ACCOUNT" ;;
  *) echo "aws stub: unexpected call" >&2; exit 97 ;;
esac'

st_stub curl '
. "$ST_STATE/lib.sh"
out=/dev/null
hdr=
method=GET
data=
url=
hfiles=
hs=
while [ $# -gt 0 ]; do
  case $1 in
    -o) out=$2; shift ;;
    -D) hdr=$2; shift ;;
    -w | --max-time) shift ;;
    -X) method=$2; shift ;;
    -H) case $2 in @*) hfiles="$hfiles ${2#@}" ;; *) hs="$hs|$2" ;; esac; shift ;;
    --data-binary) data=${2#@}; shift ;;
    -*) ;;
    *) url=$1 ;;
  esac
  shift
done
reply() { printf "%s" "$2" > "$out"; printf "%s" "$1"; exit 0; }
hdrs() { cat $hfiles 2> /dev/null; printf "%s\n" "$hs" | tr "|" "\n"; }
case $url in *"$SC_STAGING"*) bad "a request names the staging ref: $method"; reply 500 "{}" ;; esac
M=https://api.supabase.com/v1
case $url in
  "$M"/*)
    hdrs | grep -qxF "Authorization: Bearer $(fx token)" || reply 401 "{\"message\":\"unauthorized\"}" ;;
esac
known() { [ "$1" = "$SC_NEWREF" ] && [ -e "$ST_STATE/created" ] && return 0
  [ "$1" = "$SC_HANDREF" ] && [ "${SC_HAND:-no}" = yes ]; }
case "$method $url" in
  "GET $M/organizations")
    reply 200 "[{\"id\":\"$SC_ORG\",\"slug\":\"$SC_ORG\",\"name\":\"Fixture\"}]" ;;
  "GET $M/projects")
    extra=
    [ "${SC_NAME_TAKEN:-no}" = yes ] && extra=",{\"name\":\"openvaa-scratch-drill-$(date -u +%Y%m%d)\",\"ref\":\"otherfixturerefabcde\"}"
    reply 200 "[{\"name\":\"openvaa-staging\",\"ref\":\"$SC_STAGING\"}$extra]" ;;
  "POST $M/projects")
    b=$(cat "$data" 2> /dev/null)
    p=$(printf "%s" "$b" | jq -r .db_pass)
    [ "$p" = "$(drill DRILL_DB_PASSWORD)" ] || bad "the create body holds another password"
    printf "%s" "$p" | grep -Eq "^[A-Za-z0-9]{40}\$" || bad "the password is not 40 letters and digits"
    printf "%s" "$b" | jq -e --arg o "$SC_ORG" ".organization_slug == \$o and .region == \"eu-north-1\"
      and (.name | test(\"^openvaa-scratch-drill-[0-9]{8}\$\"))" > /dev/null \
      || bad "the create body names another organisation, region or name"
    c=${SC_CREATE_STATUS:-201}
    if [ "$c" = 201 ]; then
      : > "$ST_STATE/created"
      reply 201 "{\"id\":\"$SC_NEWREF\",\"ref\":\"$SC_NEWREF\",\"status\":\"COMING_UP\"}"
    fi
    reply "$c" "{\"message\":\"Fixture refusal of the create\"}" ;;
esac
case $url in
  "$M"/projects/*) r=${url#"$M"/projects/} ;;
  https://*.supabase.co/*) r=${url#https://}; r=${r%%.*} ;;
  *) r= ;;
esac
r=${r%%/*}
r=${r%%\?*}
case $url in
  "$M/projects/$r")
    known "$r" || reply 404 "{\"message\":\"not found\"}"
    n=$(cat "$ST_STATE/reads" 2> /dev/null || echo 0)
    n=$((n + 1)); echo "$n" > "$ST_STATE/reads"
    s=ACTIVE_HEALTHY
    [ "$n" -le "${SC_COMING_UP_READS:-0}" ] && s=COMING_UP
    nm=openvaa-scratch-drill-$(date -u +%Y%m%d)
    reply 200 "{\"ref\":\"$r\",\"name\":\"$nm\",\"region\":\"eu-north-1\",\"organization_slug\":\"$SC_ORG\",\"organization_id\":\"$SC_ORG\",\"status\":\"$s\"}" ;;
  "$M/projects/$r/config/database/pooler")
    known "$r" || reply 404 "{}"
    reply 200 "[{\"database_type\":\"PRIMARY\",\"db_host\":\"$(fx host)\",\"db_port\":6543,\"pool_mode\":\"transaction\",\"db_user\":\"postgres.$r\"}]" ;;
  "$M/projects/$r/functions")
    known "$r" || reply 404 "{}"
    [ -e "$ST_STATE/deployed" ] || reply 200 "[]"
    st=ACTIVE
    [ "${SC_FUNCTION_DOWN:-no}" = yes ] && st=THROTTLED
    reply 200 "[{\"slug\":\"account-access\",\"status\":\"$st\",\"verify_jwt\":false},{\"slug\":\"identity-callback\",\"status\":\"ACTIVE\",\"verify_jwt\":false},{\"slug\":\"send-email\",\"status\":\"ACTIVE\",\"verify_jwt\":true}]" ;;
  "$M/projects/$r/api-keys?reveal=true")
    known "$r" || reply 404 "{}"
    reply 200 "[{\"type\":\"legacy\",\"name\":\"anon\",\"api_key\":null},{\"type\":\"publishable\",\"name\":\"default\",\"api_key\":\"$(fx pub)\"},{\"type\":\"secret\",\"name\":\"default\",\"api_key\":\"$(fx sec)\"}]" ;;
  "https://$r.supabase.co/rest/v1/nominations?"*)
    hdrs | grep -qxF "apikey: $(fx pub)" || reply 401 "{}"
    [ -e "$ST_STATE/seeded" ] && t=1001 || t=0
    [ -n "$hdr" ] && printf "HTTP/2 206\r\ncontent-range: 0-0/%s\r\n\r\n" "$t" > "$hdr"
    reply 206 "[]" ;;
esac
bad "unexpected curl $method $url"
printf 000
exit 7'

st_stub psql '
. "$ST_STATE/lib.sh"
case $1 in --version) echo "psql (PostgreSQL) 17.2"; exit 0 ;; esac
r=$(ref_now)
[ "$PGHOST" = "$(fx host)" ] && [ "$PGUSER" = "postgres.$r" ] && [ "$PGPORT" = 5432 ] \
  || bad "psql to another address"
[ "$PGSSLMODE" = verify-full ] && [ -s "$PGSSLROOTCERT" ] || bad "psql without verify-full"
[ "$PGPASSWORD" = "$(drill DRILL_DB_PASSWORD)" ] || bad "psql without the drill password"
file=
cmd=
while [ $# -gt 0 ]; do
  case $1 in
    -f) file=$2; shift ;;
    -c) cmd=$2; shift ;;
  esac
  shift
done
if [ -n "$cmd" ]; then
  echo 1; exit 0
fi
case $file in
  */bootstrap.sql)
    [ "$SUPABASE_SECRET_KEY" = "$(fx sec)" ] || bad "bootstrap without the secret key"
    [ "$BOOTSTRAP_STORAGE_URL" = "https://$r.supabase.co" ] || bad "bootstrap with another URL"
    [ "$BOOTSTRAP_BEHIND_CLOUDFLARE" = true ] && [ "$BOOTSTRAP_OPEN_FOR_VOTERS" = true ] \
      && [ "$PUBLIC_PROJECT_ID" = "$SC_PID" ] || bad "bootstrap with other values"
    : > "$ST_STATE/booted"
    exit 0 ;;
  */check-seed.sql)
    [ -z "${SUPABASE_SECRET_KEY:-}" ] || bad "check-seed with the secret key"
    exit 0 ;;
esac
q=$(cat)
case $q in
  *"-- q:history"*)
    [ -e "$ST_STATE/pushed" ] && printf "00001\n00002\n"
    exit 0 ;;
  *"-- q:rows"*)
    [ -e "$ST_STATE/booted" ] && printf "d_counts=1,1,1,2,1\nd_open=true\nd_behind=true\n"
    exit 0 ;;
  *"-- q:storage-url"*)
    [ -e "$ST_STATE/booted" ] && [ "${SC_NO_STORAGE_URL:-no}" != yes ] \
      && echo "d_url=https://$r.supabase.co"
    exit 0 ;;
  *"-- q:objects"*)
    [ -e "$ST_STATE/seeded" ] && echo 1001 || echo 0
    exit 0 ;;
esac
bad "unexpected psql query"
exit 3'

st_stub sbcli '
. "$ST_STATE/lib.sh"
case $1 in --version) echo "3.3.0"; exit 0 ;; esac
[ "$SUPABASE_ACCESS_TOKEN" = "$(fx token)" ] || bad "CLI without the token"
w=
r=
prev=
for a in "$@"; do
  case $prev in --workdir) w=$a ;; --project-ref) r=$a ;; esac
  prev=$a
done
[ "$r" = "$(ref_now)" ] || bad "CLI for another ref"
case "$1 $2" in
  "link --project-ref")
    [ "$SUPABASE_DB_PASSWORD" = "$(drill DRILL_DB_PASSWORD)" ] || bad "link without the password"
    mkdir -p "$w/supabase/.temp"
    printf "%s" "$r" > "$w/supabase/.temp/project-ref"
    echo "Finished supabase link."; exit 0 ;;
  "functions deploy")
    [ -L "$w/supabase/functions" ] || bad "deploy without the linked functions"
    : > "$ST_STATE/deployed"
    echo "Deployed Functions."; exit 0 ;;
esac
bad "unexpected CLI call $1 $2"
exit 97'

st_stub yarn '
. "$ST_STATE/lib.sh"
[ "$1" = db:seed ] || { bad "yarn $1"; exit 97; }
r=$(ref_now)
[ "$SUPABASE_URL" = "https://$r.supabase.co" ] || bad "seed aimed elsewhere"
[ "$SUPABASE_SECRET_KEY" = "$(fx sec)" ] || bad "seed without the secret key"
case " $* " in *" --template smoke --allow-remote --project-id $SC_PID "*) ;; *) bad "seed arguments" ;; esac
: > "$ST_STATE/seeded"
echo "Seeded."
exit 0'

st_stub node '
. "$ST_STATE/lib.sh"
case $1 in --version) echo "v24.11.0"; exit 0 ;; esac
case $1 in */infra/scripts/probe-hosted.mjs) ;; *) bad "node $1"; exit 97 ;; esac
[ "$SUPABASE_PUBLISHABLE_KEY" = "$(fx pub)" ] || bad "probe without the publishable key"
[ -z "${SUPABASE_SECRET_KEY:-}" ] || bad "probe with the secret key"
[ "$SUPABASE_ACCESS_TOKEN" = "$(fx token)" ] || bad "probe without the token"
[ "$2" = --root ] || bad "probe without --root"
pr=$(sed -n "s/^project_ref *= *\"\([a-z]*\)\".*/\1/p" "$3/terraform.tfvars")
[ "$pr" = "$(ref_now)" ] || bad "probe of another root"
echo "PASS functions.deployed"
echo "PASS seed.nominations-total"
echo "NOTE key-model: issued publishable/default, secret/default; legacy keys enabled"
exit "${SC_PROBE_RC:-0}"'

st_stub docker 'exit 0'
st_stub gh 'exit 0'
st_stub caffeinate 'exit 0'
st_stub script '[ "$1" = -q ] && [ "$2" = /dev/null ] || exit 97
shift 2
exec "$@"'
st_stub sleep 'exit 0'
st_stub pbcopy 'cat > "$ST_STATE/clipboard"'
export SITTING_SUPABASE_BIN=$ST_STUBS/sbcli

# ---- the fixture repository -------------------------------------------------

FIX=$ST_SCRATCH/repo
export SITTING_ROOT=$FIX
mkdir -p "$FIX/infra/envs/staging/supabase" "$FIX/infra/envs/staging/aws" \
  "$FIX/infra/envs/staging/dns-mail" "$FIX/infra/envs/scratch/supabase" \
  "$FIX/infra/scripts/probe" "$FIX/infra/certs" "$FIX/apps/supabase/supabase/migrations"
for f in account-access identity-callback send-email _shared; do
  mkdir -p "$FIX/apps/supabase/supabase/functions/$f"
  echo "export {};" > "$FIX/apps/supabase/supabase/functions/$f/index.ts"
done
echo '{}' > "$FIX/apps/supabase/supabase/functions/deno.json"
cat > "$FIX/infra/envs/staging/supabase/terraform.tfvars" <<EOF
project_ref     = "$STAGING"
organization_id = "$ORGF"
project_name    = "openvaa-staging"
region          = "eu-north-1"
EOF
cat > "$FIX/infra/envs/staging/aws/terraform.tfvars" <<EOF
aws_account_id = "$ACCOUNT"
aws_region     = "eu-north-1"
EOF
cat > "$FIX/infra/envs/scratch/supabase/terraform.tfvars" <<EOF
# Non-secret inputs of the throwaway project's root.

# The ref of the throwaway project.
project_ref     = "begckvkapaopoztbreqc"
organization_id = "$ORGF"
project_name    = "openvaa-scratch"
region          = "eu-west-1"

public_origin = "https://staging.openvaa.org"
public_project_id = "$PID"
EOF
echo 'terraform {}' > "$FIX/infra/envs/staging/dns-mail/main.tf"
echo 'terraform {}' > "$FIX/infra/envs/scratch/supabase/main.tf"
echo 'fixture root certificate' > "$FIX/infra/certs/supabase-root-2021-ca.crt"
echo '-- fixture bootstrap' > "$FIX/infra/scripts/bootstrap.sql"
echo '-- fixture seed check' > "$FIX/infra/scripts/check-seed.sql"
echo '// fixture probe' > "$FIX/infra/scripts/probe-hosted.mjs"
cat > "$FIX/infra/scripts/push-migrations.sh" <<'EOF'
#!/usr/bin/env bash
printf '%s\n' "push-migrations $*" >> "$ST_CALLS"
[ -n "$PGPASSWORD" ] || exit 2
echo "push_connection=pooler"
if [ -e "$ST_STATE/pushed" ]; then
  echo "push_up_to_date=yes"
else
  echo "push_pending=00001"
  echo "push_pending=00002"
  echo "push_up_to_date=no"
  echo "push_confirmation=terminal"
  echo "push_status=0"
  : > "$ST_STATE/pushed"
fi
echo "drift_status=0"
echo "HISTORY: the manifest and the database hold the same versions"
exit 0
EOF
chmod 755 "$FIX/infra/scripts/push-migrations.sh"
cat > "$FIX/apps/supabase/supabase/config.toml" <<'EOF'
[functions.identity-callback]
verify_jwt = false

[functions.account-access]
verify_jwt = false
EOF
echo 'select 1;' > "$FIX/apps/supabase/supabase/migrations/00001_first.sql"
echo 'select 2;' > "$FIX/apps/supabase/supabase/migrations/00002_second.sql"
cat > "$FIX/apps/supabase/supabase/migrations.manifest.json" <<'EOF'
{"migrations": [{"file": "00001_first.sql"}, {"file": "00002_second.sql"}]}
EOF
printf 'tmp/\nnode_modules\n' > "$FIX/.gitignore"
fgit() {
  PATH=$ST_REAL_PATH git -C "$FIX" -c user.name=fixture -c user.email=f@example.invalid "$@"
}
fgit init -q -b main
fgit add -A
fgit commit -q -m 'the fixture root'
SCRATCH_VARS_BEFORE=$(cat "$FIX/infra/envs/scratch/supabase/terraform.tfvars")

SF=$ST_SCRATCH/secrets.env
printf 'SUPABASE_ACCESS_TOKEN=%s\nSUPABASE_DB_PASSWORD=not-used\n' "$FX_TOKEN" > "$SF"
chmod 600 "$SF"
DRILL_DIR=$ST_SCRATCH/home/.config/openvaa/restore-drill

# reset: no drill directory, no stub state, the fixture's scratch tfvars back.
reset() {
  rm -rf "$DRILL_DIR" "$FIX/tmp"
  rm -f "$ST_STATE/created" "$ST_STATE/reads" "$ST_STATE/tf-applied" \
    "$ST_STATE/deployed" "$ST_STATE/pushed" "$ST_STATE/booted" "$ST_STATE/seeded" \
    "$ST_STATE/bad" "$ST_STATE/clipboard"
  printf '%s\n' "$SCRATCH_VARS_BEFORE" > "$FIX/infra/envs/scratch/supabase/terraform.tfvars"
  unset SC_CREATE_STATUS SC_HAND SC_NAME_TAKEN SC_COMING_UP_READS SC_PLAN_UPDATE \
    SC_NO_STORAGE_URL SC_PROBE_RC SC_FUNCTION_DOWN
}

run() {
  local name=$1
  shift
  st_run "$name" "$SITTING" --attempt "$ST_ATTEMPT_ID" --secrets-file "$SF" "$@"
}

drill_value() {
  sed -n "s/^$1=//p" "$DRILL_DIR/drill.env" 2> /dev/null | tail -n 1
}

mode_of() { stat -f %Lp "$1" 2> /dev/null || stat -c %a "$1" 2> /dev/null; }

no_stub_complaint() {
  if [ -s "$ST_STATE/bad" ]; then
    st_bad "no stub complained; they said:"
    sed 's/^/      | /' "$ST_STATE/bad"
  else
    st_ok "no stub complained"
  fi
}

worktree_gone() {
  test "$(PATH=$ST_REAL_PATH git -C "$FIX" worktree list | wc -l | tr -d ' ')" = 1
}

# general: the checks every run must pass, the drill file's password among
# the values that must appear nowhere.
general() {
  local pw
  pw=$(drill_value DRILL_DB_PASSWORD)
  st_general $SECRETS ${pw:+"$pw"}
  st_check "the worktree is gone" worktree_gone
  no_stub_complaint
  if [ -f "$DRILL_DIR/drill.env" ]; then
    st_check "the drill file is mode 600" test "$(mode_of "$DRILL_DIR/drill.env")" = 600
  fi
  st_check "the drill directory is mode 700" test "$(mode_of "$DRILL_DIR")" = 700
}

st_require terraform aws curl psql yarn node docker gh caffeinate script sleep pbcopy sbcli
st_attempt selftest

# ---- scenarios --------------------------------------------------------------

st_scenario "set-up create happy path"
reset
export SC_COMING_UP_READS=3
run create
st_assert_status 0
st_assert_line "c1_mode=create"
st_assert_line "c1_confirmed=yes"
st_assert_line "c1_create_status=201"
st_assert_line "c1_staging_guard=ok"
st_assert_line "c1_project_status=ACTIVE_HEALTHY"
st_assert_line "c1_reads=4"
st_assert_line "c1_region=eu-north-1"
st_assert_line "c1_password_in_drill_file=yes"
st_assert_called "-X POST .*https://api.supabase.com/v1/projects\$"
st_check "the drill file names the new ref" test "$(drill_value DRILL_REF)" = "$NEWREF"
st_check "the drill file's password is 40 letters and digits" \
  test "$(drill_value DRILL_DB_PASSWORD | grep -cE '^[A-Za-z0-9]{40}$')" = 1
st_assert_no_line "stopped_at="
general

st_scenario "project create refused"
reset
export SC_CREATE_STATUS=403
run refused
st_assert_status 1
st_assert_line "c1_create_status=403"
st_assert_line "needs=project-create-by-hand"
st_assert_line "stopped_at=C1"
st_assert_out "--from C1 --project-ref"
st_check "the drill file keeps the password for the dashboard" \
  test -n "$(drill_value DRILL_DB_PASSWORD)"
st_check "the drill file names no ref" test -z "$(drill_value DRILL_REF)"
st_assert_not_called "/v1/projects/$NEWREF"
general
unset SC_CREATE_STATUS
: > "$ST_CALLS"
export SC_HAND=yes
run byhand --from C1 --project-ref "$HANDREF"
st_assert_line "c1_mode=read-back"
st_assert_line "c1_staging_guard=ok"
st_assert_line "c1_project_status=ACTIVE_HEALTHY"
st_assert_not_called "-X POST .*/v1/projects\$"
st_check "the drill file names the project made by hand" \
  test "$(drill_value DRILL_REF)" = "$HANDREF"
general

st_scenario "staging ref refused"
reset
mkdir -p "$DRILL_DIR"
chmod 700 "$DRILL_DIR"
printf 'DRILL_DB_PASSWORD=%s\n' "fixtureDrillPassword0123456789abcdefABCD" > "$DRILL_DIR/drill.env"
chmod 600 "$DRILL_DIR/drill.env"
run staging --from C1 --project-ref "$STAGING"
st_assert_status 1
st_assert_line "s1_project_ref_staging_guard=refused"
st_assert_line "stopped_at=1"
st_assert_not_called "^curl "
st_assert_not_called "^aws "
st_assert_not_called "^terraform -chdir"
st_assert_not_called "^psql -[^-]"
general

# only_value_lines_changed: the fixture's scratch tfvars differ from what
# they were only in the four value lines, which now name the throwaway.
only_value_lines_changed() {
  local f=$FIX/infra/envs/scratch/supabase/terraform.tfvars changed
  changed=$(printf '%s\n' "$SCRATCH_VARS_BEFORE" | diff - "$f" | grep '^[<>]' \
    | grep -v -E '^[<>] (project_ref|organization_id|project_name|region) *= ' | wc -l)
  [ "$changed" -eq 0 ] \
    && grep -qx "project_ref     = \"$NEWREF\"" "$f" \
    && grep -qx 'region          = "eu-north-1"' "$f" \
    && grep -qE '^project_name    = "openvaa-scratch-drill-[0-9]{8}"$' "$f"
}

st_scenario "set-up full happy path"
reset
run full
st_assert_status 0
for l in c2_confirmed=yes c2_main_tfvars_hold=yes c2_init_exit=0 c2_plan_exit=2 \
  "c2_plan_line=Plan: 1 to import, 2 to add, 0 to change, 0 to destroy." \
  c2_import_count=1 c2_import_address=module.supabase.supabase_project.this \
  c2_import_by_ref=yes c2_other_change_count=0 c2_create_count=2 \
  "c2_planned=module.supabase.supabase_project.this no-op import" \
  "c2_planned=module.supabase.supabase_settings.this create" \
  c2_apply_exit=0 c2_plan_after_exit=0 \
  c3_links=3 c3_link=exit-0 c3_linked_ref_ok=yes c3_shared_dir_linked=no \
  c3_conn_exit=0 c3_push_exit=0 c3_push_pending=00002 c3_drift_status=0 \
  c3_history_count=2 c3_manifest_count=2 c3_history_equal=yes \
  c4_deploy_exit=0 c4_functions_active=3 c4_served_as_declared=yes \
  "c4_function=send-email status=ACTIVE verify_jwt=true" \
  c5_keys_status=200 c5_secret_shape=secret c5_boot1_exit=0 c5_boot2_exit=0 \
  c5_counts2=1,1,1,2,1 c5_check_seed_exit=0 c6_seed_url=throwaway c6_seed_exit=0 \
  c6_read_status=206 c6_nominations_total=1001 c6_public_objects=1001 \
  c7_probe_exit=0 "c7_probe=PASS functions.deployed"; do
  st_assert_line "$l"
done
st_check "the reply records a seed time" grep -qE '^answer_c6_seed_s=[0-9]+$' "${ST_REPLY:-/}"
st_check "the reply records the data-ready time" \
  grep -qE '^answer_c7_data_ready_utc=20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9:]{8}Z$' "${ST_REPLY:-/}"
st_check "the drill file holds the data-ready time" test -n "$(drill_value DRILL_DATA_READY_UTC)"
st_check "the main tree's scratch tfvars changed in the four value lines only" \
  only_value_lines_changed
st_check "the scratch state lies in the drill directory" test -e "$DRILL_DIR/scratch.tfstate"
st_assert_called "^push-migrations --ref $NEWREF "
st_assert_no_line "stopped_at="
general

st_scenario "scratch plan with an update"
reset
export SC_PLAN_UPDATE=yes
run update
st_assert_status 1
st_assert_line "c2_other_change_count=1"
st_assert_line "stopped_at=C2"
st_assert_not_called "^terraform -chdir=[^ ]* apply"
st_assert_not_called "^push-migrations"
general

st_scenario "seed aims at the local stack"
reset
export SC_NO_STORAGE_URL=yes
run local
st_assert_status 1
st_assert_line "c6_seed_url=unset"
st_assert_line "stopped_at=C6"
st_assert_not_called "^yarn "
st_assert_no_line "c6_confirmed="
general

st_scenario "resume from C4"
reset
run first
st_assert_status 0
: > "$ST_CALLS"
rm -f "$ST_STATE/deployed"
run resume --from C4
st_assert_status 0
st_assert_line "s0_resumed_from=C4"
st_assert_line "s2_drill_ref=read"
st_assert_line "c4_link=already-linked"
st_assert_line "c4_functions_active=3"
st_assert_line "c7_probe_exit=0"
st_assert_not_called "-X POST .*/v1/projects\$"
st_assert_not_called "^terraform -chdir=[^ ]* (plan|apply)"
st_assert_not_called "^push-migrations"
st_assert_called "^sbcli functions deploy --project-ref $NEWREF "
st_assert_no_line "c2_"
st_assert_no_line "c3_"
general

st_end
