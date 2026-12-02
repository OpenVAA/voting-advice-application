#!/usr/bin/env bash
# The staging secrets sitting of phase 190.1.1 (plan 15; run by plans 18 and
# 21). By default it rotates two secrets of staging, each as: a new value
# into a mode-600 file, the writes in the documented order, a check, and on
# a failed check the old value written back and a stop:
#   - the database password of the postgres role (D1 to D4), and
#   - the identity-callback server secret (I0 to I4).
# Two other modes stand beside the rotation: --check-root, which reads every
# precondition of a rotation and a fresh plan of the staging Supabase root
# and writes nothing, and --apply-root, which applies that root behind a
# plan gate that admits only the addresses it is given.
#
# Run it at the repository root, or from any directory:
#   bash <path to this file> --attempt ID [--from STEP] [--tree-commit SHA]
#     [--secrets-file F]
#   bash <path to this file> --attempt ID --check-root [--probe]
#     [--tree-commit SHA] [--secrets-file F]
#   bash <path to this file> --attempt ID --apply-root
#     --expect-addresses A[,B...] [--tree-commit SHA] [--secrets-file F]
#
# After each step the script checks the named lines against what the step
# must print and goes on by itself when all match; a gate whose lines differ
# stops the sitting. No gate asks, and nothing is retried.
#
# Steps:
#   0   Reads only. The tools: terraform 1.17, aws, psql 16 or later,
#       Node 24, jq, curl, openssl, shasum, git, caffeinate, gh signed in;
#       GODEBUG=asyncpreemptoff=1 is exported before the first Terraform
#       command (the workstation's Terraform is the x86 build under Rosetta).
#   1   Reads only. The target, from the tracked files at the tree commit:
#       the staging Supabase root's project ref, project id and public
#       origin; the AWS root's account, region, parameter path, cluster and
#       service. HEAD and the tree commit (--tree-commit, by default HEAD
#       when the sitting starts) are recorded, and a detached Git worktree of
#       the tree commit is made in the temporary directory, its provider lock
#       files made read-only. Every Terraform command and the probe run in
#       that worktree, so no uncommitted edit of the shared tree reaches a
#       plan. A rotation also reads its state directory (below).
#   2   Reads only. The secrets: the access token and the database
#       password, from the secrets file or typed without echo.
#   3   Reads only. The connection: the session pooler's host from the
#       staging GitHub environment's variable SUPABASE_POOLER_HOST, a
#       mode-600 password file, one select 1 under verify-full against the
#       committed root (on a resume, with the state directory's new password
#       when the file's no longer connects); the AWS session, whose account
#       must be the AWS root's; the Supabase root's other sensitive variables
#       where the runbook keeps them (the SMTP user and password from the
#       dns-mail root's outputs, the identity provider's decryption keys and
#       the callback secret from their parameters); terraform init of the
#       staging Supabase root.
#   4   Reads only. The prechecks: /api/health answering 200, the build it
#       serves recorded; no deploy.yml or destroy.yml run queued or running;
#       the staging environment's secrets listing SUPABASE_DB_PASSWORD (names
#       only); a fresh plan of the Supabase root with -detailed-exitcode,
#       whose changed addresses are recorded; and two calls of
#       identity-callback with an empty JSON body, one with the parameter's
#       value in x-identity-callback-secret (expected 400 bad_request) and
#       one with a random wrong value (expected 401 refused). With --probe,
#       the conformance probe runs with the publishable key the served page
#       inlines and the PG* connection. --check-root ends here and never
#       writes; a plan that reads a change stops it, naming the addresses.
#   D1  WRITES only after y. A new password of 40 letters and digits, made
#       into a mode-600 file of the state directory, sent with PATCH
#       /v1/projects/{ref}/database/password (scope database:write) from a
#       header file and a body built by jq --rawfile; answer 200, time
#       recorded. A new password already in force (a resume) is recognised
#       by connecting with it, and nothing is sent.
#   D2  Reads only, but WRITES the old password back on a failed check.
#       select 1 over the pooler with the new password until it answers, at
#       most 180 seconds in 2-second steps (d2_propagation_s=), then the old
#       password refused (d2_old_refused=yes), within the same bound. When
#       either fails, the old password is sent back by the same call, checked
#       to connect, and the sitting stops at D2.
#   D3  WRITES only after y. The new password set as the staging
#       environment's secret SUPABASE_DB_PASSWORD (gh secret set, from
#       standard input), its updatedAt read no earlier than D1's start; then,
#       unattended, the secrets file's SUPABASE_DB_PASSWORD line replaced in
#       place, its mode kept, after a mode-600 backup beside it. When gh
#       refuses the secret, the sitting stops with
#       needs=top-level-gh-secret-set: no deploy may start until the secret
#       is set; then resume with --from D3.
#   D4  Reads only. A fresh plan of the Supabase root with the new password
#       as TF_VAR_database_password, which must exit 0.
#   I0  Reads only. The parameter IDENTITY_CALLBACK_SERVER_SECRET's current
#       value kept as the old value in a mode-600 file of the state
#       directory, and the two calls of step 4 repeated as the baseline.
#   I1  WRITES only after y. A new value from openssl rand -hex 32 into a
#       mode-600 file of the state directory, written to the parameter with
#       aws ssm put-parameter --type SecureString --value file:///dev/stdin
#       --overwrite, read back equal (compared, never printed), its version
#       and modification time recorded. A parameter already holding the new
#       value (a resume) is recognised by comparison and not written again.
#   I2  WRITES only after y. A plan of the Supabase root with the new value
#       as TF_VAR_identity_callback_server_secret, gated through jq to
#       exactly one resource change, an in-place update of
#       module.supabase.supabase_edge_function_secrets.this whose secret
#       names after equal those before; then the poller starts (below) and
#       the plan is applied (i2_applied_utc=).
#   I3  WRITES only after y. A forced new deployment of the frontend service
#       and the wait for it to be stable (i3_stable_utc=); every running task
#       must have started after the parameter's modification time.
#   I4  Reads only, but WRITES the old value back on a failed identity
#       check. The new value answered 400 bad_request and the old 401
#       refused; a fresh plan with the new value exiting 0; /api/health 200;
#       the poller's lines and identity_window_bound=<i2_applied_utc>..
#       <i3_stable_utc>, the time in which the frontend's tasks could hold a
#       value the function refuses. When an identity check fails, the old
#       value is written back (the parameter, a plan gated to the one
#       function secrets update and its apply, new tasks), checked to be
#       accepted again, and the sitting stops at I4.
#   A1  --apply-root only; WRITES only after y. Steps 0 to 4 run with a plan
#       exit of 2 allowed; then a saved plan, gated through jq to resource
#       changes whose addresses equal --expect-addresses exactly, each an
#       in-place update and never a create, delete or replace, and its apply.
#   A2  --apply-root only; reads only. A fresh plan, which must exit 0.
#
# The state directory, tmp/190.1.1/staging-secrets-state (Git ignores tmp/),
# holds a rotation between runs: the old and new database passwords and
# callback values, each in a mode-600 file, and the times D1 began and the
# parameter was written. A fresh rotation refuses to start while it holds
# anything. It is removed when an unattended rotation completes; a rollback
# removes the new value it undid.
#
# --from STEP (D1 to D4, I0 to I4) resumes a stopped rotation at STEP. Steps
# 0 to 4 run again, with prechecks that accept the half-done state: a
# database already on the new password is recognised by connecting with the
# state directory's or the secrets file's value, and a parameter already new
# by comparing it with the state directory's file; when neither file
# explains the parameter, the sitting stops with
# needs=parameter-unrecognised. A resume never runs a writing step below
# STEP. After a stop at D2 resume at D1; after a stop at I4, at I1.
#
# The poller: a background subshell, started in I2 just before the apply
# (or at the first of I3 and I4 a resume runs) under caffeinate -i and
# stopped by I4 or the clean-up, writes once a second
#   <UTC> <epoch> <step> health=<code> old=<code> new=<code>
# where health is /api/health and old and new two calls of identity-callback
# with the old and the new value. From it the reply gets poll_samples=,
# poll_max_gap_s=, poll_5xx= and identity_switch_utc= (the first sample in
# which the new value was accepted).
#
# --secrets-file F runs the sitting unattended: the access token and the
# database password come from F (NAME=value lines, mode 600 or 400, never
# inside the tree unless Git ignores it, read only through secret_from_file),
# and every write confirmation is answered y. D3 rewrites its
# SUPABASE_DB_PASSWORD line.
#
# Secrets live only in this script's process and reach a command only
# through its environment, standard input or a mode-600 file in a umask 077
# directory; none is printed. A saved plan holds sensitive values and lives
# only in the temporary directory. The clean-up runs on every exit, an
# interrupt too: the poller is stopped, the worktree and the temporary
# directory are removed, and the reply is printed, copied to the clipboard,
# and saved to tmp/190.1.1/staging-secrets-reply-<attempt>-<UTC time>.txt.
#
# SITTING_TTY and SITTING_ROOT replace the terminal and the repository root
# for the self-test; an operator sets neither.

