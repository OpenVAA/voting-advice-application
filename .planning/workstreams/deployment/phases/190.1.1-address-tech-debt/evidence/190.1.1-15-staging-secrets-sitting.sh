#!/usr/bin/env bash
# The staging secrets sitting of phase 190.1.1 (plan 15; run by plans 18 and
# 21). Its read-only mode, --check-root, reads every precondition of a
# rotation and a fresh plan of the staging Supabase root, and with --probe
# runs the conformance probe.
#
# Run it at the repository root, or from any directory:
#   bash <path to this file> --attempt ID --check-root [--probe]
#     [--tree-commit SHA] [--secrets-file F]
#
# After each step the script checks the named lines against what the step
# must print and goes on by itself when all match; a gate whose lines differ
# stops the sitting. No gate asks, and nothing is retried.
#
# Steps:
#   0   the tools: terraform 1.17, aws, psql 16 or later, Node 24, jq, curl,
#       openssl, shasum, git, caffeinate, gh signed in;
#       GODEBUG=asyncpreemptoff=1 is exported before the first Terraform
#       command (the workstation's Terraform is the x86 build under Rosetta).
#       Reads only.
#   1   the target, from the tracked files at the tree commit: the staging
#       Supabase root's project ref, project id and public origin; the AWS
#       root's account, region, parameter path, cluster and service. HEAD and
#       the tree commit (--tree-commit, by default HEAD when the sitting
#       starts) are recorded, and a detached Git worktree of the tree commit
#       is made in the temporary directory, its provider lock files made
#       read-only. Every Terraform command and the probe run in that
#       worktree, so no uncommitted edit of the shared tree reaches a plan.
#       Reads only.
#   2   the secrets: the access token and the database password, from the
#       secrets file or typed without echo. Reads only.
#   3   the connection: the session pooler's host from the staging GitHub
#       environment's variable SUPABASE_POOLER_HOST, a mode-600 password
#       file, one select 1 under verify-full against the committed root; the
#       AWS session, whose account must be the AWS root's; the Supabase
#       root's other sensitive variables where the runbook keeps them (the
#       SMTP user and password from the dns-mail root's outputs, the identity
#       provider's decryption keys and the callback secret from their
#       parameters); terraform init of the staging Supabase root. Reads only.
#   4   the prechecks, read-only: /api/health answering 200, the build it
#       serves recorded; no deploy.yml or destroy.yml run queued or running;
#       the staging environment's secrets listing SUPABASE_DB_PASSWORD (names
#       only); a fresh plan of the Supabase root with -detailed-exitcode,
#       whose changed addresses are recorded; and two calls of identity-callback
#       with an empty JSON body, one with the parameter's value in
#       x-identity-callback-secret (expected 400 bad_request) and one with a
#       random wrong value (expected 401 refused). With --probe, the
#       conformance probe runs with the publishable key the served page
#       inlines and the PG* connection. --check-root ends here and never
#       writes; a plan that reads a change stops it, naming the addresses.
#
# --secrets-file F runs the sitting unattended: the access token and the
# database password come from F (NAME=value lines, mode 600 or 400, never
# inside the tree unless Git ignores it, read only through secret_from_file),
# and every write confirmation is answered y.
#
# Secrets live only in this script's process and reach a command only
# through its environment, standard input or a mode-600 file in a umask 077
# temporary directory; none is printed. A saved plan holds sensitive values
# and lives only in that directory. The clean-up runs on every exit, an
# interrupt too: the worktree and the temporary directory are removed, and
# the reply is printed, copied to the clipboard, and saved to
# tmp/190.1.1/staging-secrets-reply-<attempt>-<UTC time>.txt (Git ignores
# tmp/).
#
# SITTING_TTY and SITTING_ROOT replace the terminal and the repository root
# for the self-test; an operator sets neither.

usage() {
  echo "usage: bash $0 --attempt ID --check-root [--probe]" >&2
  echo "         [--tree-commit SHA] [--secrets-file F]" >&2
  exit 2
}

