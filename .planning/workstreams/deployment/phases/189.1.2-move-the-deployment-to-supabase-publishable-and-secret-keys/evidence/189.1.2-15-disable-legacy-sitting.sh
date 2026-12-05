#!/usr/bin/env bash
# Script B of phase 189.1.2 (plan 15) as one script: staging's legacy anon
# and service_role keys disabled through the staging Supabase root's
# Terraform, behind two plan gates, after read-only proof that every
# consumer has moved to the publishable and secret keys. After each step the
# script checks the named lines against what the step must print and goes on
# by itself when all match; on a mismatch it shows each line and asks y or n,
# except at the plan gates and after the apply, where a mismatch stops the
# sitting. Nothing is retried.
#
# Run it at the repository root, or from any directory:
#   bash <path to this file> --attempt ID --deploy-commit SHA [--from N]
# or, to enable the legacy keys again (the rollback mode, below):
#   bash <path to this file> --attempt ID --rollback
#
# Steps:
#   0  the tools: terraform, aws, psql 16 or later, Node 24, jq, curl,
#      shasum, git, gh signed in; GODEBUG=asyncpreemptoff=1 is exported
#      before the first Terraform command (the workstation's Terraform is
#      the x86 build under Rosetta). Reads only.
#   1  the target, from the tracked files: the staging Supabase root's
#      project ref, project id and public origin; the AWS root's account,
#      region and parameter path. The root's terraform.tfvars must hold the
#      line legacy_api_keys_enabled = false, the root and the module must
#      have no uncommitted change, and HEAD is recorded.
#   2  the secrets, each typed without echo: the access token, the database
#      password, the publishable key, the secret key, and the legacy anon
#      key, which must be a JWT whose role reads anon. A wrong shape stops
#      the sitting here, before any call.
#   3  the connection: the session pooler's host from the staging GitHub
#      environment, verify-full against the committed root, one select 1;
#      the AWS session, whose account must be the AWS root's; and, for the
#      Terraform steps, the root's other sensitive variables where the
#      runbook keeps them: the SMTP user and password from the dns-mail
#      root's outputs, the identity provider's decryption keys and the
#      callback secret from their parameters under the parameter path.
#   4  the prechecks, all read-only: /api/health serving the deploy commit;
#      the served page's publishable key equal to the typed one; the
#      secret_key row beginning sb_secret_ and equal to the typed key, and
#      no row under the former key; the probe green with its key-model note;
#      the last deploy.yml run of the commit successful; and the baseline of
#      the falsification, one read of the nominations with the legacy anon
#      key and one with the publishable key. While the probe reads the
#      legacy keys enabled both reads must answer 200 or 206; once it reads
#      them disabled the legacy read must answer 401.
#   5  terraform init without a backend change and with the lock file
#      read-only, then a plan with legacy_api_keys_enabled overridden to
#      null on the command line and -detailed-exitcode. It must exit 0: the
#      switch left unmanaged changes nothing. An exit of 2 records the
#      addresses that would change, by name only, and stops the sitting.
#   6  the plan of the committed variables, saved to the temporary
#      directory, with -detailed-exitcode; it must exit 2. Its JSON, read
#      through a pipe into jq and nowhere else, must show one changed
#      resource, module.supabase.supabase_project.this, with the single
#      action update, whose before and after differ in
#      legacy_api_keys_enabled alone, and whose after is false. Anything
#      else stops the sitting before the apply.
#   7  WRITES, only after you type y: terraform apply of the saved plan of
#      step 6, which disables the legacy keys for every caller, then a fresh
#      plan with -detailed-exitcode, which must exit 0. When step 6's plan
#      exits 0 and step 4's probe already read the keys disabled, it records
#      s7_already=yes and applies nothing. From the y on, every exit of the
#      script prints the rollback's command line.
#   8  read-only, straight after the apply: one anonymous account-access
#      check-code request with the publishable key, which takes a caller
#      slot through the function's admin client; an answer from 500 up means
#      a function still on a key the apply has just disabled. Then the
#      falsification: step 4's read with the legacy anon key, repeated for up
#      to two minutes until it is refused, which must answer 401 (the seconds
#      it took and the refusal's message, letters, digits, spaces and hyphens
#      only, are recorded); the same read with the publishable key, which
#      must be served; and one auth admin read with the secret key as apikey,
#      which must answer 200.
#   9  read-only: the probe again; its key-model note must read the legacy
#      keys disabled or their endpoint gone.
#  10  WRITES, only after you type y: the storage round trip of script A,
#      through the cleanup trigger: one 1x1 PNG uploaded to public-assets
#      under <project>/candidates/<candidate>/<fresh uuid>.png with the secret
#      key as apikey alone, public.delete_storage_object called on it, pg_net's
#      newer response row reading 200, the object gone. The clean-up deletes
#      the object directly when it is still there at the end.
#  11  WRITES, only after you type y: gh workflow run deploy.yml on
#      deploy/staging, whose head must be the deploy commit; the run's id is
#      kept in tmp/189.1.2/disable-legacy-run-<attempt>.txt, and the script
#      waits for its conclusion, which must be success, while you approve the
#      staging environment's review in the browser. A run of deploy.yml for
#      the deploy commit already open is waited for and nothing is
#      dispatched; --from 11 waits again for the run the file names.
#  12  WRITES, only after you type y, the sitting's last write: the former
#      parameter <parameter path>/PUBLIC_SUPABASE_ANON_KEY deleted. Its gate,
#      which does not ask, requires step 11's run to have concluded success
#      and the service to run one deployment, PRIMARY, its rollout COMPLETED,
#      whose task definition's secrets name the task list's
#      PUBLIC_SUPABASE_PUBLISHABLE_KEY and not PUBLIC_SUPABASE_ANON_KEY. The
#      parameter is then read absent. A parameter already absent records
#      s12_already=yes and nothing is deleted.
#  13  prints, and does not run, the rollback.
#
# --from N (1 to 12) resumes a stopped sitting at step N. For N up to 11,
# steps 0 to 4 (tools, target, secrets, connection, the read-only prechecks)
# always run, and steps 5 and 6 (read-only plans) run again for step 7, which
# applies only the plan step 6 saves in the same run. A resume never runs a
# writing step below N. --from 12 runs steps 0 and 1, establishes the AWS
# session only, asks for no secret, reads step 11's run from the file, and
# goes to the deletion. From --from 8 on, the rollback's command line is
# printed on every exit.
#
# Secrets are read with read -rs from the terminal, live only in this
# script's process, reach a command only through its environment, standard
# input or a mode-600 file in a umask 077 temporary directory, and are never
# printed. The saved plan holds sensitive values and lives only in that
# directory. The clean-up runs on every exit, an interrupt too: the
# temporary directory is removed and the reply is printed, copied to the
# clipboard, and saved to tmp/189.1.2/disable-legacy-reply-<attempt>-<UTC
# time>.txt (Git ignores tmp/).
#
# The rollback mode, --rollback, enables the legacy keys again by the same
# route and to the same rules. It runs steps 0, 1, 2 and 3 with only the
# access token, the database password and the legacy anon key typed (an
# anon JWT), and no database connection; then:
#   rollback 5  terraform init as step 5 does it, and one plan with
#               legacy_api_keys_enabled overridden to true on the command
#               line, saved to the temporary directory, with
#               -detailed-exitcode; it must exit 2, and its JSON, read
#               through a pipe, must show one changed resource,
#               module.supabase.supabase_project.this, with the single action
#               update, differing in legacy_api_keys_enabled alone, with an
#               after of true. Anything else stops before the apply. A plan
#               that exits 0 records rb_already=yes and applies nothing.
#   rollback 6  WRITES, only after you type y: terraform apply of that saved
#               plan, then a second plan with the same override, which must
#               exit 0.
#   rollback 7  read-only: step 4's read with the legacy anon key, repeated
#               for up to two minutes until it is served (200 or 206).
# It ends by printing what is left for a person: the terraform.tfvars line,
# and the former parameter for an image from before this phase. Its reply
# is saved to tmp/189.1.2/disable-legacy-rollback-reply-<attempt>-<UTC
# time>.txt, with the lines named rb_.
#
# SITTING_TTY and SITTING_ROOT replace the terminal and the repository root
# for the self-test; an operator sets neither.

usage() {
  echo "usage: bash $0 --attempt ID --deploy-commit SHA [--from N] [--secrets-file F]" >&2
  echo "       bash $0 --attempt ID --rollback [--secrets-file F]" >&2
  exit 2
}

