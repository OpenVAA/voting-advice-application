#!/usr/bin/env bash
# The rotation sitting of phase 190.1 (plan 05; run by plan 12): staging's
# publishable key and secret key, the keys named `default` included, rotated
# by name. For each kind the order is: create the new key, switch every
# consumer, check, delete the old key. Keys are created, listed and deleted
# through the Management API (api-keys), never by Terraform, so no key value
# enters Terraform state; Terraform stays the one writer of the two function
# secrets that name the key the Edge Functions read,
# FUNCTIONS_PUBLISHABLE_KEY_NAME and FUNCTIONS_SECRET_KEY_NAME, behind a plan
# gate that admits exactly one in-place update of
# module.supabase.supabase_edge_function_secrets.this. Only the two API keys
# are rotated: no SMTP key, function secret value, identity-callback secret,
# database password or access token is changed.
#
# Run it at the repository root, or from any directory:
#   bash <path to this file> --attempt ID --deploy-commit SHA \
#     --publishable-name NEW_P --secret-name NEW_S [--from STEP] \
#     [--secrets-file F] [--log-read-by-hand NOTE]
#
# After each step the script checks the named lines against what the step
# must print and goes on by itself when all match; a gate whose lines differ
# stops the sitting. No gate asks, and nothing is retried.
#
# Steps:
#   0   the tools: terraform, aws, psql 16 or later, Node 24, jq, curl,
#       shasum, git, uuidgen, base64, caffeinate, gh signed in;
#       GODEBUG=asyncpreemptoff=1 is exported before the first Terraform
#       command (the workstation's Terraform is the x86 build under Rosetta).
#       Reads only.
#   1   the target, from the tracked files: the staging Supabase root's
#       project ref, project id and public origin; the AWS root's account,
#       region, parameter path, cluster and service. The root's
#       terraform.tfvars must hold functions_publishable_key_name = "NEW_P"
#       and functions_secret_key_name = "NEW_S", both names valid by
#       ^[a-z_][a-z0-9_]*$, different from each other and from the names in
#       use as the tracked files give them (each variable's value before the
#       last commit that changed its line, `default` before any; step 4
#       checks them against the key list); the root and the module must have
#       no uncommitted change. HEAD is recorded. Reads only.
#   2   the secrets: the access token and the database password, from the
#       secrets file or typed without echo. No key is typed: the keys come
#       from the Management API. Reads only.
#   3   the connection: the session pooler's host from the staging GitHub
#       environment, verify-full against the committed root, one select 1;
#       the AWS session, whose account must be the AWS root's; and, for the
#       Terraform steps, the root's other sensitive variables where the
#       runbook keeps them (the SMTP user and password from the dns-mail
#       root's outputs, the identity provider's decryption keys and the
#       callback secret from their parameters), then terraform init of the
#       staging Supabase root with the lock file read-only. Reads only.
#   4   the prechecks, read-only: /api/health serving the deploy commit; no
#       deploy.yml or destroy.yml run queued or running; the key list
#       (api-keys?reveal=false) with exactly one publishable and one secret
#       key, whose names and ids are recorded as the old ones and whose
#       names equal step 1's names in use, and neither new name listed; the
#       function secrets list (names only) holding both
#       FUNCTIONS_*_KEY_NAME; the old publishable key, revealed, equal to the
#       one the served page inlines (which proves reveal=true works); the
#       secret_key row of public.storage_config equal to the old secret key
#       (by digest); and rounds of two calls of account-access, check-code
#       (which reads the secret key) and confirm-address with the
#       publishable key as bearer (which reads the publishable key and is
#       refused as unauthenticated), each answering below 500, while a log
#       read shows both kinds read from `entry <old name>`. Then the
#       background poller starts (below).
#   P1  WRITES, only after y: a publishable key named NEW_P, created through
#       POST api-keys?reveal=true into a mode-600 file; then the key list is
#       read until it lists the key, and the seconds that took are recorded.
#   P2  WRITES, only after y: the new key put into the parameter
#       PUBLIC_SUPABASE_PUBLISHABLE_KEY (from standard input), a forced new
#       deployment of the frontend service, the wait for it to be stable,
#       and the served page read until it inlines the new key.
#   P3  WRITES, only after y: a plan of the Supabase root with
#       -var functions_secret_key_name=<old secret name>, gated to one
#       in-place update of the function secrets resource that changes
#       FUNCTIONS_PUBLISHABLE_KEY_NAME alone, its apply, and a fresh plan
#       with the same override, which must exit 0. Before the plan, the key
#       list must list a publishable key named NEW_P.
#   P4  the checks, read-only: within a bounded wait, the two calls of
#       step 4 and a log read naming `entry NEW_P` for the publishable
#       kind, with no read from the legacy variable; every answer below 500;
#       and a public-table read with the new key served. On a failed check
#       it WRITES the old name back (a plan with both old names, gated as in
#       P3, and its apply), reads the old entry back in the log, and stops
#       with the old key in place. When the log route cannot be read it
#       stops before the delete with answer_needs=dashboard-log-read and
#       names the by-hand read in the dashboard.
#   P5  WRITES, only after y, irreversible: DELETE of the old publishable
#       key, reachable only when P4's gate passed in this run or in the
#       reply being resumed. An old key already gone records pk5_already=yes
#       and nothing is deleted. From here every exit prints the recovery.
#   P6  read-only: the window after the delete, at least five minutes: 60
#       rounds five seconds apart of a public-table read with the new key and
#       a check-code call; the poll's refusal window for the publishable
#       kind is recorded.
#   S1  WRITES, only after y: a secret key named NEW_S, created through POST
#       api-keys?reveal=true with the service_role JWT template, into a
#       mode-600 file; then the key list is read until it lists the key.
#   S2  WRITES, only after y: infra/scripts/bootstrap.sql run again with the
#       new key in SUPABASE_SECRET_KEY (its environment only), under
#       verify-full, which replaces the secret_key row of
#       public.storage_config; the rows it always writes keep the values step
#       4 read (supabase_url, behind_cloudflare) and access_caller_max is left
#       as it is. The row is then read equal to the new key by digest, never
#       printed.
#   S3  WRITES, only after y: a plan of the Supabase root with no override
#       (both names now from terraform.tfvars), gated to one in-place update
#       of the function secrets resource that changes FUNCTIONS_SECRET_KEY_NAME
#       alone, its apply, and a fresh plan with no override, which must exit 0
#       and so proves the committed file equals the applied state. Before the
#       plan, the key list must list a secret key named NEW_S.
#   S4  the checks: within a bounded wait, a check-code call and a log read
#       naming `entry NEW_S` for the secret kind, with no read from the
#       legacy variable; every check-code answer below 500; and, after y, one
#       storage round trip (a 1x1 PNG uploaded with the new key as apikey,
#       public.delete_storage_object called on it, a newer pg_net response row
#       reading 200, the object gone). On a failed check it WRITES the old
#       state back: a plan with -var functions_secret_key_name=<old name>,
#       gated as in S3, its apply, bootstrap.sql with the old key, the row
#       read equal to it and the old entry read in the log; then it stops
#       with the old key in place. An unreadable log route stops as in P4.
#   S5  WRITES, only after y, irreversible: DELETE of the old secret key,
#       reachable only when S4's gate passed in this run or in the reply
#       being resumed; an old key already gone records sk5_already=yes.
#   S6  read-only: the window after the delete: 60 rounds five seconds apart
#       of a check-code call, then one call of the cleanup on the poll's
#       absent path, which must not be refused; the poll's refusal window
#       for the secret kind is recorded.
#   C1  read-only: the conformance probe with the new publishable key; its
#       key-model note must list publishable/NEW_P and secret/NEW_S as the
#       only named keys, beside the legacy anon and service_role keys, which
#       it must report disabled.
#   C2  read-only: the final log read over the last 23 hours, its [api-keys]
#       lines recorded as log_line= (names only) and log_source=api, or,
#       under --log-read-by-hand, log_source=dashboard-by-hand note=<NOTE>.
#   C3  WRITES, unattended only and only when both old keys are gone: the
#       secrets file's SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY lines
#       replaced in place with the new keys, its mode kept, after a mode-600
#       backup beside it; no value is printed. Without --secrets-file the
#       step records c3_secrets_file=not-used.
#
# A restore after a failed P4 or S4 check is applied without asking: it is
# the sitting's own safety response and writes only the state before the
# switch.
#
# The poller: a background subshell, started after step 4 under caffeinate
# -i and stopped by the clean-up, writes once a second
#   <UTC> <epoch> <step> page=<code> voter=<code> access=<code> cleanup=<code>
# where page is the public origin's page, voter a public-table read with the
# publishable key that page inlines at that moment, access a check-code call
# of account-access with that key (429 is written limited: the caller budget,
# never a key failure), and cleanup a call of public.delete_storage_object on
# a fixed path that never exists, then pg_net's newest response status (401
# or 403 is written refused). At the exit the reply gets window_publishable=
# and window_privileged= (the first and last refused sample of each kind, or
# none; the secret kind's line is not named window_secret= because
# attempt.sh's screen refuses a name whose last word is a secret word),
# poll_samples=, poll_max_gap_s= and poll_5xx=.
#
# --from STEP (P1 to P6, S1 to S6, C1 to C3) resumes a stopped sitting at
# STEP. After a stop at P4 or S4 with the old state restored, resume at P3
# or S2. Steps 0 to 4 run
# again, with prechecks that accept the half-done state: the old names and
# ids come from the newest reply saved for the attempt, a new key already
# created is read again by name with reveal=true, and an old key already
# deleted is recorded as such. A resume never runs a writing step below
# STEP, and a delete never runs twice.
#
# --log-read-by-hand NOTE stands in for the log read of the step this run
# resumes from (P4, S4 or C2; step 4 on a fresh run) when the log route
# cannot serve it:
# the read was made by hand in the dashboard (Edge Functions, Logs, the
# [api-keys] lines), and the reply records log_source=dashboard-by-hand with
# the NOTE (letters, digits, spaces and . _ , / - only).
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
# interrupt too: the poller is stopped, the temporary directory is removed,
# and the reply is printed, copied to the clipboard, and saved to
# tmp/190.1/rotate-keys-reply-<attempt>-<UTC time>.txt (Git ignores tmp/).
#
# SITTING_TTY and SITTING_ROOT replace the terminal and the repository root
# for the self-test; an operator sets neither.

usage() {
  echo "usage: bash $0 --attempt ID --deploy-commit SHA --publishable-name NEW_P" >&2
  echo "         --secret-name NEW_S [--from STEP] [--secrets-file F]" >&2
  echo "         [--log-read-by-hand NOTE]" >&2
  exit 2
}

ATTEMPT=
DEPLOY=
NEW_P=
NEW_S=
FROM=1
SECRETS_FILE=
BYHAND_NOTE=
BYHAND_GIVEN=no
while [ $# -gt 0 ]; do
  [ $# -ge 2 ] || usage
  case $1 in
    --attempt) ATTEMPT=$2 ;;
    --deploy-commit) DEPLOY=$2 ;;
    --publishable-name) NEW_P=$2 ;;
    --secret-name) NEW_S=$2 ;;
    --from) FROM=$2 ;;
    --secrets-file) SECRETS_FILE=$2 ;;
    --log-read-by-hand) BYHAND_NOTE=$2; BYHAND_GIVEN=yes ;;
    *) usage ;;
  esac
  shift 2
done
case $ATTEMPT in '' | *[!A-Za-z0-9.]*) usage ;; esac
case $DEPLOY in '' | *[!0-9a-f]*) usage ;; esac
[ -n "$NEW_P" ] && [ -n "$NEW_S" ] || usage
case $FROM in
  1 | P[1-6] | S[1-6] | C[1-3]) ;;
  *) echo "--from takes a step from P1 to P6, S1 to S6 or C1 to C3" >&2; exit 2 ;;
esac
BYHAND_STEP=
if [ "$BYHAND_GIVEN" = yes ]; then
  case $FROM in
    1) BYHAND_STEP=4 ;;
    P4 | S4 | C2) BYHAND_STEP=$FROM ;;
    *) echo "--log-read-by-hand goes with --from P4, S4 or C2, or with no --from" >&2
       exit 2 ;;
  esac
  printf '%s' "$BYHAND_NOTE" | grep -Eq '^[A-Za-z0-9 ._,/-]{1,160}$' \
    || { echo "the note takes letters, digits, spaces and . _ , / - only," \
      "at most 160" >&2; exit 2; }
