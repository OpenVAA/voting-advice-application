#!/usr/bin/env bash
# The restore drill of phase 190.1.1, as one sitting script (restore-drill).
# Its set-up half makes a new throwaway project in the staging organisation,
# deploys the repository to it in the order of the Supabase runbook's Steps
# 14 to 23 (infra/envs/staging/supabase/README.md) through the scratch root
# (infra/envs/scratch/supabase), loads the smoke dataset with its portraits
# and records the time the data was ready, so that the project's daily
# backups hold real data before the drill restores one. Its drill half reads
# a completed backup taken after that time, restores it in place and to a
# new project, and deletes both projects.
#
# No step can reach the persistent staging project: every step that takes a
# ref compares it with project_ref of infra/envs/staging/supabase/
# terraform.tfvars and stops on equality, and projects are created only in
# the organisation that file names, in eu-north-1.
#
# Run it at the repository root, or from any directory:
#   bash <path to this file> --attempt ID [--from STEP] [--project-ref REF]
#     [--tree-commit SHA] [--secrets-file F]
#
# After each step the script checks the named lines against what the step
# must print and goes on by itself when all match; a gate whose lines differ
# stops the sitting. No gate asks, and nothing is retried.
#
# Steps:
#   0   the tools: terraform 1.17, aws, psql 16 or later, Node 24, jq, curl,
#       openssl, shasum, git, gh, docker answering, script, caffeinate, and
#       the repository's Supabase CLI 3; GODEBUG=asyncpreemptoff=1 is
#       exported before the first Terraform command. Reads only.
#   1   the target: the staging organisation and the staging ref (the
#       guard's reference) from the staging Supabase root's tfvars; a
#       --project-ref is refused here, before any request, when it is not
#       20 lower-case letters or equals the staging ref. The drill
#       directory ~/.config/openvaa/restore-drill is created mode 700 or read
#       back; a fresh run needs no drill file and no scratch state in it, a
#       resume needs the drill file, mode 600. A detached worktree of
#       --tree-commit (HEAD at the start by default) is added under the
#       temporary directory: Terraform, the migrations, the functions, the
#       bootstrap and the probe run from it, because the working tree is
#       shared. Reads only.
#   2   the secrets: the access token; on a resume, the drill file's
#       values (the throwaway's ref and database password). Reads only.
#   3   the connection: the AWS session, whose account must be the staging
#       AWS root's, and the SMTP user and password from the dns-mail root's
#       outputs (the scratch root sets smtp); GET /v1/organizations listing
#       the organisation. Reads only.
#   C1  WRITES, only after y: a project named openvaa-scratch-drill-<yyyymmdd>
#       in that organisation and eu-north-1, with a database password of 40
#       letters and digits made into the drill file first, created with
#       POST /v1/projects from a header file and a body built by jq; then
#       GET /v1/projects/{ref} read until ACTIVE_HEALTHY, at most 20 minutes,
#       and c1_create_s= recorded. A refused create (any status but 201)
#       stops with answer_needs=project-create-by-hand: the operator creates
#       the project in the dashboard with the drill file's password and
#       resumes with --from C1 --project-ref REF, and C1 then only reads that
#       project back. A name already taken in the organisation stops before
#       the create.
#   C2  WRITES, only after y: the scratch root on the throwaway. The ref,
#       organisation, name and region written into the worktree's and the
#       main tree's infra/envs/scratch/supabase/terraform.tfvars; terraform
#       init with -backend-config=path=<drill directory>/scratch.tfstate and
#       the lock file read-only; a saved plan gated to one import of
#       module.supabase.supabase_project.this, by the throwaway's ref, plus
#       creations only (no update, delete or replace), every address
#       recorded; the apply of that plan; a fresh plan that must exit 0.
#   C3  WRITES, only after y: the linked work directory
#       tmp/supabase-linked/<ref> as Step 14 builds it (its links point into
#       the worktree), the session pooler connection as Step 15 builds it
#       (the host from the Management API's pooler config, verify-full
#       against the committed Supabase root), and infra/scripts/
#       push-migrations.sh. Unattended, the ref the push asks for on its
#       terminal is typed into a pseudo-terminal by this script once the
#       question appears. The history is then read equal to the manifest's
#       list.
#   C4  WRITES, only after y: the functions deployed from the linked
#       directory and read back ACTIVE, each with verify_jwt as config.toml
#       says (true where it has no table).
#   C5  WRITES, only after y: infra/scripts/bootstrap.sql, twice, with the
#       throwaway's storage URL and its secret key (api-keys?reveal=true,
#       kept in the process), behind_cloudflare true and open for voters;
#       both runs must leave the rows 1,1,1,2,1; then the seed check.
#   C6  WRITES, only after y: the smoke dataset, with SUPABASE_URL (read back
#       from the storage_config row C5 wrote) and SUPABASE_SECRET_KEY in the
#       seed's environment, so it never lands on the local stack: an unset or
#       foreign URL stops before the seed. Timed as c6_seed_s=; then the
#       anonymous nominations read, whose total must be above 1000, and the
#       count of objects in public-assets. c6_data_ready_utc= is the time the
#       dataset and its objects were complete.
#   C7  the conformance probe with --root at the worktree's scratch root,
#       c7_probe_exit=, and c7_data_ready_utc=. Reads only.
#   R0  (added by plan 19) reads: a COMPLETED backup taken after the data was
#       ready.
#   R1  (added by plan 19) reads: the baseline.
#   R2  (added by plan 19) WRITES only after y: one smoke candidate deleted,
#       one object uploaded after the backup.
#   R3  (added by plan 19) WRITES the poller only: the stop for the
#       dashboard restores.
#   R4  (added by plan 19) reads: the in-place restore read back.
#   N1  (added by plan 19) reads: the restored project's ref and its wait.
#   N2  (added by plan 19) reads: what the copy holds before any repair.
#   N3  (added by plan 19) WRITES only after y: the scratch root moved to the
#       new project.
#   N4  (added by plan 19) WRITES only after y: the functions.
#   N5  (added by plan 19) WRITES only after y: the bootstrap.
#   N6  (added by plan 19) WRITES only after y: the buckets and objects.
#   N7  (added by plan 19) reads: the frontend pointed at the new project.
#   N8  (added by plan 19) reads: the probe against the new project.
#   Z   (added by plan 19) WRITES only after y, irreversible: both projects
#       deleted.
#
# The drill file, ~/.config/openvaa/restore-drill/drill.env (mode 600, in a
# mode-700 directory), holds the throwaway's ref, name, organisation, region,
# database password, pooler host and times, as NAME=value lines. Only this
# script writes and reads it; nothing of it is printed. The scratch root's
# local state is scratch.tfstate beside it. Both are kept between sittings
# and removed by the drill's last step.
#
# --from STEP (C1 to C7) resumes a stopped sitting at STEP. Steps 0 to 3 run
# again, and the throwaway's values come from the drill file. A resume never
# runs a writing step below STEP. --project-ref REF goes with --from C1 only:
# it names the project the operator created by hand.
#
# --secrets-file F runs the sitting unattended: the access token comes from F
# (SUPABASE_ACCESS_TOKEN=value, mode 600 or 400, never inside the tree unless
# Git ignores it, read only through secret_from_file), and every write
# confirmation is answered y.
#
# Secrets live only in this script's process and the drill file, and reach a
# command only through its environment, standard input or a mode-600 file in
# a umask 077 temporary directory; none is printed or put on a command line.
# A saved plan holds sensitive values and lives only in that directory. The
# clean-up runs on every exit, an interrupt too: the worktree and the
# temporary directory are removed, and the reply is printed, copied to the
# clipboard, and saved to tmp/190.1.1/restore-drill-reply-<attempt>-<UTC
# time>.txt (Git ignores tmp/).
#
# SITTING_TTY, SITTING_ROOT and SITTING_SUPABASE_BIN replace the terminal,
# the repository root and the Supabase CLI for the self-test; an operator
# sets none of them.