ATTEMPT=
MODE=
PROBE=no
TREE_COMMIT=
SECRETS_FILE=
while [ $# -gt 0 ]; do
  case $1 in
    --check-root) MODE=check; shift; continue ;;
    --probe) PROBE=yes; shift; continue ;;
  esac
  [ $# -ge 2 ] || usage
  case $1 in
    --attempt) ATTEMPT=$2 ;;
    --tree-commit) TREE_COMMIT=$2 ;;
    --secrets-file) SECRETS_FILE=$2 ;;
    *) usage ;;
  esac
  shift 2
done
case $ATTEMPT in '' | *[!A-Za-z0-9.]*) usage ;; esac
[ "$MODE" = check ] || usage
case $TREE_COMMIT in *[!0-9a-f]*) usage ;; esac

export LC_ALL=C
umask 077
if [ -n "${SITTING_ROOT:-}" ]; then
  ROOT=$SITTING_ROOT
else
  ROOT=$(cd "$(dirname "$0")" && git rev-parse --show-toplevel) || exit 2
fi
cd "$ROOT" || exit 2

UNATTENDED=no
if [ -n "$SECRETS_FILE" ]; then
  UNATTENDED=yes
  [ -f "$SECRETS_FILE" ] && [ -r "$SECRETS_FILE" ] \
    || { echo "cannot read the secrets file" >&2; exit 2; }
  case $(stat -f %Lp "$SECRETS_FILE" 2> /dev/null || stat -c %a "$SECRETS_FILE") in
    600 | 400) ;;
    *) echo "the secrets file must be mode 600 or 400" >&2; exit 2 ;;
  esac
  case $(cd "$(dirname "$SECRETS_FILE")" && pwd -P)/ in
    "$(cd "$ROOT" && pwd -P)"/*)
      git -C "$ROOT" check-ignore -q "$SECRETS_FILE" \
        || { echo "the secrets file is inside the tree and not ignored" >&2; exit 2; } ;;
  esac
  exec 3< /dev/null
else
  TTY=${SITTING_TTY:-/dev/tty}
  exec 3< "$TTY" || { echo "cannot read the terminal $TTY" >&2; exit 2; }
fi

# secret_from_file NAME: the value of NAME= in the secrets file, or nothing.
secret_from_file() {
  local line
  while IFS= read -r line || [ -n "$line" ]; do
    case $line in "$1="*) printf '%s' "${line#*=}"; return 0 ;; esac
  done < "$SECRETS_FILE"
}
# The script's own output, kept on 4 and 5: an interrupt during a function
# whose output goes to a log runs the traps with that log as the output.
exec 4>&1 5>&2

T=infra/envs/staging/supabase
DNS_MAIL=infra/envs/staging/dns-mail
SB_VARS=$T/terraform.tfvars
AWS_VARS=infra/envs/staging/aws/terraform.tfvars
CA=infra/certs/supabase-root-2021-ca.crt
FS_ADDR=module.supabase.supabase_edge_function_secrets.this
REPO=OpenVAA/voting-advice-application
REPLY_DIR=$ROOT/tmp/190.1.1
REPLY_BASE=staging-secrets-reply

# Only the values this script sets reach Terraform, psql and the probe.
for v in $(compgen -e); do
  case $v in
    SUPABASE_* | TF_VAR_* | TF_CLI_ARGS* | PG* | PROBE_*) unset "$v" ;;
  esac
done
unset PUBLIC_PROJECT_ID

L=$(mktemp -d "${TMPDIR:-/tmp}/openvaa-sitting.XXXXXX") || exit 2
: > "$L/reply.txt"
W=$L/tree
CUR=0
STOPPED=
DONE=
NEEDS=
TOKEN=
DB_PASS=
SMTP_USER=
SMTP_PASS=
IDP_JWKS=
CALLBACK_VALUE=
SERVED=
WRONG=

rl() {
  printf '%s\n' "$*" >> "$L/reply.txt"
  printf '  %s\n' "$*"
}

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

step() {
  CUR=$1
  printf '%s\n' "$1" > "$L/step"
  say "Step $1: $2"
}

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
  x=$(scrub "$2" | grep -m 1 -E '^(│ )?Error ')
  [ -n "$x" ] || x=$(scrub "$2" | grep -m 1 -i -E 'error|fail|denied|not found|refus|fatal|gone|removed')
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
# not match). Goes on when every line matches; otherwise the sitting stops.
gate() {
  local step=$1 next=$2 bad=0 e name pat val ok
  shift 2
  echo
  echo "---- Step $step: check ----"
  for e in "$@"; do
    name=${e%%=*}
    pat=${e#*=}
    val=$(value_of "$name")
    if [ "$val" = $'\001' ]; then
      printf '  \033[31mx %s  (not printed; must be %s)\033[0m\n' "$name" "$pat"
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
  printf '  \033[31m%s line(s) differ. The sitting stops here.\033[0m\n' "$bad"
  STOPPED=$step
  exit 1
}

# worktree_remove: the detached worktree of the tree commit, removed with
# everything Terraform wrote into it.
worktree_remove() {
  [ -d "$W" ] || return 0
  git -C "$ROOT" worktree remove --force "$W" > /dev/null 2>&1
  rm -rf "$W"
  git -C "$ROOT" worktree prune > /dev/null 2>&1
}

finish() {
  trap - EXIT INT TERM
  exec 1>&4 2>&5
  [ -z "$STOPPED" ] && [ "$DONE" != yes ] && STOPPED=$CUR
  local body gone=no wt=no stamp reply n=1
  [ -n "$NEEDS" ] && rl "needs=$NEEDS"
  unset TOKEN DB_PASS SMTP_USER SMTP_PASS IDP_JWKS CALLBACK_VALUE SERVED WRONG
  worktree_remove
  [ -d "$W" ] || wt=yes
  body=$(test -s "$L/reply.txt" && sed 's/^/answer_/' "$L/reply.txt")
  test -n "$L" && rm -rf "$L" && gone=yes
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  mkdir -p "$REPLY_DIR"
  reply=$REPLY_DIR/$REPLY_BASE-$ATTEMPT-$stamp.txt
  while [ -e "$reply" ]; do
    n=$((n + 1))
    reply=$REPLY_DIR/$REPLY_BASE-$ATTEMPT-$stamp-$n.txt
  done
  {
    echo "answer_attempt=$ATTEMPT"
    [ -n "$body" ] && printf '%s\n' "$body"
    echo "answer_worktree_removed=$wt"
    echo "answer_temp_removed=$gone"
    [ -n "$STOPPED" ] && echo "answer_stopped_at=$STOPPED"
  } > "$reply"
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

tfvar() {
  sed -n "s/^$1 *= *\"\([^\"]*\)\".*/\1/p" "$2" | head -n 1
}