fi

# ord STEP: the step's place in the sitting; want STEP: whether it runs.
ord() {
  case $1 in
    1) echo 1 ;;
    P?) echo $((4 + ${1#P})) ;;
    S?) echo $((10 + ${1#S})) ;;
    C?) echo $((16 + ${1#C})) ;;
  esac
}
FROM_ORD=$(ord "$FROM")
want() { [ "$(ord "$1")" -ge "$FROM_ORD" ]; }
FRESH=no
[ "$FROM" = 1 ] && FRESH=yes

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
MODULE=infra/modules/supabase
DNS_MAIL=infra/envs/staging/dns-mail
SB_VARS=$T/terraform.tfvars
AWS_VARS=infra/envs/staging/aws/terraform.tfvars
CA=infra/certs/supabase-root-2021-ca.crt
BOOTSTRAP=infra/scripts/bootstrap.sql
FS_ADDR=module.supabase.supabase_edge_function_secrets.this
API=https://api.supabase.com/v1/projects
REPLY_DIR=$ROOT/tmp/190.1
REPLY_BASE=rotate-keys-reply
NAME_RE='^[a-z_][a-z0-9_]*$'
UUID_RE='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
ROUNDS=60

# Only the values this script sets reach Terraform, psql, the probe and
# bootstrap.sql.
for v in $(compgen -e); do
  case $v in
    SUPABASE_* | TF_VAR_* | TF_CLI_ARGS* | BOOTSTRAP_* | PG*) unset "$v" ;;
  esac
done
unset PUBLIC_PROJECT_ID

L=$(mktemp -d "${TMPDIR:-/tmp}/openvaa-sitting.XXXXXX") || exit 2
: > "$L/reply.txt"
: > "$L/empty.pgpass"
CUR=0
STOPPED=
DONE=
NEEDS=
ARMED_P=no
ARMED_S=no
TOKEN=
DB_PASS=
SMTP_USER=
SMTP_PASS=
IDP_JWKS=
CALLBACK_VALUE=
OLD_PUB=
NEW_PUB=
OLD_SEC=
NEW_SEC=
POLL_PID=
CAF_PID=
PK4_OK=no
PRIOR_PK4=no
SK4_OK=no
PRIOR_SK4=no
STORAGE_URL=
OBJ=
OBJ_LEFT=no
PIXEL=iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAC
PIXEL=${PIXEL}hwGA60e6kgAAAABJRU5ErkJggg==
SITTING_T0=$(date -u +%s)

rl() {
  printf '%s\n' "$*" >> "$L/reply.txt"
  printf '  %s\n' "$*"
}

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

# step NAME TEXT: the step begins; the poller reads its name.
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

# confirm STEP TEXT...: the red announcement of a writing step; only y goes
# on. Its line is <step>_confirmed, the step in lower case with k after P or
# S (pk1, sk1, c3).
confirm() {
  local step=$1 ans name
  name=$(printf '%s' "$1" | tr 'A-Z' 'a-z' | sed 's/^\([ps]\)\([0-9]\)/\1k\2/')_confirmed
  shift
  printf '\n'
  printf '\033[1;31m%s\033[0m\n' "$@"
  if [ "$UNATTENDED" = yes ]; then
    printf 'Step %s: y (unattended)\n' "$step"
    ans=y
  else
    printf 'Type y to run step %s: ' "$step"
    read -r ans <&3 || ans=
    echo
  fi
  if [ "$ans" = y ]; then
    rl "$name=yes"
  else
    rl "$name=no"
    STOPPED=$step
    exit 1
  fi
}

# print_recovery: what to do when a kind's old key is gone and its new key
# fails, printed on every exit after that kind's delete.
print_recovery() {
  echo
  printf '\033[1;31m%s\033[0m\n' \
    "An old key has been deleted, which cannot be undone. If the new key of" \
    "that kind fails, the recovery is: create a key of that kind under a new" \
    "name (Management API POST api-keys, or the dashboard), set the root's" \
    "functions_<kind>_key_name to that name in terraform.tfvars, plan and" \
    "apply the staging Supabase root, and switch the kind's other consumer:" \
    "for the publishable key the parameter PUBLIC_SUPABASE_PUBLISHABLE_KEY and" \
    "new tasks, for the secret key bootstrap.sql with SUPABASE_SECRET_KEY."
}

# The poll: once a second until the clean-up stops it or the temporary
# directory is gone.
served_key() {
  sed -nE 's/^[[:space:]]*env: (\{.*\})[[:space:]]*,?[[:space:]]*$/\1/p' "$1" \
    2> /dev/null | head -n 1 | jq -r '.PUBLIC_SUPABASE_PUBLISHABLE_KEY // ""' \
    2> /dev/null
}

poll_once() {
  local stamp ep st page voter access cleanup key
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  ep=$(date -u +%s)
  st=$(cat "$L/step" 2> /dev/null)
  page=$(curl -sS -o "$L/poll-page.html" --max-time 5 -w '%{http_code}' \
    "$ORIGIN/" 2> /dev/null)
  key=$(served_key "$L/poll-page.html")
  rm -f "$L/poll-page.html"
  if [ -n "$key" ]; then
    printf 'apikey: %s\nAuthorization: Bearer %s\n' "$key" "$key" > "$L/poll-pub.h"
    key=
    voter=$(curl -sS -o /dev/null --max-time 5 -w '%{http_code}' \
      -H @"$L/poll-pub.h" "$REST_URL" 2> /dev/null)
    access=$(curl -sS -o /dev/null --max-time 5 -w '%{http_code}' -X POST \
      -H @"$L/poll-pub.h" -H 'Content-Type: application/json' \
      --data-binary @"$L/check-body.json" "$FN_URL" 2> /dev/null)
  else
    voter=nokey
    access=nokey
  fi
  case $access in 429) access=limited ;; esac
  cleanup=$(psql -X -w -At < "$L/poll.sql" 2> /dev/null | tail -n 1)
  case $cleanup in
    401 | 403) cleanup=refused ;;
    '') cleanup=unread ;;
  esac
  printf '%s %s %s page=%s voter=%s access=%s cleanup=%s\n' "$stamp" "$ep" \
    "${st:-none}" "${page:-000}" "${voter:-000}" "${access:-000}" "$cleanup"
}

start_poller() {
  ( while test -d "$L" && ! test -e "$L/poll.stop"; do
      poll_once
      sleep 1
    done ) >> "$L/poll.txt" 2> /dev/null &
  POLL_PID=$!
  caffeinate -i -w "$POLL_PID" > /dev/null 2>&1 &
  CAF_PID=$!
}

stop_poller() {
  [ -n "$POLL_PID" ] || return 0
  : > "$L/poll.stop" 2> /dev/null
  kill "$POLL_PID" 2> /dev/null
  wait "$POLL_PID" 2> /dev/null
  [ -n "$CAF_PID" ] && kill "$CAF_PID" 2> /dev/null
  POLL_PID=
  CAF_PID=
}

# poll_wait: waits, for at most ten seconds, until the poll has a sample of
# the current step.
poll_wait() {
  local i
  for i in 1 2 3 4 5 6 7 8 9 10; do
    awk -v s="$CUR" '$3 == s { f = 1 } END { exit !f }' "$L/poll.txt" \
      2> /dev/null && return 0
    sleep 1
  done
}

# poll_facts PREFIX [STEPS]: the poll's lines, over the samples of STEPS
# (space-separated) or of the whole sitting.
poll_facts() {
  if [ ! -s "$L/poll.txt" ]; then
    printf '%s\n' "${1}poll_samples=0" "${1}poll_max_gap_s=none" "${1}poll_5xx=0" \
      "${1}window_publishable=none" "${1}window_privileged=none"
    return
  fi
  awk -v p="$1" -v steps="${2:-}" '
    BEGIN { n = 0; gap = 0; x = 0; k = split(steps, s, " ")
      for (i = 1; i <= k; i++) want[s[i]] = 1 }
    NF >= 7 && (k == 0 || ($3 in want)) {
      n++
      if (n > 1 && $2 - prev > gap) gap = $2 - prev
      prev = $2
      for (i = 4; i <= 7; i++) { v = $i; sub(/^[a-z]*=/, "", v)
        if (v ~ /^5[0-9][0-9]$/) { x++; break } }
      if ($5 == "voter=401" || $5 == "voter=403" || $6 == "access=401") {
        if (pn == 0) pf = $1; pl = $1; pn++ }
      if ($7 == "cleanup=refused") { if (sn == 0) sf = $1; sl = $1; sn++ }
    }
    END {
      print p "poll_samples=" n
      print p "poll_max_gap_s=" (n > 1 ? gap : "none")
      print p "poll_5xx=" x
      print p "window_publishable=" (pn ? pf ".." pl " samples " pn : "none")
      print p "window_privileged=" (sn ? sf ".." sl " samples " sn : "none")
    }' "$L/poll.txt"
}

# cleanup_object: the test object of a round trip deleted directly, with the
# new secret key's header file, when it may still be there.
cleanup_object() {
  local code
  [ "$OBJ_LEFT" = yes ] && [ -s "$L/new-sec.h" ] || return 0
  code=$(curl -sS -o /dev/null --max-time 30 -w '%{http_code}' -X DELETE \
    -H @"$L/new-sec.h" "$STORAGE_URL/storage/v1/object/public-assets/$OBJ" \
    2> /dev/null)
  rl "cleanup_object_status=${code:-000}"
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
  local body gone=no stamp reply n=1 x
  stop_poller
  if [ -f "$L/step" ]; then
    poll_facts '' > "$L/poll-facts.txt"
    while IFS= read -r x; do rl "$x"; done < "$L/poll-facts.txt"
  fi
  [ "$ARMED_P" = yes ] && rl "recovery_publishable=create a publishable key" \
    "under a new name, set functions_publishable_key_name to it, plan and apply" \
    "the Supabase root, put the key into the parameter and start new tasks"
  [ "$ARMED_S" = yes ] && rl "recovery_privileged=create a secret key under" \
    "a new name, run bootstrap.sql with it, set functions_secret_key_name to it," \
    "plan and apply the Supabase root"
  [ -n "$NEEDS" ] && rl "needs=$NEEDS"
  cleanup_object
  unset TOKEN DB_PASS SMTP_USER SMTP_PASS IDP_JWKS CALLBACK_VALUE OLD_PUB \
    NEW_PUB OLD_SEC NEW_SEC PGPASSWORD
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
  { [ "$ARMED_P" = yes ] || [ "$ARMED_S" = yes ]; } && print_recovery
  if [ "$NEEDS" = dashboard-log-read ]; then
    echo
    echo "The log route could not be read. Read the [api-keys] lines by hand in"
    echo "the dashboard (Edge Functions, Logs), then resume with --from $STOPPED"
    echo "--log-read-by-hand '<what the lines showed>'."
  fi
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

valid_name() {
  printf '%s' "$1" | grep -Eq "$NAME_RE"
}

digest() {
  printf '%s' "$1" | shasum -a 256 | cut -d' ' -f1
}

# copy_lines PREFIX FILE: the lines of FILE that begin PREFIX, as reply
# lines.
copy_lines() {
  local x
  grep "^$1" "$2" > "$L/copy.txt" 2> /dev/null
  while IFS= read -r x; do rl "$x"; done < "$L/copy.txt"
}

# dline NAME FILE: the value of the last NAME= line of FILE, kept out of the
# reply.
dline() {
  sed -n "s/^$1=//p" "$2" | tail -n 1
}

# tf ARGS: terraform in the staging Supabase root, with the access token and
# the root's sensitive variables in its environment and nowhere else.
tf() {
  SUPABASE_ACCESS_TOKEN=$TOKEN TF_VAR_database_password=$DB_PASS \
    TF_VAR_smtp_user=$SMTP_USER TF_VAR_smtp_password=$SMTP_PASS \
    TF_VAR_identity_provider_decryption_jwks=$IDP_JWKS \
    TF_VAR_identity_callback_server_secret=$CALLBACK_VALUE \
    TF_IN_AUTOMATION=1 TF_INPUT=0 \
    terraform -chdir="$T" "$@"
}

# The facts of a plan, from its JSON: the resources whose action is not
# no-op, their addresses and actions, the names of the function secrets
# whose value changes (unread when the JSON does not show the values), and
# the two key names after the plan. Only names are printed.
FACTS_JQ='
def obj: if type == "object" then . else {} end;
def secs($s): if ($s | type) == "array"
  then ($s | map(select(type == "object" and has("name") and has("value")))
    | map({key: (.name | tostring), value: .value}) | from_entries)
  else null end;
def plain($v): if ($v | type) == "string" and ($v | test("^[a-z_][a-z0-9_]*$"))
  then $v else "unread" end;
[.resource_changes[]? | select(.change.actions != ["no-op"])] as $c
| ([.resource_changes[]? | select(.address == $a)][0]) as $r
| (if $r == null then null else secs($r.change.before | obj | .secrets) end) as $b
| (if $r == null then null else secs($r.change.after | obj | .secrets) end) as $f
| "\($p)_changed_resources=\($c | length)",
  "\($p)_changed_address=\(if ($c | length) == 0 then "none"
    else ($c | map(.address) | join(" ")) end)",
  "\($p)_actions=\(if ($c | length) == 0 then "none"
    else ($c | map(.change.actions | join("-")) | join(" ")) end)",
  "\($p)_changed_secret_names=\(if $b == null or $f == null then "unread"
    else ([($b + $f) | keys[] | select($b[.] != $f[.])] | unique
      | if length == 0 then "none" else join(",") end) end)",
  "\($p)_after_publishable_name=\(if $f == null then "unread"
    else plain($f.FUNCTIONS_PUBLISHABLE_KEY_NAME) end)",
  "\($p)_after_secret_name=\(if $f == null then "unread"
    else plain($f.FUNCTIONS_SECRET_KEY_NAME) end)"'