usage() {
  echo "usage: bash $0 --attempt ID [--from STEP] [--project-ref REF]" >&2
  echo "         [--tree-commit SHA] [--secrets-file F]" >&2
  exit 2
}

ATTEMPT=
FROM=1
GIVEN_REF=
TREE=
SECRETS_FILE=
while [ $# -gt 0 ]; do
  [ $# -ge 2 ] || usage
  case $1 in
    --attempt) ATTEMPT=$2 ;;
    --from) FROM=$2 ;;
    --project-ref) GIVEN_REF=$2 ;;
    --tree-commit) TREE=$2 ;;
    --secrets-file) SECRETS_FILE=$2 ;;
    *) usage ;;
  esac
  shift 2
done
case $ATTEMPT in '' | *[!A-Za-z0-9.]*) usage ;; esac
case $FROM in
  1 | C[1-7]) ;;
  *) echo "--from takes a step from C1 to C7" >&2; exit 2 ;;
esac
if [ -n "$GIVEN_REF" ] && [ "$FROM" != C1 ]; then
  echo "--project-ref goes with --from C1 only" >&2
  exit 2
fi
case $TREE in '' | *[!0-9a-f]*) [ -z "$TREE" ] || usage ;; esac

# ord STEP: the step's place in the sitting; want STEP: whether it runs.
ord() {
  case $1 in
    1) echo 1 ;;
    C?) echo $((3 + ${1#C})) ;;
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

STAGING_VARS=infra/envs/staging/supabase/terraform.tfvars
AWS_VARS=infra/envs/staging/aws/terraform.tfvars
SCRATCH=infra/envs/scratch/supabase
DNS_MAIL=infra/envs/staging/dns-mail
CA=infra/certs/supabase-root-2021-ca.crt
PROJECT_ADDR=module.supabase.supabase_project.this
MGMT=https://api.supabase.com/v1
DRILL_REGION=eu-north-1
D=$HOME/.config/openvaa/restore-drill
DRILL=$D/drill.env
TFSTATE=$D/scratch.tfstate
REPLY_DIR=$ROOT/tmp/190.1.1
REPLY_BASE=restore-drill-reply
REF_RE='^[a-z]{20}$'
SB_CLI=${SITTING_SUPABASE_BIN:-$ROOT/node_modules/.bin/supabase}

# Only the values this script sets reach Terraform, psql, the CLI, the seed
# and the probe.
for v in $(compgen -e); do
  case $v in
    SUPABASE_* | TF_VAR_* | TF_CLI_ARGS* | BOOTSTRAP_* | PG* | DEV_SEED_*) unset "$v" ;;
  esac
done
unset PUBLIC_PROJECT_ID PUBLIC_SUPABASE_URL

L=$(mktemp -d "${TMPDIR:-/tmp}/openvaa-sitting.XXXXXX") || exit 2
: > "$L/reply.txt"
: > "$L/empty.pgpass"
WT=$L/tree
WT_ADDED=no
CUR=0
STOPPED=
DONE=
NEEDS=
TOKEN=
DB_PASS=
SMTP_USER=
SMTP_PASS=
SEC_KEY=
PUB_KEY=
REF=
STAGING_REF=
ORG=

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
  x=$(scrub "$2" 2> /dev/null | grep -m 1 -E '^(│ )?Error ')
  [ -n "$x" ] || x=$(scrub "$2" 2> /dev/null \
    | grep -m 1 -i -E 'error|fail|denied|not found|refus|fatal|gone|removed')
  [ -n "$x" ] || x=$(scrub "$2" 2> /dev/null | tail -n 1)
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

# guard PREFIX VALUE: the staging-ref guard. VALUE must be a ref of 20
# lower-case letters and must not be the persistent staging project's; on
# either failure the sitting stops at once.
guard() {
  local p=$1 r=$2
  if [ -z "$STAGING_REF" ] || ! printf '%s' "$STAGING_REF" | grep -Eq "$REF_RE"; then
    rl "${p}_staging_guard=no-reference"
  elif ! printf '%s' "$r" | grep -Eq "$REF_RE"; then
    rl "${p}_staging_guard=malformed"
  elif [ "$r" = "$STAGING_REF" ]; then
    rl "${p}_staging_guard=refused"
  else
    rl "${p}_staging_guard=ok"
    return 0
  fi
  printf '\033[1;31m%s\033[0m\n' "The ref is not a throwaway's; nothing is sent."
  STOPPED=$CUR
  exit 1
}

# drill_get NAME: the value of NAME= in the drill file, or nothing.
drill_get() {
  local line
  [ -f "$DRILL" ] || return 0
  while IFS= read -r line || [ -n "$line" ]; do
    case $line in "$1="*) printf '%s' "${line#*=}"; return 0 ;; esac
  done < "$DRILL"
}

# drill_set NAME VALUE: NAME=VALUE in the drill file, which stays mode 600.
drill_set() {
  local tmp=$D/.drill.env.new
  case $2 in *$'\n'*) return 1 ;; esac
  { [ -f "$DRILL" ] && grep -v "^$1=" "$DRILL"; printf '%s=%s\n' "$1" "$2"; } \
    > "$tmp" && chmod 600 "$tmp" && mv "$tmp" "$DRILL"
}