is_sha() {
  printf '%s' "$1" | grep -Eq '^[0-9a-f]{40}$'
}

# copy_lines PREFIX FILE: the lines of FILE that begin PREFIX, as reply
# lines.
copy_lines() {
  local x
  grep "^$1" "$2" > "$L/copy.txt" 2> /dev/null
  while IFS= read -r x; do rl "$x"; done < "$L/copy.txt"
}

# pgpass_write FILE VALUE: a password file for every host, port, database
# and user, holding VALUE with : and \ escaped.
pgpass_write() {
  local v=$2
  v=${v//\\/\\\\}
  v=${v//:/\\:}
  printf '*:*:*:*:%s\n' "$v" > "$1"
}

# db_try VALUE: whether select 1 over the pooler connects with VALUE.
db_try() {
  pgpass_write "$L/try.pgpass" "$1"
  PGPASSFILE=$L/try.pgpass psql -X -w -At -c 'select 1' > "$L/try.out" 2>&1
  local s=$?
  rm -f "$L/try.pgpass"
  return $s
}

# tf DIR ARGS: terraform in DIR of the worktree, with the access token and
# the Supabase root's sensitive variables in its environment and nowhere
# else.
tf() {
  local d=$1
  shift
  SUPABASE_ACCESS_TOKEN=$TOKEN TF_VAR_database_password=$DB_PASS \
    TF_VAR_smtp_user=$SMTP_USER TF_VAR_smtp_password=$SMTP_PASS \
    TF_VAR_identity_provider_decryption_jwks=$IDP_JWKS \
    TF_VAR_identity_callback_server_secret=$CALLBACK_VALUE \
    TF_IN_AUTOMATION=1 TF_INPUT=0 \
    terraform -chdir="$W/$d" "$@"
}

# The facts of a plan, from its JSON: the resources whose action is not
# no-op, their addresses (sorted) and actions, and for the function secrets
# resource whether its secret names after equal those before and which
# secrets change value. Only names are printed.
FACTS_JQ='
def obj: if type == "object" then . else {} end;
def secs($s): if ($s | type) == "array"
  then ($s | map(select(type == "object" and has("name") and has("value")))
    | map({key: (.name | tostring), value: .value}) | from_entries)
  else null end;
[.resource_changes[]? | select(.change.actions != ["no-op"])] as $c
| ([.resource_changes[]? | select(.address == $a)][0]) as $r
| (if $r == null then null else secs($r.change.before | obj | .secrets) end) as $b
| (if $r == null then null else secs($r.change.after | obj | .secrets) end) as $f
| "\($p)_changed_resources=\($c | length)",
  "\($p)_changed_address=\(if ($c | length) == 0 then "none"
    else ($c | map(.address) | sort | join(" ")) end)",
  "\($p)_actions=\(if ($c | length) == 0 then "none"
    else ($c | map(.change.actions | join("-")) | unique | join(" ")) end)",
  "\($p)_names_kept=\(if $b == null or $f == null then "unread"
    elif ($b | keys) == ($f | keys) then "yes" else "no" end)",
  "\($p)_changed_secret_names=\(if $b == null or $f == null then "unread"
    else ([($b + $f) | keys[] | select($b[.] != $f[.])] | unique
      | if length == 0 then "none" else join(",") end) end)"'