# plan_facts PREFIX PLANFILE: the facts of a saved plan as reply lines. The
# JSON goes through the pipe into jq and is never printed or kept.
plan_facts() {
  local p=$1 s1 s2
  tf show -json "$2" 2> "$L/$p-show.err" \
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

# tf_plan PREFIX PLANFILE VAR...: a plan of the root with the -var overrides
# VAR (NAME=value), saved to PLANFILE, with -detailed-exitcode; its exit and,
# for 0 or 2, its facts.
tf_plan() {
  local p=$1 out=$2 s a
  shift 2
  set -- $(for a in "$@"; do printf -- '-var %s ' "$a"; done)
  tf plan -input=false -no-color -lock-timeout=60s -detailed-exitcode \
    "$@" -out="$out" > "$L/$p-plan.log" 2>&1
  s=$?
  rl "${p}_plan_exit=$s"
  case $s in
    0 | 2) plan_facts "$p" "$out" ;;
    *) errline "${p}_plan_line" "$L/$p-plan.log" ;;
  esac
}

# tf_apply PREFIX PLANFILE: the apply of a saved plan; APPLIED_AT is its end.
tf_apply() {
  local s
  tf apply -input=false -no-color -lock-timeout=60s "$2" > "$L/$1-apply.log" 2>&1
  s=$?
  APPLIED_AT=$(date -u +%s)
  rl "${1}_apply_exit=$s"
  [ "$s" -ne 0 ] && errline "${1}_apply_line" "$L/$1-apply.log"
  rm -f "$2"
}

# tf_settled PREFIX VAR...: a fresh plan with the same overrides, which must
# exit 0.
tf_settled() {
  local p=$1 s a
  shift
  set -- $(for a in "$@"; do printf -- '-var %s ' "$a"; done)
  tf plan -input=false -no-color -lock-timeout=60s -detailed-exitcode "$@" \
    > "$L/$p-after.log" 2>&1
  s=$?
  rl "${p}_plan_after_exit=$s"
  [ "$s" -ne 0 ] && [ "$s" -ne 2 ] && errline "${p}_plan_after_line" "$L/$p-after.log"
}

# mgmt_get PREFIX PATH OUT: a GET of the Management API into OUT; prints the
# status and keeps curl's error output in $L/PREFIX.err.
mgmt_get() {
  local code
  code=$(curl -sS -o "$3" --max-time 30 -w '%{http_code}' -H @"$L/mgmt.h" \
    "$API/$REF/$2" 2> "$L/$1.err")
  printf '%s' "${code:-000}"
}

# keys_read PREFIX: the key list (reveal=false) as "type name id" lines in
# $L/keys.txt; PREFIX_keys_status= and, on a failure, PREFIX_keys_line=.
keys_read() {
  local p=$1 code
  code=$(mgmt_get "$p-keys" 'api-keys?reveal=false' "$L/$p-keys.json")
  rl "${p}_keys_status=$code"
  if [ "$code" = 200 ] && jq -r '.[] | select(type == "object")
      | "\(.type) \(.name) \(.id)"' "$L/$p-keys.json" > "$L/keys.txt" 2> /dev/null; then
    :
  else
    : > "$L/keys.txt"
    if [ -s "$L/$p-keys.err" ]; then
      errline "${p}_keys_line" "$L/$p-keys.err"
    else
      errline "${p}_keys_line" "$L/$p-keys.json"
    fi
  fi
  rm -f "$L/$p-keys.json"
}

key_listed() {
  awk -v t="$1" -v n="$2" '$1 == t && $2 == n { f = 1 } END { exit !f }' "$L/keys.txt"
}

key_id() {
  awk -v t="$1" -v n="$2" '$1 == t && $2 == n { print $3; exit }' "$L/keys.txt"
}

key_count() {
  awk -v t="$1" '$1 == t { n++ } END { print n + 0 }' "$L/keys.txt"
}

yn() { "$@" && echo yes || echo no; }

# revealed TYPE NAME: the value of the key, from one reveal=true read kept
# in a mode-600 file only until it is read.
revealed() {
  local code
  code=$(mgmt_get reveal 'api-keys?reveal=true' "$L/reveal.json")
  [ "$code" = 200 ] && jq -r --arg t "$1" --arg n "$2" \
    '[.[] | select(type == "object" and .type == $t and .name == $n)][0].api_key // ""' \
    "$L/reveal.json" 2> /dev/null
  rm -f "$L/reveal.json"
}

shape_word() {
  case $1 in
    '') echo empty ;;
    sb_publishable_?*) echo publishable ;;
    sb_secret_?*) echo secret ;;
    *) echo other ;;
  esac
}

# rest_code HEADERFILE NAME: one read of the project's nominations with the
# key in HEADERFILE; prints the HTTP status.
rest_code() {
  local code
  code=$(curl -sS -o /dev/null --max-time 20 -w '%{http_code}' -H @"$1" \
    "$REST_URL" 2> "$L/$2.err")
  printf '%s' "${code:-000}"
}

# fn_code HEADERFILE NAME: one check-code call of account-access with the
# key in HEADERFILE; prints the HTTP status.
fn_code() {
  local code
  code=$(curl -sS -o "$L/$2.json" --max-time 30 -w '%{http_code}' -X POST \
    -H @"$1" -H 'Content-Type: application/json' \
    --data-binary @"$L/check-body.json" "$FN_URL" 2> "$L/$2.err")
  printf '%s' "${code:-000}"
}

# headers KEY FILE: the key as apikey and bearer, in a mode-600 file.
headers() {
  printf 'apikey: %s\nAuthorization: Bearer %s\n' "$1" "$1" > "$2"
}

# log_read PREFIX START: the [api-keys] lines the functions logged since
# START (epoch seconds), read through the logs route, as "kind variable
# entry" lines in $L/PREFIX-log.txt (entry - for a legacy read). Sets
# LOG_READ=yes when the route served the read.
log_read() {
  local p=$1 code s e
  s=$(date -u -r "$2" +%Y-%m-%dT%H:%M:%SZ)
  e=$(date -u -r $(($(date -u +%s) + 60)) +%Y-%m-%dT%H:%M:%SZ)
  code=$(curl -sS -G -o "$L/$p-logs.json" --max-time 30 -w '%{http_code}' \
    -H @"$L/mgmt.h" "$API/$REF/analytics/endpoints/logs" \
    --data-urlencode "sql@$L/logs.sql" \
    --data-urlencode "iso_timestamp_start=$s" \
    --data-urlencode "iso_timestamp_end=$e" 2> "$L/$p-logs.err")
  LOG_STATUS=${code:-000}
  LOG_READ=no
  : > "$L/$p-log.txt"
  if [ "$LOG_STATUS" = 200 ] && jq -e '(.error // null) == null' "$L/$p-logs.json" \
    > /dev/null 2>&1; then
    LOG_READ=yes
    jq -r '(.result // [])[] | .event_message // empty' "$L/$p-logs.json" \
      2> /dev/null | tr -d '\r' | sed -nE \
      's/^.*\[api-keys\] the (publishable|secret) key is read from ([A-Z_]+)( entry ([a-z_][a-z0-9_]*))?.*$/\1 \2 \4/p' \
      | awk '{ print $1, $2, ($3 == "" ? "-" : $3) }' | sort -u > "$L/$p-log.txt"
  elif [ -s "$L/$p-logs.err" ]; then
    cp "$L/$p-logs.err" "$L/$p-log.err"
  else
    cp "$L/$p-logs.json" "$L/$p-log.err" 2> /dev/null
  fi
  rm -f "$L/$p-logs.json"
}

dict_var() {
  case $1 in
    publishable) echo SUPABASE_PUBLISHABLE_KEYS ;;
    secret) echo SUPABASE_SECRET_KEYS ;;
  esac
}

# fn_confirm_code HEADERFILE NAME: one confirm-address call of
# account-access whose bearer token is the publishable key in HEADERFILE.
# The function reads the caller with its publishable key and refuses that
# token as unauthenticated (401) before anything else is read or written;
# prints the HTTP status.
fn_confirm_code() {
  local code
  code=$(curl -sS -o "$L/$2.json" --max-time 30 -w '%{http_code}' -X POST \
    -H @"$1" -H 'Content-Type: application/json' \
    --data-binary @"$L/confirm-body.json" "$FN_URL" 2> "$L/$2.err")
  printf '%s' "${code:-000}"
}

# log_wait PREFIX HEADERFILE START KIND NAME...: up to 24 rounds, ten
# seconds apart, of two calls of account-access and a log read, until the
# log shows every KIND NAME pair (KIND read from its dictionary's entry
# NAME). A function logs a kind only when it reads that key: check-code
# reads the secret key alone, so each round also makes a confirm-address
# call, which reads the publishable key. Writes PREFIX_log_status=,
# PREFIX_log_entry_seen=, PREFIX_log_legacy= (legacy reads of the kinds
# since START), PREFIX_log_tries=, PREFIX_access_status= (the last
# check-code answer), PREFIX_confirm_status= (the last confirm-address
# answer) and PREFIX_access_5xx= (of both calls).
log_wait() {
  local p=$1 h=$2 start=$3 tries=0 x5=0 code ccode seen pair kind name legacy
  shift 3
  while :; do
    tries=$((tries + 1))
    code=$(fn_code "$h" "$p-fn")
    case $code in 5[0-9][0-9]) x5=$((x5 + 1)) ;; esac
    rm -f "$L/$p-fn.json"
    ccode=$(fn_confirm_code "$h" "$p-confirm")
    case $ccode in 5[0-9][0-9]) x5=$((x5 + 1)) ;; esac
    rm -f "$L/$p-confirm.json"
    log_read "$p" "$start"
    [ "$LOG_READ" = yes ] || break
    seen=yes
    set -- "$@"
    for pair in "$@"; do
      kind=${pair%% *}
      name=${pair#* }
      grep -qxF "$kind $(dict_var "$kind") $name" "$L/$p-log.txt" || seen=no
    done
    [ "$seen" = yes ] && break
    [ "$tries" -ge 24 ] && break
    sleep 10
  done
  rl "${p}_access_status=$code"
  rl "${p}_confirm_status=$ccode"
  rl "${p}_access_5xx=$x5"
  rl "${p}_log_status=$LOG_STATUS"
  rl "${p}_log_tries=$tries"
  if [ "$LOG_READ" = yes ]; then
    rl "${p}_log_entry_seen=$seen"
    legacy=0
    for pair in "$@"; do
      kind=${pair%% *}
      legacy=$((legacy + $(awk -v k="$kind" '$1 == k && $3 == "-" { n++ } END { print n + 0 }' \
        "$L/$p-log.txt")))
    done
    rl "${p}_log_legacy=$legacy"
    rl "${p}_log_seen=$(awk '{ printf "%s%s/%s/%s", (NR > 1 ? " " : ""), $1, $2, $3 }' \
      "$L/$p-log.txt")"
  else
    errline "${p}_log_line" "$L/$p-log.err"
  fi
}

