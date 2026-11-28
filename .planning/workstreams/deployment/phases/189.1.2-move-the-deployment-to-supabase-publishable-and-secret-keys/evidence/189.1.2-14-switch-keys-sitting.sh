#!/usr/bin/env bash
# Script A of phase 189.1.2 (plan 14) as one script: the secret key stored
# in staging's database for the storage cleanup, after read-only proof that
# staging is where the phase expects it. After each step the script checks
# the named lines against what the step must print and goes on by itself
# when all match; on a mismatch it shows each line and asks y or n.
# Nothing is retried.
#
# Run it from any directory:
#   bash <path to this file> --attempt ID --deploy-commit SHA [--from N]
#
# Steps:
#   0  the tools: psql 16 or later, Node 24, jq, curl, shasum, git,
#      uuidgen, base64, gh signed in; the shapes of the attempt id and of
#      the deploy commit. Reads only.
#   1  the target, from the tracked files: the project ref, the project id
#      and the public origin of the staging Supabase root; the scripts the
#      sitting runs; the deploy commit equal to refs/evidence/189.1.2/deploy.
#   2  the secrets, each typed without echo: the access token, the database
#      password, the publishable key and the secret key. A publishable key
#      that does not begin sb_publishable_, or a secret key that does not
#      begin sb_secret_ (a JWT included), stops the sitting here, before
#      any call.
#   3  the connection: the session pooler's host from the staging GitHub
#      environment, verify-full against the committed root, one select 1.
#   4  the preconditions, all read-only: the migration history, which must
#      end at 00006; /api/health serving the deploy commit; the served
#      page's public environment holding PUBLIC_SUPABASE_PUBLISHABLE_KEY
#      equal to the typed key and no PUBLIC_SUPABASE_ANON_KEY; exactly one
#      cleanup-key row (secret_key, or service_role_key before a bootstrap
#      on the new name) and its shape; pg_net's response table present;
#      the stored storage address and behind_cloudflare, kept for step 5.
#   5  WRITES, only after you type y: infra/scripts/bootstrap.sql with
#      SUPABASE_SECRET_KEY set to the typed secret key and the storage
#      address and behind_cloudflare step 4 read. When step 4 found the
#      secret_key row already equal to the typed key it records
#      s5_already=yes and does not run the bootstrap. Then, read-only: the
#      row begins sb_secret_ and equals the typed key (digests compared in
#      the shell), no row under the former key, the address and
#      behind_cloudflare unchanged, and the deployment-settings and seed
#      checks by their exit statuses.
#   6  WRITES, only after you type y: the storage round trip, the only
#      hosted proof of the cleanup trigger's sb_ branch. A candidate of the
#      project is read; one 1x1 PNG is uploaded to public-assets under
#      <project>/candidates/<candidate>/<fresh uuid>.png, a path the
#      trigger's whitelist admits, with the secret key as apikey alone;
#      public.delete_storage_object is called on it as the table owner;
#      pg_net's newer response row must read 200 (its content's first line
#      is reported when it does not); the object must be gone from
#      storage.objects. The clean-up deletes the object directly when it is
#      still there at the end.
#   7  the send-email dry run (D-04), read-only: the users holding
#      project.edit_entities on the project are counted. At zero the step
#      records s7_send_email=skipped and its reason and grants nothing.
#      Otherwise you type one such administrator's address and password
#      without echo; the script signs in with the publishable key, calls
#      send-email with dry_run true and that user as the one recipient,
#      checks status 200 and a dry-run answer, and signs out. Neither the
#      address nor the session is printed.
#   8  read-only: the conformance probe with SUPABASE_PUBLISHABLE_KEY, which
#      must exit 0 with its key-model note reading the legacy keys enabled;
#      then one read of the functions' logs through the Management API with
#      the access token, counting the key helper's source lines for the
#      secret key since the deploy run: s8_function_source=dictionary,
#      legacy, or unreadable (token refused, route gone, or no such line).
#      legacy stops the sitting: functions on the fallback would break at
#      the disable. unreadable goes on; script B proves the source by a call
#      straight after its apply. No log line is printed.
#   9  WRITES, only after you type y: gh workflow run deploy.yml on
#      deploy/staging, whose head must be the deploy commit, and the new
#      run's id and head commit. When a run of deploy.yml for the deploy
#      commit is already queued or in progress it records s9_already=yes
#      with its id and dispatches nothing.
#
# --from N (1 to 9) resumes a stopped sitting at step N. Steps 0 to 4
# (tools, target, secrets, connection, the read-only preconditions) always
# run; steps 5 to 9 run only when N is at most their number, so a resume
# never runs the bootstrap, the upload or the dispatch of a step below N
# again, and step 9 itself dispatches nothing while a run is open.
#
# Secrets are read with read -rs from the terminal, live only in this
# script's process, reach a command only through its environment, standard
# input or a mode-600 file in a umask 077 temporary directory, and are never
# printed. The clean-up runs on every exit, an interrupt too: the test
# object is deleted when it is still there, the temporary directory is
# removed and the reply is printed, copied to the clipboard, and saved to
# tmp/189.1.2/switch-keys-reply-<attempt>-<UTC time>.txt (Git ignores
# tmp/).
#
# SITTING_TTY and SITTING_ROOT replace the terminal and the repository
# root for the self-test; an operator sets neither.

usage() {
  echo "usage: bash $0 --attempt ID --deploy-commit SHA [--from N]" >&2
  exit 2
}

ATTEMPT=
DEPLOY=
FROM=1
while [ $# -gt 0 ]; do
  [ $# -ge 2 ] || usage
  case $1 in
    --attempt) ATTEMPT=$2 ;;
    --deploy-commit) DEPLOY=$2 ;;
    --from) FROM=$2 ;;
    *) usage ;;
  esac
  shift 2
done
case $ATTEMPT in '' | *[!A-Za-z0-9.]*) usage ;; esac
case $DEPLOY in '' | *[!0-9a-f]*) usage ;; esac
case $FROM in [1-9]) ;; *) echo "--from takes a step from 1 to 9" >&2; exit 2 ;; esac

# want K: whether step K runs on this invocation.
want() {
  [ "$1" -le 4 ] || [ "$1" -ge "$FROM" ]
}

export LC_ALL=C
if [ -n "${SITTING_ROOT:-}" ]; then
  ROOT=$SITTING_ROOT
else
  ROOT=$(cd "$(dirname "$0")" && git rev-parse --show-toplevel) || exit 2
fi
cd "$ROOT" || exit 2

TTY=${SITTING_TTY:-/dev/tty}
exec 3< "$TTY" || { echo "cannot read the terminal $TTY" >&2; exit 2; }
# The script's own output, kept on 4 and 5: an interrupt during a function
# whose output goes to a log runs the traps with that log as the output.
exec 4>&1 5>&2