file_mode() {
  stat -f %Lp "$1" 2> /dev/null || stat -c %a "$1" 2> /dev/null
}

tfvar() {
  sed -n "s/^$1 *= *\"\([^\"]*\)\".*/\1/p" "$2" | head -n 1
}

# set_tfvars FILE: the throwaway's ref, organisation, name and region
# written into the four value lines of a scratch tfvars file; nothing else
# of it changes.
set_tfvars() {
  local f=$1 tmp=$1.drill-new
  sed -E \
    -e "s/^(project_ref *= *\")[^\"]*(\".*)$/\1$REF\2/" \
    -e "s/^(organization_id *= *\")[^\"]*(\".*)$/\1$ORG\2/" \
    -e "s/^(project_name *= *\")[^\"]*(\".*)$/\1$DRILL_NAME\2/" \
    -e "s/^(region *= *\")[^\"]*(\".*)$/\1$DRILL_REGION\2/" \
    "$f" > "$tmp" && chmod 644 "$tmp" && mv "$tmp" "$f"
}

# tfvars_hold FILE: whether the file names the throwaway in all four lines.
tfvars_hold() {
  [ "$(tfvar project_ref "$1")" = "$REF" ] \
    && [ "$(tfvar organization_id "$1")" = "$ORG" ] \
    && [ "$(tfvar project_name "$1")" = "$DRILL_NAME" ] \
    && [ "$(tfvar region "$1")" = "$DRILL_REGION" ]
}

