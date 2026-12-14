#!/usr/bin/env bash
# The observation sitting of phase 190.1.1 (plan 17; finished by plan 23):
# on staging, whether the budget's actual alert reaches the operator's
# mailbox and how long after the alarm, how the password sign-in's timings
# for an unknown address, a wrong password and an account with no password
# compare over a network, and how many GitHub OIDC providers the account
# holds.
#
# The alert is observed on a separate, temporary budget,
# openvaa-alert-observation-<yyyymmdd>, created here with the AWS CLI. It
# copies the actual notification of openvaa-monthly (GREATER_THAN 80
# PERCENTAGE, the same subscriber), and its limit lies just below the
# month's computed spend divided by 0.8, so it can fire. It lives outside
# every Terraform state. No Terraform command runs here: the bootstrap root
# and openvaa-monthly are left as they are.
#
# Run it at the repository root, or from any directory:
#   bash <path to this file> --attempt ID [--from STEP] [--until STEP]
#     [--mail-arrived-utc T --mail-subject S | --mail none]
#     [--secrets-file F]
#
# After each step the script checks the named lines against what the step
# must print and goes on by itself when all match; a gate whose lines differ
# stops the sitting (exit 1). A stop that needs an answer from the operator
# exits 3 and writes answer_needs=. --until STEP ends the sitting after STEP
# (exit 0, answer_until_reached=STEP).
#
# Steps:
#   0   the tools: aws, curl, jq, awk, openssl, gh, caffeinate, shasum;
#       LC_ALL=C. Reads only.
#   1   the target: the account id and the budget's name from Step 7 of
#       infra/bootstrap/README.md, and the staging Supabase root's project
#       ref, public origin and secret key name from its terraform.tfvars.
#       Reads only.
#   2   the secrets: the Management API access token. Reads only.
#   3   the connection: the AWS session's account equal to the target's,
#       and the Management API answering for the project. Reads only.
#   B1  openvaa-monthly's limit (b1_limit=) and computed actual spend
#       (b1_actual=), and the subscriber of its actual notification, kept in
#       a mode-600 file; only b1_subscriber_kind= and b1_subscriber_count=
#       are recorded. Reads only.
#   B2  WRITES only after y: the test limit by Step 7's formula (b2_limit=;
#       below 0.01 of spend the sitting stops with answer_needs=
#       no-spend-yet), then create-budget of the observation budget (COST,
#       MONTHLY, the limit in USD, openvaa-monthly's cost types) with one
#       notification, ACTUAL GREATER_THAN 80 PERCENTAGE, its subscriber
#       passed from the mode-600 file through a mode-600 JSON file; read
#       back (b2_created_utc=, b2_limit_read=, b2_notifications=1).
#   T1  the publishable key the served page inlines (its env property, a
#       JSON object or devalue's object literal), GET /auth/v1/settings
#       answering 200, and the sign-in rate limit staging serves (the lower
#       of rate_limit_otp and rate_limit_token_refresh in the Management
#       API's auth config), from which the spacing is set so that no
#       five-minute window holds more sign-ins than that limit minus three
#       (t1_limit=, t1_spacing_s=). Reads only.
#   T2  WRITES only after y: two test users through POST
#       /auth/v1/admin/users with the secret key named in step 1 (read with
#       reveal=true, held in this process), both email_confirm true:
#       openvaa-timing-<attempt short>-pw at example.com with a random
#       password, and -nopw with none. Their ids are recorded, their
#       addresses never.
#   T3  nine rounds, each of the three cases in a random order: an address
#       with no account, the first user with a wrong password, the second
#       user with any password; each a POST
#       /auth/v1/token?grant_type=password with the publishable key, timed
#       as curl's time_starttransfer minus time_pretransfer. Every answer
#       must be 400 invalid_credentials (t3_expected_answers=27, a name
#       the reply screen accepts); a 429 stops the step. Per case
#       t3_<case>_ms=<least>,<median>,<greatest>, and t3_ranges_overlap=.
#       Reads only (failed sign-ins).
#   T4  WRITES only after y: both test users deleted, and the admin list
#       read for the prefix (t4_users_left=0). The clean-up deletes them on
#       any exit after T2.
#   O1  the count of IAM OIDC providers whose URL is GitHub's token host
#       (o1_github_providers=). Reads only.
#   B3  the observation budget's NotificationState, polled every 15
#       minutes until ALARM, at most 48 hours after b2_created_utc
#       (b3_alarm_seen_utc=, b3_actual_at_alarm=, or
#       b3_outcome=no-alarm-within-48h); then the sitting stops with
#       answer_needs=mail-arrival (or answer_needs=mail-none). Reads only.
#   B4  the operator's answer, given with --from B4:
#       --mail-arrived-utc T --mail-subject S records b4_mail_arrived_utc=,
#       b4_mail_lag_s= (the arrival minus the alarm first seen) and
#       b4_mail_subject= (letters, digits, spaces and . , : - _ ( ) only);
#       --mail none records b4_outcome=no-mail. Records only.
#   B5  WRITES only after y: delete-budget of the observation budget, read
#       absent, and openvaa-monthly read back with its limit unchanged.
#
# --from STEP (B1, T1, O1, B3, B4, B5) starts at STEP; steps 0 to 3 run
# every time. A step after B2 that needs the observation budget takes its
# name and creation time, and B4 the alarm's time, from the newest reply
# saved under tmp/190.1.1/ that carries them.
#
# --secrets-file F runs the sitting unattended: the access token comes from
# F (NAME=value lines, mode 600 or 400, never inside the tree unless Git
# ignores it, read only through secret_from_file), and every write
# confirmation is answered y.
#
# Secrets live only in this script's process and reach a command only
# through a mode-600 file in a umask 077 temporary directory; none is
# printed, and neither is the alert address. The clean-up runs on every
# exit, an interrupt too: test users still present are deleted, the
# temporary directory is removed, and the reply is printed, copied to the
# clipboard, and saved to tmp/190.1.1/observe-reply-<attempt>-<UTC>.txt
# (Git ignores tmp/).
#
# SITTING_TTY, SITTING_ROOT and SITTING_POLL_S replace the terminal, the
# repository root and the 900-second poll interval for the self-test; an
# operator sets none of them.