# plan_facts PREFIX PLANFILE: the facts of a saved plan as reply lines. The
# JSON goes through the pipe into jq and is never printed or kept.
plan_facts() {
  local p=$1 s1 s2
  tf "$T" show -json "$2" 2> "$L/$p-show.err" \
    | jq -r --arg a "$FS_ADDR" --arg p "$p" "$FACTS_JQ" \
      > "$L/$p-facts.txt" 2> "$L/$p-jq.err"
  s1=${PIPESTATUS[0]} s2=${PIPESTATUS[1]}
  rl "${p}_show_exit=$s1"
  [ "$s1" -ne 0 ] && errline "${p}_show_line" "$L/$p-show.err"
  rl "${p}_facts_exit=$s2"
  [ "$s2" -ne 0 ] && errline "${p}_facts_line" "$L/$p-jq.err"
  copy_lines "${p}_" "$L/$p-facts.txt"
  rm -f "$L/$p-facts.txt"
}

# tf_plan PREFIX PLANFILE: a plan of the Supabase root saved to PLANFILE,
# with -detailed-exitcode; its exit and, for 0 or 2, its facts.
tf_plan() {
  local p=$1 s
  tf "$T" plan -input=false -no-color -lock-timeout=60s -detailed-exitcode \
    -out="$2" > "$L/$p-plan.log" 2>&1
  s=$?
  rl "${p}_plan_exit=$s"
  case $s in
    0 | 2) plan_facts "$p" "$2" ;;
    *) errline "${p}_plan_line" "$L/$p-plan.log" ;;
  esac
}

# id_call NAME VALUE: one call of identity-callback with an empty JSON body
# and VALUE in x-identity-callback-secret, from a mode-600 header file;
# prints "<status> <result>".
id_call() {
  local code res
  printf 'x-identity-callback-secret: %s\n' "$2" > "$L/$1.h"
  code=$(curl -sS -o "$L/$1.json" --max-time 20 -w '%{http_code}' -X POST \
    -H @"$L/$1.h" -H 'Content-Type: application/json' --data-binary '{}' \
    "$IDCB_URL" 2> "$L/$1.err")
  res=$(jq -r '.result // "none"' "$L/$1.json" 2> /dev/null | tr -cd 'a-z_' \
    | cut -c 1-30)
  rm -f "$L/$1.h" "$L/$1.json"
  printf '%s %s' "${code:-000}" "${res:-none}"
}