# bootstrap_run PREFIX KEY: infra/scripts/bootstrap.sql with KEY as
# SUPABASE_SECRET_KEY and the values step 4 read, all in its environment.
bootstrap_run() {
  local s
  SUPABASE_SECRET_KEY=$2 PUBLIC_PROJECT_ID=$PID BOOTSTRAP_STORAGE_URL=$STORAGE_URL \
    BOOTSTRAP_BEHIND_CLOUDFLARE=$BEHIND psql -X -w -f "$BOOTSTRAP" \
    > "$L/$1-boot.log" 2>&1
  s=$?
  rl "${1}_bootstrap_exit=$s"
  [ "$s" -ne 0 ] && errline "${1}_bootstrap_line" "$L/$1-boot.log"
}

# row_is PREFIX: which key the secret_key row holds, old, new or other, by
# digest; the read's output stays in $L/PREFIX-row.out.
row_is() {
  local s d x=other
  psql -X -w -At < "$L/row.sql" > "$L/$1-row.out" 2> "$L/$1-row.err"
  s=$?
  rl "${1}_row_exit=$s"
  [ "$s" -ne 0 ] && errline "${1}_row_line" "$L/$1-row.err"
  d=$(dline d_digest "$L/$1-row.out")
  if [ -n "$d" ] && [ -n "$NEW_SEC" ] && [ "$d" = "$(digest "$NEW_SEC")" ]; then
    x=new
  elif [ -n "$d" ] && [ -n "$OLD_SEC" ] && [ "$d" = "$(digest "$OLD_SEC")" ]; then
    x=old
  fi
  rl "${1}_row_is=$x"
}

# object_rows NAME FILE: how many rows of storage.objects hold the test
# object, as NAME_exit= and NAME=.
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

# round_trip PREFIX HEADERFILE: one 1x1 PNG uploaded with the key in
# HEADERFILE, public.delete_storage_object called on it, a newer pg_net
# response row reading 200, and the object gone; PREFIX_round_trip=ok when
# every part held.
round_trip() {
  local p=$1 h=$2 s code cand before status i
  psql -X -w -At > "$L/$p-cand.out" 2> "$L/$p-cand.err" <<SQL
-- q:candidate
select id from public.candidates where project_id = '$PID' order by id limit 1;
SQL
  s=$?
  rl "${p}_candidate_exit=$s"
  [ "$s" -ne 0 ] && errline "${p}_candidate_line" "$L/$p-cand.err"
  cand=$(head -n 1 "$L/$p-cand.out")
  OBJ=$PID/candidates/$cand/$(uuidgen | tr 'A-F' 'a-f').png
  if ! printf '%s' "$OBJ" | grep -Eq "^$UUID_RE/candidates/$UUID_RE/$UUID_RE[.]png\$"; then
    rl "${p}_path_admitted=no"
    rl "${p}_round_trip=failed"
    return
  fi
  rl "${p}_path_admitted=yes"
  printf '%s' "$PIXEL" | base64 --decode > "$L/pixel.png" 2> /dev/null
  OBJ_LEFT=yes
  code=$(curl -sS -o "$L/$p-up.json" --max-time 30 -w '%{http_code}' -X POST \
    -H @"$h" -H 'Content-Type: image/png' --data-binary @"$L/pixel.png" \
    "$STORAGE_URL/storage/v1/object/public-assets/$OBJ" 2> "$L/$p-up.err")
  s=$?
  rl "${p}_upload_status=${code:-000}"
  if [ "$code" != 200 ]; then
    [ "$s" -eq 0 ] && OBJ_LEFT=no
    if [ -s "$L/$p-up.err" ]; then
      errline "${p}_upload_line" "$L/$p-up.err"
    else
      errline "${p}_upload_line" "$L/$p-up.json"
    fi
    rl "${p}_round_trip=failed"
    return
  fi
  object_rows "${p}_object_rows_before" "$L/$p-before.out"
  psql -X -w -At > "$L/$p-max.out" 2> /dev/null <<'SQL'
-- q:pgnet-max
select coalesce(max(id), 0) from net._http_response;
SQL
  before=$(head -n 1 "$L/$p-max.out")
  case $before in '' | *[!0-9]*) before=0 ;; esac
  psql -X -w -At > "$L/$p-del.out" 2> "$L/$p-del.err" <<SQL
-- q:delete
\set ON_ERROR_STOP on
select public.delete_storage_object('public-assets', '$OBJ');
SQL
  s=$?
  rl "${p}_delete_call_exit=$s"
  [ "$s" -ne 0 ] && errline "${p}_delete_call_line" "$L/$p-del.err"
  status=none
  for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
    psql -X -w -At > "$L/$p-wait.out" 2> /dev/null <<SQL
-- q:pgnet-wait
select 'd_status=' || coalesce((select status_code::text from net._http_response
  where id > $before and status_code = 200 order by id limit 1),
  (select status_code::text from net._http_response
  where id > $before order by id limit 1), 'none');
SQL
    status=$(dline d_status "$L/$p-wait.out")
    [ "$status" = 200 ] && break
    sleep 2
  done
  rl "${p}_delete_status=${status:-none}"
  object_rows "${p}_object_rows_after" "$L/$p-after.out"
  if [ "$(head -n 1 "$L/$p-after.out")" = 0 ]; then
    OBJ_LEFT=no
    rl "${p}_object_gone=yes"
  else
    rl "${p}_object_gone=no"
  fi
  if [ "$(value_of "${p}_object_rows_before")" = 1 ] && [ "$status" = 200 ] \
    && [ "$OBJ_LEFT" = no ]; then
    rl "${p}_round_trip=ok"
  else
    rl "${p}_round_trip=failed"
  fi
}

# create_key PREFIX STEP TYPE NAME BODY: the key created through the
# Management API with the JSON BODY, or read again when one of that name is
# listed; its value in CREATED and the gate's lines in CREATE_EXPECT.
create_key() {
  local p=$1 st=$2 t=$3 n=$4 code tries t0
  CREATED=
  keys_read "$p"
  if key_listed "$t" "$n"; then
    rl "${p}_already=yes"
    echo "  A $t key named $n is already listed; it is read again."
    CREATED=$(revealed "$t" "$n")
    CREATE_EXPECT="${p}_already=yes"
    return
  fi
  confirm "$st" "Step $st CREATES a $t key named $n on staging" \
    "(POST api-keys?reveal=true). The old key keeps working."
  printf '%s\n' "$5" > "$L/$p-body.json"
  code=$(curl -sS -o "$L/$p-new.json" --max-time 30 -w '%{http_code}' -X POST \
    -H @"$L/mgmt.h" -H 'Content-Type: application/json' \
    --data-binary @"$L/$p-body.json" "$API/$REF/api-keys?reveal=true" \
    2> "$L/$p-new.err")
  rl "${p}_create_status=${code:-000}"
  case $code in
    200 | 201) CREATED=$(jq -r '.api_key // ""' "$L/$p-new.json" 2> /dev/null) ;;
    *) errline "${p}_create_line" "$L/$p-new.json" ;;
  esac
  rm -f "$L/$p-new.json"
  t0=$SECONDS
  tries=0
  while :; do
    tries=$((tries + 1))
    keys_read "${p}w" > /dev/null
    key_listed "$t" "$n" && break
    [ "$tries" -ge 24 ] && break
    sleep 5
  done
  rl "${p}_listed=$(yn key_listed "$t" "$n")"
  rl "${p}_listed_after_s=$((SECONDS - t0))"
  CREATE_EXPECT="${p}_confirmed=yes ${p}_create_status=200|201 ${p}_listed=yes"
}

# by_hand PREFIX STEP: whether this run's note stands in for STEP's log read,
# which the route could not serve; records it.
by_hand() {
  [ "$BYHAND_STEP" = "$2" ] || return 1
  rl "${1}_log_source=dashboard-by-hand"
  rl "${1}_log_note=$BYHAND_NOTE"
  return 0
}

# ---- Step 0: the tools ------------------------------------------------------

step 0 "the tools"
export GODEBUG=asyncpreemptoff=1
[ "$FRESH" = no ] && rl "s0_resumed_from=$FROM"
TF_VERSION=$(terraform version 2> /dev/null | head -n 1 | sed -n 's/^Terraform //p')
rl "s0_terraform=${TF_VERSION:-none}"
rl "s0_godebug=$GODEBUG"
PSQL_MAJOR=$(psql --version 2> /dev/null | sed -E 's/[^0-9]*([0-9]+).*/\1/')
rl "s0_psql_major=${PSQL_MAJOR:-none}"
NODE_MAJOR=$(node --version 2> /dev/null | cut -d. -f1)
rl "s0_node=${NODE_MAJOR:-none}"
for t in aws jq curl shasum git uuidgen base64 caffeinate; do
  command -v "$t" > /dev/null && rl "s0_$t=yes" || rl "s0_$t=no"
done
gh auth status > /dev/null 2>&1 && rl "s0_gh_signed_in=yes" \
  || rl "s0_gh_signed_in=no"
printf '%s' "$ATTEMPT" | grep -Eq '^[0-9]{8}T[0-9]{6}Z[.][0-9a-f]{4,40}$' \
  && rl "s0_attempt_shape=ok" || rl "s0_attempt_shape=bad"
is_sha "$DEPLOY" && rl "s0_deploy_commit_shape=ok" || rl "s0_deploy_commit_shape=bad"
rl "s0_unattended=$UNATTENDED"
gate 0 "Step 1 (the target)" \
  's0_terraform=v1.17.*' 's0_godebug=asyncpreemptoff=1' \
  's0_psql_major=1[6-9]|[2-9][0-9]' 's0_node=v24' 's0_aws=yes' 's0_jq=yes' \
  's0_curl=yes' 's0_shasum=yes' 's0_git=yes' 's0_uuidgen=yes' 's0_base64=yes' \
  's0_caffeinate=yes' 's0_gh_signed_in=yes' 's0_attempt_shape=ok' \
  's0_deploy_commit_shape=ok'

# ---- Step 1: the target -----------------------------------------------------

step 1 "the target, the new names and the root's state of record"
REF=$(tfvar project_ref "$SB_VARS")
PID=$(tfvar public_project_id "$SB_VARS")
ORIGIN=$(tfvar public_origin "$SB_VARS")
ACCOUNT_WANT=$(tfvar aws_account_id "$AWS_VARS")
REGION=$(tfvar aws_region "$AWS_VARS")
PARAMETER_PATH=$(tfvar parameter_path "$AWS_VARS")
CLUSTER=$(tfvar name_prefix "$AWS_VARS")-$(tfvar environment "$AWS_VARS")
SERVICE=$CLUSTER-frontend
PARAM=$PARAMETER_PATH/PUBLIC_SUPABASE_PUBLISHABLE_KEY
rl "s1_project_ref=${REF:-none}"
rl "s1_project_id=${PID:-none}"
rl "s1_public_origin=${ORIGIN:-none}"
rl "s1_region=${REGION:-none}"
rl "s1_parameter_path=${PARAMETER_PATH:-none}"
test -n "$ACCOUNT_WANT" && rl "s1_account_read=yes" || rl "s1_account_read=no"
rl "s1_service=$CLUSTER $SERVICE"
rl "s1_param_name=$PARAM"
REST_URL="https://$REF.supabase.co/rest/v1/nominations?select=id&project_id=eq.$PID&limit=1"
FN_URL="https://$REF.supabase.co/functions/v1/account-access"
ABSENT=$PID/candidates/00000000-0000-4000-8000-000000000000/00000000-0000-4000-8000-000000000000.png
if valid_name "$NEW_P" && valid_name "$NEW_S"; then
  rl "s1_new_names_valid=yes"
  rl "s1_new_publishable_name=$NEW_P"
  rl "s1_new_secret_name=$NEW_S"