usage() {
  echo "usage: bash $0 --attempt ID [--from STEP] [--until STEP]" >&2
  echo "         [--mail-arrived-utc T --mail-subject S | --mail none]" >&2
  echo "         [--secrets-file F]" >&2
  exit 2
}

ATTEMPT=
FROM=0
UNTIL=
SECRETS_FILE=
MAIL_ARRIVED=
MAIL_SUBJECT=
MAIL_NONE=no
while [ $# -gt 0 ]; do
  [ $# -ge 2 ] || usage
  case $1 in
    --attempt) ATTEMPT=$2 ;;
    --from) FROM=$2 ;;
    --until) UNTIL=$2 ;;
    --secrets-file) SECRETS_FILE=$2 ;;
    --mail-arrived-utc) MAIL_ARRIVED=$2 ;;
    --mail-subject) MAIL_SUBJECT=$2 ;;
    --mail) [ "$2" = none ] || usage; MAIL_NONE=yes ;;
    *) usage ;;
  esac
  shift 2
done
case $ATTEMPT in '' | *[!A-Za-z0-9.]*) usage ;; esac

# ord STEP: the step's place in the sitting; want STEP: whether it runs.
ord() {
  case $1 in
    0 | 1 | 2 | 3) echo "$1" ;;
    B1) echo 4 ;;
    B2) echo 5 ;;
    T1) echo 6 ;;
    T2) echo 7 ;;
    T3) echo 8 ;;
    T4) echo 9 ;;
    O1) echo 10 ;;
    B3) echo 11 ;;
    B4) echo 12 ;;
    B5) echo 13 ;;
    *) echo 99 ;;
  esac
}
case $FROM in
  0 | B1 | T1 | O1 | B3 | B4 | B5) ;;
  *) echo "--from takes B1, T1, O1, B3, B4 or B5" >&2; exit 2 ;;
esac
if [ -n "$UNTIL" ]; then
  case $UNTIL in
    3 | B[1-5] | T[1-4] | O1) ;;
    *) echo "--until takes 3, B1 to B5, T1 to T4 or O1" >&2; exit 2 ;;
  esac
  [ "$(ord "$UNTIL")" -ge "$(ord "$FROM")" ] \
    || { echo "--until names a step before --from" >&2; exit 2; }
fi
if [ "$FROM" = B4 ]; then
  if [ "$MAIL_NONE" = yes ]; then
    [ -z "$MAIL_ARRIVED$MAIL_SUBJECT" ] \
      || { echo "--mail none goes without the other mail arguments" >&2; exit 2; }
  else
    printf '%s' "$MAIL_ARRIVED" \
      | grep -Eq '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2})?Z$' \
      || { echo "--mail-arrived-utc takes YYYY-MM-DDTHH:MMZ (UTC)" >&2; exit 2; }
    printf '%s' "$MAIL_SUBJECT" | grep -Eq '^[A-Za-z0-9 .,:_()-]{1,160}$' \
      || { echo "--mail-subject takes letters, digits, spaces and . , : - _ ( )" \
        "only, at most 160" >&2; exit 2; }
  fi
elif [ "$MAIL_NONE" = yes ] || [ -n "$MAIL_ARRIVED$MAIL_SUBJECT" ]; then
  echo "the mail arguments go with --from B4" >&2
  exit 2
fi
FROM_ORD=$(ord "$FROM")
want() { [ "$(ord "$1")" -ge "$FROM_ORD" ]; }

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

RUNBOOK=infra/bootstrap/README.md
SB_VARS=infra/envs/staging/supabase/terraform.tfvars
API=https://api.supabase.com/v1/projects
REPLY_DIR=$ROOT/tmp/190.1.1
REPLY_BASE=observe-reply
OBS_PREFIX=openvaa-alert-observation-
GITHUB_HOST=token.actions.githubusercontent.com
POLL_S=${SITTING_POLL_S:-900}
WINDOW_S=172800
UUID_RE='^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'

for v in $(compgen -e); do
  case $v in SUPABASE_* | TF_VAR_* | TF_CLI_ARGS*) unset "$v" ;; esac
done

L=$(mktemp -d "${TMPDIR:-/tmp}/openvaa-sitting.XXXXXX") || exit 2
: > "$L/reply.txt"
CUR=0
STOPPED=
DONE=
NEEDS=
TOKEN=
SEC_KEY=
PUB_KEY=
PW_PW=
PW_NONE=
USER_PW_ID=
USER_NOPW_ID=
USERS_ARMED=no
CAF_PID=

rl() {
  printf '%s\n' "$*" >> "$L/reply.txt"
  printf '  %s\n' "$*"
}

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

step() {
  CUR=$1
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
    -e 's/([0-9]{1,3}[.]){3}[0-9]{1,3}/(IP)/g' \
    -e 's|[A-Za-z0-9+/_-]{32,}|(LONG)|g' \
    -e 's/[=:]/ /g' -e 's/[[:space:]]+/ /g' -e 's/^ //' \
    | grep -v '^ *$' | cut -c 1-160
}

# errline NAME FILE: the first error line of FILE (or else its last line),
# scrubbed, as NAME=.
errline() {
  local x
  x=$(scrub "$2" | grep -m 1 -i -E 'error|fail|denied|not found|refus|fatal|exception')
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
  if [ "$bad" -ne 0 ]; then
    printf '  \033[31m%s line(s) differ. The sitting stops here.\033[0m\n' "$bad"
    STOPPED=$step
    exit 1
  fi
  echo "  Every line is what the step must print; going on to $next."
}

# until_check STEP: after a step's last gate, --until STEP ends the sitting.
until_check() {
  [ "$UNTIL" = "$1" ] || return 0
  echo "  --until $1 ends the sitting here."
  rl "until_reached=$1"
  DONE=yes
  exit 0
}

# needs STEP WHAT: a stop that waits for an answer from the operator.
needs() {
  NEEDS=$2
  STOPPED=$1
  exit 3
}

# confirm STEP TEXT...: the red announcement of a writing step; only y goes
# on. Its line is <step>_confirmed, the step in lower case.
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