is_sha() {
  printf '%s' "$1" | grep -Eq '^[0-9a-f]{40}$'
}

yn() { "$@" && echo yes || echo no; }

utc_now() { date -u +%Y-%m-%dT%H:%M:%SZ; }

# mgmt PREFIX METHOD PATH OUT [BODYFILE]: one Management API call with the
# token's header file; prints the status and keeps curl's error output in
# $L/PREFIX.err.
mgmt() {
  local code
  if [ -n "${5:-}" ]; then
    code=$(curl -sS -o "$4" --max-time 60 -w '%{http_code}' -X "$2" \
      -H @"$L/mgmt.h" -H 'Content-Type: application/json' \
      --data-binary @"$5" "$MGMT/$3" 2> "$L/$1.err")
  else
    code=$(curl -sS -o "$4" --max-time 60 -w '%{http_code}' -X "$2" \
      -H @"$L/mgmt.h" "$MGMT/$3" 2> "$L/$1.err")
  fi
  printf '%s' "${code:-000}"
}

# project_read PREFIX: GET /v1/projects/{ref}; PROJECT_STATUS, and on the
# first call the project's name, region and organisation as reply lines.
project_read() {
  local code
  code=$(mgmt "$1-get" GET "projects/$REF" "$L/$1-project.json")
  PROJECT_CODE=$code
  PROJECT_STATUS=$(jq -r '.status // "none"' "$L/$1-project.json" 2> /dev/null)
  [ -n "$PROJECT_STATUS" ] || PROJECT_STATUS=none
}

