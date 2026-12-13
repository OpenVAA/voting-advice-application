#!/usr/bin/env bash
# Self-test of 190.1.1-16-restore-drill-sitting.sh. Run it as
#   /bin/bash <path to this file>
# It runs the sitting under the system's bash 3.2 against a fixture
# repository root, a real Git repository holding the files the sitting reads
# (the staging and scratch tfvars, the AWS root's tfvars, config.toml, the
# migrations and their manifest, the functions, and a push-migrations.sh that
# only records its call), with stubs for terraform (the dns-mail outputs, the
# scratch root's init, plan, plan JSON, apply and state), aws, psql (the
# connection, the bootstrap, the history, the storage_config row, the
# baseline, the object rows, the copy's facts and the object list), curl (the
# Management API's organisations, projects, project create, read and delete,
# pooler config, functions, keys and backups; the REST reads and the
# candidate delete; Storage's buckets and objects; the local frontend), the
# Supabase CLI (link and functions deploy), yarn (the seed and the frontend
# build), node (the probe and the frontend server), docker, gh, script,
# caffeinate, sleep and pbcopy. git, jq, openssl, shasum, nohup, ps and the
# text tools run for real. No AWS, GitHub, Supabase or Terraform call leaves
# this script, and the fixture keys, values and hosts are built here at run
# time. The library is phase 189.1.2's, sourced from its evidence directory.
#
# The stubs keep each drill project's state under $ST_STATE/p-<ref>: the
# candidate's row, the Storage rows and files, the buckets, the bootstrap's
# rows and the storage_config row. The self-test makes the two dashboard
# restores itself, between the drill's stop and its resume: the throwaway
# gets the backup's rows back (the deleted candidate and its object's row,
# not its file; no row of the object uploaded after the backup), and the
# restored project gets the backup's rows and no file and no bucket.

HERE=$(cd "$(dirname "$0")" && pwd)
SITTING=${SELFTEST_SITTING:-$HERE/190.1.1-16-restore-drill-sitting.sh}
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
FX_NPUB="${SB}_publishable_fixtureCopy4Public5Value6"
FX_NSEC="${SB}_secret_fixtureCopy7Privileged8Value9"
FX_SMTPUSER="fixture-smtp-User1Value2"
FX_SMTPPASS="fixture-smtp-Pass3Value4"
FX_HOST="aws-1-eu-north-1.$POOL.supabase.com"
SECRETS="$FX_TOKEN $FX_PUB $FX_SEC $FX_NPUB $FX_NSEC $FX_SMTPUSER $FX_SMTPPASS $FX_HOST"
STAGING=stagingfixturerefabc
ORGF=fixtureorgslugabcdef
NEWREF=drillfixturerefabcde
HANDREF=handmadefixturerefab
RESTREF=restoredfixturerefab
FOREIGN=foreignfixturerefabc
PID=00000000-0000-0000-0000-000000000001
ACCOUNT=111122223333
CAND=11111111-1111-4111-8111-111111111111
OBJ_CAND=$PID/candidates/$CAND/33333333-3333-4333-8333-333333333333.jpg
OBJ_OTHER=$PID/candidates/44444444-4444-4444-8444-444444444444/55555555-5555-4555-8555-555555555555.jpg
for v in token:FX_TOKEN pub:FX_PUB sec:FX_SEC npub:FX_NPUB nsec:FX_NSEC \
  smtpuser:FX_SMTPUSER smtppass:FX_SMTPPASS host:FX_HOST; do
  eval "printf '%s' \"\$${v#*:}\" > \"\$ST_STATE/fx-${v%%:*}\""
done
export SC_STAGING=$STAGING SC_ORG=$ORGF SC_NEWREF=$NEWREF SC_HANDREF=$HANDREF
export SC_RESTREF=$RESTREF SC_FOREIGN=$FOREIGN SC_CAND=$CAND SC_OBJ_CAND=$OBJ_CAND
export SC_OBJ_OTHER=$OBJ_OTHER SC_PID=$PID SC_ACCOUNT=$ACCOUNT
export SITTING_POLL_LIMIT=2

