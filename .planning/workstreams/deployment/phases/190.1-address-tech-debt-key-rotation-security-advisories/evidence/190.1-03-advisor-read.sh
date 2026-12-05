#!/usr/bin/env bash
# The Security Advisor read of phase 190.1 (plan 03): one read-only request
# to the hosted Supabase Security Advisor of the staging project, through the
# Management API, with its lint list printed as named lines. It writes nothing
# to the project. The one request it makes is
#   GET https://api.supabase.com/v1/projects/<ref>/advisors/security
# Supabase marks that endpoint experimental ("subject to change or
# removal"), so this is a one-time evidence read and no gate runs it.
#
# Run it at the repository root, or from any directory:
#   bash <path to this file> --attempt ID [--secrets-file F]
#
# Steps:
#   0  the tools: curl, jq, git. Reads only.
#   1  the target: project_ref from the staging Supabase root's
#      terraform.tfvars, which must be twenty lower-case letters.
#   2  the access token: SUPABASE_ACCESS_TOKEN= from --secrets-file (a file
#      of NAME=value lines, mode 600 or 400, refused inside the tree unless
#      Git ignores it), or else typed without echo. It must read sbp_
#      followed by token characters; another shape stops here, before any
#      request.
#   3  the read: one GET of the advisor, which prints s3_status=<code>. On
#      200 with a lints array of the documented shape it prints one line per
#      lint, ordered by level (ERROR, WARN, INFO) and then by name,
#        lint=<LEVEL> <name> <schema or -> <entity or -> <title>
#      then lints_error=, lints_warn=, lints_info= and s3_result=ok. In the
#      name, schema and entity a run of white space, = or : becomes _, and
#      in the title a space. An answer of another shape prints
#      s3_result=unexpected_shape, and a status other than 200 prints
#      s3_result=http_error; neither prints anything of the body.
#
# The token lives only in this script's process and in a mode-600 header
# file in a umask 077 temporary directory, which curl reads with -H @file; it
# is on no command line and in no output. The temporary directory is removed
# on every exit, an interrupt too, and the reply is then printed, copied to
# the clipboard, and saved to tmp/190.1/advisor-read-reply-<attempt>-<UTC
# time>.txt (Git ignores tmp/). With --secrets-file the script reads no
# other name from that file and asks nothing.
#
# Exit codes: 0 the read succeeded and every lint was printed; 1 the read
# stopped (a tool missing, a target or token of the wrong shape, a status
# other than 200, an answer of another shape); 2 a usage error or a refused
# secrets file, before anything ran.
#
# SITTING_TTY and SITTING_ROOT replace the terminal and the repository root
# for the self-test; an operator sets neither.

usage() {
  echo "usage: bash $0 --attempt ID [--secrets-file F]" >&2
  exit 2
}

ATTEMPT=
SECRETS_FILE=
while [ $# -gt 0 ]; do
  [ $# -ge 2 ] || usage
  case $1 in
    --attempt) ATTEMPT=$2 ;;
    --secrets-file) SECRETS_FILE=$2 ;;
    *) usage ;;
  esac
  shift 2
done
case $ATTEMPT in '' | *[!A-Za-z0-9.]*) usage ;; esac

export LC_ALL=C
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
      git -C "$ROOT" check-ignore -q "$SECRETS_FILE" 2> /dev/null \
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
exec 4>&1 5>&2

VARS=infra/envs/staging/supabase/terraform.tfvars
API=https://api.supabase.com
REPLY_DIR=$ROOT/tmp/190.1
unset SUPABASE_ACCESS_TOKEN

L=$(umask 077; mktemp -d "${TMPDIR:-/tmp}/openvaa-advisor.XXXXXX") || exit 2
(umask 077; : > "$L/reply.txt")
CUR=0
STOPPED=
DONE=
TOKEN=

rl() {
  printf '%s\n' "$*" >> "$L/reply.txt"
  printf '  %s\n' "$*"
}

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

stop() {
  STOPPED=$CUR
  exit 1
}

finish() {
  trap - EXIT INT TERM
  exec 1>&4 2>&5
  [ -z "$STOPPED" ] && [ "$DONE" != yes ] && STOPPED=$CUR
  local body gone=no stamp reply n=1
  TOKEN=
  unset TOKEN
  body=$(test -s "$L/reply.txt" && sed 's/^/answer_/' "$L/reply.txt")
  test -n "$L" && rm -rf "$L" && gone=yes
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  (umask 077; mkdir -p "$REPLY_DIR")
  reply=$REPLY_DIR/advisor-read-reply-$ATTEMPT-$stamp.txt
  while [ -e "$reply" ]; do
    n=$((n + 1))
    reply=$REPLY_DIR/advisor-read-reply-$ATTEMPT-$stamp-$n.txt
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
    echo "The read stopped at step $STOPPED."
  else
    echo "The read finished."
  fi
}
trap finish EXIT
trap 'exec 1>&4 2>&5; echo; echo "Interrupted."; exit 130' INT TERM