finish() {
  trap - EXIT INT TERM
  exec 1>&4 2>&5
  [ -z "$STOPPED" ] && [ "$DONE" != yes ] && STOPPED=$CUR
  local body gone=no stamp reply n=1
  [ -n "$NEEDS" ] && rl "needs=$NEEDS"
  if [ "$WT_ADDED" = yes ]; then
    git -C "$ROOT" worktree remove --force "$WT" > /dev/null 2>&1
    git -C "$ROOT" worktree prune > /dev/null 2>&1
    test -e "$WT" && rl "worktree_removed=no" || rl "worktree_removed=yes"
  fi
  unset TOKEN DB_PASS SMTP_USER SMTP_PASS SEC_KEY PUB_KEY PGPASSWORD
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
  if [ "$NEEDS" = project-create-by-hand ]; then
    echo
    echo "The project could not be created through the Management API. Create"
    echo "it in the dashboard: organisation $ORG, name $DRILL_NAME, region"
    echo "$DRILL_REGION, and as its database password the DRILL_DB_PASSWORD line"
    echo "of $DRILL (copy it from there; it is printed nowhere). When the"
    echo "dashboard shows the project, resume with"
    echo "  --from C1 --project-ref <the new project's ref>"
    echo "and C1 reads that project back instead of creating one."
  fi
  if [ -n "$STOPPED" ]; then
    echo "The sitting stopped at step $STOPPED."
  else
    echo "The sitting finished."
  fi
}
trap finish EXIT
trap 'exec 1>&4 2>&5; echo; echo "Interrupted."; exit 130' INT TERM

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
for t in aws jq curl openssl shasum git gh script caffeinate; do
  command -v "$t" > /dev/null && rl "s0_$t=yes" || rl "s0_$t=no"
done
docker info > /dev/null 2>&1 && rl "s0_docker=yes" || rl "s0_docker=no"
CLI_MAJOR=$("$SB_CLI" --version 2> /dev/null | grep -m 1 -E '^[0-9]+[.]' | cut -d. -f1)
rl "s0_supabase_cli=${CLI_MAJOR:-none}"
printf '%s' "$ATTEMPT" | grep -Eq '^[0-9]{8}T[0-9]{6}Z[.][0-9a-f]{4,40}$' \
  && rl "s0_attempt_shape=ok" || rl "s0_attempt_shape=bad"
rl "s0_unattended=$UNATTENDED"
gate 0 "Step 1 (the target)" \
  's0_terraform=v1.17.*' 's0_godebug=asyncpreemptoff=1' \
  's0_psql_major=1[6-9]|[2-9][0-9]' 's0_node=v24' 's0_aws=yes' 's0_jq=yes' \
  's0_curl=yes' 's0_openssl=yes' 's0_shasum=yes' 's0_git=yes' 's0_gh=yes' \
  's0_script=yes' 's0_caffeinate=yes' 's0_docker=yes' 's0_supabase_cli=3' \
  's0_attempt_shape=ok'

# ---- Step 1: the target -----------------------------------------------------

step 1 "the target, the guard's reference, the drill directory and the worktree"
STAGING_REF=$(tfvar project_ref "$STAGING_VARS")
ORG=$(tfvar organization_id "$STAGING_VARS")
printf '%s' "$STAGING_REF" | grep -Eq "$REF_RE" && rl "s1_staging_ref=$STAGING_REF" \
  || rl "s1_staging_ref=unread"
test -n "$ORG" && rl "s1_organization=$ORG" || rl "s1_organization=unread"
if [ -n "$GIVEN_REF" ]; then
  guard s1_project_ref "$GIVEN_REF"
  rl "s1_project_ref=$GIVEN_REF"
fi
ACCOUNT_WANT=$(tfvar aws_account_id "$AWS_VARS")
AWS_REGION_WANT=$(tfvar aws_region "$AWS_VARS")
test -n "$ACCOUNT_WANT" && rl "s1_account_read=yes" || rl "s1_account_read=no"
rl "s1_aws_region=${AWS_REGION_WANT:-none}"
PID=$(tfvar public_project_id "$SCRATCH/terraform.tfvars")
rl "s1_project_id=${PID:-none}"