# Shared by the stubs: the fixture values, the drill file's values, a drill
# project's state directory and keys, and the record of a stub's complaint.
cat > "$ST_STATE/lib.sh" <<'STLIB'
fx() { cat "$ST_STATE/fx-$1"; }
bad() { printf '%s\n' "$*" >> "$ST_STATE/bad"; }
drill() {
  sed -n "s/^$1=//p" "$HOME/.config/openvaa/restore-drill/drill.env" 2> /dev/null \
    | tail -n 1
}
# ref_now: the project the scratch root names now.
ref_now() {
  if [ "$(drill DRILL_ROOT_ON)" = new ]; then drill DRILL_NEW_REF; else drill DRILL_REF; fi
}
pdir() { printf '%s' "$ST_STATE/p-$1"; }
# enc BUCKET NAME: the file name of an object's row or file.
enc() { printf '%s@%s' "$1" "$2" | tr '/' '%'; }
pub_of() { if [ "$1" = "$SC_RESTREF" ]; then fx npub; else fx pub; fi; }
sec_of() { if [ "$1" = "$SC_RESTREF" ]; then fx nsec; else fx sec; fi; }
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
st=$ST_STATE/tf-state
P=module.supabase.supabase_project.this
SA=module.supabase.supabase_settings.this
EF=module.supabase.supabase_edge_function_secrets.this
case $sub in
  state)
    case $1 in
      list) cut -d " " -f 1 "$st" 2> /dev/null; exit 0 ;;
      rm)
        case $2 in "$P" | "$SA") ;; *) bad "state rm of $2"; exit 97 ;; esac
        grep -q "^$2 " "$st" 2> /dev/null || { echo "No matching objects found."; exit 1; }
        grep -v "^$2 " "$st" > "$st.n"; mv "$st.n" "$st"
        if [ "$2" = "$P" ]; then echo rm >> "$ST_STATE/state-rms"
        else echo rm >> "$ST_STATE/settings-rms"; fi
        echo "Removed $2"; exit 0 ;;
    esac
    bad "terraform state $1"; exit 97 ;;
  plan)
    out=
    for a in "$@"; do
      case $a in
        -out=*) out=${a#-out=} ;;
        -target* | -auto-approve | -replace* | -var* | -destroy) bad "plan with $a" ;;
      esac
    done
    so=$(sed -n "s/^$SA //p" "$st" 2> /dev/null)
    if grep -qx "$P $r" "$st" 2> /dev/null; then
      if [ "$so" = "$r" ]; then
        rc=0; kind=none
        echo "No changes. Your infrastructure matches the configuration."
      elif [ -n "$so" ]; then
        rc=2; kind=supdate
        echo "Plan: 0 to add, 1 to change, 0 to destroy."
      else
        rc=2; kind=screate
        echo "Plan: 1 to add, 0 to change, 0 to destroy."
      fi
    elif [ -s "$st" ]; then
      rc=2; kind=moved
      if [ -n "$so" ]; then echo "Plan: 1 to import, 1 to add, 1 to change, 1 to destroy."
      else echo "Plan: 1 to import, 2 to add, 0 to change, 1 to destroy."; fi
    else
      rc=2; kind=fresh
      echo "Plan: 1 to import, 2 to add, 0 to change, 0 to destroy."
    fi
    [ -n "$out" ] && printf "%s\n%s\n%s\n" "$r" "$kind" "$so" > "$out"
    exit "$rc" ;;
  show)
    [ "$1" = -json ] || { bad "show without -json"; exit 97; }
    eval "f=\${$#}"
    { read -r pr; read -r kind; read -r so; } < "$f"
    if [ "$kind" = moved ] || [ "$kind" = supdate ] || [ "$kind" = screate ]; then
      if [ -n "$so" ]; then
        sc="{address: \"$SA\", change: {actions: [\"update\"],
          before: {project_ref: \"$so\"}, after: {project_ref: \"$pr\"}}}"
      else
        sc="{address: \"$SA\", change: {actions: [\"create\"], after: {project_ref: \"$pr\"}}}"
      fi
      if [ "$kind" = moved ]; then
        jq -n --arg r "$pr" "{format_version: \"1.2\", resource_changes: [
          {address: \"$P\", change: {actions: [\"no-op\"], importing: {id: \$r}}},
          $sc,
          {address: \"$EF\", change: {actions: [\"delete\", \"create\"]}}]}"
      else
        jq -n "{format_version: \"1.2\", resource_changes: [
          {address: \"$P\", change: {actions: [\"no-op\"]}}, $sc]}"
      fi
    else
      sa=create
      [ "${SC_PLAN_UPDATE:-no}" = yes ] && sa=update
      jq -n --arg r "$pr" --arg sa "$sa" "{format_version: \"1.2\", resource_changes: [
        {address: \"$P\", change: {actions: [\"no-op\"], importing: {id: \$r}}},
        {address: \"module.supabase.supabase_settings.this\", change: {actions: [\$sa],
          before: {project_ref: \$r, auth: ({site_url: \"https://fixture-old-Mark7Value8.example\",
            jwt_exp: 3600} | tojson)},
          after: {project_ref: \$r, auth: ({site_url: \"https://fixture-new-Mark8Value9.example\",
            jwt_exp: 3600} | tojson)}}},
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
    { read -r pr; read -r kind; read -r so; } < "$f"
    # The provider updates the settings in place and keeps them, and the
    # project they write to, on the ref they were created for.
    case $kind in
      fresh)
        printf "%s %s\n" "$P" "$pr" "$SA" "$pr" "$EF" "$pr" > "$st"
        : > "$ST_STATE/settings-$pr" ;;
      moved)
        printf "%s %s\n" "$P" "$pr" "$SA" "${so:-$pr}" "$EF" "$pr" > "$st"
        : > "$ST_STATE/settings-${so:-$pr}" ;;
      screate)
        printf "%s %s\n" "$SA" "$pr" >> "$st"
        : > "$ST_STATE/settings-$pr" ;;
      supdate)
        : > "$ST_STATE/settings-$so" ;;
    esac
    : > "$HOME/.config/openvaa/restore-drill/scratch.tfstate"
    echo "Apply complete!"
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
has() { hdrs | grep -qxF "$1"; }
case $url in *"$SC_STAGING"*) bad "a request names the staging ref: $method"; reply 500 "{}" ;; esac
M=https://api.supabase.com/v1
case $url in
  "$M"/*)
    has "Authorization: Bearer $(fx token)" || reply 401 "{\"message\":\"unauthorized\"}" ;;
esac
known() {
  [ -e "$ST_STATE/deleted-$1" ] && return 1
  [ "$1" = "$SC_NEWREF" ] && [ -e "$ST_STATE/created" ] && return 0
  [ "$1" = "$SC_HANDREF" ] && [ "${SC_HAND:-no}" = yes ] && return 0
  [ "$1" = "$SC_RESTREF" ] && [ -e "$ST_STATE/restored-new" ] && return 0
  [ "$1" = "$SC_FOREIGN" ] && [ "${SC_FOREIGN_KNOWN:-no}" = yes ] && return 0
  return 1
}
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
D=$(pdir "$r")
S=https://$r.supabase.co
case "$method $url" in
  "GET $M/projects/$r")
    known "$r" || reply 404 "{\"message\":\"not found\"}"
    n=$(cat "$ST_STATE/reads-$r" 2> /dev/null || echo 0)
    n=$((n + 1)); echo "$n" > "$ST_STATE/reads-$r"
    s=ACTIVE_HEALTHY
    up=${SC_COMING_UP_READS:-0}
    [ "$r" = "$SC_RESTREF" ] && up=${SC_N_COMING_UP_READS:-0}
    [ "$n" -le "$up" ] && s=COMING_UP
    case $r in
      "$SC_RESTREF") nm=openvaa-scratch-drill-restored-$(date -u +%Y%m%d) ;;
      "$SC_FOREIGN") nm=openvaa-production ;;
      *) nm=openvaa-scratch-drill-$(date -u +%Y%m%d) ;;
    esac
    reply 200 "{\"ref\":\"$r\",\"name\":\"$nm\",\"region\":\"eu-north-1\",\"organization_slug\":\"$SC_ORG\",\"organization_id\":\"$SC_ORG\",\"status\":\"$s\"}" ;;
  "DELETE $M/projects/$r")
    known "$r" || reply 404 "{\"message\":\"not found\"}"
    echo "$r" >> "$ST_STATE/project-deletes"
    : > "$ST_STATE/deleted-$r"
    reply 200 "{\"id\":\"$r\",\"ref\":\"$r\"}" ;;
  "GET $M/projects/$r/config/database/pooler")
    known "$r" || reply 404 "{}"
    reply 200 "[{\"database_type\":\"PRIMARY\",\"db_host\":\"$(fx host)\",\"db_port\":6543,\"pool_mode\":\"transaction\",\"db_user\":\"postgres.$r\"}]" ;;
  "GET $M/projects/$r/functions")
    known "$r" || reply 404 "{}"
    [ -e "$ST_STATE/deployed-$r" ] || reply 200 "[]"
    st=ACTIVE
    [ "${SC_FUNCTION_DOWN:-no}" = yes ] && st=THROTTLED
    reply 200 "[{\"slug\":\"account-access\",\"status\":\"$st\",\"verify_jwt\":false},{\"slug\":\"identity-callback\",\"status\":\"ACTIVE\",\"verify_jwt\":false},{\"slug\":\"send-email\",\"status\":\"ACTIVE\",\"verify_jwt\":true}]" ;;
  "GET $M/projects/$r/config/auth")
    known "$r" || reply 404 "{}"
    if [ -e "$ST_STATE/settings-$r" ]; then
      reply 200 "{\"site_url\":\"https://staging.openvaa.org\",\"disable_signup\":true,\"hook_custom_access_token_enabled\":true}"
    fi
    reply 200 "{\"site_url\":\"http://localhost:3000\",\"disable_signup\":false,\"hook_custom_access_token_enabled\":false}" ;;
  "GET $M/projects/$r/postgrest")
    known "$r" || reply 404 "{}"
    [ -e "$ST_STATE/settings-$r" ] && reply 200 "{\"max_rows\":50000}"
    reply 200 "{\"max_rows\":1000}" ;;
  "POST $M/projects/$r/api-keys?reveal=false")
    known "$r" || reply 404 "{}"
    [ "$r" = "$SC_RESTREF" ] || { bad "a key created on $r"; reply 500 "{}"; }
    t=$(jq -r .type "$data" 2> /dev/null)
    n=$(jq -r .name "$data" 2> /dev/null)
    [ "$n" = default ] || bad "a key created under the name $n"
    case $t in
      publishable) ;;
      secret)
        [ "$(jq -r .secret_jwt_template.role "$data" 2> /dev/null)" = service_role ] \
          || bad "a secret key created without the service_role template" ;;
      *) bad "a key of type $t created" ;;
    esac
    [ -e "$ST_STATE/key-$r-$t" ] && reply 409 "{\"message\":\"exists\"}"
    : > "$ST_STATE/key-$r-$t"
    echo "$t" >> "$ST_STATE/key-creates"
    reply 201 "{\"type\":\"$t\",\"name\":\"$n\"}" ;;
  "GET $M/projects/$r/api-keys?reveal=true")
    known "$r" || reply 404 "{}"
    if [ "$r" = "$SC_RESTREF" ]; then
      k="{\"type\":\"legacy\",\"name\":\"anon\",\"api_key\":null},{\"type\":\"legacy\",\"name\":\"service_role\",\"api_key\":null}"
      [ -e "$ST_STATE/key-$r-publishable" ] && k="$k,{\"type\":\"publishable\",\"name\":\"default\",\"api_key\":\"$(pub_of "$r")\"}"
      [ -e "$ST_STATE/key-$r-secret" ] && k="$k,{\"type\":\"secret\",\"name\":\"default\",\"api_key\":\"$(sec_of "$r")\"}"
      reply 200 "[$k]"
    fi
    reply 200 "[{\"type\":\"legacy\",\"name\":\"anon\",\"api_key\":null},{\"type\":\"publishable\",\"name\":\"default\",\"api_key\":\"$(pub_of "$r")\"},{\"type\":\"secret\",\"name\":\"default\",\"api_key\":\"$(sec_of "$r")\"}]" ;;
  "GET $M/projects/$r/api-keys")
    known "$r" || reply 404 "{}"
    if [ "$r" = "$SC_RESTREF" ]; then
      k="{\"type\":\"legacy\",\"name\":\"anon\"},{\"type\":\"legacy\",\"name\":\"service_role\"}"
      [ -e "$ST_STATE/key-$r-publishable" ] && k="$k,{\"type\":\"publishable\",\"name\":\"default\"}"
      [ -e "$ST_STATE/key-$r-secret" ] && k="$k,{\"type\":\"secret\",\"name\":\"default\"}"
      reply 200 "[$k]"
    fi
    reply 200 "[{\"type\":\"legacy\",\"name\":\"anon\"},{\"type\":\"publishable\",\"name\":\"default\"},{\"type\":\"secret\",\"name\":\"default\"}]" ;;
  "GET $M/projects/$r/database/backups")
    known "$r" || reply 404 "{}"
    e=$(jq -rn --arg t "$(drill DRILL_DATA_READY_UTC)" "\$t | fromdateiso8601")
    b1=$(jq -rn --argjson e "$((e - 3600))" "\$e | todate | sub(\"Z\$\"; \".123456+00:00\")")
    b2=$(jq -rn --argjson e "$((e + 3600))" "\$e | todate | sub(\"Z\$\"; \".5Z\")")
    s2=COMPLETED
    [ "${SC_BACKUP:-after}" = before ] && s2=PENDING
    reply 200 "{\"region\":\"eu-north-1\",\"walg_enabled\":true,\"pitr_enabled\":false,\"backups\":[{\"is_physical_backup\":true,\"status\":\"COMPLETED\",\"inserted_at\":\"$b1\"},{\"is_physical_backup\":true,\"status\":\"$s2\",\"inserted_at\":\"$b2\"}],\"physical_backup_data\":{}}" ;;
  "GET $S/rest/v1/nominations?"*)
    has "apikey: $(pub_of "$r")" || reply 401 "{}"
    t=0
    if [ "$r" = "$SC_RESTREF" ]; then t=1001
    elif [ -e "$ST_STATE/seeded" ]; then t=1001; [ -e "$D/cand" ] || t=1000; fi
    [ -n "$hdr" ] && printf "HTTP/2 206\r\ncontent-range: 0-0/%s\r\n\r\n" "$t" > "$hdr"
    reply 206 "[]" ;;
  "DELETE $S/rest/v1/candidates?id=eq.$SC_CAND")
    has "apikey: $(sec_of "$r")" || reply 401 "{}"
    [ "$r" = "$SC_NEWREF" ] || bad "a candidate deleted on $r"
    [ -e "$D/cand" ] || reply 200 "[]"
    rm -f "$D/cand"
    echo "$r" >> "$ST_STATE/cand-deletes"
    if [ "${SC_CLEANUP_NOT_SEEN:-no}" != yes ]; then
      rm -f "$D/rows/$(enc public-assets "$SC_OBJ_CAND")" "$D/files/$(enc public-assets "$SC_OBJ_CAND")"
    fi
    reply 200 "[{\"id\":\"$SC_CAND\"}]" ;;
  "GET $S/rest/v1/elections?"*)
    has "apikey: $(pub_of "$r")" || reply 401 "{}"
    reply 200 "[{\"name\":{\"en\":\"Fixture Election 2026\"}}]" ;;
  "GET $S/storage/v1/object/public/public-assets/"*)
    n=${url#"$S"/storage/v1/object/public/public-assets/}
    f=$(enc public-assets "$n")
    [ -n "$n" ] && [ -e "$D/rows/$f" ] && [ -e "$D/files/$f" ] && reply 200 "image"
    reply 400 "{\"error\":\"not_found\"}" ;;
  "GET $S/storage/v1/bucket")
    has "apikey: $(sec_of "$r")" || reply 401 "{}"
    l=$(ls "$D" 2> /dev/null | sed -n "s/^bucket-//p" | jq -R . | jq -sc "map({id: ., name: .})")
    reply 200 "${l:-[]}" ;;
  "POST $S/storage/v1/bucket")
    has "apikey: $(sec_of "$r")" || reply 401 "{}"
    b=$(cat "$data")
    id=$(printf "%s" "$b" | jq -r .id)
    case $id in
      public-assets) want=true ;;
      private-assets) want=false ;;
      *) bad "a bucket named $id"; reply 400 "{}" ;;
    esac
    printf "%s" "$b" | jq -e --arg w "$want" "(.public | tostring) == \$w and .file_size_limit == 524288000
      and .name == .id" > /dev/null || bad "bucket $id with other settings"
    : > "$D/bucket-$id"
    reply 200 "{\"name\":\"$id\"}" ;;
  "GET $S/storage/v1/object/"*)
    has "apikey: $(sec_of "$r")" || reply 401 "{}"
    rest=${url#"$S"/storage/v1/object/}
    f=$(enc "${rest%%/*}" "${rest#*/}")
    [ -e "$D/rows/$f" ] && [ -e "$D/files/$f" ] && reply 200 "$(cat "$D/files/$f")"
    reply 400 "{\"error\":\"not_found\"}" ;;
  "POST $S/storage/v1/object/"*)
    has "apikey: $(sec_of "$r")" || reply 401 "{}"
    rest=${url#"$S"/storage/v1/object/}
    b=${rest%%/*}
    [ -e "$D/bucket-$b" ] || reply 400 "{\"error\":\"Bucket not found\"}"
    if [ "$r" = "$SC_RESTREF" ]; then
      has "x-upsert: true" || bad "an upload to the copy without upsert"
      [ "$(cat "$D/storage_url" 2> /dev/null)" = "https://$r.supabase.co" ] \
        || bad "an object copied before the bootstrap repointed storage_config"
    fi
    f=$(enc "$b" "${rest#*/}")
    mkdir -p "$D/rows" "$D/files"
    : > "$D/rows/$f"
    cat "$data" > "$D/files/$f"
    echo "$r $b/${rest#*/}" >> "$ST_STATE/uploads"
    reply 200 "{\"Key\":\"$b/x\"}" ;;
  "GET http://127.0.0.1:"*)
    if [ -e "$ST_STATE/server-up" ] && [ "${SC_FRONTEND_DOWN:-no}" != yes ]; then
      reply 200 "<html><body><h1>Fixture Election 2026</h1></body></html>"
    fi
    printf 000
    exit 7 ;;