SB_VARS=$ROOT/infra/envs/staging/supabase/terraform.tfvars
CA=infra/certs/supabase-root-2021-ca.crt
EVIDENCE_REF=refs/evidence/189.1.2/deploy
REPLY_DIR=$ROOT/tmp/189.1.2

# Only the values this script sets reach the bootstrap and the probe.
unset SUPABASE_SERVICE_ROLE_KEY SUPABASE_SECRET_KEY SUPABASE_ANON_KEY \
  SUPABASE_PUBLISHABLE_KEY SUPABASE_ACCESS_TOKEN PGHOSTADDR PGSERVICE \
  BOOTSTRAP_ACCOUNT_NAME BOOTSTRAP_PROJECT_NAME BOOTSTRAP_DEFAULT_LOCALE \
  BOOTSTRAP_OPEN_FOR_VOTERS BOOTSTRAP_CANDIDATE_REGISTRATION_MODES \
  BOOTSTRAP_ACCESS_CALLER_MAX BOOTSTRAP_STORAGE_URL BOOTSTRAP_BEHIND_CLOUDFLARE

L=$(umask 077; mktemp -d "${TMPDIR:-/tmp}/openvaa-sitting.XXXXXX") || exit 2
(umask 077; : > "$L/reply.txt"; : > "$L/empty.pgpass")
CUR=0
STOPPED=
DONE=
TOKEN=
DB_PASS=
PUB_KEY=
SEC_KEY=
ADMIN_ADDR=
ADMIN_PASS=
STORAGE_URL=
OBJ=
OBJ_LEFT=no
UUID_RE='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
PIXEL=iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAC
PIXEL=${PIXEL}hwGA60e6kgAAAABJRU5ErkJggg==

rl() {
  printf '%s\n' "$*" >> "$L/reply.txt"
  printf '  %s\n' "$*"
}

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

# scrub FILE: the file's text with every key, token, address and long run
# replaced, and = and : taken out, so a line passes the reply screen.
scrub() {
  tr -d '\r' < "$1" | sed -E \
    -e 's/eyJ[A-Za-z0-9_-]*([.][A-Za-z0-9_-]*)*/(JWT)/g' \
    -e 's/sb[a-z]*_(secret_|publishable_)?[A-Za-z0-9_-]{6,}/(KEY)/g' \
    -e 's/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+/(ADDRESS)/g' \
    -e 's|assumed-role/[^/ ]+/[^ ]*|assumed-role/(ROLE)|g' \
    -e 's/[A-Za-z0-9*.-]*pooler[.]supabase[.]com/(POOLER)/g' \
    -e 's/([0-9]{1,3}[.]){3}[0-9]{1,3}/(IP)/g' \
    -e 's/[(][0-9a-fA-F:]*:[0-9a-fA-F:]+[)]/(IP)/g' \
    -e 's|[A-Za-z0-9+/_-]{32,}|(LONG)|g' \
    -e 's/[=:]/ /g' -e 's/[[:space:]]+/ /g' -e 's/^ //' \
    | grep -v '^ *$' | cut -c 1-160
}

# errline NAME FILE: the first error line of FILE (or else its last line),
# scrubbed, as NAME=.
errline() {
  local x
  x=$(scrub "$2" | grep -m 1 -i -E 'error|fail|denied|not found|refus|fatal')
  [ -n "$x" ] || x=$(scrub "$2" | tail -n 1)
  rl "$1=${x:-(no output)}"
}

# value_of NAME: the last collected value of NAME=, or a marker when absent.
value_of() {
  awk -v n="$1=" 'index($0, n) == 1 { f = 1; v = substr($0, length(n) + 1) }
    END { if (f) print v; else print "\001" }' "$L/reply.txt"
}

# matches VALUE PATTERN: PATTERN is one or more globs joined by |.
matches() {
  local v=$1 alt IFS='|' r=1
  set -f
  for alt in $2; do
    [[ $v == $alt ]] && r=0
  done
  set +f
  return $r
}

# gate STEP NEXT EXPECT...: each EXPECT is NAME=PATTERN (NAME=!PATTERN: must
# not match). Goes on when every line matches; otherwise asks y or n.
gate() {
  local step=$1 next=$2 bad=0 e name pat val ok ans
  shift 2
  echo
  echo "---- Step $step: check ----"
  for e in "$@"; do
    name=${e%%=*}
    pat=${e#*=}
    val=$(value_of "$name")
    if [ "$val" = $'\001' ]; then
      printf '  \033[31mx %s  (not printed; must be %s)\033[0m\n' \
        "$name" "$pat"
      bad=$((bad + 1))
      continue
    fi
    ok=no
    case $pat in
      '!'*) matches "$val" "${pat#!}" || ok=yes ;;
      *) matches "$val" "$pat" && ok=yes ;;
    esac
    if [ "$ok" = yes ]; then
      printf '  \033[32mv %s=%s\033[0m\n' "$name" "$val"
    else
      printf '  \033[31mx %s=%s  (must be %s)\033[0m\n' "$name" "$val" "$pat"
      bad=$((bad + 1))
    fi
  done
  if [ "$bad" -eq 0 ]; then
    echo "  Every line is what the step must print; going on to $next."
    return 0
  fi
  printf '  \033[31m%s line(s) differ: answer n.\033[0m\n' "$bad"
  printf '\nGo on to %s anyway? [y/n] ' "$next"
  read -r ans <&3 || ans=n
  echo
  case $ans in
    y | Y | yes) ;;
    *) STOPPED=$step; exit 1 ;;
  esac
}

# confirm STEP TEXT...: the red announcement of a writing step; only y
# goes on.
confirm() {
  local step=$1 ans
  shift
  printf '\n'
  printf '\033[1;31m%s\033[0m\n' "$@"
  printf 'Type y to run step %s: ' "$step"
  read -r ans <&3 || ans=
  echo
  if [ "$ans" = y ]; then
    rl "s${step}_confirmed=yes"
  else
    rl "s${step}_confirmed=no"
    STOPPED=$step
    exit 1
  fi
}

# cleanup_object: the test object of step 6 deleted directly, with the
# secret key's header file, when it may still be there.
cleanup_object() {
  local code
  [ "$OBJ_LEFT" = yes ] && [ -s "$L/s6.h" ] || return 0
  code=$(curl -sS -o /dev/null --max-time 30 -w '%{http_code}' -X DELETE \
    -H @"$L/s6.h" "$STORAGE_URL/storage/v1/object/public-assets/$OBJ" \
    2> /dev/null)
  rl "s6_cleanup_status=${code:-000}"
  if [ "$code" = 200 ]; then
    OBJ_LEFT=no
  else
    echo "  The test object public-assets/$OBJ may still be there; delete"
    echo "  it in the dashboard (Storage, public-assets)."
  fi
}