[ -d "$D" ] || mkdir -p "$D"
chmod 700 "$D" 2> /dev/null
rl "s1_drill_dir_mode=$(file_mode "$D")"
if [ -f "$DRILL" ]; then
  rl "s1_drill_file=present"
  rl "s1_drill_file_mode=$(file_mode "$DRILL")"
else
  rl "s1_drill_file=absent"
fi
test -e "$TFSTATE" && rl "s1_scratch_state=present" || rl "s1_scratch_state=absent"

[ -n "$TREE" ] || TREE=$(git -C "$ROOT" rev-parse HEAD 2> /dev/null)
if is_sha "$TREE" && git -C "$ROOT" cat-file -e "$TREE^{commit}" 2> /dev/null; then
  rl "s1_tree_commit=$TREE"
  git -C "$ROOT" worktree add --detach "$WT" "$TREE" > "$L/s1-wt.log" 2>&1
  S=$?
  rl "s1_worktree_exit=$S"
  if [ "$S" -eq 0 ]; then
    WT_ADDED=yes
    ln -s "$ROOT/node_modules" "$WT/node_modules"
  else
    errline s1_worktree_line "$L/s1-wt.log"
  fi
else
  rl "s1_tree_commit=none"
fi
if [ "$FRESH" = yes ]; then
  set -- 's1_drill_file=absent' 's1_scratch_state=absent'
else
  set -- 's1_drill_file=present' 's1_drill_file_mode=600'
fi
gate 1 "Step 2 (the secrets)" \
  's1_staging_ref=!unread' 's1_organization=!unread' 's1_account_read=yes' \
  's1_project_id=00000000-0000-0000-0000-000000000001' \
  's1_drill_dir_mode=700' 's1_tree_commit=[0-9a-f]*' 's1_worktree_exit=0' "$@"

# ---- Step 2: the secrets ----------------------------------------------------

step 2 "the access token and the drill file's values"
if [ "$UNATTENDED" = yes ]; then
  TOKEN=$(secret_from_file SUPABASE_ACCESS_TOKEN)
else
  echo "Paste the access token from your password manager; nothing is echoed."
  printf 'access token: '
  read -rs TOKEN <&3 || TOKEN=
  echo
fi
case $TOKEN in sbp_?*) rl "s2_token_shape=ok" ;; *) rl "s2_token_shape=bad" ;; esac
printf 'Authorization: Bearer %s\n' "$TOKEN" > "$L/mgmt.h"
DRILL_NAME=$(drill_get DRILL_NAME)
if [ "$FRESH" = no ]; then
  DB_PASS=$(drill_get DRILL_DB_PASSWORD)
  REF=$(drill_get DRILL_REF)
  [ "$(printf '%s' "$DB_PASS" | wc -c | tr -d ' ')" = 40 ] \
    && rl "s2_drill_values=read" || rl "s2_drill_values=unread"
  if [ -n "$GIVEN_REF" ] && [ -n "$REF" ] && [ "$GIVEN_REF" != "$REF" ]; then
    rl "s2_drill_ref=differs-from-project-ref"
  elif [ -n "$GIVEN_REF" ]; then
    REF=$GIVEN_REF
    rl "s2_drill_ref=given"
  elif [ -n "$REF" ]; then
    rl "s2_drill_ref=read"
  else
    rl "s2_drill_ref=none"
  fi
  if [ -n "$REF" ]; then
    guard s2_drill_ref "$REF"
  fi
  set -- 's2_drill_values=read'
  if [ "$FROM" = C1 ]; then
    set -- "$@" 's2_drill_ref=given|read|none'
  else
    set -- "$@" 's2_drill_ref=read'
  fi
  if [ -n "$REF" ] && [ -n "$DRILL_NAME" ] && [ "$FROM" != C1 ]; then
    set_tfvars "$WT/$SCRATCH/terraform.tfvars"
    rl "s2_worktree_tfvars_hold=$(yn tfvars_hold "$WT/$SCRATCH/terraform.tfvars")"
    set -- "$@" 's2_worktree_tfvars_hold=yes'
  fi
else
  set --
fi
gate 2 "Step 3 (the connection)" 's2_token_shape=ok' "$@"

