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
#
# --from N (1 to 7) resumes a stopped sitting at step N. Steps 0 to 4
# (tools, target, secrets, connection, the read-only prechecks) always run,
# and steps 5 and 6 (read-only plans) run again for step 7, which applies
# the plan step 6 saves in this run; a resume never applies a plan of an
# earlier run.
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
# SITTING_TTY and SITTING_ROOT replace the terminal and the repository root
# for the self-test; an operator sets neither.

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
case $FROM in [1-7]) ;; *) echo "--from takes a step from 1 to 7" >&2; exit 2 ;; esac

# want K: whether step K runs on this invocation.
want() {
  case $1 in
    [0-4]) return 0 ;;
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

TTY=${SITTING_TTY:-/dev/tty}
exec 3< "$TTY" || { echo "cannot read the terminal $TTY" >&2; exit 2; }

T=infra/envs/staging/supabase
MODULE=infra/modules/supabase
DNS_MAIL=infra/envs/staging/dns-mail
SB_VARS=$T/terraform.tfvars
AWS_VARS=infra/envs/staging/aws/terraform.tfvars
TASK_ENV=infra/modules/frontend-service/task-environment.json
CA=infra/certs/supabase-root-2021-ca.crt
PROJECT_ADDR=module.supabase.supabase_project.this
REPLY_DIR=$ROOT/tmp/189.1.2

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
TOKEN=
DB_PASS=
PUB_KEY=
SEC_KEY=
LEGACY_KEY=
SMTP_USER=
SMTP_PASS=
IDP_JWKS=
CALLBACK_VALUE=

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
  if [ "${HARD:-no}" = yes ]; then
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

finish() {
  trap - EXIT INT TERM
  [ -z "$STOPPED" ] && [ "$DONE" != yes ] && STOPPED=$CUR
  local body gone=no stamp reply n=1
  unset TOKEN DB_PASS PUB_KEY SEC_KEY LEGACY_KEY PGPASSWORD SMTP_USER \
    SMTP_PASS IDP_JWKS CALLBACK_VALUE
  body=$(test -s "$L/reply.txt" && sed 's/^/answer_/' "$L/reply.txt")
  test -n "$L" && rm -rf "$L" && gone=yes
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  (umask 077; mkdir -p "$REPLY_DIR")
  reply=$REPLY_DIR/disable-legacy-reply-$ATTEMPT-$stamp.txt
  while [ -e "$reply" ]; do
    n=$((n + 1))
    reply=$REPLY_DIR/disable-legacy-reply-$ATTEMPT-$stamp-$n.txt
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
  local code s
  local q="select=id&project_id=eq.$PID&limit=1"
  code=$(curl -sS -o "$L/$1.json" --max-time 20 -w '%{http_code}' \
    -H @"$2" -H 'Prefer: count=exact' \
    "https://$REF.supabase.co/rest/v1/nominations?$q" 2> "$L/$1.err")
  s=$?
  [ "$s" -ne 0 ] && errline "$1_line" "$L/$1.err"
  rl "$1_status=${code:-000}"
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
[ "$FROM" -gt 1 ] && rl "s0_resumed_from=$FROM"
TF_VERSION=$(terraform version 2> /dev/null | head -n 1 | sed -n 's/^Terraform //p')
rl "s0_terraform=${TF_VERSION:-none}"
rl "s0_godebug=$GODEBUG"
PSQL_MAJOR=$(psql --version 2> /dev/null | sed -E 's/[^0-9]*([0-9]+).*/\1/')
rl "s0_psql_major=${PSQL_MAJOR:-none}"
NODE_MAJOR=$(node --version 2> /dev/null | cut -d. -f1)
rl "s0_node=${NODE_MAJOR:-none}"
for t in aws jq curl shasum git; do
  command -v "$t" > /dev/null && rl "s0_$t=yes" || rl "s0_$t=no"
done
gh auth status > /dev/null 2>&1 && rl "s0_gh_signed_in=yes" \
  || rl "s0_gh_signed_in=no"
printf '%s' "$ATTEMPT" | grep -Eq '^[0-9]{8}T[0-9]{6}Z[.][0-9a-f]{4,40}$' \
  && rl "s0_attempt_shape=ok" || rl "s0_attempt_shape=bad"
is_sha "$DEPLOY" && rl "s0_deploy_commit_shape=ok" \
  || rl "s0_deploy_commit_shape=bad"
gate 0 "Step 1 (the target)" \
  's0_terraform=v1.16.*' 's0_godebug=asyncpreemptoff=1' \
  's0_psql_major=1[6-9]|[2-9][0-9]' 's0_node=v24' 's0_aws=yes' 's0_jq=yes' \
  's0_curl=yes' 's0_shasum=yes' 's0_git=yes' 's0_gh_signed_in=yes' \
  's0_attempt_shape=ok' 's0_deploy_commit_shape=ok'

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
HEAD_SHA=$(git -C "$ROOT" rev-parse HEAD 2> /dev/null)
is_sha "$HEAD_SHA" && rl "s1_head=$HEAD_SHA" || rl "s1_head=none"
gate 1 "Step 2 (typing the five secrets)" \
  's1_project_ref=cofbsatfrdysyphajsky' \
  's1_project_id=00000000-0000-0000-0000-000000000001' \
  's1_public_origin=https://staging.openvaa.org' 's1_region=eu-north-1' \
  's1_parameter_path=/openvaa/staging/frontend' 's1_account_read=yes' \
  's1_probe_present=yes' 's1_tfvars_false=yes' 's1_status_exit=0' \
  's1_tree_clean=yes' 's1_head=[0-9a-f]*'

# ---- Step 2: the secrets ----------------------------------------------------

CUR=2
say "Step 2: the secrets"
echo "Paste each value from your password manager; nothing is echoed."
echo "The keys are project $REF's (Project Settings, API Keys); the legacy"
echo "anon key is on the Legacy API Keys tab."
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
printf 'legacy anon key (a JWT, eyJ...): '
read -rs LEGACY_KEY <&3 || LEGACY_KEY=
echo
N=0
for x in "$TOKEN" "$DB_PASS" "$PUB_KEY" "$SEC_KEY" "$LEGACY_KEY"; do
  test -n "$x" && N=$((N + 1))
done
x=
rl "s2_secrets_read=$N"
W1=$(shape_word "$PUB_KEY")
W2=$(shape_word "$SEC_KEY")
W3=$(shape_word "$LEGACY_KEY")
[ "$W1" = publishable ] && rl "s2_publishable_shape=ok" \
  || rl "s2_publishable_shape=$W1"
[ "$W2" = secret ] && rl "s2_privileged_shape=ok" \
  || rl "s2_privileged_shape=$W2"
rl "s2_legacy_shape=$W3"
ROLE=none
[ "$W3" = jwt ] && ROLE=$(role_of "$LEGACY_KEY")
case $ROLE in '' | *[!a-z_]*) ROLE=none ;; esac
rl "s2_legacy_role=$ROLE"
if [ "$N" -ne 5 ] || [ "$W1" != publishable ] || [ "$W2" != secret ] \
  || [ "$ROLE" != anon ]; then
  unset TOKEN DB_PASS PUB_KEY SEC_KEY LEGACY_KEY
  echo "  A value is missing or a key has the wrong shape. Nothing was sent"
  echo "  anywhere; the sitting stops here."
  STOPPED=2
  exit 1