ATTEMPT=
DEPLOY=
FROM=1
FROM_GIVEN=no
MODE=forward
SECRETS_FILE=
while [ $# -gt 0 ]; do
  if [ "$1" = --rollback ]; then
    MODE=rollback
    shift
    continue
  fi
  [ $# -ge 2 ] || usage
  [ "$1" = --from ] && FROM_GIVEN=yes
  case $1 in
    --attempt) ATTEMPT=$2 ;;
    --deploy-commit) DEPLOY=$2 ;;
    --from) FROM=$2 ;;
    --secrets-file) SECRETS_FILE=$2 ;;
    *) usage ;;
  esac
  shift 2
done
case $ATTEMPT in '' | *[!A-Za-z0-9.]*) usage ;; esac
if [ "$MODE" = rollback ]; then
  [ -z "$DEPLOY" ] && [ "$FROM_GIVEN" = no ] || usage
else
  case $DEPLOY in '' | *[!0-9a-f]*) usage ;; esac
fi
case $FROM in
  [1-9] | 1[0-2]) ;;
  *) echo "--from takes a step from 1 to 12" >&2; exit 2 ;;
esac

# want K: whether step K runs on this invocation. Step 2 stands for the
# secrets and the database connection, which --from 12 leaves out.
want() {
  case $1 in
    0 | 1 | 3) return 0 ;;
    2 | 4) [ "$FROM" -le 11 ] ;;
    5 | 6) [ "$FROM" -le 7 ] ;;
    *) [ "$1" -ge "$FROM" ] ;;
  esac
}

export LC_ALL=C
if [ -n "${SITTING_ROOT:-}" ]; then
  ROOT=$SITTING_ROOT
else
  ROOT=$(cd "$(dirname "$0")" && git rev-parse --show-toplevel) || exit 2
fi
cd "$ROOT" || exit 2

# --secrets-file runs the sitting unattended: the secrets come from that
# file (NAME=value lines, mode 600, never inside the tree unless ignored),
# every write confirmation is answered y, and a gate whose lines differ
# stops the sitting instead of asking.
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
TASK_ENV=infra/modules/frontend-service/task-environment.json
CA=infra/certs/supabase-root-2021-ca.crt
PROJECT_ADDR=module.supabase.supabase_project.this
FORMER_NAME=PUBLIC_SUPABASE_ANON_KEY
REPLY_DIR=$ROOT/tmp/189.1.2
REPLY_BASE=disable-legacy-reply
[ "$MODE" = rollback ] && REPLY_BASE=disable-legacy-rollback-reply
RUN_FILE=$REPLY_DIR/disable-legacy-run-$ATTEMPT.txt

# Only the values this script sets reach Terraform, the probe and psql.
unset SUPABASE_SERVICE_ROLE_KEY SUPABASE_SECRET_KEY SUPABASE_ANON_KEY \
  SUPABASE_PUBLISHABLE_KEY SUPABASE_ACCESS_TOKEN PGHOSTADDR PGSERVICE \
  TF_VAR_database_password TF_VAR_smtp_user TF_VAR_smtp_password \
  TF_VAR_identity_provider_decryption_jwks \
  TF_VAR_identity_callback_server_secret TF_VAR_legacy_api_keys_enabled \
  TF_CLI_ARGS TF_CLI_ARGS_plan TF_CLI_ARGS_apply TF_CLI_ARGS_init

L=$(umask 077; mktemp -d "${TMPDIR:-/tmp}/openvaa-sitting.XXXXXX") || exit 2
(umask 077; : > "$L/reply.txt"; : > "$L/empty.pgpass")
CUR=0
STOPPED=
DONE=
ARMED=no
[ "$FROM" -ge 8 ] && ARMED=yes
TOKEN=
DB_PASS=
PUB_KEY=
SEC_KEY=
LEGACY_KEY=
SMTP_USER=
SMTP_PASS=
IDP_JWKS=
CALLBACK_VALUE=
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
  x=$(scrub "$2" | grep -m 1 -E '^(│ )?Error: ')
  [ -n "$x" ] && x="$x $(scrub "$2" | grep -A 12 -m 1 -E '^(│ )?Error: ' | sed -n '2,13p' | sed 's/^│ *//' | grep -v '^ *$' | tr '\n' ' ' | cut -c1-400)"
  [ -n "$x" ] || x=$(scrub "$2" | grep -m 1 -i -E 'error|fail|denied|not found|refus|fatal')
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
# not match). Goes on when every line matches; otherwise asks y or n, or,
# with HARD=yes in its environment, stops without asking.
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
  if [ "${HARD:-no}" = yes ] || [ "$UNATTENDED" = yes ]; then
    printf '  \033[31m%s line(s) differ. This gate does not ask:\033[0m\n' "$bad"
    printf '  \033[31mthe sitting stops here.\033[0m\n'
    STOPPED=$step
    exit 1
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
# goes on. Its line is s<STEP>_confirmed, or CONFIRM_NAME when set.
confirm() {
  local step=$1 ans name=${CONFIRM_NAME:-s${1}_confirmed}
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

# print_rollback: the rollback's command line, printed whenever the apply
# of step 7 has been confirmed.
print_rollback() {
  local q='"'
  echo
  printf '\033[1;31m%s\033[0m\n' \
    "The legacy keys may now be disabled. To enable them again, run the" \
    "rollback at the repository root; it plans legacy_api_keys_enabled =" \
    "true, applies that one change after y, and reads the legacy key served:"
  echo
  echo "  P=.planning/workstreams/deployment/phases"
  echo "  P=\$P/189.1.2-move-the-deployment-to-supabase-"
  echo "  P=\${P}publishable-and-secret-keys/evidence"
  echo "  bash $q\$P/189.1.2-15-disable-legacy-sitting.sh$q \\"
  echo "    --attempt $ATTEMPT \\"
  echo "    --rollback"
}

# cleanup_object: the test object of step 10 deleted directly, with the
# secret key's header file, when it may still be there.
cleanup_object() {
  local code
  [ "$OBJ_LEFT" = yes ] && [ -s "$L/sec.h" ] || return 0
  code=$(curl -sS -o /dev/null --max-time 30 -w '%{http_code}' -X DELETE \
    -H @"$L/sec.h" "$STORAGE_URL/storage/v1/object/public-assets/$OBJ" \
    2> /dev/null)
  rl "s10_cleanup_status=${code:-000}"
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
  unset TOKEN DB_PASS PUB_KEY SEC_KEY LEGACY_KEY PGPASSWORD SMTP_USER \
    SMTP_PASS IDP_JWKS CALLBACK_VALUE
  body=$(test -s "$L/reply.txt" && sed 's/^/answer_/' "$L/reply.txt")
  test -n "$L" && rm -rf "$L" && gone=yes
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  (umask 077; mkdir -p "$REPLY_DIR")
  reply=$REPLY_DIR/$REPLY_BASE-$ATTEMPT-$stamp.txt
  while [ -e "$reply" ]; do
    n=$((n + 1))
    reply=$REPLY_DIR/$REPLY_BASE-$ATTEMPT-$stamp-$n.txt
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
  [ "$ARMED" = yes ] && print_rollback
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

# role_of JWT: the role claim of the token's payload, read on standard input.
role_of() {
  printf '%s' "$1" | jq -R -r 'split(".")[1]
    | gsub("-"; "+") | gsub("_"; "/")
    | . + ("=" * ((4 - length % 4) % 4))
    | @base64d | fromjson | .role' 2> /dev/null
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

# rest_code HEADERFILE NAME: one read of the project's nominations with the
# key in HEADERFILE; prints the HTTP status, keeps the body in $L/NAME.json
# and curl's error output in $L/NAME.err.
rest_code() {
  local q="select=id&project_id=eq.$PID&limit=1" code
  code=$(curl -sS -o "$L/$2.json" --max-time 20 -w '%{http_code}' \
    -H @"$1" -H 'Prefer: count=exact' \
    "https://$REF.supabase.co/rest/v1/nominations?$q" 2> "$L/$2.err")
  printf '%s' "${code:-000}"
}

# run_read RUN: one read of a deploy run, as RUN_STATUS, RUN_CONCLUSION and
# RUN_HEAD; the read's status in RUN_EXIT and its errors in $L/run.err.
run_read() {
  gh run view "$1" --json status,conclusion,headSha,url \
    > "$L/run.json" 2> "$L/run.err"
  RUN_EXIT=$?
  RUN_STATUS=$(jq -r '.status // "none"' "$L/run.json" 2> /dev/null)
  RUN_CONCLUSION=$(jq -r '.conclusion // "" | if . == "" then "none" else . end' \
    "$L/run.json" 2> /dev/null)
  RUN_HEAD=$(jq -r '.headSha // ""' "$L/run.json" 2> /dev/null)
  RUN_URL=$(jq -r '.url // ""' "$L/run.json" 2> /dev/null)
}

# run_lines RUN: step 11's lines for RUN, as read now.
run_lines() {
  rl "s11_run_id=$1"
  rl "s11_run_view_exit=$RUN_EXIT"
  [ "$RUN_EXIT" -ne 0 ] && errline s11_run_view_line "$L/run.err"
  is_sha "$RUN_HEAD" && rl "s11_run_head=$RUN_HEAD" || rl "s11_run_head=none"
  rl "s11_run_status=${RUN_STATUS:-none}"
  if [ "$RUN_STATUS" = completed ]; then
    rl "s11_run_conclusion=${RUN_CONCLUSION:-none}"
  else
    rl "s11_run_conclusion=unfinished"
  fi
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
# no-op, their addresses and actions, the attributes whose before and after
# differ or whose after is unknown, and the project's after of the switch.
FACTS_JQ='
def obj: if type == "object" then . else {} end;
[.resource_changes[]? | select(.change.actions != ["no-op"])] as $c
| ([.resource_changes[]? | select(.address == $a)][0]) as $pr
| "\($p)_changed_resources=\($c | length)",
  "\($p)_changed_address=\(if ($c | length) == 0 then "none"
    else ($c | map(.address) | join(" ")) end)",
  "\($p)_actions=\(if ($c | length) == 0 then "none"
    else ($c | map(.change.actions | join("-")) | join(" ")) end)",
  "\($p)_changed_attributes=\([$c[] | .change
    | (.before | obj) as $b | (.after | obj) as $f
    | (.after_unknown | obj) as $u
    | ($b + $f + $u) | keys[]
    | select($b[.] != $f[.] or $u[.] == true)] | unique
    | if length == 0 then "none" else join(",") end)",
  "\($p)_after=\(if $pr == null then "absent"
    elif ($pr.change.after_unknown | obj | .legacy_api_keys_enabled) == true
    then "unknown"
    else ($pr.change.after | obj | .legacy_api_keys_enabled | tostring) end)"'