served_key() {
  sed -nE 's/^[[:space:]]*env: (\{.*\})[[:space:]]*,?[[:space:]]*$/\1/p' "$1" \
    2> /dev/null | head -n 1 | jq -r '.PUBLIC_SUPABASE_PUBLISHABLE_KEY // ""' \
    2> /dev/null
}

shape_word() {
  case $1 in
    '') echo empty ;;
    sb_publishable_?*) echo publishable ;;
    sb_secret_?*) echo secret ;;
    *) echo other ;;
  esac
}

# ---- Step 0: the tools ------------------------------------------------------

step 0 "the tools"
export GODEBUG=asyncpreemptoff=1
rl "s0_mode=$MODE"
TF_VERSION=$(terraform version 2> /dev/null | head -n 1 | sed -n 's/^Terraform //p')
rl "s0_terraform=${TF_VERSION:-none}"
rl "s0_godebug=$GODEBUG"
PSQL_MAJOR=$(psql --version 2> /dev/null | sed -E 's/[^0-9]*([0-9]+).*/\1/')
rl "s0_psql_major=${PSQL_MAJOR:-none}"
NODE_MAJOR=$(node --version 2> /dev/null | cut -d. -f1)
rl "s0_node=${NODE_MAJOR:-none}"
for t in aws jq curl openssl shasum git caffeinate; do
  command -v "$t" > /dev/null && rl "s0_$t=yes" || rl "s0_$t=no"
done
gh auth status > /dev/null 2>&1 && rl "s0_gh_signed_in=yes" \
  || rl "s0_gh_signed_in=no"
printf '%s' "$ATTEMPT" | grep -Eq '^[0-9]{8}T[0-9]{6}Z[.][0-9a-f]{4,40}$' \
  && rl "s0_attempt_shape=ok" || rl "s0_attempt_shape=bad"
if [ -z "$TREE_COMMIT" ] || is_sha "$TREE_COMMIT"; then
  rl "s0_tree_commit_shape=ok"
else
  rl "s0_tree_commit_shape=bad"
fi
rl "s0_unattended=$UNATTENDED"
gate 0 "Step 1 (the target)" \
  's0_terraform=v1.17.*' 's0_godebug=asyncpreemptoff=1' \
  's0_psql_major=1[6-9]|[2-9][0-9]' 's0_node=v24' 's0_aws=yes' 's0_jq=yes' \
  's0_curl=yes' 's0_openssl=yes' 's0_shasum=yes' 's0_git=yes' \
  's0_caffeinate=yes' 's0_gh_signed_in=yes' 's0_attempt_shape=ok' \
  's0_tree_commit_shape=ok'

# ---- Step 1: the target and the worktree ------------------------------------

step 1 "the target, HEAD, the tree commit and its worktree"
HEAD_SHA=$(git -C "$ROOT" rev-parse HEAD 2> /dev/null)
is_sha "$HEAD_SHA" && rl "s1_head=$HEAD_SHA" || rl "s1_head=none"
[ -n "$TREE_COMMIT" ] || TREE_COMMIT=$HEAD_SHA
if is_sha "$TREE_COMMIT" \
  && git -C "$ROOT" cat-file -e "$TREE_COMMIT^{commit}" 2> /dev/null; then
  rl "s1_tree_commit=$TREE_COMMIT"
else
  rl "s1_tree_commit=none"
fi
git -C "$ROOT" -c core.hooksPath=/dev/null worktree add --detach "$W" \
  "$TREE_COMMIT" > "$L/s1-worktree.log" 2>&1
S=$?
rl "s1_worktree_exit=$S"
[ "$S" -ne 0 ] && errline s1_worktree_line "$L/s1-worktree.log"
[ "$(git -C "$W" rev-parse HEAD 2> /dev/null)" = "$TREE_COMMIT" ] \
  && rl "s1_worktree_at_tree_commit=yes" || rl "s1_worktree_at_tree_commit=no"
N=0
for d in "$T" "$DNS_MAIL"; do
  if [ -f "$W/$d/.terraform.lock.hcl" ]; then
    chmod a-w "$W/$d/.terraform.lock.hcl" && N=$((N + 1))
  fi