finish() {
  trap - EXIT INT TERM
  exec 1>&4 2>&5
  [ -z "$STOPPED" ] && [ "$DONE" != yes ] && STOPPED=$CUR
  local body gone=no stamp reply n=1
  cleanup_object
  unset TOKEN DB_PASS PUB_KEY SEC_KEY PGPASSWORD ADMIN_ADDR ADMIN_PASS
  body=$(test -s "$L/reply.txt" && sed 's/^/answer_/' "$L/reply.txt")
  test -n "$L" && rm -rf "$L" && gone=yes
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  (umask 077; mkdir -p "$REPLY_DIR")
  reply=$REPLY_DIR/switch-keys-reply-$ATTEMPT-$stamp.txt
  while [ -e "$reply" ]; do
    n=$((n + 1))
    reply=$REPLY_DIR/switch-keys-reply-$ATTEMPT-$stamp-$n.txt
  done
  (umask 077
   {
     echo "answer_attempt=$ATTEMPT"
     [ -n "$body" ] && printf '%s\n' "$body"
     echo "answer_temp_removed=$gone"
     [ -n "$STOPPED" ] && echo "answer_stopped_at=$STOPPED"
   } > "$reply")
  echo
  echo "---- the reply ----"
  cat "$reply"
  echo "-------------------"
  command -v pbcopy > /dev/null && pbcopy < "$reply" \
    && echo "Copied to the clipboard."
  echo "Saved to $reply"
  if [ -n "$STOPPED" ]; then
    echo "The sitting stopped at step $STOPPED."
  else
    echo "The sitting finished."
  fi
}
trap finish EXIT
trap 'exec 1>&4 2>&5; echo; echo "Interrupted."; exit 130' INT TERM

shape_word() {
  case $1 in
    '') echo empty ;;
    sb_publishable_?*) echo publishable ;;
    sb_secret_?*) echo secret ;;
    eyJ?*) echo jwt ;;
    *) echo other ;;
  esac
}

tfvar() {
  sed -n "s/^$1 *= *\"\([^\"]*\)\".*/\1/p" "$2" | head -n 1
}

# copy_lines PREFIX FILE: the lines of FILE that begin PREFIX, as reply
# lines.
copy_lines() {
  local x
  grep "^$1" "$2" > "$L/copy.txt" 2> /dev/null
  while IFS= read -r x; do rl "$x"; done < "$L/copy.txt"
}

# dline NAME FILE: the value of the last NAME= line of FILE, kept out of
# the reply.
dline() {
  sed -n "s/^$1=//p" "$2" | tail -n 1
}

typed_digest() {
  printf '%s' "$SEC_KEY" | shasum -a 256 | cut -d' ' -f1
}

is_sha() {
  printf '%s' "$1" | grep -Eq '^[0-9a-f]{40}$'
}

is_uuid() {
  printf '%s' "$1" | grep -Eq "^$UUID_RE\$"
}

# object_rows NAME FILE: how many rows of storage.objects hold the test
# object, as NAME_exit= and NAME=, with NAME_line= when the read fails.
object_rows() {
  local s
  psql -X -w -At > "$2" 2> "$2.err" <<SQL
-- q:object
select count(*) from storage.objects
where bucket_id = 'public-assets' and name = '$OBJ';
SQL
  s=$?
  rl "$1_exit=$s"
  [ "$s" -ne 0 ] && errline "$1_line" "$2.err"
  rl "$1=$(head -n 1 "$2")"
}

# ---- Step 0: the tools ------------------------------------------------------

CUR=0
say "Step 0: the tools"
[ "$FROM" -gt 1 ] && rl "s0_resumed_from=$FROM"
PSQL_MAJOR=$(psql --version 2> /dev/null | sed -E 's/[^0-9]*([0-9]+).*/\1/')
rl "s0_psql_major=${PSQL_MAJOR:-none}"
NODE_MAJOR=$(node --version 2> /dev/null | cut -d. -f1)
rl "s0_node=${NODE_MAJOR:-none}"
for t in jq curl shasum git uuidgen base64; do
  command -v "$t" > /dev/null && rl "s0_$t=yes" || rl "s0_$t=no"
done
gh auth status > /dev/null 2>&1 && rl "s0_gh_signed_in=yes" \
  || rl "s0_gh_signed_in=no"
printf '%s' "$ATTEMPT" | grep -Eq '^[0-9]{8}T[0-9]{6}Z[.][0-9a-f]{4,40}$' \
  && rl "s0_attempt_shape=ok" || rl "s0_attempt_shape=bad"
is_sha "$DEPLOY" && rl "s0_deploy_commit_shape=ok" \
  || rl "s0_deploy_commit_shape=bad"
gate 0 "Step 1 (the target)" \
  's0_psql_major=1[6-9]|[2-9][0-9]' 's0_node=v24' 's0_jq=yes' 's0_curl=yes' \
  's0_shasum=yes' 's0_git=yes' 's0_uuidgen=yes' 's0_base64=yes' \
  's0_gh_signed_in=yes' 's0_attempt_shape=ok' 's0_deploy_commit_shape=ok'

# ---- Step 1: the target -----------------------------------------------------

CUR=1
say "Step 1: the target, from the tracked files"
REF=$(tfvar project_ref "$SB_VARS")
PID=$(tfvar public_project_id "$SB_VARS")
ORIGIN=$(tfvar public_origin "$SB_VARS")
rl "s1_project_ref=${REF:-none}"
rl "s1_project_id=${PID:-none}"
rl "s1_public_origin=${ORIGIN:-none}"
OK=yes
for f in infra/scripts/bootstrap.sql infra/scripts/check-deployment-settings.sql \
  infra/scripts/check-seed.sql infra/scripts/probe-hosted.mjs; do
  test -f "$f" || OK=no
done
rl "s1_scripts_present=$OK"
EV=$(git rev-parse --verify --quiet "$EVIDENCE_REF^{commit}" 2> /dev/null)
test -n "$EV" && rl "s1_deploy_ref_present=yes" || rl "s1_deploy_ref_present=no"
test -n "$EV" && test "$EV" = "$DEPLOY" && rl "s1_deploy_commit_ok=yes" \
  || rl "s1_deploy_commit_ok=no"
EV=
gate 1 "Step 2 (typing the four secrets)" \
  's1_project_ref=cofbsatfrdysyphajsky' \
  's1_project_id=00000000-0000-0000-0000-000000000001' \
  's1_public_origin=https://staging.openvaa.org' 's1_scripts_present=yes' \
  's1_deploy_ref_present=yes' 's1_deploy_commit_ok=yes'

