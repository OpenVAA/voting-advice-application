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
#   R0  reads: GET /v1/projects/{ref}/database/backups, every 15 minutes
#       for at most --backup-wait-h hours (30 by default; 0 reads once),
#       until it lists a COMPLETED backup taken after the drill file's
#       data-ready time. r0_backup_utc= is the latest such backup, r0_pitr=
#       the PITR state. None within the bound stops with
#       answer_needs=backup-not-yet, the time the next daily backup is
#       expected and the time of the next read.
#   R1  reads: the baseline. The anonymous nominations total, the objects in
#       public-assets, the smoke candidate owning a portrait with the highest
#       external id (r1_candidate= by id, its object by path), the migration
#       history against the manifest, the storage_config row (the
#       throwaway's address and secret key) and a scratch-root plan that
#       must exit 0. The baseline is kept in the drill file; a later run of
#       R1 reports it from there.
#   R2  WRITES, only after y: that candidate deleted with the secret key,
#       its object then read gone within 120 seconds (the cleanup trigger,
#       through pg_net), and one 1x1 PNG uploaded to public-assets as
#       drill/after-backup-<attempt>.png; r2_changed_utc=. A cleanup not
#       seen stops with the object's state. Each write is marked in the drill
#       file once made, and no later run makes it again.
#   R3  WRITES the poller only, after y: a detached, read-only availability
#       poller (an anonymous REST read of the throwaway with its publishable
#       key every 5 seconds, for at most 8 hours; its script, header file,
#       pid and log in the drill directory). Then the sitting stops with
#       answer_needs=dashboard-restores and prints the operator's two
#       dashboard steps: the backup of r0_backup_utc restored in place, then
#       to a new project named openvaa-scratch-drill-restored-<yyyymmdd>.
#   R4  reads, on the resume --from R4 --in-place-confirmed-utc T
#       --new-project-ref REF --new-project-confirmed-utc T: the poller
#       stopped and read (r4_downtime_s=, and r4_restore_s= from the confirm
#       to the first healthy read after the downtime), then what the restore
#       in place brought back: the history against the manifest, the
#       nominations total against R1's, the deleted row, its object, the
#       uploaded object, the storage_config row, a scratch-root plan and the
#       probe.
#   N1  reads: the restored project, its ref refused when it is staging's or
#       the throwaway's, read until ACTIVE_HEALTHY (at most 2 hours) and
#       named openvaa-scratch-drill-restored-*; n1_restore_s= from the
#       confirm to the first healthy read, n1_bound=exact when an earlier
#       read saw it not yet healthy, upper when the first read already did.
#   N2  reads: what the copy holds before any repair: the history, the
#       nominations total, the buckets, the objects in each, the functions,
#       its key names, where its storage_config row points
#       (n2_storage_config_points_at=source|new), and, for it and for the
#       throwaway, the names of the auth and API settings that differ from
#       what the scratch root declares (n2_new_settings_differ=,
#       n2_throwaway_settings_differ=).
#   N3  WRITES, only after y: the scratch root moved to the new project, in
#       the order of the operations page's § Restoring to a new project:
#       terraform state rm of the project and of the settings resource (the
#       provider would update the settings' project_ref in place and keep
#       them on the old ref), the new ref and name written into the
#       worktree's and the main tree's tfvars, a saved plan gated to one
#       import of the project by the new ref and no change or destroy of any
#       project (on a resume after the project was moved: to the settings'
#       creation alone), every address and action recorded, the apply, a
#       fresh plan that must exit 0, and the new project's auth and API
#       settings read as the throwaway's (n3_settings_as_throwaway=yes).
#   N4  WRITES, only after y: the functions deployed from a work directory
#       linked to the new ref, read back ACTIVE; then, after a second y, the
#       new project's publishable and secret keys, under the names the
#       scratch root gives the functions, created through POST api-keys
#       where it lacks them (a copy of a backup has the legacy keys only),
#       the secret key with the service_role template, the answers asked for
#       with reveal=false and removed unread (n4_keys_ok=yes).
#   N5  WRITES, only after y: infra/scripts/bootstrap.sql with the new
#       project's storage URL and secret key; the row then read pointing at
#       the new project.
#   N6  WRITES, only after y: each bucket the copy lacks created through
#       the Storage API with the settings of 400-storage.sql, then every
#       object of both buckets listed on the throwaway copied to the new
#       project through the temporary directory (n6_copied=, n6_copy_s=),
#       and what Storage lost listed (n6_lost=: the object deleted after the
#       backup, the object uploaded after it).
#   N7  reads: yarn build --filter=@openvaa/frontend, the production server
#       started on a free local port with the new project's URL, its
#       publishable key and the project id, / and the voter pages read for
#       the smoke election's name, the server stopped (n7_frontend_ok=,
#       n7_time_to_serving_s= from the new project's confirm).
#   N8  reads: the conformance probe against the new project, connected to
#       it through the session pooler as postgres.<new ref>.
#   Z   WRITES, only after y, irreversible: both drill projects deleted
#       through DELETE /v1/projects/{ref}. Each ref must be one of the drill
#       file's two, must pass the staging guard, and must read back with a
#       name beginning openvaa-scratch-drill-; every check runs before the
#       first delete. Each is then read until absent (z_projects_deleted=),
#       and the work directories, the scratch state and the drill directory
#       are removed (z_drill_dir_removed=yes).
#
# --new-project-ref unavailable records that the dashboard offered no
# restore to a new project: N1 to N8 are skipped and Z deletes the
# throwaway alone.
#
# The drill file, ~/.config/openvaa/restore-drill/drill.env (mode 600, in a
# mode-700 directory), holds the throwaway's ref, name, organisation, region,
# database password, pooler host and times, as NAME=value lines. Only this
# script writes and reads it; nothing of it is printed. The scratch root's
# local state is scratch.tfstate beside it. Both are kept between sittings
# and removed by the drill's last step.
#
# --from STEP (C1 to Z) resumes a stopped sitting at STEP. Steps 0 to 3 run
# again, and the throwaway's values come from the drill file. A resume never
# runs a writing step below STEP. --project-ref REF goes with --from C1 only:
# it names the project the operator created by hand. --until STEP ends the
# run after STEP; without it, a run that starts in the set-up ends after C7
# (the drill waits for a backup of the set-up's data), and a run that starts
# at R0 or later goes on until it stops or Z is done. Step 3 reads the AWS
# session and the SMTP outputs only when the run includes a step that runs
# Terraform (C2, R1, R4, N3).
#
# The drill's replies: --in-place-confirmed-utc T and
# --new-project-confirmed-utc T (YYYY-MM-DDTHH:MMZ or with seconds) and
# --new-project-ref REF are kept in the drill file once given.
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
# the repository root and the Supabase CLI for the self-test, and
# SITTING_POLL_LIMIT the poller's number of reads; an operator sets none of
# them.

usage() {
  echo "usage: bash $0 --attempt ID [--from STEP] [--until STEP]" >&2
  echo "         [--project-ref REF] [--tree-commit SHA] [--secrets-file F]" >&2
  echo "         [--backup-wait-h H] [--in-place-confirmed-utc T]" >&2
  echo "         [--new-project-ref REF|unavailable] [--new-project-confirmed-utc T]" >&2
  exit 2
}

ATTEMPT=
FROM=1
UNTIL=
GIVEN_REF=
TREE=
SECRETS_FILE=
WAIT_H=30
GIVEN_IP_UTC=
GIVEN_NEW_REF=
GIVEN_NEW_UTC=
while [ $# -gt 0 ]; do
  [ $# -ge 2 ] || usage
  case $1 in
    --attempt) ATTEMPT=$2 ;;
    --from) FROM=$2 ;;
    --until) UNTIL=$2 ;;
    --project-ref) GIVEN_REF=$2 ;;
    --tree-commit) TREE=$2 ;;
    --secrets-file) SECRETS_FILE=$2 ;;
    --backup-wait-h) WAIT_H=$2 ;;
    --in-place-confirmed-utc) GIVEN_IP_UTC=$2 ;;
    --new-project-ref) GIVEN_NEW_REF=$2 ;;
    --new-project-confirmed-utc) GIVEN_NEW_UTC=$2 ;;
    *) usage ;;
  esac
  shift 2
done
case $ATTEMPT in '' | *[!A-Za-z0-9.]*) usage ;; esac
case $FROM in
  1 | C[1-7] | R[0-4] | N[1-8] | Z) ;;
  *) echo "--from takes a step from C1 to Z" >&2; exit 2 ;;
esac
case $UNTIL in
  '' | C[1-7] | R[0-4] | N[1-8] | Z) ;;
  *) echo "--until takes a step from C1 to Z" >&2; exit 2 ;;
esac
case $WAIT_H in '' | *[!0-9]*) echo "--backup-wait-h takes whole hours" >&2; exit 2 ;; esac
if [ -n "$GIVEN_REF" ] && [ "$FROM" != C1 ]; then
  echo "--project-ref goes with --from C1 only" >&2
  exit 2
fi
case $TREE in '' | *[!0-9a-f]*) [ -z "$TREE" ] || usage ;; esac

# norm_utc T: T with its seconds, or a failure when it is not a UTC time.
norm_utc() {
  case $1 in
    20[0-9][0-9]-[01][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]Z) printf '%s' "${1%Z}:00Z" ;;
    20[0-9][0-9]-[01][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z) printf '%s' "$1" ;;
    *) return 1 ;;
  esac
}
for v in GIVEN_IP_UTC GIVEN_NEW_UTC; do
  eval "x=\$$v"
  [ -z "$x" ] && continue
  y=$(norm_utc "$x") || { echo "a confirm time must be YYYY-MM-DDTHH:MM[:SS]Z" >&2; exit 2; }
  eval "$v=\$y"
done
case $GIVEN_NEW_REF in
  '' | unavailable | [a-z]*) ;;
  *) echo "--new-project-ref takes a ref or unavailable" >&2; exit 2 ;;
esac