done
rl "s1_lock_files_read_only=$N"
REF=$(tfvar project_ref "$W/$SB_VARS")
PID=$(tfvar public_project_id "$W/$SB_VARS")
ORIGIN=$(tfvar public_origin "$W/$SB_VARS")
ACCOUNT_WANT=$(tfvar aws_account_id "$W/$AWS_VARS")
REGION=$(tfvar aws_region "$W/$AWS_VARS")
PARAMETER_PATH=$(tfvar parameter_path "$W/$AWS_VARS")
CLUSTER=$(tfvar name_prefix "$W/$AWS_VARS")-$(tfvar environment "$W/$AWS_VARS")
SERVICE=$CLUSTER-frontend
CB_PARAM=$PARAMETER_PATH/IDENTITY_CALLBACK_SERVER_SECRET
rl "s1_project_ref=${REF:-none}"
rl "s1_project_id=${PID:-none}"
rl "s1_public_origin=${ORIGIN:-none}"
rl "s1_region=${REGION:-none}"
rl "s1_parameter_path=${PARAMETER_PATH:-none}"
test -n "$ACCOUNT_WANT" && rl "s1_account_read=yes" || rl "s1_account_read=no"
rl "s1_service=$CLUSTER $SERVICE"
IDCB_URL="https://$REF.supabase.co/functions/v1/identity-callback"
gate 1 "Step 2 (the secrets)" \
  's1_head=[0-9a-f]*' 's1_tree_commit=[0-9a-f]*' 's1_worktree_exit=0' \
  's1_worktree_at_tree_commit=yes' 's1_lock_files_read_only=2' \
  's1_project_ref=cofbsatfrdysyphajsky' \
  's1_project_id=00000000-0000-0000-0000-000000000001' \
  's1_public_origin=https://staging.openvaa.org' 's1_region=eu-north-1' \
  's1_parameter_path=/openvaa/staging/frontend' 's1_account_read=yes' \
  's1_service=openvaa-staging openvaa-staging-frontend'

# ---- Step 2: the secrets ----------------------------------------------------

step 2 "the access token and the database password"
if [ "$UNATTENDED" = yes ]; then
  TOKEN=$(secret_from_file SUPABASE_ACCESS_TOKEN)
  DB_PASS=$(secret_from_file SUPABASE_DB_PASSWORD)
else
  echo "Paste each value from your password manager; nothing is echoed."
  printf 'access token: '
  read -rs TOKEN <&3 || TOKEN=
  echo
  printf 'database password: '
  read -rs DB_PASS <&3 || DB_PASS=
  echo
fi
N=0
for x in "$TOKEN" "$DB_PASS"; do test -n "$x" && N=$((N + 1)); done
x=
rl "s2_secrets_read=$N"
case $TOKEN in sbp_?*) rl "s2_token_shape=ok" ;; *) rl "s2_token_shape=bad" ;; esac
printf 'Authorization: Bearer %s\n' "$TOKEN" > "$L/mgmt.h"
gate 2 "Step 3 (the connection)" 's2_secrets_read=2' 's2_token_shape=ok'

# ---- Step 3: the connection, the AWS session and the root's inputs ----------

step 3 "the connection, the AWS session and the root's other inputs"
PGHOST=$(gh variable get SUPABASE_POOLER_HOST --env staging --repo "$REPO" \
  2> "$L/s3-gh.err")
S=$?
rl "s3_pooler_read_exit=$S"
[ "$S" -ne 0 ] && errline s3_pooler_line "$L/s3-gh.err"
export PGHOST PGPORT=5432 PGUSER="postgres.$REF" PGDATABASE=postgres
export PGCONNECT_TIMEOUT=10 PGSSLMODE=verify-full PGSSLROOTCERT="$W/$CA"
export PGPASSFILE="$L/pgpass"
pgpass_write "$PGPASSFILE" "$DB_PASS"
test -n "$PGHOST" && rl "s3_pooler_host_read=yes" || rl "s3_pooler_host_read=no"
test -s "$PGSSLROOTCERT" && rl "s3_root_present=yes" || rl "s3_root_present=no"
rl "s3_passfile_mode=$(stat -f %Lp "$PGPASSFILE" 2> /dev/null \
  || stat -c %a "$PGPASSFILE")"