# ---- Step 3: the connection -------------------------------------------------

step 3 "the AWS session, the SMTP outputs and the organisation"
unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
export AWS_PAGER="" AWS_PROFILE=openvaa-admin AWS_REGION=${AWS_REGION_WANT:-eu-north-1}
ACCOUNT=$(aws sts get-caller-identity --query Account --output text \
  2> "$L/s3-account.err")
S=$?
rl "s3_account_read_exit=$S"
[ "$S" -ne 0 ] && errline s3_account_line "$L/s3-account.err"
test -n "$ACCOUNT" && test "$ACCOUNT" = "$ACCOUNT_WANT" \
  && rl "s3_account_ok=yes" || rl "s3_account_ok=no"
ACCOUNT=
terraform -chdir="$WT/$DNS_MAIL" init -input=false -no-color -lockfile=readonly \
  > "$L/s3-dns-init.log" 2>&1
S=$?
rl "s3_dns_mail_init_exit=$S"
[ "$S" -ne 0 ] && errline s3_dns_mail_init_line "$L/s3-dns-init.log"
SMTP_USER=$(terraform -chdir="$WT/$DNS_MAIL" output -raw smtp_username 2> "$L/s3-smtp.err")
S1=$?
SMTP_PASS=$(terraform -chdir="$WT/$DNS_MAIL" output -raw smtp_password 2>> "$L/s3-smtp.err")
S2=$?
rl "s3_smtp_output_exit=$((S1 + S2))"
[ $((S1 + S2)) -ne 0 ] && errline s3_smtp_output_line "$L/s3-smtp.err"
test -n "$SMTP_USER" && test -n "$SMTP_PASS" && rl "s3_smtp_read=yes" \
  || rl "s3_smtp_read=no"
CODE=$(mgmt s3-orgs GET organizations "$L/s3-orgs.json")
rl "s3_organizations_status=$CODE"
[ "$CODE" = 200 ] || errline s3_organizations_line "$L/s3-orgs.err"
jq -e --arg o "$ORG" 'any(.[]?; .slug == $o or .id == $o)' "$L/s3-orgs.json" \
  > /dev/null 2>&1 && rl "s3_organization_listed=yes" \
  || rl "s3_organization_listed=no"
rm -f "$L/s3-orgs.json"
gate 3 "Step C1 (the project)" \
  's3_account_read_exit=0' 's3_account_ok=yes' 's3_dns_mail_init_exit=0' \
  's3_smtp_output_exit=0' 's3_smtp_read=yes' 's3_organizations_status=200' \
  's3_organization_listed=yes'

# ---- Step C1: the throwaway project -----------------------------------------

