#!/usr/bin/env bash
# Script A0 of phase 189.1.2 (plan 13) as one script: the parameter the new
# frontend task definition reads, PUBLIC_SUPABASE_PUBLISHABLE_KEY under the
# staging root's parameter_path, created with the publishable key; a
# read-only probe of research assumption A2 with the secret key; and the
# operator's decision on the push of the deploy commit. After each step the
# script checks the named lines against what the step must print and goes
# on by itself when all match; on a mismatch it shows each line and asks y
# or n. Nothing is retried.
#
# Run it from any directory:
#   bash <path to this file> --attempt ID --deploy-commit SHA [--from N]
#
# Steps:
#   0  the tools: aws, jq, curl, git, gh signed in; the shapes of the
#      attempt id and of the deploy commit. Reads only.
#   1  the target, from the tracked files: the parameter's name, built as
#      the module builds it, the staging AWS root's parameter_path and the
#      task environment list's Supabase key entry (which must be
#      PUBLIC_SUPABASE_PUBLISHABLE_KEY with source parameter); the former
#      parameter's name beside it; the project ref; the deploy commit
#      equal to refs/evidence/189.1.2/deploy. Reads only.
#   2  the AWS session, as the staging AWS runbook makes it, and its
#      account compared with the root's. Reads only.
#   3  the publishable key, typed without echo. Anything that does not
#      begin sb_publishable_ (a secret key, a JWT) stops the sitting here,
#      before any call that could send it.
#   4  the key seen served: one GET of the project's auth settings with
#      the key as apikey alone; its HTTP status. Reads only.
#   5  the parameter as it is now: absent, or present and equal to the
#      typed key, or present and different, compared in the shell.
#   6  WRITES, only after you type y: put-parameter as a SecureString
#      under the parameter store's default key, alias/aws/ssm, with the
#      value on standard input and the tags of the existing parameters.
#      It reads the parameter first: equal records s6_already=yes and
#      writes nothing; different stops the sitting, because this script
#      never replaces a value. The former parameter is left in place.
#   7  the read-back: present, its type, its key alias, a decrypted read
#      compared with the typed key in the shell, its shape, and the
#      former parameter still present. Reads only.
#   8  the read-only probe of assumption A2: the secret key, typed
#      without echo, must begin sb_secret_; it is sent once, as apikey
#      and as the Bearer, from a mode-600 header file, in one GET of the
#      auth admin users endpoint, one user per page. Only the HTTP status
#      is kept, and the key is unset as soon as the header file holds it.
#   9  the push decision. When step 8 answered 200 you type approve or
#      decline, and the reply says push= with that word; otherwise no
#      choice is offered and the reply says push=withheld.
#
# --from N (1 to 8) resumes a stopped sitting at step N. Steps 0 to 3
# (tools, target, session, the publishable key) and steps 8 and 9 always
# run; steps 4 to 7 run only when N is at most their number, so a resume
# after the write never writes again.
#
# Secrets are read with read -rs from the terminal, live only in this
# script's process, reach a command only through standard input or a
# mode-600 file in a umask 077 temporary directory, and are never printed.
# The clean-up runs on every exit, an interrupt too: the temporary
# directory is removed and the reply is printed, copied to the clipboard,
# and saved to tmp/189.1.2/parameter-reply-<attempt>-<UTC time>.txt (Git
# ignores tmp/).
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
case $FROM in [1-8]) ;; *) echo "--from takes a step from 1 to 8" >&2; exit 2 ;; esac