# plan_facts PREFIX PLANFILE: the five facts of a saved plan as reply lines.
# The JSON goes through the pipe into jq and is never printed or kept.
plan_facts() {
  local p=$1 s1 s2
  tf show -json "$2" 2> "$L/$p-show.err" \
    | jq -r --arg a "$PROJECT_ADDR" --arg p "$p" "$FACTS_JQ" \
      > "$L/$p-facts.txt" 2> "$L/$p-jq.err"
  s1=${PIPESTATUS[0]} s2=${PIPESTATUS[1]}
  rl "${p}_show_exit=$s1"
  [ "$s1" -ne 0 ] && errline "${p}_show_line" "$L/$p-show.err"
  rl "${p}_facts_exit=$s2"
  [ "$s2" -ne 0 ] && errline "${p}_facts_line" "$L/$p-jq.err"
  copy_lines "${p}_" "$L/$p-facts.txt"
  rm -f "$L/$p-facts.txt"
}

# rest_read NAME HEADERFILE: one read of the project's nominations with the
# key in HEADERFILE; the HTTP status as NAME_status=, the body kept in
# $L/NAME.json for the caller.
rest_read() {
  local code
  code=$(rest_code "$2" "$1")
  [ -s "$L/$1.err" ] && errline "$1_line" "$L/$1.err"
  rl "$1_status=$code"
}

# probe PREFIX: the conformance probe with the publishable key; its exit,
# its counts, any failing line, and the legacy state its key-model note
# reports.
probe() {
  local p=$1 s x note
  SUPABASE_ACCESS_TOKEN=$TOKEN SUPABASE_PUBLISHABLE_KEY=$PUB_KEY \
    node infra/scripts/probe-hosted.mjs --root "$T" \
    > "$L/$p-probe.out" 2> "$L/$p-probe.err"
  s=$?
  rl "${p}_probe_exit=$s"
  rl "${p}_probe_passed=$(grep -c '^PASS ' "$L/$p-probe.out")"
  rl "${p}_probe_failed=$(grep -c '^FAIL ' "$L/$p-probe.out")"
  grep -E '^(FAIL|COULD NOT RUN) ' "$L/$p-probe.out" > "$L/$p-bad.txt"
  scrub "$L/$p-bad.txt" > "$L/$p-bad-scrubbed.txt"
  while IFS= read -r x; do rl "${p}_probe_line=$x"; done < "$L/$p-bad-scrubbed.txt"
  [ "$s" -ne 0 ] && [ ! -s "$L/$p-bad-scrubbed.txt" ] \
    && errline "${p}_probe_line" "$L/$p-probe.err"
  note=$(grep -m 1 '^NOTE key-model:' "$L/$p-probe.out")
  case $note in
    *'legacy keys enabled'*) x=enabled ;;
    *'legacy keys disabled'*) x=disabled ;;
    *'legacy keys endpoint gone'*) x=gone ;;
    *'legacy keys not read'*) x=unread ;;
    *) x=none ;;
  esac
  rl "${p}_legacy_state=$x"
}

# ---- Step 0: the tools ------------------------------------------------------

CUR=0
say "Step 0: the tools"
export GODEBUG=asyncpreemptoff=1
rl "s0_mode=$MODE"
[ "$FROM" -gt 1 ] && rl "s0_resumed_from=$FROM"
TF_VERSION=$(terraform version 2> /dev/null | head -n 1 | sed -n 's/^Terraform //p')
rl "s0_terraform=${TF_VERSION:-none}"
rl "s0_godebug=$GODEBUG"
PSQL_MAJOR=$(psql --version 2> /dev/null | sed -E 's/[^0-9]*([0-9]+).*/\1/')
rl "s0_psql_major=${PSQL_MAJOR:-none}"
NODE_MAJOR=$(node --version 2> /dev/null | cut -d. -f1)
rl "s0_node=${NODE_MAJOR:-none}"
for t in aws jq curl shasum git uuidgen base64; do
  command -v "$t" > /dev/null && rl "s0_$t=yes" || rl "s0_$t=no"
done
gh auth status > /dev/null 2>&1 && rl "s0_gh_signed_in=yes" \
  || rl "s0_gh_signed_in=no"
printf '%s' "$ATTEMPT" | grep -Eq '^[0-9]{8}T[0-9]{6}Z[.][0-9a-f]{4,40}$' \
  && rl "s0_attempt_shape=ok" || rl "s0_attempt_shape=bad"
if [ "$MODE" = forward ]; then
  is_sha "$DEPLOY" && rl "s0_deploy_commit_shape=ok" \
    || rl "s0_deploy_commit_shape=bad"
else
  rl "s0_deploy_commit_shape=ok"
fi
gate 0 "Step 1 (the target)" \
  's0_terraform=v1.17.*' 's0_godebug=asyncpreemptoff=1' \
  's0_psql_major=1[6-9]|[2-9][0-9]' 's0_node=v24' 's0_aws=yes' 's0_jq=yes' \
  's0_curl=yes' 's0_shasum=yes' 's0_git=yes' 's0_uuidgen=yes' 's0_base64=yes' \
  's0_gh_signed_in=yes' 's0_attempt_shape=ok' 's0_deploy_commit_shape=ok'

# ---- Step 1: the target -----------------------------------------------------

CUR=1
say "Step 1: the target, and the root's state of record"
REF=$(tfvar project_ref "$SB_VARS")
PID=$(tfvar public_project_id "$SB_VARS")
ORIGIN=$(tfvar public_origin "$SB_VARS")
ACCOUNT_WANT=$(tfvar aws_account_id "$AWS_VARS")
REGION=$(tfvar aws_region "$AWS_VARS")
PARAMETER_PATH=$(tfvar parameter_path "$AWS_VARS")
rl "s1_project_ref=${REF:-none}"
rl "s1_project_id=${PID:-none}"
rl "s1_public_origin=${ORIGIN:-none}"
rl "s1_region=${REGION:-none}"
rl "s1_parameter_path=${PARAMETER_PATH:-none}"
test -n "$ACCOUNT_WANT" && rl "s1_account_read=yes" || rl "s1_account_read=no"
NAME_PREFIX=$(tfvar name_prefix "$AWS_VARS")
ENVIRONMENT=$(tfvar environment "$AWS_VARS")
CLUSTER=$NAME_PREFIX-$ENVIRONMENT
SERVICE=$CLUSTER-frontend
rl "s1_service=$CLUSTER $SERVICE"
FORMER=$PARAMETER_PATH/$FORMER_NAME
rl "s1_former_param_name=$FORMER"
jq -r '.variables[] | select(.name | test("^PUBLIC_SUPABASE_.*KEY$"))
  | "\(.name) \(.source)"' "$TASK_ENV" > "$L/s1-entries.txt" 2> "$L/s1-jq.err"