esac
bad "unexpected curl $method $url"
printf 000
exit 7'

st_stub psql '
. "$ST_STATE/lib.sh"
case $1 in --version) echo "psql (PostgreSQL) 17.2"; exit 0 ;; esac
r=${PGUSER#postgres.}
[ -n "$r" ] && { [ "$r" = "$(drill DRILL_REF)" ] || [ "$r" = "$(drill DRILL_NEW_REF)" ]; } \
  || bad "psql to a project that is not a drill project"
[ "$PGHOST" = "$(fx host)" ] && [ "$PGPORT" = 5432 ] || bad "psql to another address"
[ "$PGSSLMODE" = verify-full ] && [ -s "$PGSSLROOTCERT" ] || bad "psql without verify-full"
[ "$PGPASSWORD" = "$(drill DRILL_DB_PASSWORD)" ] || bad "psql without the drill password"
D=$(pdir "$r")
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
    [ "$SUPABASE_SECRET_KEY" = "$(sec_of "$r")" ] || bad "bootstrap without the project s own secret key"
    [ "$BOOTSTRAP_STORAGE_URL" = "https://$r.supabase.co" ] || bad "bootstrap with another URL"
    [ "$BOOTSTRAP_BEHIND_CLOUDFLARE" = true ] && [ "$BOOTSTRAP_OPEN_FOR_VOTERS" = true ] \
      && [ "$PUBLIC_PROJECT_ID" = "$SC_PID" ] || bad "bootstrap with other values"
    mkdir -p "$D"
    : > "$D/booted"
    printf "%s" "$BOOTSTRAP_STORAGE_URL" > "$D/storage_url"
    printf "%s" "$r" > "$D/storage_secret_of"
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
    [ -e "$D/booted" ] && printf "d_counts=1,1,1,2,1\nd_open=true\nd_behind=true\n"
    exit 0 ;;
  *"-- q:storage-url"*)
    [ "${SC_NO_STORAGE_URL:-no}" != yes ] && [ -e "$D/storage_url" ] \
      && echo "d_url=$(cat "$D/storage_url")"
    exit 0 ;;
  *"-- q:objects"*)
    [ -e "$ST_STATE/seeded" ] && echo 1001 || echo 0
    exit 0 ;;
  *"-- q:baseline"*)
    f=$(enc public-assets "$SC_OBJ_CAND")
    [ -e "$D/cand" ] && [ -e "$D/rows/$f" ] && echo "d_candidate=$SC_CAND seed_cand_0999 $SC_OBJ_CAND"
    echo "d_public_objects=$(ls "$D/rows" 2> /dev/null | grep -c "^public-assets@")"
    exit 0 ;;
  *"-- q:storage-config"*)
    case $q in *"\\getenv drill_check DRILL_CHECK"*) ;; *) bad "the storage_config check without getenv" ;; esac
    echo "d_url=$(cat "$D/storage_url" 2> /dev/null)"
    o=$(cat "$D/storage_secret_of" 2> /dev/null)
    if [ -n "$o" ] && [ "${DRILL_CHECK:-}" = "$(sec_of "$o")" ]; then echo "d_same=true"; else echo "d_same=false"; fi
    exit 0 ;;
  *"-- q:object-rows"*)
    printf "%s\n" "$q" | sed -n "s/^select .d_\([a-z]*\)=. || count(\*) from storage.objects where bucket_id = .public-assets. and name = .\(.*\).;\$/\1 \2/p" \
      | while read -r label name; do
          [ -n "$name" ] && [ -e "$D/rows/$(enc public-assets "$name")" ] && echo "d_$label=1" || echo "d_$label=0"
        done
    case $q in *"from public.candidates where id = "?"$SC_CAND"?"::uuid"*)
      [ -e "$D/cand" ] && echo "d_row=1" || echo "d_row=0" ;;
    esac
    exit 0 ;;
  *"-- q:copy-facts"*)
    l=$(ls "$D" 2> /dev/null | sed -n "s/^bucket-//p" | sort | tr "\n" " " | sed "s/ \$//")
    echo "d_buckets=${l:-none}"
    o=$(ls "$D/rows" 2> /dev/null | cut -d@ -f1 | sort | uniq -c | awk "{ printf \"%s%s/%s\", (NR > 1 ? \",\" : \"\"), \$2, \$1 }")
    echo "d_objects=${o:-none}"
    echo "d_nominations=1001"
    s=$(ls "$D/rows" 2> /dev/null | grep "^public-assets@" | sort | head -n 1 | sed "s/^public-assets@//" | tr "%" "/")
    echo "d_sample=${s:-none}"
    exit 0 ;;
  *"-- q:object-list"*)
    ls "$D/rows" 2> /dev/null | sort | while read -r f; do
      b=${f%%@*}; n=$(printf "%s" "${f#*@}" | tr "%" "/")
      case $n in *.png) m=image/png ;; *) m=image/jpeg ;; esac
      echo "$b $n $m"
    done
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
[ -n "$r" ] && { [ "$r" = "$(drill DRILL_REF)" ] || [ "$r" = "$(drill DRILL_NEW_REF)" ]; } \
  || bad "CLI for a project that is not a drill project"