if want C1; then
  step C1 "the throwaway project, created or read back"
  CREATE_T0=
  set --
  if [ -n "$REF" ]; then
    guard c1 "$REF"
    rl "c1_mode=read-back"
    CREATE_T0=$SECONDS
  else
    rl "c1_mode=create"
    DRILL_NAME=openvaa-scratch-drill-$(date -u +%Y%m%d)
    rl "c1_name=$DRILL_NAME"
    CODE=$(mgmt c1-list GET projects "$L/c1-list.json")
    rl "c1_list_status=$CODE"
    [ "$CODE" = 200 ] || errline c1_list_line "$L/c1-list.err"
    jq -e --arg n "$DRILL_NAME" 'any(.[]?; .name == $n)' "$L/c1-list.json" \
      > /dev/null 2>&1 && rl "c1_name_taken=yes" || rl "c1_name_taken=no"
    rm -f "$L/c1-list.json"
    gate C1 "the create" 'c1_list_status=200' 'c1_name_taken=no'
    DB_PASS=$(drill_get DRILL_DB_PASSWORD)
    if [ -z "$DB_PASS" ]; then
      DB_PASS=$(openssl rand -base64 96 2> /dev/null | tr -dc 'A-Za-z0-9' | cut -c 1-40)
    fi
    drill_set DRILL_DB_PASSWORD "$DB_PASS"
    drill_set DRILL_NAME "$DRILL_NAME"
    drill_set DRILL_ORG "$ORG"
    drill_set DRILL_REGION "$DRILL_REGION"
    [ "$(drill_get DRILL_DB_PASSWORD | wc -c | tr -d ' ')" = 40 ] \
      && rl "c1_password_in_drill_file=yes" || rl "c1_password_in_drill_file=no"
    rl "c1_drill_file_mode=$(file_mode "$DRILL")"
    gate C1 "the create" 'c1_password_in_drill_file=yes' 'c1_drill_file_mode=600'
    confirm C1 "Step C1 CREATES the project $DRILL_NAME in the organisation $ORG," \
      "region $DRILL_REGION (POST /v1/projects). It costs one project of the" \
      "Pro organisation until the drill deletes it."
    PASS_VALUE=$DB_PASS jq -n --arg n "$DRILL_NAME" --arg o "$ORG" \
      --arg r "$DRILL_REGION" \
      '{name: $n, organization_slug: $o, region: $r, db_pass: env.PASS_VALUE}' \
      > "$L/c1-body.json"
    CREATE_T0=$SECONDS
    CODE=$(mgmt c1-create POST projects "$L/c1-create.json" "$L/c1-body.json")
    rm -f "$L/c1-body.json"
    rl "c1_create_status=$CODE"
    if [ "$CODE" = 201 ]; then
      REF=$(jq -r '.ref // .id // ""' "$L/c1-create.json" 2> /dev/null)
      rm -f "$L/c1-create.json"
      guard c1 "$REF"
      drill_set DRILL_REF "$REF"
      drill_set DRILL_CREATED_UTC "$(utc_now)"
      rl "c1_ref=$REF"
    else
      if [ -s "$L/c1-create.err" ]; then
        errline c1_create_line "$L/c1-create.err"
      else
        errline c1_create_line "$L/c1-create.json"
      fi
      rm -f "$L/c1-create.json"
      NEEDS=project-create-by-hand
      STOPPED=C1
      exit 1
    fi
    set -- 'c1_confirmed=yes' 'c1_create_status=201'
  fi
  TRIES=0
  while :; do
    TRIES=$((TRIES + 1))
    project_read c1
    [ "$PROJECT_STATUS" = ACTIVE_HEALTHY ] && break
    [ "$TRIES" -ge 80 ] && break
    sleep 15
  done
  rl "c1_read_status=$PROJECT_CODE"
  rl "c1_project_status=$PROJECT_STATUS"
  rl "c1_reads=$TRIES"
  rl "c1_create_s=$((SECONDS - CREATE_T0))"
  rl "c1_region=$(jq -r '.region // "none"' "$L/c1-project.json" 2> /dev/null)"
  jq -e --arg o "$ORG" '.organization_slug == $o or .organization_id == $o' \
    "$L/c1-project.json" > /dev/null 2>&1 && rl "c1_organization_ok=yes" \
    || rl "c1_organization_ok=no"
  READ_NAME=$(jq -r '.name // ""' "$L/c1-project.json" 2> /dev/null)
  rm -f "$L/c1-project.json"
  case $READ_NAME in
    openvaa-scratch-drill-[0-9]*) rl "c1_project_name=$READ_NAME" ;;
    *) rl "c1_project_name=unexpected" ;;
  esac
  if [ "$(value_of c1_project_name)" != unexpected ]; then
    DRILL_NAME=$READ_NAME
    drill_set DRILL_NAME "$DRILL_NAME"
    drill_set DRILL_REF "$REF"
    drill_set DRILL_ORG "$ORG"
    drill_set DRILL_REGION "$DRILL_REGION"
    set_tfvars "$WT/$SCRATCH/terraform.tfvars"
  fi
  rl "c1_drill_file_mode=$(file_mode "$DRILL")"
  gate C1 "Step C2 (the scratch root)" "$@" \
    'c1_staging_guard=ok' 'c1_read_status=200' 'c1_project_status=ACTIVE_HEALTHY' \
    "c1_region=$DRILL_REGION" 'c1_organization_ok=yes' 'c1_project_name=!unexpected' \
    'c1_drill_file_mode=600'
fi

DONE=yes