S=$?
rl "s1_task_list_exit=$S"
[ "$S" -ne 0 ] && errline s1_task_list_line "$L/s1-jq.err"
rl "s1_task_key_entries=$(grep -c . "$L/s1-entries.txt")"
NEW_NAME=$(head -n 1 "$L/s1-entries.txt" | cut -d' ' -f1)
rl "s1_task_key_name=${NEW_NAME:-none}"
test -f infra/scripts/probe-hosted.mjs && rl "s1_probe_present=yes" \
  || rl "s1_probe_present=no"
grep -Eq '^legacy_api_keys_enabled[[:space:]]*=[[:space:]]*false[[:space:]]*$' \
  "$SB_VARS" 2> /dev/null && rl "s1_tfvars_false=yes" || rl "s1_tfvars_false=no"
git -C "$ROOT" status --porcelain -- "$T" "$MODULE" > "$L/s1-status.out" \
  2> "$L/s1-status.err"
S=$?
rl "s1_status_exit=$S"
[ "$S" -ne 0 ] && errline s1_status_line "$L/s1-status.err"
[ "$S" -eq 0 ] && [ ! -s "$L/s1-status.out" ] && rl "s1_tree_clean=yes" \
  || rl "s1_tree_clean=no"
rl "s1_uncommitted_files=$(grep -c . "$L/s1-status.out")"
HEAD_SHA=$(git -C "$ROOT" rev-parse HEAD 2> "$L/s1-head.err")
S=$?
rl "s1_head_read_exit=$S"
[ "$S" -ne 0 ] && errline s1_head_line "$L/s1-head.err"
is_sha "$HEAD_SHA" && rl "s1_head=$HEAD_SHA" || rl "s1_head=none"
if [ "$MODE" = forward ]; then
  set -- 's1_tfvars_false=yes' 's1_tree_clean=yes'
else
  set --
fi
gate 1 "Step 2 (typing the secrets)" "$@" \
  's1_service=openvaa-staging openvaa-staging-frontend' \
  's1_former_param_name=/openvaa/staging/frontend/PUBLIC_SUPABASE_ANON_KEY' \
  's1_task_list_exit=0' 's1_task_key_entries=1' \
  's1_task_key_name=PUBLIC_SUPABASE_PUBLISHABLE_KEY' \
  's1_project_ref=cofbsatfrdysyphajsky' \
  's1_project_id=00000000-0000-0000-0000-000000000001' \
  's1_public_origin=https://staging.openvaa.org' 's1_region=eu-north-1' \
  's1_parameter_path=/openvaa/staging/frontend' 's1_account_read=yes' \
  's1_probe_present=yes' 's1_status_exit=0' 's1_head_read_exit=0' \
  's1_head=[0-9a-f]*'

# ---- Step 2: the secrets ----------------------------------------------------
if want 2; then

CUR=2
say "Step 2: the secrets"
rl "s2_unattended=$UNATTENDED"
if [ "$UNATTENDED" = yes ]; then
  TOKEN=$(secret_from_file SUPABASE_ACCESS_TOKEN)
  DB_PASS=$(secret_from_file SUPABASE_DB_PASSWORD)
  WANT_N=3
  W1=publishable
  W2=secret
  if [ "$MODE" = forward ]; then
    WANT_N=5
    PUB_KEY=$(secret_from_file SUPABASE_PUBLISHABLE_KEY)
    SEC_KEY=$(secret_from_file SUPABASE_SECRET_KEY)
  fi
  LEGACY_KEY=$(secret_from_file SUPABASE_LEGACY_ANON_KEY)
else
echo "Paste each value from your password manager; nothing is echoed."
echo "The keys are project $REF's (Project Settings, API Keys); the legacy"
echo "anon key is on the Legacy API Keys tab."
printf 'access token: '
read -rs TOKEN <&3 || TOKEN=
echo
printf 'database password: '
read -rs DB_PASS <&3 || DB_PASS=
echo
WANT_N=3
W1=publishable
W2=secret
if [ "$MODE" = forward ]; then
  WANT_N=5
  printf 'publishable key (sb_publishable_...): '
  read -rs PUB_KEY <&3 || PUB_KEY=
  echo
  printf 'secret key (sb_secret_...): '
  read -rs SEC_KEY <&3 || SEC_KEY=
  echo
fi
printf 'legacy anon key (a JWT, eyJ...): '
read -rs LEGACY_KEY <&3 || LEGACY_KEY=
echo
fi
N=0
for x in "$TOKEN" "$DB_PASS" "$PUB_KEY" "$SEC_KEY" "$LEGACY_KEY"; do
  test -n "$x" && N=$((N + 1))
done
x=
rl "s2_secrets_read=$N"
set -- "s2_secrets_read=$WANT_N"
if [ "$MODE" = forward ]; then
  W1=$(shape_word "$PUB_KEY")
  W2=$(shape_word "$SEC_KEY")
  [ "$W1" = publishable ] && rl "s2_publishable_shape=ok" \
    || rl "s2_publishable_shape=$W1"
  [ "$W2" = secret ] && rl "s2_privileged_shape=ok" \
    || rl "s2_privileged_shape=$W2"
  set -- "$@" 's2_publishable_shape=ok' 's2_privileged_shape=ok'
fi
W3=$(shape_word "$LEGACY_KEY")
rl "s2_legacy_shape=$W3"
ROLE=none
[ "$W3" = jwt ] && ROLE=$(role_of "$LEGACY_KEY")
case $ROLE in '' | *[!a-z_]*) ROLE=none ;; esac
rl "s2_legacy_role=$ROLE"
if [ "$N" -ne "$WANT_N" ] || [ "$W1" != publishable ] || [ "$W2" != secret ] \
  || [ "$ROLE" != anon ]; then
  unset TOKEN DB_PASS PUB_KEY SEC_KEY LEGACY_KEY
  echo "  A value is missing or a key has the wrong shape. Nothing was sent"
  echo "  anywhere; the sitting stops here."
  STOPPED=2
  exit 1
fi
gate 2 "Step 3 (the connection and the AWS session)" "$@" \
  's2_legacy_shape=jwt' 's2_legacy_role=anon'

fi

# ---- Step 3: the connection and the AWS session -----------------------------

CUR=3
say "Step 3: the connection, the AWS session and the root's other inputs"
set --
if [ "$MODE" = forward ] && want 2; then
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
set -- 's3_pooler_read_exit=0' 's3_pooler_host_read=yes' 's3_root_present=yes' \
  's3_conn_exit=0'
fi

unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
export AWS_PAGER="" AWS_PROFILE=openvaa-admin AWS_REGION=$REGION
ACCOUNT=$(aws sts get-caller-identity --query Account \
  --output text 2> "$L/s3-account.err")
S=$?
rl "s3_account_read_exit=$S"
[ "$S" -ne 0 ] && errline s3_account_line "$L/s3-account.err"
test -n "$ACCOUNT" && test "$ACCOUNT" = "$ACCOUNT_WANT" \
  && rl "s3_account_ok=yes" || rl "s3_account_ok=no"
ACCOUNT=
set -- "$@" 's3_account_read_exit=0' 's3_account_ok=yes'