# admin_delete ID: DELETE of one auth user with the secret key; prints the
# status.
admin_delete() {
  local code
  code=$(curl -sS -o /dev/null --max-time 30 -w '%{http_code}' -X DELETE \
    -H @"$L/sec.h" "$AUTH/admin/users/$1" 2> "$L/delete.err")
  printf '%s' "${code:-000}"
}

# cleanup_users: the test users still present, deleted; on every exit after
# T2.
cleanup_users() {
  local id code n=0 bad=0
  [ "$USERS_ARMED" = yes ] || return 0
  for id in $USER_PW_ID $USER_NOPW_ID; do
    code=$(admin_delete "$id")
    case $code in 200 | 204 | 404) n=$((n + 1)) ;; *) bad=$((bad + 1)) ;; esac
  done
  USERS_ARMED=no
  rl "cleanup_users_deleted=$n"
  rl "cleanup_users_failed=$bad"
}

finish() {
  trap - EXIT INT TERM
  exec 1>&4 2>&5
  [ -z "$STOPPED" ] && [ "$DONE" != yes ] && STOPPED=$CUR
  local body gone=no stamp reply n=1
  cleanup_users
  [ -n "$NEEDS" ] && rl "needs=$NEEDS"
  [ -n "$CAF_PID" ] && kill "$CAF_PID" 2> /dev/null
  unset TOKEN SEC_KEY PUB_KEY PW_PW PW_NONE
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
  case $NEEDS in
    no-spend-yet)
      echo "The month's spend is below 0.01 USD, so no alert can fire yet." \
        "Run the sitting again once AWS shows spend." ;;
    mail-arrival)
      echo "The alarm was seen. When the mail arrives, resume with --from B4" \
        "--mail-arrived-utc <time> --mail-subject '<subject>'; with no mail" \
        "after two days, --from B4 --mail none." ;;
    mail-none)
      echo "No alarm within 48 hours. Resume with --from B4 --mail none," \
        "which deletes the observation budget." ;;
  esac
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

utc_now() { date -u +%Y-%m-%dT%H:%M:%SZ; }

# epoch_of T: the seconds of a UTC time written YYYY-MM-DDTHH:MM[:SS]Z.
epoch_of() {
  local t=$1
  case $t in ????-??-??T??:??Z) t=${t%Z}:00Z ;; esac
  date -u -j -f '%Y-%m-%dT%H:%M:%SZ' "$t" +%s 2> /dev/null \
    || date -u -d "$t" +%s 2> /dev/null
}

# prior_file NAME: the newest saved reply that carries answer_NAME=.
prior_file() {
  local f
  for f in $(ls "$REPLY_DIR"/$REPLY_BASE-*.txt 2> /dev/null \
    | sed -E 's/^(.*-([0-9]{8}T[0-9]{6}Z)(-([0-9]+))?[.]txt)$/\2 \4 \1/' \
    | awk '{ if (NF == 2) { print $1, 1, $2 } else { print } }' \
    | sort -k1,1r -k2,2nr | awk '{ print $3 }'); do
    grep -q "^answer_$1=" "$f" && { printf '%s' "$f"; return 0; }
  done
  return 1
}

# line_of NAME FILE: the last value of answer_NAME= in FILE.
line_of() {
  sed -n "s/^answer_$1=//p" "$2" | tail -n 1
}

# mgmt_get PREFIX PATH OUT: a GET of the Management API into OUT; prints the
# status and keeps curl's error output in $L/PREFIX.err.
mgmt_get() {
  local code
  code=$(curl -sS -o "$3" --max-time 30 -w '%{http_code}' -H @"$L/mgmt.h" \
    "$API/$REF$2" 2> "$L/$1.err")
  printf '%s' "${code:-000}"
}

# budget_json NAME OUT: describe-budget of NAME into OUT; prints the exit.
budget_json() {
  aws budgets describe-budget --account-id "$ACCOUNT_ID" --budget-name "$1" \
    --output json > "$2" 2> "$2.err"
  printf '%s' "$?"
}

# notification_json NAME OUT: describe-notifications-for-budget into OUT;
# prints the exit.
notification_json() {
  aws budgets describe-notifications-for-budget --account-id "$ACCOUNT_ID" \
    --budget-name "$1" --output json > "$2" 2> "$2.err"
  printf '%s' "$?"
}

ACTUAL_NOTIFICATION='NotificationType=ACTUAL,ComparisonOperator=GREATER_THAN,Threshold=80,ThresholdType=PERCENTAGE'

# subscribers_json NAME OUT: the subscribers of NAME's actual notification
# into OUT (mode 600; it holds the address); prints the exit.
subscribers_json() {
  aws budgets describe-subscribers-for-notification --account-id "$ACCOUNT_ID" \
    --budget-name "$1" --notification "$ACTUAL_NOTIFICATION" --output json \
    > "$2" 2> "$2.err"
  printf '%s' "$?"
}

# ---- Step 0: the tools ------------------------------------------------------

step 0 "the tools"
[ "$FROM" != 0 ] && rl "s0_resumed_from=$FROM"
[ -n "$UNTIL" ] && rl "s0_until=$UNTIL"
for t in aws curl jq awk openssl gh caffeinate shasum; do
  command -v "$t" > /dev/null && rl "s0_$t=yes" || rl "s0_$t=no"
done
rl "s0_lc_all=$LC_ALL"
printf '%s' "$ATTEMPT" | grep -Eq '^[0-9]{8}T[0-9]{6}Z[.][0-9a-f]{4,40}$' \
  && rl "s0_attempt_shape=ok" || rl "s0_attempt_shape=bad"
rl "s0_unattended=$UNATTENDED"
gate 0 "Step 1 (the target)" \
  's0_aws=yes' 's0_curl=yes' 's0_jq=yes' 's0_awk=yes' 's0_openssl=yes' \
  's0_gh=yes' 's0_caffeinate=yes' 's0_shasum=yes' 's0_lc_all=C' \
  's0_attempt_shape=ok'

# ---- Step 1: the target -----------------------------------------------------