# ord STEP: the step's place in the sitting; want STEP: whether it runs.
ord() {
  case $1 in
    1) echo 1 ;;
    C?) echo $((3 + ${1#C})) ;;
    R?) echo $((11 + ${1#R})) ;;
    N?) echo $((15 + ${1#N})) ;;
    Z) echo 24 ;;
  esac
}
FROM_ORD=$(ord "$FROM")
if [ -z "$UNTIL" ]; then
  if [ "$FROM_ORD" -le "$(ord C7)" ]; then UNTIL=C7; else UNTIL=Z; fi
fi
UNTIL_ORD=$(ord "$UNTIL")
if [ "$UNTIL_ORD" -lt "$FROM_ORD" ]; then
  echo "--until names a step before --from" >&2
  exit 2
fi
# R3 always stops for the dashboard, so a run that reaches it ends there.
if [ "$FROM_ORD" -le "$(ord R3)" ] && [ "$UNTIL_ORD" -gt "$(ord R3)" ]; then
  UNTIL_ORD=$(ord R3)
fi
want() { [ "$(ord "$1")" -ge "$FROM_ORD" ]; }
in_range() { [ "$(ord "$1")" -ge "$FROM_ORD" ] && [ "$(ord "$1")" -le "$UNTIL_ORD" ]; }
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
SETTINGS_ADDR=module.supabase.supabase_settings.this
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
NEW_REF=
NEW_NAME=
NEW_PUB=
NEW_SEC=
SERVER_PID=
POLL_LIMIT=${SITTING_POLL_LIMIT:-5760}
BUCKET_LIMIT=524288000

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

# guard_new PREFIX VALUE: the guard, and VALUE must not be the throwaway's
# ref either: the restored project is a project of its own.
guard_new() {
  local t=${REF:-$(drill_get DRILL_REF)}
  guard "$1" "$2"
  if [ -n "$t" ] && [ "$2" = "$t" ]; then
    rl "${1}_throwaway_guard=refused"
    printf '\033[1;31m%s\033[0m\n' "The restored project's ref is the throwaway's; nothing is sent."
    STOPPED=$CUR
    exit 1
  fi
  rl "${1}_throwaway_guard=ok"
}

# end_after STEP: the run ends after STEP when --until names it.
end_after() {
  [ "$UNTIL" = "$1" ] || return 0
  rl "ended_after=$1"
  DONE=yes
  exit 0
}

# iso_epoch T: a UTC time (fractions and a +00:00 zone allowed) in Unix
# seconds; epoch_iso S: the reverse.
iso_epoch() {
  jq -rn --arg t "$1" '$t | sub("\\.[0-9]+"; "") | sub("\\+00:?00$"; "Z")
    | (if test("Z$") then . else . + "Z" end) | fromdateiso8601' 2> /dev/null
}
epoch_iso() {
  jq -rn --argjson e "$1" '$e | todate' 2> /dev/null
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

# set_tfvars FILE [REF NAME]: a drill project's ref, organisation, name and
# region (the throwaway's unless REF and NAME are given) written into the
# four value lines of a scratch tfvars file; nothing else of it changes.
set_tfvars() {
  local f=$1 tmp=$1.drill-new r=${2:-$REF} n=${3:-$DRILL_NAME}
  sed -E \
    -e "s/^(project_ref *= *\")[^\"]*(\".*)$/\1$r\2/" \
    -e "s/^(organization_id *= *\")[^\"]*(\".*)$/\1$ORG\2/" \
    -e "s/^(project_name *= *\")[^\"]*(\".*)$/\1$n\2/" \
    -e "s/^(region *= *\")[^\"]*(\".*)$/\1$DRILL_REGION\2/" \
    "$f" > "$tmp" && chmod 644 "$tmp" && mv "$tmp" "$f"
}

# tfvars_hold FILE [REF NAME]: whether the file names that project in all
# four lines.
tfvars_hold() {
  [ "$(tfvar project_ref "$1")" = "${2:-$REF}" ] \
    && [ "$(tfvar organization_id "$1")" = "$ORG" ] \
    && [ "$(tfvar project_name "$1")" = "${3:-$DRILL_NAME}" ] \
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

# project_get PREFIX REF: GET /v1/projects/{ref}, kept in
# $L/PREFIX-project.json; PROJECT_CODE, PROJECT_STATUS and PROJECT_NAME.
project_get() {
  local code
  code=$(mgmt "$1-get" GET "projects/$2" "$L/$1-project.json")
  PROJECT_CODE=$code
  PROJECT_STATUS=$(jq -r '.status // "none"' "$L/$1-project.json" 2> /dev/null)
  [ -n "$PROJECT_STATUS" ] || PROJECT_STATUS=none
  PROJECT_NAME=$(jq -r '.name // ""' "$L/$1-project.json" 2> /dev/null)
}

# project_read PREFIX: project_get of the throwaway.
project_read() {
  project_get "$1" "$REF"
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

shape_word() {
  case $1 in
    '') echo empty ;;
    sb_publishable_?*) echo publishable ;;
    sb_secret_?*) echo secret ;;
    *) echo other ;;
  esac
}

# tf ARGS: terraform in the worktree's scratch root, with the access token
# and the root's sensitive variables in its environment and nowhere else.
tf() {
  SUPABASE_ACCESS_TOKEN=$TOKEN TF_VAR_database_password=$DB_PASS \
    TF_VAR_smtp_user=$SMTP_USER TF_VAR_smtp_password=$SMTP_PASS \
    TF_IN_AUTOMATION=1 TF_INPUT=0 \
    terraform -chdir="$WT/$SCRATCH" "$@"
}

# The facts of the scratch root's plan, from its JSON, as lines of the
# prefix $p: the imports, whether the one import is the project by $ref and
# plans no change, the creations, every other change, the changes and
# deletes of any project that is not the import, every delete, each
# address with its actions, and for each in-place update the names of the
# attributes that differ (inside a JSON-string attribute, such as the
# settings' auth, the names of its keys that differ). Only addresses,
# actions and names are printed, never a value.
PLAN_JQ='
[.resource_changes[]?] as $all
| [$all[] | select(.change.importing != null)] as $imp
| [$all[] | select(.change.importing == null and .change.actions == ["create"])] as $new
| [$all[] | select(.change.actions != ["no-op"] and .change.actions != ["create"])] as $other
| [$imp[] | select(.change.actions != ["no-op"])] as $impchg
| [$all[] | select(.change.actions | index("delete"))] as $del
| [$all[] | select((.address | test("supabase_project[.]"))
    and .change.importing == null and .change.actions != ["no-op"])] as $projchg
| "\($p)_import_count=\($imp | length)",
  "\($p)_import_address=\(if ($imp | length) == 0 then "none"
    else ($imp | map(.address) | join(" ")) end)",
  "\($p)_import_by_ref=\(if ($imp | length) == 1
    and ($imp[0].change.importing.id // "") == $ref then "yes" else "no" end)",
  "\($p)_import_changes=\($impchg | length)",
  "\($p)_create_count=\($new | length)",
  "\($p)_other_change_count=\($other | length)",
  "\($p)_destroy_count=\($del | length)",
  "\($p)_project_changes=\($projchg | length)",
  ($all[] | select(.change.importing != null or .change.actions != ["no-op"])
    | "\($p)_planned=\(.address) \(.change.actions | join("-"))\(
      if .change.importing != null then " import" else "" end)"),
  ($all[] | select(.change.actions == ["update"])
    | .address as $a | .change as $c
    | (if ($c.before | type) == "object" then $c.before else {} end) as $bo
    | (if ($c.after | type) == "object" then $c.after else {} end) as $ao
    | (($bo | keys) + ($ao | keys) | unique[]) as $k
    | select($bo[$k] != $ao[$k])
    | (try ($bo[$k] | fromjson | if type == "object" then . else null end) catch null) as $bj
    | (try ($ao[$k] | fromjson | if type == "object" then . else null end) catch null) as $aj
    | if $bj != null and $aj != null then
        (($bj | keys) + ($aj | keys) | unique[]) as $j
        | select($bj[$j] != $aj[$j])
        | "\($p)_changed=\($a) \($k).\($j)"
      else "\($p)_changed=\($a) \($k)" end)'

# prepare_workdir PREFIX [REF]: the linked work directory of Step 14 for a
# drill project (the throwaway unless REF is given), its three links
# pointing into the worktree, linked by the CLI unless it already names the
# ref.
prepare_workdir() {
  local p=$1 r=${2:-$REF} n s
  W=$ROOT/tmp/supabase-linked/$r
  mkdir -p "$W/supabase"
  for n in config.toml migrations functions; do
    ln -sfn "$WT/apps/supabase/supabase/$n" "$W/supabase/$n"
  done
  n=$(find "$W/supabase" -maxdepth 1 -type l | wc -l | tr -d ' ')
  rl "${p}_links=$n"
  if [ "$(cat "$W/supabase/.temp/project-ref" 2> /dev/null)" = "$r" ]; then
    rl "${p}_link=already-linked"
  else
    SUPABASE_ACCESS_TOKEN=$TOKEN SUPABASE_DB_PASSWORD=$DB_PASS \
      "$SB_CLI" link --project-ref "$r" --workdir "$W" --agent no \
      --output-format text > "$L/$p-link.log" 2>&1
    s=$?
    rl "${p}_link=exit-$s"
    [ "$s" -ne 0 ] && errline "${p}_link_line" "$L/$p-link.log"
  fi
  [ "$(cat "$W/supabase/.temp/project-ref" 2> /dev/null)" = "$r" ] \
    && rl "${p}_linked_ref_ok=yes" || rl "${p}_linked_ref_ok=no"
  test -e "$ROOT/apps/supabase/supabase/.temp/project-ref" \
    && rl "${p}_shared_dir_linked=yes" || rl "${p}_shared_dir_linked=no"
}

# pg_use PREFIX REF: the session pooler connection of Step 15 to a drill
# project, its host from the drill file or the Management API's pooler
# config, verify-full against the committed root, the drill file's database
# password, and one select 1 answered within five minutes. psql then reaches
# that project until the next pg_use names another.
PG_FOR=
pg_use() {
  local p=$1 r=$2 host code tries s hk=DRILL_POOLER_HOST
  [ "$PG_FOR" = "$r" ] && return 0
  [ "$r" = "$REF" ] || hk=DRILL_NEW_POOLER_HOST
  host=$(drill_get "$hk")
  if [ -z "$host" ]; then
    code=$(mgmt "$p-pooler" GET "projects/$r/config/database/pooler" "$L/$p-pooler.json")
    rl "${p}_pooler_status=$code"
    host=$(jq -r '[.[]? | select(.database_type == "PRIMARY")][0].db_host // ""' \
      "$L/$p-pooler.json" 2> /dev/null)
    rm -f "$L/$p-pooler.json"
  fi
  if printf '%s' "$host" | grep -Eq '^[a-z0-9-]+[.]pooler[.]supabase[.]com$'; then
    rl "${p}_pooler_host_shape=ok"
    drill_set "$hk" "$host"
  else
    rl "${p}_pooler_host_shape=bad"
    host=
  fi
  unset PGHOSTADDR PGSERVICE
  export PGHOST="$host" PGPORT=5432 PGUSER="postgres.$r" PGDATABASE=postgres
  export PGCONNECT_TIMEOUT=10 PGPASSFILE="$L/empty.pgpass"
  export PGSSLMODE=verify-full PGSSLROOTCERT="$WT/$CA"
  export PGPASSWORD="$DB_PASS"
  host=
  PG_FOR=
  tries=0
  while :; do
    tries=$((tries + 1))
    psql -X -w -At -c 'select 1' > "$L/$p-conn.out" 2>&1
    s=$?
    [ "$s" -eq 0 ] && break
    [ "$tries" -ge 30 ] && break
    sleep 10
  done
  rl "${p}_conn_exit=$s"
  rl "${p}_conn_tries=$tries"
  [ "$s" -ne 0 ] && errline "${p}_conn_line" "$L/$p-conn.out"
  [ "$s" -eq 0 ] && PG_FOR=$r
  gate "$CUR" "the step's work" "${p}_pooler_host_shape=ok" "${p}_conn_exit=0"
}

# pg_setup PREFIX: pg_use of the throwaway.
pg_setup() {
  pg_use "$1" "$REF"
}

# keys_read PREFIX REF: a drill project's publishable and secret keys, by the
# names the scratch root gives the functions, from one api-keys?reveal=true
# read kept in a mode-600 file only until it is read; K_PUB and K_SEC.
keys_read() {
  local p=$1 code pn sn
  pn=$(tfvar functions_publishable_key_name "$WT/$SCRATCH/terraform.tfvars")
  sn=$(tfvar functions_secret_key_name "$WT/$SCRATCH/terraform.tfvars")
  code=$(mgmt "$p-keys" GET "projects/$2/api-keys?reveal=true" "$L/$p-keys.json")
  rl "${p}_keys_status=$code"
  rl "${p}_key_names=$(jq -r '[.[]? | select(.type == "publishable" or .type == "secret")
    | "\(.type)/\(.name)"] | join(" ")' "$L/$p-keys.json" 2> /dev/null)"
  K_PUB=$(jq -r --arg n "${pn:-default}" '[.[]? | select(.type == "publishable"
    and .name == $n)][0].api_key // ""' "$L/$p-keys.json" 2> /dev/null)
  K_SEC=$(jq -r --arg n "${sn:-default}" '[.[]? | select(.type == "secret"
    and .name == $n)][0].api_key // ""' "$L/$p-keys.json" 2> /dev/null)
  rm -f "$L/$p-keys.json"
  rl "${p}_publishable_shape=$(shape_word "$K_PUB")"
  rl "${p}_secret_shape=$(shape_word "$K_SEC")"
  gate "$CUR" "the step's work" "${p}_keys_status=200" \
    "${p}_publishable_shape=publishable" "${p}_secret_shape=secret"
}

# keys_load PREFIX: the throwaway's keys, once, as PUB_KEY and SEC_KEY, and
# as the header files pub.h and sec.h.
keys_load() {
  [ -n "$SEC_KEY" ] && [ -n "$PUB_KEY" ] && return 0
  keys_read "$1" "$REF"
  PUB_KEY=$K_PUB
  SEC_KEY=$K_SEC
  K_PUB=
  K_SEC=
  printf 'apikey: %s\n' "$PUB_KEY" > "$L/pub.h"
  printf 'apikey: %s\n' "$SEC_KEY" > "$L/sec.h"
}

# keys_load_new PREFIX: the restored project's keys, once, as NEW_PUB and
# NEW_SEC, and as the header files npub.h and nsec.h.
keys_load_new() {
  [ -n "$NEW_SEC" ] && [ -n "$NEW_PUB" ] && return 0
  keys_read "$1" "$NEW_REF"
  NEW_PUB=$K_PUB
  NEW_SEC=$K_SEC
  K_PUB=
  K_SEC=
  printf 'apikey: %s\n' "$NEW_PUB" > "$L/npub.h"
  printf 'apikey: %s\n' "$NEW_SEC" > "$L/nsec.h"
}

# push_run: infra/scripts/push-migrations.sh from the worktree. Attended,
# the operator types the ref on the terminal the push asks on. Unattended,
# the push runs on a pseudo-terminal and this script types the ref once the
# push's question appears there; the push's status comes from a file its
# shell writes, never from the pipe.
push_run() {
  local push=$WT/infra/scripts/push-migrations.sh
  rm -f "$L/push.done" "$L/push.answered"
  if [ "$UNATTENDED" = no ]; then
    "$push" --ref "$REF" --workdir "$W" --log-dir "$L/push" \
      > "$L/c3-push.out" 2> "$L/c3-push.err"
    PUSH_EXIT=$?
    rl "c3_push_answered_by=operator"
    return 0
  fi
  : > "$L/push.tty"
  ( while [ ! -e "$L/push.done" ]; do
      if [ ! -e "$L/push.answered" ] \
        && grep -q 'Type the project ref to push to it:' "$L/push.tty" 2> /dev/null; then
        printf '%s\n' "$REF"
        : > "$L/push.answered"
      fi
      /bin/sleep 1
    done ) | PUSH_OUT=$L/c3-push.out PUSH_ERR=$L/c3-push.err PUSH_DONE=$L/push.done \
    script -q /dev/null /bin/bash -c \
      '"$@" > "$PUSH_OUT" 2> "$PUSH_ERR"; echo $? > "$PUSH_DONE.tmp"; mv "$PUSH_DONE.tmp" "$PUSH_DONE"' \
      push "$push" --ref "$REF" --workdir "$W" --log-dir "$L/push" > "$L/push.tty" 2>&1
  PUSH_EXIT=$(cat "$L/push.done" 2> /dev/null)
  [ -n "$PUSH_EXIT" ] || PUSH_EXIT=none
  test -e "$L/push.answered" && rl "c3_push_answered_by=sitting" \
    || rl "c3_push_answered_by=none"
}

# history_read PREFIX: the migration history of the project psql reaches,
# against the manifest's list.
history_read() {
  local p=$1 s
  psql -X -w -At > "$L/$p-history.out" 2> "$L/$p-history.err" <<'SQL'
-- q:history
select version from supabase_migrations.schema_migrations order by version collate "C";
SQL
  s=$?
  rl "${p}_history_exit=$s"
  [ "$s" -ne 0 ] && errline "${p}_history_line" "$L/$p-history.err"
  jq -r '.migrations[].file' "$WT/apps/supabase/supabase/migrations.manifest.json" \
    2> /dev/null | sed -E 's/^([0-9]{5}).*/\1/' > "$L/$p-manifest.txt"
  rl "${p}_history_count=$(grep -c . "$L/$p-history.out")"
  rl "${p}_manifest_count=$(grep -c . "$L/$p-manifest.txt")"
  [ -s "$L/$p-manifest.txt" ] && cmp -s "$L/$p-history.out" "$L/$p-manifest.txt" \
    && rl "${p}_history_equal=yes" || rl "${p}_history_equal=no"
}

# functions_read PREFIX REF: the functions a drill project serves, read until
# they are the repository's, each with the verify_jwt its config.toml table
# gives (true where it has none), at most two minutes.
functions_read() {
  local p=$1 r=$2 f v x code tries=0
  : > "$L/$p-expected.txt"
  for f in "$WT"/apps/supabase/supabase/functions/*/; do
    f=$(basename "$f")
    case $f in _*) continue ;; esac
    v=$(awk -v t="[functions.$f]" '
      $0 == t { inside = 1; next }
      /^\[/ { inside = 0 }
      inside && $1 == "verify_jwt" { v = $3 }
      END { print (v == "" ? "true" : v) }' "$WT/apps/supabase/supabase/config.toml")
    printf '%s ACTIVE %s\n' "$f" "$v" >> "$L/$p-expected.txt"
  done
  sort -o "$L/$p-expected.txt" "$L/$p-expected.txt"
  while :; do
    tries=$((tries + 1))
    code=$(mgmt "$p-functions" GET "projects/$r/functions" "$L/$p-functions.json")
    jq -r 'sort_by(.slug)[] | "\(.slug) \(.status) \(.verify_jwt)"' \
      "$L/$p-functions.json" > "$L/$p-served.txt" 2> /dev/null
    cmp -s "$L/$p-expected.txt" "$L/$p-served.txt" && break
    [ "$tries" -ge 12 ] && break
    sleep 10
  done
  rm -f "$L/$p-functions.json"
  rl "${p}_list_status=$code"
  while read -r f x v; do
    rl "${p}_function=$f status=$x verify_jwt=$v"
  done < "$L/$p-served.txt"
  rl "${p}_functions_expected=$(grep -c . "$L/$p-expected.txt")"
  rl "${p}_functions_active=$(awk '$2 == "ACTIVE" { n++ } END { print n + 0 }' "$L/$p-served.txt")"
  cmp -s "$L/$p-expected.txt" "$L/$p-served.txt" && rl "${p}_served_as_declared=yes" \
    || rl "${p}_served_as_declared=no"
}

# probe_run PREFIX PUBLISHABLE: the conformance probe with --root at the
# worktree's scratch root, the project its tfvars name.
probe_run() {
  local p=$1 s x
  SUPABASE_ACCESS_TOKEN=$TOKEN SUPABASE_PUBLISHABLE_KEY=$2 \
    node "$WT/infra/scripts/probe-hosted.mjs" --root "$WT/$SCRATCH" \
    > "$L/$p-probe.out" 2> "$L/$p-probe.err"
  s=$?
  rl "${p}_probe_exit=$s"
  scrub "$L/$p-probe.out" > "$L/$p-probe.txt" 2> /dev/null
  while IFS= read -r x; do rl "${p}_probe=$x"; done < "$L/$p-probe.txt"
  [ "$s" -ne 0 ] && errline "${p}_probe_line" "$L/$p-probe.err"
}

# root_plan PREFIX: the scratch root initialised on the drill's state and
# planned; ${p}_root_plan_exit= (0: no changes).
root_plan() {
  local p=$1 s x
  tf init -input=false -no-color -lockfile=readonly \
    "-backend-config=path=$TFSTATE" > "$L/$p-init.log" 2>&1
  s=$?
  rl "${p}_root_init_exit=$s"
  [ "$s" -ne 0 ] && errline "${p}_root_init_line" "$L/$p-init.log"
  tf plan -input=false -no-color -lock-timeout=60s -detailed-exitcode \
    > "$L/$p-plan.log" 2>&1
  s=$?
  rl "${p}_root_plan_exit=$s"
  x=$(tr -d '\r' < "$L/$p-plan.log" | grep -m 1 -E '^Plan:|^No changes' | cut -c 1-120)
  rl "${p}_root_plan_line=${x:-none}"
  [ "$s" -eq 1 ] && errline "${p}_root_plan_error_line" "$L/$p-plan.log"
}

# config_read PREFIX VALUE: where the storage_config row of the project psql
# reaches points (source: the throwaway, new: the restored project, other,
# unset), and whether its stored secret equals VALUE, which reaches psql
# through its environment only.
config_read() {
  local p=$1 s u w
  DRILL_CHECK=$2 psql -X -w -At > "$L/$p-config.out" 2> "$L/$p-config.err" <<'SQL'
-- q:storage-config
\getenv drill_check DRILL_CHECK
select 'd_url=' || coalesce((select value from public.storage_config where key = 'supabase_url'), '');
select 'd_same=' || coalesce((select value = :'drill_check' from public.storage_config where key = 'secret_key'), false);
SQL
  s=$?
  rl "${p}_config_read_exit=$s"
  [ "$s" -ne 0 ] && errline "${p}_config_read_line" "$L/$p-config.err"
  u=$(dline d_url "$L/$p-config.out")
  case $u in
    '') w=unset ;;
    "https://$REF.supabase.co") w=source ;;
    "https://$NEW_REF.supabase.co") w=new ;;
    *) w=other ;;
  esac
  rl "${p}_storage_config_points_at=$w"
  # text || boolean renders the boolean as true or false, not t or f.
  [ "$(dline d_same "$L/$p-config.out")" = true ] && rl "${p}_storage_config_matches=yes" \
    || rl "${p}_storage_config_matches=no"
}

# settings_read PREFIX REF: the project's auth and API settings, read through
# GET config/auth and GET postgrest, against what the scratch root declares
# (the auth, auth_hook and api blocks of hosted-settings.json, and site_url
# from the tfvars' public_origin). ${p}_settings_differ= lists the names of
# the settings that differ, or none; no value is printed.
settings_read() {
  local p=$1 r=$2 o ca cp
  o=$(tfvar public_origin "$WT/$SCRATCH/terraform.tfvars")
  ca=$(mgmt "$p-auth" GET "projects/$r/config/auth" "$L/$p-auth.json")
  cp=$(mgmt "$p-api" GET "projects/$r/postgrest" "$L/$p-api.json")
  rl "${p}_auth_status=$ca"
  rl "${p}_api_status=$cp"
  if [ "$ca" = 200 ] && [ "$cp" = 200 ]; then
    rl "${p}_settings_differ=$(jq -rn --arg o "$o" \
      --slurpfile h "$WT/infra/modules/supabase/hosted-settings.json" \
      --slurpfile a "$L/$p-auth.json" --slurpfile q "$L/$p-api.json" '
      ($h[0].auth + $h[0].auth_hook + {site_url: $o}) as $wa
      | [($wa | to_entries[] | select($a[0][.key] != .value) | "auth." + .key),
         ($h[0].api | to_entries[] | select($q[0][.key] != .value) | "api." + .key)]
      | if length == 0 then "none" else join(" ") end' 2> /dev/null || echo unread)"
  else
    rl "${p}_settings_differ=unread"
  fi
  rm -f "$L/$p-auth.json" "$L/$p-api.json"
}

# keys_create_new PREFIX: the restored project's publishable and secret keys,
# by the names the scratch root gives the functions, each created through
# POST api-keys when the project lacks it (a copy of a backup has the legacy
# keys only), the secret key with the service_role template. The answers are
# asked for with reveal=false and removed unread; no key value is printed.
keys_create_new() {
  local p=$1 pn sn code have t n
  [ -n "$NEW_REF" ] && [ "$NEW_REF" = "$(drill_get DRILL_NEW_REF)" ] \
    && rl "${p}_key_ref_is_drill_new=yes" || rl "${p}_key_ref_is_drill_new=no"
  gate "$CUR" "the key list" "${p}_key_ref_is_drill_new=yes"
  pn=$(tfvar functions_publishable_key_name "$WT/$SCRATCH/terraform.tfvars")
  sn=$(tfvar functions_secret_key_name "$WT/$SCRATCH/terraform.tfvars")
  code=$(mgmt "$p-keylist" GET "projects/$NEW_REF/api-keys" "$L/$p-keylist.json")
  rl "${p}_key_list_status=$code"
  have=$(jq -r '[.[]? | "\(.type)/\(.name)"] | join(" ")' "$L/$p-keylist.json" 2> /dev/null)
  rm -f "$L/$p-keylist.json"
  rl "${p}_key_names_before=${have:-none}"
  gate "$CUR" "the keys" "${p}_key_list_status=200"
  for t in publishable secret; do
    if [ "$t" = publishable ]; then n=${pn:-default}; else n=${sn:-default}; fi
    case " $have " in
      *" $t/$n "*) rl "${p}_${t}_create=present"; continue ;;
    esac
    if [ "$t" = secret ]; then
      jq -n --arg n "$n" '{type: "secret", name: $n,
        secret_jwt_template: {role: "service_role"}}' > "$L/$p-$t-body.json"
    else
      jq -n --arg n "$n" '{type: "publishable", name: $n}' > "$L/$p-$t-body.json"
    fi
    code=$(mgmt "$p-$t-create" POST "projects/$NEW_REF/api-keys?reveal=false" \
      "$L/$p-$t-answer.json" "$L/$p-$t-body.json")
    rm -f "$L/$p-$t-answer.json" "$L/$p-$t-body.json"
    rl "${p}_${t}_create=$code"
  done
  code=$(mgmt "$p-keylist2" GET "projects/$NEW_REF/api-keys" "$L/$p-keylist.json")
  have=$(jq -r '[.[]? | "\(.type)/\(.name)"] | join(" ")' "$L/$p-keylist.json" 2> /dev/null)
  rm -f "$L/$p-keylist.json"
  rl "${p}_key_names=${have:-none}"
  case " $have " in *" publishable/${pn:-default} "*) t=yes ;; *) t=no ;; esac
  case " $have " in *" secret/${sn:-default} "*) ;; *) t=no ;; esac
  rl "${p}_keys_ok=$t"
}

# anon_total PREFIX REF HEADERFILE: the anonymous nominations read of a
# drill project, its status and total.
anon_total() {
  local p=$1 code t
  code=$(curl -sS -o /dev/null -D "$L/$p-headers.txt" --max-time 60 -w '%{http_code}' \
    -H @"$3" -H 'Prefer: count=exact' \
    "https://$2.supabase.co/rest/v1/nominations?select=id&project_id=eq.$PID&limit=1" \
    2> "$L/$p-read.err")
  rl "${p}_read_status=${code:-000}"
  t=$(tr -d '\r' < "$L/$p-headers.txt" 2> /dev/null \
    | sed -n 's|^[Cc]ontent-[Rr]ange: *[0-9*-]*/\([0-9]*\)$|\1|p' | head -n 1)
  rl "${p}_nominations_total=${t:-none}"
}

# public_get REF PATH: the status of an anonymous read of a public-assets
# object of a drill project.
public_get() {
  local code
  code=$(curl -sS -o /dev/null --max-time 60 -w '%{http_code}' \
    "https://$1.supabase.co/storage/v1/object/public/public-assets/$2" 2> /dev/null)
  printf '%s' "${code:-000}"
}

# rows_read PREFIX LABEL=PATH...: for each, whether public-assets of the
# project psql reaches lists an object named PATH, as d_LABEL= in
# $L/PREFIX-rows.out; a candidate's row too when CANDIDATE is set.
rows_read() {
  local p=$1 e s
  shift
  {
    echo '-- q:object-rows'
    for e in "$@"; do
      printf "select 'd_%s=' || count(*) from storage.objects where bucket_id = 'public-assets' and name = '%s';\n" \
        "${e%%=*}" "${e#*=}"
    done
    [ -n "${CANDIDATE:-}" ] \
      && printf "select 'd_row=' || count(*) from public.candidates where id = '%s'::uuid;\n" "$CANDIDATE"
  } > "$L/$p-rows.sql"
  psql -X -w -At < "$L/$p-rows.sql" > "$L/$p-rows.out" 2> "$L/$p-rows.err"
  s=$?
  rl "${p}_rows_exit=$s"
  [ "$s" -ne 0 ] && errline "${p}_rows_line" "$L/$p-rows.err"
}

# yes_if_one VALUE: yes for 1, no for anything else.
yes_if_one() { [ "$1" = 1 ] && echo yes || echo no; }

# poller_alive: whether the pid file names a running availability poller.
poller_alive() {
  local pid
  pid=$(cat "$D/poller.pid" 2> /dev/null)
  case $pid in '' | *[!0-9]*) return 1 ;; esac
  kill -0 "$pid" 2> /dev/null || return 1
  ps -p "$pid" -o command= 2> /dev/null | grep -q 'poller[.]sh'
}