usage() {
  echo "usage: bash $0 --attempt ID [--from STEP] [--tree-commit SHA]" >&2
  echo "         [--secrets-file F]" >&2
  echo "       bash $0 --attempt ID --check-root [--probe] [--tree-commit SHA]" >&2
  echo "         [--secrets-file F]" >&2
  echo "       bash $0 --attempt ID --apply-root --expect-addresses A[,B...]" >&2
  echo "         [--tree-commit SHA] [--secrets-file F]" >&2
  exit 2
}

ATTEMPT=
MODE=rotate
MODES=0
PROBE=no
EXPECT=
TREE_COMMIT=
FROM=1
SECRETS_FILE=
while [ $# -gt 0 ]; do
  case $1 in
    --check-root) MODE=check; MODES=$((MODES + 1)); shift; continue ;;
    --apply-root) MODE=apply; MODES=$((MODES + 1)); shift; continue ;;
    --probe) PROBE=yes; shift; continue ;;
  esac
  [ $# -ge 2 ] || usage
  case $1 in
    --attempt) ATTEMPT=$2 ;;
    --expect-addresses) EXPECT=$2 ;;
    --tree-commit) TREE_COMMIT=$2 ;;
    --from) FROM=$2 ;;
    --secrets-file) SECRETS_FILE=$2 ;;
    *) usage ;;
  esac
  shift 2
done
case $ATTEMPT in '' | *[!A-Za-z0-9.]*) usage ;; esac
case $TREE_COMMIT in *[!0-9a-f]*) usage ;; esac
[ "$MODES" -le 1 ] || usage
[ "$PROBE" = no ] || [ "$MODE" = check ] \
  || { echo "--probe goes with --check-root" >&2; exit 2; }
[ "$MODE" = rotate ] || [ "$FROM" = 1 ] \
  || { echo "--from goes with a rotation" >&2; exit 2; }
case $FROM in
  1 | D[1-4] | I[0-4]) ;;
  *) echo "--from takes a step from D1 to D4 or I0 to I4" >&2; exit 2 ;;
esac
EXPECT_SORTED=
if [ "$MODE" = apply ]; then
  [ -n "$EXPECT" ] || { echo "--apply-root needs --expect-addresses" >&2; exit 2; }
  for a in $(printf '%s' "$EXPECT" | tr ',' ' '); do
    printf '%s' "$a" | grep -Eq '^[A-Za-z0-9_.-]+(\[[A-Za-z0-9_"-]+\])*$' \
      || { echo "an address takes letters, digits, _ . - and [\"key\"] only" >&2
        exit 2; }
  done
  EXPECT_SORTED=$(printf '%s\n' $(printf '%s' "$EXPECT" | tr ',' ' ') \
    | LC_ALL=C sort -u | paste -s -d ' ' -)
else
  [ -z "$EXPECT" ] || { echo "--expect-addresses goes with --apply-root" >&2; exit 2; }
fi