# want K: whether step K runs on this invocation.
want() {
  [ "$1" -le 3 ] || [ "$1" -ge "$FROM" ] || [ "$1" -ge 8 ]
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

AWS_VARS=$ROOT/infra/envs/staging/aws/terraform.tfvars
SB_VARS=$ROOT/infra/envs/staging/supabase/terraform.tfvars
TASK_ENV=$ROOT/infra/modules/frontend-service/task-environment.json
EVIDENCE_REF=refs/evidence/189.1.2/deploy
REPLY_DIR=$ROOT/tmp/189.1.2

L=$(umask 077; mktemp -d "${TMPDIR:-/tmp}/openvaa-sitting.XXXXXX") || exit 2
: > "$L/reply.txt"
CUR=0
STOPPED=
DONE=
PUB_KEY=
SEC_KEY=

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
    -e 's/sb_(secret|publishable)_[A-Za-z0-9_-]*/(KEY)/g' \
    -e 's/(AKIA|ASIA)[A-Z0-9]{12,}/(KEYID)/g' \
    -e 's/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+/(ADDRESS)/g' \
    -e 's|assumed-role/[^/ ]+/[^ ]*|assumed-role/(ROLE)|g' \
    -e 's/[A-Za-z0-9*.-]*pooler[.]supabase[.]com/(POOLER)/g' \
    -e 's/([0-9]{1,3}[.]){3}[0-9]{1,3}/(IP)/g' \
    -e 's|[A-Za-z0-9+/_-]{32,}|(LONG)|g' \
    -e 's/[=:]/ /g' -e 's/[[:space:]]+/ /g' -e 's/^ //' \
    | grep -v '^ *$' | cut -c 1-160
}