if want 5; then
  terraform -chdir="$DNS_MAIL" init -input=false -no-color -lockfile=readonly \
    > "$L/s3-dns-init.log" 2>&1
  S=$?
  rl "s3_dns_mail_init_exit=$S"
  [ "$S" -ne 0 ] && errline s3_dns_mail_init_line "$L/s3-dns-init.log"
  SMTP_USER=$(terraform -chdir="$DNS_MAIL" output -raw smtp_username \
    2> "$L/s3-smtp.err")
  S1=$?
  SMTP_PASS=$(terraform -chdir="$DNS_MAIL" output -raw smtp_password \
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
  CALLBACK_VALUE=$(aws ssm get-parameter --with-decryption \
    --name "$PARAMETER_PATH/IDENTITY_CALLBACK_SERVER_SECRET" \
    --query Parameter.Value --output text 2>> "$L/s3-idp.err")
  S2=$?
  rl "s3_identity_read_exit=$((S1 + S2))"
  [ $((S1 + S2)) -ne 0 ] && errline s3_identity_line "$L/s3-idp.err"
  test -n "$IDP_JWKS" && test -n "$CALLBACK_VALUE" \
    && rl "s3_identity_values_read=yes" || rl "s3_identity_values_read=no"
  set -- "$@" 's3_dns_mail_init_exit=0' 's3_smtp_output_exit=0' \
    's3_smtp_read=yes' 's3_identity_read_exit=0' 's3_identity_values_read=yes'
fi
gate 3 "the next step" "$@"

# ---- The rollback mode ------------------------------------------------------
if [ "$MODE" = rollback ]; then

CUR=5
say "Rollback 5: terraform init, and the plan of legacy_api_keys_enabled = true"
tf init -input=false -no-color -lockfile=readonly > "$L/rb-init.log" 2>&1
S=$?
rl "rb_init_exit=$S"
[ "$S" -ne 0 ] && errline rb_init_line "$L/rb-init.log"
if [ "$S" -eq 0 ]; then
  tf plan -input=false -no-color -lock-timeout=60s -detailed-exitcode \
    -var 'legacy_api_keys_enabled=true' -out="$L/enable.tfplan" \
    > "$L/rb-plan.log" 2>&1
  S=$?
  rl "rb_plan_exit=$S"
  case $S in
    0 | 2) plan_facts rb "$L/enable.tfplan" ;;
    *) errline rb_plan_line "$L/rb-plan.log" ;;
  esac
fi
if [ "$(value_of rb_plan_exit)" = 0 ]; then
  set -- 'rb_plan_exit=0' 'rb_show_exit=0' 'rb_facts_exit=0' \
    'rb_changed_resources=0' 'rb_after=true'
else
  set -- 'rb_plan_exit=2' 'rb_show_exit=0' 'rb_facts_exit=0' \
    'rb_changed_resources=1' "rb_changed_address=$PROJECT_ADDR" \
    'rb_actions=update' 'rb_changed_attributes=legacy_api_keys_enabled' \
    'rb_after=true'
fi
HARD=yes gate 5 "Rollback 6 (ENABLING the legacy keys)" 'rb_init_exit=0' "$@"

CUR=6
say "Rollback 6: the legacy keys enabled, by the apply of the saved plan"
if [ "$(value_of rb_plan_exit)" = 0 ]; then
  rl "rb_already=yes"
  echo "  The plan holds no change: the legacy keys are already enabled, and"
  echo "  nothing is applied."
  set -- 'rb_already=yes'
else
  CONFIRM_NAME=rb_confirmed confirm 6 \
    "Rollback 6 ENABLES the legacy anon and service_role keys of staging again:" \
    "terraform apply of the plan rollback 5 saved and checked, whose one change" \
    "is module.supabase.supabase_project.this's legacy_api_keys_enabled, false" \
    "to true."
  tf apply -input=false -no-color -lock-timeout=60s "$L/enable.tfplan" \
    > "$L/rb-apply.log" 2>&1
  S=$?
  rl "rb_apply_exit=$S"
  [ "$S" -ne 0 ] && errline rb_apply_line "$L/rb-apply.log"
  set -- 'rb_confirmed=yes' 'rb_apply_exit=0'
fi
rm -f "$L/enable.tfplan"
tf plan -input=false -no-color -lock-timeout=60s -detailed-exitcode \
  -var 'legacy_api_keys_enabled=true' > "$L/rb-after.log" 2>&1
S=$?
rl "rb_plan_after_exit=$S"
[ "$S" -ne 0 ] && [ "$S" -ne 2 ] && errline rb_plan_after_line "$L/rb-after.log"
HARD=yes gate 6 "Rollback 7 (the legacy key read back)" "$@" 'rb_plan_after_exit=0'

CUR=7
say "Rollback 7: the legacy anon key read back served"
(umask 077
 printf 'apikey: %s\nAuthorization: Bearer %s\n' "$LEGACY_KEY" "$LEGACY_KEY" \
   > "$L/legacy.h")
T0=$SECONDS
TRIES=0
while :; do
  TRIES=$((TRIES + 1))
  CODE=$(rest_code "$L/legacy.h" rb-legacy)
  case $CODE in 200 | 206) break ;; esac
  [ "$TRIES" -ge 24 ] && break
  sleep 5
done
rm -f "$L/rb-legacy.json"
rl "rb_legacy_status=$CODE"
rl "rb_legacy_tries=$TRIES"
[ -s "$L/rb-legacy.err" ] && errline rb_legacy_line "$L/rb-legacy.err"
case $CODE in
  200 | 206) rl "rb_legacy_served_after_s=$((SECONDS - T0))" ;;
  *) rl "rb_legacy_served_after_s=none" ;;
esac
gate 7 "the end of the rollback" 'rb_legacy_status=200|206'

say "The rollback is complete"
echo "What is left for a person:"
echo "- infra/envs/staging/supabase/terraform.tfvars still sets"
echo "  legacy_api_keys_enabled = false, and a plan of the root without the"
echo "  override would disable the keys again. Commit the line changed to true,"
echo "  or the revert of the commit that set it, so the tree says what was"
echo "  applied."
echo "- An image from before this phase also needs the former parameter"
echo "  $FORMER, if it was deleted:"
echo "  created again (SecureString, alias/aws/ssm) with the legacy anon key."
rl "rb_left_printed=yes"
CUR=8
DONE=yes
exit 0

fi

# ---- Step 4: the prechecks, read-only ---------------------------------------
if want 4; then

CUR=4
say "Step 4: the prechecks, read-only"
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
S=$?
rl "s4_page_status=${CODE:-000}"
[ "$S" -ne 0 ] && errline s4_page_line "$L/s4-page.err"
sed -nE 's/^[[:space:]]*env: (\{.*\})[[:space:]]*,?[[:space:]]*$/\1/p' \
  "$L/s4-page.html" 2> /dev/null | head -n 1 > "$L/s4-env.json"
if jq -e 'type == "object"' "$L/s4-env.json" > /dev/null 2>&1; then
  rl "s4_served_env_read=yes"
  SERVED=$(jq -r '.PUBLIC_SUPABASE_PUBLISHABLE_KEY // ""' "$L/s4-env.json")
  [ -n "$SERVED" ] && [ "$SERVED" = "$PUB_KEY" ] \
    && rl "s4_served_equals_typed=yes" || rl "s4_served_equals_typed=no"
  SERVED=
else
  rl "s4_served_env_read=no"
  rl "s4_served_equals_typed=no"
fi
rm -f "$L/s4-page.html" "$L/s4-env.json"

psql -X -w -At > "$L/s4-row.out" 2> "$L/s4-row.err" <<'SQL'
-- q:row
\set ON_ERROR_STOP on
select 's4_row_shape=' || coalesce((select case
  when value like 'sb\_secret\_%' then 'sb_secret'
  when value like 'eyJ%' then 'jwt' else 'other' end
  from public.storage_config where key = 'secret_key'), 'absent');
select 's4_former_row=' || case when exists (select 1 from public.storage_config
  where key = 'service_role_key') then 'present' else 'absent' end;
select 'd_digest=' || encode(sha256(convert_to(value, 'UTF8')), 'hex')
from public.storage_config where key = 'secret_key';
select 'd_url=' || value from public.storage_config where key = 'supabase_url';
SQL
S=$?
rl "s4_row_exit=$S"
[ "$S" -ne 0 ] && errline s4_row_line "$L/s4-row.err"
copy_lines s4_ "$L/s4-row.out"
D=$(dline d_digest "$L/s4-row.out")
[ -n "$D" ] && [ "$D" = "$(typed_digest)" ] && rl "s4_row_equals_typed=yes" \
  || rl "s4_row_equals_typed=no"
STORAGE_URL=$(dline d_url "$L/s4-row.out")
case $STORAGE_URL in
  https://*"$REF"*) rl "s4_storage_url_ok=yes" ;;
  *) rl "s4_storage_url_ok=no" ;;
esac

probe s4

gh run list --workflow deploy.yml --branch deploy/staging \
  --json databaseId,headSha,status,conclusion --limit 50 \
  > "$L/s4-runs.json" 2> "$L/s4-runs.err"
