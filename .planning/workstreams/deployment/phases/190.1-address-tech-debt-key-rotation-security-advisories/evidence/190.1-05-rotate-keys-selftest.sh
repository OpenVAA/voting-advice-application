#!/usr/bin/env bash
# Self-test of 190.1-05-rotate-keys-sitting.sh. Run it as
#   /bin/bash <path to this file>
# It runs the sitting under the system's bash 3.2 against a fixture
# repository root, a real Git repository whose history sets the two key-name
# variables, with stubs for terraform (the init, the plans of the function
# secrets from the tfvars and the -var overrides, the plan JSON with a marked
# sensitive value, and the apply of a saved plan; every call records the
# GODEBUG it was given and checks the variables it carries), aws (the
# session, the parameters, the rollout), psql (an in-memory database with
# the storage_config row, Storage objects and pg_net's response rows), curl
# (the Management API's key list, create, reveal, delete, secrets and logs;
# the served page; the REST read, account-access and Storage, each checking
# the key it is sent against the stub's key list), gh, node (the probe),
# caffeinate, uuidgen, sleep and pbcopy. git, jq, shasum, base64 and the text
# tools run for real. No AWS, GitHub, Supabase or Terraform call leaves this
# script, and the fixture keys, values and hosts are built here at run time.
# The library is phase 189.1.2's, sourced from its evidence directory.

HERE=$(cd "$(dirname "$0")" && pwd)
SITTING=$HERE/190.1-05-rotate-keys-sitting.sh
LIB=$HERE/../../189.1.2-move-the-deployment-to-supabase-publishable-and-secret-keys/evidence/189.1.2-sitting-selftest-lib.sh
. "$LIB"

st_init

# ---- fixture secrets and values, built at run time --------------------------

SB=sb
SBP=sbp
POOL=pooler
FX_TOKEN="${SBP}_fixtureAccess0Token1Value2For3Tests"
FX_DBPASS="fixture-database-Pass4Value5"
FX_PUBOLD="${SB}_publishable_fixtureOld0Public1Value2"
FX_SECOLD="${SB}_secret_fixtureOld3Privileged4Value5"
FX_PUBNEW="${SB}_publishable_fixtureNew6Public7Value8"
FX_SECNEW="${SB}_secret_fixtureNew9Privileged0Value1"
FX_SMTPUSER="fixture-smtp-User9Value0"
FX_SMTPPASS="fixture-smtp-Pass1Value2"
FX_JWKS='{"keys":[{"kty":"RSA","d":"fixture-jwks-Private3Part"}]}'
FX_CALLBACK="fixture-callback-Value4For5Tests6Only"
FX_MARK="fixture-plan-sensitive-Mark7Value8"
FX_HOST="aws-1-eu-north-1.$POOL.supabase.com"
SECRETS="$FX_TOKEN $FX_DBPASS $FX_PUBOLD $FX_SECOLD $FX_PUBNEW $FX_SECNEW"
SECRETS="$SECRETS $FX_SMTPUSER $FX_SMTPPASS fixture-jwks-Private3Part"
SECRETS="$SECRETS $FX_CALLBACK $FX_MARK $FX_HOST"
DEPLOY=$(printf 'a%.0s' 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 \
  21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40)
REF=cofbsatfrdysyphajsky
PID=00000000-0000-0000-0000-000000000001
URL="https://$REF.supabase.co"
FS=module.supabase.supabase_edge_function_secrets.this
NP=publishable_2026_12
NS=secret_2026_12
ID_PUBOLD=11111111-1111-4111-8111-111111111111
ID_PUBNEW=22222222-2222-4222-8222-222222222222
ID_SECOLD=33333333-3333-4333-8333-333333333333
ID_SECNEW=44444444-4444-4444-8444-444444444444
for v in token:FX_TOKEN dbpass:FX_DBPASS pubold:FX_PUBOLD secold:FX_SECOLD \
  pubnew:FX_PUBNEW secnew:FX_SECNEW host:FX_HOST url:URL \
  smtpuser:FX_SMTPUSER smtppass:FX_SMTPPASS jwks:FX_JWKS \
  callback:FX_CALLBACK mark:FX_MARK; do
  eval "printf '%s' \"\$${v#*:}\" > \"\$ST_STATE/fx-${v%%:*}\""
done
DB=$ST_STATE/db
export SC_SERVED_BUILD=$DEPLOY SC_PID=$PID SC_FS=$FS
export SC_ID_PUBNEW=$ID_PUBNEW SC_ID_SECNEW=$ID_SECNEW

# ---- stubs ------------------------------------------------------------------

# The plan JSON the terraform stub's show prints, from the names it would
# apply and the names in place.
cat > "$ST_STATE/plan.jq" <<'PLANJQ'
def sec($p; $s): [{name: "PUBLIC_PROJECT_ID", value: $pid},
  {name: "FUNCTIONS_SECRET_KEY_NAME", value: $s},
  {name: "FUNCTIONS_PUBLISHABLE_KEY_NAME", value: $p},
  {name: "SMTP_PASS", value: $m}];
{format_version: "1.2", resource_changes: [
  {address: $fs, change: {
    actions: (if [$cp, $cs] == [$tp, $ts] then ["no-op"] else ["update"] end),
    before: {project_ref: "cofbsatfrdysyphajsky", secrets: sec($cp; $cs)},
    after: {project_ref: "cofbsatfrdysyphajsky", secrets: sec($tp; $ts)},
    after_unknown: {}, before_sensitive: {secrets: true},
    after_sensitive: {secrets: true}}},
  {address: "module.supabase.supabase_settings.this", change: {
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
tfv() {
  v=$(sed -n "s/^$1 *= *\"\([^\"]*\)\".*/\1/p" \
    "$SITTING_ROOT/infra/envs/staging/supabase/terraform.tfvars" | head -n 1)
  printf "%s" "${v:-default}"
}
cur() { printf "%s %s" "$(cat "$ST_STATE/fn-pub-name")" "$(cat "$ST_STATE/fn-sec-name")"; }
case $sub in
  plan)
    out=
    tp=$(tfv functions_publishable_key_name)
    ts=$(tfv functions_secret_key_name)
    prev=
    for a in "$@"; do
      if [ "$prev" = -var ]; then
        case $a in
          functions_publishable_key_name=*) tp=${a#*=} ;;
          functions_secret_key_name=*) ts=${a#*=} ;;
          *) bad "plan -var $a" ;;
        esac
      fi
      case $a in
        -out=*) out=${a#-out=} ;;
        -target* | -auto-approve | -replace* | -var-file*) bad "plan with $a" ;;
      esac
      prev=$a
    done
    if [ -n "$out" ] && [ "${SC_KILL_AT:-}" = plan ]; then
      : > "$ST_STATE/killed"
      kill -TERM "$PPID"
    fi
    rc=0
    [ "$tp $ts" != "$(cur)" ] && rc=2
    [ "${SC_PLAN_EXTRA:-no}" = yes ] && rc=2
    [ -n "$out" ] && printf "%s %s\n" "$tp" "$ts" > "$out"
    echo "Plan: the fixture plan"
    exit "$rc" ;;
  show)
    [ "$1" = -json ] || { bad "show without -json"; exit 97; }
    eval "f=\${$#}"
    read -r tp ts < "$f"
    read -r cp cs <<EOF