else
  rl "s1_new_names_valid=no"
fi
[ "$NEW_P" != "$NEW_S" ] && rl "s1_new_names_distinct=yes" || rl "s1_new_names_distinct=no"
[ "$(tfvar functions_publishable_key_name "$SB_VARS")" = "$NEW_P" ] \
  && rl "s1_tfvars_publishable_name=yes" || rl "s1_tfvars_publishable_name=no"
[ "$(tfvar functions_secret_key_name "$SB_VARS")" = "$NEW_S" ] \
  && rl "s1_tfvars_secret_name=yes" || rl "s1_tfvars_secret_name=no"

# in_use VAR: the variable's value before the last commit that changed its
# line in terraform.tfvars; `default`, the variable's default, before any.
in_use() {
  local c v
  c=$(git -C "$ROOT" log -n 1 --format=%H -G "$1[[:space:]]*=" -- "$SB_VARS" \
    2> /dev/null)
  v=
  if is_sha "$c"; then
    git -C "$ROOT" show "$c^:$SB_VARS" > "$L/s1-prior.tfvars" 2> /dev/null \
      && v=$(tfvar "$1" "$L/s1-prior.tfvars")
  fi
  printf '%s' "${v:-default}"
}
INUSE_P=$(in_use functions_publishable_key_name)
INUSE_S=$(in_use functions_secret_key_name)
valid_name "$INUSE_P" && rl "s1_inuse_publishable_name=$INUSE_P" \
  || rl "s1_inuse_publishable_name=invalid"
valid_name "$INUSE_S" && rl "s1_inuse_secret_name=$INUSE_S" \
  || rl "s1_inuse_secret_name=invalid"
[ "$NEW_P" != "$INUSE_P" ] && [ "$NEW_S" != "$INUSE_S" ] \
  && rl "s1_new_names_differ=yes" || rl "s1_new_names_differ=no"
git -C "$ROOT" status --porcelain -- "$T" "$MODULE" > "$L/s1-status.out" \
  2> "$L/s1-status.err"
S=$?
rl "s1_status_exit=$S"
[ "$S" -ne 0 ] && errline s1_status_line "$L/s1-status.err"
[ "$S" -eq 0 ] && [ ! -s "$L/s1-status.out" ] && rl "s1_tree_clean=yes" \
  || rl "s1_tree_clean=no"
HEAD_SHA=$(git -C "$ROOT" rev-parse HEAD 2> /dev/null)
is_sha "$HEAD_SHA" && rl "s1_head=$HEAD_SHA" || rl "s1_head=none"
gate 1 "Step 2 (the secrets)" \
  's1_service=openvaa-staging openvaa-staging-frontend' \
  's1_param_name=/openvaa/staging/frontend/PUBLIC_SUPABASE_PUBLISHABLE_KEY' \
  's1_project_ref=cofbsatfrdysyphajsky' \
  's1_project_id=00000000-0000-0000-0000-000000000001' \
  's1_public_origin=https://staging.openvaa.org' 's1_region=eu-north-1' \
  's1_parameter_path=/openvaa/staging/frontend' 's1_account_read=yes' \
  's1_new_names_valid=yes' 's1_new_names_distinct=yes' \
  's1_tfvars_publishable_name=yes' 's1_tfvars_secret_name=yes' \
  's1_inuse_publishable_name=!invalid' 's1_inuse_secret_name=!invalid' \
  's1_new_names_differ=yes' 's1_status_exit=0' 's1_tree_clean=yes' \
  's1_head=[0-9a-f]*'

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

terraform -chdir="$DNS_MAIL" init -input=false -no-color -lockfile=readonly \
  > "$L/s3-dns-init.log" 2>&1
S=$?
rl "s3_dns_mail_init_exit=$S"
[ "$S" -ne 0 ] && errline s3_dns_mail_init_line "$L/s3-dns-init.log"
SMTP_USER=$(terraform -chdir="$DNS_MAIL" output -raw smtp_username 2> "$L/s3-smtp.err")
S1=$?
SMTP_PASS=$(terraform -chdir="$DNS_MAIL" output -raw smtp_password 2>> "$L/s3-smtp.err")
S2=$?
rl "s3_smtp_output_exit=$((S1 + S2))"
[ $((S1 + S2)) -ne 0 ] && errline s3_smtp_output_line "$L/s3-smtp.err"
test -n "$SMTP_USER" && test -n "$SMTP_PASS" && rl "s3_smtp_read=yes" \
  || rl "s3_smtp_read=no"
IDP_JWKS=$(aws ssm get-parameter --with-decryption \
  --name "$PARAMETER_PATH/IDENTITY_PROVIDER_DECRYPTION_JWKS" \
  --query Parameter.Value --output text 2> "$L/s3-idp.err")
S1=$?
CALLBACK_VALUE=$(aws ssm get-parameter --with-decryption \
  --name "$PARAMETER_PATH/IDENTITY_CALLBACK_SERVER_SECRET" \
  --query Parameter.Value --output text 2>> "$L/s3-idp.err")
S2=$?
rl "s3_identity_read_exit=$((S1 + S2))"
[ $((S1 + S2)) -ne 0 ] && errline s3_identity_line "$L/s3-idp.err"
test -n "$IDP_JWKS" && test -n "$CALLBACK_VALUE" \
  && rl "s3_identity_values_read=yes" || rl "s3_identity_values_read=no"
tf init -input=false -no-color -lockfile=readonly > "$L/s3-init.log" 2>&1
S=$?
rl "s3_init_exit=$S"
[ "$S" -ne 0 ] && errline s3_init_line "$L/s3-init.log"
gate 3 "Step 4 (the prechecks)" \
  's3_pooler_read_exit=0' 's3_pooler_host_read=yes' 's3_root_present=yes' \
  's3_conn_exit=0' 's3_account_read_exit=0' 's3_account_ok=yes' \
  's3_dns_mail_init_exit=0' 's3_smtp_output_exit=0' 's3_smtp_read=yes' \
  's3_identity_read_exit=0' 's3_identity_values_read=yes' 's3_init_exit=0'

# ---- Step 4: the prechecks, read-only ---------------------------------------

step 4 "the prechecks, read-only"
jq -n --arg pid "$PID" \
  '{operation: "check-code", project_id: $pid, code: "rotation-sitting-check"}' \
  > "$L/check-body.json"
jq -n --arg pid "$PID" \
  '{operation: "confirm-address", project_id: $pid,
    email: "rotation-sitting@example.invalid", locale: "en"}' \
  > "$L/confirm-body.json"
{
  echo "select timestamp, event_message"
  echo "from logs"
  echo "where source = 'function_logs'"
  echo "  and event_message like '%[api-keys]%'"
  echo "order by timestamp desc"
  echo "limit 200"
} > "$L/logs.sql"
{
  echo "-- q:poll-cleanup"
  echo "select public.delete_storage_object('public-assets', '$ABSENT');"
  echo "select coalesce((select status_code::text from net._http_response"
  echo "  order by id desc limit 1), 'none');"
} > "$L/poll.sql"
CODE=$(curl -sS -o "$L/s4-health.json" --max-time 20 -w '%{http_code}' \
  "$ORIGIN/api/health" 2> "$L/s4-health.err")
S=$?
rl "s4_health_status=${CODE:-000}"
[ "$S" -ne 0 ] && errline s4_health_line "$L/s4-health.err"
BUILD=$(jq -r '.build // ""' "$L/s4-health.json" 2> /dev/null)
[ -n "$BUILD" ] && [ "$BUILD" = "$DEPLOY" ] && rl "s4_served_build_ok=yes" \
  || rl "s4_served_build_ok=no"
CODE=$(curl -sS -L -o "$L/s4-page.html" --max-time 20 -w '%{http_code}' \
  "$ORIGIN/" 2> "$L/s4-page.err")
rl "s4_page_status=${CODE:-000}"
SERVED=$(served_key "$L/s4-page.html")
rm -f "$L/s4-page.html"
rl "s4_served_shape=$(shape_word "$SERVED")"

for w in deploy destroy; do
  gh run list --workflow "$w.yml" --json status --limit 20 \
    > "$L/s4-$w-runs.json" 2> "$L/s4-$w-runs.err"
  S=$?
  rl "s4_${w}_runs_read_exit=$S"
  [ "$S" -ne 0 ] && errline "s4_${w}_runs_line" "$L/s4-$w-runs.err"
  rl "s4_${w}_runs_active=$(jq '[.[] | select(.status | IN("queued",
    "in_progress", "waiting", "pending", "requested"))] | length' \
    "$L/s4-$w-runs.json" 2> /dev/null || echo unread)"
done

keys_read s4
rl "s4_publishable_count=$(key_count publishable)"
rl "s4_secret_count=$(key_count secret)"
CODE=$(mgmt_get s4-secrets secrets "$L/s4-secrets.json")
rl "s4_secrets_status=$CODE"
jq -r '.[] | .name' "$L/s4-secrets.json" > "$L/s4-secret-names.txt" 2> /dev/null
rm -f "$L/s4-secrets.json"
for n in publishable secret; do
  grep -qx "FUNCTIONS_$(printf '%s' "$n" | tr a-z A-Z)_KEY_NAME" \
    "$L/s4-secret-names.txt" && rl "s4_fn_${n}_name_set=yes" \
    || rl "s4_fn_${n}_name_set=no"
done

cat > "$L/row.sql" <<'SQL'
-- q:row
\set ON_ERROR_STOP on
select 's4_row_shape=' || coalesce((select case
  when value like 'sb\_secret\_%' then 'sb_secret'
  when value like 'eyJ%' then 'jwt' else 'other' end
  from public.storage_config where key = 'secret_key'), 'absent');
select 'd_digest=' || encode(sha256(convert_to(value, 'UTF8')), 'hex')
from public.storage_config where key = 'secret_key';
select 'd_url=' || value from public.storage_config where key = 'supabase_url';
select 'd_behind=' || behind_cloudflare::text from private.deployment_settings;
SQL
psql -X -w -At < "$L/row.sql" > "$L/s4-row.out" 2> "$L/s4-row.err"
S=$?
rl "s4_row_exit=$S"
[ "$S" -ne 0 ] && errline s4_row_line "$L/s4-row.err"
copy_lines s4_row_shape "$L/s4-row.out"
STORAGE_URL=$(dline d_url "$L/s4-row.out")
BEHIND=$(dline d_behind "$L/s4-row.out")
case $STORAGE_URL in
  https://*"$REF"*) rl "s4_storage_url_ok=yes" ;;
  *) rl "s4_storage_url_ok=no" ;;
esac
case $BEHIND in true | false) rl "s4_behind_read=yes" ;; *) rl "s4_behind_read=no" ;; esac

set --
if [ "$FRESH" = yes ]; then
  OLD_P=$(awk '$1 == "publishable" { print $2; exit }' "$L/keys.txt")
  OLD_S=$(awk '$1 == "secret" { print $2; exit }' "$L/keys.txt")
  OLD_P_ID=$(key_id publishable "$OLD_P")
  OLD_S_ID=$(key_id secret "$OLD_S")
  rl "s4_new_publishable_listed=$(yn key_listed publishable "$NEW_P")"
  rl "s4_new_secret_listed=$(yn key_listed secret "$NEW_S")"
  set -- 's4_publishable_count=1' 's4_secret_count=1' \
    's4_new_publishable_listed=no' 's4_new_secret_listed=no'