case "$1 $2" in
  "link --project-ref")
    [ "$SUPABASE_DB_PASSWORD" = "$(drill DRILL_DB_PASSWORD)" ] || bad "link without the password"
    mkdir -p "$w/supabase/.temp"
    printf "%s" "$r" > "$w/supabase/.temp/project-ref"
    echo "Finished supabase link."; exit 0 ;;
  "functions deploy")
    [ -L "$w/supabase/functions" ] || bad "deploy without the linked functions"
    [ "$(cat "$w/supabase/.temp/project-ref" 2> /dev/null)" = "$r" ] || bad "deploy from a directory linked elsewhere"
    : > "$ST_STATE/deployed-$r"
    echo "Deployed Functions."; exit 0 ;;
esac
bad "unexpected CLI call $1 $2"
exit 97'

st_stub yarn '
. "$ST_STATE/lib.sh"
case $1 in
  db:seed)
    r=$(ref_now)
    [ "$SUPABASE_URL" = "https://$r.supabase.co" ] || bad "seed aimed elsewhere"
    [ "$SUPABASE_SECRET_KEY" = "$(fx sec)" ] || bad "seed without the secret key"
    case " $* " in *" --template smoke --allow-remote --project-id $SC_PID "*) ;; *) bad "seed arguments" ;; esac
    D=$(pdir "$r")
    mkdir -p "$D/rows" "$D/files"
    : > "$D/cand"; : > "$D/bucket-public-assets"; : > "$D/bucket-private-assets"
    for o in "$SC_OBJ_CAND" "$SC_OBJ_OTHER"; do
      f=$(enc public-assets "$o"); : > "$D/rows/$f"; echo "portrait" > "$D/files/$f"
    done
    : > "$ST_STATE/seeded"
    echo "Seeded."
    exit 0 ;;
  build)
    [ "$2" = --filter=@openvaa/frontend ] || { bad "yarn build $2"; exit 97; }
    mkdir -p apps/frontend/build && echo "// fixture build" > apps/frontend/build/index.js
    echo "Tasks: 1 successful"
    exit 0 ;;
esac
bad "yarn $1"
exit 97'