$(cur)
EOF
    jq -n --arg m "$(fx mark)" --arg pid "$SC_PID" --arg cp "$cp" --arg cs "$cs" \
      --arg tp "$tp" --arg ts "$ts" --arg fs "$SC_FS" --arg extra "${SC_PLAN_EXTRA:-no}" \
      -f "$ST_STATE/plan.jq"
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
    read -r tp ts < "$f"
    if [ "${SC_APPLY_RC:-0}" -ne 0 ]; then
      echo "Error: failed to update edge function secrets: unexpected status 500"
      exit "$SC_APPLY_RC"
    fi
    printf "%s %s\n" "$tp" "$ts" >> "$ST_STATE/applied"
    printf "%s" "$tp" > "$ST_STATE/fn-pub-name"
    printf "%s" "$ts" > "$ST_STATE/fn-sec-name"
    : > "$ST_STATE/fnlog"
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
case "$1 $2" in
  "sts get-caller-identity") echo 471112560111 ;;
  "ssm get-parameter")
    case " $* " in *" --with-decryption "*) ;; *) exit 97 ;; esac
    case $name in
      /openvaa/staging/frontend/IDENTITY_PROVIDER_DECRYPTION_JWKS) fx jwks; echo ;;
      /openvaa/staging/frontend/IDENTITY_CALLBACK_SERVER_SECRET) fx callback; echo ;;
      *) echo "An error occurred (ParameterNotFound)" >&2; exit 254 ;;
    esac ;;
  "ssm put-parameter")
    [ "$name" = /openvaa/staging/frontend/PUBLIC_SUPABASE_PUBLISHABLE_KEY ] || exit 97
    case " $* " in *" --value file:///dev/stdin "*) ;; *) exit 97 ;; esac
    case " $* " in *" --overwrite "*) ;; *) exit 97 ;; esac
    cat > "$ST_STATE/param-pub"
    echo "{\"Version\": 2, \"Tier\": \"Standard\"}" ;;
  "ecs update-service")
    case " $* " in *" --force-new-deployment "*) ;; *) exit 97 ;; esac
    [ "${SC_ROLLOUT_STALE:-no}" = yes ] || cp "$ST_STATE/param-pub" "$ST_STATE/served-pub"
    echo openvaa-staging-frontend ;;
  "ecs wait") exit 0 ;;
  *) echo "aws stub: unexpected call" >&2; exit 97 ;;
esac'

# Shared by the curl and psql stubs: the key list is $ST_STATE/keys.txt,
# one "id type name value" line per key.
cat > "$ST_STATE/keylib.sh" <<'KEYLIB'
listed_value() {
  awk -v t="$1" -v v="$2" '$2 == t && $4 == v { f = 1 } END { exit !f }' \
    "$ST_STATE/keys.txt"
}
listed_name() {
  awk -v t="$1" -v n="$2" '$2 == t && $3 == n { f = 1 } END { exit !f }' \
    "$ST_STATE/keys.txt"
}
mode() { stat -f %Lp "$1" 2> /dev/null || stat -c %a "$1" 2> /dev/null; }
storage_ok() {
  listed_value secret "$1" || return 1
  [ "${SC_STORAGE_REFUSE_NEW:-no}" = yes ] && [ "$1" = "$(cat "$ST_STATE/fx-secnew")" ] \
    && return 1
  return 0
}
KEYLIB

st_stub psql '
. "$ST_STATE/keylib.sh"
db=$ST_STATE/db
file=
cmd=
while [ $# -gt 0 ]; do
  case $1 in
    --version) echo "psql (PostgreSQL) 17.2"; exit 0 ;;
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
if [ -n "$cmd" ]; then echo 1; exit 0; fi
if [ -n "$file" ]; then
  case $file in infra/scripts/bootstrap.sql) ;; *) echo "unexpected file" >&2; exit 97 ;; esac
  if [ -z "$PUBLIC_PROJECT_ID" ] || [ -z "$BOOTSTRAP_STORAGE_URL" ] \
    || [ -z "$BOOTSTRAP_BEHIND_CLOUDFLARE" ] || [ -n "${BOOTSTRAP_ACCESS_CALLER_MAX:-}" ]; then
    echo "bootstrap: a variable is not set" >&2; exit 3
  fi
  case $SUPABASE_SECRET_KEY in
    sb_secret_?*) ;;
    *) echo "bootstrap: SUPABASE_SECRET_KEY is neither a secret key" >&2; exit 3 ;;
  esac
  if [ "${SC_BOOT_RC:-0}" -ne 0 ]; then
    echo "psql: error: connection to server failed: FATAL: too many clients" >&2
    exit "$SC_BOOT_RC"
  fi
  printf "%s" "$SUPABASE_SECRET_KEY" > "$db/row_secret_key"
  echo "bootstrap $(shasum -a 256 < "$db/row_secret_key" | cut -c1-8)" >> "$ST_STATE/boots"
  echo COMMIT
  exit 0