else
  PRIOR=$(ls -t "$REPLY_DIR/$REPLY_BASE-$ATTEMPT-"*.txt 2> /dev/null | head -n 1)
  if [ -n "$PRIOR" ]; then
    rl "s4_prior_reply=yes"
    pv() { sed -n "s/^answer_$1=//p" "$PRIOR" | tail -n 1; }
    OLD_P=$(pv s4_old_publishable_name)
    OLD_S=$(pv s4_old_secret_name)
    OLD_P_ID=$(pv s4_old_publishable_id)
    OLD_S_ID=$(pv s4_old_secret_id)
    [ "$(pv s1_new_publishable_name)" = "$NEW_P" ] \
      && [ "$(pv s1_new_secret_name)" = "$NEW_S" ] \
      && rl "s4_prior_names_match=yes" || rl "s4_prior_names_match=no"
    { [ "$(pv pk4_passed)" = yes ] || [ "$(pv s4_prior_pk4_passed)" = yes ]; } \
      && PRIOR_PK4=yes
    { [ "$(pv sk4_passed)" = yes ] || [ "$(pv s4_prior_sk4_passed)" = yes ]; } \
      && PRIOR_SK4=yes
    rl "s4_prior_pk4_passed=$PRIOR_PK4"
    rl "s4_prior_sk4_passed=$PRIOR_SK4"
  else
    rl "s4_prior_reply=no"
  fi
  OLD_P_LISTED=$(yn key_listed publishable "$OLD_P")
  NEW_P_LISTED=$(yn key_listed publishable "$NEW_P")
  OLD_S_LISTED=$(yn key_listed secret "$OLD_S")
  NEW_S_LISTED=$(yn key_listed secret "$NEW_S")
  rl "s4_old_publishable_listed=$OLD_P_LISTED"
  rl "s4_new_publishable_listed=$NEW_P_LISTED"
  rl "s4_old_secret_listed=$OLD_S_LISTED"
  rl "s4_new_secret_listed=$NEW_S_LISTED"
  rl "s4_unknown_count=$(awk -v op="$OLD_P" -v np="$NEW_P" -v os="$OLD_S" \
    -v ns="$NEW_S" '($1 == "publishable" && $2 != op && $2 != np) \
    || ($1 == "secret" && $2 != os && $2 != ns) { n++ } END { print n + 0 }' \
    "$L/keys.txt")"
  [ "$OLD_P_LISTED" = no ] && ARMED_P=yes
  [ "$OLD_S_LISTED" = no ] && ARMED_S=yes
  set -- 's4_prior_reply=yes' 's4_prior_names_match=yes' 's4_unknown_count=0'
  [ "$FROM_ORD" -gt "$(ord P1)" ] && set -- "$@" 's4_new_publishable_listed=yes'
  [ "$FROM_ORD" -gt "$(ord S1)" ] && set -- "$@" 's4_new_secret_listed=yes'
fi
valid_name "$OLD_P" && rl "s4_old_publishable_name=$OLD_P" \
  || rl "s4_old_publishable_name=none"
valid_name "$OLD_S" && rl "s4_old_secret_name=$OLD_S" || rl "s4_old_secret_name=none"
printf '%s' "$OLD_P_ID" | grep -Eq '^[A-Za-z0-9-]{1,64}$' \
  && rl "s4_old_publishable_id=$OLD_P_ID" || rl "s4_old_publishable_id=none"
printf '%s' "$OLD_S_ID" | grep -Eq '^[A-Za-z0-9-]{1,64}$' \
  && rl "s4_old_secret_id=$OLD_S_ID" || rl "s4_old_secret_id=none"
[ "$OLD_P" = "$INUSE_P" ] && [ "$OLD_S" = "$INUSE_S" ] \
  && rl "s4_old_names_tracked=yes" || rl "s4_old_names_tracked=no"

# The values, read only where they are needed: the old publishable key for
# the served page, the old secret key for the row and for a restore, and a
# new key already created on a resume.
OLD_PUB=$(revealed publishable "$OLD_P")
OLD_SEC=$(revealed secret "$OLD_S")
key_listed publishable "$NEW_P" && NEW_PUB=$(revealed publishable "$NEW_P")
key_listed secret "$NEW_S" && NEW_SEC=$(revealed secret "$NEW_S")
which_key() {
  if [ -n "$1" ] && [ "$1" = "$OLD_PUB" ]; then echo old
  elif [ -n "$1" ] && [ "$1" = "$NEW_PUB" ]; then echo new
  else echo other; fi
}
rl "s4_served_is=$(which_key "$SERVED")"
SERVED=
D=$(dline d_digest "$L/s4-row.out")
if [ -n "$D" ] && [ -n "$OLD_SEC" ] && [ "$D" = "$(digest "$OLD_SEC")" ]; then
  rl "s4_row_is=old"
elif [ -n "$D" ] && [ -n "$NEW_SEC" ] && [ "$D" = "$(digest "$NEW_SEC")" ]; then
  rl "s4_row_is=new"
else
  rl "s4_row_is=other"
fi
D=
if [ "$FRESH" = yes ] || [ "$FROM_ORD" -le "$(ord S1)" ]; then
  set -- "$@" 's4_row_is=old'
elif [ "$FROM" = S2 ]; then
  set -- "$@" 's4_row_is=old|new'
else
  set -- "$@" 's4_row_is=new'
fi
if [ "$FRESH" = yes ] || [ "$FROM_ORD" -le "$(ord P1)" ]; then
  set -- "$@" 's4_served_is=old'
elif [ "$FROM" = P2 ]; then
  set -- "$@" 's4_served_is=old|new'
else
  set -- "$@" 's4_served_is=new'
fi

if [ "$FRESH" = yes ]; then
  headers "$OLD_PUB" "$L/old-pub.h"
  # A worker logs each kind once per entry, so a warm worker that logged
  # before the sitting logs nothing new; nothing changed the names before
  # the sitting, so the six hours before it count.
  log_wait s4 "$L/old-pub.h" $((SITTING_T0 - 21600)) "publishable $OLD_P" \
    "secret $OLD_S"
  if [ "$LOG_READ" = yes ]; then
    set -- "$@" 's4_log_entry_seen=yes' 's4_log_legacy=0'
  elif by_hand s4 4; then
    :
  else
    NEEDS=dashboard-log-read
    set -- "$@" 's4_log_status=200'
  fi
  set -- "$@" 's4_access_status=!5[0-9][0-9]|000' \
    's4_confirm_status=!5[0-9][0-9]|000' 's4_access_5xx=0'
fi
gate 4 "Step P1 (CREATING the new publishable key)" "$@" \
  's4_health_status=200' 's4_served_build_ok=yes' 's4_page_status=200' \
  's4_served_shape=publishable' 's4_deploy_runs_read_exit=0' \
  's4_deploy_runs_active=0' 's4_destroy_runs_read_exit=0' \
  's4_destroy_runs_active=0' 's4_keys_status=200' 's4_secrets_status=200' \
  's4_fn_publishable_name_set=yes' 's4_fn_secret_name_set=yes' \
  's4_row_exit=0' 's4_row_shape=sb_secret' \
  's4_storage_url_ok=yes' 's4_behind_read=yes' \
  's4_old_publishable_name=!none' 's4_old_secret_name=!none' \
  's4_old_publishable_id=!none' 's4_old_secret_id=!none' \
  's4_old_names_tracked=yes'
start_poller
rl "s4_poller_started=yes"

# ---- Step P1: the new publishable key ---------------------------------------
if want P1; then

step P1 "the new publishable key, created"
create_key pk1 P1 publishable "$NEW_P" "$(jq -n --arg n "$NEW_P" \
  '{type: "publishable", name: $n}')"
NEW_PUB=$CREATED
CREATED=
rl "pk1_new_shape=$(shape_word "$NEW_PUB")"
HARD=yes gate P1 "Step P2 (the parameter and new tasks)" $CREATE_EXPECT \
  'pk1_new_shape=publishable'

fi

# ---- Step P2: the parameter and new tasks -----------------------------------
if want P2; then

step P2 "the parameter, new tasks, and the served page"
[ -n "$NEW_PUB" ] || NEW_PUB=$(revealed publishable "$NEW_P")
rl "pk2_new_shape=$(shape_word "$NEW_PUB")"
HARD=yes gate P2 "the switch of the frontend" 'pk2_new_shape=publishable'
confirm P2 "Step P2 WRITES the new publishable key into $PARAM and starts" \
  "new frontend tasks (a forced new deployment of $SERVICE). Tasks started" \
  "before it keep the old key until they are replaced."
printf '%s' "$NEW_PUB" | aws ssm put-parameter --name "$PARAM" \
  --type SecureString --value file:///dev/stdin --overwrite \
  > "$L/pk2-put.out" 2>&1
S=$?
rl "pk2_put_exit=$S"
[ "$S" -ne 0 ] && errline pk2_put_line "$L/pk2-put.out"
aws ecs update-service --cluster "$CLUSTER" --service "$SERVICE" \
  --force-new-deployment --query service.serviceName --output text \
  > "$L/pk2-update.out" 2>&1
S=$?
rl "pk2_update_exit=$S"
[ "$S" -ne 0 ] && errline pk2_update_line "$L/pk2-update.out"
aws ecs wait services-stable --cluster "$CLUSTER" --services "$SERVICE" \
  > "$L/pk2-wait.out" 2>&1
S=$?
rl "pk2_stable_exit=$S"
[ "$S" -ne 0 ] && errline pk2_stable_line "$L/pk2-wait.out"
TRIES=0
while :; do
  TRIES=$((TRIES + 1))
  curl -sS -L -o "$L/pk2-page.html" --max-time 20 "$ORIGIN/" 2> /dev/null
  SERVED=$(served_key "$L/pk2-page.html")
  rm -f "$L/pk2-page.html"
  [ "$(which_key "$SERVED")" = new ] && break
  [ "$TRIES" -ge 12 ] && break
  sleep 5
done
rl "pk2_served_is=$(which_key "$SERVED")"
SERVED=
rl "pk2_page_tries=$TRIES"
HARD=yes gate P2 "Step P3 (the function secret)" 'pk2_confirmed=yes' \
  'pk2_put_exit=0' 'pk2_update_exit=0' 'pk2_stable_exit=0' 'pk2_served_is=new'

fi

# ---- Step P3: FUNCTIONS_PUBLISHABLE_KEY_NAME --------------------------------
if want P3; then

step P3 "FUNCTIONS_PUBLISHABLE_KEY_NAME set to $NEW_P by the Supabase root"
keys_read pk3
rl "pk3_new_listed=$(yn key_listed publishable "$NEW_P")"
HARD=yes gate P3 "the plan" 'pk3_keys_status=200' 'pk3_new_listed=yes'
tf_plan pk3 "$L/pk3.tfplan" "functions_secret_key_name=$OLD_S"
if [ "$(value_of pk3_plan_exit)" = 0 ]; then
  rl "pk3_already=yes"
  echo "  The plan holds no change: the function secret already names $NEW_P."
  APPLIED_AT=$SITTING_T0
  rm -f "$L/pk3.tfplan"
  set -- 'pk3_already=yes'
else
  HARD=yes gate P3 "the apply" 'pk3_plan_exit=2' 'pk3_show_exit=0' \
    'pk3_facts_exit=0' 'pk3_changed_resources=1' "pk3_changed_address=$FS_ADDR" \
    'pk3_actions=update' \
    'pk3_changed_secret_names=FUNCTIONS_PUBLISHABLE_KEY_NAME|unread' \
    "pk3_after_publishable_name=$NEW_P|unread" "pk3_after_secret_name=$OLD_S|unread"
  confirm P3 "Step P3 APPLIES the plan above: the Edge Functions read the" \
    "publishable key named $NEW_P from then on."
  tf_apply pk3 "$L/pk3.tfplan"
  set -- 'pk3_confirmed=yes' 'pk3_apply_exit=0'
fi
P3_AT=$APPLIED_AT
tf_settled pk3 "functions_secret_key_name=$OLD_S"
HARD=yes gate P3 "Step P4 (the checks)" "$@" 'pk3_plan_after_exit=0'

fi

# ---- Step P4: the checks ----------------------------------------------------

# restore_p PREFIX: the old publishable name written back and read in the
# log; the sitting then stops at P4 with the old key in place.
restore_p() {
  echo
  printf '\033[1;31m%s\033[0m\n' "A check after the switch failed. The old name" \
    "$OLD_P is written back; the old key stays in place."
  tf_plan pk4r "$L/pk4r.tfplan" "functions_publishable_key_name=$OLD_P" \
    "functions_secret_key_name=$OLD_S"
  HARD=yes gate P4 "the restore apply" 'pk4r_plan_exit=2' 'pk4r_show_exit=0' \
    'pk4r_facts_exit=0' 'pk4r_changed_resources=1' \
    "pk4r_changed_address=$FS_ADDR" 'pk4r_actions=update' \
    'pk4r_changed_secret_names=FUNCTIONS_PUBLISHABLE_KEY_NAME|unread'
  tf_apply pk4r "$L/pk4r.tfplan"
  headers "$OLD_PUB" "$L/old-pub.h"
  log_wait pk4r "$L/old-pub.h" "$APPLIED_AT" "publishable $OLD_P"
  if [ "$(value_of pk4r_apply_exit)" = 0 ] \
    && [ "$(value_of pk4r_log_entry_seen)" = yes ]; then
    rl "pk4_restored=yes"
  else
    rl "pk4_restored=no"
  fi
  STOPPED=P4
  exit 1
}