# ord STEP: the step's place in the rotation; want STEP: whether it runs.
ord() {
  case $1 in
    1) echo 1 ;;
    D?) echo $((4 + ${1#D})) ;;
    I?) echo $((9 + ${1#I})) ;;
  esac
}
FROM_ORD=$(ord "$FROM")
want() { [ "$MODE" = rotate ] && [ "$(ord "$1")" -ge "$FROM_ORD" ]; }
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
DNS_MAIL=infra/envs/staging/dns-mail
SB_VARS=$T/terraform.tfvars
AWS_VARS=infra/envs/staging/aws/terraform.tfvars
CA=infra/certs/supabase-root-2021-ca.crt
FS_ADDR=module.supabase.supabase_edge_function_secrets.this
API=https://api.supabase.com/v1/projects
REPO=OpenVAA/voting-advice-application
REPLY_DIR=$ROOT/tmp/190.1.1
REPLY_BASE=staging-secrets-reply
STATE=$REPLY_DIR/staging-secrets-state
TRIES=90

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
OLD_DB=
NEW_DB=
OLD_CB=
NEW_CB=
POLL_PID=
CAF_PID=
POLL_FACTS=no
PARAM_EPOCH=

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

utc() { date -u +%Y-%m-%dT%H:%M:%SZ; }

# scrub FILE: the file's text with every colour code, key, token, address
# and long run replaced, and = and : taken out, so a line passes the reply
# screen.
scrub() {
  tr -d '\r\033' < "$1" | sed -E \
    -e 's/\[[0-9;]*m//g' \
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
# not match; NAME==TEXT: must equal TEXT exactly). Goes on when every line
# matches; otherwise the sitting stops.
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
      '='*) [ "$val" = "${pat#=}" ] && ok=yes ;;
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
# on. Its line is <step in lower case>_confirmed.
confirm() {
  local step=$1 ans name
  name=$(printf '%s' "$1" | tr 'A-Z' 'a-z')_confirmed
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

# worktree_remove: the detached worktree of the tree commit, removed with
# everything Terraform wrote into it.
worktree_remove() {
  [ -d "$W" ] || return 0
  git -C "$ROOT" worktree remove --force "$W" > /dev/null 2>&1
  rm -rf "$W"
  git -C "$ROOT" worktree prune > /dev/null 2>&1
}

# The poll: once a second until the poller is stopped or the temporary
# directory is gone.
poll_once() {
  local stamp ep st h o n
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  ep=$(date -u +%s)
  st=$(cat "$L/step" 2> /dev/null)
  h=$(curl -sS -o /dev/null --max-time 5 -w '%{http_code}' \
    "$ORIGIN/api/health" 2> /dev/null)
  o=$(curl -sS -o /dev/null --max-time 5 -w '%{http_code}' -X POST \
    -H @"$L/poll-old.h" -H 'Content-Type: application/json' --data-binary '{}' \
    "$IDCB_URL" 2> /dev/null)
  n=$(curl -sS -o /dev/null --max-time 5 -w '%{http_code}' -X POST \
    -H @"$L/poll-new.h" -H 'Content-Type: application/json' --data-binary '{}' \
    "$IDCB_URL" 2> /dev/null)
  printf '%s %s %s health=%s old=%s new=%s\n' "$stamp" "$ep" "${st:-none}" \
    "${h:-000}" "${o:-000}" "${n:-000}"
}

start_poller() {
  [ -z "$POLL_PID" ] || return 0
  printf 'x-identity-callback-secret: %s\n' "$OLD_CB" > "$L/poll-old.h"
  printf 'x-identity-callback-secret: %s\n' "$NEW_CB" > "$L/poll-new.h"
  ( while test -d "$L" && ! test -e "$L/poll.stop"; do
      poll_once
      sleep 1
    done ) >> "$L/poll.txt" 2> /dev/null &
  POLL_PID=$!
  caffeinate -i -w "$POLL_PID" > /dev/null 2>&1 &
  CAF_PID=$!
  rl "poller_started_utc=$(utc)"
}

stop_poller() {
  [ -n "$POLL_PID" ] || return 0
  : > "$L/poll.stop" 2> /dev/null
  kill "$POLL_PID" 2> /dev/null
  wait "$POLL_PID" 2> /dev/null
  [ -n "$CAF_PID" ] && kill "$CAF_PID" 2> /dev/null
  POLL_PID=
  CAF_PID=
  rm -f "$L/poll-old.h" "$L/poll-new.h"
}

# poll_facts: the poll's lines, as reply lines, once.
poll_facts() {
  [ "$POLL_FACTS" = no ] && [ -f "$L/poll.txt" ] || return 0
  POLL_FACTS=yes
  awk '
    BEGIN { n = 0; gap = 0; x = 0; sw = "none" }
    NF >= 6 {
      n++
      if (n > 1 && $2 - prev > gap) gap = $2 - prev
      prev = $2
      for (i = 4; i <= 6; i++) { v = $i; sub(/^[a-z]*=/, "", v)
        if (v ~ /^5[0-9][0-9]$/) { x++; break } }
      if (sw == "none" && $6 == "new=400") sw = $1
    }
    END {
      print "poll_samples=" n
      print "poll_max_gap_s=" (n > 1 ? gap : "none")
      print "poll_5xx=" x
      print "identity_switch_utc=" sw
    }' "$L/poll.txt" > "$L/poll-facts.txt"
  while IFS= read -r x; do rl "$x"; done < "$L/poll-facts.txt"
}

finish() {
  trap - EXIT INT TERM
  exec 1>&4 2>&5
  [ -z "$STOPPED" ] && [ "$DONE" != yes ] && STOPPED=$CUR
  local body gone=no wt=no stamp reply n=1 st=
  stop_poller
  poll_facts
  [ -n "$NEEDS" ] && rl "needs=$NEEDS"
  if [ "$MODE" = rotate ] && [ -d "$STATE" ]; then
    if [ "$DONE" = yes ] && [ "$UNATTENDED" = yes ]; then
      rm -rf "$STATE" && st=removed
    elif [ -n "$(ls -A "$STATE" 2> /dev/null)" ]; then
      st=kept
    else
      rmdir "$STATE" 2> /dev/null && st=removed
    fi
    [ -n "$st" ] && rl "state_dir=$st"
  fi
  unset TOKEN DB_PASS SMTP_USER SMTP_PASS IDP_JWKS CALLBACK_VALUE SERVED WRONG \
    OLD_DB NEW_DB OLD_CB NEW_CB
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
  if [ "$NEEDS" = top-level-gh-secret-set ]; then
    echo
    printf '\033[1;31m%s\033[0m\n' \
      "The database runs on the new password, but the staging environment's" \
      "secret SUPABASE_DB_PASSWORD still holds the old one: no deploy may" \
      "start until it is set. Set it from the state directory's db-new file" \
      "(gh secret set SUPABASE_DB_PASSWORD --env staging < that file), then" \
      "resume with --from D3."
  fi
  if [ "$NEEDS" = parameter-unrecognised ]; then
    echo
    echo "The parameter IDENTITY_CALLBACK_SERVER_SECRET holds neither value of"
    echo "the state directory. Compare it with the function's by hand before"
    echo "any resume."
  fi
  if [ "$st" = kept ]; then
    echo
    echo "The state directory $STATE holds this rotation's old and new values"
    echo "(mode 600). Keep it until the rotation is resumed and completes."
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

yn() { "$@" && echo yes || echo no; }

mode_of() { stat -f %Lp "$1" 2> /dev/null || stat -c %a "$1"; }

# copy_lines PREFIX FILE: the lines of FILE that begin PREFIX, as reply
# lines.
copy_lines() {
  local x
  grep "^$1" "$2" > "$L/copy.txt" 2> /dev/null
  while IFS= read -r x; do rl "$x"; done < "$L/copy.txt"
}

# state_put NAME VALUE / state_get NAME: a mode-600 file of the state
# directory, written without a newline / read.
state_put() { printf '%s' "$2" > "$STATE/$1"; }
state_get() { cat "$STATE/$1" 2> /dev/null; }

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
  local s
  pgpass_write "$L/try.pgpass" "$1"
  PGPASSFILE=$L/try.pgpass psql -X -w -At -c 'select 1' > "$L/try.out" 2>&1
  s=$?
  rm -f "$L/try.pgpass"
  return $s
}

# db_wait VALUE WANT: up to TRIES rounds two seconds apart until VALUE
# connects (WANT=yes) or is refused (WANT=no); the seconds it took in WAITED.
db_wait() {
  local i=0 t0=$SECONDS got
  while :; do
    i=$((i + 1))
    if db_try "$1"; then got=yes; else got=no; fi
    [ "$got" = "$2" ] && { WAITED=$((SECONDS - t0)); return 0; }
    [ "$i" -ge "$TRIES" ] && { WAITED=$((SECONDS - t0)); return 1; }
    sleep 2
  done
}

# patch_password PREFIX STATEFILE: the database password set to the value
# of STATEFILE through the Management API; prints the HTTP status.
patch_password() {
  local code
  jq -n --rawfile p "$STATE/$2" '{password: $p}' > "$L/$1-body.json"
  code=$(curl -sS -o "$L/$1.json" --max-time 60 -w '%{http_code}' -X PATCH \
    -H @"$L/mgmt.h" -H 'Content-Type: application/json' \
    --data-binary @"$L/$1-body.json" "$API/$REF/database/password" \
    2> "$L/$1.err")
  rm -f "$L/$1-body.json"
  printf '%s' "${code:-000}"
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

# A time of the AWS CLI, a number or an ISO 8601 text with or without a
# fraction and an offset, as epoch seconds.
EPOCH_JQ='def epoch: if type == "number" then floor
  elif type == "string" then
    (capture("^(?<d>[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2})([.][0-9]+)?(?<z>Z|[+-][0-9]{2}:?[0-9]{2})?$") // null) as $c
    | if $c == null then empty else
      ($c.d + "Z" | fromdateiso8601)
      - (if ($c.z // "Z") == "Z" then 0
         else ((($c.z[1:3] | tonumber) * 3600 + ($c.z[-2:] | tonumber) * 60)
           * (if $c.z[0:1] == "+" then 1 else -1 end)) end) end
  else empty end;'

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

# tf_fresh PREFIX: a fresh plan of the Supabase root, not saved; its exit.
tf_fresh() {
  local s
  tf "$T" plan -input=false -no-color -lock-timeout=60s -detailed-exitcode \
    > "$L/$1-fresh.log" 2>&1
  s=$?
  rl "${1}_plan_exit=$s"
  [ "$s" -ne 0 ] && [ "$s" -ne 2 ] && errline "${1}_plan_line" "$L/$1-fresh.log"
}

# tf_apply PREFIX PLANFILE: the apply of a saved plan.
tf_apply() {
  local s
  tf "$T" apply -input=false -no-color -lock-timeout=60s "$2" \
    > "$L/$1-apply.log" 2>&1
  s=$?
  rl "${1}_apply_exit=$s"
  [ "$s" -ne 0 ] && errline "${1}_apply_line" "$L/$1-apply.log"
  rm -f "$2"
}

# fs_admitted PREFIX: whether the plan's facts are one in-place update of
# the function secrets resource that keeps the secret names and changes the
# callback secret alone.
fs_admitted() {
  [ "$(value_of "${1}_plan_exit")" = 2 ] \
    && [ "$(value_of "${1}_changed_resources")" = 1 ] \
    && [ "$(value_of "${1}_changed_address")" = "$FS_ADDR" ] \
    && [ "$(value_of "${1}_actions")" = update ] \
    && [ "$(value_of "${1}_names_kept")" = yes ] \
    && matches "$(value_of "${1}_changed_secret_names")" \
      'IDENTITY_CALLBACK_SERVER_SECRET|unread'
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

# param_put PREFIX STATEFILE: the callback parameter overwritten with the
# value of STATEFILE, from standard input; PREFIX_put_exit= and the version.
param_put() {
  local s
  aws ssm put-parameter --name "$CB_PARAM" --type SecureString \
    --value file:///dev/stdin --overwrite < "$STATE/$2" > "$L/$1-put.out" 2>&1
  s=$?
  rl "${1}_put_exit=$s"
  if [ "$s" -eq 0 ]; then
    rl "${1}_parameter_version=$(jq -r '.Version // "unread"' "$L/$1-put.out" \
      2> /dev/null | tr -cd '0-9a-z')"
  else
    errline "${1}_put_line" "$L/$1-put.out"
  fi
}

# param_value: the callback parameter's value, decrypted, into CALLBACK_VALUE.
param_value() {
  CALLBACK_VALUE=$(aws ssm get-parameter --with-decryption --name "$CB_PARAM" \
    --query Parameter.Value --output text 2> "$L/param.err")
}

# param_epoch: the callback parameter's modification time, in epoch seconds.
param_epoch() {
  aws ssm get-parameter --name "$CB_PARAM" --query Parameter.LastModifiedDate \
    --output json 2> "$L/param-epoch.err" | jq -r "$EPOCH_JQ epoch" 2> /dev/null \
    | head -n 1
}

# rollout PREFIX: a forced new deployment of the frontend service and the
# wait for it to be stable; PREFIX_update_exit= and PREFIX_stable_exit=.
rollout() {
  local s
  aws ecs update-service --cluster "$CLUSTER" --service "$SERVICE" \
    --force-new-deployment --query service.serviceName --output text \
    > "$L/$1-update.out" 2>&1
  s=$?
  rl "${1}_update_exit=$s"
  [ "$s" -ne 0 ] && errline "${1}_update_line" "$L/$1-update.out"
  aws ecs wait services-stable --cluster "$CLUSTER" --services "$SERVICE" \
    > "$L/$1-wait.out" 2>&1
  s=$?
  rl "${1}_stable_exit=$s"
  [ "$s" -ne 0 ] && errline "${1}_stable_line" "$L/$1-wait.out"
}

# prior_value NAME: NAME= in the newest saved reply that holds it, for a
# resume that did not run the step which wrote it.
prior_value() {
  local f
  for f in $(ls -t "$REPLY_DIR/$REPLY_BASE-"*.txt 2> /dev/null); do
    grep -q "^answer_$1=" "$f" && { sed -n "s/^answer_$1=//p" "$f" | tail -n 1
      return; }
  done
  echo unread
}

# served_key PAGE: the publishable key the page's env line inlines, or
# nothing. SvelteKit 3 writes that line with the uneval of devalue (bare
# keys, void 0), SvelteKit 2 as JSON; the key is read from either, with or
# without quotes around its name. A publishable key holds no quote or
# backslash, so the value ends at the first quote.
served_key() {
  sed -nE 's/^[[:space:]]*env: (\{.*\})[[:space:]]*,?[[:space:]]*$/\1/p' "$1" \
    2> /dev/null | head -n 1 \
    | sed -nE 's/.*[{,]"?PUBLIC_SUPABASE_PUBLISHABLE_KEY"?:"([^"\\]*)".*/\1/p' \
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
[ "$FRESH" = no ] && rl "s0_resumed_from=$FROM"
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
[ "$MODE" = apply ] && rl "s0_expect_addresses=$EXPECT_SORTED"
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
set --
if [ "$MODE" = rotate ]; then
  git -C "$ROOT" check-ignore -q "$STATE" && rl "s1_state_dir_ignored=yes" \
    || rl "s1_state_dir_ignored=no"
  if [ -n "$(ls -A "$STATE" 2> /dev/null)" ]; then
    rl "s1_state_dir=present"
  else
    rl "s1_state_dir=absent"
  fi
  mkdir -p "$STATE" && chmod 700 "$STATE"
  rl "s1_state_dir_mode=$(mode_of "$STATE")"
  set -- 's1_state_dir_ignored=yes' 's1_state_dir_mode=700'
  if [ "$FRESH" = yes ]; then
    set -- "$@" 's1_state_dir=absent'
  elif [ "$FROM_ORD" -ge "$(ord D2)" ] && [ "$FROM_ORD" -le "$(ord D4)" ]; then
    set -- "$@" 's1_state_dir=present'
  fi
fi
gate 1 "Step 2 (the secrets)" "$@" \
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
rl "s3_passfile_mode=$(mode_of "$PGPASSFILE")"
psql -X -w -At -c 'select 1' > "$L/s3-conn.out" 2>&1
S=$?
DB_SOURCE=file
if [ "$S" -ne 0 ] && [ "$MODE" = rotate ] && [ -s "$STATE/db-new" ] \
  && db_try "$(state_get db-new)"; then
  DB_PASS=$(state_get db-new)
  pgpass_write "$PGPASSFILE" "$DB_PASS"
  DB_SOURCE=state-new
  S=0
fi
rl "s3_conn_exit=$S"
[ "$S" -ne 0 ] && errline s3_conn_line "$L/s3-conn.out"
set --
if [ "$MODE" = rotate ]; then
  rl "s3_db_source=$DB_SOURCE"
  if [ -s "$STATE/db-new" ]; then
    [ "$DB_PASS" = "$(state_get db-new)" ] && rl "s3_db_is=new" || rl "s3_db_is=old"
  else
    rl "s3_db_is=unrecorded"
  fi
  if [ "$FROM_ORD" -le "$(ord D1)" ]; then
    set -- 's3_db_source=file|state-new'
  elif [ "$FROM_ORD" -le "$(ord D3)" ]; then
    set -- 's3_db_source=file|state-new' 's3_db_is=new'
  else
    set -- 's3_db_source=file' 's3_db_is=new|unrecorded'
  fi
fi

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
SMTP_USER=$(terraform -chdir="$W/$DNS_MAIL" output -no-color -raw smtp_username \
  2> "$L/s3-smtp.err")
S1=$?
SMTP_PASS=$(terraform -chdir="$W/$DNS_MAIL" output -no-color -raw smtp_password \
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
param_value
S2=$?
cat "$L/param.err" >> "$L/s3-idp.err" 2> /dev/null
rl "s3_identity_read_exit=$((S1 + S2))"
[ $((S1 + S2)) -ne 0 ] && errline s3_identity_line "$L/s3-idp.err"
test -n "$IDP_JWKS" && test -n "$CALLBACK_VALUE" \
  && rl "s3_identity_values_read=yes" || rl "s3_identity_values_read=no"
tf "$T" init -input=false -no-color -lockfile=readonly > "$L/s3-init.log" 2>&1
S=$?
rl "s3_init_exit=$S"
[ "$S" -ne 0 ] && errline s3_init_line "$L/s3-init.log"
gate 3 "Step 4 (the prechecks)" "$@" \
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

case $MODE in
  check) set -- "$@" 's4_plan_exit=0' 's4_identity_current=400 bad_request' ;;
  apply) set -- "$@" 's4_plan_exit=0|2' 's4_identity_current=400 bad_request' ;;
  rotate)
    # Which value the parameter holds, by the state directory's files.
    if [ -s "$STATE/cb-new" ] && [ "$CALLBACK_VALUE" = "$(state_get cb-new)" ]; then
      PIS=new
    elif [ -s "$STATE/cb-old" ] && [ "$CALLBACK_VALUE" = "$(state_get cb-old)" ]; then
      PIS=old
    elif [ ! -e "$STATE/cb-new" ] && [ ! -e "$STATE/cb-old" ]; then
      PIS=unrecorded
    else
      PIS=other
      NEEDS=parameter-unrecognised
    fi
    rl "s4_parameter_is=$PIS"
    if [ "$FROM_ORD" -le "$(ord I0)" ]; then
      set -- "$@" 's4_plan_exit=0' 's4_parameter_is=unrecorded|old' \
        's4_identity_current=400 bad_request'
    elif [ "$FROM" = I1 ]; then
      set -- "$@" 's4_plan_exit=0|2' 's4_parameter_is=old|new' \
        's4_identity_current=400 bad_request|401 refused'
    elif [ "$FROM" = I2 ]; then
      set -- "$@" 's4_plan_exit=0|2' 's4_parameter_is=new' \
        's4_identity_current=400 bad_request|401 refused'
    else
      set -- "$@" 's4_plan_exit=0' 's4_parameter_is=new' \
        's4_identity_current=400 bad_request'
    fi ;;
esac
case $MODE in
  check) NEXT="the end of the check" ;;
  apply) NEXT="Step A1 (the gated apply)" ;;
  rotate) NEXT="Step $FROM" ; [ "$FRESH" = yes ] && NEXT="Step D1 (the database password)" ;;
esac
gate 4 "$NEXT" "$@" \
  's4_health_status=200' 's4_served_commit=[0-9a-f]*' 's4_page_status=200' \
  's4_served_shape=publishable' 's4_deploy_runs_read_exit=0' \
  's4_deploy_runs_active=0' 's4_destroy_runs_read_exit=0' \
  's4_destroy_runs_active=0' 's4_env_names_read_exit=0' 's4_env_db_named=yes' \
  's4_identity_wrong=401 refused'

if [ "$MODE" = check ]; then
  say "The root check is complete; nothing was written"
  CUR=done
  DONE=yes
  exit 0
fi

# ---- Steps A1 and A2: the gated apply of the root ---------------------------

if [ "$MODE" = apply ]; then
  step A1 "the Supabase root applied, gated to $EXPECT_SORTED"
  tf_plan a1 "$L/a1.tfplan"
  gate A1 "the apply" 'a1_plan_exit=2' "a1_changed_address==$EXPECT_SORTED" \
    'a1_actions=update'
  confirm A1 "Step A1 APPLIES the staging Supabase root: an in-place update of" \
    "$EXPECT_SORTED and nothing else."
  tf_apply a1 "$L/a1.tfplan"
  rl "a1_applied_utc=$(utc)"
  gate A1 "Step A2 (the fresh plan)" 'a1_confirmed=yes' 'a1_apply_exit=0'

  step A2 "a fresh plan of the Supabase root"
  tf_fresh a2
  gate A2 "the end of the apply" 'a2_plan_exit=0'
  say "The root apply is complete"
  CUR=done
  DONE=yes
  exit 0
fi

# ---- Step D1: the database password changed ---------------------------------
if want D1; then

step D1 "a new database password"
if [ -s "$STATE/db-new" ] && [ "$DB_PASS" = "$(state_get db-new)" ]; then
  rl "d1_already=yes"
  rl "d1_password_change=already"
  echo "  The database already runs on this rotation's new password."
else
  [ -s "$STATE/db-old" ] || state_put db-old "$DB_PASS"
  confirm D1 "Step D1 CHANGES the database password of staging's postgres role" \
    "(PATCH database/password). Every client that connects with the old" \
    "password is refused from then on; the deploy job until D3."
  NEW_DB=
  for i in 1 2 3 4 5; do
    NEW_DB=$(openssl rand -base64 48 2> /dev/null | tr -dc 'A-Za-z0-9' | cut -c 1-40)
    [ "${#NEW_DB}" -eq 40 ] && break
  done
  [ "${#NEW_DB}" -eq 40 ] && rl "d1_new_shape=ok" || rl "d1_new_shape=bad"
  state_put db-new "$NEW_DB"
  rl "d1_state_file_mode=$(mode_of "$STATE/db-new")"
  gate D1 "the change" 'd1_new_shape=ok' 'd1_state_file_mode=600'
  D1_START=$(utc)
  state_put d1-started "$D1_START"
  rl "d1_started_utc=$D1_START"
  CODE=$(patch_password d1 db-new)
  rl "d1_patch_status=$CODE"
  [ "$CODE" = 200 ] || errline d1_patch_line "$L/d1.json"
  rl "d1_patched_utc=$(utc)"
  [ "$CODE" = 200 ] && rl "d1_password_change=done" \
    || rl "d1_password_change=failed"
fi
gate D1 "Step D2 (the check)" 'd1_password_change=done|already'

fi

# ---- Step D2: the new password checked --------------------------------------
if want D2; then

step D2 "the new password connects and the old one is refused"
OLD_DB=$(state_get db-old)
NEW_DB=$(state_get db-new)
if db_wait "$NEW_DB" yes; then
  rl "d2_new_connects=yes"
  rl "d2_propagation_s=$WAITED"
  if db_wait "$OLD_DB" no; then
    rl "d2_old_refused=yes"
  else
    rl "d2_old_refused=no"
  fi
  rl "d2_old_refused_after_s=$WAITED"
else
  rl "d2_new_connects=no"
  rl "d2_propagation_s=none"
fi
if [ "$(value_of d2_new_connects)" != yes ] || [ "$(value_of d2_old_refused)" != yes ]; then
  say "The check failed: the old password is written back"
  CODE=$(patch_password d2r db-old)
  rl "d2_restore_status=$CODE"
  [ "$CODE" = 200 ] || errline d2_restore_line "$L/d2r.json"
  db_wait "$OLD_DB" yes && rl "d2_restored_connects=yes" \
    || rl "d2_restored_connects=no"
  rl "d2_restored_after_s=$WAITED"
  [ "$(value_of d2_restored_connects)" = yes ] && rm -f "$STATE/db-new"
else
  DB_PASS=$NEW_DB
  pgpass_write "$PGPASSFILE" "$DB_PASS"
fi
gate D2 "Step D3 (the staging environment's secret)" 'd2_new_connects=yes' \
  'd2_old_refused=yes'

fi

# ---- Step D3: the staging environment's secret and the secrets file ---------
if want D3; then

step D3 "the staging environment's secret and the secrets file"
NEW_DB=$(state_get db-new)
D1_START=$(state_get d1-started)
confirm D3 "Step D3 WRITES the new password into the staging environment's" \
  "secret SUPABASE_DB_PASSWORD and, unattended, into the secrets file."
gh secret set SUPABASE_DB_PASSWORD --env staging --repo "$REPO" \
  < "$STATE/db-new" > "$L/d3-set.out" 2>&1
S=$?
rl "d3_env_set_exit=$S"
if [ "$S" -ne 0 ]; then
  errline d3_env_set_line "$L/d3-set.out"
  NEEDS=top-level-gh-secret-set
  gate D3 "the secrets file" 'd3_env_set_exit=0'
fi
gh secret list --env staging --repo "$REPO" --json name,updatedAt \
  > "$L/d3-list.json" 2> "$L/d3-list.err"
S=$?
rl "d3_env_list_exit=$S"
[ "$S" -ne 0 ] && errline d3_env_list_line "$L/d3-list.err"
UPDATED=$(jq -r '[.[]? | select(.name == "SUPABASE_DB_PASSWORD")][0].updatedAt // ""' \
  "$L/d3-list.json" 2> /dev/null | tr -cd '0-9TZ:-')
rm -f "$L/d3-list.json"
rl "d3_env_updated_utc=${UPDATED:-unread}"
if [ -n "$UPDATED" ] && [ -n "$D1_START" ] && [[ ! "$UPDATED" < "$D1_START" ]]; then
  rl "d3_env_updated_after_d1=yes"
else
  rl "d3_env_updated_after_d1=no"
fi
set -- 'd3_confirmed=yes' 'd3_env_set_exit=0' 'd3_env_list_exit=0' \
  'd3_env_updated_after_d1=yes'
if [ "$UNATTENDED" != yes ]; then
  rl "d3_secrets_file=not-used"
  echo "  No secrets file was given: put the new password, in $STATE/db-new,"
  echo "  into your password manager."
else
  MODE_BEFORE=$(mode_of "$SECRETS_FILE")
  BACKUP=$SECRETS_FILE.bak-$(date -u +%Y%m%dT%H%M%SZ)
  cp "$SECRETS_FILE" "$BACKUP" && chmod 600 "$BACKUP"
  S=$?
  rl "d3_backup_exit=$S"
  rl "d3_backup_mode=$(mode_of "$BACKUP" 2> /dev/null)"
  case $(cd "$(dirname "$BACKUP")" && pwd -P)/ in
    "$(cd "$ROOT" && pwd -P)"/*)
      if git -C "$ROOT" check-ignore -q "$BACKUP"; then
        rl "d3_backup_ignored=yes"
      else
        rm -f "$BACKUP"
        rl "d3_backup_ignored=no"
      fi ;;
    *) rl "d3_backup_ignored=outside-the-tree" ;;
  esac
  gate D3 "the rewrite of the secrets file" 'd3_backup_exit=0' \
    'd3_backup_mode=600' 'd3_backup_ignored=yes|outside-the-tree'
  SEEN=no
  while IFS= read -r line || [ -n "$line" ]; do
    case $line in
      SUPABASE_DB_PASSWORD=*) printf 'SUPABASE_DB_PASSWORD=%s\n' "$NEW_DB"; SEEN=yes ;;
      *) printf '%s\n' "$line" ;;
    esac
  done < "$SECRETS_FILE" > "$L/secrets.new"
  [ "$SEEN" = yes ] || printf 'SUPABASE_DB_PASSWORD=%s\n' "$NEW_DB" >> "$L/secrets.new"
  line=
  cat "$L/secrets.new" > "$SECRETS_FILE"
  S=$?
  rm -f "$L/secrets.new"
  rl "d3_write_exit=$S"
  [ "$(secret_from_file SUPABASE_DB_PASSWORD)" = "$NEW_DB" ] \
    && rl "d3_file_db_new=yes" || rl "d3_file_db_new=no"
  [ "$(mode_of "$SECRETS_FILE")" = "$MODE_BEFORE" ] && rl "d3_mode_kept=yes" \
    || rl "d3_mode_kept=no"
  set -- "$@" 'd3_write_exit=0' 'd3_file_db_new=yes' 'd3_mode_kept=yes'
fi
gate D3 "Step D4 (the fresh plan)" "$@"

fi

# ---- Step D4: a fresh plan with the new password ----------------------------
if want D4; then

step D4 "a fresh plan of the Supabase root with the new password"
tf_fresh d4
gate D4 "Step I0 (the callback secret's baseline)" 'd4_plan_exit=0'

fi

# ---- Step I0: the callback secret's baseline --------------------------------
if want I0; then

step I0 "the callback secret's old value and the baseline calls"
param_value
S=$?
rl "i0_parameter_read_exit=$S"
[ "$S" -ne 0 ] && errline i0_parameter_line "$L/param.err"
if [ -s "$STATE/cb-old" ]; then
  [ "$CALLBACK_VALUE" = "$(state_get cb-old)" ] && rl "i0_old_kept=matches" \
    || rl "i0_old_kept=differs"
else
  state_put cb-old "$CALLBACK_VALUE"
  rl "i0_old_kept=written"
fi
rl "i0_state_file_mode=$(mode_of "$STATE/cb-old")"
OLD_CB=$(state_get cb-old)
rl "i0_identity_current=$(id_call i0-current "$OLD_CB")"
WRONG=$(openssl rand -hex 32 2> /dev/null)
[ -n "$WRONG" ] && [ "$WRONG" != "$OLD_CB" ] \
  && rl "i0_identity_wrong=$(id_call i0-wrong "$WRONG")" \
  || rl "i0_identity_wrong=no-value"
WRONG=
gate I0 "Step I1 (the parameter)" 'i0_parameter_read_exit=0' \
  'i0_old_kept=written|matches' 'i0_state_file_mode=600' \
  'i0_identity_current=400 bad_request' 'i0_identity_wrong=401 refused'

fi

# ---- Step I1: the parameter -------------------------------------------------
if want I1; then

step I1 "a new callback secret into the parameter"
if [ -s "$STATE/cb-new" ]; then
  rl "i1_value=reused"
else
  NEW_CB=$(openssl rand -hex 32 2> /dev/null | tr -cd '0-9a-f')
  state_put cb-new "$NEW_CB"
  rl "i1_value=made"
fi
NEW_CB=$(state_get cb-new)
printf '%s' "$NEW_CB" | grep -Eq '^[0-9a-f]{64}$' && rl "i1_value_shape=ok" \
  || rl "i1_value_shape=bad"
rl "i1_state_file_mode=$(mode_of "$STATE/cb-new")"
[ "$NEW_CB" != "$(state_get cb-old)" ] && rl "i1_value_differs=yes" \
  || rl "i1_value_differs=no"
gate I1 "the write" 'i1_value_shape=ok' 'i1_state_file_mode=600' \
  'i1_value_differs=yes'
param_value
if [ "$CALLBACK_VALUE" = "$NEW_CB" ]; then
  rl "i1_put=already"
  echo "  The parameter already holds the new value."
else
  confirm I1 "Step I1 WRITES a new value into $CB_PARAM. Tasks started from" \
    "now on read it; the function keeps the old value until I2."
  param_put i1 cb-new
  [ "$(value_of i1_put_exit)" = 0 ] && rl "i1_put=done" || rl "i1_put=failed"
fi
param_value
[ -n "$CALLBACK_VALUE" ] && [ "$CALLBACK_VALUE" = "$NEW_CB" ] \
  && rl "i1_read_back_equal=yes" || rl "i1_read_back_equal=no"
PARAM_EPOCH=$(param_epoch)
case $PARAM_EPOCH in
  '' | *[!0-9]*) rl "i1_parameter_modified_utc=unread" ;;
  *) state_put param-modified "$PARAM_EPOCH"
     rl "i1_parameter_modified_utc=$(date -u -r "$PARAM_EPOCH" +%Y-%m-%dT%H:%M:%SZ)" ;;
esac
gate I1 "Step I2 (the function secret)" 'i1_put=done|already' \
  'i1_read_back_equal=yes' 'i1_parameter_modified_utc=!unread'

fi

# The old and new callback values for the steps after I1 and the poller.
OLD_CB=$(state_get cb-old)
NEW_CB=$(state_get cb-new)

# ---- Step I2: the function secret -------------------------------------------
if want I2; then

step I2 "the function secret, by a plan of the Supabase root"
CALLBACK_VALUE=$NEW_CB
tf_plan i2 "$L/i2.tfplan"
gate I2 "the apply" 'i2_plan_exit=2' 'i2_changed_resources=1' \
  "i2_changed_address==$FS_ADDR" 'i2_actions=update' 'i2_names_kept=yes' \
  'i2_changed_secret_names=IDENTITY_CALLBACK_SERVER_SECRET|unread'
confirm I2 "Step I2 APPLIES the new callback secret to identity-callback. From" \
  "now until the new tasks serve (I3), every bank identification is refused."
start_poller
tf_apply i2 "$L/i2.tfplan"
rl "i2_applied_utc=$(utc)"
gate I2 "Step I3 (new tasks)" 'i2_confirmed=yes' 'i2_apply_exit=0'

fi

# ---- Step I3: new frontend tasks --------------------------------------------
if want I3; then

step I3 "new frontend tasks"
start_poller
confirm I3 "Step I3 starts new frontend tasks (a forced new deployment of" \
  "$SERVICE), which read the new value."
rollout i3
rl "i3_stable_utc=$(utc)"
[ -n "$PARAM_EPOCH" ] || PARAM_EPOCH=$(state_get param-modified)
[ -n "$PARAM_EPOCH" ] || PARAM_EPOCH=$(param_epoch)
aws ecs list-tasks --cluster "$CLUSTER" --service-name "$SERVICE" \
  --desired-status RUNNING --query taskArns --output json \
  > "$L/i3-tasks.json" 2> "$L/i3-tasks.err"
S=$?
rl "i3_tasks_read_exit=$S"
[ "$S" -ne 0 ] && errline i3_tasks_line "$L/i3-tasks.err"
set -- $(jq -r '.[]?' "$L/i3-tasks.json" 2> /dev/null)
if [ $# -gt 0 ]; then
  aws ecs describe-tasks --cluster "$CLUSTER" --tasks "$@" --output json \
    > "$L/i3-describe.json" 2> "$L/i3-describe.err"
  S=$?
  rl "i3_describe_exit=$S"
  [ "$S" -ne 0 ] && errline i3_describe_line "$L/i3-describe.err"
  jq -r "$EPOCH_JQ [.tasks[]? | .startedAt | epoch] | .[]" "$L/i3-describe.json" \
    > "$L/i3-started.txt" 2> /dev/null
  rl "i3_running_tasks=$(grep -c . "$L/i3-started.txt")"
  case $PARAM_EPOCH in
    '' | *[!0-9]*) rl "i3_tasks_after_parameter=unread" ;;
    *) awk -v p="$PARAM_EPOCH" 'NF { n++; if ($1 <= p) bad++ }
         END { exit !(n > 0 && bad == 0) }' "$L/i3-started.txt" \
         && rl "i3_tasks_after_parameter=yes" || rl "i3_tasks_after_parameter=no" ;;
  esac
else
  rl "i3_running_tasks=0"
  rl "i3_tasks_after_parameter=no"
fi
gate I3 "Step I4 (the checks)" 'i3_confirmed=yes' 'i3_update_exit=0' \
  'i3_stable_exit=0' 'i3_tasks_read_exit=0' 'i3_running_tasks=[1-9]*' \
  'i3_tasks_after_parameter=yes'

fi

# ---- Step I4: the checks ----------------------------------------------------
if want I4; then

step I4 "the checks after the switch"
start_poller
rl "i4_identity_new=$(id_call i4-new "$NEW_CB")"
rl "i4_identity_old=$(id_call i4-old "$OLD_CB")"
if [ "$(value_of i4_identity_new)" != "400 bad_request" ] \
  || [ "$(value_of i4_identity_old)" != "401 refused" ]; then
  say "An identity check failed: the old value is written back"
  param_put i4r cb-old
  CALLBACK_VALUE=$OLD_CB
  tf_plan i4r "$L/i4r.tfplan"
  if [ "$(value_of i4r_plan_exit)" = 0 ]; then
    rl "i4r_function=unchanged"
  elif fs_admitted i4r; then
    tf_apply i4r "$L/i4r.tfplan"
    rl "i4r_function=applied"
  else
    rl "i4r_function=plan-not-admitted"
    echo "  The plan back to the old value reads another change; the function"
    echo "  keeps the new value until the root is applied by hand."
  fi
  rollout i4r
  rl "i4r_identity_old=$(id_call i4r-old "$OLD_CB")"
  [ "$(value_of i4r_identity_old)" = "400 bad_request" ] \
    && [ "$(value_of i4r_put_exit)" = 0 ] && rm -f "$STATE/cb-new"
else
  CALLBACK_VALUE=$NEW_CB
  tf_fresh i4
  CODE=$(curl -sS -o /dev/null --max-time 20 -w '%{http_code}' \
    "$ORIGIN/api/health" 2> /dev/null)
  rl "i4_health_status=${CODE:-000}"
fi
stop_poller
poll_facts
A2=$(value_of i2_applied_utc)
[ "$A2" = $'\001' ] && A2=$(prior_value i2_applied_utc)
S3=$(value_of i3_stable_utc)
[ "$S3" = $'\001' ] && S3=$(prior_value i3_stable_utc)
rl "identity_window_bound=$A2..$S3"
gate I4 "the end of the rotation" 'i4_identity_new=400 bad_request' \
  'i4_identity_old=401 refused' 'i4_plan_exit=0' 'i4_health_status=200'

fi

say "The rotation is complete"
CUR=done
DONE=yes
exit 0