step 1 "the target"
awk '/^## Step 7/ { f = 1; next } /^## Step 8/ { f = 0 } f' "$RUNBOOK" \
  > "$L/step7.md" 2> /dev/null
ACCOUNT_ID=$(sed -nE 's/.*--account-id ([0-9]{12}).*/\1/p' "$L/step7.md" | head -n 1)
MONTHLY=$(sed -nE 's/.*--budget-name ([A-Za-z0-9_-]+).*/\1/p' "$L/step7.md" | head -n 1)
REF=$(tfvar project_ref "$SB_VARS")
ORIGIN=$(tfvar public_origin "$SB_VARS")
SEC_NAME=$(tfvar functions_secret_key_name "$SB_VARS")
rl "s1_account=${ACCOUNT_ID:-none}"
rl "s1_budget_name=${MONTHLY:-none}"
rl "s1_project_ref=${REF:-none}"
rl "s1_public_origin=${ORIGIN:-none}"
rl "s1_secret_key_name=${SEC_NAME:-none}"
SHORT=$(printf '%s' "${ATTEMPT##*.}" | cut -c 1-8)
AUTH=https://$REF.supabase.co/auth/v1
gate 1 "Step 2 (the secrets)" \
  's1_account=471112560111' 's1_budget_name=openvaa-monthly' \
  's1_project_ref=cofbsatfrdysyphajsky' \
  's1_public_origin=https://staging.openvaa.org' 's1_secret_key_name=!none'

# ---- Step 2: the secrets ----------------------------------------------------

step 2 "the access token"
if [ "$UNATTENDED" = yes ]; then
  TOKEN=$(secret_from_file SUPABASE_ACCESS_TOKEN)
else
  echo "Paste the access token from your password manager; nothing is echoed."
  printf 'access token: '
  read -rs TOKEN <&3 || TOKEN=
  echo
fi
test -n "$TOKEN" && rl "s2_secrets_read=1" || rl "s2_secrets_read=0"
case $TOKEN in sbp_?*) rl "s2_token_shape=ok" ;; *) rl "s2_token_shape=bad" ;; esac
printf 'Authorization: Bearer %s\n' "$TOKEN" > "$L/mgmt.h"
gate 2 "Step 3 (the connection)" 's2_secrets_read=1' 's2_token_shape=ok'

# ---- Step 3: the connection -------------------------------------------------

step 3 "the connection"
unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
export AWS_PAGER="" AWS_PROFILE=openvaa-admin AWS_REGION=us-east-1
ACCOUNT=$(aws sts get-caller-identity --query Account --output text \
  2> "$L/s3-account.err")
S=$?
rl "s3_account_read_exit=$S"
[ "$S" -ne 0 ] && errline s3_account_line "$L/s3-account.err"
test -n "$ACCOUNT" && test "$ACCOUNT" = "$ACCOUNT_ID" \
  && rl "s3_account_ok=yes" || rl "s3_account_ok=no"
ACCOUNT=
CODE=$(mgmt_get s3-mgmt "" "$L/s3-project.json")
rl "s3_mgmt_status=$CODE"
[ "$CODE" != 200 ] && errline s3_mgmt_line "$L/s3-mgmt.err"
rm -f "$L/s3-project.json"
caffeinate -i -w $$ > /dev/null 2>&1 &
CAF_PID=$!
gate 3 "the first step" 's3_account_read_exit=0' 's3_account_ok=yes' \
  's3_mgmt_status=200'
until_check 3

# ---- B1: openvaa-monthly and its subscriber, read-only ----------------------

B1_ACTUAL=
B1_LIMIT=
if want B1; then
  step B1 "$MONTHLY's limit, its spend and its subscriber, read-only"
  S=$(budget_json "$MONTHLY" "$L/b1-budget.json")
  rl "b1_read_exit=$S"
  [ "$S" -ne 0 ] && errline b1_read_line "$L/b1-budget.json.err"
  B1_LIMIT=$(jq -r '.Budget.BudgetLimit.Amount // ""' "$L/b1-budget.json" 2> /dev/null)
  B1_ACTUAL=$(jq -r '.Budget.CalculatedSpend.ActualSpend.Amount // ""' \
    "$L/b1-budget.json" 2> /dev/null)
  rl "b1_limit=${B1_LIMIT:-none}"
  rl "b1_actual=${B1_ACTUAL:-none}"
  jq '.Budget.CostTypes // {}' "$L/b1-budget.json" > "$L/b1-cost-types.json" 2> /dev/null
  S=$(subscribers_json "$MONTHLY" "$L/b1-subscribers.json")
  rl "b1_subscribers_read_exit=$S"
  [ "$S" -ne 0 ] && errline b1_subscribers_line "$L/b1-subscribers.json.err"
  jq '[.Subscribers[]? | {SubscriptionType, Address}]' "$L/b1-subscribers.json" \
    > "$L/subscribers.json" 2> /dev/null
  rm -f "$L/b1-subscribers.json"
  rl "b1_subscriber_kind=$(jq -r '[.[].SubscriptionType] | unique | join(",")' \
    "$L/subscribers.json" 2> /dev/null)"
  rl "b1_subscriber_count=$(jq -r 'length' "$L/subscribers.json" 2> /dev/null)"
  gate B1 "Step B2 (the observation budget)" 'b1_read_exit=0' \
    'b1_limit=[0-9]*' 'b1_actual=[0-9]*' 'b1_subscribers_read_exit=0' \
    'b1_subscriber_kind=EMAIL' 'b1_subscriber_count=1'
  until_check B1
fi

# ---- B2: the observation budget, created ------------------------------------