if want P4; then

step P4 "the checks after the switch"
[ -n "$NEW_PUB" ] || NEW_PUB=$(revealed publishable "$NEW_P")
headers "$NEW_PUB" "$L/new-pub.h"
[ -n "${P3_AT:-}" ] || P3_AT=$(($(date -u +%s) - 1800))
log_wait pk4 "$L/new-pub.h" "$P3_AT" "publishable $NEW_P"
CODE=$(rest_code "$L/new-pub.h" pk4-rest)
rl "pk4_voter_status=$CODE"
poll_wait
BAD=no
case $(value_of pk4_access_5xx):$CODE in 0:200 | 0:206) ;; *) BAD=yes ;; esac
if [ "$LOG_READ" = yes ]; then
  [ "$(value_of pk4_log_entry_seen)" = yes ] && [ "$(value_of pk4_log_legacy)" = 0 ] \
    || BAD=yes
  rl "pk4_log_source=api"
fi
[ "$BAD" = yes ] && restore_p
if [ "$LOG_READ" != yes ] && ! by_hand pk4 P4; then
  NEEDS=dashboard-log-read
  STOPPED=P4
  exit 1
fi
rl "pk4_passed=yes"
PK4_OK=yes

fi

# ---- Step P5: the old publishable key deleted -------------------------------
if want P5; then

step P5 "the old publishable key deleted"
rl "pk5_gate_passed=$([ "$PK4_OK" = yes ] || [ "$PRIOR_PK4" = yes ] && echo yes || echo no)"
keys_read pk5
rl "pk5_old_listed=$(yn key_listed publishable "$OLD_P")"
rl "pk5_new_listed=$(yn key_listed publishable "$NEW_P")"
HARD=yes gate P5 "the delete" 'pk5_gate_passed=yes' 'pk5_keys_status=200' \
  'pk5_new_listed=yes'
if [ "$(value_of pk5_old_listed)" = no ]; then
  rl "pk5_already=yes"
  echo "  The old publishable key is already gone; nothing is deleted."
  ARMED_P=yes
  set -- 'pk5_already=yes'
else
  confirm P5 "Step P5 DELETES the old publishable key $OLD_P ($OLD_P_ID)." \
    "This cannot be undone: a page loaded before P2 is refused from then on."
  ARMED_P=yes
  CODE=$(curl -sS -o "$L/pk5-del.json" --max-time 30 -w '%{http_code}' -X DELETE \
    -H @"$L/mgmt.h" \
    "$API/$REF/api-keys/$OLD_P_ID?was_compromised=false&reason=scheduled_rotation" \
    2> "$L/pk5-del.err")
  rl "pk5_delete_status=${CODE:-000}"
  case $CODE in 200 | 204) ;; *) errline pk5_delete_line "$L/pk5-del.json" ;; esac
  rm -f "$L/pk5-del.json"
  keys_read pk5a
  rl "pk5_old_listed_after=$(yn key_listed publishable "$OLD_P")"
  set -- 'pk5_confirmed=yes' 'pk5_delete_status=200|204' 'pk5_old_listed_after=no'
fi
OLD_PUB=
HARD=yes gate P5 "Step P6 (the window)" "$@"

fi

# ---- Step P6: the window after the delete -----------------------------------
if want P6; then

step P6 "the window after the delete, $ROUNDS rounds five seconds apart"
[ -n "$NEW_PUB" ] || NEW_PUB=$(revealed publishable "$NEW_P")
headers "$NEW_PUB" "$L/new-pub.h"
T0=$SECONDS
VF=0
X5=0
I=0
while [ "$I" -lt "$ROUNDS" ]; do
  I=$((I + 1))
  case $(rest_code "$L/new-pub.h" pk6-rest) in 200 | 206) ;; *) VF=$((VF + 1)) ;; esac
  CODE=$(fn_code "$L/new-pub.h" pk6-fn)
  rm -f "$L/pk6-fn.json"
  case $CODE in 5[0-9][0-9]) X5=$((X5 + 1)) ;; esac
  sleep 5
done
poll_wait
rl "pk6_rounds=$I"
rl "pk6_window_s=$((SECONDS - T0))"
rl "pk6_voter_failed=$VF"
rl "pk6_access_5xx=$X5"
poll_facts pk6_ "P5 P6" > "$L/pk6-poll.txt"
copy_lines pk6_window_publishable "$L/pk6-poll.txt"
copy_lines pk6_poll_samples "$L/pk6-poll.txt"
HARD=yes gate P6 "the end of the publishable half" "pk6_rounds=$ROUNDS" \
  'pk6_voter_failed=0' 'pk6_access_5xx=0'

fi

# ---- Step S1: the new secret key --------------------------------------------
if want S1; then

step S1 "the new secret key, created"
create_key sk1 S1 secret "$NEW_S" "$(jq -n --arg n "$NEW_S" \
  '{type: "secret", name: $n, secret_jwt_template: {role: "service_role"}}')"
NEW_SEC=$CREATED
CREATED=
rl "sk1_new_shape=$(shape_word "$NEW_SEC")"
HARD=yes gate S1 "Step S2 (the storage_config row)" $CREATE_EXPECT \
  'sk1_new_shape=secret'

fi

# ---- Step S2: the storage_config row ----------------------------------------
if want S2; then

step S2 "the secret_key row of public.storage_config, by bootstrap.sql"
[ -n "$NEW_SEC" ] || NEW_SEC=$(revealed secret "$NEW_S")
rl "sk2_new_shape=$(shape_word "$NEW_SEC")"
HARD=yes gate S2 "the bootstrap" 'sk2_new_shape=secret' 's4_storage_url_ok=yes' \
  's4_behind_read=yes'
confirm S2 "Step S2 WRITES the new secret key into the secret_key row of" \
  "public.storage_config: infra/scripts/bootstrap.sql run again, with" \
  "SUPABASE_SECRET_KEY in its environment. Its other rows keep the values" \
  "step 4 read. The storage cleanup sends the new key from then on."
bootstrap_run sk2 "$NEW_SEC"
row_is sk2
HARD=yes gate S2 "Step S3 (the function secret)" 'sk2_confirmed=yes' \
  'sk2_bootstrap_exit=0' 'sk2_row_exit=0' 'sk2_row_is=new'

fi

# ---- Step S3: FUNCTIONS_SECRET_KEY_NAME -------------------------------------
if want S3; then

step S3 "FUNCTIONS_SECRET_KEY_NAME set to $NEW_S by the Supabase root"
keys_read sk3
rl "sk3_new_listed=$(yn key_listed secret "$NEW_S")"
HARD=yes gate S3 "the plan" 'sk3_keys_status=200' 'sk3_new_listed=yes'
tf_plan sk3 "$L/sk3.tfplan"
if [ "$(value_of sk3_plan_exit)" = 0 ]; then
  rl "sk3_already=yes"
  echo "  The plan holds no change: the function secret already names $NEW_S."
  APPLIED_AT=$SITTING_T0
  rm -f "$L/sk3.tfplan"
  set -- 'sk3_already=yes'
else
  HARD=yes gate S3 "the apply" 'sk3_plan_exit=2' 'sk3_show_exit=0' \
    'sk3_facts_exit=0' 'sk3_changed_resources=1' "sk3_changed_address=$FS_ADDR" \
    'sk3_actions=update' \
    'sk3_changed_secret_names=FUNCTIONS_SECRET_KEY_NAME|unread' \
    "sk3_after_publishable_name=$NEW_P|unread" "sk3_after_secret_name=$NEW_S|unread"
  confirm S3 "Step S3 APPLIES the plan above: the Edge Functions read the" \
    "secret key named $NEW_S from then on."
  tf_apply sk3 "$L/sk3.tfplan"
  set -- 'sk3_confirmed=yes' 'sk3_apply_exit=0'
fi
S3_AT=$APPLIED_AT
tf_settled sk3
HARD=yes gate S3 "Step S4 (the checks)" "$@" 'sk3_plan_after_exit=0'

fi

# ---- Step S4: the checks ----------------------------------------------------

# restore_s: the old secret name and the old row written back and read; the
# sitting then stops at S4 with the old key in place.
restore_s() {
  local ok=yes
  echo
  printf '\033[1;31m%s\033[0m\n' "A check after the switch failed. The old name" \
    "$OLD_S and the old row are written back; the old key stays in place."
  tf_plan sk4r "$L/sk4r.tfplan" "functions_secret_key_name=$OLD_S"
  HARD=yes gate S4 "the restore apply" 'sk4r_plan_exit=2' 'sk4r_show_exit=0' \
    'sk4r_facts_exit=0' 'sk4r_changed_resources=1' \
    "sk4r_changed_address=$FS_ADDR" 'sk4r_actions=update' \
    'sk4r_changed_secret_names=FUNCTIONS_SECRET_KEY_NAME|unread'
  tf_apply sk4r "$L/sk4r.tfplan"
  bootstrap_run sk4r "$OLD_SEC"
  row_is sk4r
  log_wait sk4r "$L/new-pub.h" "$APPLIED_AT" "secret $OLD_S"
  [ "$(value_of sk4r_apply_exit)" = 0 ] || ok=no
  [ "$(value_of sk4r_bootstrap_exit)" = 0 ] || ok=no
  [ "$(value_of sk4r_row_is)" = old ] || ok=no
  [ "$(value_of sk4r_log_entry_seen)" = yes ] || ok=no
  rl "sk4_restored=$ok"
  STOPPED=S4
  exit 1
}

if want S4; then

step S4 "the checks after the switch"
[ -n "$NEW_PUB" ] || NEW_PUB=$(revealed publishable "$NEW_P")
[ -n "$NEW_SEC" ] || NEW_SEC=$(revealed secret "$NEW_S")
headers "$NEW_PUB" "$L/new-pub.h"
printf 'apikey: %s\n' "$NEW_SEC" > "$L/new-sec.h"
[ -n "${S3_AT:-}" ] || S3_AT=$(($(date -u +%s) - 1800))
log_wait sk4 "$L/new-pub.h" "$S3_AT" "secret $NEW_S"
S4_LOG_READ=$LOG_READ
confirm S4 "Step S4 WRITES one test object to staging's Storage, a 1x1 PNG in" \
  "public-assets uploaded with the new secret key, and has the cleanup" \
  "trigger's function delete it. The clean-up deletes it directly if it is" \
  "still there at the end."
round_trip sk4 "$L/new-sec.h"
poll_wait
BAD=no
[ "$(value_of sk4_access_5xx)" = 0 ] || BAD=yes
[ "$(value_of sk4_round_trip)" = ok ] || BAD=yes
if [ "$S4_LOG_READ" = yes ]; then
  [ "$(value_of sk4_log_entry_seen)" = yes ] && [ "$(value_of sk4_log_legacy)" = 0 ] \
    || BAD=yes
  rl "sk4_log_source=api"
fi
[ "$BAD" = yes ] && restore_s
if [ "$S4_LOG_READ" != yes ] && ! by_hand sk4 S4; then
  NEEDS=dashboard-log-read
  STOPPED=S4
  exit 1
fi
rl "sk4_passed=yes"
SK4_OK=yes

fi

# ---- Step S5: the old secret key deleted ------------------------------------
if want S5; then

step S5 "the old secret key deleted"
rl "sk5_gate_passed=$([ "$SK4_OK" = yes ] || [ "$PRIOR_SK4" = yes ] && echo yes || echo no)"
keys_read sk5
rl "sk5_old_listed=$(yn key_listed secret "$OLD_S")"
rl "sk5_new_listed=$(yn key_listed secret "$NEW_S")"
HARD=yes gate S5 "the delete" 'sk5_gate_passed=yes' 'sk5_keys_status=200' \
  'sk5_new_listed=yes'
if [ "$(value_of sk5_old_listed)" = no ]; then
  rl "sk5_already=yes"
  echo "  The old secret key is already gone; nothing is deleted."
  ARMED_S=yes
  set -- 'sk5_already=yes'