st_stub node '
. "$ST_STATE/lib.sh"
case $1 in --version) echo "v24.11.0"; exit 0 ;; esac
case $1 in
  */infra/scripts/probe-hosted.mjs)
    [ "$2" = --root ] || bad "probe without --root"
    pr=$(sed -n "s/^project_ref *= *\"\([a-z]*\)\".*/\1/p" "$3/terraform.tfvars")
    [ "$pr" = "$(ref_now)" ] || bad "probe of another root"
    [ "$SUPABASE_PUBLISHABLE_KEY" = "$(pub_of "$pr")" ] || bad "probe without the root project s publishable key"
    [ -z "${SUPABASE_SECRET_KEY:-}" ] || bad "probe with the secret key"
    [ "$SUPABASE_ACCESS_TOKEN" = "$(fx token)" ] || bad "probe without the token"
    if [ "${PGUSER:-}" != "postgres.$pr" ]; then
      echo "COULD NOT RUN catalog PGHOST is a pooler host, but PGUSER does not end in .$pr, so the connection may reach another project"
      exit 2
    fi
    echo "PASS functions.deployed"
    echo "PASS seed.nominations-total"
    echo "NOTE key-model: issued publishable/default, secret/default; legacy keys enabled"
    exit "${SC_PROBE_RC:-0}" ;;
  */apps/frontend/build/index.js)
    [ "$PUBLIC_SUPABASE_URL" = "https://$SC_RESTREF.supabase.co" ] || bad "the frontend on another project"
    [ "$PUBLIC_SUPABASE_PUBLISHABLE_KEY" = "$(fx npub)" ] || bad "the frontend without the copy s publishable key"
    [ "$PUBLIC_PROJECT_ID" = "$SC_PID" ] || bad "the frontend with another project id"
    [ "$ORIGIN" = "http://127.0.0.1:$PORT" ] && [ "$HOST" = 127.0.0.1 ] || bad "the frontend with another origin"
    [ -z "${SUPABASE_SECRET_KEY:-}" ] || bad "the frontend with a secret key"
    : > "$ST_STATE/server-up"
    exec /bin/sleep 30 ;;
esac
bad "node $1"
exit 97'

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
mkdir -p "$FIX/infra/modules/supabase"
cat > "$FIX/infra/modules/supabase/hosted-settings.json" <<'EOF'
{"api": {"max_rows": 50000}, "auth": {"disable_signup": true},
 "auth_hook": {"hook_custom_access_token_enabled": true}}
EOF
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
printf 'tmp/\nnode_modules\napps/frontend/build/\n' > "$FIX/.gitignore"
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
UPLOADED=drill/after-backup-PENDING.png

# stop_poller: a poller a scenario left running is stopped.
stop_poller() {
  local pid
  pid=$(cat "$DRILL_DIR/poller.pid" 2> /dev/null)
  case $pid in '' | *[!0-9]*) return 0 ;; esac
  kill "$pid" 2> /dev/null
  return 0
}