# free_port: a local port from 5391 nothing answers on.
free_port() {
  local p=5391
  while [ "$p" -lt 5491 ]; do
    (exec 6<> "/dev/tcp/127.0.0.1/$p") 2> /dev/null || { echo "$p"; return 0; }
    p=$((p + 1))
  done
  return 1
}

finish() {
  trap - EXIT INT TERM
  exec 1>&4 2>&5
  [ -z "$STOPPED" ] && [ "$DONE" != yes ] && STOPPED=$CUR
  local body gone=no stamp reply n=1
  if [ -n "$SERVER_PID" ]; then
    kill "$SERVER_PID" 2> /dev/null
    rl "server_stopped_at_exit=yes"
  fi
  [ -n "$NEEDS" ] && rl "needs=$NEEDS"
  if [ "$WT_ADDED" = yes ]; then
    git -C "$ROOT" worktree remove --force "$WT" > /dev/null 2>&1
    git -C "$ROOT" worktree prune > /dev/null 2>&1
    test -e "$WT" && rl "worktree_removed=no" || rl "worktree_removed=yes"
  fi
  unset TOKEN DB_PASS SMTP_USER SMTP_PASS SEC_KEY PUB_KEY NEW_SEC NEW_PUB PGPASSWORD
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
  if [ "$NEEDS" = backup-not-yet ]; then
    echo
    echo "No COMPLETED backup taken after the data was ready ($DRILL_READY_SHOWN)"
    echo "is listed yet. The next daily backup is expected about $NEXT_BACKUP_SHOWN;"
    echo "read again from $NEXT_READ_SHOWN with --from R0."
  fi
  if [ "$NEEDS" = dashboard-restores ]; then
    echo
    echo "The drill waits for two restores, in the dashboard of the throwaway"
    echo "project $REF ($DRILL_NAME):"
    echo "  1. Database > Backups: restore the backup of $BACKUP_SHOWN in place."
    echo "     Note the time (UTC) you confirm."
    echo "  2. When the dashboard shows the project healthy again: Database >"
    echo "     Backups > \"Restore to a New Project\" from the same backup, named"
    echo "     $RESTORED_SHOWN. If it asks for a database password, use the"
    echo "     DRILL_DB_PASSWORD line of $DRILL (copy it from there; it is"
    echo "     printed nowhere). Note the time (UTC) you confirm and the new"
    echo "     project's ref."
    echo "Then resume with"
    echo "  --from R4 --in-place-confirmed-utc <time of 1>"
    echo "  --new-project-ref <the new ref> --new-project-confirmed-utc <time of 2>"
    echo "(--new-project-ref unavailable when the dashboard offers no restore to"
    echo "a new project). The poller keeps reading the throwaway meanwhile, for at"
    echo "most 8 hours."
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
if [ -n "$GIVEN_NEW_REF" ] && [ "$GIVEN_NEW_REF" != unavailable ]; then
  guard_new s1_new_project_ref "$GIVEN_NEW_REF"
  rl "s1_new_project_ref=$GIVEN_NEW_REF"
fi
rl "s1_until=$UNTIL"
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
  # The drill's replies, kept once given, a ref only after its guard; then
  # the restored project's ref as the drill file holds it, guarded again.
  [ -n "$GIVEN_IP_UTC" ] && drill_set DRILL_IN_PLACE_CONFIRMED_UTC "$GIVEN_IP_UTC"
  if [ -n "$GIVEN_NEW_REF" ]; then
    [ "$GIVEN_NEW_REF" = unavailable ] || guard_new s2_given_new_ref "$GIVEN_NEW_REF"
    drill_set DRILL_NEW_REF "$GIVEN_NEW_REF"
  fi
  [ -n "$GIVEN_NEW_UTC" ] && drill_set DRILL_NEW_CONFIRMED_UTC "$GIVEN_NEW_UTC"
  NEW_REF=$(drill_get DRILL_NEW_REF)
  NEW_NAME=$(drill_get DRILL_NEW_NAME)
  case $NEW_REF in
    '') rl "s2_new_ref=none" ;;
    unavailable) rl "s2_new_ref=unavailable" ;;
    *)
      guard_new s2_new_ref "$NEW_REF"
      rl "s2_new_ref=$NEW_REF"
      ;;
  esac
  if in_range R4; then
    test -n "$(drill_get DRILL_IN_PLACE_CONFIRMED_UTC)" \
      && rl "s2_in_place_confirmed=yes" || rl "s2_in_place_confirmed=no"
    set -- "$@" 's2_in_place_confirmed=yes'
  fi
  if [ "$UNTIL_ORD" -ge "$(ord N1)" ]; then
    set -- "$@" 's2_new_ref=!none'
    if [ "$NEW_REF" != unavailable ] && [ "$FROM_ORD" -le "$(ord N7)" ]; then
      test -n "$(drill_get DRILL_NEW_CONFIRMED_UTC)" \
        && rl "s2_new_confirmed=yes" || rl "s2_new_confirmed=no"
      set -- "$@" 's2_new_confirmed=yes'
    fi
  fi
  if [ -n "$REF" ] && [ -n "$DRILL_NAME" ] && [ "$FROM" != C1 ]; then
    if [ "$(drill_get DRILL_ROOT_ON)" = new ]; then
      set_tfvars "$WT/$SCRATCH/terraform.tfvars" "$NEW_REF" "$NEW_NAME"
      rl "s2_worktree_tfvars_hold=$(yn tfvars_hold "$WT/$SCRATCH/terraform.tfvars" \
        "$NEW_REF" "$NEW_NAME")"
      rl "s2_root_on=new"
    else
      set_tfvars "$WT/$SCRATCH/terraform.tfvars"
      rl "s2_worktree_tfvars_hold=$(yn tfvars_hold "$WT/$SCRATCH/terraform.tfvars")"
      rl "s2_root_on=throwaway"
    fi
    set -- "$@" 's2_worktree_tfvars_hold=yes'
  fi