fi
dig() { shasum -a 256 < "$1" | cut -d" " -f1; }
sql=$(cat)
q=$(printf "%s\n" "$sql" | sed -n "s/^-- q:\([a-z-]*\).*/\1/p" | head -n 1)
printf "%s\n" "psql-q $q" >> "$ST_CALLS"
pgnet_add() {
  id=$(( $(tail -n 1 "$db/pgnet" | cut -d" " -f1) + 1 ))
  echo "$id $1 $2" >> "$db/pgnet"
}
case $q in
  row)
    case $(cat "$db/row_secret_key") in
      sb_secret_*) echo "s4_row_shape=sb_secret" ;;
      *) echo "s4_row_shape=other" ;;
    esac
    echo "d_digest=$(dig "$db/row_secret_key")"
    echo "d_url=$(cat "$db/url")"
    echo "d_behind=false" ;;
  poll-cleanup)
    if storage_ok "$(cat "$db/row_secret_key")"; then
      pgnet_add 400 "{\"statusCode\":\"404\",\"error\":\"not_found\"}"
    else
      pgnet_add 401 "{\"message\":\"Invalid API key\"}"
    fi
    echo
    tail -n 1 "$db/pgnet" | cut -d" " -f2 ;;
  candidate) cat "$db/candidate" ;;
  object)
    name=$(printf "%s\n" "$sql" | sed -n "s/.*name = .\(.*\).;$/\1/p")
    grep -cxF "$name" "$db/objects" ;;
  pgnet-max) tail -n 1 "$db/pgnet" | cut -d" " -f1 ;;
  delete)
    path=$(printf "%s\n" "$sql" \
      | sed -n "s/.*delete_storage_object(.public-assets., .\(.*\).);$/\1/p")
    if storage_ok "$(cat "$db/row_secret_key")"; then
      grep -vxF "$path" "$db/objects" > "$db/objects.new"
      mv "$db/objects.new" "$db/objects"
      pgnet_add 200 "{\"message\":\"Successfully deleted\"}"
    else
      pgnet_add 401 "{\"message\":\"Invalid API key\"}"
    fi
    echo ;;
  pgnet-wait)
    after=$(printf "%s\n" "$sql" | sed -n "s/.*where id > \([0-9]*\) .*/\1/p" | head -n 1)
    row=$(awk -v a="$after" "\$1 > a && \$2 == 200 { print; exit }" "$db/pgnet")
    [ -n "$row" ] || row=$(awk -v a="$after" "\$1 > a { print; exit }" "$db/pgnet")
    if [ -n "$row" ]; then
      echo "d_status=$(echo "$row" | cut -d" " -f2)"
      echo "d_content=$(echo "$row" | cut -d" " -f3-)"
    fi ;;
  *) echo "psql stub: unexpected query" >&2; exit 97 ;;
esac
exit 0'

st_stub curl '
. "$ST_STATE/keylib.sh"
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
fx() { cat "$ST_STATE/fx-$1"; }
reply() {
  if [ -n "$out" ]; then cat > "$out"; else cat > /dev/null; fi
  printf "%s" "$1"
}
apikey() { sed -n "s/^apikey: //p" "$hdr" 2> /dev/null | head -n 1; }
api=https://api.supabase.com/v1/projects/cofbsatfrdysyphajsky
case $url in
  https://staging.openvaa.org/api/health)
    printf "{\"status\":\"ok\",\"build\":\"%s\"}" "$SC_SERVED_BUILD" | reply 200 ;;
  https://staging.openvaa.org/)
    {
      printf "<!doctype html>\n<html lang=\"en\">\n<body>\n\t\t<script>\n"
      printf "\t\t\t\t__sveltekit_x = {\n"
      printf "\t\t\t\t\t\tenv: {\"PUBLIC_SUPABASE_URL\":\"%s\"," "$(fx url)"
      printf "\"PUBLIC_SUPABASE_PUBLISHABLE_KEY\":\"%s\"},\n" "$(cat "$ST_STATE/served-pub")"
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
      "GET api-keys?reveal=false")
        jq -R "split(\" \") | {id: .[0], type: .[1], name: .[2],
          api_key: (.[3][0:16] + \"...\"), prefix: .[3][0:12]}" "$ST_STATE/keys.txt" \
          | jq -s . | reply 200 ;;
      "GET api-keys?reveal=true")
        jq -R "split(\" \") | {id: .[0], type: .[1], name: .[2], api_key: .[3]}" \
          "$ST_STATE/keys.txt" | jq -s . | reply 200 ;;
      "POST api-keys?reveal=true")
        t=$(jq -r .type "$data")
        n=$(jq -r .name "$data")
        if [ "$t" = secret ] && [ "$(jq -c .secret_jwt_template "$data")" != "{\"role\":\"service_role\"}" ]; then
          printf "{\"message\":\"secret_jwt_template\"}" | reply 400; exit 0
        fi
        eval "rc=\${SC_CREATE_RC_$t:-}"
        if [ -n "$rc" ]; then
          printf "{\"message\":\"Failed to create API key\"}" | reply "$rc"; exit 0
        fi
        if listed_name "$t" "$n"; then
          printf "{\"message\":\"API key name already exists\"}" | reply 400; exit 0
        fi
        case $t in
          publishable) id=$SC_ID_PUBNEW; v=$(fx pubnew) ;;
          secret) id=$SC_ID_SECNEW; v=$(fx secnew) ;;
        esac
        echo "$id $t $n $v" >> "$ST_STATE/keys.txt"
        jq -n --arg id "$id" --arg t "$t" --arg n "$n" --arg v "$v" \
          "{id: \$id, type: \$t, name: \$n, api_key: \$v}" | reply 201 ;;
      "DELETE api-keys/"*"?was_compromised=false&reason=scheduled_rotation")
        id=${path#api-keys/}
        id=${id%%\?*}
        t=$(awk -v i="$id" "\$1 == i { print \$2 }" "$ST_STATE/keys.txt")
        [ -n "$t" ] || { printf "{\"message\":\"not found\"}" | reply 404; exit 0; }
        awk -v i="$id" "\$1 != i" "$ST_STATE/keys.txt" > "$ST_STATE/keys.new"
        mv "$ST_STATE/keys.new" "$ST_STATE/keys.txt"
        echo "$t" >> "$ST_STATE/deleted"
        printf "{}" | reply 200 ;;
      "GET secrets")
        jq -n "[\"PUBLIC_PROJECT_ID\", \"SITE_URL\", \"FUNCTIONS_SECRET_KEY_NAME\",
          \"FUNCTIONS_PUBLISHABLE_KEY_NAME\", \"SMTP_PASS\"] | map({name: ., value: \"x\"})" \
          | reply 200 ;;
      "GET analytics/endpoints/logs")
        [ "$get" = yes ] || { printf "{}" | reply 400; exit 0; }
        if [ "${SC_LOG_410:-no}" = yes ] && [ -s "$ST_STATE/applied" ]; then
          printf "{\"message\":\"The logs endpoint has been removed\"}" | reply 410
          exit 0
        fi
        jq -R "split(\"|\") | {timestamp: (.[0] | tonumber), event_message: .[1]}" \
          "$ST_STATE/fnlog" | jq -s "{result: ., error: null}" | reply 200 ;;
      *) printf "{\"message\":\"stub: unexpected\"}" | reply 404 ;;
    esac ;;
  "$(fx url)/rest/v1/nominations?select=id&project_id=eq.00000000-0000-0000-0000-000000000001&limit=1")
    k=$(apikey)
    if [ "$(mode "$hdr")" = 600 ] && listed_value publishable "$k" \
      && ! { [ "${SC_PUB_REFUSED_AFTER_DELETE:-no}" = yes ] \
        && grep -qx publishable "$ST_STATE/deleted" 2> /dev/null; }; then
      printf "[{\"id\":\"n1\"}]" | reply 206
    else
      printf "{\"message\":\"Invalid API key\"}" | reply 401
    fi ;;
  "$(fx url)/functions/v1/account-access")
    k=$(apikey)
    op=$(jq -r "select(.project_id == \"$SC_PID\") | .operation // empty" "$data" \
      2> /dev/null)
    if [ "$method" != POST ] || [ "$(mode "$hdr")" != 600 ]; then
      printf "{\"error\":\"bad-request\"}" | reply 400; exit 0
    fi
    case $op in
      check-code | confirm-address) ;;
      *) printf "{\"error\":\"bad-request\"}" | reply 400; exit 0 ;;
    esac
    listed_value publishable "$k" \
      || { printf "{\"message\":\"Invalid API key\"}" | reply 401; exit 0; }
    echo "account-access $op" >> "$ST_STATE/fn-ops"
    logl() {
      grep -qF "|$1" "$ST_STATE/fnlog" 2> /dev/null \
        || printf "%s|%s\n" "$(date -u +%s)000000" "$1" >> "$ST_STATE/fnlog"
    }
    # As the function: confirm-address reads the caller with the
    # publishable key and refuses a token that is no session; check-code
    # reads the secret key alone. Each logs only the kind it reads.
    if [ "$op" = confirm-address ]; then
      pn=$(cat "$ST_STATE/fn-pub-name")
      [ "${SC_LOG_STALE_PUB:-no}" = yes ] && pn=default
      if listed_name publishable "$pn"; then
        logl "[api-keys] the publishable key is read from SUPABASE_PUBLISHABLE_KEYS entry $pn"
      else
        logl "[api-keys] the publishable key is read from SUPABASE_ANON_KEY"
      fi
      printf "{\"error\":\"unauthenticated\"}" | reply 401; exit 0
    fi
    sn=$(cat "$ST_STATE/fn-sec-name")
    if listed_name secret "$sn"; then
      logl "[api-keys] the secret key is read from SUPABASE_SECRET_KEYS entry $sn"
      printf "{\"status\":\"unknown\"}" | reply 200
    else
      logl "[api-keys] the secret key is read from SUPABASE_SERVICE_ROLE_KEY"
      printf "{\"error\":\"internal\"}" | reply 500
    fi ;;
  "$(fx url)"/storage/v1/object/public-assets/*)
    path=${url#*/public-assets/}
    k=$(apikey)
    if [ "$(mode "$hdr")" != 600 ] || ! storage_ok "$k"; then
      printf "{\"message\":\"Invalid API key\"}" | reply 401; exit 0
    fi
    if [ "$method" = POST ]; then
      echo "$path" >> "$ST_STATE/db/objects"
      printf "{\"Key\":\"public-assets/%s\"}" "$path" | reply 200
    elif [ "$method" = DELETE ]; then
      grep -vxF "$path" "$ST_STATE/db/objects" > "$ST_STATE/db/objects.new"
      mv "$ST_STATE/db/objects.new" "$ST_STATE/db/objects"
      printf "[]" | reply 200
    fi ;;
  *) echo "curl stub: unexpected URL" >&2; printf "000"; exit 6 ;;