# ---- Step 2: the secrets ----------------------------------------------------

CUR=2
say "Step 2: the secrets"
echo "Paste each value from your password manager; nothing is echoed."
echo "The keys are project $REF's (Project Settings, API Keys)."
printf 'access token: '
read -rs TOKEN <&3 || TOKEN=
echo
printf 'database password: '
read -rs DB_PASS <&3 || DB_PASS=
echo
printf 'publishable key (sb_publishable_...): '
read -rs PUB_KEY <&3 || PUB_KEY=
echo
printf 'secret key (sb_secret_...): '
read -rs SEC_KEY <&3 || SEC_KEY=
echo
N=0
for x in "$TOKEN" "$DB_PASS" "$PUB_KEY" "$SEC_KEY"; do
  test -n "$x" && N=$((N + 1))
done
x=
rl "s2_secrets_read=$N"
W1=$(shape_word "$PUB_KEY")
W2=$(shape_word "$SEC_KEY")
[ "$W1" = publishable ] && rl "s2_publishable_shape=ok" \
  || rl "s2_publishable_shape=$W1"
[ "$W2" = secret ] && rl "s2_privileged_shape=ok" \
  || rl "s2_privileged_shape=$W2"
if [ "$N" -ne 4 ] || [ "$W1" != publishable ] || [ "$W2" != secret ]; then
  unset TOKEN DB_PASS PUB_KEY SEC_KEY
  echo "  A value is missing or a key has the wrong shape. Nothing was sent"
  echo "  anywhere; the sitting stops here."
  STOPPED=2
  exit 1
fi
gate 2 "Step 3 (the verified connection)" \
  's2_secrets_read=4' 's2_publishable_shape=ok' 's2_privileged_shape=ok'

# ---- Step 3: the connection, verifying the server ---------------------------

CUR=3
say "Step 3: the connection, verifying the server"
PGHOST=$(gh variable get SUPABASE_POOLER_HOST --env staging 2> "$L/s3-gh.err")
S=$?
rl "s3_pooler_read_exit=$S"
[ "$S" -ne 0 ] && errline s3_pooler_line "$L/s3-gh.err"
export PGHOST PGPORT=5432 PGUSER="postgres.$REF" PGDATABASE=postgres
export PGCONNECT_TIMEOUT=10 PGPASSFILE="$L/empty.pgpass"
export PGSSLMODE=verify-full PGSSLROOTCERT="$ROOT/$CA"
export PGPASSWORD="$DB_PASS"
test -n "$PGHOST" && rl "s3_pooler_host_read=yes" || rl "s3_pooler_host_read=no"
test -s "$PGSSLROOTCERT" && rl "s3_root_present=yes" || rl "s3_root_present=no"
rl "s3_sslmode=$PGSSLMODE"
psql -X -w -At -c 'select 1' > "$L/s3-conn.out" 2>&1
S=$?
rl "s3_conn_exit=$S"
[ "$S" -ne 0 ] && errline s3_conn_line "$L/s3-conn.out"
gate 3 "Step 4 (the read-only preconditions)" \
  's3_pooler_read_exit=0' 's3_pooler_host_read=yes' 's3_root_present=yes' \
  's3_sslmode=verify-full' 's3_conn_exit=0'

# ---- Step 4: the preconditions, read-only -----------------------------------

CUR=4
say "Step 4: the preconditions, read-only"
psql -X -w -At > "$L/s4-history.out" 2> "$L/s4-history.err" <<'SQL'
-- q:history
select version from supabase_migrations.schema_migrations order by version;
SQL
S=$?
rl "s4_history_exit=$S"
if [ "$S" -eq 0 ]; then
  rl "s4_versions=$(paste -sd' ' - < "$L/s4-history.out")"
else
  errline s4_history_line "$L/s4-history.err"
fi

CODE=$(curl -sS -o "$L/s4-health.json" --max-time 20 -w '%{http_code}' \
  "$ORIGIN/api/health" 2> "$L/s4-health.err")
S=$?
rl "s4_health_status=${CODE:-000}"
[ "$S" -ne 0 ] && errline s4_health_line "$L/s4-health.err"
BUILD=$(jq -r '.build // ""' "$L/s4-health.json" 2> /dev/null)
is_sha "$BUILD" && rl "s4_served_build_head=$BUILD" \
  || rl "s4_served_build_head=other"
[ -n "$BUILD" ] && [ "$BUILD" = "$DEPLOY" ] && rl "s4_served_build_ok=yes" \
  || rl "s4_served_build_ok=no"

CODE=$(curl -sS -L -o "$L/s4-page.html" --max-time 20 -w '%{http_code}' \
  "$ORIGIN/" 2> "$L/s4-page.err")
S=$?
rl "s4_page_status=${CODE:-000}"
[ "$S" -ne 0 ] && errline s4_page_line "$L/s4-page.err"
sed -nE 's/^[[:space:]]*env: (\{.*\})[[:space:]]*,?[[:space:]]*$/\1/p' \
  "$L/s4-page.html" 2> /dev/null | head -n 1 > "$L/s4-env.json"
if jq -e 'type == "object"' "$L/s4-env.json" > /dev/null 2>&1; then
  rl "s4_served_env_read=yes"
  SERVED=$(jq -r '.PUBLIC_SUPABASE_PUBLISHABLE_KEY // ""' "$L/s4-env.json")
  [ -n "$SERVED" ] && rl "s4_served_publishable_present=yes" \
    || rl "s4_served_publishable_present=no"
  [ -n "$SERVED" ] && [ "$SERVED" = "$PUB_KEY" ] \
    && rl "s4_served_equals_typed=yes" || rl "s4_served_equals_typed=no"
  SERVED=
  rl "s4_served_retired_name=$(jq -r \
    'if has("PUBLIC_SUPABASE_ANON_KEY") then "present" else "absent" end' \
    "$L/s4-env.json")"
else
  rl "s4_served_env_read=no"
fi
rm -f "$L/s4-page.html" "$L/s4-env.json"

psql -X -w -At > "$L/s4-pre.out" 2> "$L/s4-pre.err" <<'SQL'
-- q:pre
\set ON_ERROR_STOP on
select 's4_rows=' || count(*) from public.storage_config
where key in ('secret_key', 'service_role_key');
select 's4_row=' || key from public.storage_config
where key in ('secret_key', 'service_role_key') order by key;
select 's4_row_shape=' || case when value like 'sb\_secret\_%' then 'sb_secret'
  when value like 'eyJ%' then 'jwt' else 'other' end