else
  set --
fi
gate 2 "Step 3 (the connection)" 's2_token_shape=ok' "$@"

# ---- Step 3: the connection -------------------------------------------------

step 3 "the AWS session, the SMTP outputs and the organisation"
# The AWS session and the SMTP outputs feed Terraform alone.
NEED_TF=no
for X in C2 R1 R4 N3; do in_range "$X" && NEED_TF=yes; done
set --
if [ "$NEED_TF" = yes ]; then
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
  SMTP_USER=$(terraform -chdir="$WT/$DNS_MAIL" output -no-color -raw smtp_username 2> "$L/s3-smtp.err")
  S1=$?
  SMTP_PASS=$(terraform -chdir="$WT/$DNS_MAIL" output -no-color -raw smtp_password 2>> "$L/s3-smtp.err")
  S2=$?
  rl "s3_smtp_output_exit=$((S1 + S2))"
  [ $((S1 + S2)) -ne 0 ] && errline s3_smtp_output_line "$L/s3-smtp.err"
  test -n "$SMTP_USER" && test -n "$SMTP_PASS" && rl "s3_smtp_read=yes" \
    || rl "s3_smtp_read=no"
  set -- 's3_account_read_exit=0' 's3_account_ok=yes' 's3_dns_mail_init_exit=0' \
    's3_smtp_output_exit=0' 's3_smtp_read=yes'
else
  rl "s3_aws_and_smtp=not-needed"
fi
CODE=$(mgmt s3-orgs GET organizations "$L/s3-orgs.json")
rl "s3_organizations_status=$CODE"
[ "$CODE" = 200 ] || errline s3_organizations_line "$L/s3-orgs.err"
jq -e --arg o "$ORG" 'any(.[]?; .slug == $o or .id == $o)' "$L/s3-orgs.json" \
  > /dev/null 2>&1 && rl "s3_organization_listed=yes" \
  || rl "s3_organization_listed=no"
rm -f "$L/s3-orgs.json"
NEXT=$FROM
[ "$FROM" = 1 ] && NEXT=C1
gate 3 "Step $NEXT" "$@" 's3_organizations_status=200' 's3_organization_listed=yes'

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
end_after C1

# ---- Step C2: the scratch root ----------------------------------------------

if want C2; then
  step C2 "the scratch root: the import of the throwaway and the settings"
  guard c2 "$REF"
  confirm C2 "Step C2 WRITES the throwaway's ref, organisation, name and region" \
    "into the scratch root's terraform.tfvars, and APPLIES the scratch root to" \
    "the throwaway $REF: its settings and its function secrets."
  set_tfvars "$WT/$SCRATCH/terraform.tfvars"
  set_tfvars "$ROOT/$SCRATCH/terraform.tfvars"
  rl "c2_worktree_tfvars_hold=$(yn tfvars_hold "$WT/$SCRATCH/terraform.tfvars")"
  rl "c2_main_tfvars_hold=$(yn tfvars_hold "$ROOT/$SCRATCH/terraform.tfvars")"
  tf init -input=false -no-color -lockfile=readonly \
    "-backend-config=path=$TFSTATE" > "$L/c2-init.log" 2>&1
  S=$?
  rl "c2_init_exit=$S"
  [ "$S" -ne 0 ] && errline c2_init_line "$L/c2-init.log"
  gate C2 "the plan" 'c2_worktree_tfvars_hold=yes' 'c2_main_tfvars_hold=yes' \
    'c2_init_exit=0'
  tf plan -input=false -no-color -lock-timeout=60s -detailed-exitcode \
    -out="$L/c2.tfplan" > "$L/c2-plan.log" 2>&1
  S=$?
  rl "c2_plan_exit=$S"
  X=$(tr -d '\r' < "$L/c2-plan.log" | grep -m 1 -E '^Plan:|^No changes' | cut -c 1-120)
  rl "c2_plan_line=${X:-none}"
  case $S in
    2)
      tf show -json "$L/c2.tfplan" 2> "$L/c2-show.err" \
        | jq -r --arg ref "$REF" --arg p c2 "$PLAN_JQ" > "$L/c2-facts.txt" 2> "$L/c2-jq.err"
      S1=${PIPESTATUS[0]} S2=${PIPESTATUS[1]}
      rl "c2_show_exit=$S1"
      [ "$S1" -ne 0 ] && errline c2_show_line "$L/c2-show.err"
      rl "c2_facts_exit=$S2"
      [ "$S2" -ne 0 ] && errline c2_facts_line "$L/c2-jq.err"
      copy_lines c2_ "$L/c2-facts.txt"
      rm -f "$L/c2-facts.txt"
      gate C2 "the apply" 'c2_show_exit=0' 'c2_facts_exit=0' 'c2_import_count=1' \
        "c2_import_address=$PROJECT_ADDR" 'c2_import_by_ref=yes' \
        'c2_import_changes=0' 'c2_other_change_count=0' 'c2_create_count=[1-9]*'
      tf apply -input=false -no-color -lock-timeout=60s "$L/c2.tfplan" \
        > "$L/c2-apply.log" 2>&1
      S=$?
      rm -f "$L/c2.tfplan"
      rl "c2_apply_exit=$S"
      [ "$S" -ne 0 ] && errline c2_apply_line "$L/c2-apply.log"
      gate C2 "the fresh plan" 'c2_apply_exit=0'
      tf plan -input=false -no-color -lock-timeout=60s -detailed-exitcode \
        > "$L/c2-after.log" 2>&1
      S=$?
      rl "c2_plan_after_exit=$S"
      [ "$S" -ne 0 ] && [ "$S" -ne 2 ] && errline c2_plan_after_line "$L/c2-after.log"
      ;;
    0)
      rm -f "$L/c2.tfplan"
      rl "c2_apply=nothing-to-apply"
      rl "c2_plan_after_exit=0"
      ;;
    *)
      rm -f "$L/c2.tfplan"
      errline c2_plan_error_line "$L/c2-plan.log"
      ;;
  esac
  gate C2 "Step C3 (the migrations)" 'c2_plan_exit=0|2' 'c2_plan_after_exit=0'
fi
end_after C2

# ---- Step C3: the migrations ------------------------------------------------

if want C3; then
  step C3 "the linked work directory, the connection and the migrations"
  guard c3 "$REF"
  confirm C3 "Step C3 LINKS a work directory to the throwaway $REF and PUSHES the" \
    "repository's migrations to it (infra/scripts/push-migrations.sh)."
  prepare_workdir c3
  gate C3 "the connection" 'c3_links=3' 'c3_link=exit-0|already-linked' \
    'c3_linked_ref_ok=yes' 'c3_shared_dir_linked=no'
  pg_setup c3
  push_run
  rl "c3_push_exit=$PUSH_EXIT"
  sed -n -E 's/^(push_[a-z_]+|drift_status)=([A-Za-z0-9._-]*)$/c3_\1=\2/p' \
    "$L/c3-push.out" > "$L/c3-lines.txt" 2> /dev/null
  copy_lines c3_ "$L/c3-lines.txt"
  [ "$PUSH_EXIT" != 0 ] && errline c3_push_line "$L/c3-push.err"
  history_read c3
  gate C3 "Step C4 (the functions)" 'c3_push_exit=0' 'c3_drift_status=0' \
    'c3_push_answered_by=operator|sitting|none' 'c3_history_exit=0' \
    'c3_history_equal=yes'
fi
end_after C3

# ---- Step C4: the functions -------------------------------------------------

if want C4; then
  step C4 "the functions"
  guard c4 "$REF"
  confirm C4 "Step C4 DEPLOYS the repository's Edge Functions to the throwaway $REF."
  prepare_workdir c4
  gate C4 "the deploy" 'c4_links=3' 'c4_link=exit-0|already-linked' \
    'c4_linked_ref_ok=yes' 'c4_shared_dir_linked=no'
  SUPABASE_ACCESS_TOKEN=$TOKEN "$SB_CLI" functions deploy --project-ref "$REF" \
    --workdir "$W" --yes --agent no --output-format text > "$L/c4-deploy.log" 2>&1
  S=$?
  rl "c4_deploy_exit=$S"
  [ "$S" -ne 0 ] && errline c4_deploy_line "$L/c4-deploy.log"
  functions_read c4 "$REF"
  gate C4 "Step C5 (the bootstrap)" 'c4_deploy_exit=0' 'c4_list_status=200' \
    'c4_functions_expected=3' 'c4_functions_active=3' 'c4_served_as_declared=yes'
fi
end_after C4

# ---- Step C5: the bootstrap -------------------------------------------------

# boot_rows PREFIX K: the rows the bootstrap writes, as <PREFIX>_counts<K>=,
# <PREFIX>_open_for_voters<K>= and <PREFIX>_behind_cloudflare<K>=.
boot_rows() {
  local p=$1 k=$2
  psql -X -w -At > "$L/$p-rows$k.out" 2> "$L/$p-rows$k.err" <<SQL
-- q:rows
select 'd_counts=' || concat_ws(',',
  (select count(*) from public.accounts),
  (select count(*) from public.projects),
  (select count(*) from public.app_settings),
  (select count(*) from public.storage_config),
  (select count(*) from private.deployment_settings));
select 'd_open=' || open_for_voters from public.projects where id = '$PID'::uuid;
select 'd_behind=' || behind_cloudflare from private.deployment_settings;
SQL
  rl "${p}_counts$k=$(dline d_counts "$L/$p-rows$k.out")"
  rl "${p}_open_for_voters$k=$(dline d_open "$L/$p-rows$k.out")"
  rl "${p}_behind_cloudflare$k=$(dline d_behind "$L/$p-rows$k.out")"
}

if want C5; then
  step C5 "the bootstrap"
  guard c5 "$REF"
  keys_load c5
  pg_setup c5
  confirm C5 "Step C5 RUNS infra/scripts/bootstrap.sql twice on the throwaway $REF," \
    "storing its secret key as the storage cleanup's key."
  for K in 1 2; do
    SUPABASE_SECRET_KEY=$SEC_KEY PUBLIC_PROJECT_ID=$PID \
      BOOTSTRAP_STORAGE_URL="https://$REF.supabase.co" BOOTSTRAP_BEHIND_CLOUDFLARE=true \
      BOOTSTRAP_OPEN_FOR_VOTERS=true \
      psql -X -w -At -f "$WT/infra/scripts/bootstrap.sql" > "$L/c5-boot$K.log" 2>&1
    S=$?
    rl "c5_boot${K}_exit=$S"
    [ "$S" -ne 0 ] && errline "c5_boot${K}_line" "$L/c5-boot$K.log"
    boot_rows c5 "$K"
  done
  psql -X -w -f "$WT/infra/scripts/check-seed.sql" > "$L/c5-check-seed.log" 2>&1
  S=$?
  rl "c5_check_seed_exit=$S"
  [ "$S" -ne 0 ] && errline c5_check_seed_line "$L/c5-check-seed.log"
  gate C5 "Step C6 (the smoke dataset)" 'c5_boot1_exit=0' 'c5_boot2_exit=0' \
    'c5_counts1=1,1,1,2,1' 'c5_counts2=1,1,1,2,1' 'c5_open_for_voters1=true' \
    'c5_open_for_voters2=true' 'c5_behind_cloudflare1=true' \
    'c5_behind_cloudflare2=true' 'c5_check_seed_exit=0'