psql -X -w -At -c 'select 1' > "$L/s3-conn.out" 2>&1
S=$?
rl "s3_conn_exit=$S"
[ "$S" -ne 0 ] && errline s3_conn_line "$L/s3-conn.out"

unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
export AWS_PAGER="" AWS_PROFILE=openvaa-admin AWS_REGION=$REGION
ACCOUNT=$(aws sts get-caller-identity --query Account --output text \
  2> "$L/s3-account.err")
S=$?
rl "s3_account_read_exit=$S"
[ "$S" -ne 0 ] && errline s3_account_line "$L/s3-account.err"
test -n "$ACCOUNT" && test "$ACCOUNT" = "$ACCOUNT_WANT" \
  && rl "s3_account_ok=yes" || rl "s3_account_ok=no"
ACCOUNT=

terraform -chdir="$W/$DNS_MAIL" init -input=false -no-color -lockfile=readonly \
  > "$L/s3-dns-init.log" 2>&1
S=$?
rl "s3_dns_mail_init_exit=$S"
[ "$S" -ne 0 ] && errline s3_dns_mail_init_line "$L/s3-dns-init.log"
SMTP_USER=$(terraform -chdir="$W/$DNS_MAIL" output -raw smtp_username \
  2> "$L/s3-smtp.err")
S1=$?
SMTP_PASS=$(terraform -chdir="$W/$DNS_MAIL" output -raw smtp_password \
  2>> "$L/s3-smtp.err")
S2=$?
rl "s3_smtp_output_exit=$((S1 + S2))"
[ $((S1 + S2)) -ne 0 ] && errline s3_smtp_output_line "$L/s3-smtp.err"
test -n "$SMTP_USER" && test -n "$SMTP_PASS" && rl "s3_smtp_read=yes" \
  || rl "s3_smtp_read=no"
IDP_JWKS=$(aws ssm get-parameter --with-decryption \
  --name "$PARAMETER_PATH/IDENTITY_PROVIDER_DECRYPTION_JWKS" \
  --query Parameter.Value --output text 2> "$L/s3-idp.err")
S1=$?
CALLBACK_VALUE=$(aws ssm get-parameter --with-decryption --name "$CB_PARAM" \
  --query Parameter.Value --output text 2>> "$L/s3-idp.err")
S2=$?
rl "s3_identity_read_exit=$((S1 + S2))"
[ $((S1 + S2)) -ne 0 ] && errline s3_identity_line "$L/s3-idp.err"
test -n "$IDP_JWKS" && test -n "$CALLBACK_VALUE" \
  && rl "s3_identity_values_read=yes" || rl "s3_identity_values_read=no"
tf "$T" init -input=false -no-color -lockfile=readonly > "$L/s3-init.log" 2>&1
S=$?
rl "s3_init_exit=$S"
[ "$S" -ne 0 ] && errline s3_init_line "$L/s3-init.log"
gate 3 "Step 4 (the prechecks)" \
  's3_pooler_read_exit=0' 's3_pooler_host_read=yes' 's3_root_present=yes' \
  's3_passfile_mode=600' 's3_conn_exit=0' 's3_account_read_exit=0' \
  's3_account_ok=yes' 's3_dns_mail_init_exit=0' 's3_smtp_output_exit=0' \
  's3_smtp_read=yes' 's3_identity_read_exit=0' 's3_identity_values_read=yes' \
  's3_init_exit=0'

# ---- Step 4: the prechecks, read-only ---------------------------------------

step 4 "the prechecks, read-only"
CODE=$(curl -sS -o "$L/s4-health.json" --max-time 20 -w '%{http_code}' \
  "$ORIGIN/api/health" 2> "$L/s4-health.err")
S=$?
rl "s4_health_status=${CODE:-000}"
[ "$S" -ne 0 ] && errline s4_health_line "$L/s4-health.err"
BUILD=$(jq -r '.build // ""' "$L/s4-health.json" 2> /dev/null)
is_sha "$BUILD" && rl "s4_served_commit=$BUILD" || rl "s4_served_commit=unread"
CODE=$(curl -sS -L -o "$L/s4-page.html" --max-time 20 -w '%{http_code}' \
  "$ORIGIN/" 2> "$L/s4-page.err")