from public.storage_config
where key in ('secret_key', 'service_role_key') order by key;
select 's4_pgnet_table=' || case when to_regclass('net._http_response') is null
  then 'absent' else 'present' end;
select 'd_url=' || value from public.storage_config where key = 'supabase_url';
select 'd_behind=' || behind_cloudflare from private.deployment_settings;
select 'd_digest=' || key || ' ' || encode(sha256(convert_to(value, 'UTF8')), 'hex')
from public.storage_config where key in ('secret_key', 'service_role_key');
SQL
S=$?
rl "s4_pre_exit=$S"
[ "$S" -ne 0 ] && errline s4_pre_line "$L/s4-pre.err"
copy_lines s4_ "$L/s4-pre.out"
ROW=$(value_of s4_row)
D=$(sed -n "s/^d_digest=$ROW //p" "$L/s4-pre.out" | head -n 1)
[ -n "$D" ] && [ "$D" = "$(typed_digest)" ] && rl "s4_row_equals_typed=yes" \
  || rl "s4_row_equals_typed=no"
STORAGE_URL=$(dline d_url "$L/s4-pre.out")
case $STORAGE_URL in
  https://*"$REF"*) rl "s4_storage_url_ok=yes" ;;
  *) rl "s4_storage_url_ok=no" ;;
esac
B=$(dline d_behind "$L/s4-pre.out")
rl "s4_behind_cloudflare=${B:-none}"
gate 4 "Step 5 (STORING the secret key)" \
  's4_history_exit=0' 's4_versions=*00006' 's4_health_status=200' \
  's4_served_build_ok=yes' 's4_page_status=200' 's4_served_env_read=yes' \
  's4_served_publishable_present=yes' 's4_served_equals_typed=yes' \
  's4_served_retired_name=absent' 's4_pre_exit=0' 's4_rows=1' \
  's4_row=secret_key|service_role_key' 's4_row_shape=jwt|sb_secret' \
  's4_pgnet_table=present' 's4_storage_url_ok=yes' 's4_behind_cloudflare=true'

# ---- Step 5: the secret key stored ------------------------------------------
if want 5; then

CUR=5
say "Step 5: the secret key stored for the storage cleanup"
if [ "$(value_of s4_row)" = secret_key ] \
  && [ "$(value_of s4_row_equals_typed)" = yes ]; then
  rl "s5_already=yes"
  echo "  The secret_key row already holds the typed key; the bootstrap is"
  echo "  not run."
else
  confirm 5 "Step 5 WRITES staging's database: infra/scripts/bootstrap.sql runs" \
    "with SUPABASE_SECRET_KEY set to the secret key you typed. It overwrites" \
    "the secret_key row of public.storage_config, deletes a row under the" \
    "former key, and writes supabase_url and behind_cloudflare with the" \
    "values step 4 read. The account, project and settings rows are kept."
  PUBLIC_PROJECT_ID=$PID BOOTSTRAP_STORAGE_URL=$STORAGE_URL \
    BOOTSTRAP_BEHIND_CLOUDFLARE=true SUPABASE_SECRET_KEY=$SEC_KEY \
    psql -X -w -f infra/scripts/bootstrap.sql > "$L/s5-boot.out" 2>&1
  S=$?
  rl "s5_bootstrap_exit=$S"
  [ "$S" -ne 0 ] && errline s5_bootstrap_line "$L/s5-boot.out"
fi
psql -X -w -At > "$L/s5-after.out" 2> "$L/s5-after.err" <<'SQL'
-- q:after
\set ON_ERROR_STOP on
select 's5_row_shape=' || coalesce((select case
  when value like 'sb\_secret\_%' then 'sb_secret'
  when value like 'eyJ%' then 'jwt' else 'other' end
  from public.storage_config where key = 'secret_key'), 'absent');
select 's5_former_row=' || case when exists (select 1 from public.storage_config
  where key = 'service_role_key') then 'present' else 'absent' end;
select 'd_digest=' || encode(sha256(convert_to(value, 'UTF8')), 'hex')
from public.storage_config where key = 'secret_key';
select 'd_url=' || value from public.storage_config where key = 'supabase_url';
select 'd_behind=' || behind_cloudflare from private.deployment_settings;
SQL
S=$?
rl "s5_after_exit=$S"
[ "$S" -ne 0 ] && errline s5_after_line "$L/s5-after.err"
copy_lines s5_ "$L/s5-after.out"
D=$(dline d_digest "$L/s5-after.out")
[ -n "$D" ] && [ "$D" = "$(typed_digest)" ] && rl "s5_row_equals_typed=yes" \
  || rl "s5_row_equals_typed=no"
U=$(dline d_url "$L/s5-after.out")
[ -n "$U" ] && [ "$U" = "$STORAGE_URL" ] && rl "s5_storage_url_same=yes" \
  || rl "s5_storage_url_same=no"
B=$(dline d_behind "$L/s5-after.out")
rl "s5_behind_cloudflare=${B:-none}"
psql -X -w -f infra/scripts/check-deployment-settings.sql \
  > "$L/s5-settings.out" 2>&1
S=$?
rl "s5_settings_exit=$S"
[ "$S" -ne 0 ] && errline s5_settings_line "$L/s5-settings.out"
psql -X -w -f infra/scripts/check-seed.sql > "$L/s5-seed.out" 2>&1
S=$?
rl "s5_seed_exit=$S"
[ "$S" -ne 0 ] && errline s5_seed_line "$L/s5-seed.out"
if [ "$(value_of s5_already)" = yes ]; then
  set -- 's5_already=yes'
else
  set -- 's5_confirmed=yes' 's5_bootstrap_exit=0'
fi
gate 5 "Step 6 (the storage round trip)" "$@" \
  's5_after_exit=0' 's5_row_shape=sb_secret' 's5_row_equals_typed=yes' \
  's5_former_row=absent' 's5_storage_url_same=yes' 's5_behind_cloudflare=true' \
  's5_settings_exit=0' 's5_seed_exit=0'

fi

# ---- Step 6: the storage round trip -----------------------------------------
if want 6; then

CUR=6
say "Step 6: the storage round trip through the cleanup trigger"
is_uuid "$PID" || { rl "s6_refused=project_id"; STOPPED=6; exit 1; }
psql -X -w -At > "$L/s6-cand.out" 2> "$L/s6-cand.err" <<SQL
-- q:candidate
select id from public.candidates where project_id = '$PID' order by id limit 1;
SQL
S=$?
rl "s6_candidate_exit=$S"
[ "$S" -ne 0 ] && errline s6_candidate_line "$L/s6-cand.err"
CAND=$(head -n 1 "$L/s6-cand.out")
is_uuid "$CAND" && rl "s6_candidate_read=yes" || rl "s6_candidate_read=no"
NEW=$(uuidgen | tr 'A-F' 'a-f')
OBJ=$PID/candidates/$CAND/$NEW.png
printf '%s' "$OBJ" | grep -Eq "^$UUID_RE/candidates/$UUID_RE/$UUID_RE[.]png\$" \
  && rl "s6_path_admitted=yes" || rl "s6_path_admitted=no"