OBS_NAME=
OBS_CREATED=
if want B2; then
  step B2 "the observation budget, created"
  LIMIT=$(awk -v s="$B1_ACTUAL" 'BEGIN {
    if (s + 0 < 0.01) { print "none"; exit }
    l = int((s / 0.8) * 100 - 1) / 100; if (l < 0.01) l = 0.01
    printf "%.2f\n", l }')
  rl "b2_limit=$LIMIT"
  [ "$LIMIT" = none ] && needs B2 no-spend-yet
  awk -v l="$LIMIT" -v s="$B1_ACTUAL" 'BEGIN { exit !(l * 0.8 < s) }' \
    && rl "b2_limit_can_fire=yes" || rl "b2_limit_can_fire=no"
  OBS_NAME=$OBS_PREFIX$(date -u +%Y%m%d)
  rl "b2_budget_name=$OBS_NAME"
  S=$(budget_json "$OBS_NAME" "$L/b2-before.json")
  [ "$S" -eq 0 ] && rl "b2_already=yes" || rl "b2_already=no"
  gate B2 "the create" 'b2_limit=[0-9]*.[0-9][0-9]' 'b2_limit_can_fire=yes' \
    'b2_already=no'
  confirm B2 "Step B2 creates the budget $OBS_NAME with a limit of $LIMIT USD" \
    "and one actual notification at 80 percent, mailed to the subscriber of" \
    "$MONTHLY. It changes nothing else. AWS's first two budgets are free;" \
    "each further one costs about 0.02 USD a day until B5 deletes it."
  jq -n --arg n "$OBS_NAME" --arg l "$LIMIT" --slurpfile c "$L/b1-cost-types.json" \
    '{BudgetName: $n, BudgetType: "COST", TimeUnit: "MONTHLY",
      BudgetLimit: {Amount: $l, Unit: "USD"}, CostTypes: $c[0]}' \
    > "$L/b2-budget.json"
  jq --slurpfile s "$L/subscribers.json" -n \
    '[{Notification: {NotificationType: "ACTUAL", ComparisonOperator: "GREATER_THAN",
       Threshold: 80, ThresholdType: "PERCENTAGE"}, Subscribers: $s[0]}]' \
    > "$L/b2-notifications.json"
  aws budgets create-budget --account-id "$ACCOUNT_ID" \
    --budget "file://$L/b2-budget.json" \
    --notifications-with-subscribers "file://$L/b2-notifications.json" \
    > "$L/b2-create.log" 2>&1
  S=$?
  rm -f "$L/b2-notifications.json"
  rl "b2_create_exit=$S"
  [ "$S" -ne 0 ] && errline b2_create_line "$L/b2-create.log"
  OBS_CREATED=$(utc_now)
  rl "b2_created_utc=$OBS_CREATED"
  S=$(budget_json "$OBS_NAME" "$L/b2-after.json")
  rl "b2_read_exit=$S"
  rl "b2_limit_read=$(jq -r '.Budget.BudgetLimit.Amount // "none"' "$L/b2-after.json" 2> /dev/null)"
  rl "b2_type=$(jq -r '[.Budget.BudgetType, .Budget.TimeUnit, .Budget.BudgetLimit.Unit] | join(",")' \
    "$L/b2-after.json" 2> /dev/null)"
  S=$(notification_json "$OBS_NAME" "$L/b2-notes.json")
  rl "b2_notifications_read_exit=$S"
  rl "b2_notifications=$(jq -r '.Notifications | length' "$L/b2-notes.json" 2> /dev/null)"
  rl "b2_notification=$(jq -r '.Notifications[0] | [.NotificationType, .ComparisonOperator, (.Threshold | tostring)] | join(",")' \
    "$L/b2-notes.json" 2> /dev/null)"
  S=$(subscribers_json "$OBS_NAME" "$L/b2-subscribers.json")
  rl "b2_subscribers_read_exit=$S"
  rl "b2_subscriber_count=$(jq -r '.Subscribers | length' "$L/b2-subscribers.json" 2> /dev/null)"
  jq -r '.Subscribers[0].Address // ""' "$L/b2-subscribers.json" > "$L/b2-a.txt" 2> /dev/null
  jq -r '.[0].Address // ""' "$L/subscribers.json" > "$L/b1-a.txt" 2> /dev/null
  cmp -s "$L/b1-a.txt" "$L/b2-a.txt" && test -s "$L/b1-a.txt" \
    && rl "b2_subscriber_same=yes" || rl "b2_subscriber_same=no"
  rm -f "$L/b2-subscribers.json" "$L/b1-a.txt" "$L/b2-a.txt"
  gate B2 "Step T1 (the sign-in's target)" 'b2_create_exit=0' 'b2_read_exit=0' \
    "b2_limit_read=$LIMIT|${LIMIT}0*" 'b2_type=COST,MONTHLY,USD' \
    'b2_notifications_read_exit=0' 'b2_notifications=1' \
    'b2_notification=ACTUAL,GREATER_THAN,80*' 'b2_subscribers_read_exit=0' \
    'b2_subscriber_count=1' 'b2_subscriber_same=yes'
  until_check B2
fi

# ---- T1: the sign-in's target, read-only ------------------------------------

if want T1; then
  step T1 "the publishable key, the auth service and its rate limit"
  CODE=$(curl -sS -o "$L/t1-page.html" --max-time 30 -w '%{http_code}' \
    "$ORIGIN/" 2> "$L/t1-page.err")
  rl "t1_page_status=${CODE:-000}"
  # The env property is a JSON object or devalue's object literal (bare
  # keys, void 0); either way the key's value is a JSON string.
  PUB_KEY=$(sed -nE 's/^[[:space:]]*env: (\{.*\})[[:space:]]*,?[[:space:]]*$/\1/p' \
    "$L/t1-page.html" 2> /dev/null | head -n 1 \
    | grep -oE '[{,][[:space:]]*"?PUBLIC_SUPABASE_PUBLISHABLE_KEY"?[[:space:]]*:[[:space:]]*"[^"\\]*"' \
    | head -n 1 | sed -E 's/^.*:[[:space:]]*"([^"]*)"$/\1/')
  rm -f "$L/t1-page.html"
  case $PUB_KEY in
    sb_publishable_?*) rl "t1_served_shape=publishable" ;;
    *) rl "t1_served_shape=other" ;;
  esac
  printf 'apikey: %s\n' "$PUB_KEY" > "$L/pub.h"
  CODE=$(curl -sS -o /dev/null --max-time 30 -w '%{http_code}' -H @"$L/pub.h" \
    "$AUTH/settings" 2> "$L/t1-settings.err")
  rl "t1_settings_status=${CODE:-000}"
  CODE=$(mgmt_get t1-config /config/auth "$L/t1-config.json")
  rl "t1_config_status=$CODE"
  LIMIT_OTP=$(jq -r '.rate_limit_otp // ""' "$L/t1-config.json" 2> /dev/null)
  LIMIT_TOKEN=$(jq -r '.rate_limit_token_refresh // ""' "$L/t1-config.json" 2> /dev/null)
  rm -f "$L/t1-config.json"
  rl "t1_rate_limit_otp=${LIMIT_OTP:-none}"
  rl "t1_rate_limit_token_refresh=${LIMIT_TOKEN:-none}"
  T1_LIMIT=$(awk -v a="$LIMIT_OTP" -v b="$LIMIT_TOKEN" 'BEGIN {
    if (a !~ /^[0-9]+$/ || b !~ /^[0-9]+$/) { print "none"; exit }
    print (a + 0 < b + 0) ? a : b }')
  rl "t1_limit=$T1_LIMIT"
  SPACING=$(awk -v l="$T1_LIMIT" 'BEGIN {
    if (l !~ /^[0-9]+$/ || l - 3 < 1) { print "none"; exit }
    s = 300 / (l - 3); if (s > int(s)) s = int(s) + 1; print s + 1 }')
  rl "t1_spacing_s=$SPACING"
  gate T1 "Step T2 (the test users)" 't1_page_status=200' \
    't1_served_shape=publishable' 't1_settings_status=200' \
    't1_config_status=200' 't1_limit=[0-9]*' 't1_spacing_s=[0-9]*'
  until_check T1