fi
end_after C5

# ---- Step C6: the smoke dataset ---------------------------------------------

if want C6; then
  step C6 "the smoke dataset"
  guard c6 "$REF"
  keys_load c6
  pg_setup c6
  # The seed's address is the one the bootstrap stored for this project: an
  # empty one would leave the seed with the local stack's address from the
  # repository's .env.
  psql -X -w -At > "$L/c6-url.out" 2> "$L/c6-url.err" <<'SQL'
-- q:storage-url
select 'd_url=' || value from public.storage_config where key = 'supabase_url';
SQL
  SEED_URL=$(dline d_url "$L/c6-url.out")
  case $SEED_URL in
    '') rl "c6_seed_url=unset" ;;
    "https://$REF.supabase.co") rl "c6_seed_url=throwaway" ;;
    *) rl "c6_seed_url=other" ;;
  esac
  gate C6 "the seed" 'c6_seed_url=throwaway'
  confirm C6 "Step C6 WRITES the smoke dataset (1001 candidates with portraits)" \
    "into the throwaway $REF. It takes about 15 minutes."
  T0=$SECONDS
  (cd "$ROOT" && SUPABASE_URL=$SEED_URL SUPABASE_SECRET_KEY=$SEC_KEY \
    yarn db:seed --template smoke --allow-remote --project-id "$PID") \
    > "$L/c6-seed.log" 2>&1
  S=$?
  rl "c6_seed_exit=$S"
  rl "c6_seed_s=$((SECONDS - T0))"
  [ "$S" -ne 0 ] && errline c6_seed_line "$L/c6-seed.log"
  printf 'apikey: %s\n' "$PUB_KEY" > "$L/pub.h"
  CODE=$(curl -sS -o /dev/null -D "$L/c6-headers.txt" --max-time 60 -w '%{http_code}' \
    -H @"$L/pub.h" -H 'Prefer: count=exact' \
    "https://$REF.supabase.co/rest/v1/nominations?select=id&project_id=eq.$PID&limit=1" \
    2> "$L/c6-read.err")
  rl "c6_read_status=${CODE:-000}"
  TOTAL=$(tr -d '\r' < "$L/c6-headers.txt" 2> /dev/null \
    | sed -n 's|^[Cc]ontent-[Rr]ange: *[0-9*-]*/\([0-9]*\)$|\1|p' | head -n 1)
  rl "c6_nominations_total=${TOTAL:-none}"
  case $TOTAL in
    '' | *[!0-9]*) rl "c6_nominations_over_1000=no" ;;
    *) [ "$TOTAL" -gt 1000 ] && rl "c6_nominations_over_1000=yes" \
      || rl "c6_nominations_over_1000=no" ;;
  esac
  psql -X -w -At > "$L/c6-objects.out" 2> "$L/c6-objects.err" <<'SQL'
-- q:objects
select count(*) from storage.objects where bucket_id = 'public-assets';
SQL
  S=$?
  rl "c6_objects_exit=$S"
  rl "c6_public_objects=$(head -n 1 "$L/c6-objects.out")"
  gate C6 "the data-ready time" 'c6_seed_exit=0' 'c6_read_status=200|206' \
    'c6_nominations_over_1000=yes' 'c6_objects_exit=0' 'c6_public_objects=[1-9]*'
  READY=$(utc_now)
  drill_set DRILL_DATA_READY_UTC "$READY"
  rl "c6_data_ready_utc=$READY"
fi
end_after C6

# ---- Step C7: the conformance probe -----------------------------------------

if want C7; then
  step C7 "the conformance probe"
  guard c7 "$REF"
  keys_load c7
  pg_setup c7
  probe_run c7 "$PUB_KEY"
  READY=$(drill_get DRILL_DATA_READY_UTC)
  rl "c7_data_ready_utc=${READY:-none}"
  gate C7 "the end of the set-up" 'c7_probe_exit=0' 'c7_data_ready_utc=20*Z'
fi
end_after C7

# ---- Step R0: a backup taken after the data was ready ------------------------

# The facts of the backups read: the PITR state, the number of backups and of
# COMPLETED ones, the latest COMPLETED one, and the latest COMPLETED one taken
# after $ready (Unix seconds), each time in UTC.
BACKUPS_JQ='
def ep: sub("\\.[0-9]+"; "") | sub("\\+00:?00$"; "Z")
  | (if test("Z$") then . else . + "Z" end) | fromdateiso8601;
[.backups[]? | select(.status == "COMPLETED" and (.inserted_at | type) == "string")
  | . + {e: (.inserted_at | ep)}] as $c
| ($c | max_by(.e)) as $latest
| ([$c[] | select(.e > $ready)] | max_by(.e)) as $found
| "d_pitr=\(.pitr_enabled)",
  "d_backups=\(.backups | length)",
  "d_completed=\($c | length)",
  "d_latest=\(if $latest then ($latest.e | todate) else "none" end)",
  "d_latest_e=\(if $latest then $latest.e else "none" end)",
  "d_found=\(if $found then ($found.e | todate) else "none" end)",
  "d_found_physical=\(if $found then ($found.is_physical_backup // "unknown") else "none" end)"'

if want R0; then
  step R0 "a completed backup taken after the data was ready"
  guard r0 "$REF"
  READY=$(drill_get DRILL_DATA_READY_UTC)
  rl "r0_data_ready_utc=${READY:-none}"
  READY_E=$(iso_epoch "$READY")
  case $READY_E in '' | *[!0-9]*) rl "r0_data_ready_read=no" ;; *) rl "r0_data_ready_read=yes" ;; esac
  gate R0 "the backups read" 'r0_data_ready_utc=20*Z' 'r0_data_ready_read=yes'
  rl "r0_wait_h=$WAIT_H"
  MAX=$((WAIT_H * 4 + 1))
  TRIES=0
  while :; do
    TRIES=$((TRIES + 1))
    CODE=$(mgmt r0-backups GET "projects/$REF/database/backups" "$L/r0-backups.json")
    jq -r --argjson ready "$READY_E" "$BACKUPS_JQ" "$L/r0-backups.json" \
      > "$L/r0-facts.txt" 2> /dev/null
    FOUND=$(dline d_found "$L/r0-facts.txt")
    [ "$CODE" = 200 ] || break
    [ -n "$FOUND" ] && [ "$FOUND" != none ] && break
    [ "$TRIES" -ge "$MAX" ] && break
    sleep 900
  done
  rm -f "$L/r0-backups.json"
  rl "r0_backups_status=$CODE"
  [ "$CODE" = 200 ] || errline r0_backups_line "$L/r0-backups.err"
  rl "r0_reads=$TRIES"
  rl "r0_pitr=$(dline d_pitr "$L/r0-facts.txt")"
  rl "r0_backups=$(dline d_backups "$L/r0-facts.txt")"
  rl "r0_completed=$(dline d_completed "$L/r0-facts.txt")"
  rl "r0_latest_completed_utc=$(dline d_latest "$L/r0-facts.txt")"
  rl "r0_backup_utc=${FOUND:-none}"
  rl "r0_backup_physical=$(dline d_found_physical "$L/r0-facts.txt")"
  gate R0 "the backup's time" 'r0_backups_status=200' 'r0_pitr=false'
  if [ "$FOUND" = none ] || [ -z "$FOUND" ]; then
    # The next daily backup is expected about a day after the latest one,
    # or a day after the data was ready when none is listed.
    LATEST_E=$(dline d_latest_e "$L/r0-facts.txt")
    case $LATEST_E in '' | *[!0-9]*) NEXT_E=$((READY_E + 86400)) ;; *) NEXT_E=$((LATEST_E + 86400)) ;; esac
    while [ "$NEXT_E" -le "$READY_E" ]; do NEXT_E=$((NEXT_E + 86400)); done
    NOW_E=$(date -u +%s)
    READ_E=$((NEXT_E + 3600))
    [ "$READ_E" -lt $((NOW_E + 900)) ] && READ_E=$((NOW_E + 900))
    NEXT_BACKUP_SHOWN=$(epoch_iso "$NEXT_E")
    NEXT_READ_SHOWN=$(epoch_iso "$READ_E")
    DRILL_READY_SHOWN=$READY
    rl "r0_next_backup_expected_utc=$NEXT_BACKUP_SHOWN"
    rl "r0_next_read_utc=$NEXT_READ_SHOWN"
    NEEDS=backup-not-yet
    STOPPED=R0
    exit 1
  fi
  drill_set DRILL_BACKUP_UTC "$FOUND"
  gate R0 "Step R1 (the baseline)" 'r0_backup_utc=20*Z'
fi
end_after R0

# ---- Step R1: the baseline --------------------------------------------------

if want R1; then
  step R1 "the baseline"
  guard r1 "$REF"
  if [ -n "$(drill_get DRILL_R1_CANDIDATE)" ]; then
    rl "r1_mode=recorded"
    rl "r1_nominations_total=$(drill_get DRILL_R1_NOMINATIONS)"
    rl "r1_public_objects=$(drill_get DRILL_R1_OBJECTS)"
    rl "r1_candidate=$(drill_get DRILL_R1_CANDIDATE)"
    rl "r1_candidate_object=$(drill_get DRILL_R1_OBJECT)"
    gate R1 "Step R2 (the change)" 'r1_candidate=!none'
  else
    rl "r1_mode=read"
    keys_load r1
    pg_setup r1
    anon_total r1 "$REF" "$L/pub.h"
    psql -X -w -At > "$L/r1-baseline.out" 2> "$L/r1-baseline.err" <<SQL
-- q:baseline
select 'd_candidate=' || c.id || ' ' || c.external_id || ' ' || o.name
from public.candidates c
join storage.objects o on o.bucket_id = 'public-assets'
  and o.name like c.project_id::text || '/candidates/' || c.id::text || '/%'