# reset: no drill directory, no stub state, the fixture's scratch tfvars back.
reset() {
  stop_poller
  rm -rf "$DRILL_DIR" "$FIX/tmp" "$FIX/apps/frontend/build"
  find "$ST_STATE" -mindepth 1 ! -name 'fx-*' ! -name lib.sh -exec rm -rf {} +
  printf '%s\n' "$SCRATCH_VARS_BEFORE" > "$FIX/infra/envs/scratch/supabase/terraform.tfvars"
  unset SC_CREATE_STATUS SC_HAND SC_NAME_TAKEN SC_COMING_UP_READS SC_PLAN_UPDATE \
    SC_NO_STORAGE_URL SC_PROBE_RC SC_FUNCTION_DOWN SC_BACKUP SC_CLEANUP_NOT_SEEN \
    SC_N_COMING_UP_READS SC_FRONTEND_DOWN SC_FOREIGN_KNOWN
  LAST_PW=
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

# general: the checks every run must pass, the drill file's password (the
# last one seen, once the drill has removed the file) among the values that
# must appear nowhere.
LAST_PW=
general() {
  local pw
  pw=$(drill_value DRILL_DB_PASSWORD)
  [ -n "$pw" ] && LAST_PW=$pw
  st_general $SECRETS ${LAST_PW:+"$LAST_PW"}
  st_check "the worktree is gone" worktree_gone
  no_stub_complaint
  if [ -f "$DRILL_DIR/drill.env" ]; then
    st_check "the drill file is mode 600" test "$(mode_of "$DRILL_DIR/drill.env")" = 600
  fi
  if [ -d "$DRILL_DIR" ]; then
    st_check "the drill directory is mode 700" test "$(mode_of "$DRILL_DIR")" = 700
  fi
}

# count_of FILE: the number of lines of FILE, 0 when it is absent.
count_of() {
  if [ -f "$1" ]; then grep -c . "$1"; else echo 0; fi
}

# iso_ago S: the UTC time S seconds ago, with its seconds.
iso_ago() {
  jq -rn --argjson e "$(($(date -u +%s) - $1))" '$e | todate'
}

# poller_done: waits up to five seconds for the poller of the last run to
# end; it makes SITTING_POLL_LIMIT reads.
poller_done() {
  local pid n=0
  pid=$(cat "$DRILL_DIR/poller.pid" 2> /dev/null)
  while [ -n "$pid" ] && kill -0 "$pid" 2> /dev/null && [ "$n" -lt 50 ]; do
    /bin/sleep 0.1
    n=$((n + 1))
  done
  ! kill -0 "${pid:-0}" 2> /dev/null
}

# restore_in_place: the throwaway as the restore of the backup leaves it:
# the deleted candidate and its object's row back (its file stays gone),
# no row of the object uploaded after the backup (its file stays).
restore_in_place() {
  local t
  t=$ST_STATE/p-$NEWREF
  : > "$t/cand"
  : > "$t/rows/$(printf 'public-assets@%s' "$OBJ_CAND" | tr '/' '%')"
  rm -f "$t/rows/$(printf 'public-assets@%s' "$UPLOADED" | tr '/' '%')"
}

# restore_to_new: the restored project as the dashboard makes it: the
# backup's rows (the candidate, both objects' rows, the bootstrap's rows and
# the storage_config row naming the throwaway), no file, no bucket.
restore_to_new() {
  local t n
  t=$ST_STATE/p-$NEWREF
  n=$ST_STATE/p-$RESTREF
  mkdir -p "$n/rows" "$n/files"
  : > "$n/cand"
  : > "$n/booted"
  cp "$t/storage_url" "$n/storage_url"
  printf '%s' "$NEWREF" > "$n/storage_secret_of"
  : > "$n/rows/$(printf 'public-assets@%s' "$OBJ_CAND" | tr '/' '%')"
  : > "$n/rows/$(printf 'public-assets@%s' "$OBJ_OTHER" | tr '/' '%')"
  : > "$ST_STATE/restored-new"
}

# fake_downtime CONFIRM_E: the poller's log as a restore in place leaves it:
# healthy before the confirm, down from 5 to 65 seconds after it.
fake_downtime() {
  local c=$1
  printf '%s 206\n%s 503\n%s 000\n%s 503\n%s 206\n%s 206\n' \
    $((c - 20)) $((c + 5)) $((c + 10)) $((c + 60)) $((c + 65)) $((c + 70)) \
    > "$DRILL_DIR/poller.log"
}

# setup_and_part1: the set-up, then the drill's first part up to its stop
# for the dashboard restores.
setup_and_part1() {
  reset
  run setup
  : > "$ST_CALLS"
  run part1 --from R0
}

st_require terraform aws curl psql yarn node docker gh caffeinate script sleep pbcopy sbcli
st_attempt selftest
UPLOADED=drill/after-backup-$ST_ATTEMPT_ID.png

# ---- scenarios: the set-up --------------------------------------------------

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
st_assert_line "ended_after=C7"
st_assert_called "-X POST .*https://api.supabase.com/v1/projects\$"
st_assert_not_called "/database/backups"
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

# only_value_lines_changed REF NAME: the fixture's scratch tfvars differ from
# what they were only in the four value lines, which now name that project.
only_value_lines_changed() {
  local f=$FIX/infra/envs/scratch/supabase/terraform.tfvars changed
  changed=$(printf '%s\n' "$SCRATCH_VARS_BEFORE" | diff - "$f" | grep '^[<>]' \
    | grep -v -E '^[<>] (project_ref|organization_id|project_name|region) *= ' | wc -l)
  [ "$changed" -eq 0 ] \
    && grep -qx "project_ref     = \"$1\"" "$f" \
    && grep -qx 'region          = "eu-north-1"' "$f" \
    && grep -qE "^project_name    = \"$2\"\$" "$f"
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
  only_value_lines_changed "$NEWREF" "openvaa-scratch-drill-[0-9]{8}"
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
st_assert_line "c2_changed=module.supabase.supabase_settings.this auth.site_url"
st_assert_no_line "c2_changed=module.supabase.supabase_settings.this auth.jwt_exp"
st_assert_not_out "Mark7Value8"
st_assert_not_out "Mark8Value9"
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
rm -f "$ST_STATE/deployed-$NEWREF"
run resume --from C4
st_assert_status 0
st_assert_line "s0_resumed_from=C4"
st_assert_line "s2_drill_ref=read"
st_assert_line "s3_aws_and_smtp=not-needed"
st_assert_line "c4_link=already-linked"
st_assert_line "c4_functions_active=3"
st_assert_line "c7_probe_exit=0"
st_assert_not_called "-X POST .*/v1/projects\$"
st_assert_not_called "^terraform -chdir=[^ ]* (plan|apply)"
st_assert_not_called "^aws "
st_assert_not_called "^push-migrations"
st_assert_called "^sbcli functions deploy --project-ref $NEWREF "
st_assert_no_line "c2_"
st_assert_no_line "c3_"
general

# ---- scenarios: the drill ---------------------------------------------------

st_scenario "drill backup not yet"
reset
run setup
st_assert_status 0
: > "$ST_CALLS"
export SC_BACKUP=before
run wait --from R0 --backup-wait-h 1
st_assert_status 1
st_assert_line "r0_backups_status=200"
st_assert_line "r0_pitr=false"
st_assert_line "r0_reads=5"
st_assert_line "r0_completed=1"
st_assert_line "r0_backup_utc=none"
st_assert_line "needs=backup-not-yet"
st_assert_line "stopped_at=R0"
st_check "the reply gives the time of the next read" \
  grep -qE '^answer_r0_next_read_utc=20[0-9-]{8}T[0-9:]{8}Z$' "${ST_REPLY:-/}"
st_check "the reply gives the next backup's expected time" \
  grep -qE '^answer_r0_next_backup_expected_utc=20[0-9-]{8}T[0-9:]{8}Z$' "${ST_REPLY:-/}"
st_assert_out "with --from R0"
st_assert_not_called "-X (DELETE|POST)"
st_assert_not_called "^psql -X"
st_assert_not_called "^terraform -chdir=[^ ]*scratch"
st_check "no poller was started" test ! -e "$DRILL_DIR/poller.pid"
general

st_scenario "drill in-place happy path"
setup_and_part1
st_assert_status 1
for l in s3_account_ok=yes r0_backups_status=200 r0_pitr=false r0_reads=1 \
  r0_completed=2 r0_backup_physical=true r1_mode=read r1_read_status=206 \
  r1_nominations_total=1001 "r1_candidate=$CAND" "r1_candidate_object=$OBJ_CAND" \
  r1_candidate_external_id=seed_cand_0999 r1_public_objects=2 r1_history_equal=yes \
  r1_storage_config_points_at=source r1_storage_config_matches=yes r1_root_plan_exit=0 \
  r2_confirmed=yes r2_delete_status=200 r2_deleted_rows=1 r2_object_rows=0 \
  r2_object_gone=yes r2_object_get=400 r2_upload_status=200 \
  "r2_uploaded_object=$UPLOADED" r3_confirmed=yes r3_poller=started r3_poller_lines=yes \
  "r3_new_project_name=openvaa-scratch-drill-restored-$(date -u +%Y%m%d)" \
  needs=dashboard-restores stopped_at=R3; do
  st_assert_line "$l"
done
st_check "the backup is the one after the data was ready" \
  test "$(sed -n 's/^answer_r0_backup_utc=//p' "${ST_REPLY:-/}")" \
  = "$(jq -rn --arg t "$(drill_value DRILL_DATA_READY_UTC)" '$t | fromdateiso8601 + 3600 | todate')"
st_check "the reply records the change's time" \
  grep -qE '^answer_r2_changed_utc=20[0-9-]{8}T[0-9:]{8}Z$' "${ST_REPLY:-/}"
st_assert_out "Database > Backups: restore the backup of"
st_assert_out "Restore to a New Project"
st_assert_out "--from R4 --in-place-confirmed-utc"
st_assert_called "^curl .*-X DELETE .*rest/v1/candidates[?]id=eq.$CAND"
st_assert_called "^curl .*-X POST .*storage/v1/object/public-assets/$UPLOADED"
st_check "the candidate was deleted once" test "$(count_of "$ST_STATE/cand-deletes")" = 1
st_check "the poller ended after its reads" poller_done
st_check "the poller read the throwaway with its publishable key" \
  grep -q ' 206$' "$DRILL_DIR/poller.log"
st_check "the poller's header file is mode 600" test "$(mode_of "$DRILL_DIR/poller.h")" = 600
st_check "the poller's script holds no key" \
  test "$(grep -c "$FX_PUB" "$DRILL_DIR/poller.sh")" = 0
general
restore_in_place
IP=$(iso_ago 600)
fake_downtime "$(jq -rn --arg t "$IP" '$t | fromdateiso8601')"
: > "$ST_CALLS"
run inplace --from R4 --in-place-confirmed-utc "$IP" --until R4
st_assert_status 0
for l in "r4_in_place_confirmed_utc=$IP" r4_poller=ended-before r4_poll_reads=6 \
  r4_poll_unhealthy=3 r4_downtime_s=60 r4_restore_s=65 r4_project_status=ACTIVE_HEALTHY \
  r4_history_equal=yes r4_nominations_total=1001 r4_nominations_as_baseline=yes \
  r4_deleted_row_back=yes r4_deleted_object_listed=yes r4_deleted_object_get=400 \
  r4_deleted_object_back=no r4_uploaded_object_listed=no r4_uploaded_object_get=400 \
  r4_storage_config_points_at=source r4_storage_config_matches=yes r4_storage_config_ok=yes \
  r4_root_plan_exit=0 r4_probe_exit=0 ended_after=R4; do
  st_assert_line "$l"
done
st_check "the downtime starts 5 seconds after the confirm" \
  test "$(sed -n 's/^answer_r4_downtime_start_utc=//p' "${ST_REPLY:-/}")" \
  = "$(jq -rn --arg t "$IP" '$t | fromdateiso8601 + 5 | todate')"
st_assert_not_called "-X (DELETE|POST)"
st_assert_not_called "/v1/projects/$RESTREF"
st_assert_no_line "stopped_at="
general

st_scenario "cleanup not seen"
reset
run setup
: > "$ST_CALLS"
export SC_CLEANUP_NOT_SEEN=yes
run part1 --from R0
st_assert_status 1
st_assert_line "r2_delete_status=200"
st_assert_line "r2_object_rows=1"
st_assert_line "r2_cleanup_reads=24"
st_assert_line "r2_object_gone=no"
st_assert_line "r2_object_get=200"
st_assert_line "stopped_at=R2"
st_assert_not_called "-X POST .*storage/v1/object/"
st_assert_no_line "r3_"
st_check "no poller was started" test ! -e "$DRILL_DIR/poller.pid"
st_check "the drill file marks the delete as made" test -n "$(drill_value DRILL_R2_DELETED_UTC)"
general

st_scenario "resume from R4 twice"
setup_and_part1
st_assert_status 1
st_assert_line "needs=dashboard-restores"
poller_done
restore_in_place
IP=$(iso_ago 900)
fake_downtime "$(jq -rn --arg t "$IP" '$t | fromdateiso8601')"
: > "$ST_CALLS"
run r4a --from R4 --in-place-confirmed-utc "$IP" --until R4
st_assert_status 0
st_assert_line "r4_downtime_s=60"
general
: > "$ST_CALLS"
run r4b --from R4 --until R4
st_assert_status 0
st_assert_line "s2_in_place_confirmed=yes"
st_assert_line "r4_poller=ended-before"
st_assert_line "r4_downtime_s=60"
st_assert_line "r4_restore_s=65"
general
: > "$ST_CALLS"
run r2again --from R2 --until R2
st_assert_status 0
st_assert_line "r2_mode=already-done"
st_assert_no_line "r2_confirmed="
st_assert_not_called "-X DELETE"
st_assert_not_called "-X POST"
st_check "the candidate delete was called once across all runs" \
  test "$(count_of "$ST_STATE/cand-deletes")" = 1
st_check "one object was uploaded across all runs" test "$(count_of "$ST_STATE/uploads")" = 1
general

st_scenario "drill new-project happy path"
setup_and_part1
st_assert_status 1
poller_done
restore_in_place
restore_to_new
IP=$(iso_ago 900)
NP=$(iso_ago 300)
fake_downtime "$(jq -rn --arg t "$IP" '$t | fromdateiso8601')"
export SC_N_COMING_UP_READS=2
: > "$ST_CALLS"
run part2 --from R4 --in-place-confirmed-utc "$IP" --new-project-ref "$RESTREF" \
  --new-project-confirmed-utc "$NP"
st_assert_status 0
for l in "s1_new_project_ref=$RESTREF" s1_new_project_ref_throwaway_guard=ok \
  "s2_new_ref=$RESTREF" s2_new_confirmed=yes s3_account_ok=yes r4_downtime_s=60 \
  n1_staging_guard=ok n1_throwaway_guard=ok n1_project_status=ACTIVE_HEALTHY n1_reads=3 \
  n1_bound=exact "n1_project_name=openvaa-scratch-drill-restored-$(date -u +%Y%m%d)" \
  n2_history_equal=yes n2_buckets=none "n2_objects=public-assets/2" \
  n2_nominations_total=1001 n2_sample_object_get=400 n2_storage_config_points_at=source \
  n2_functions=0 "n2_key_names=legacy/anon legacy/service_role" \
  "n2_new_settings_differ=auth.disable_signup auth.hook_custom_access_token_enabled auth.site_url api.max_rows" \
  n2_throwaway_settings_differ=none \
  n3_confirmed=yes n3_state_list_exit=0 n3_state_rm=exit-0 n3_settings_rm=exit-0 \
  n3_worktree_tfvars_hold=yes n3_main_tfvars_hold=yes n3_plan_exit=2 \
  "n3_plan_line=Plan: 1 to import, 2 to add, 0 to change, 1 to destroy." n3_plan_shape=move \
  n3_import_count=1 n3_import_by_ref=yes n3_import_changes=0 n3_project_changes=0 \
  n3_destroy_count=1 "n3_planned=module.supabase.supabase_settings.this create" \
  "n3_planned=module.supabase.supabase_edge_function_secrets.this delete-create" \
  n3_apply_exit=0 n3_plan_after_exit=0 n3_new_settings_differ=none \
  n3_throwaway_settings_differ=none n3_settings_as_throwaway=yes \
  n4_confirmed=yes n4_link=exit-0 n4_deploy_exit=0 n4_functions_active=3 \
  n4_served_as_declared=yes n4_key_ref_is_drill_new=yes \
  "n4_key_names_before=legacy/anon legacy/service_role" n4_publishable_create=201 \
  n4_secret_create=201 \
  "n4_key_names=legacy/anon legacy/service_role publishable/default secret/default" \
  n4_keys_ok=yes n5_confirmed=yes n5_boot_exit=0 n5_counts=1,1,1,2,1 \
  n5_storage_config_points_at=new n5_storage_config_matches=yes \
  n6_confirmed=yes "n6_buckets_created=public-assets private-assets" \
  "n6_buckets=private-assets public-assets" n6_buckets_ok=yes n6_listed=2 n6_copied=1 \
  n6_download_failed=1 n6_upload_failed=0 n6_deleted_object_get=400 \
  n6_uploaded_object_get=400 "n6_lost=deleted-object uploaded-object" \
  "n7_election_name=Fixture Election 2026" n7_build_exit=0 n7_build_output=yes \
  n7_root_status=200 "n7_page=/ status=200 name=yes" n7_frontend_ok=yes n7_name_page=/ \
  n7_server_stopped=yes n8_root_names_new=yes n8_probe_exit=0 \
  z_projects_expected=2 z1_staging_guard=ok z1_drill_ref=yes z1_name_guard=ok \
  z2_staging_guard=ok z2_throwaway_guard=ok z2_drill_ref=yes z2_name_guard=ok \
  z_confirmed=yes "z_delete=$NEWREF status=200" "z_delete=$RESTREF status=200" \
  z1_after=absent z2_after=absent z_projects_deleted=2 z_drill_dir_removed=yes \
  ended_after=Z; do
  st_assert_line "$l"
done
st_check "n1_restore_s is measured from the confirm" \
  grep -qE '^answer_n1_restore_s=(30[0-9]|31[0-9])$' "${ST_REPLY:-/}"
st_check "n7_time_to_serving_s is measured from the confirm" \
  grep -qE '^answer_n7_time_to_serving_s=(30[0-9]|31[0-9])$' "${ST_REPLY:-/}"
st_check "the copy took a measured time" grep -qE '^answer_n6_copy_s=[0-9]+$' "${ST_REPLY:-/}"
st_check "the main tree's scratch tfvars name the restored project" \
  only_value_lines_changed "$RESTREF" "openvaa-scratch-drill-restored-[0-9]{8}"
st_check "the state was moved once" test "$(count_of "$ST_STATE/state-rms")" = 1
st_check "the settings left the state once" test "$(count_of "$ST_STATE/settings-rms")" = 1
st_check "each key was created once" \
  test "$(sort "$ST_STATE/key-creates" 2> /dev/null | tr '\n' ' ')" = "publishable secret "
st_check "exactly the two drill projects were deleted" \
  test "$(sort "$ST_STATE/project-deletes" 2> /dev/null | tr '\n' ' ')" \
  = "$(printf '%s\n' "$NEWREF" "$RESTREF" | sort | tr '\n' ' ')"
st_check "the drill directory is gone" test ! -e "$DRILL_DIR"
st_check "the linked work directories are gone" \
  test ! -e "$FIX/tmp/supabase-linked/$NEWREF" -a ! -e "$FIX/tmp/supabase-linked/$RESTREF"
st_assert_called "^sbcli functions deploy --project-ref $RESTREF "
st_assert_called "^yarn build --filter=@openvaa/frontend"
st_assert_not_called "-X DELETE .*$STAGING"
general

st_scenario "resume from N3 with the settings on the old ref"
setup_and_part1
st_assert_status 1
poller_done
restore_in_place
restore_to_new
IP=$(iso_ago 900)
NP=$(iso_ago 300)
fake_downtime "$(jq -rn --arg t "$IP" '$t | fromdateiso8601')"
: > "$ST_CALLS"
run n3a --from R4 --in-place-confirmed-utc "$IP" --new-project-ref "$RESTREF" \
  --new-project-confirmed-utc "$NP" --until N2
st_assert_status 0
st_assert_line "ended_after=N2"
general
# The state an earlier N3 left: the project moved, the settings on the old ref.
printf '%s %s\n' module.supabase.supabase_project.this "$RESTREF" \
  module.supabase.supabase_settings.this "$NEWREF" \
  module.supabase.supabase_edge_function_secrets.this "$RESTREF" > "$ST_STATE/tf-state"
printf 'DRILL_ROOT_ON=new\n' >> "$DRILL_DIR/drill.env"
: > "$ST_CALLS"
run n3b --from N3
st_assert_status 0
for l in n3_state_rm=already-moved n3_settings_rm=exit-0 n3_plan_exit=2 \
  "n3_plan_line=Plan: 1 to add, 0 to change, 0 to destroy." n3_plan_shape=settings \
  n3_import_count=0 n3_create_count=1 n3_other_change_count=0 n3_destroy_count=0 \
  n3_settings_creates_only=yes "n3_planned=module.supabase.supabase_settings.this create" \
  n3_apply_exit=0 n3_plan_after_exit=0 n3_new_settings_differ=none \
  n3_settings_as_throwaway=yes n4_publishable_create=201 n4_secret_create=201 \
  n4_keys_ok=yes n5_storage_config_points_at=new z_projects_deleted=2 ended_after=Z; do
  st_assert_line "$l"
done
st_check "the project was not taken out of the state again" test ! -e "$ST_STATE/state-rms"
st_check "the settings left the state once" test "$(count_of "$ST_STATE/settings-rms")" = 1
st_assert_not_called "-X DELETE .*$STAGING"
general

st_scenario "new project unavailable"
setup_and_part1
st_assert_status 1
poller_done
restore_in_place
IP=$(iso_ago 900)
fake_downtime "$(jq -rn --arg t "$IP" '$t | fromdateiso8601')"
: > "$ST_CALLS"
run alone --from R4 --in-place-confirmed-utc "$IP" --new-project-ref unavailable
st_assert_status 0
for l in s2_new_ref=unavailable n1_skipped=new-project-unavailable \
  n8_skipped=new-project-unavailable z_projects_expected=1 "z_delete=$NEWREF status=200" \
  z_projects_deleted=1 z_drill_dir_removed=yes; do
  st_assert_line "$l"
done
st_assert_not_called "^yarn build"
st_assert_not_called "^terraform -chdir=[^ ]* state"
st_check "only the throwaway was deleted" test "$(cat "$ST_STATE/project-deletes" 2> /dev/null)" = "$NEWREF"
general

# drill_file VALUE...: a drill directory and file holding the throwaway and
# the given NAME=value lines, as the set-up and the drill's first part leave
# them.
drill_file() {
  mkdir -p "$DRILL_DIR"
  chmod 700 "$DRILL_DIR"
  {
    printf 'DRILL_DB_PASSWORD=%s\n' "fixtureDrillPassword0123456789abcdefABCD"
    printf 'DRILL_REF=%s\nDRILL_NAME=openvaa-scratch-drill-%s\n' "$NEWREF" "$(date -u +%Y%m%d)"
    printf 'DRILL_ORG=%s\nDRILL_REGION=eu-north-1\n' "$ORGF"
    printf '%s\n' "$@"
  } > "$DRILL_DIR/drill.env"
  chmod 600 "$DRILL_DIR/drill.env"
}

st_scenario "new ref is staging"
reset
drill_file "DRILL_DATA_READY_UTC=$(iso_ago 90000)"
run tostaging --from R4 --in-place-confirmed-utc "$(iso_ago 600)" \
  --new-project-ref "$STAGING" --new-project-confirmed-utc "$(iso_ago 300)"
st_assert_status 1
st_assert_line "s1_new_project_ref_staging_guard=refused"
st_assert_line "stopped_at=1"
st_assert_not_called "^curl "
st_assert_not_called "^aws "
st_assert_not_called "^terraform -chdir"
st_check "the drill file names no restored project" test -z "$(drill_value DRILL_NEW_REF)"
general
: > "$ST_CALLS"
run tothrowaway --from R4 --in-place-confirmed-utc "$(iso_ago 600)" \
  --new-project-ref "$NEWREF" --new-project-confirmed-utc "$(iso_ago 300)"
st_assert_status 1
st_assert_line "s1_new_project_ref_staging_guard=ok"
st_assert_line "s1_new_project_ref_throwaway_guard=refused"
st_assert_line "stopped_at=1"
st_assert_not_called "^curl "
st_check "the drill file names no restored project" test -z "$(drill_value DRILL_NEW_REF)"
general

st_scenario "delete guard"
reset
drill_file "DRILL_NEW_REF=$STAGING"
: > "$ST_STATE/created"
run zstaging --from Z
st_assert_status 1
st_assert_line "s2_new_ref_staging_guard=refused"
st_assert_line "stopped_at=2"
st_assert_not_called "^curl "
st_check "the project DELETE stub was not called" test ! -e "$ST_STATE/project-deletes"
st_check "the drill directory is kept" test -f "$DRILL_DIR/drill.env"
general
reset
drill_file "DRILL_NEW_REF=$FOREIGN"
: > "$ST_STATE/created"
export SC_FOREIGN_KNOWN=yes
run zforeign --from Z
st_assert_status 1
st_assert_line "s2_new_ref_throwaway_guard=ok"
st_assert_line "z1_name_guard=ok"
st_assert_line "z2_name_guard=refused"
st_assert_line "stopped_at=Z"
st_assert_no_line "z_confirmed="
st_assert_not_called "-X DELETE"
st_check "the project DELETE stub was not called" test ! -e "$ST_STATE/project-deletes"
st_check "the drill directory is kept" test -f "$DRILL_DIR/drill.env"
general

st_scenario "frontend not serving"
setup_and_part1
st_assert_status 1
poller_done
restore_in_place
restore_to_new
IP=$(iso_ago 900)
NP=$(iso_ago 300)
fake_downtime "$(jq -rn --arg t "$IP" '$t | fromdateiso8601')"
export SC_FRONTEND_DOWN=yes
: > "$ST_CALLS"
run nofront --from R4 --in-place-confirmed-utc "$IP" --new-project-ref "$RESTREF" \
  --new-project-confirmed-utc "$NP"
st_assert_status 1
st_assert_line "n6_copied=1"
st_assert_line "n7_root_status=000"
st_assert_line "n7_server_reads=60"
st_assert_line "n7_server_stopped=yes"
st_assert_line "n7_frontend_ok=no"
st_assert_line "stopped_at=N7"
st_assert_no_line "n8_"
st_assert_no_line "z_"
st_assert_not_called "-X DELETE"
st_check "the project DELETE stub was not called" test ! -e "$ST_STATE/project-deletes"
st_check "the drill directory is kept" test -f "$DRILL_DIR/drill.env"
st_check "the drill file says the root is on the restored project" \
  test "$(drill_value DRILL_ROOT_ON)" = new
general
reset

st_end