gate 6 "the upload (WRITES one test object)" \
  's6_candidate_exit=0' 's6_candidate_read=yes' 's6_path_admitted=yes'
confirm 6 "Step 6 WRITES to staging's Storage: one 1x1 PNG is uploaded to" \
  "  public-assets/$OBJ" \
  "with the secret key as apikey alone; public.delete_storage_object is then" \
  "called on it, so the cleanup trigger deletes it through its sb_ branch." \
  "The clean-up deletes it directly if it is still there at the end."
printf '%s' "$PIXEL" | base64 --decode > "$L/pixel.png" 2> /dev/null
(umask 077; printf 'apikey: %s\n' "$SEC_KEY" > "$L/s6.h")
OBJ_LEFT=yes
CODE=$(curl -sS -o "$L/s6-up.json" --max-time 30 -w '%{http_code}' -X POST \
  -H @"$L/s6.h" -H 'Content-Type: image/png' --data-binary @"$L/pixel.png" \
  "$STORAGE_URL/storage/v1/object/public-assets/$OBJ" 2> "$L/s6-up.err")
S=$?
rl "s6_upload_curl_exit=$S"
rl "s6_upload_status=${CODE:-000}"
if [ "$S" -ne 0 ]; then
  errline s6_upload_line "$L/s6-up.err"
elif [ "$CODE" != 200 ]; then
  OBJ_LEFT=no
  errline s6_upload_line "$L/s6-up.json"
fi
if [ "$CODE" = 200 ]; then
  object_rows s6_object_rows_before "$L/s6-before.out"
  psql -X -w -At > "$L/s6-max.out" 2> "$L/s6-max.err" <<'SQL'
-- q:pgnet-max
select coalesce(max(id), 0) from net._http_response;
SQL
  S=$?
  rl "s6_pgnet_max_exit=$S"
  [ "$S" -ne 0 ] && errline s6_pgnet_max_line "$L/s6-max.err"
  BEFORE_ID=$(head -n 1 "$L/s6-max.out")
  case $BEFORE_ID in '' | *[!0-9]*) BEFORE_ID=0 ;; esac
  psql -X -w -At > "$L/s6-del.out" 2> "$L/s6-del.err" <<SQL
-- q:delete
\set ON_ERROR_STOP on
select public.delete_storage_object('public-assets', '$OBJ');
SQL
  S=$?
  rl "s6_delete_call_exit=$S"
  [ "$S" -ne 0 ] && errline s6_delete_call_line "$L/s6-del.err"
  W=$(scrub "$L/s6-del.err" | grep -m 1 WARNING)
  [ -n "$W" ] && rl "s6_delete_warning=$W"
  STATUS=none
  for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
    psql -X -w -At > "$L/s6-wait.out" 2> "$L/s6-wait.err" <<SQL
-- q:pgnet-wait
select 'd_status=' || coalesce(status_code::text, 'none')
from net._http_response where id > $BEFORE_ID order by id limit 1;
select 'd_content=' || coalesce(replace(left(content, 300), E'\n', ' '), '')
from net._http_response where id > $BEFORE_ID order by id limit 1;
select 'd_error=' || coalesce(error_msg, '')
from net._http_response where id > $BEFORE_ID order by id limit 1;
SQL
    WAIT_EXIT=$?
    if grep -q '^d_status=' "$L/s6-wait.out"; then
      STATUS=$(dline d_status "$L/s6-wait.out")
      break
    fi
    sleep 2
  done
  rl "s6_wait_exit=$WAIT_EXIT"
  [ "$WAIT_EXIT" -ne 0 ] && errline s6_wait_line "$L/s6-wait.err"
  rl "s6_delete_status=$STATUS"
  if [ "$STATUS" != 200 ]; then
    { dline d_content "$L/s6-wait.out"; dline d_error "$L/s6-wait.out"; } \
      > "$L/s6-content.txt"
    X=$(scrub "$L/s6-content.txt" | head -n 1)
    rl "s6_delete_line=${X:-(no response row after 30 s)}"
  fi
  object_rows s6_object_rows_after "$L/s6-after.out"
  N=$(head -n 1 "$L/s6-after.out")
  if [ "$N" = 0 ]; then
    rl "s6_object_gone=yes"
    OBJ_LEFT=no
    rm -f "$L/s6.h"
  else
    rl "s6_object_gone=no"
  fi
fi
gate 6 "Step 7 (the send-email dry run, D-04)" \
  's6_confirmed=yes' 's6_upload_curl_exit=0' 's6_upload_status=200' \
  's6_object_rows_before_exit=0' 's6_object_rows_before=1' \
  's6_pgnet_max_exit=0' 's6_delete_call_exit=0' 's6_wait_exit=0' \
  's6_delete_status=200' 's6_object_gone=yes'

fi

# ---- Step 7: the send-email dry run (D-04) ----------------------------------
if want 7; then

CUR=7
say "Step 7: the send-email dry run, only for an existing holder (D-04)"
psql -X -w -At > "$L/s7-holders.out" 2> "$L/s7-holders.err" <<SQL
-- q:holders
\set ON_ERROR_STOP on
select count(distinct g.user_id) from public.grants g
join public.projects p on p.id = '$PID'
where 'project.edit_entities'
    = any (public.grant_role_permissions(g.scope, g.role, g.target_type))
  and (g.scope = 'global'
    or (g.scope = 'account' and g.target_id = p.account_id)
    or (g.scope = 'project' and g.target_id = p.id));
SQL
S=$?
rl "s7_holders_exit=$S"
[ "$S" -ne 0 ] && errline s7_holders_line "$L/s7-holders.err"
N=$(head -n 1 "$L/s7-holders.out")
case $N in '' | *[!0-9]*) N=none ;; esac
rl "s7_holders=$N"
if [ "$N" = 0 ]; then
  rl "s7_send_email=skipped"
  rl "s7_skip_reason=no user holds project.edit_entities on the project," \
    "and D-04 grants none for this check"
  echo "  The dry run is skipped; nothing was granted."
  gate 7 "Step 8 (the probe)" 's7_holders_exit=0' 's7_send_email=skipped'