S=$?
rl "s4_runs_read_exit=$S"
[ "$S" -ne 0 ] && errline s4_runs_line "$L/s4-runs.err"
LAST=$(jq -r --arg c "$DEPLOY" '[.[] | select(.headSha == $c)]
  | sort_by(.databaseId) | last
  | if . == null then "none" elif .status != "completed" then .status
    else .conclusion end' "$L/s4-runs.json" 2> /dev/null)
rl "s4_last_run=${LAST:-none}"

(umask 077
 printf 'apikey: %s\nAuthorization: Bearer %s\n' "$LEGACY_KEY" "$LEGACY_KEY" \
   > "$L/legacy.h"
 printf 'apikey: %s\n' "$PUB_KEY" > "$L/pub.h"
 printf 'apikey: %s\n' "$SEC_KEY" > "$L/sec.h")
rest_read s4_legacy "$L/legacy.h"
rest_read s4_publishable "$L/pub.h"
case $(value_of s4_legacy_state) in
  disabled | gone)
    rl "s4_disable_seen=yes"
    set -- 's4_legacy_status=401' ;;
  *) set -- 's4_legacy_state=enabled' 's4_legacy_status=200|206' ;;
esac
gate 4 "Step 5 (the plan with the switch unmanaged)" "$@" \
  's4_health_status=200' 's4_served_build_ok=yes' 's4_page_status=200' \
  's4_served_env_read=yes' 's4_served_equals_typed=yes' 's4_row_exit=0' \
  's4_row_shape=sb_secret' 's4_row_equals_typed=yes' 's4_former_row=absent' \
  's4_storage_url_ok=yes' 's4_probe_exit=0' 's4_probe_failed=0' \
  's4_legacy_state=enabled|disabled|gone' 's4_runs_read_exit=0' \
  's4_last_run=success' 's4_publishable_status=200|206'

fi

# ---- Step 5: the plan with the switch unmanaged -----------------------------
if want 5; then

CUR=5
say "Step 5: terraform init, and the plan with the switch left unmanaged"
tf init -input=false -no-color -lockfile=readonly > "$L/s5-init.log" 2>&1
S=$?
rl "s5_init_exit=$S"
[ "$S" -ne 0 ] && errline s5_init_line "$L/s5-init.log"
if [ "$S" -eq 0 ]; then
  # A var file, not -var: the command line cannot set a bool to null.
  printf 'legacy_api_keys_enabled = null\n' > "$L/unmanaged.tfvars"
  tf plan -input=false -no-color -lock-timeout=60s -detailed-exitcode \
    -var-file="$L/unmanaged.tfvars" -out="$L/unmanaged.tfplan" \
    > "$L/s5-plan.log" 2>&1
  S=$?
  rl "s5_plan_unmanaged_exit=$S"
  case $S in
    0) ;;
    2) plan_facts s5 "$L/unmanaged.tfplan"
       echo "  The plan with the switch unmanaged would change the resources"
       echo "  above, so the committed plan would carry more than the switch." ;;
    *) errline s5_plan_unmanaged_line "$L/s5-plan.log" ;;
  esac
fi
rm -f "$L/unmanaged.tfplan" "$L/unmanaged.tfvars"
HARD=yes gate 5 "Step 6 (the plan of the committed switch)" \
  's5_init_exit=0' 's5_plan_unmanaged_exit=0'

fi

# ---- Step 6: the plan of the committed switch -------------------------------
if want 6; then

CUR=6
say "Step 6: the plan of the committed legacy_api_keys_enabled = false"
tf plan -input=false -no-color -lock-timeout=60s -detailed-exitcode \
  -out="$L/disable.tfplan" > "$L/s6-plan.log" 2>&1
S=$?
rl "s6_plan_exit=$S"
case $S in
  0 | 2) plan_facts s6 "$L/disable.tfplan" ;;
  *) errline s6_plan_line "$L/s6-plan.log" ;;
esac
if [ "$S" -eq 0 ] && [ "$(value_of s4_disable_seen)" = yes ]; then
  set -- 's6_plan_exit=0' 's6_show_exit=0' 's6_facts_exit=0' \
    's6_changed_resources=0' 's6_after=false'
else
  set -- 's6_plan_exit=2' 's6_show_exit=0' 's6_facts_exit=0' \
    's6_changed_resources=1' "s6_changed_address=$PROJECT_ADDR" \
    's6_actions=update' 's6_changed_attributes=legacy_api_keys_enabled' \
    's6_after=false'
fi
HARD=yes gate 6 "Step 7 (DISABLING the legacy keys)" "$@"

fi

# ---- Step 7: the apply ------------------------------------------------------
if want 7; then

CUR=7
say "Step 7: the legacy keys disabled, by the apply of the saved plan"
if [ "$(value_of s6_plan_exit)" = 0 ]; then
  rl "s7_already=yes"
  echo "  The plan holds no change and the probe read the legacy keys"
  echo "  disabled; nothing is applied."
  set -- 's7_already=yes'
else
  confirm 7 "Step 7 DISABLES the legacy anon and service_role keys of staging for" \
    "EVERY caller: terraform apply of the plan step 6 saved and checked, whose" \
    "one change is module.supabase.supabase_project.this's" \
    "legacy_api_keys_enabled, true to false. Anything still holding a legacy" \
    "JWT is refused from then on. From here on every exit prints the rollback."
  ARMED=yes
  tf apply -input=false -no-color -lock-timeout=60s "$L/disable.tfplan" \
    > "$L/s7-apply.log" 2>&1
  S=$?
  rl "s7_apply_exit=$S"
  [ "$S" -ne 0 ] && errline s7_apply_line "$L/s7-apply.log"
  set -- 's7_confirmed=yes' 's7_apply_exit=0'
fi
rm -f "$L/disable.tfplan"
tf plan -input=false -no-color -lock-timeout=60s -detailed-exitcode \
  > "$L/s7-after.log" 2>&1
S=$?
rl "s7_plan_after_exit=$S"
[ "$S" -ne 0 ] && [ "$S" -ne 2 ] && errline s7_plan_after_line "$L/s7-after.log"
HARD=yes gate 7 "the end of the sitting" "$@" 's7_plan_after_exit=0'

fi

# ---- Step 8: the functions, then the falsification --------------------------
if want 8; then

CUR=8
say "Step 8: the functions on the new keys, then the falsification"
(umask 077
 printf 'apikey: %s\nAuthorization: Bearer %s\n' "$PUB_KEY" "$PUB_KEY" \
   > "$L/fn.h")
jq -n --arg pid "$PID" \
  '{operation: "check-code", project_id: $pid, code: "sitting-b-check"}' \
  > "$L/s8-fn-body.json"
CODE=$(curl -sS -o "$L/s8-fn.json" --max-time 30 -w '%{http_code}' -X POST \
  -H @"$L/fn.h" -H 'Content-Type: application/json' \
  --data-binary @"$L/s8-fn-body.json" \
  "https://$REF.supabase.co/functions/v1/account-access" 2> "$L/s8-fn.err")
S=$?
CODE=${CODE:-000}
rl "s8_function_curl_exit=$S"
rl "s8_function_status=$CODE"
if [ "$S" -ne 0 ]; then
  errline s8_function_line "$L/s8-fn.err"
elif [ "$CODE" -ge 500 ] 2> /dev/null; then
  errline s8_function_line "$L/s8-fn.json"
  printf '\n\033[1;31m%s\033[0m\n' \
    "account-access answered $CODE to a request that needs its admin client:" \
    "a function may still be on a key the apply has just disabled."
  print_rollback
fi
rm -f "$L/s8-fn.json" "$L/fn.h"

T0=$SECONDS
TRIES=0
while :; do
  TRIES=$((TRIES + 1))
  CODE=$(rest_code "$L/legacy.h" s8-legacy)
  [ "$CODE" = 401 ] && break
  [ "$TRIES" -ge 24 ] && break
  sleep 5
done
rl "s8_legacy_status=$CODE"
rl "s8_legacy_tries=$TRIES"
[ -s "$L/s8-legacy.err" ] && errline s8_legacy_line "$L/s8-legacy.err"
if [ "$CODE" = 401 ]; then
  rl "s8_legacy_refused_after_s=$((SECONDS - T0))"
  { jq -r '.message // .msg // .error // empty' "$L/s8-legacy.json" 2> /dev/null \
      || head -n 1 "$L/s8-legacy.json"; } | head -n 1 > "$L/s8-message.txt"
  [ -s "$L/s8-message.txt" ] || head -n 1 "$L/s8-legacy.json" > "$L/s8-message.txt"
  M=$(scrub "$L/s8-message.txt" | head -n 1 | tr -cd 'A-Za-z0-9 -' | cut -c 1-120)
  rl "s8_legacy_message=${M:-(empty)}"