# ---- step 0: the tools --------------------------------------------------------

say "Step 0: the tools"
CUR=0
missing=0
for t in curl jq git; do
  if command -v "$t" > /dev/null; then
    rl "s0_$t=yes"
  else
    rl "s0_$t=no"
    missing=$((missing + 1))
  fi
done
[ "$missing" -eq 0 ] || stop

# ---- step 1: the target --------------------------------------------------------

say "Step 1: the target"
CUR=1
REF=$(sed -n 's/^project_ref *= *"\([^"]*\)".*/\1/p' "$VARS" 2> /dev/null | head -n 1)
case $REF in
  [a-z][a-z][a-z][a-z][a-z][a-z][a-z][a-z][a-z][a-z][a-z][a-z][a-z][a-z][a-z][a-z][a-z][a-z][a-z][a-z])
    rl "s1_project_ref=$REF" ;;
  *) rl "s1_project_ref=unreadable"; stop ;;
esac

# ---- step 2: the access token --------------------------------------------------

say "Step 2: the access token"
CUR=2
if [ "$UNATTENDED" = yes ]; then
  rl "s2_unattended=yes"
  TOKEN=$(secret_from_file SUPABASE_ACCESS_TOKEN)
else
  rl "s2_unattended=no"
  printf 'Paste the Supabase access token (it is not shown), then Enter: '
  IFS= read -rs TOKEN <&3 || TOKEN=
  echo
fi
case $TOKEN in
  sbp_*[!A-Za-z0-9_]* | '') rl "s2_token_shape=bad"; stop ;;
  sbp_?*) rl "s2_token_shape=ok" ;;
  *) rl "s2_token_shape=bad"; stop ;;
esac
(umask 077; printf 'Authorization: Bearer %s\n' "$TOKEN" > "$L/mgmt.h")
TOKEN=

# ---- step 3: the read -----------------------------------------------------------

say "Step 3: the advisor's lint list (one GET)"
CUR=3
code=$(curl -sS --max-time 60 -o "$L/body.json" -w '%{http_code}' \
  -H @"$L/mgmt.h" -H 'Accept: application/json' \
  "$API/v1/projects/$REF/advisors/security" 2> "$L/curl.err")
rc=$?
rm -f "$L/mgmt.h"
case $code in [0-9][0-9][0-9]) ;; *) code=000 ;; esac
rl "s3_status=$code"
if [ "$code" != 200 ]; then
  [ "$rc" -ne 0 ] && rl "s3_curl_exit=$rc"
  rl "s3_result=http_error"
  stop
fi

if ! jq -e '(.lints | type == "array") and all(.lints[];
      type == "object"
      and (.level == "ERROR" or .level == "WARN" or .level == "INFO")
      and (.name | type == "string") and (.name | length > 0)
      and (.title | type == "string"))' "$L/body.json" > /dev/null 2>&1; then
  rl "s3_result=unexpected_shape"
  stop
fi

jq -r '
  def tok: if . == null or . == "" then "-"
    else (tostring | gsub("[\\s=:]+"; "_")) end;
  def rank: if . == "ERROR" then 0 elif . == "WARN" then 1 else 2 end;
  def meta: (.metadata // {}) | if type == "object" then . else {} end;
  .lints
  | sort_by([(.level | rank), .name, ((meta.schema // "") | tostring),
      ((meta.name // "") | tostring)])
  | .[]
  | "lint=\(.level) \(.name | tok) \(meta.schema | tok) \(meta.name | tok) \(.title | gsub("[\\s=:]+"; " ") | ltrimstr(" ") | rtrimstr(" ") | .[0:200])"
  ' "$L/body.json" > "$L/lints.txt" 2> /dev/null \
  || { rl "s3_result=unexpected_shape"; stop; }
while IFS= read -r line; do rl "$line"; done < "$L/lints.txt"
for lv in ERROR WARN INFO; do
  n=$(jq --arg l "$lv" '[.lints[] | select(.level == $l)] | length' "$L/body.json")
  case $lv in
    ERROR) rl "lints_error=$n" ;;
    WARN) rl "lints_warn=$n" ;;
    INFO) rl "lints_info=$n" ;;
  esac
done
rl "s3_result=ok"
DONE=yes
exit 0