where c.project_id = '$PID'::uuid
order by c.external_id collate "C" desc, o.name collate "C"
limit 1;
select 'd_public_objects=' || count(*) from storage.objects where bucket_id = 'public-assets';
SQL
    S=$?
    rl "r1_baseline_exit=$S"
    [ "$S" -ne 0 ] && errline r1_baseline_line "$L/r1-baseline.err"
    X=$(dline d_candidate "$L/r1-baseline.out")
    CANDIDATE=${X%% *}
    X=${X#* }
    CAND_EXT=${X%% *}
    CAND_OBJ=${X#* }
    UUID_RE='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
    if printf '%s' "$CANDIDATE" | grep -Eq "^$UUID_RE\$" \
      && printf '%s' "$CAND_OBJ" | grep -Eq "^$UUID_RE/candidates/$CANDIDATE/$UUID_RE[.][a-z]+\$"; then
      rl "r1_candidate=$CANDIDATE"
      rl "r1_candidate_external_id=$CAND_EXT"
      rl "r1_candidate_object=$CAND_OBJ"
    else
      rl "r1_candidate=none"
    fi
    rl "r1_public_objects=$(dline d_public_objects "$L/r1-baseline.out")"
    history_read r1
    config_read r1 "$SEC_KEY"
    root_plan r1
    gate R1 "Step R2 (the change)" 'r1_read_status=200|206' 'r1_nominations_total=[1-9]*' \
      'r1_baseline_exit=0' 'r1_candidate=!none' 'r1_public_objects=[1-9]*' \
      'r1_history_exit=0' 'r1_history_equal=yes' 'r1_config_read_exit=0' \
      'r1_storage_config_points_at=source' 'r1_storage_config_matches=yes' \
      'r1_root_init_exit=0' 'r1_root_plan_exit=0'
    drill_set DRILL_R1_NOMINATIONS "$(value_of r1_nominations_total)"
    drill_set DRILL_R1_OBJECTS "$(value_of r1_public_objects)"
    drill_set DRILL_R1_OBJECT "$CAND_OBJ"
    drill_set DRILL_R1_CANDIDATE "$CANDIDATE"
  fi
fi
end_after R1

# ---- Step R2: the data changed after the backup -----------------------------

PNG_1X1='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

if want R2; then
  step R2 "a candidate deleted and an object uploaded after the backup"
  guard r2 "$REF"
  CANDIDATE=$(drill_get DRILL_R1_CANDIDATE)
  CAND_OBJ=$(drill_get DRILL_R1_OBJECT)
  test -n "$CANDIDATE" && rl "r2_candidate=$CANDIDATE" || rl "r2_candidate=none"
  gate R2 "the change" 'r2_candidate=!none'
  if [ -n "$(drill_get DRILL_R2_CHANGED_UTC)" ]; then
    rl "r2_mode=already-done"
    rl "r2_changed_utc=$(drill_get DRILL_R2_CHANGED_UTC)"
  else
    keys_load r2
    pg_setup r2
    UPLOAD=drill/after-backup-$ATTEMPT.png
    [ -n "$(drill_get DRILL_R2_UPLOADED)" ] && UPLOAD=$(drill_get DRILL_R2_UPLOADED)
    confirm R2 "Step R2 DELETES the smoke candidate $CANDIDATE from the throwaway $REF" \
      "(with its nominations and, through the cleanup trigger, its portrait) and" \
      "UPLOADS one 1x1 PNG to public-assets as $UPLOAD."
    if [ -n "$(drill_get DRILL_R2_DELETED_UTC)" ]; then
      rl "r2_delete=already-done"
    else
      CODE=$(curl -sS -o "$L/r2-delete.json" --max-time 60 -w '%{http_code}' -X DELETE \
        -H @"$L/sec.h" -H 'Prefer: return=representation' \
        "https://$REF.supabase.co/rest/v1/candidates?id=eq.$CANDIDATE" 2> "$L/r2-delete.err")
      rl "r2_delete_status=${CODE:-000}"
      rl "r2_deleted_rows=$(jq -r 'length' "$L/r2-delete.json" 2> /dev/null)"
      [ "$CODE" = 200 ] && drill_set DRILL_R2_DELETED_UTC "$(utc_now)"
      [ "$CODE" = 200 ] || errline r2_delete_line "$L/r2-delete.json"
      rm -f "$L/r2-delete.json"
      gate R2 "the cleanup's read" 'r2_delete_status=200' 'r2_deleted_rows=1'
    fi
    # The cleanup trigger sends the object's delete through pg_net; the row
    # goes when Storage has done it.
    T0=$SECONDS
    TRIES=0
    while :; do
      TRIES=$((TRIES + 1))
      rows_read r2 "gone=$CAND_OBJ"
      [ "$(dline d_gone "$L/r2-rows.out")" = 0 ] && break
      [ "$TRIES" -ge 24 ] && break
      sleep 5
    done
    rl "r2_object_rows=$(dline d_gone "$L/r2-rows.out")"
    rl "r2_cleanup_reads=$TRIES"
    rl "r2_cleanup_s=$((SECONDS - T0))"
    [ "$(dline d_gone "$L/r2-rows.out")" = 0 ] && rl "r2_object_gone=yes" \
      || rl "r2_object_gone=no"
    rl "r2_object_get=$(public_get "$REF" "$CAND_OBJ")"
    gate R2 "the upload" 'r2_rows_exit=0' 'r2_object_gone=yes'
    if [ -n "$(drill_get DRILL_R2_UPLOADED)" ]; then
      rl "r2_upload=already-done"
    else
      openssl base64 -d -A > "$L/r2.png" <<< "$PNG_1X1"
      CODE=$(curl -sS -o "$L/r2-upload.json" --max-time 60 -w '%{http_code}' -X POST \
        -H @"$L/sec.h" -H 'Content-Type: image/png' --data-binary @"$L/r2.png" \
        "https://$REF.supabase.co/storage/v1/object/public-assets/$UPLOAD" 2> "$L/r2-upload.err")
      rl "r2_upload_status=${CODE:-000}"
      [ "$CODE" = 200 ] && drill_set DRILL_R2_UPLOADED "$UPLOAD"
      [ "$CODE" = 200 ] || errline r2_upload_line "$L/r2-upload.json"
      rm -f "$L/r2-upload.json" "$L/r2.png"
      gate R2 "the change's time" 'r2_upload_status=200'
    fi
    rl "r2_uploaded_object=$UPLOAD"
    CHANGED=$(utc_now)
    drill_set DRILL_R2_CHANGED_UTC "$CHANGED"
    rl "r2_changed_utc=$CHANGED"
  fi
  gate R2 "Step R3 (the poller)" 'r2_changed_utc=20*Z|recorded'
fi
end_after R2

# ---- Step R3: the poller and the stop for the dashboard ---------------------

if want R3; then
  step R3 "the availability poller, then the stop for the dashboard restores"
  guard r3 "$REF"
  keys_load r3
  confirm R3 "Step R3 STARTS a detached, read-only availability poller: an anonymous" \
    "read of the throwaway $REF every 5 seconds, for at most 8 hours, its lines" \
    "in $D. The sitting then stops for the two dashboard restores."
  if poller_alive; then
    rl "r3_poller=already-running"
  else
    cat > "$D/poller.sh" <<'POLL'
#!/bin/bash
# The restore drill's availability poller: one anonymous read every 5
# seconds, each written as "<unix seconds> <HTTP status>", until LIMIT reads
# are made or 8 hours have passed.
url=$1 hdr=$2 log=$3 limit=$4
end=$(($(date -u +%s) + 28800))
n=0
while [ "$n" -lt "$limit" ] && [ "$(date -u +%s)" -lt "$end" ]; do
  n=$((n + 1))
  c=$(curl -s -o /dev/null --max-time 4 -w '%{http_code}' -H @"$hdr" "$url" 2> /dev/null)
  printf '%s %s\n' "$(date -u +%s)" "${c:-000}" >> "$log"
  sleep 5
done
POLL
    chmod 700 "$D/poller.sh"
    printf 'apikey: %s\n' "$PUB_KEY" > "$D/poller.h"
    chmod 600 "$D/poller.h"
    : > "$D/poller.log"
    chmod 600 "$D/poller.log"
    nohup /bin/bash "$D/poller.sh" \
      "https://$REF.supabase.co/rest/v1/nominations?select=id&project_id=eq.$PID&limit=1" \
      "$D/poller.h" "$D/poller.log" "$POLL_LIMIT" \
      > /dev/null 2>&1 < /dev/null 3<&- 4>&- 5>&- &
    echo "$!" > "$D/poller.pid"
    chmod 600 "$D/poller.pid"
    drill_set DRILL_POLLER_STARTED_UTC "$(utc_now)"
    rl "r3_poller=started"
  fi
  TRIES=0
  while [ ! -s "$D/poller.log" ] && [ "$TRIES" -lt 15 ]; do
    TRIES=$((TRIES + 1))
    /bin/sleep 1
  done
  test -s "$D/poller.log" && rl "r3_poller_lines=yes" || rl "r3_poller_lines=no"
  RESTORED_SHOWN=$(drill_get DRILL_RESTORED_NAME)
  if [ -z "$RESTORED_SHOWN" ]; then
    RESTORED_SHOWN=openvaa-scratch-drill-restored-$(date -u +%Y%m%d)
    drill_set DRILL_RESTORED_NAME "$RESTORED_SHOWN"
  fi
  BACKUP_SHOWN=$(drill_get DRILL_BACKUP_UTC)
  rl "r3_backup_utc=${BACKUP_SHOWN:-none}"
  rl "r3_new_project_name=$RESTORED_SHOWN"
  gate R3 "the stop" 'r3_poller=started|already-running' 'r3_poller_lines=yes' \
    'r3_backup_utc=20*Z'
  NEEDS=dashboard-restores
  STOPPED=R3
  exit 1
fi
end_after R3

# ---- Step R4: the restore in place, read back -------------------------------

if want R4; then
  step R4 "the restore in place, read back"
  guard r4 "$REF"
  IP_UTC=$(drill_get DRILL_IN_PLACE_CONFIRMED_UTC)
  rl "r4_in_place_confirmed_utc=${IP_UTC:-none}"
  IP_E=$(iso_epoch "$IP_UTC")
  if poller_alive; then
    kill "$(cat "$D/poller.pid")" 2> /dev/null
    rl "r4_poller=stopped"
  else
    rl "r4_poller=ended-before"
  fi
  # The downtime: the first unhealthy read from two minutes before the
  # confirm, to the first healthy read after it.
  awk -v c="${IP_E:-0}" '
    { t = $1; ok = ($2 == "200" || $2 == "206"); n++; if (!ok) bad++
      if (start == "" && !ok && t >= c - 120) start = t
      if (start != "" && end == "" && ok && t > start) end = t }
    END { print "d_reads=" n + 0; print "d_unhealthy=" bad + 0
      print "d_start=" (start == "" ? "none" : start)
      print "d_end=" (end == "" ? "none" : end) }' "$D/poller.log" \
    > "$L/r4-poll.txt" 2> /dev/null
  P_START=$(dline d_start "$L/r4-poll.txt")
  P_END=$(dline d_end "$L/r4-poll.txt")
  rl "r4_poll_reads=$(dline d_reads "$L/r4-poll.txt")"
  rl "r4_poll_unhealthy=$(dline d_unhealthy "$L/r4-poll.txt")"
  rl "r4_poll_interval_s=5"
  case $P_START in
    none | '')
      rl "r4_downtime_start_utc=none"
      rl "r4_downtime_end_utc=none"
      rl "r4_downtime_s=0"
      rl "r4_restore_s=none"
      ;;
    *)
      rl "r4_downtime_start_utc=$(epoch_iso "$P_START")"
      if [ "$P_END" = none ]; then
        rl "r4_downtime_end_utc=none"
        rl "r4_downtime_s=unended"
        rl "r4_restore_s=unended"
      else
        rl "r4_downtime_end_utc=$(epoch_iso "$P_END")"
        rl "r4_downtime_s=$((P_END - P_START))"
        rl "r4_restore_s=$((P_END - IP_E))"
      fi
      ;;
  esac
  TRIES=0
  while :; do
    TRIES=$((TRIES + 1))
    project_read r4
    [ "$PROJECT_STATUS" = ACTIVE_HEALTHY ] && break
    [ "$TRIES" -ge 80 ] && break
    sleep 15
  done
  rm -f "$L/r4-project.json"
  rl "r4_project_status=$PROJECT_STATUS"
  gate R4 "the reads" 'r4_in_place_confirmed_utc=20*Z' 'r4_poll_reads=[1-9]*' \
    'r4_project_status=ACTIVE_HEALTHY'
  keys_load r4
  pg_setup r4
  history_read r4
  anon_total r4 "$REF" "$L/pub.h"
  [ "$(value_of r4_nominations_total)" = "$(drill_get DRILL_R1_NOMINATIONS)" ] \
    && rl "r4_nominations_as_baseline=yes" || rl "r4_nominations_as_baseline=no"
  CANDIDATE=$(drill_get DRILL_R1_CANDIDATE)
  CAND_OBJ=$(drill_get DRILL_R1_OBJECT)
  UPLOAD=$(drill_get DRILL_R2_UPLOADED)
  rows_read r4 "deleted=$CAND_OBJ" "uploaded=$UPLOAD"
  rl "r4_deleted_row_back=$(yes_if_one "$(dline d_row "$L/r4-rows.out")")"
  rl "r4_deleted_object_listed=$(yes_if_one "$(dline d_deleted "$L/r4-rows.out")")"
  X=$(public_get "$REF" "$CAND_OBJ")
  rl "r4_deleted_object_get=$X"
  [ "$X" = 200 ] && rl "r4_deleted_object_back=yes" || rl "r4_deleted_object_back=no"
  rl "r4_uploaded_object_listed=$(yes_if_one "$(dline d_uploaded "$L/r4-rows.out")")"
  rl "r4_uploaded_object_get=$(public_get "$REF" "$UPLOAD")"
  config_read r4 "$SEC_KEY"
  [ "$(value_of r4_storage_config_points_at)" = source ] \
    && [ "$(value_of r4_storage_config_matches)" = yes ] \
    && rl "r4_storage_config_ok=yes" || rl "r4_storage_config_ok=no"
  root_plan r4
  probe_run r4 "$PUB_KEY"
  gate R4 "Step N1 (the restored project)" 'r4_history_exit=0' 'r4_read_status=200|206' \
    'r4_rows_exit=0' 'r4_config_read_exit=0' 'r4_root_init_exit=0' \
    'r4_root_plan_exit=0|2' 'r4_probe_exit=[0-9]*'
fi
end_after R4

# new_wanted STEP: whether STEP runs and a restored project exists to run it
# on; when the dashboard offered none, the step says so and is skipped.
new_wanted() {
  want "$1" || return 1
  [ "$NEW_REF" = unavailable ] || return 0
  rl "$(printf '%s' "$1" | tr 'A-Z' 'a-z')_skipped=new-project-unavailable"
  return 1
}

# ---- Step N1: the restored project ------------------------------------------

if new_wanted N1; then
  step N1 "the restored project"
  guard_new n1 "$NEW_REF"
  NEW_UTC=$(drill_get DRILL_NEW_CONFIRMED_UTC)
  rl "n1_confirmed_utc=${NEW_UTC:-none}"
  NEW_E=$(iso_epoch "$NEW_UTC")
  TRIES=0
  while :; do
    TRIES=$((TRIES + 1))
    project_get n1 "$NEW_REF"
    [ "$PROJECT_STATUS" = ACTIVE_HEALTHY ] && break
    [ "$TRIES" -ge 480 ] && break
    sleep 15
  done
  rl "n1_read_status=$PROJECT_CODE"
  rl "n1_project_status=$PROJECT_STATUS"
  rl "n1_reads=$TRIES"
  case $NEW_E in
    '' | *[!0-9]*) rl "n1_restore_s=none" ;;
    *) rl "n1_restore_s=$(($(date -u +%s) - NEW_E))" ;;
  esac
  [ "$TRIES" -eq 1 ] && rl "n1_bound=upper" || rl "n1_bound=exact"
  rl "n1_region=$(jq -r '.region // "none"' "$L/n1-project.json" 2> /dev/null)"
  jq -e --arg o "$ORG" '.organization_slug == $o or .organization_id == $o' \
    "$L/n1-project.json" > /dev/null 2>&1 && rl "n1_organization_ok=yes" \
    || rl "n1_organization_ok=no"
  rm -f "$L/n1-project.json"
  case $PROJECT_NAME in
    openvaa-scratch-drill-restored-[0-9]*) rl "n1_project_name=$PROJECT_NAME" ;;
    *) rl "n1_project_name=unexpected" ;;
  esac
  gate N1 "Step N2 (what the copy holds)" 'n1_confirmed_utc=20*Z' 'n1_read_status=200' \
    'n1_project_status=ACTIVE_HEALTHY' "n1_region=$DRILL_REGION" 'n1_organization_ok=yes' \
    'n1_project_name=!unexpected'
  NEW_NAME=$PROJECT_NAME
  drill_set DRILL_NEW_NAME "$NEW_NAME"
fi
end_after N1

# ---- Step N2: what the copy holds before any repair -------------------------

if new_wanted N2; then
  step N2 "what the copy holds before any repair"
  guard_new n2 "$NEW_REF"
  pg_use n2 "$NEW_REF"
  history_read n2
  psql -X -w -At > "$L/n2-facts.out" 2> "$L/n2-facts.err" <<SQL
-- q:copy-facts
select 'd_buckets=' || coalesce((select string_agg(id, ' ' order by id) from storage.buckets), 'none');
select 'd_objects=' || coalesce((select string_agg(bucket_id || '/' || n, ',' order by bucket_id)
  from (select bucket_id, count(*) n from storage.objects group by bucket_id) x), 'none');