else
  rl "s8_legacy_refused_after_s=none"
  rl "s8_legacy_message=none"
fi
rm -f "$L/s8-legacy.json"
rest_read s8_publishable "$L/pub.h"
rm -f "$L/s8_publishable.json"
CODE=$(curl -sS -o /dev/null --max-time 20 -w '%{http_code}' -H @"$L/sec.h" \
  "https://$REF.supabase.co/auth/v1/admin/users?page=1&per_page=1" \
  2> "$L/s8-admin.err")
S=$?
rl "s8_privileged_status=${CODE:-000}"
[ "$S" -ne 0 ] && errline s8_privileged_line "$L/s8-admin.err"
gate 8 "Step 9 (the probe)" \
  's8_function_curl_exit=0' 's8_function_status=!5[0-9][0-9]' \
  's8_legacy_status=401' 's8_publishable_status=200|206' \
  's8_privileged_status=200'

fi

# ---- Step 9: the probe ------------------------------------------------------
if want 9; then

CUR=9
say "Step 9: the probe, with the legacy keys disabled"
probe s9
gate 9 "Step 10 (the storage round trip)" \
  's9_probe_exit=0' 's9_probe_failed=0' 's9_legacy_state=disabled|gone'

fi

# ---- Step 10: the storage round trip ----------------------------------------
if want 10; then

CUR=10
say "Step 10: the storage round trip through the cleanup trigger"
is_uuid "$PID" || { rl "s10_refused=project_id"; STOPPED=10; exit 1; }
psql -X -w -At > "$L/s10-cand.out" 2> "$L/s10-cand.err" <<SQL
-- q:candidate
select id from public.candidates where project_id = '$PID' order by id limit 1;
SQL
S=$?
rl "s10_candidate_exit=$S"
[ "$S" -ne 0 ] && errline s10_candidate_line "$L/s10-cand.err"
CAND=$(head -n 1 "$L/s10-cand.out")
is_uuid "$CAND" && rl "s10_candidate_read=yes" || rl "s10_candidate_read=no"
NEW=$(uuidgen | tr 'A-F' 'a-f')
OBJ=$PID/candidates/$CAND/$NEW.png
printf '%s' "$OBJ" | grep -Eq "^$UUID_RE/candidates/$UUID_RE/$UUID_RE[.]png\$" \
  && rl "s10_path_admitted=yes" || rl "s10_path_admitted=no"
gate 10 "the upload (WRITES one test object)" \
  's10_candidate_exit=0' 's10_candidate_read=yes' 's10_path_admitted=yes'
confirm 10 "Step 10 WRITES to staging's Storage: one 1x1 PNG is uploaded to" \
  "  public-assets/$OBJ" \
  "with the secret key as apikey alone; public.delete_storage_object is then" \
  "called on it, so the cleanup trigger deletes it through its sb_ branch." \
  "The clean-up deletes it directly if it is still there at the end."
printf '%s' "$PIXEL" | base64 --decode > "$L/pixel.png" 2> /dev/null
OBJ_LEFT=yes
CODE=$(curl -sS -o "$L/s10-up.json" --max-time 30 -w '%{http_code}' -X POST \
  -H @"$L/sec.h" -H 'Content-Type: image/png' --data-binary @"$L/pixel.png" \
  "$STORAGE_URL/storage/v1/object/public-assets/$OBJ" 2> "$L/s10-up.err")
S=$?
rl "s10_upload_curl_exit=$S"
rl "s10_upload_status=${CODE:-000}"
if [ "$S" -ne 0 ]; then
  errline s10_upload_line "$L/s10-up.err"
elif [ "$CODE" != 200 ]; then
  OBJ_LEFT=no
  errline s10_upload_line "$L/s10-up.json"
fi
if [ "$CODE" = 200 ]; then
  object_rows s10_object_rows_before "$L/s10-before.out"
  psql -X -w -At > "$L/s10-max.out" 2> "$L/s10-max.err" <<'SQL'
-- q:pgnet-max
select coalesce(max(id), 0) from net._http_response;
SQL
  S=$?
  rl "s10_pgnet_max_exit=$S"
  [ "$S" -ne 0 ] && errline s10_pgnet_max_line "$L/s10-max.err"
  BEFORE_ID=$(head -n 1 "$L/s10-max.out")
  case $BEFORE_ID in '' | *[!0-9]*) BEFORE_ID=0 ;; esac
  psql -X -w -At > "$L/s10-del.out" 2> "$L/s10-del.err" <<SQL
-- q:delete
\set ON_ERROR_STOP on
select public.delete_storage_object('public-assets', '$OBJ');
SQL
  S=$?
  rl "s10_delete_call_exit=$S"
  [ "$S" -ne 0 ] && errline s10_delete_call_line "$L/s10-del.err"
  STATUS=none
  WAIT_EXIT=0
  for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
    psql -X -w -At > "$L/s10-wait.out" 2> "$L/s10-wait.err" <<SQL
-- q:pgnet-wait
select 'd_status=' || coalesce(status_code::text, 'none')
from net._http_response where id > $BEFORE_ID order by id limit 1;
select 'd_content=' || coalesce(replace(left(content, 300), E'\n', ' '), '')
from net._http_response where id > $BEFORE_ID order by id limit 1;
select 'd_error=' || coalesce(error_msg, '')
from net._http_response where id > $BEFORE_ID order by id limit 1;
SQL
    WAIT_EXIT=$?
    if grep -q '^d_status=' "$L/s10-wait.out"; then
      STATUS=$(dline d_status "$L/s10-wait.out")
      break
    fi
    sleep 2
  done
  rl "s10_wait_exit=$WAIT_EXIT"
  [ "$WAIT_EXIT" -ne 0 ] && errline s10_wait_line "$L/s10-wait.err"
  rl "s10_delete_status=$STATUS"
  if [ "$STATUS" != 200 ]; then
    { dline d_content "$L/s10-wait.out"; dline d_error "$L/s10-wait.out"; } \
      > "$L/s10-content.txt"
    X=$(scrub "$L/s10-content.txt" | head -n 1)
    rl "s10_delete_line=${X:-(no response row after 30 s)}"
  fi
  object_rows s10_object_rows_after "$L/s10-after.out"
  if [ "$(head -n 1 "$L/s10-after.out")" = 0 ]; then
    rl "s10_object_gone=yes"
    OBJ_LEFT=no
  else
    rl "s10_object_gone=no"
  fi
fi
gate 10 "Step 11 (the deploy run)" \
  's10_confirmed=yes' 's10_upload_curl_exit=0' 's10_upload_status=200' \
  's10_object_rows_before_exit=0' 's10_object_rows_before=1' \
  's10_pgnet_max_exit=0' 's10_delete_call_exit=0' 's10_wait_exit=0' \
  's10_delete_status=200' 's10_object_gone=yes'

fi

# ---- Step 11: the deploy run, awaited ---------------------------------------
if want 11; then

CUR=11
say "Step 11: the deploy run that repeats the smoke, awaited"
gh api 'repos/{owner}/{repo}/git/ref/heads/deploy/staging' --jq .object.sha \
  > "$L/s11-head.out" 2> "$L/s11-head.err"
S=$?
rl "s11_branch_read_exit=$S"
[ "$S" -ne 0 ] && errline s11_branch_line "$L/s11-head.err"
[ "$(head -n 1 "$L/s11-head.out")" = "$DEPLOY" ] && rl "s11_branch_head_ok=yes" \
  || rl "s11_branch_head_ok=no"
gh run list --workflow deploy.yml --branch deploy/staging \
  --json databaseId,headSha,status --limit 20 \
  > "$L/s11-runs.json" 2> "$L/s11-runs.err"
S=$?
rl "s11_runs_read_exit=$S"
[ "$S" -ne 0 ] && errline s11_runs_line "$L/s11-runs.err"
OPEN=$(jq -r --arg c "$DEPLOY" '[.[] | select(.headSha == $c and (.status
  | IN("queued", "in_progress", "waiting", "pending", "requested")))]
  | .[0].databaseId // ""' "$L/s11-runs.json" 2> /dev/null)
RUN=
if [ "$FROM" = 11 ]; then
  RUN=$(sed -n 's/^run_id=//p' "$RUN_FILE" 2> /dev/null | head -n 1)
  case $RUN in
    '' | *[!0-9]*) RUN=; rl "s11_resumed_run=none" ;;
    *) rl "s11_resumed_run=yes" ;;
  esac