fi

# ---- T2: two test users, created --------------------------------------------

ADDR_PW=openvaa-timing-$SHORT-pw@example.com
ADDR_NOPW=openvaa-timing-$SHORT-nopw@example.com
ADDR_NONE=openvaa-timing-$SHORT-none@example.com

# create_user PREFIX ADDRESS [PASSWORD]: one admin create; the status in
# $L/PREFIX.status and the new user's id in $L/PREFIX.id.
create_user() {
  local code
  if [ -n "${3:-}" ]; then
    jq -n --arg e "$2" --arg p "$3" '{email: $e, password: $p, email_confirm: true}'
  else
    jq -n --arg e "$2" '{email: $e, email_confirm: true}'
  fi > "$L/$1-body.json"
  code=$(curl -sS -o "$L/$1-user.json" --max-time 30 -w '%{http_code}' -X POST \
    -H @"$L/sec.h" -H 'Content-Type: application/json' \
    --data-binary @"$L/$1-body.json" "$AUTH/admin/users" 2> "$L/$1.err")
  rm -f "$L/$1-body.json"
  printf '%s' "${code:-000}" > "$L/$1.status"
  jq -r '.id // ""' "$L/$1-user.json" > "$L/$1.id" 2> /dev/null
  rm -f "$L/$1-user.json"
}

if want T2; then
  step T2 "two test users, created"
  confirm T2 "Step T2 creates two confirmed test users on staging, at" \
    "openvaa-timing-$SHORT-pw and -nopw (example.com), the first with a random" \
    "password. T4, or the clean-up on any exit, deletes them."
  KEYS=$(mgmt_get t2-reveal '/api-keys?reveal=true' "$L/t2-reveal.json")
  rl "t2_reveal_status=$KEYS"
  SEC_KEY=$(jq -r --arg n "$SEC_NAME" \
    '[.[] | select(type == "object" and .type == "secret" and .name == $n)][0].api_key // ""' \
    "$L/t2-reveal.json" 2> /dev/null)
  rm -f "$L/t2-reveal.json"
  case $SEC_KEY in
    sb_secret_?*) rl "t2_secret_shape=secret" ;;
    *) rl "t2_secret_shape=other" ;;
  esac
  printf 'apikey: %s\n' "$SEC_KEY" > "$L/sec.h"
  gate T2 "the create" 't2_reveal_status=200' 't2_secret_shape=secret'
  PW_PW=$(openssl rand -base64 24)
  PW_NONE=$(openssl rand -base64 24)
  USERS_ARMED=yes
  for u in pw nopw; do
    if [ "$u" = pw ]; then
      create_user t2-pw "$ADDR_PW" "$PW_PW"
      USER_PW_ID=$(cat "$L/t2-pw.id" 2> /dev/null)
    else
      create_user t2-nopw "$ADDR_NOPW"
      USER_NOPW_ID=$(cat "$L/t2-nopw.id" 2> /dev/null)
    fi
    CODE=$(cat "$L/t2-$u.status")
    rl "t2_${u}_create_status=$CODE"
    [ "$CODE" != 200 ] && errline "t2_${u}_create_line" "$L/t2-$u.err"
  done
  printf '%s' "$USER_PW_ID" | grep -Eq "$UUID_RE" \
    && rl "t2_pw_user_id=$USER_PW_ID" || rl "t2_pw_user_id=none"
  printf '%s' "$USER_NOPW_ID" | grep -Eq "$UUID_RE" \
    && rl "t2_nopw_user_id=$USER_NOPW_ID" || rl "t2_nopw_user_id=none"
  gate T2 "Step T3 (the sign-ins)" 't2_pw_create_status=200' \
    't2_nopw_create_status=200' 't2_pw_user_id=!none' 't2_nopw_user_id=!none'
  until_check T2
fi

# ---- T3: the sign-in timings ------------------------------------------------

# signin CASE: one password sign-in of CASE; appends "CASE ms status code"
# to $L/t3.txt and prints the status.
signin() {
  local addr pw out code pre start ms err
  case $1 in
    no_account) addr=$ADDR_NONE; pw=$PW_NONE ;;
    wrong_password) addr=$ADDR_PW; pw=$PW_NONE ;;
    no_password) addr=$ADDR_NOPW; pw=$PW_PW ;;
  esac
  jq -n --arg e "$addr" --arg p "$pw" '{email: $e, password: $p}' > "$L/t3-body.json"
  out=$(curl -sS -o "$L/t3-answer.json" --max-time 30 \
    -w '%{http_code} %{time_pretransfer} %{time_starttransfer}' -X POST \
    -H @"$L/pub.h" -H 'Content-Type: application/json' \
    --data-binary @"$L/t3-body.json" "$AUTH/token?grant_type=password" \
    2> "$L/t3.err")
  rm -f "$L/t3-body.json"
  set -- "$1" $out
  code=${2:-000}
  ms=$(awk -v a="${3:-0}" -v b="${4:-0}" 'BEGIN { printf "%.1f", (b - a) * 1000 }')
  err=$(jq -r '.error_code // .code // "none"' "$L/t3-answer.json" 2> /dev/null)
  rm -f "$L/t3-answer.json"
  printf '%s %s %s %s\n' "$1" "$ms" "$code" "${err:-none}" >> "$L/t3.txt"
  printf '%s' "$code"
}