fi
gate 2 "Step 3 (the verified connection and the AWS session)" \
  's2_secrets_read=5' 's2_publishable_shape=ok' 's2_privileged_shape=ok' \
  's2_legacy_shape=jwt' 's2_legacy_role=anon'

# ---- Step 3: the connection and the AWS session -----------------------------

CUR=3
say "Step 3: the connection, the AWS session and the root's other inputs"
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
ACCOUNT=$(aws sts get-caller-identity --query Account \
  --output text 2> "$L/s3-account.err")
S=$?
rl "s3_account_read_exit=$S"
[ "$S" -ne 0 ] && errline s3_account_line "$L/s3-account.err"
test -n "$ACCOUNT" && test "$ACCOUNT" = "$ACCOUNT_WANT" \
  && rl "s3_account_ok=yes" || rl "s3_account_ok=no"
ACCOUNT=
set -- 's3_pooler_read_exit=0' 's3_pooler_host_read=yes' 's3_root_present=yes' \
  's3_conn_exit=0' 's3_account_read_exit=0' 's3_account_ok=yes'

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
gate 3 "Step 4 (the read-only prechecks)" "$@"

# ---- Step 4: the prechecks, read-only ---------------------------------------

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

# ---- Step 5: the plan with the switch unmanaged -----------------------------
if want 5; then

CUR=5
say "Step 5: terraform init, and the plan with the switch left unmanaged"
tf init -input=false -no-color -lockfile=readonly > "$L/s5-init.log" 2>&1
S=$?
rl "s5_init_exit=$S"
[ "$S" -ne 0 ] && errline s5_init_line "$L/s5-init.log"
if [ "$S" -eq 0 ]; then
  tf plan -input=false -no-color -lock-timeout=60s -detailed-exitcode \
    -var 'legacy_api_keys_enabled=null' -out="$L/unmanaged.tfplan" \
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
rm -f "$L/unmanaged.tfplan"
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

say "The sitting is complete"
CUR=8
DONE=yes
exit 0