fi
gate 11 "the dispatch or the wait" \
  's11_branch_read_exit=0' 's11_branch_head_ok=yes' 's11_runs_read_exit=0'
if [ -n "$RUN" ]; then
  echo "  Waiting again for run $RUN, which the run file names."
  set --
elif [ -n "$OPEN" ]; then
  RUN=$OPEN
  rl "s11_already=yes"
  echo "  A run of deploy.yml for the deploy commit is already open; it is"
  echo "  waited for and nothing is dispatched."
  set -- 's11_already=yes'
else
  MAXID=$(jq '[.[].databaseId] | max // 0' "$L/s11-runs.json" 2> /dev/null)
  case $MAXID in '' | *[!0-9]*) MAXID=0 ;; esac
  confirm 11 "Step 11 STARTS a deploy run: gh workflow run deploy.yml" \
    "--ref deploy/staging. It deploys the commit already served again and" \
    "runs the deployed smoke with the legacy keys disabled. Its deploy job" \
    "waits for the staging environment's approval, given in the GitHub UI."
  gh workflow run deploy.yml --ref deploy/staging > "$L/s11-dispatch.out" 2>&1
  S=$?
  rl "s11_dispatch_exit=$S"
  [ "$S" -ne 0 ] && errline s11_dispatch_line "$L/s11-dispatch.out"
  if [ "$S" -eq 0 ]; then
    for i in 1 2 3 4 5 6 7 8 9 10; do
      sleep 3
      gh run list --workflow deploy.yml --branch deploy/staging \
        --event workflow_dispatch --json databaseId,headSha --limit 5 \
        > "$L/s11-new.json" 2> /dev/null
      RUN=$(jq -r --argjson m "$MAXID" '[.[] | select(.databaseId > $m)]
        | sort_by(.databaseId) | last | .databaseId // ""' \
        "$L/s11-new.json" 2> /dev/null)
      [ -n "$RUN" ] && break
    done
  fi
  set -- 's11_confirmed=yes' 's11_dispatch_exit=0'
fi
case $RUN in
  '' | *[!0-9]*)
    rl "s11_run_id=none" ;;
  *)
    (umask 077; mkdir -p "$REPLY_DIR"; echo "run_id=$RUN" > "$RUN_FILE")
    SHOWN=no
    POLLS=0
    while :; do
      POLLS=$((POLLS + 1))
      run_read "$RUN"
      [ "$RUN_EXIT" -eq 0 ] && [ "$RUN_STATUS" = completed ] && break
      if [ "$SHOWN" = no ] && [ -n "$RUN_URL" ]; then
        echo "  Approve the staging environment's review of the run in the"
        echo "  browser: $RUN_URL"
        echo "  An interrupted wait resumes with --from 11."
        SHOWN=yes
      fi
      [ "$POLLS" -ge 240 ] && break
      sleep 30
    done
    run_lines "$RUN" ;;
esac
gate 11 "Step 12 (DELETING the former parameter)" "$@" \
  's11_run_id=[0-9]*' 's11_run_view_exit=0' "s11_run_head=$DEPLOY" \
  's11_run_conclusion=success'

fi

# ---- Step 12: the former parameter deleted ----------------------------------
if want 12; then

CUR=12
say "Step 12: the former parameter deleted"
if [ "$(value_of s11_run_conclusion)" = $'\001' ]; then
  RUN=$(sed -n 's/^run_id=//p' "$RUN_FILE" 2> /dev/null | head -n 1)
  case $RUN in
    '' | *[!0-9]*) rl "s12_run_recorded=no" ;;
    *) rl "s12_run_recorded=yes"; run_read "$RUN"; run_lines "$RUN" ;;
  esac
fi
aws ecs describe-services --cluster "$CLUSTER" --services "$SERVICE" \
  > "$L/s12-service.json" 2> "$L/s12-service.err"
S=$?
rl "s12_service_read_exit=$S"
[ "$S" -ne 0 ] && errline s12_service_line "$L/s12-service.err"
rl "s12_deployments=$(jq '.services[0].deployments | length' \
  "$L/s12-service.json" 2> /dev/null || echo none)"
rl "s12_deployment_status=$(jq -r '.services[0].deployments[0].status // "none"' \
  "$L/s12-service.json" 2> /dev/null || echo none)"
rl "s12_rollout=$(jq -r '.services[0].deployments[0].rolloutState // "none"' \
  "$L/s12-service.json" 2> /dev/null || echo none)"
TD=$(jq -r '.services[0].deployments[0].taskDefinition // ""' \
  "$L/s12-service.json" 2> /dev/null)
aws ecs describe-task-definition --task-definition "$TD" \
  > "$L/s12-taskdef.json" 2> "$L/s12-taskdef.err"
S=$?
rl "s12_taskdef_read_exit=$S"
[ "$S" -ne 0 ] && errline s12_taskdef_line "$L/s12-taskdef.err"
jq -r '.taskDefinition.containerDefinitions[].secrets[]?.name' \
  "$L/s12-taskdef.json" > "$L/s12-names.txt" 2> /dev/null
rm -f "$L/s12-service.json" "$L/s12-taskdef.json"
grep -qx "$FORMER_NAME" "$L/s12-names.txt" && rl "s12_former_name_in_taskdef=yes" \
  || rl "s12_former_name_in_taskdef=no"
[ -n "$NEW_NAME" ] && grep -qx "$NEW_NAME" "$L/s12-names.txt" \
  && rl "s12_new_name_in_taskdef=yes" || rl "s12_new_name_in_taskdef=no"
HARD=yes gate 12 "the deletion" \
  's11_run_conclusion=success' "s11_run_head=$DEPLOY" \
  's12_service_read_exit=0' 's12_deployments=1' 's12_deployment_status=PRIMARY' \
  's12_rollout=COMPLETED' 's12_taskdef_read_exit=0' \
  's12_former_name_in_taskdef=no' 's12_new_name_in_taskdef=yes'

# param_present: whether describe-parameters lists the former parameter.
param_present() {
  aws ssm describe-parameters --parameter-filters "Key=Name,Values=$FORMER" \
    > "$L/s12-describe.json" 2> "$L/s12-describe.err" || return 2
  [ "$(jq '.Parameters | length' "$L/s12-describe.json" 2> /dev/null)" = 1 ]
}
param_present
S=$?
rl "s12_describe_exit=$((S == 2 ? 1 : 0))"
[ "$S" -eq 2 ] && errline s12_describe_line "$L/s12-describe.err"
if [ "$S" -eq 1 ]; then
  rl "s12_already=yes"
  echo "  The former parameter is already absent; nothing is deleted."
  set -- 's12_already=yes'
else
  confirm 12 "Step 12 DELETES the parameter $FORMER." \
    "An image from before this phase could not start without this parameter" \
    "and without the legacy keys: its task definition names it, and its code" \
    "reads the legacy anon key. A rollback to such an image needs both back."
  aws ssm delete-parameter --name "$FORMER" > "$L/s12-delete.out" 2>&1
  S=$?
  rl "s12_delete_exit=$S"
  [ "$S" -ne 0 ] && errline s12_delete_line "$L/s12-delete.out"
  set -- 's12_confirmed=yes' 's12_delete_exit=0'
fi
param_present
S=$?
case $S in
  0) rl "s12_former_param_present=yes" ;;
  1) rl "s12_former_param_present=no" ;;
  *) rl "s12_former_param_present=unread"
     errline s12_describe_after_line "$L/s12-describe.err" ;;
esac
gate 12 "Step 13 (the rollback, printed)" "$@" 's12_former_param_present=no'

fi

# ---- Step 13: the rollback, printed -----------------------------------------

CUR=13
say "Step 13: the rollback, printed and not run"
echo "To enable the legacy keys again, legacy_api_keys_enabled goes to true"
echo "in infra/envs/staging/supabase/terraform.tfvars, and a plan that holds"
echo "that one change is applied, by this same route. The --rollback mode of"
echo "this script does it with the override on the command line; commit the"
echo "line's revert afterwards, so the tree says what was applied."
echo "A return to an image from before this phase also needs the former"
echo "parameter $FORMER created again"
echo "(SecureString, alias/aws/ssm) with the legacy anon key, as the AWS root's"
echo "runbook creates its parameters."
print_rollback
ARMED=no
rl "s13_rollback_printed=yes"

say "The sitting is complete"
CUR=14
DONE=yes
exit 0