select 'd_nominations=' || count(*) from public.nominations where project_id = '$PID'::uuid;
select 'd_sample=' || coalesce((select name from storage.objects where bucket_id = 'public-assets'
  order by name collate "C" limit 1), 'none');
SQL
  S=$?
  rl "n2_facts_exit=$S"
  [ "$S" -ne 0 ] && errline n2_facts_line "$L/n2-facts.err"
  rl "n2_buckets=$(dline d_buckets "$L/n2-facts.out")"
  rl "n2_objects=$(dline d_objects "$L/n2-facts.out")"
  rl "n2_nominations_total=$(dline d_nominations "$L/n2-facts.out")"
  X=$(dline d_sample "$L/n2-facts.out")
  case $X in
    '' | none) rl "n2_sample_object_get=none" ;;
    *) rl "n2_sample_object_get=$(public_get "$NEW_REF" "$X")" ;;
  esac
  config_read n2 ""
  CODE=$(mgmt n2-functions GET "projects/$NEW_REF/functions" "$L/n2-functions.json")
  rl "n2_functions_status=$CODE"
  rl "n2_functions=$(jq -r 'length' "$L/n2-functions.json" 2> /dev/null)"
  rm -f "$L/n2-functions.json"
  CODE=$(mgmt n2-keys GET "projects/$NEW_REF/api-keys" "$L/n2-keys.json")
  rl "n2_keys_status=$CODE"
  rl "n2_key_names=$(jq -r '[.[]? | "\(.type)/\(.name)"] | join(" ")' "$L/n2-keys.json" 2> /dev/null)"
  rm -f "$L/n2-keys.json"
  settings_read n2_new "$NEW_REF"
  settings_read n2_throwaway "$REF"
  gate N2 "Step N3 (the scratch root)" 'n2_history_exit=0' 'n2_facts_exit=0' \
    'n2_config_read_exit=0' 'n2_functions_status=200' 'n2_keys_status=200'
fi
end_after N2

# ---- Step N3: the scratch root moved to the restored project ----------------

if new_wanted N3; then
  step N3 "the scratch root moved to the restored project"
  guard_new n3 "$NEW_REF"
  NEW_NAME=$(drill_get DRILL_NEW_NAME)
  test -n "$NEW_NAME" && rl "n3_new_name=$NEW_NAME" || rl "n3_new_name=none"
  gate N3 "the move" 'n3_new_name=openvaa-scratch-drill-restored-*'
  confirm N3 "Step N3 MOVES the scratch root to the restored project $NEW_REF: the" \
    "throwaway is taken out of the root's state (terraform state rm; nothing is" \
    "deleted on Supabase), the new ref and name are written into the tfvars, and" \
    "the root is APPLIED to the new project (its settings and function secrets)."
  T0=$SECONDS
  tf init -input=false -no-color -lockfile=readonly \
    "-backend-config=path=$TFSTATE" > "$L/n3-init.log" 2>&1
  S=$?
  rl "n3_init_exit=$S"
  [ "$S" -ne 0 ] && errline n3_init_line "$L/n3-init.log"
  gate N3 "the state" 'n3_init_exit=0'
  if [ "$(drill_get DRILL_ROOT_ON)" = new ]; then
    rl "n3_state_rm=already-moved"
  else
    tf state list > "$L/n3-list.txt" 2> "$L/n3-list.err"
    S=$?
    rl "n3_state_list_exit=$S"
    if grep -qxF "$PROJECT_ADDR" "$L/n3-list.txt" 2> /dev/null; then
      tf state rm "$PROJECT_ADDR" > "$L/n3-rm.log" 2>&1
      S=$?
      rl "n3_state_rm=exit-$S"
      [ "$S" -ne 0 ] && errline n3_state_rm_line "$L/n3-rm.log"
    else
      rl "n3_state_rm=absent"
    fi
    gate N3 "the tfvars" 'n3_state_list_exit=0' 'n3_state_rm=exit-0|absent'
    drill_set DRILL_ROOT_ON new
  fi
  set_tfvars "$WT/$SCRATCH/terraform.tfvars" "$NEW_REF" "$NEW_NAME"
  set_tfvars "$ROOT/$SCRATCH/terraform.tfvars" "$NEW_REF" "$NEW_NAME"
  rl "n3_worktree_tfvars_hold=$(yn tfvars_hold "$WT/$SCRATCH/terraform.tfvars" "$NEW_REF" "$NEW_NAME")"
  rl "n3_main_tfvars_hold=$(yn tfvars_hold "$ROOT/$SCRATCH/terraform.tfvars" "$NEW_REF" "$NEW_NAME")"
  gate N3 "the settings' state" 'n3_worktree_tfvars_hold=yes' 'n3_main_tfvars_hold=yes'
  # The provider changes supabase_settings.project_ref in place and keeps the
  # resource on the ref it was created for, so the settings resource leaves
  # the state too and the apply creates it on the restored project.
  if [ "$(drill_get DRILL_SETTINGS_ON)" = new ]; then
    rl "n3_settings_rm=already-moved"
  else
    tf state list > "$L/n3-list2.txt" 2> "$L/n3-list2.err"
    S=$?
    rl "n3_settings_list_exit=$S"
    if grep -qxF "$SETTINGS_ADDR" "$L/n3-list2.txt" 2> /dev/null; then
      tf state rm "$SETTINGS_ADDR" > "$L/n3-rm2.log" 2>&1
      S=$?
      rl "n3_settings_rm=exit-$S"
      [ "$S" -ne 0 ] && errline n3_settings_rm_line "$L/n3-rm2.log"
    else
      rl "n3_settings_rm=absent"
    fi
    gate N3 "the plan" 'n3_settings_list_exit=0' 'n3_settings_rm=exit-0|absent'
  fi
  tf plan -input=false -no-color -lock-timeout=60s -detailed-exitcode \
    -out="$L/n3.tfplan" > "$L/n3-plan.log" 2>&1
  S=$?
  rl "n3_plan_exit=$S"
  X=$(tr -d '\r' < "$L/n3-plan.log" | grep -m 1 -E '^Plan:|^No changes' | cut -c 1-120)
  rl "n3_plan_line=${X:-none}"
  case $S in
    2)
      tf show -json "$L/n3.tfplan" 2> "$L/n3-show.err" \
        | jq -r --arg ref "$NEW_REF" --arg p n3 "$PLAN_JQ" > "$L/n3-facts.txt" 2> "$L/n3-jq.err"
      S1=${PIPESTATUS[0]} S2=${PIPESTATUS[1]}
      rl "n3_show_exit=$S1"
      [ "$S1" -ne 0 ] && errline n3_show_line "$L/n3-show.err"
      rl "n3_facts_exit=$S2"
      [ "$S2" -ne 0 ] && errline n3_facts_line "$L/n3-jq.err"
      copy_lines n3_ "$L/n3-facts.txt"
      grep '^n3_planned=' "$L/n3-facts.txt" | grep -v ' no-op' \
        | grep -vqE '^n3_planned=module[.]supabase[.]supabase_settings[.][a-z_]+ create$' \
        && rl "n3_settings_creates_only=no" || rl "n3_settings_creates_only=yes"
      rm -f "$L/n3-facts.txt"
      if [ "$(value_of n3_import_count)" = 1 ]; then
        rl "n3_plan_shape=move"
        gate N3 "the apply" 'n3_show_exit=0' 'n3_facts_exit=0' 'n3_import_count=1' \
          "n3_import_address=$PROJECT_ADDR" 'n3_import_by_ref=yes' 'n3_import_changes=0' \
          'n3_project_changes=0'
      else
        # A resume after the project was moved: only the settings are created.
        rl "n3_plan_shape=settings"
        gate N3 "the apply" 'n3_show_exit=0' 'n3_facts_exit=0' 'n3_import_count=0' \
          'n3_project_changes=0' 'n3_destroy_count=0' 'n3_other_change_count=0' \
          'n3_create_count=1|2' 'n3_settings_creates_only=yes'
      fi
      tf apply -input=false -no-color -lock-timeout=60s "$L/n3.tfplan" \
        > "$L/n3-apply.log" 2>&1
      S=$?
      rm -f "$L/n3.tfplan"
      rl "n3_apply_exit=$S"
      [ "$S" -ne 0 ] && errline n3_apply_line "$L/n3-apply.log"
      gate N3 "the fresh plan" 'n3_apply_exit=0'
      drill_set DRILL_SETTINGS_ON new
      tf plan -input=false -no-color -lock-timeout=60s -detailed-exitcode \
        > "$L/n3-after.log" 2>&1
      S=$?
      rl "n3_plan_after_exit=$S"
      [ "$S" -ne 0 ] && [ "$S" -ne 2 ] && errline n3_plan_after_line "$L/n3-after.log"
      ;;
    0)
      rm -f "$L/n3.tfplan"
      rl "n3_apply=nothing-to-apply"
      rl "n3_plan_after_exit=0"
      ;;
    *)
      rm -f "$L/n3.tfplan"
      errline n3_plan_error_line "$L/n3-plan.log"
      ;;
  esac
  settings_read n3_new "$NEW_REF"
  settings_read n3_throwaway "$REF"
  [ "$(value_of n3_new_settings_differ)" != unread ] \
    && [ "$(value_of n3_new_settings_differ)" = "$(value_of n3_throwaway_settings_differ)" ] \
    && rl "n3_settings_as_throwaway=yes" || rl "n3_settings_as_throwaway=no"
  rl "n3_s=$((SECONDS - T0))"
  gate N3 "Step N4 (the functions)" 'n3_plan_exit=0|2' 'n3_plan_after_exit=0' \
    'n3_settings_as_throwaway=yes'
fi
end_after N3

# ---- Step N4: the functions on the restored project -------------------------

if new_wanted N4; then
  step N4 "the functions on the restored project"
  guard_new n4 "$NEW_REF"
  confirm N4 "Step N4 DEPLOYS the repository's Edge Functions to the restored project $NEW_REF."
  T0=$SECONDS
  prepare_workdir n4 "$NEW_REF"
  gate N4 "the deploy" 'n4_links=3' 'n4_link=exit-0|already-linked' \
    'n4_linked_ref_ok=yes' 'n4_shared_dir_linked=no'
  SUPABASE_ACCESS_TOKEN=$TOKEN "$SB_CLI" functions deploy --project-ref "$NEW_REF" \
    --workdir "$W" --yes --agent no --output-format text > "$L/n4-deploy.log" 2>&1
  S=$?
  rl "n4_deploy_exit=$S"
  [ "$S" -ne 0 ] && errline n4_deploy_line "$L/n4-deploy.log"
  functions_read n4 "$NEW_REF"
  gate N4 "the keys" 'n4_deploy_exit=0' 'n4_list_status=200' \
    'n4_functions_expected=3' 'n4_functions_active=3' 'n4_served_as_declared=yes'
  confirm N4 "Step N4 CREATES the publishable and the secret key of the restored project" \
    "$NEW_REF where it lacks them, by the names the scratch root gives the functions."
  keys_create_new n4
  rl "n4_s=$((SECONDS - T0))"
  gate N4 "Step N5 (the bootstrap)" 'n4_publishable_create=present|200|201' \
    'n4_secret_create=present|200|201' 'n4_keys_ok=yes'
fi
end_after N4

# ---- Step N5: the bootstrap on the restored project -------------------------

if new_wanted N5; then
  step N5 "the bootstrap on the restored project"
  guard_new n5 "$NEW_REF"
  keys_load_new n5
  pg_use n5 "$NEW_REF"
  confirm N5 "Step N5 RUNS infra/scripts/bootstrap.sql on the restored project $NEW_REF," \
    "storing its own address and secret key for the storage cleanup."
  T0=$SECONDS
  SUPABASE_SECRET_KEY=$NEW_SEC PUBLIC_PROJECT_ID=$PID \
    BOOTSTRAP_STORAGE_URL="https://$NEW_REF.supabase.co" BOOTSTRAP_BEHIND_CLOUDFLARE=true \
    BOOTSTRAP_OPEN_FOR_VOTERS=true \
    psql -X -w -At -f "$WT/infra/scripts/bootstrap.sql" > "$L/n5-boot.log" 2>&1
  S=$?
  rl "n5_boot_exit=$S"
  [ "$S" -ne 0 ] && errline n5_boot_line "$L/n5-boot.log"
  boot_rows n5 ""
  config_read n5 "$NEW_SEC"
  rl "n5_s=$((SECONDS - T0))"
  gate N5 "Step N6 (the buckets and objects)" 'n5_boot_exit=0' 'n5_counts=1,1,1,2,1' \
    'n5_open_for_voters=true' 'n5_behind_cloudflare=true' 'n5_config_read_exit=0' \
    'n5_storage_config_points_at=new' 'n5_storage_config_matches=yes'
fi
end_after N5

# ---- Step N6: the buckets and the objects -----------------------------------

# bucket_ids PREFIX: the bucket ids the restored project's Storage API lists,
# on standard output; its reply line goes to the terminal on standard error.
bucket_ids() {
  local code
  code=$(curl -sS -o "$L/$1-buckets.json" --max-time 60 -w '%{http_code}' \
    -H @"$L/nsec.h" "https://$NEW_REF.supabase.co/storage/v1/bucket" 2> "$L/$1-buckets.err")
  rl "${1}_bucket_list_status=${code:-000}" >&2
  jq -r '[.[]?.id] | sort | join(" ")' "$L/$1-buckets.json" 2> /dev/null
  rm -f "$L/$1-buckets.json"
}