# errline NAME FILE: the first error line of FILE (or else its last line),
# scrubbed, as NAME=.
errline() {
  local x
  x=$(scrub "$2" | grep -m 1 -i -E 'error|fail|denied|not found|refus')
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

finish() {
  trap - EXIT INT TERM
  [ -z "$STOPPED" ] && [ "$DONE" != yes ] && STOPPED=$CUR
  local body gone=no stamp reply n=1
  unset PUB_KEY SEC_KEY
  body=$(test -s "$L/reply.txt" && sed 's/^/answer_/' "$L/reply.txt")
  test -n "$L" && rm -rf "$L" && gone=yes
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  (umask 077; mkdir -p "$REPLY_DIR")
  reply=$REPLY_DIR/parameter-reply-$ATTEMPT-$stamp.txt
  while [ -e "$reply" ]; do
    n=$((n + 1))
    reply=$REPLY_DIR/parameter-reply-$ATTEMPT-$stamp-$n.txt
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
trap 'echo; echo "Interrupted."; exit 130' INT TERM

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

# param_state LABEL: PSTATE is absent, equal, different or error, and
# PSHAPE the stored value's shape word; the value stays in this function.
param_state() {
  local got rc
  got=$(aws ssm get-parameter --name "$PN" --with-decryption \
    --query Parameter.Value --output text 2> "$L/$1.err")
  rc=$?
  PSHAPE=none
  if [ "$rc" -eq 0 ]; then
    PSHAPE=$(shape_word "$got")
    if [ "$got" = "$PUB_KEY" ]; then PSTATE=equal; else PSTATE=different; fi
  elif grep -q 'ParameterNotFound' "$L/$1.err"; then
    PSTATE=absent
  else
    PSTATE=error
  fi
  got=
}

# param_present NAME: whether describe-parameters lists NAME.
param_present() {
  aws ssm describe-parameters --parameter-filters "Key=Name,Values=$1" \
    > "$L/describe.json" 2> "$L/describe.err" || return 2
  [ "$(jq '.Parameters | length' "$L/describe.json" 2> /dev/null)" = 1 ]
}

# ---- Step 0: the tools ------------------------------------------------------

CUR=0
say "Step 0: the tools"
[ "$FROM" -gt 1 ] && rl "s0_resumed_from=$FROM"
for t in aws jq curl git; do
  command -v "$t" > /dev/null && rl "s0_$t=yes" || rl "s0_$t=no"
done
gh auth status > /dev/null 2>&1 && rl "s0_gh_signed_in=yes" \
  || rl "s0_gh_signed_in=no"
printf '%s' "$ATTEMPT" | grep -Eq '^[0-9]{8}T[0-9]{6}Z[.][0-9a-f]{4,40}$' \
  && rl "s0_attempt_shape=ok" || rl "s0_attempt_shape=bad"
[ ${#DEPLOY} -eq 40 ] && rl "s0_deploy_commit_shape=ok" \
  || rl "s0_deploy_commit_shape=bad"
gate 0 "Step 1 (the target)" \
  's0_aws=yes' 's0_jq=yes' 's0_curl=yes' 's0_git=yes' 's0_gh_signed_in=yes' \
  's0_attempt_shape=ok' 's0_deploy_commit_shape=ok'

# ---- Step 1: the target -----------------------------------------------------

CUR=1
say "Step 1: the target, from the tracked files"
PARAMETER_PATH=$(tfvar parameter_path "$AWS_VARS")
ACCOUNT_WANT=$(tfvar aws_account_id "$AWS_VARS")
REGION=$(tfvar aws_region "$AWS_VARS")
REF=$(tfvar project_ref "$SB_VARS")
jq -r '.variables[] | select(.name | test("^PUBLIC_SUPABASE_.*KEY$"))
  | "\(.name) \(.source)"' "$TASK_ENV" > "$L/s1-entries.txt" 2> "$L/s1-jq.err"
S=$?
rl "s1_task_list_exit=$S"
[ "$S" -ne 0 ] && errline s1_task_list_line "$L/s1-jq.err"
rl "s1_task_key_entries=$(grep -c . "$L/s1-entries.txt")"
ENTRY=$(head -n 1 "$L/s1-entries.txt" | cut -d' ' -f1)
rl "s1_task_key_name=${ENTRY:-none}"
rl "s1_task_key_source=$(head -n 1 "$L/s1-entries.txt" | cut -d' ' -f2)"
PN=$PARAMETER_PATH/$ENTRY
FORMER=$PARAMETER_PATH/PUBLIC_SUPABASE_ANON_KEY
rl "s1_param_name=$PN"
rl "s1_former_param_name=$FORMER"
rl "s1_region=${REGION:-none}"
rl "s1_project_ref=${REF:-none}"
test -n "$ACCOUNT_WANT" && rl "s1_account_read=yes" || rl "s1_account_read=no"
EV=$(git rev-parse --verify --quiet "$EVIDENCE_REF^{commit}" 2> "$L/s1-git.err")
test -n "$EV" && rl "s1_deploy_ref_present=yes" || rl "s1_deploy_ref_present=no"
test -n "$EV" && test "$EV" = "$DEPLOY" && rl "s1_deploy_commit_ok=yes" \
  || rl "s1_deploy_commit_ok=no"
EV=
gate 1 "Step 2 (the AWS session)" \
  's1_task_list_exit=0' 's1_task_key_entries=1' \
  's1_task_key_name=PUBLIC_SUPABASE_PUBLISHABLE_KEY' \
  's1_task_key_source=parameter' \
  's1_param_name=/openvaa/staging/frontend/PUBLIC_SUPABASE_PUBLISHABLE_KEY' \
  's1_former_param_name=/openvaa/staging/frontend/PUBLIC_SUPABASE_ANON_KEY' \
  's1_region=eu-north-1' 's1_project_ref=cofbsatfrdysyphajsky' \
  's1_account_read=yes' 's1_deploy_ref_present=yes' 's1_deploy_commit_ok=yes'

# ---- Step 2: the AWS session ------------------------------------------------

CUR=2
say "Step 2: the AWS session"
unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
export AWS_PAGER="" AWS_PROFILE=openvaa-admin AWS_REGION=$REGION
ACCOUNT=$(aws sts get-caller-identity --query Account \
  --output text 2> "$L/s2-account.err")
S=$?
rl "s2_account_read_exit=$S"
[ "$S" -ne 0 ] && errline s2_account_line "$L/s2-account.err"
test -n "$ACCOUNT" && test "$ACCOUNT" = "$ACCOUNT_WANT" \
  && rl "s2_account_ok=yes" || rl "s2_account_ok=no"
gate 2 "Step 3 (typing the publishable key)" \
  's2_account_read_exit=0' 's2_account_ok=yes'

# ---- Step 3: the publishable key --------------------------------------------

CUR=3
say "Step 3: the publishable key"
echo "Paste the project's publishable key, sb_publishable_..., from the"
echo "Supabase dashboard (Project Settings, API Keys); nothing is echoed."
printf 'publishable key: '
read -rs PUB_KEY <&3 || PUB_KEY=
echo
W=$(shape_word "$PUB_KEY")
if [ "$W" = publishable ]; then
  rl "s3_publishable_shape=ok"
else
  rl "s3_publishable_shape=$W"
  unset PUB_KEY
  echo "  That is not a publishable key ($W). Nothing was sent anywhere;"
  echo "  the sitting stops here."
  STOPPED=3
  exit 1
fi
gate 3 "Step 4 (the key seen served)" 's3_publishable_shape=ok'

# ---- Step 4: the key seen served --------------------------------------------
if want 4; then

CUR=4
say "Step 4: the key seen served, read-only"
(umask 077; printf 'apikey: %s\n' "$PUB_KEY" > "$L/s4.h")
CODE=$(curl -sS -o /dev/null --max-time 20 -w '%{http_code}' \
  -H @"$L/s4.h" "https://$REF.supabase.co/auth/v1/settings" \
  2> "$L/s4.err")
S=$?
rm -f "$L/s4.h"
rl "s4_curl_exit=$S"
rl "s4_served_status=${CODE:-000}"
[ "$S" -ne 0 ] && errline s4_curl_line "$L/s4.err"
gate 4 "Step 5 (the parameter as it is now)" \
  's4_curl_exit=0' 's4_served_status=200'

fi

# ---- Step 5: the parameter as it is now -------------------------------------
if want 5; then

CUR=5
say "Step 5: the parameter as it is now, read-only"
param_state s5
rl "s5_param_before=$PSTATE"
[ "$PSTATE" = error ] && errline s5_param_line "$L/s5.err"
gate 5 "Step 6 (CREATING the parameter)" 's5_param_before=absent|equal'

fi

# ---- Step 6: the parameter created ------------------------------------------
if want 6; then

CUR=6
say "Step 6: the parameter created"
case $PN in
  /*/PUBLIC_SUPABASE_PUBLISHABLE_KEY) ;;
  *) rl "s6_refused=name"
     echo "  The parameter's name is not the one step 1 must derive."
     STOPPED=6; exit 1 ;;
esac
param_state s6
case $PSTATE in
  equal)
    rl "s6_already=yes"
    echo "  The parameter already holds the typed key; nothing is written."
    gate 6 "Step 7 (the read-back)" 's6_already=yes'
    ;;
  different)
    rl "s6_refused=different"
    echo "  The parameter exists with another value. This script never"
    echo "  replaces a value, so nothing was written; the sitting stops."
    STOPPED=6
    exit 1
    ;;
  error)
    rl "s6_refused=unreadable"
    errline s6_param_line "$L/s6.err"
    STOPPED=6
    exit 1
    ;;
  absent)
    confirm 6 "Step 6 CREATES the parameter" "  $PN" \
      "as a SecureString under alias/aws/ssm, holding the key you typed." \
      "The parameter" "  $FORMER" "is left as it is."
    printf '%s' "$PUB_KEY" \
      | aws ssm put-parameter --name "$PN" \
        --type SecureString --key-id alias/aws/ssm \
        --value file:///dev/stdin \
        --tags Key=Project,Value=openvaa Key=Environment,Value=staging \
        > "$L/s6-put.json" 2> "$L/s6-put.err"
    S=$?
    rl "s6_put_exit=$S"
    [ "$S" -ne 0 ] && errline s6_put_line "$L/s6-put.err"
    gate 6 "Step 7 (the read-back)" 's6_confirmed=yes' 's6_put_exit=0'
    ;;
esac

fi

# ---- Step 7: the read-back --------------------------------------------------
if want 7; then

CUR=7
say "Step 7: the read-back"
aws ssm describe-parameters --parameter-filters "Key=Name,Values=$PN" \
  > "$L/s7-describe.json" 2> "$L/s7-describe.err"
S=$?
rl "s7_describe_exit=$S"
[ "$S" -ne 0 ] && errline s7_describe_line "$L/s7-describe.err"
N=$(jq '.Parameters | length' "$L/s7-describe.json" 2> /dev/null)
[ "$N" = 1 ] && rl "s7_param_present=yes" || rl "s7_param_present=no"
rl "s7_param_type=$(jq -r '.Parameters[0].Type // "none"' \
  "$L/s7-describe.json" 2> /dev/null)"
rl "s7_param_key_alias=$(jq -r '.Parameters[0].KeyId // "none"' \
  "$L/s7-describe.json" 2> /dev/null)"
param_state s7
[ "$PSTATE" = equal ] && rl "s7_param_equals_typed=yes" \
  || rl "s7_param_equals_typed=no"
[ "$PSHAPE" = publishable ] && rl "s7_param_shape=ok" \
  || rl "s7_param_shape=$PSHAPE"
[ "$PSTATE" = error ] && errline s7_param_line "$L/s7.err"
param_present "$FORMER"
S=$?
[ "$S" -eq 0 ] && rl "s7_former_param_present=yes" \
  || rl "s7_former_param_present=no"
[ "$S" -eq 2 ] && errline s7_former_param_line "$L/describe.err"
gate 7 "Step 8 (the read-only probe with the secret key)" \
  's7_describe_exit=0' 's7_param_present=yes' 's7_param_type=SecureString' \
  's7_param_key_alias=alias/aws/ssm' 's7_param_shape=ok' \
  's7_param_equals_typed=yes' 's7_former_param_present=yes'

fi

# ---- Step 8: the read-only probe of assumption A2 ---------------------------

CUR=8
unset PUB_KEY
say "Step 8: the read-only probe of research assumption A2"
echo "Paste the project's secret key, sb_secret_..., from the Supabase"
echo "dashboard (Project Settings, API Keys); nothing is echoed. It is sent"
echo "once, as apikey and as the Bearer, in one GET of the auth admin users"
echo "endpoint, one user per page; only the HTTP status is kept."
printf 'secret key: '
read -rs SEC_KEY <&3 || SEC_KEY=
echo
W=$(shape_word "$SEC_KEY")
if [ "$W" = secret ]; then
  rl "s8_privileged_shape=ok"
else
  rl "s8_privileged_shape=$W"
  unset SEC_KEY
  echo "  That is not a secret key ($W). Nothing was sent; the sitting"
  echo "  stops here."
  STOPPED=8
  exit 1
fi
(umask 077
 printf 'apikey: %s\nAuthorization: Bearer %s\n' "$SEC_KEY" "$SEC_KEY" \
   > "$L/s8.h")
unset SEC_KEY
CODE=$(curl -sS -o /dev/null --max-time 20 -w '%{http_code}' \
  -H @"$L/s8.h" \
  "https://$REF.supabase.co/auth/v1/admin/users?page=1&per_page=1" \
  2> "$L/s8.err")
S=$?
rm -f "$L/s8.h"
rl "s8_curl_exit=$S"
rl "s8_admin_status=${CODE:-000}"
[ "$S" -ne 0 ] && errline s8_curl_line "$L/s8.err"
gate 8 "Step 9 (the push decision)" \
  's8_privileged_shape=ok' 's8_curl_exit=0' 's8_admin_status=[0-9][0-9][0-9]'

# ---- Step 9: the push decision ----------------------------------------------

CUR=9
say "Step 9: the push decision"
echo "The deploy commit"
echo "  $DEPLOY"
echo "  ($EVIDENCE_REF)"
echo "reaches deploy/staging only on an approve, and the orchestrator"
echo "pushes it. Its run applies migration 00006, deploys the Edge"
echo "Functions that read the keys through the shared helper, applies"
echo "the AWS root, whose task definition reads"
echo "  $PN,"
echo "rolls the service out and runs the smoke."
if [ "$(value_of s8_admin_status)" = 200 ]; then
  while :; do
    printf 'Type approve or decline: '
    read -r ANS <&3 || { echo; STOPPED=9; exit 1; }
    echo
    case $ANS in approve | decline) break ;; esac
    echo "  Answer approve or decline."
  done
  rl "push=$ANS"
else
  rl "push=withheld"
  echo "  The hosted gateway did not answer 200 to the secret key sent as"
  echo "  apikey and as the Bearer, the shape the functions' clients send"
  echo "  it in. That is the finding to plan for before any deploy, so no"
  echo "  push is offered."
fi

CUR=10
DONE=yes
exit 0