esac'

st_stub gh '
case "$1 $2" in
  "auth status") exit 0 ;;
  "variable get")
    [ "$*" = "variable get SUPABASE_POOLER_HOST --env staging" ] || exit 97
    cat "$ST_STATE/fx-host"; echo ;;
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
    if [ "$SUPABASE_PUBLISHABLE_KEY" = "$(cat "$ST_STATE/fx-pubnew")" ] \
      && [ "$SUPABASE_ACCESS_TOKEN" = "$(cat "$ST_STATE/fx-token")" ] \
      && [ -z "${SUPABASE_SECRET_KEY:-}" ]; then
      echo ok >> "$ST_STATE/probe-env"
    else
      echo bad >> "$ST_STATE/probe-env"
    fi
    echo "PASS api.max-rows"
    echo "PASS auth.site-url"
    echo "NOTE key-model: issued legacy/anon, legacy/service_role, $(awk "{ print \$2 \"/\" \$3 }" \
      "$ST_STATE/keys.txt" | sort | paste -s -d, - | sed "s/,/, /g"); legacy keys disabled"
    exit 0 ;;
  *) echo "node stub: unexpected call" >&2; exit 97 ;;
esac'
st_stub caffeinate 'exit 0'
st_stub uuidgen 'echo 0F1E2D3C-4B5A-4978-8695-A4B3C2D1E0F9'
st_stub sleep '[ "$1" = 1 ] && /bin/sleep 0.05; exit 0'
st_stub pbcopy 'cat > "$ST_STATE/clipboard"'
st_require terraform aws psql curl gh node caffeinate uuidgen sleep pbcopy

# ---- the fixture root, a Git repository -------------------------------------

FIX=$ST_SCRATCH/root
export SITTING_ROOT=$FIX
mkdir -p "$FIX/infra/envs/staging/supabase" "$FIX/infra/envs/staging/aws" \
  "$FIX/infra/envs/staging/dns-mail" "$FIX/infra/modules/supabase" \
  "$FIX/infra/certs" "$FIX/infra/scripts"