if new_wanted N6; then
  step N6 "the buckets and the objects"
  guard_new n6 "$NEW_REF"
  keys_load n6s
  keys_load_new n6
  confirm N6 "Step N6 CREATES the buckets the restored project $NEW_REF lacks and COPIES" \
    "every object of public-assets and private-assets from the throwaway $REF to it."
  HAVE=$(bucket_ids n6a)
  CREATED=
  for B in public-assets private-assets; do
    case " $HAVE " in *" $B "*) continue ;; esac
    [ "$B" = public-assets ] && PUBLIC=true || PUBLIC=false
    jq -n --arg b "$B" --argjson p "$PUBLIC" --argjson l "$BUCKET_LIMIT" \
      '{id: $b, name: $b, public: $p, file_size_limit: $l}' > "$L/n6-bucket.json"
    CODE=$(curl -sS -o "$L/n6-bucket-out.json" --max-time 60 -w '%{http_code}' -X POST \
      -H @"$L/nsec.h" -H 'Content-Type: application/json' --data-binary @"$L/n6-bucket.json" \
      "https://$NEW_REF.supabase.co/storage/v1/bucket" 2> "$L/n6-bucket.err")
    rl "n6_bucket_created=$B status=${CODE:-000}"
    [ "$CODE" = 200 ] || errline n6_bucket_line "$L/n6-bucket-out.json"
    CREATED="$CREATED $B"
  done
  rl "n6_buckets_created=${CREATED# }"
  [ -n "$CREATED" ] || rl "n6_buckets_created=none"
  HAVE=$(bucket_ids n6b)
  rl "n6_buckets=${HAVE:-none}"
  case " $HAVE " in
    *" public-assets "*) case " $HAVE " in *" private-assets "*) X=yes ;; *) X=no ;; esac ;;
    *) X=no ;;
  esac
  rl "n6_buckets_ok=$X"
  gate N6 "the objects" 'n6a_bucket_list_status=200' 'n6b_bucket_list_status=200' 'n6_buckets_ok=yes'
  pg_use n6s "$REF"
  psql -X -w -At -F ' ' > "$L/n6-list.txt" 2> "$L/n6-list.err" <<'SQL'
-- q:object-list
select bucket_id, name, coalesce(metadata->>'mimetype', 'application/octet-stream')
from storage.objects where bucket_id in ('public-assets', 'private-assets')
order by bucket_id, name collate "C";
SQL
  S=$?
  rl "n6_list_exit=$S"
  [ "$S" -ne 0 ] && errline n6_list_line "$L/n6-list.err"
  rl "n6_listed=$(grep -c . "$L/n6-list.txt")"
  gate N6 "the copy" 'n6_list_exit=0' 'n6_listed=[1-9]*'
  mkdir -m 700 "$L/n6-objects"
  T0=$SECONDS
  COPIED=0
  DOWN_FAILED=0
  UP_FAILED=0
  BAD_NAME=0
  while read -r B NAME MIME; do
    case $B in public-assets | private-assets) ;; *) BAD_NAME=$((BAD_NAME + 1)); continue ;; esac
    case $NAME in '' | *..* | *[!A-Za-z0-9._/-]*) BAD_NAME=$((BAD_NAME + 1)); continue ;; esac
    case $MIME in '' | *[!A-Za-z0-9.+/-]*) MIME=application/octet-stream ;; esac
    CODE=$(curl -sS -o "$L/n6-objects/o" --max-time 120 -w '%{http_code}' \
      -H @"$L/sec.h" "https://$REF.supabase.co/storage/v1/object/$B/$NAME" \
      2> /dev/null < /dev/null)
    if [ "$CODE" != 200 ]; then
      DOWN_FAILED=$((DOWN_FAILED + 1))
      [ "$DOWN_FAILED" -le 5 ] && rl "n6_download_failed_object=$B/$NAME status=${CODE:-000}"
      rm -f "$L/n6-objects/o"
      continue
    fi
    CODE=$(curl -sS -o /dev/null --max-time 120 -w '%{http_code}' -X POST \
      -H @"$L/nsec.h" -H "Content-Type: $MIME" -H 'x-upsert: true' \
      --data-binary @"$L/n6-objects/o" \
      "https://$NEW_REF.supabase.co/storage/v1/object/$B/$NAME" 2> /dev/null < /dev/null)
    rm -f "$L/n6-objects/o"
    if [ "$CODE" = 200 ]; then
      COPIED=$((COPIED + 1))
    else
      UP_FAILED=$((UP_FAILED + 1))
      [ "$UP_FAILED" -le 5 ] && rl "n6_upload_failed_object=$B/$NAME status=${CODE:-000}"
    fi
  done < "$L/n6-list.txt"
  rm -rf "$L/n6-objects"
  rl "n6_copied=$COPIED"
  rl "n6_download_failed=$DOWN_FAILED"
  rl "n6_upload_failed=$UP_FAILED"
  rl "n6_bad_names=$BAD_NAME"
  rl "n6_copy_s=$((SECONDS - T0))"
  # What Storage lost: the object deleted after the backup and the object
  # uploaded after it, read on the restored project after the copy.
  LOST=
  X=$(public_get "$NEW_REF" "$(drill_get DRILL_R1_OBJECT)")
  rl "n6_deleted_object_get=$X"
  [ "$X" = 200 ] || LOST="$LOST deleted-object"
  X=$(public_get "$NEW_REF" "$(drill_get DRILL_R2_UPLOADED)")
  rl "n6_uploaded_object_get=$X"
  [ "$X" = 200 ] || LOST="$LOST uploaded-object"
  LOST=${LOST# }
  rl "n6_lost=${LOST:-none}"
  gate N6 "Step N7 (the frontend)" 'n6_copied=[1-9]*' 'n6_upload_failed=0' 'n6_bad_names=0'
fi
end_after N6

# ---- Step N7: the frontend pointed at the restored project ------------------

if new_wanted N7; then
  step N7 "the frontend pointed at the restored project"
  guard_new n7 "$NEW_REF"
  keys_load_new n7
  NEW_E=$(iso_epoch "$(drill_get DRILL_NEW_CONFIRMED_UTC)")
  CODE=$(curl -sS -o "$L/n7-elections.json" --max-time 60 -w '%{http_code}' -H @"$L/npub.h" \
    "https://$NEW_REF.supabase.co/rest/v1/elections?select=name&project_id=eq.$PID&limit=1" \
    2> "$L/n7-elections.err")
  rl "n7_elections_status=${CODE:-000}"
  ENAME=$(jq -r '.[0].name | if type == "object" then (.en // ([.[]] | first))
    elif type == "string" then . else empty end // empty' "$L/n7-elections.json" 2> /dev/null \
    | head -n 1 | cut -c 1-80)
  rm -f "$L/n7-elections.json"
  test -n "$ENAME" && rl "n7_election_name=$ENAME" || rl "n7_election_name=none"
  gate N7 "the build" 'n7_elections_status=200' 'n7_election_name=!none'
  T0=$SECONDS
  (cd "$ROOT" && yarn build --filter=@openvaa/frontend) > "$L/n7-build.log" 2>&1
  S=$?
  rl "n7_build_exit=$S"
  rl "n7_build_s=$((SECONDS - T0))"
  [ "$S" -ne 0 ] && errline n7_build_line "$L/n7-build.log"
  test -f "$ROOT/apps/frontend/build/index.js" && rl "n7_build_output=yes" \
    || rl "n7_build_output=no"
  PORT_N=$(free_port)
  test -n "$PORT_N" && rl "n7_port=$PORT_N" || rl "n7_port=none"
  gate N7 "the server" 'n7_build_exit=0' 'n7_build_output=yes' 'n7_port=[0-9]*'
  BASE=http://127.0.0.1:$PORT_N
  PORT=$PORT_N HOST=127.0.0.1 ORIGIN=$BASE NODE_ENV=production \
    PUBLIC_SUPABASE_URL="https://$NEW_REF.supabase.co" \
    PUBLIC_SUPABASE_PUBLISHABLE_KEY=$NEW_PUB PUBLIC_PROJECT_ID=$PID \
    node "$ROOT/apps/frontend/build/index.js" > "$L/n7-server.log" 2>&1 \
    < /dev/null 3<&- 4>&- 5>&- &
  SERVER_PID=$!
  TRIES=0
  while :; do
    TRIES=$((TRIES + 1))
    CODE=$(curl -sS -L -o "$L/n7-page.html" --max-time 30 -w '%{http_code}' "$BASE/" 2> /dev/null)
    [ "$CODE" = 200 ] && break
    [ "$TRIES" -ge 60 ] && break
    sleep 1
  done
  SERVING_E=$(date -u +%s)
  rl "n7_root_status=${CODE:-000}"
  rl "n7_server_reads=$TRIES"
  if [ "$CODE" = 200 ]; then
    case $NEW_E in
      '' | *[!0-9]*) rl "n7_time_to_serving_s=none" ;;
      *) rl "n7_time_to_serving_s=$((SERVING_E - NEW_E))" ;;
    esac
  else
    rl "n7_time_to_serving_s=none"
  fi
  FOUND_PAGE=
  for PG in / /elections /intro /questions; do
    CODE=$(curl -sS -L -o "$L/n7-page.html" --max-time 60 -w '%{http_code}' "$BASE$PG" 2> /dev/null)
    grep -qF -- "$ENAME" "$L/n7-page.html" 2> /dev/null && N=yes || N=no
    rl "n7_page=$PG status=${CODE:-000} name=$N"
    [ "$CODE" = 200 ] && [ "$N" = yes ] && [ -z "$FOUND_PAGE" ] && FOUND_PAGE=$PG
  done
  rm -f "$L/n7-page.html"
  kill "$SERVER_PID" 2> /dev/null
  wait "$SERVER_PID" 2> /dev/null
  SERVER_PID=
  rl "n7_server_stopped=yes"
  if [ "$(value_of n7_root_status)" = 200 ] && [ -n "$FOUND_PAGE" ]; then
    rl "n7_frontend_ok=yes"
    rl "n7_name_page=$FOUND_PAGE"
  else
    rl "n7_frontend_ok=no"
    errline n7_server_line "$L/n7-server.log"
  fi
  gate N7 "Step N8 (the probe)" 'n7_root_status=200' 'n7_frontend_ok=yes'
fi
end_after N7

# ---- Step N8: the probe against the restored project ------------------------

if new_wanted N8; then
  step N8 "the conformance probe against the restored project"
  guard_new n8 "$NEW_REF"
  keys_load_new n8
  rl "n8_root_names_new=$(yn tfvars_hold "$WT/$SCRATCH/terraform.tfvars" "$NEW_REF" \
    "$(drill_get DRILL_NEW_NAME)")"
  gate N8 "the connection" 'n8_root_names_new=yes'
  # The probe reads the catalog of the project PGUSER names, which an
  # earlier step may have left on the throwaway.
  pg_use n8 "$NEW_REF"
  probe_run n8 "$NEW_PUB"
  gate N8 "Step Z (the deletion)" 'n8_probe_exit=0'
fi
end_after N8

# ---- Step Z: both drill projects deleted ------------------------------------

if want Z; then
  step Z "both drill projects deleted"
  # The refs Z may delete: the drill file's two, and nothing else.
  set -- "$(drill_get DRILL_REF)"
  case $(drill_get DRILL_NEW_REF) in '' | unavailable) ;; *) set -- "$@" "$(drill_get DRILL_NEW_REF)" ;; esac
  rl "z_projects_expected=$#"
  K=0
  TARGETS=
  for R in "$@"; do
    K=$((K + 1))
    if [ "$K" -eq 1 ]; then
      guard "z$K" "$R"
      [ "$R" = "$REF" ] && rl "z${K}_drill_ref=yes" || rl "z${K}_drill_ref=no"
    else
      guard_new "z$K" "$R"
      [ "$R" = "$NEW_REF" ] && rl "z${K}_drill_ref=yes" || rl "z${K}_drill_ref=no"
    fi
    project_get "z$K" "$R"
    rm -f "$L/z$K-project.json"
    rl "z${K}_read_status=$PROJECT_CODE"
    if [ "$PROJECT_CODE" = 404 ]; then
      rl "z${K}_state=absent"
      continue
    fi
    case $PROJECT_NAME in
      openvaa-scratch-drill-[0-9]* | openvaa-scratch-drill-restored-[0-9]*)
        rl "z${K}_name_guard=ok"
        rl "z${K}_name=$PROJECT_NAME"
        ;;
      *)
        rl "z${K}_name_guard=refused"
        printf '\033[1;31m%s\033[0m\n' "A project Z would delete is not named as a drill project; nothing is deleted."
        STOPPED=Z
        exit 1
        ;;
    esac
    gate Z "the next ref" "z${K}_drill_ref=yes" "z${K}_read_status=200"
    TARGETS="$TARGETS $R"
  done
  TARGETS=${TARGETS# }
  confirm Z "Step Z DELETES, irreversibly, the drill projects ${TARGETS:-(none left)}" \
    "(DELETE /v1/projects/{ref}), then removes the scratch state, the drill" \
    "directory $D and the drill's linked work directories."
  for R in $TARGETS; do
    CODE=$(mgmt z-delete DELETE "projects/$R" "$L/z-delete.json")
    rm -f "$L/z-delete.json"
    rl "z_delete=$R status=$CODE"
    case $CODE in 200 | 202 | 204) ;; *) errline z_delete_line "$L/z-delete.err" ;; esac
  done
  DELETED=0
  K=0
  for R in "$@"; do
    K=$((K + 1))
    TRIES=0
    while :; do
      TRIES=$((TRIES + 1))
      project_get "z$K" "$R"
      rm -f "$L/z$K-project.json"
      [ "$PROJECT_CODE" = 404 ] && break
      [ "$PROJECT_STATUS" = REMOVED ] && break
      [ "$TRIES" -ge 40 ] && break
      sleep 15
    done
    if [ "$PROJECT_CODE" = 404 ] || [ "$PROJECT_STATUS" = REMOVED ]; then
      rl "z${K}_after=absent"
      DELETED=$((DELETED + 1))
    else
      rl "z${K}_after=$PROJECT_CODE $PROJECT_STATUS"
    fi
  done
  rl "z_projects_deleted=$DELETED"
  gate Z "the removal" "z_projects_deleted=$#"
  if poller_alive; then
    kill "$(cat "$D/poller.pid")" 2> /dev/null
    rl "z_poller=stopped"
  fi
  for R in "$@"; do
    rm -rf "${ROOT:?}/tmp/supabase-linked/$R"
  done
  rm -rf "$D"
  test -e "$D" && rl "z_drill_dir_removed=no" || rl "z_drill_dir_removed=yes"
  gate Z "the end of the drill" 'z_drill_dir_removed=yes'
fi
end_after Z

DONE=yes