elif [ "$N" != none ]; then
  echo "  $N user(s) hold project.edit_entities on the project. Type one"
  echo "  such administrator's sign-in address and password; nothing is"
  echo "  echoed, and neither is printed or kept."
  printf 'address: '
  read -rs ADMIN_ADDR <&3 || ADMIN_ADDR=
  echo
  printf 'password: '
  read -rs ADMIN_PASS <&3 || ADMIN_PASS=
  echo
  (umask 077; printf 'apikey: %s\n' "$PUB_KEY" > "$L/s7-pub.h")
  CODE=$(ADMIN_ADDR=$ADMIN_ADDR ADMIN_PASS=$ADMIN_PASS \
    jq -n '{email: env.ADMIN_ADDR, password: env.ADMIN_PASS}' \
    | curl -sS -o "$L/s7-token.json" --max-time 20 -w '%{http_code}' -X POST \
      -H @"$L/s7-pub.h" -H 'Content-Type: application/json' --data-binary @- \
      "https://$REF.supabase.co/auth/v1/token?grant_type=password" \
      2> "$L/s7-signin.err")
  S=$?
  unset ADMIN_ADDR ADMIN_PASS
  rl "s7_signin_curl_exit=$S"
  rl "s7_signin_status=${CODE:-000}"
  if [ "$CODE" = 200 ]; then
    ADMIN_ID=$(jq -r '.user.id // ""' "$L/s7-token.json" 2> /dev/null)
    (umask 077
     { printf 'apikey: %s\n' "$PUB_KEY"
       jq -r '"Authorization: Bearer \(.access_token)"' "$L/s7-token.json"
     } > "$L/s7-call.h" 2> /dev/null)
    rm -f "$L/s7-token.json"
    jq -n --arg pid "$PID" --arg uid "$ADMIN_ID" '{
      templates: {en: {subject: "Dry run", body: "Dry run"}},
      recipient_user_ids: [$uid], project_id: $pid, dry_run: true}' \
      > "$L/s7-body.json"
    CODE=$(curl -sS -o "$L/s7-answer.json" --max-time 30 -w '%{http_code}' \
      -X POST -H @"$L/s7-call.h" -H 'Content-Type: application/json' \
      --data-binary @"$L/s7-body.json" \
      "https://$REF.supabase.co/functions/v1/send-email" 2> "$L/s7-call.err")
    S=$?
    rl "s7_send_email_curl_exit=$S"
    rl "s7_send_email=${CODE:-000}"
    rl "s7_dry_run_answer=$(jq -r \
      'if .success == true and .dry_run == true then "yes" else "no" end' \
      "$L/s7-answer.json" 2> /dev/null || echo no)"
    rl "s7_dry_run_results=$(jq -r '.results | length' "$L/s7-answer.json" \
      2> /dev/null || echo none)"
    if [ "$S" -ne 0 ]; then
      errline s7_send_email_line "$L/s7-call.err"
    elif [ "$CODE" != 200 ]; then
      errline s7_send_email_line "$L/s7-answer.json"
    fi
    rm -f "$L/s7-answer.json"
    CODE=$(curl -sS -o /dev/null --max-time 20 -w '%{http_code}' -X POST \
      -H @"$L/s7-call.h" "https://$REF.supabase.co/auth/v1/logout" \
      2> /dev/null)
    rl "s7_signout_status=${CODE:-000}"
    ADMIN_ID=
  elif [ "$S" -ne 0 ]; then
    errline s7_signin_line "$L/s7-signin.err"
  else
    errline s7_signin_line "$L/s7-token.json"
  fi
  rm -f "$L/s7-token.json" "$L/s7-call.h" "$L/s7-pub.h" "$L/s7-body.json"
  gate 7 "Step 8 (the probe)" 's7_holders_exit=0' 's7_signin_status=200' \
    's7_send_email=200' 's7_dry_run_answer=yes' 's7_dry_run_results=1' \
    's7_signout_status=204'
else
  gate 7 "Step 8 (the probe)" 's7_holders_exit=0' 's7_holders=[0-9]*'
fi

fi

# ---- Step 8: the probe and the functions' key source ------------------------
if want 8; then

CUR=8
say "Step 8: the probe, and the key source the deployed functions logged"
SUPABASE_ACCESS_TOKEN=$TOKEN SUPABASE_PUBLISHABLE_KEY=$PUB_KEY \
  node infra/scripts/probe-hosted.mjs --root infra/envs/staging/supabase \
  > "$L/s8-probe.out" 2> "$L/s8-probe.err"
S=$?
rl "s8_probe_exit=$S"
rl "s8_probe_passed=$(grep -c '^PASS ' "$L/s8-probe.out")"
rl "s8_probe_failed=$(grep -c '^FAIL ' "$L/s8-probe.out")"
grep -E '^(FAIL|COULD NOT RUN) ' "$L/s8-probe.out" > "$L/s8-bad.txt"
scrub "$L/s8-bad.txt" > "$L/s8-bad-scrubbed.txt"
while IFS= read -r x; do rl "s8_probe_line=$x"; done < "$L/s8-bad-scrubbed.txt"
[ "$S" -ne 0 ] && [ ! -s "$L/s8-bad-scrubbed.txt" ] \
  && errline s8_probe_line "$L/s8-probe.err"
NOTE=$(grep -m 1 '^NOTE key-model:' "$L/s8-probe.out")
case $NOTE in
  *'legacy keys enabled'*) X=enabled ;;
  *'legacy keys disabled'*) X=disabled ;;
  *'legacy keys endpoint gone'*) X=gone ;;
  *'legacy keys not read'*) X=unread ;;
  *) X=none ;;
esac
rl "s8_legacy_state=$X"

SINCE=$(gh run list --workflow deploy.yml --branch deploy/staging \
  --json createdAt,headSha --limit 50 2> /dev/null \
  | jq -r --arg c "$DEPLOY" \
    '[.[] | select(.headSha == $c) | .createdAt] | min // ""' 2> /dev/null)
if [ -n "$SINCE" ]; then
  rl "s8_logs_since=deploy-run"
else
  SINCE=$(date -u -v-24H +%Y-%m-%dT%H:%M:%SZ 2> /dev/null \
    || date -u -d '-24 hours' +%Y-%m-%dT%H:%M:%SZ)
  rl "s8_logs_since=24h"
fi
UNTIL=$(date -u +%Y-%m-%dT%H:%M:%SZ)
Q="select event_message from function_logs"
Q="$Q where event_message like '%[api-keys] the secret key is read from%'"
Q="$Q order by timestamp desc limit 200"
(umask 077; printf 'Authorization: Bearer %s\n' "$TOKEN" > "$L/s8-mgmt.h")
CODE=$(curl -sS -G -o "$L/s8-logs.json" --max-time 30 -w '%{http_code}' \
  -H @"$L/s8-mgmt.h" --data-urlencode "sql=$Q" \
  --data-urlencode "iso_timestamp_start=$SINCE" \
  --data-urlencode "iso_timestamp_end=$UNTIL" \
  "https://api.supabase.com/v1/projects/$REF/analytics/endpoints/logs.all" \
  2> "$L/s8-logs.err")