if want T3; then
  step T3 "nine rounds of the three sign-ins"
  : > "$L/t3.txt"
  rl "t3_client=workstation, eu-north-1 project"
  N=0
  for r in 1 2 3 4 5 6 7 8 9; do
    ORDER=$(for c in no_account wrong_password no_password; do
      printf '%05d %s\n' "$RANDOM" "$c"; done | sort | awk '{ print $2 }')
    for c in $ORDER; do
      [ "$N" -gt 0 ] && sleep "$SPACING"
      N=$((N + 1))
      CODE=$(signin "$c")
      if [ "$CODE" = 429 ]; then
        rl "t3_signins=$N"
        rl "t3_status_429_at=$N"
        gate T3 "nothing" 't3_status_429_at=none'
      fi
    done
  done
  rl "t3_signins=$N"
  rl "t3_expected_answers=$(awk '$3 == 400 && $4 == "invalid_credentials"' "$L/t3.txt" | wc -l | tr -d ' ')"
  OTHER=$(awk '!($3 == 400 && $4 == "invalid_credentials") { print $3 "/" $4 }' "$L/t3.txt" \
    | sort -u | tr '\n' ' ' | sed 's/ $//')
  rl "t3_other_answers=${OTHER:-none}"
  for c in no_account wrong_password no_password; do
    awk -v c="$c" '$1 == c { print $2 }' "$L/t3.txt" | sort -n > "$L/t3-$c.txt"
    rl "t3_${c}_ms=$(awk '{ v[NR] = $1 } END { if (NR) printf "%s,%s,%s", v[1], v[int((NR + 1) / 2)], v[NR] }' \
      "$L/t3-$c.txt")"
  done
  OVERLAP=$(awk '
    FNR == 1 { k++ } { if (FNR == 1) lo[k] = $1; hi[k] = $1 }
    END { o = "no"
      for (i = 1; i <= k; i++) for (j = i + 1; j <= k; j++)
        if (lo[i] + 0 <= hi[j] + 0 && lo[j] + 0 <= hi[i] + 0) o = "yes"
      print o }' "$L/t3-no_account.txt" "$L/t3-wrong_password.txt" "$L/t3-no_password.txt")
  rl "t3_ranges_overlap=$OVERLAP"
  gate T3 "Step T4 (the test users deleted)" 't3_signins=27' \
    't3_expected_answers=27' 't3_other_answers=none' \
    't3_no_account_ms=?*,?*,?*' 't3_wrong_password_ms=?*,?*,?*' \
    't3_no_password_ms=?*,?*,?*' 't3_ranges_overlap=yes|no'
  until_check T3
fi

# ---- T4: the test users, deleted --------------------------------------------

if want T4; then
  step T4 "the test users, deleted"
  confirm T4 "Step T4 deletes the two test users of step T2."
  for p in pw:$USER_PW_ID nopw:$USER_NOPW_ID; do
    CODE=$(admin_delete "${p#*:}")
    rl "t4_${p%%:*}_delete_status=$CODE"
  done
  USERS_ARMED=no
  CODE=$(curl -sS -o "$L/t4-users.json" --max-time 30 -w '%{http_code}' \
    -H @"$L/sec.h" "$AUTH/admin/users?page=1&per_page=1000" 2> "$L/t4-list.err")
  rl "t4_list_status=${CODE:-000}"
  rl "t4_users_left=$(jq -r --arg p "openvaa-timing-$SHORT-" \
    '[.users[]? | select((.email // "") | startswith($p))] | length' \
    "$L/t4-users.json" 2> /dev/null)"
  rm -f "$L/t4-users.json"
  gate T4 "Step O1 (the OIDC providers)" 't4_pw_delete_status=200|204' \
    't4_nopw_delete_status=200|204' 't4_list_status=200' 't4_users_left=0'
  until_check T4
fi

# ---- O1: the GitHub OIDC providers, read-only -------------------------------

if want O1; then
  step O1 "the account's OIDC providers"
  aws iam list-open-id-connect-providers --output json > "$L/o1.json" 2> "$L/o1.err"
  S=$?
  rl "o1_read_exit=$S"
  [ "$S" -ne 0 ] && errline o1_line "$L/o1.err"
  rl "o1_providers=$(jq -r '.OpenIDConnectProviderList | length' "$L/o1.json" 2> /dev/null)"
  rl "o1_github_providers=$(jq -r --arg h "$GITHUB_HOST" \
    '[.OpenIDConnectProviderList[]? | select(.Arn | endswith("oidc-provider/" + $h))] | length' \
    "$L/o1.json" 2> /dev/null)"
  gate O1 "Step B3 (the alarm)" 'o1_read_exit=0' 'o1_providers=[0-9]*' \
    'o1_github_providers=[0-9]*'
  until_check O1
fi

# ---- the observation budget, when B2 ran in an earlier sitting --------------

OBS_FILE=
if [ -z "$OBS_NAME" ] && want B3; then
  OBS_FILE=$(prior_file b2_created_utc)
  if [ -n "$OBS_FILE" ]; then
    OBS_NAME=$(line_of b2_budget_name "$OBS_FILE")
    OBS_CREATED=$(line_of b2_created_utc "$OBS_FILE")
    B1_LIMIT=$(line_of b1_limit "$OBS_FILE")
  fi
fi

# ---- B3: the alarm ----------------------------------------------------------

ALARM_SEEN=
if want B3; then
  step B3 "the observation budget's alarm, polled"
  rl "b3_budget_name=${OBS_NAME:-none}"
  rl "b3_created_utc=${OBS_CREATED:-none}"
  CREATED_S=$(epoch_of "$OBS_CREATED")
  S=$(budget_json "$OBS_NAME" "$L/b3-budget.json")
  rl "b3_budget_present=$([ "$S" -eq 0 ] && echo yes || echo no)"
  gate B3 "the poll" "b3_budget_name=$OBS_PREFIX[0-9]*" \
    'b3_created_utc=????-??-??T??:??:??Z' 'b3_budget_present=yes'
  POLLS=0
  while :; do
    POLLS=$((POLLS + 1))
    S=$(notification_json "$OBS_NAME" "$L/b3-notes.json")
    if [ "$S" -ne 0 ]; then
      rl "b3_polls=$POLLS"
      rl "b3_read_exit=$S"
      errline b3_read_line "$L/b3-notes.json.err"
      gate B3 "nothing" 'b3_read_exit=0'
    fi
    STATE=$(jq -r '[.Notifications[]? | select(.NotificationType == "ACTUAL")][0].NotificationState // ""' \
      "$L/b3-notes.json" 2> /dev/null)
    if [ "$STATE" = ALARM ]; then
      ALARM_SEEN=$(utc_now)
      budget_json "$OBS_NAME" "$L/b3-budget.json" > /dev/null
      rl "b3_polls=$POLLS"
      rl "b3_alarm_seen_utc=$ALARM_SEEN"
      rl "b3_actual_at_alarm=$(jq -r '.Budget.CalculatedSpend.ActualSpend.Amount // "none"' \
        "$L/b3-budget.json" 2> /dev/null)"
      rl "b3_outcome=alarm"
      break
    fi
    if [ "$(date -u +%s)" -ge $((CREATED_S + WINDOW_S)) ]; then
      rl "b3_polls=$POLLS"
      rl "b3_outcome=no-alarm-within-48h"
      break
    fi
    printf '  poll %s: %s; next in %s s\n' "$POLLS" "${STATE:-none}" "$POLL_S"
    sleep "$POLL_S"
  done
  if [ "$(value_of b3_outcome)" = alarm ]; then
    needs B3 mail-arrival
  fi
  needs B3 mail-none
fi

# ---- B4: the mail, as the operator saw it ------------------------------------

if want B4; then
  step B4 "the mail"
  if [ -z "$OBS_NAME" ]; then
    OBS_FILE=$(prior_file b2_created_utc)
    if [ -n "$OBS_FILE" ]; then
      OBS_NAME=$(line_of b2_budget_name "$OBS_FILE")
      B1_LIMIT=$(line_of b1_limit "$OBS_FILE")
    fi
  fi
  if [ "$MAIL_NONE" = yes ]; then
    rl "b4_outcome=no-mail"
    gate B4 "Step B5 (the delete)" 'b4_outcome=no-mail'
  else
    ALARM_FILE=$(prior_file b3_alarm_seen_utc)
    [ -n "$ALARM_FILE" ] && ALARM_SEEN=$(line_of b3_alarm_seen_utc "$ALARM_FILE")
    rl "b4_alarm_seen_utc=${ALARM_SEEN:-none}"
    rl "b4_mail_arrived_utc=$MAIL_ARRIVED"
    rl "b4_mail_subject=$MAIL_SUBJECT"
    A_S=$(epoch_of "$MAIL_ARRIVED")
    B_S=$(epoch_of "$ALARM_SEEN")
    if [ -n "$A_S" ] && [ -n "$B_S" ]; then
      rl "b4_mail_lag_s=$((A_S - B_S))"
    else
      rl "b4_mail_lag_s=unknown"
    fi
    rl "b4_outcome=mail"
    gate B4 "Step B5 (the delete)" 'b4_mail_arrived_utc=????-??-??T??:??*Z' \
      'b4_mail_subject=?*' 'b4_mail_lag_s=?*' 'b4_outcome=mail'
  fi
  until_check B4
fi

# ---- B5: the observation budget, deleted --------------------------------------

if want B5; then
  step B5 "the observation budget, deleted"
  if [ -z "$OBS_NAME" ]; then
    OBS_FILE=$(prior_file b2_created_utc)
    if [ -n "$OBS_FILE" ]; then
      OBS_NAME=$(line_of b2_budget_name "$OBS_FILE")
      B1_LIMIT=$(line_of b1_limit "$OBS_FILE")
    fi
  fi
  rl "b5_budget_name=${OBS_NAME:-none}"
  gate B5 "the delete" "b5_budget_name=$OBS_PREFIX[0-9]*"
  confirm B5 "Step B5 deletes the budget $OBS_NAME. $MONTHLY is left as it is."
  aws budgets delete-budget --account-id "$ACCOUNT_ID" --budget-name "$OBS_NAME" \
    > "$L/b5-delete.log" 2>&1
  S=$?
  rl "b5_delete_exit=$S"
  [ "$S" -ne 0 ] && errline b5_delete_line "$L/b5-delete.log"
  S=$(budget_json "$OBS_NAME" "$L/b5-gone.json")
  [ "$S" -ne 0 ] && grep -q 'NotFoundException' "$L/b5-gone.json.err" \
    && rl "b5_budget_absent=yes" || rl "b5_budget_absent=no"
  S=$(budget_json "$MONTHLY" "$L/b5-monthly.json")
  rl "b5_monthly_read_exit=$S"
  NOW_LIMIT=$(jq -r '.Budget.BudgetLimit.Amount // "none"' "$L/b5-monthly.json" 2> /dev/null)
  rl "b5_monthly_limit=$NOW_LIMIT"
  rl "b5_monthly_limit_at_b1=${B1_LIMIT:-none}"
  [ -n "$B1_LIMIT" ] && [ "$NOW_LIMIT" = "$B1_LIMIT" ] \
    && rl "b5_monthly_unchanged=yes" || rl "b5_monthly_unchanged=no"
  gate B5 "the end" 'b5_delete_exit=0' 'b5_budget_absent=yes' \
    'b5_monthly_read_exit=0' 'b5_monthly_unchanged=yes'
  until_check B5
fi

DONE=yes