SBV=$FIX/infra/envs/staging/supabase/terraform.tfvars
write_sb_vars() {
  {
    echo '# the fixture'
    echo 'public_origin            = "https://staging.openvaa.org"'
    echo 'project_ref     = "cofbsatfrdysyphajsky"'
    echo 'public_project_id = "00000000-0000-0000-0000-000000000001"'
    echo 'legacy_api_keys_enabled = false'
    [ $# -gt 0 ] && echo "functions_publishable_key_name = \"$1\""
    [ $# -gt 1 ] && echo "functions_secret_key_name      = \"$2\""
  } > "$SBV"
}
{
  echo 'aws_account_id = "471112560111"'
  echo 'aws_region     = "eu-north-1"'
  echo 'environment    = "staging"'
  echo 'name_prefix        = "openvaa"'
  echo 'parameter_path     = "/openvaa/staging/frontend"'
} > "$FIX/infra/envs/staging/aws/terraform.tfvars"
echo 'fixture root certificate' > "$FIX/infra/certs/supabase-root-2021-ca.crt"
echo '-- placeholder' > "$FIX/infra/scripts/bootstrap.sql"
echo '// placeholder' > "$FIX/infra/scripts/probe-hosted.mjs"
echo '# placeholder' > "$FIX/infra/modules/supabase/main.tf"
echo 'tmp/' > "$FIX/.gitignore"
fgit() {
  PATH=$ST_REAL_PATH git -C "$FIX" -c user.name=fixture -c user.email=f@example.invalid \
    -c core.hooksPath=/dev/null -c commit.gpgsign=false "$@" > /dev/null
}
write_sb_vars
fgit init -q -b main
fgit add -A
fgit commit -q -m 'the root without key names'
BASE=$(PATH=$ST_REAL_PATH git -C "$FIX" rev-parse HEAD)
write_sb_vars "$NP" "$NS"
fgit commit -q -am 'the rotation names'

# fresh: staging before the sitting: one publishable and one secret key, both
# named default; the frontend serving the old publishable key; the row
# holding the old secret key; the functions reading entry default.
fresh() {
  rm -rf "$DB"
  mkdir -p "$DB"
  printf '%s' "$URL" > "$DB/url"
  printf '%s' "$FX_SECOLD" > "$DB/row_secret_key"
  echo 5a0c1f2e-3d4b-4c6a-8e9f-0a1b2c3d4e5f > "$DB/candidate"
  : > "$DB/objects"
  echo "41 200 {}" > "$DB/pgnet"
  {
    echo "$ID_PUBOLD publishable default $FX_PUBOLD"
    echo "$ID_SECOLD secret default $FX_SECOLD"
  } > "$ST_STATE/keys.txt"
  printf '%s' "$FX_PUBOLD" > "$ST_STATE/served-pub"
  printf '%s' "$FX_PUBOLD" > "$ST_STATE/param-pub"
  printf default > "$ST_STATE/fn-pub-name"
  printf default > "$ST_STATE/fn-sec-name"
  : > "$ST_STATE/fnlog"
  rm -rf "$FIX/tmp"
  rm -f "$ST_STATE/tf-env" "$ST_STATE/tf-bad" "$ST_STATE/applied" \
    "$ST_STATE/deleted" "$ST_STATE/boots" "$ST_STATE/probe-env" \
    "$ST_STATE/killed" "$ST_STATE/clipboard" "$ST_STATE/fn-ops"
}

PUBDEL="^curl .* -X DELETE .*/api-keys/$ID_PUBOLD[?]was_compromised=false&reason=scheduled_rotation\$"
SECDEL="^curl .* -X DELETE .*/api-keys/$ID_SECOLD[?]was_compromised=false&reason=scheduled_rotation\$"
APPLY='^terraform -chdir=infra/envs/staging/supabase apply'
count() { grep -cE -- "$1" "$ST_CALLS"; }
state_is() { test "$(cat "$ST_STATE/$1" 2> /dev/null)" = "$2"; }
applied_is() { test "$(cat "$ST_STATE/applied" 2> /dev/null | tr '\n' '|')" = "$1"; }
listed() { grep -q " $1 $2 " "$ST_STATE/keys.txt"; }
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

# poller_stopped: the call log does not grow after the sitting has exited.
poller_stopped() {
  local a b
  a=$(grep -c . "$ST_CALLS")
  /bin/sleep 0.4
  b=$(grep -c . "$ST_CALLS")
  test "$a" = "$b"
}

# general: the library's checks, the Terraform environment, no forbidden
# Terraform flag, no key on any stub's command line, and the poller gone.
general() {
  if grep -q '^terraform ' "$ST_CALLS"; then
    st_check "GODEBUG=asyncpreemptoff=1 in every Terraform call" godebug_every_call
  fi
  st_check "no Terraform call with a forbidden flag, a lock change or no variables" \
    test ! -s "$ST_STATE/tf-bad"
  st_assert_not_called '-auto-approve|-target'
  st_check "the poller has stopped" poller_stopped
  st_general $SECRETS
}

st_attempt 190.1-05-selftest
A=$ST_ATTEMPT_ID
run() {
  st_run "$1" "$SITTING" --attempt "$A" --deploy-commit "$DEPLOY" \
    --publishable-name "$NP" --secret-name "$NS" "${@:2}"
}
SF=$ST_SCRATCH/secrets.env
secrets_file() {
  {
    printf 'SUPABASE_ACCESS_TOKEN=%s\n' "$FX_TOKEN"
    printf 'SUPABASE_DB_PASSWORD=%s\n' "$FX_DBPASS"
    printf 'SUPABASE_PUBLISHABLE_KEY=%s\n' "$FX_PUBOLD"
    printf 'SUPABASE_SECRET_KEY=%s\n' "$FX_SECOLD"
    printf 'OTHER_SETTING=kept-as-it-is\n'
  } > "$SF"
  chmod 600 "$SF"
}

# ---- 1: the happy path ------------------------------------------------------

st_scenario 'happy path'
fresh
secrets_file
st_tty
run happy --secrets-file "$SF"
st_assert_status 0
for l in s0_terraform=v1.17.2 s0_godebug=asyncpreemptoff=1 s0_psql_major=17 \
  s0_node=v24 s0_caffeinate=yes s0_unattended=yes s1_new_names_valid=yes \
  "s1_new_publishable_name=$NP" "s1_new_secret_name=$NS" \
  s1_tfvars_publishable_name=yes s1_tfvars_secret_name=yes \
  s1_inuse_publishable_name=default s1_inuse_secret_name=default \
  s1_new_names_differ=yes s1_tree_clean=yes s2_secrets_read=2 s2_token_shape=ok \
  s3_conn_exit=0 s3_account_ok=yes s3_smtp_read=yes s3_identity_values_read=yes \
  s3_init_exit=0 s4_health_status=200 s4_served_build_ok=yes \
  s4_served_shape=publishable s4_deploy_runs_active=0 s4_destroy_runs_active=0 \
  s4_keys_status=200 s4_publishable_count=1 s4_secret_count=1 \
  s4_new_publishable_listed=no s4_new_secret_listed=no \
  s4_fn_publishable_name_set=yes s4_fn_secret_name_set=yes \
  s4_row_shape=sb_secret s4_row_is=old s4_served_is=old \
  s4_old_publishable_name=default s4_old_secret_name=default \
  "s4_old_publishable_id=$ID_PUBOLD" "s4_old_secret_id=$ID_SECOLD" \
  s4_old_names_tracked=yes s4_log_entry_seen=yes s4_log_legacy=0 \
  s4_access_status=200 s4_poller_started=yes \
  pk1_confirmed=yes pk1_create_status=201 pk1_listed=yes pk1_new_shape=publishable \
  pk2_confirmed=yes pk2_put_exit=0 pk2_update_exit=0 pk2_stable_exit=0 \
  pk2_served_is=new pk3_new_listed=yes pk3_plan_exit=2 pk3_changed_resources=1 \
  "pk3_changed_address=$FS" pk3_actions=update \
  pk3_changed_secret_names=FUNCTIONS_PUBLISHABLE_KEY_NAME \
  "pk3_after_publishable_name=$NP" pk3_after_secret_name=default \
  pk3_confirmed=yes pk3_apply_exit=0 pk3_plan_after_exit=0 \
  pk4_log_entry_seen=yes pk4_log_legacy=0 pk4_log_source=api pk4_access_5xx=0 \
  pk4_voter_status=206 pk4_passed=yes pk5_gate_passed=yes pk5_old_listed=yes \
  pk5_confirmed=yes pk5_delete_status=200 pk5_old_listed_after=no \
  pk6_rounds=60 pk6_voter_failed=0 pk6_access_5xx=0 \
  sk1_confirmed=yes sk1_create_status=201 sk1_listed=yes sk1_new_shape=secret \
  sk2_confirmed=yes sk2_bootstrap_exit=0 sk2_row_exit=0 sk2_row_is=new \
  sk3_new_listed=yes sk3_plan_exit=2 sk3_changed_resources=1 \
  "sk3_changed_address=$FS" sk3_actions=update \
  sk3_changed_secret_names=FUNCTIONS_SECRET_KEY_NAME \
  "sk3_after_publishable_name=$NP" "sk3_after_secret_name=$NS" \
  sk3_confirmed=yes sk3_apply_exit=0 sk3_plan_after_exit=0 \
  sk4_log_entry_seen=yes sk4_log_legacy=0 sk4_log_source=api sk4_access_5xx=0 \
  sk4_confirmed=yes sk4_upload_status=200 sk4_object_rows_before=1 \
  sk4_delete_call_exit=0 sk4_delete_status=200 sk4_object_gone=yes \
  sk4_round_trip=ok sk4_passed=yes sk5_gate_passed=yes sk5_old_listed=yes \
  sk5_confirmed=yes sk5_delete_status=200 sk5_old_listed_after=no \
  sk6_rounds=60 sk6_access_5xx=0 sk6_cleanup=400 \
  c1_probe_exit=0 c1_probe_failed=0 \
  "c1_key_model_issued=legacy/anon, legacy/service_role, publishable/$NP, secret/$NS" \
  "c1_key_model_named=publishable/$NP, secret/$NS" c1_legacy_state=disabled \
  s4_confirm_status=401 pk4_confirm_status=401 sk4_confirm_status=401 \
  c2_log_entry_seen=yes c2_log_legacy=0 log_source=api \
  "log_line=[api-keys] the publishable key is read from SUPABASE_PUBLISHABLE_KEYS entry $NP" \
  "log_line=[api-keys] the secret key is read from SUPABASE_SECRET_KEYS entry $NS" \
  c3_keys_status=200 c3_old_publishable_listed=no c3_old_secret_listed=no \
  c3_confirmed=yes c3_backup_exit=0 c3_backup_mode=600 \
  c3_backup_ignored=outside-the-tree c3_write_exit=0 \
  c3_file_publishable_new=yes c3_file_privileged_new=yes c3_mode_kept=yes \
  temp_removed=yes; do
  st_assert_line "$l"
done
for l in window_publishable window_privileged poll_samples poll_max_gap_s \
  poll_5xx pk6_window_publishable sk6_window_privileged recovery_publishable \
  recovery_privileged; do
  st_check "the reply holds $l=" reply_matches "^answer_$l="
done
st_check "the poll took samples" reply_matches '^answer_poll_samples=[1-9]'
st_assert_no_line stopped_at=
st_check "one publishable DELETE" test "$(count "$PUBDEL")" = 1
st_check "one secret DELETE" test "$(count "$SECDEL")" = 1
st_check "the publishable kind was read through confirm-address calls" \
  grep -qx 'account-access confirm-address' "$ST_STATE/fn-ops"
st_check "the old publishable key is gone, the new one listed" \
  eval '! listed publishable default && listed publishable '"$NP"
st_check "the old secret key is gone, the new one listed" \
  eval '! listed secret default && listed secret '"$NS"
st_check "the row holds the new secret key" state_is db/row_secret_key "$FX_SECNEW"
st_check "one bootstrap run" test "$(grep -c . "$ST_STATE/boots")" = 1
st_check "no test object is left" test ! -s "$DB/objects"
st_check "the probe had the new publishable key and no secret key" \
  test "$(sort -u "$ST_STATE/probe-env")" = ok
st_check "the secrets file holds the new keys and the other lines" \
  eval 'grep -qxF "SUPABASE_PUBLISHABLE_KEY=$FX_PUBNEW" "$SF" \
    && grep -qxF "SUPABASE_SECRET_KEY=$FX_SECNEW" "$SF" \
    && grep -qxF "SUPABASE_ACCESS_TOKEN=$FX_TOKEN" "$SF" \
    && grep -qx "OTHER_SETTING=kept-as-it-is" "$SF" \
    && test "$(grep -c . "$SF")" = 5'
st_check "the secrets file kept mode 600" test "$(stat -f %Lp "$SF")" = 600
st_check "one backup beside it, mode 600, holding the old keys" \
  eval 'B=$(ls "$SF".bak-*) && test "$(stat -f %Lp "$B")" = 600 \
    && grep -qxF "SUPABASE_SECRET_KEY=$FX_SECOLD" "$B"'
st_check "the reply holds no backup path or file content" \
  eval '! grep -q "OTHER_SETTING" "$ST_REPLY"'
rm -f "$SF".bak-*
st_check "the parameter and the served page hold the new key" \
  eval 'state_is param-pub "$FX_PUBNEW" && state_is served-pub "$FX_PUBNEW"'
st_check "two applies: the publishable name, then the secret name" \
  applied_is "$NP default|$NP $NS|"
st_check "the functions read the new entries" \
  eval 'state_is fn-pub-name "$NP" && state_is fn-sec-name "$NS"'
st_assert_called '^aws ssm put-parameter --name /openvaa/staging/frontend/PUBLIC_SUPABASE_PUBLISHABLE_KEY --type SecureString --value file:///dev/stdin --overwrite$'
st_assert_called '^aws ecs update-service --cluster openvaa-staging --service openvaa-staging-frontend --force-new-deployment'
st_assert_called '^terraform -chdir=infra/envs/staging/supabase plan .*-var functions_secret_key_name=default -out='
st_assert_called '^terraform -chdir=infra/envs/staging/supabase plan -input=false -no-color -lock-timeout=60s -detailed-exitcode -out=.*/sk3[.]tfplan$'
st_assert_called '^psql -X -w -f infra/scripts/bootstrap.sql$'
st_assert_called '^caffeinate -i -w [0-9]+$'
st_assert_out 'An old key has been deleted'
general

# ---- 2: the P4 log check fails ------------------------------------------------

st_scenario 'P4 log check fails'
fresh
secrets_file
st_tty
SC_LOG_STALE_PUB=yes run p4fail --secrets-file "$SF"
st_assert_status 1
st_assert_line pk3_apply_exit=0
st_assert_line pk4_log_entry_seen=no
st_assert_line pk4_log_tries=24
st_assert_line pk4r_plan_exit=2
st_assert_line pk4r_changed_secret_names=FUNCTIONS_PUBLISHABLE_KEY_NAME
st_assert_line pk4r_apply_exit=0
st_assert_line pk4r_log_entry_seen=yes
st_assert_line pk4_restored=yes
st_assert_line stopped_at=P4
st_assert_no_line pk4_passed=
st_assert_no_line recovery_publishable=
st_assert_not_called 'api-keys/[0-9a-f-]+[?]was_compromised'
st_assert_not_called "$PUBDEL"
st_check "the new name was applied, then the old one again" \
  applied_is "$NP default|default default|"
st_check "the functions read entry default again" state_is fn-pub-name default
st_check "the old publishable key is still listed" listed publishable default
st_assert_not_out 'An old key has been deleted'
general

# ---- 3: the S4 storage round trip refused -----------------------------------

st_scenario 'S4 storage round trip refused'
fresh
secrets_file
st_tty
SC_STORAGE_REFUSE_NEW=yes run s4fail --secrets-file "$SF"
st_assert_status 1
for l in pk5_delete_status=200 sk2_row_is=new sk3_apply_exit=0 \
  sk4_log_entry_seen=yes sk4_upload_status=401 sk4_round_trip=failed \
  sk4r_plan_exit=2 sk4r_changed_secret_names=FUNCTIONS_SECRET_KEY_NAME \
  "sk4r_after_secret_name=default" sk4r_apply_exit=0 sk4r_bootstrap_exit=0 \
  sk4r_row_is=old sk4r_log_entry_seen=yes sk4_restored=yes stopped_at=S4; do
  st_assert_line "$l"
done
st_assert_no_line sk4_passed=
st_assert_no_line recovery_privileged=
st_assert_line 'recovery_publishable=create a publishable key under a new name, set functions_publishable_key_name to it, plan and apply the Supabase root, put the key into the parameter and start new tasks'
st_check "the reply records a refusal window for the secret kind" \
  reply_matches '^answer_window_privileged=[0-9]{8}T[0-9]{6}Z[.][.][0-9]{8}T[0-9]{6}Z samples [1-9]'
st_check "one publishable DELETE and no secret DELETE" \
  test "$(count "$PUBDEL"):$(count "$SECDEL")" = 1:0
st_check "the names applied: new publishable, new secret, old secret again" \
  applied_is "$NP default|$NP $NS|$NP default|"
st_check "the functions read entry default for the secret kind again" \
  state_is fn-sec-name default
st_check "the row holds the old secret key again" state_is db/row_secret_key "$FX_SECOLD"
st_check "the old secret key is still listed" listed secret default
st_check "the secrets file is unchanged" \
  grep -qxF "SUPABASE_SECRET_KEY=$FX_SECOLD" "$SF"
general

# ---- 4: a resume from S1 after a completed P5 --------------------------------

st_scenario 'resume from S1'
fresh
secrets_file
st_tty
SC_CREATE_RC_secret=500 run resume1 --secrets-file "$SF"
st_assert_status 1
st_assert_line pk5_delete_status=200
st_assert_line sk1_create_status=500
st_assert_line stopped_at=S1
st_check "the first run deleted the old publishable key once" \
  test "$(count "$PUBDEL")" = 1
FIRST_REPLY=$ST_REPLY
run resume2 --secrets-file "$SF" --from S1
st_assert_status 0
for l in s0_resumed_from=S1 s4_prior_reply=yes s4_prior_names_match=yes \
  s4_prior_pk4_passed=yes s4_unknown_count=0 s4_old_publishable_listed=no \
  s4_new_publishable_listed=yes s4_old_secret_listed=yes s4_new_secret_listed=no \
  s4_old_publishable_name=default "s4_old_publishable_id=$ID_PUBOLD" \
  s4_served_is=new s4_row_is=old sk1_create_status=201 sk4_passed=yes \
  sk5_delete_status=200 c3_file_privileged_new=yes; do
  st_assert_line "$l"
done
st_assert_no_line pk5_
st_assert_no_line stopped_at=
st_check "the publishable DELETE was called exactly once across both runs" \
  test "$(count "$PUBDEL")" = 1
st_check "the secret DELETE was called once" test "$(count "$SECDEL")" = 1
st_check "the two replies are separate files" test "$FIRST_REPLY" != "$ST_REPLY"
st_check "the resumed run printed the recovery" \
  grep -q 'An old key has been deleted' "$ST_OUT"
rm -f "$SF".bak-*
general

# ---- 5: the whole sitting typed at the terminal ------------------------------

st_scenario 'interactive happy path'
fresh
st_tty "$FX_TOKEN" "$FX_DBPASS" y y y y y y y y y
run interactive
st_assert_status 0
for l in s0_unattended=no s2_secrets_read=2 pk1_confirmed=yes pk5_confirmed=yes \
  sk4_confirmed=yes sk5_confirmed=yes c3_secrets_file=not-used; do
  st_assert_line "$l"
done
st_assert_no_line stopped_at=
st_assert_not_out 'y (unattended)'
st_check "one DELETE of each kind" \
  test "$(count "$PUBDEL"):$(count "$SECDEL")" = 1:1
general

# ---- 6: the log route answers 410 --------------------------------------------

NOTE='dashboard read 2026-12-01, the lines name the new entry'
st_scenario 'log route answers 410'
fresh
secrets_file
st_tty
SC_LOG_410=yes run log410a --secrets-file "$SF"
st_assert_status 1
for l in s4_log_status=200 pk3_apply_exit=0 pk4_log_status=410 pk4_voter_status=206 \
  pk4_access_5xx=0 needs=dashboard-log-read stopped_at=P4; do
  st_assert_line "$l"
done
st_check "the reply names the route's refusal" \
  reply_matches '^answer_pk4_log_line=.*(removed|gone)'
st_assert_no_line pk4_restored=
st_assert_no_line pk4_passed=
st_check "no DELETE and one apply: the new name stays in place" \
  test "$(count 'api-keys/[0-9a-f-]+[?]was_compromised'):$(grep -c . "$ST_STATE/applied")" = 0:1
st_check "the functions are on the new publishable name" state_is fn-pub-name "$NP"
st_check "the old publishable key is still listed" listed publishable default
st_assert_out 'resume with --from P4'
general
SC_LOG_410=yes run log410b --secrets-file "$SF" --from P4 --log-read-by-hand "$NOTE"
st_assert_status 1
for l in s0_resumed_from=P4 pk4_log_source=dashboard-by-hand "pk4_log_note=$NOTE" \
  pk4_passed=yes pk5_delete_status=200 sk4_round_trip=ok sk4_log_status=410 \
  needs=dashboard-log-read stopped_at=S4; do
  st_assert_line "$l"
done
st_assert_no_line sk5_
SC_LOG_410=yes run log410c --secrets-file "$SF" --from S4 --log-read-by-hand "$NOTE"
st_assert_status 1
for l in s0_resumed_from=S4 sk4_log_source=dashboard-by-hand sk4_passed=yes \
  sk5_delete_status=200 c1_probe_exit=0 c2_log_status=410 \
  needs=dashboard-log-read stopped_at=C2; do
  st_assert_line "$l"
done
SC_LOG_410=yes run log410d --secrets-file "$SF" --from C2 --log-read-by-hand "$NOTE"
st_assert_status 0
st_assert_line "log_source=dashboard-by-hand note=$NOTE"
st_assert_line c3_file_publishable_new=yes
st_assert_no_line stopped_at=
st_check "one DELETE of each kind over the four runs" \
  test "$(count "$PUBDEL"):$(count "$SECDEL")" = 1:1
rm -f "$SF".bak-*
general

# ---- 7: the plan gate sees a second change ------------------------------------

st_scenario 'plan gate sees a second change'
fresh
secrets_file
st_tty
SC_PLAN_EXTRA=yes run extra --secrets-file "$SF"
st_assert_status 1
st_assert_line pk3_plan_exit=2
st_assert_line pk3_changed_resources=2
st_assert_line "pk3_changed_address=$FS module.supabase.supabase_settings.this"
st_assert_line stopped_at=P3
st_assert_no_line pk3_confirmed=
st_assert_not_called "$APPLY"
st_assert_not_called 'api-keys/[0-9a-f-]+[?]was_compromised'
st_check "the functions are still on entry default" \
  eval 'state_is fn-pub-name default && state_is fn-sec-name default'
st_assert_not_out "$FX_MARK"
general

# ---- 8: the names in terraform.tfvars are the names in use ---------------------

st_scenario 'names in tfvars equal the old names'
fresh
secrets_file
st_tty
fgit checkout -q -b same-names "$BASE"
write_sb_vars default default
fgit commit -q -am 'the names in use, written out'
st_run same "$SITTING" --attempt "$A" --deploy-commit "$DEPLOY" \
  --publishable-name default --secret-name default --secrets-file "$SF"
fgit checkout -q main
st_assert_status 1
st_assert_line s1_tfvars_publishable_name=yes
st_assert_line s1_inuse_publishable_name=default
st_assert_line s1_new_names_differ=no
st_assert_line stopped_at=1
st_assert_not_called '^curl '
st_assert_not_called '^terraform -chdir'
st_assert_not_called '^psql -X'
general

# ---- 9: a new name already exists before P1 on a fresh run --------------------

st_scenario 'a new name already exists before P1'
fresh
echo "$ID_PUBNEW publishable $NP $FX_PUBNEW" >> "$ST_STATE/keys.txt"
secrets_file
st_tty
run exists --secrets-file "$SF"
st_assert_status 1
st_assert_line s4_new_publishable_listed=yes
st_assert_line s4_publishable_count=2
st_assert_line stopped_at=4
st_assert_no_line s4_poller_started=
st_assert_not_called '^curl .* -X POST .*api-keys'
st_assert_not_called '^aws ssm put-parameter'
st_assert_not_called "$APPLY"
general

# ---- 10: the check after the publishable delete fails ---------------------------

st_scenario 'post-delete check fails'
fresh
secrets_file
st_tty
SC_PUB_REFUSED_AFTER_DELETE=yes run postdelete --secrets-file "$SF"
st_assert_status 1
st_assert_line pk5_delete_status=200
st_assert_line pk6_voter_failed=60
st_assert_line stopped_at=P6
st_assert_line 'recovery_publishable=create a publishable key under a new name, set functions_publishable_key_name to it, plan and apply the Supabase root, put the key into the parameter and start new tasks'
st_check "the reply records the publishable refusal window" \
  reply_matches '^answer_window_publishable=[0-9]{8}T[0-9]{6}Z[.][.][0-9]{8}T[0-9]{6}Z samples [1-9]'
st_check "the step's own window line holds the refusal too" \
  reply_matches '^answer_pk6_window_publishable=[0-9]{8}T'
st_assert_out 'An old key has been deleted'
st_check "no secret key was created" eval '! listed secret '"$NS"
st_check "no secret DELETE" test "$(count "$SECDEL")" = 0
general

# ---- 11 and 12: secrets files that are refused ----------------------------------

st_scenario 'secrets file mode 644'
fresh
secrets_file
chmod 644 "$SF"
st_tty
run mode644 --secrets-file "$SF"
st_assert_status 2
st_assert_out 'mode 600'
st_check "nothing ran" test ! -s "$ST_CALLS"
st_check "no reply was saved" test ! -d "$FIX/tmp"
st_assert_scratch_gone
st_assert_no_secret $SECRETS

st_scenario 'secrets file inside the tree not ignored'
fresh
secrets_file
mv "$SF" "$FIX/secrets.env"
st_tty
run intree --secrets-file "$FIX/secrets.env"
st_assert_status 2
st_assert_out 'inside the tree and not ignored'
st_check "nothing ran" test ! -s "$ST_CALLS"
st_check "no reply was saved" test ! -d "$FIX/tmp"
st_assert_scratch_gone
st_assert_no_secret $SECRETS
mv "$FIX/secrets.env" "$SF"

# ---- 13: an interrupt inside a helper whose output goes to a log ---------------

st_scenario 'interrupt in a redirected helper'
fresh
secrets_file
st_tty
SC_KILL_AT=plan run interrupt --secrets-file "$SF"
st_assert_status 130
st_check "the interrupt arrived inside the plan, whose output goes to a log" \
  test -e "$ST_STATE/killed"
st_assert_out 'Interrupted.'
st_assert_line pk2_served_is=new
st_assert_line stopped_at=P3
st_assert_line s4_poller_started=yes
st_check "the reply was printed on the terminal, not into the plan's log" \
  grep -q '^---- the reply ----$' "$ST_OUT"
st_assert_not_called "$APPLY"
st_assert_not_called 'api-keys/[0-9a-f-]+[?]was_compromised'
general

st_end