rl "s4_page_status=${CODE:-000}"
SERVED=$(served_key "$L/s4-page.html")
rm -f "$L/s4-page.html"
rl "s4_served_shape=$(shape_word "$SERVED")"

for w in deploy destroy; do
  gh run list --workflow "$w.yml" --repo "$REPO" --json status --limit 20 \
    > "$L/s4-$w-runs.json" 2> "$L/s4-$w-runs.err"
  S=$?
  rl "s4_${w}_runs_read_exit=$S"
  [ "$S" -ne 0 ] && errline "s4_${w}_runs_line" "$L/s4-$w-runs.err"
  rl "s4_${w}_runs_active=$(jq '[.[] | select(.status | IN("queued",
    "in_progress", "waiting", "pending", "requested"))] | length' \
    "$L/s4-$w-runs.json" 2> /dev/null || echo unread)"
done

gh secret list --env staging --repo "$REPO" --json name \
  > "$L/s4-env-names.json" 2> "$L/s4-env-names.err"
S=$?
rl "s4_env_names_read_exit=$S"
[ "$S" -ne 0 ] && errline s4_env_names_line "$L/s4-env-names.err"
jq -e 'any(.[]?; .name == "SUPABASE_DB_PASSWORD")' "$L/s4-env-names.json" \
  > /dev/null 2>&1 && rl "s4_env_db_named=yes" || rl "s4_env_db_named=no"
rm -f "$L/s4-env-names.json"

tf_plan s4 "$L/s4.tfplan"
rm -f "$L/s4.tfplan"

rl "s4_identity_current=$(id_call s4-current "$CALLBACK_VALUE")"
WRONG=$(openssl rand -hex 32 2> /dev/null)
[ -n "$WRONG" ] && [ "$WRONG" != "$CALLBACK_VALUE" ] \
  && rl "s4_identity_wrong=$(id_call s4-wrong "$WRONG")" \
  || rl "s4_identity_wrong=no-value"
WRONG=

set --
if [ "$PROBE" = yes ]; then
  ( cd "$W" && SUPABASE_ACCESS_TOKEN=$TOKEN SUPABASE_PUBLISHABLE_KEY=$SERVED \
    node infra/scripts/probe-hosted.mjs --root "$T" ) \
    > "$L/s4-probe.out" 2> "$L/s4-probe.err"
  S=$?
  rl "s4_probe_exit=$S"
  rl "s4_probe_passed=$(grep -c '^PASS ' "$L/s4-probe.out")"
  rl "s4_probe_failed=$(grep -c '^FAIL ' "$L/s4-probe.out")"
  grep -E '^(FAIL|COULD NOT RUN) ' "$L/s4-probe.out" > "$L/s4-bad.txt"
  scrub "$L/s4-bad.txt" > "$L/s4-bad-scrubbed.txt"
  while IFS= read -r x; do rl "s4_probe_line=$x"; done < "$L/s4-bad-scrubbed.txt"
  [ "$S" -ne 0 ] && [ ! -s "$L/s4-bad-scrubbed.txt" ] \
    && errline s4_probe_line "$L/s4-probe.err"
  MODEL=$(sed -n 's/^NOTE key-model: //p' "$L/s4-probe.out" | head -n 1 \
    | tr -cd 'A-Za-z0-9_/,; ' | cut -c 1-200)
  rl "s4_key_model_note=${MODEL:-none}"
  set -- 's4_probe_exit=0' 's4_probe_failed=0'
fi
SERVED=

gate 4 "the end of the check" "$@" \
  's4_health_status=200' 's4_served_commit=[0-9a-f]*' 's4_page_status=200' \
  's4_served_shape=publishable' 's4_deploy_runs_read_exit=0' \
  's4_deploy_runs_active=0' 's4_destroy_runs_read_exit=0' \
  's4_destroy_runs_active=0' 's4_env_names_read_exit=0' 's4_env_db_named=yes' \
  's4_plan_exit=0' 's4_identity_current=400 bad_request' \
  's4_identity_wrong=401 refused'

say "The root check is complete; nothing was written"
CUR=done
DONE=yes
exit 0