S=$?
rm -f "$L/s8-mgmt.h"
rl "s8_logs_curl_exit=$S"
rl "s8_logs_status=${CODE:-000}"
if [ "$S" -ne 0 ]; then
  errline s8_logs_line "$L/s8-logs.err"
elif [ "$CODE" != 200 ]; then
  errline s8_logs_line "$L/s8-logs.json"
fi
SRC=unreadable
if [ "$CODE" = 200 ] \
  && jq -e '(.error // null) == null' "$L/s8-logs.json" > /dev/null 2>&1; then
  ND=$(jq '[.result[]? | .event_message // "" | select(contains(
    "the secret key is read from SUPABASE_SECRET_KEYS"))] | length' \
    "$L/s8-logs.json" 2> /dev/null)
  NL=$(jq '[.result[]? | .event_message // "" | select(contains(
    "the secret key is read from SUPABASE_SERVICE_ROLE_KEY"))] | length' \
    "$L/s8-logs.json" 2> /dev/null)
  rl "s8_source_lines_dictionary=${ND:-none}"
  rl "s8_source_lines_legacy=${NL:-none}"
  if [ "${NL:-0}" -gt 0 ] 2> /dev/null; then
    SRC=legacy
  elif [ "${ND:-0}" -gt 0 ] 2> /dev/null; then
    SRC=dictionary
  fi
fi
rm -f "$L/s8-logs.json"
rl "s8_function_source=$SRC"
if [ "$SRC" = legacy ]; then
  echo "  A deployed function logged that it reads the secret key from"
  echo "  SUPABASE_SERVICE_ROLE_KEY, the legacy fallback. It would break when"
  echo "  the legacy keys are disabled, so the sitting stops here."
  STOPPED=8
  exit 1
fi
if [ "$SRC" = unreadable ]; then
  rl "s8_source_note=script B proves the source by a call straight after its apply"
fi
gate 8 "Step 9 (the deploy run)" \
  's8_probe_exit=0' 's8_probe_failed=0' 's8_legacy_state=enabled' \
  's8_function_source=dictionary|unreadable'

fi

# ---- Step 9: the deploy run that repeats the smoke --------------------------
if want 9; then

CUR=9
say "Step 9: the deploy run that repeats the smoke"
gh api 'repos/{owner}/{repo}/git/ref/heads/deploy/staging' --jq .object.sha \
  > "$L/s9-head.out" 2> "$L/s9-head.err"
S=$?
rl "s9_branch_read_exit=$S"
[ "$S" -ne 0 ] && errline s9_branch_line "$L/s9-head.err"
[ "$(head -n 1 "$L/s9-head.out")" = "$DEPLOY" ] && rl "s9_branch_head_ok=yes" \
  || rl "s9_branch_head_ok=no"
gh run list --workflow deploy.yml --branch deploy/staging \
  --json databaseId,headSha,status --limit 20 \
  > "$L/s9-runs.json" 2> "$L/s9-runs.err"
S=$?
rl "s9_runs_read_exit=$S"
[ "$S" -ne 0 ] && errline s9_runs_line "$L/s9-runs.err"
OPEN=$(jq -r --arg c "$DEPLOY" '[.[] | select(.headSha == $c and (.status
  | IN("queued", "in_progress", "waiting", "pending", "requested")))]
  | .[0].databaseId // ""' "$L/s9-runs.json" 2> /dev/null)
gate 9 "the dispatch" \
  's9_branch_read_exit=0' 's9_branch_head_ok=yes' 's9_runs_read_exit=0'
if [ -n "$OPEN" ]; then
  rl "s9_already=yes"
  rl "s9_run_id=$OPEN"
  rl "s9_run_head=$DEPLOY"
  echo "  A run of deploy.yml for the deploy commit is already open; nothing"
  echo "  is dispatched."
  gate 9 "the end of the sitting" 's9_already=yes' 's9_run_id=[0-9]*' \
    "s9_run_head=$DEPLOY"
else
  MAXID=$(jq '[.[].databaseId] | max // 0' "$L/s9-runs.json" 2> /dev/null)
  case $MAXID in '' | *[!0-9]*) MAXID=0 ;; esac
  confirm 9 "Step 9 STARTS a deploy run: gh workflow run deploy.yml" \
    "--ref deploy/staging. It deploys the commit already served again and" \
    "runs the deployed smoke against the switched values. Its deploy job" \
    "waits for the staging environment's approval, given in the GitHub UI."
  gh workflow run deploy.yml --ref deploy/staging > "$L/s9-dispatch.out" 2>&1
  S=$?
  rl "s9_dispatch_exit=$S"
  [ "$S" -ne 0 ] && errline s9_dispatch_line "$L/s9-dispatch.out"
  RUN=
  RHEAD=
  if [ "$S" -eq 0 ]; then
    for i in 1 2 3 4 5 6 7 8 9 10; do
      sleep 3
      gh run list --workflow deploy.yml --branch deploy/staging \
        --event workflow_dispatch --json databaseId,headSha --limit 5 \
        > "$L/s9-new.json" 2> /dev/null
      RUN=$(jq -r --argjson m "$MAXID" '[.[] | select(.databaseId > $m)]
        | sort_by(.databaseId) | last | .databaseId // ""' \
        "$L/s9-new.json" 2> /dev/null)
      if [ -n "$RUN" ]; then
        RHEAD=$(jq -r --argjson r "$RUN" \
          '.[] | select(.databaseId == $r) | .headSha' "$L/s9-new.json")
        break
      fi
    done
  fi
  rl "s9_run_id=${RUN:-none}"
  is_sha "$RHEAD" && rl "s9_run_head=$RHEAD" || rl "s9_run_head=none"
  gate 9 "the end of the sitting" 's9_confirmed=yes' 's9_dispatch_exit=0' \
    's9_run_id=[0-9]*' "s9_run_head=$DEPLOY"
fi

fi

say "The sitting is complete"
echo "While the legacy keys are enabled, the cleanup row can be put back on"
echo "the legacy service-role JWT: run infra/scripts/bootstrap.sql again, as"
echo "Step 20 of infra/envs/staging/supabase/README.md runs it, with"
echo "SUPABASE_SECRET_KEY set to that JWT; the trigger then takes its JWT"
echo "branch. Script B disables the legacy keys only after this sitting."

CUR=10
DONE=yes
exit 0