else
  confirm S5 "Step S5 DELETES the old secret key $OLD_S ($OLD_S_ID)." \
    "This cannot be undone: a cleanup still sending it is refused from then on."
  ARMED_S=yes
  CODE=$(curl -sS -o "$L/sk5-del.json" --max-time 30 -w '%{http_code}' -X DELETE \
    -H @"$L/mgmt.h" \
    "$API/$REF/api-keys/$OLD_S_ID?was_compromised=false&reason=scheduled_rotation" \
    2> "$L/sk5-del.err")
  rl "sk5_delete_status=${CODE:-000}"
  case $CODE in 200 | 204) ;; *) errline sk5_delete_line "$L/sk5-del.json" ;; esac
  rm -f "$L/sk5-del.json"
  keys_read sk5a
  rl "sk5_old_listed_after=$(yn key_listed secret "$OLD_S")"
  set -- 'sk5_confirmed=yes' 'sk5_delete_status=200|204' 'sk5_old_listed_after=no'
fi
OLD_SEC=
HARD=yes gate S5 "Step S6 (the window)" "$@"

fi

# ---- Step S6: the window after the delete -----------------------------------
if want S6; then

step S6 "the window after the delete, $ROUNDS rounds five seconds apart"
[ -n "$NEW_PUB" ] || NEW_PUB=$(revealed publishable "$NEW_P")
headers "$NEW_PUB" "$L/new-pub.h"
T0=$SECONDS
X5=0
I=0
while [ "$I" -lt "$ROUNDS" ]; do
  I=$((I + 1))
  CODE=$(fn_code "$L/new-pub.h" sk6-fn)
  rm -f "$L/sk6-fn.json"
  case $CODE in 5[0-9][0-9]) X5=$((X5 + 1)) ;; esac
  sleep 5
done
CLEAN=$(psql -X -w -At < "$L/poll.sql" 2> /dev/null | tail -n 1)
case $CLEAN in 401 | 403) CLEAN=refused ;; '') CLEAN=unread ;; esac
poll_wait
rl "sk6_rounds=$I"
rl "sk6_window_s=$((SECONDS - T0))"
rl "sk6_access_5xx=$X5"
rl "sk6_cleanup=$CLEAN"
poll_facts sk6_ "S5 S6" > "$L/sk6-poll.txt"
copy_lines sk6_window_privileged "$L/sk6-poll.txt"
copy_lines sk6_poll_samples "$L/sk6-poll.txt"
HARD=yes gate S6 "Step C1 (the probe)" "sk6_rounds=$ROUNDS" 'sk6_access_5xx=0' \
  'sk6_cleanup=!refused|unread|none'

fi

# ---- Step C1: the conformance probe -----------------------------------------
if want C1; then

step C1 "the conformance probe with the new publishable key"
[ -n "$NEW_PUB" ] || NEW_PUB=$(revealed publishable "$NEW_P")
# The poller's check-code call once a second spends account-access's
# per-caller budget (30 takes per ten minutes), and the probe's own
# check-code call is then answered 429. The poll's windows end at S6, so
# the poller stops here, and the probe waits until a check-code call is
# answered without 429, sleeping each answer's Retry-After (at most 660 s,
# four tries).
stop_poller
headers "$NEW_PUB" "$L/c1-pub.h"
WAITED=0
for TRY in 1 2 3 4; do
  BC=$(curl -sS -D "$L/c1-budget.hdr" -o /dev/null --max-time 30 \
    -w '%{http_code}' -X POST -H @"$L/c1-pub.h" \
    -H 'Content-Type: application/json' \
    --data-binary @"$L/check-body.json" "$FN_URL" 2> /dev/null)
  [ "$BC" = 429 ] || break
  RA=$(tr -d '\r' < "$L/c1-budget.hdr" \
    | sed -nE 's/^[Rr]etry-[Aa]fter:[[:space:]]*([0-9]+).*$/\1/p' | head -n 1)
  RA=${RA:-600}
  [ "$RA" -gt 660 ] && RA=660
  sleep $((RA + 5))
  WAITED=$((WAITED + RA + 5))
done
rm -f "$L/c1-pub.h" "$L/c1-budget.hdr"
rl "c1_budget_status=${BC:-000}"
rl "c1_budget_waited_s=$WAITED"
SUPABASE_ACCESS_TOKEN=$TOKEN SUPABASE_PUBLISHABLE_KEY=$NEW_PUB \
  node infra/scripts/probe-hosted.mjs --root "$T" \
  > "$L/c1-probe.out" 2> "$L/c1-probe.err"
S=$?
rl "c1_probe_exit=$S"
rl "c1_probe_passed=$(grep -c '^PASS ' "$L/c1-probe.out")"
rl "c1_probe_failed=$(grep -c '^FAIL ' "$L/c1-probe.out")"
grep -E '^(FAIL|COULD NOT RUN) ' "$L/c1-probe.out" > "$L/c1-bad.txt"
scrub "$L/c1-bad.txt" > "$L/c1-bad-scrubbed.txt"
while IFS= read -r x; do rl "c1_probe_line=$x"; done < "$L/c1-bad-scrubbed.txt"
[ "$S" -ne 0 ] && [ ! -s "$L/c1-bad-scrubbed.txt" ] \
  && errline c1_probe_line "$L/c1-probe.err"
ISSUED=$(sed -n 's/^NOTE key-model: issued \([^;]*\);.*/\1/p' "$L/c1-probe.out" \
  | head -n 1 | tr -cd 'A-Za-z0-9_/, ')
rl "c1_key_model_issued=${ISSUED:-none}"
# The legacy anon and service_role keys stay listed while disabled; the
# named keys must be the two new ones alone.
rl "c1_key_model_named=$(printf '%s' "$ISSUED" | tr ',' '\n' | sed 's/^ *//' \
  | grep -v '^legacy/' | LC_ALL=C sort | paste -s -d, - | sed 's/,/, /g')"
LEGACY=$(sed -n 's/^NOTE key-model: issued [^;]*; legacy keys \(.*\)$/\1/p' \
  "$L/c1-probe.out" | head -n 1 | tr -cd 'a-z ')
rl "c1_legacy_state=${LEGACY:-unread}"
gate C1 "Step C2 (the final log read)" 'c1_probe_exit=0' 'c1_probe_failed=0' \
  "c1_key_model_named=publishable/$NEW_P, secret/$NEW_S" \
  'c1_legacy_state=disabled'

fi

# ---- Step C2: the final log read --------------------------------------------
if want C2; then

step C2 "the final log read"
[ -n "$NEW_PUB" ] || NEW_PUB=$(revealed publishable "$NEW_P")
headers "$NEW_PUB" "$L/new-pub.h"
log_wait c2 "$L/new-pub.h" $(($(date -u +%s) - 82800)) \
  "publishable $NEW_P" "secret $NEW_S"
if [ "$LOG_READ" = yes ]; then
  rl "log_source=api"
  while read -r k v n; do
    if [ "$n" = - ]; then
      rl "log_line=[api-keys] the $k key is read from $v"
    else
      rl "log_line=[api-keys] the $k key is read from $v entry $n"
    fi
  done < "$L/c2-log.txt"
  gate C2 "Step C3 (the secrets file)" 'c2_log_entry_seen=yes' 'c2_log_legacy=0'
elif by_hand c2 C2; then
  rl "log_source=dashboard-by-hand note=$BYHAND_NOTE"
else
  NEEDS=dashboard-log-read
  STOPPED=C2
  exit 1
fi

fi

# ---- Step C3: the secrets file ----------------------------------------------
if want C3; then

step C3 "the secrets file's two keys replaced"
if [ "$UNATTENDED" != yes ]; then
  rl "c3_secrets_file=not-used"
  echo "  No secrets file was given; the new keys are in the dashboard."
else
  keys_read c3
  rl "c3_old_publishable_listed=$(yn key_listed publishable "$OLD_P")"
  rl "c3_old_secret_listed=$(yn key_listed secret "$OLD_S")"
  rl "c3_new_publishable_listed=$(yn key_listed publishable "$NEW_P")"
  rl "c3_new_secret_listed=$(yn key_listed secret "$NEW_S")"
  [ -n "$NEW_PUB" ] || NEW_PUB=$(revealed publishable "$NEW_P")
  [ -n "$NEW_SEC" ] || NEW_SEC=$(revealed secret "$NEW_S")
  rl "c3_new_shapes=$(shape_word "$NEW_PUB") $(shape_word "$NEW_SEC")"
  HARD=yes gate C3 "the update of the secrets file" 'c3_keys_status=200' \
    'c3_old_publishable_listed=no' 'c3_old_secret_listed=no' \
    'c3_new_publishable_listed=yes' 'c3_new_secret_listed=yes' \
    'c3_new_shapes=publishable secret'
  confirm C3 "Step C3 WRITES the new publishable and secret keys into the" \
    "secrets file, in place of the two old ones, after a mode-600 backup" \
    "beside it."
  MODE_BEFORE=$(stat -f %Lp "$SECRETS_FILE" 2> /dev/null || stat -c %a "$SECRETS_FILE")
  BACKUP=$SECRETS_FILE.bak-$(date -u +%Y%m%dT%H%M%SZ)
  cp "$SECRETS_FILE" "$BACKUP" && chmod 600 "$BACKUP"
  S=$?
  rl "c3_backup_exit=$S"
  rl "c3_backup_mode=$(stat -f %Lp "$BACKUP" 2> /dev/null || stat -c %a "$BACKUP")"
  case $(cd "$(dirname "$BACKUP")" && pwd -P)/ in
    "$(cd "$ROOT" && pwd -P)"/*)
      if git -C "$ROOT" check-ignore -q "$BACKUP"; then
        rl "c3_backup_ignored=yes"
      else
        rm -f "$BACKUP"
        rl "c3_backup_ignored=no"
      fi ;;
    *) rl "c3_backup_ignored=outside-the-tree" ;;
  esac
  HARD=yes gate C3 "the rewrite" 'c3_backup_exit=0' 'c3_backup_mode=600' \
    'c3_backup_ignored=yes|outside-the-tree'
  SEEN_P=no
  SEEN_S=no
  while IFS= read -r line || [ -n "$line" ]; do
    case $line in
      SUPABASE_PUBLISHABLE_KEY=*)
        printf 'SUPABASE_PUBLISHABLE_KEY=%s\n' "$NEW_PUB"; SEEN_P=yes ;;
      SUPABASE_SECRET_KEY=*)
        printf 'SUPABASE_SECRET_KEY=%s\n' "$NEW_SEC"; SEEN_S=yes ;;
      *) printf '%s\n' "$line" ;;
    esac
  done < "$SECRETS_FILE" > "$L/secrets.new"
  [ "$SEEN_P" = yes ] || printf 'SUPABASE_PUBLISHABLE_KEY=%s\n' "$NEW_PUB" >> "$L/secrets.new"
  [ "$SEEN_S" = yes ] || printf 'SUPABASE_SECRET_KEY=%s\n' "$NEW_SEC" >> "$L/secrets.new"
  line=
  cat "$L/secrets.new" > "$SECRETS_FILE"
  S=$?
  rm -f "$L/secrets.new"
  rl "c3_write_exit=$S"
  [ "$(secret_from_file SUPABASE_PUBLISHABLE_KEY)" = "$NEW_PUB" ] \
    && rl "c3_file_publishable_new=yes" || rl "c3_file_publishable_new=no"
  [ "$(secret_from_file SUPABASE_SECRET_KEY)" = "$NEW_SEC" ] \
    && rl "c3_file_privileged_new=yes" || rl "c3_file_privileged_new=no"
  MODE_AFTER=$(stat -f %Lp "$SECRETS_FILE" 2> /dev/null || stat -c %a "$SECRETS_FILE")
  [ "$MODE_AFTER" = "$MODE_BEFORE" ] && rl "c3_mode_kept=yes" || rl "c3_mode_kept=no"
  HARD=yes gate C3 "the end of the sitting" 'c3_confirmed=yes' 'c3_write_exit=0' \
    'c3_file_publishable_new=yes' 'c3_file_privileged_new=yes' 'c3_mode_kept=yes'
fi

fi

say "The sitting is complete"
CUR=done
DONE=yes
exit 0
