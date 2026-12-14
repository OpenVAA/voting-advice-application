#!/usr/bin/env bash
# The names sitting of phase 190.1 (plan 11): the two function secrets that
# name the API key entries the Edge Functions read, FUNCTIONS_SECRET_KEY_NAME
# and FUNCTIONS_PUBLISHABLE_KEY_NAME, applied to staging as `default` through
# the staging Supabase root's Terraform, BEFORE the deploy of the functions
# code that requires them (functions on that code answer 500 until both
# exist). With them, and only when plan 03 recorded settings keys
# (ADVISOR_SETTINGS_KEYS in its evidence), the update of the main settings
# resource that changes exactly those keys. After the deploy, a second run
# with --from 7 reads that staging serves the deploy commit and that the
# functions read both kinds of key from the entry `default`.
#
# Run it at the repository root, or from any directory:
#   bash <path to this file> --attempt ID --deploy-commit SHA [--from N] \
#     [--plan-only] [--secrets-file F]
#
# After each step the script checks the named lines against what the step
# must print and goes on by itself when all match; a gate whose lines differ
# stops the sitting. No gate asks, and nothing is retried.
#
# Steps:
#   0  the tools: terraform 1.17, aws, Node 24, jq, curl, git, gh signed in;
#      GODEBUG=asyncpreemptoff=1 is exported before the first Terraform
#      command (the workstation's Terraform is the x86 build under Rosetta).
#      Reads only.
#   1  the target, from the tracked files: the staging Supabase root's
#      project ref, project id, public origin and organisation; the AWS
#      root's account, region and parameter path. The root's
#      terraform.tfvars must set neither functions_secret_key_name nor
#      functions_publishable_key_name (both then take their default,
#      `default`), the module's function-secrets.tf must send both names,
#      and the root and the module must have no uncommitted change. The
#      deploy commit must exist, equal refs/evidence/190.1/deploy, hold no
#      .planning/ path and equal HEAD's tree outside .planning/; its parent
#      is recorded. Plan 03's ADVISOR_SETTINGS_KEYS is read. Reads only.
#   2  the secrets: the access token and the database password (for
#      Terraform in steps 3 to 6, for the probe's catalog connection in step
#      7), from the secrets file or typed without echo. Reads only.
#   3  the AWS session, whose account must be the AWS root's, and the root's
#      other sensitive variables where the runbook keeps them (the SMTP user
#      and password from the dns-mail root's outputs, the identity
#      provider's decryption keys and the callback secret from their
#      parameters); then terraform init of the staging Supabase root with
#      the lock file read-only. Reads only.
#   4  the prechecks, read-only: /api/health serving the deploy commit's
#      parent; no deploy.yml or destroy.yml run queued or running; the key
#      list (api-keys?reveal=false) listing a publishable and a secret key
#      named `default`; the function secrets list (GET secrets, names only):
#      both names absent, or both present (then step 5's plan must read no
#      change and the step records s4_already=yes); and the organisation's
#      plan, recorded and not gated.
#   5  a plan of the root with -detailed-exitcode, saved to the temporary
#      directory. Its JSON, read through a pipe into jq and nowhere else,
#      must show one in-place update of
#      module.supabase.supabase_edge_function_secrets.this whose secret
#      names after equal the names before plus the two, both valued
#      `default` (compared inside jq, never printed), no value of a name
#      already there changed and no name removed. Its other changed
#      attribute may be only secret_digests, the provider's computed map of
#      each secret's name to the SHA-256 of its value, and only when that
#      map gains exactly the two names and no digest already there changes
#      (or the map is known only after the apply); plus, only when
#      ADVISOR_SETTINGS_KEYS is not none, one in-place update of
#      module.supabase.supabase_settings.this whose only changed attribute
#      is auth and whose changed auth keys are exactly those keys. Anything
#      else stops the sitting before the apply.
#   6  WRITES, only after y: terraform apply of the saved plan of step 5,
#      then a fresh plan with -detailed-exitcode, which must exit 0, and the
#      function secrets list read again, which must hold both names. The
#      step ends with next=push. Under s4_already=yes nothing is applied.
#   7  read-only, only with --from 7, after the deploy: /api/health serving
#      the deploy commit; up to 12 rounds, ten seconds apart, of two calls
#      of account-access with the served publishable key and a read of the
#      [api-keys] lines through GET analytics/endpoints/logs, until both
#      kinds read `entry default`. A function logs a kind only when it reads
#      that key: check-code reads the code with the secret key and never
#      the publishable key, so the second call is a confirm-address whose
#      bearer token is the publishable key, which the function reads the
#      caller with (the publishable key) and refuses as unauthenticated
#      before anything else is read or written. The lines are recorded as
#      log_line= (names only) with log_source=api, or
#      log_source=unreadable when the route does not serve the read. Then
#      the conformance probe with its key-model note, on the catalog
#      connection deploy.yml uses: the session pooler's host from the
#      staging environment's SUPABASE_POOLER_HOST variable (never
#      recorded), port 5432, user postgres.<ref>, verify-full against the
#      Supabase root certificate, the database password; the PG* variables
#      reach the probe's process alone.
#
# --from N (1 to 7): N up to 6 runs steps 0 to 6, the read-only steps again
# and the apply only of the plan step 5 saves in the same run. --from 7
# runs steps 0, 1, 2 and 7, and writes nothing.
#
# --plan-only runs steps 0 to 5 and ends after step 5's gate with
# next=apply: the plan is read and gated, and nothing is applied.
#
# --secrets-file F runs the sitting unattended: the access token and the
# database password come from F (NAME=value lines, mode 600 or 400, never
# inside the tree unless Git ignores it, read only through secret_from_file),
# and the write confirmation is answered y.
#
# Secrets live only in this script's process and reach a command only
# through its environment or a mode-600 file in a umask 077 temporary
# directory; none is printed. The saved plan holds sensitive values and
# lives only in that directory. The clean-up runs on every exit, an
# interrupt too: the temporary directory is removed, and the reply is
# printed, copied to the clipboard, and saved to
# tmp/190.1/names-reply-<attempt>-<UTC time>.txt (Git ignores tmp/).
#
# SITTING_TTY and SITTING_ROOT replace the terminal and the repository root
# for the self-test; an operator sets neither.

usage() {
  echo "usage: bash $0 --attempt ID --deploy-commit SHA [--from N] [--plan-only]" >&2
  echo "         [--secrets-file F]" >&2
  exit 2
}

ATTEMPT=
DEPLOY=
FROM=1
SECRETS_FILE=
PLAN_ONLY=no
while [ $# -gt 0 ]; do
  if [ "$1" = --plan-only ]; then
    PLAN_ONLY=yes
    shift
    continue
  fi
  [ $# -ge 2 ] || usage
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
case $DEPLOY in '' | *[!0-9a-f]*) usage ;; esac
case $FROM in
  [1-7]) ;;
  *) echo "--from takes a step from 1 to 7" >&2; exit 2 ;;
esac
[ "$PLAN_ONLY" = yes ] && [ "$FROM" -gt 5 ] \
  && { echo "--plan-only goes with --from 5 or lower" >&2; exit 2; }

# want K: whether step K runs on this invocation.
want() {
  case $1 in
    0 | 1 | 2) return 0 ;;
    7) [ "$FROM" = 7 ] ;;
    *) [ "$FROM" -le 6 ] ;;
  esac
}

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
FS_FILE=$MODULE/function-secrets.tf
CA=infra/certs/supabase-root-2021-ca.crt
ADVISOR=.planning/workstreams/deployment/phases/190.1-address-tech-debt-key-rotation-security-advisories/evidence/190.1-03-advisor.md
EVIDENCE_REF=refs/evidence/190.1/deploy
FS_ADDR=module.supabase.supabase_edge_function_secrets.this
SET_ADDR=module.supabase.supabase_settings.this
NAME_P=FUNCTIONS_PUBLISHABLE_KEY_NAME
NAME_S=FUNCTIONS_SECRET_KEY_NAME
API=https://api.supabase.com/v1
REPLY_DIR=$ROOT/tmp/190.1
REPLY_BASE=names-reply

# Only the values this script sets reach Terraform and the probe.
for v in $(compgen -e); do
  case $v in
    SUPABASE_* | TF_VAR_* | TF_CLI_ARGS* | PG*) unset "$v" ;;
  esac
done

L=$(mktemp -d "${TMPDIR:-/tmp}/openvaa-sitting.XXXXXX") || exit 2
: > "$L/reply.txt"
: > "$L/empty.pgpass"
CUR=0
STOPPED=
DONE=
TOKEN=
DB_PASS=
SMTP_USER=
SMTP_PASS=
IDP_JWKS=
CALLBACK_VALUE=
PUB_KEY=
POOLER_HOST=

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
  x=$(scrub "$2" | grep -m 1 -E '^(│ )?Error ')
  [ -n "$x" ] && x="$x $(scrub "$2" | grep -A 12 -m 1 -E '^(│ )?Error ' | sed -n '2,13p' | sed 's/^│ *//' | grep -v '^ *$' | tr '\n' ' ' | cut -c1-400)"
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
# on. Its line is s<STEP>_confirmed.
confirm() {
  local step=$1 ans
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
    rl "s${step}_confirmed=yes"
  else
    rl "s${step}_confirmed=no"
    STOPPED=$step
    exit 1
  fi
}

finish() {
  trap - EXIT INT TERM
  exec 1>&4 2>&5
  [ -z "$STOPPED" ] && [ "$DONE" != yes ] && STOPPED=$CUR
  local body gone=no stamp reply n=1
  unset TOKEN DB_PASS SMTP_USER SMTP_PASS IDP_JWKS CALLBACK_VALUE PUB_KEY \
    POOLER_HOST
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

# copy_lines PREFIX FILE: the lines of FILE that begin PREFIX, as reply
# lines.
copy_lines() {
  local x
  grep "^$1" "$2" > "$L/copy.txt" 2> /dev/null
  while IFS= read -r x; do rl "$x"; done < "$L/copy.txt"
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
# no-op, their addresses and actions; for the function secrets, the
# attributes that change, the names added and removed, the names already
# there whose value changes, and whether every added name is valued
# `default`; for the main settings resource, the attributes that change and
# the keys of its auth and api JSON whose value changes, with the after
# value of a changed auth key printed only when it is a boolean or a number.
# Only names, booleans and numbers are printed.
FACTS_JQ='
def obj: if type == "object" then . else {} end;
def jobj($v): if ($v | type) == "string" then (try ($v | fromjson) catch null)
  elif ($v | type) == "object" then $v else null end;
def secs($s): if ($s | type) == "array"
  then ($s | map(select(type == "object" and has("name")))
    | map({key: (.name | tostring), value: .value}) | from_entries)
  else null end;
def attrs($ch): ($ch.before | obj) as $b | ($ch.after | obj) as $f
  | ($ch.after_unknown | obj) as $u
  | [($b + $f + $u) | keys[] | select($b[.] != $f[.] or $u[.] == true)] | unique;
def differ($b; $f): if ($b | type) != "object" or ($f | type) != "object"
  then "unread"
  else ([($b + $f) | keys[] | select($b[.] != $f[.])] | unique
    | if length == 0 then "none" else join(",") end) end;
def csv: if length == 0 then "none" else join(",") end;
([.resource_changes[]? | select(.change.actions != ["no-op"])]
  | sort_by(.address)) as $c
| ([.resource_changes[]? | select(.address == $fs)][0]) as $r
| ([.resource_changes[]? | select(.address == $st)][0]) as $t
| (if $r == null then null else secs($r.change.before | obj | .secrets) end) as $b
| (if $r == null then null else secs($r.change.after | obj | .secrets) end) as $f
| (if $b == null or $f == null then null
    else [$f | keys[] | . as $k | select(($b | has($k)) | not)] end) as $added
| "\($p)_changed_resources=\($c | length)",
  "\($p)_changed_address=\(if ($c | length) == 0 then "none"
    else ($c | map(.address) | join(" ")) end)",
  "\($p)_actions=\(if ($c | length) == 0 then "none"
    else ($c | map(.change.actions | join("-")) | join(" ")) end)",
  "\($p)_fs_changed_attributes=\(if $r == null then "absent"
    else (attrs($r.change) | csv) end)",
  "\($p)_names_added=\(if $added == null then "unread" else ($added | csv) end)",
  "\($p)_names_removed=\(if $added == null then "unread"
    else ([$b | keys[] | . as $k | select(($f | has($k)) | not)] | csv) end)",
  "\($p)_values_changed=\(if $added == null then "unread"
    else ([$b | keys[] | . as $k | select(($f | has($k)) and $b[$k] != $f[$k])] | csv) end)",
  "\($p)_added_default=\(if $added == null then "unread"
    elif ($added | length) == 0 then "none"
    elif ([$added[] | $f[.]] | all(. == "default")) then "yes" else "no" end)",
  (if $r == null then empty
   else ($r.change.before | obj | .secret_digests) as $db
   | ($r.change.after | obj | .secret_digests) as $da
   | (($r.change.after_unknown | obj | .secret_digests) == true) as $du
   | (if $du then "unknown"
      elif ($db | type) != "object" or ($da | type) != "object" then "unread"
      else null end) as $nd
   | "\($p)_digest_names_added=\($nd // ([$da | keys[] | . as $k
       | select(($db | has($k)) | not)] | csv))",
     "\($p)_digest_names_removed=\($nd // ([$db | keys[] | . as $k
       | select(($da | has($k)) | not)] | csv))",
     "\($p)_digest_values_changed=\($nd // ([$db | keys[] | . as $k
       | select(($da | has($k)) and $db[$k] != $da[$k])] | csv))"
   end),
  "\($p)_settings_changed_attributes=\(if $t == null then "absent"
    else (attrs($t.change) | csv) end)",
  "\($p)_settings_auth_changed=\(if $t == null then "absent"
    else differ(jobj($t.change.before | obj | .auth);
      jobj($t.change.after | obj | .auth)) end)",
  "\($p)_settings_api_changed=\(if $t == null then "absent"
    else differ(jobj($t.change.before | obj | .api);
      jobj($t.change.after | obj | .api)) end)",
  (if $t == null then empty
   else (jobj($t.change.before | obj | .auth)) as $ab
   | (jobj($t.change.after | obj | .auth)) as $af
   | if ($ab | type) != "object" or ($af | type) != "object" then empty
     else ($ab + $af) | keys[] | select($ab[.] != $af[.]) as $k
       | "\($p)_settings_auth_after=\($k) \(if ($af[$k] | type) == "boolean"
           or ($af[$k] | type) == "number" then ($af[$k] | tostring)
           elif $af[$k] == null then "absent" else "(not printed)" end)"
     end end)'

# plan_facts PREFIX PLANFILE: the facts of a saved plan as reply lines. The
# JSON goes through the pipe into jq and is never printed or kept.
plan_facts() {
  local p=$1 s1 s2
  tf show -json "$2" 2> "$L/$p-show.err" \
    | jq -r --arg fs "$FS_ADDR" --arg st "$SET_ADDR" --arg p "$p" "$FACTS_JQ" \
      > "$L/$p-facts.txt" 2> "$L/$p-jq.err"
  s1=${PIPESTATUS[0]} s2=${PIPESTATUS[1]}
  rl "${p}_show_exit=$s1"
  [ "$s1" -ne 0 ] && errline "${p}_show_line" "$L/$p-show.err"
  rl "${p}_facts_exit=$s2"
  [ "$s2" -ne 0 ] && errline "${p}_facts_line" "$L/$p-jq.err"
  copy_lines "${p}_" "$L/$p-facts.txt"
  rm -f "$L/$p-facts.txt"
}

# mgmt_get PREFIX PATH OUT: a GET of the Management API under /v1 into OUT;
# prints the status and keeps curl's error output in $L/PREFIX.err.
mgmt_get() {
  local code
  code=$(curl -sS -o "$3" --max-time 30 -w '%{http_code}' -H @"$L/mgmt.h" \
    "$API/$2" 2> "$L/$1.err")
  printf '%s' "${code:-000}"
}

# secret_names PREFIX: the function secrets list, names only, sorted, in
# $L/PREFIX-names.txt; PREFIX_secrets_status= and, on a failure,
# PREFIX_secrets_line=.
secret_names() {
  local p=$1 code
  code=$(mgmt_get "$p-secrets" "projects/$REF/secrets" "$L/$p-secrets.json")
  rl "${p}_secrets_status=$code"
  if [ "$code" = 200 ] && jq -r '.[] | select(type == "object") | .name // empty' \
      "$L/$p-secrets.json" 2> /dev/null | LC_ALL=C sort -u > "$L/$p-names.txt"; then
    :
  else
    : > "$L/$p-names.txt"
    if [ -s "$L/$p-secrets.err" ]; then
      errline "${p}_secrets_line" "$L/$p-secrets.err"
    else
      errline "${p}_secrets_line" "$L/$p-secrets.json"
    fi
  fi
  rm -f "$L/$p-secrets.json"
}

has_name() { grep -qxF "$1" "$L/$2-names.txt"; }

# names_state PREFIX: absent, present or partial, for the two names.
names_state() {
  local a b
  a=$(yn has_name "$NAME_P" "$1")
  b=$(yn has_name "$NAME_S" "$1")
  case $a$b in
    nono) echo absent ;;
    yesyes) echo present ;;
    *) echo partial ;;
  esac
}

served_key() {
  sed -nE 's/^[[:space:]]*env: (\{.*\})[[:space:]]*,?[[:space:]]*$/\1/p' "$1" \
    2> /dev/null | head -n 1 | jq -r '.PUBLIC_SUPABASE_PUBLISHABLE_KEY // ""' \
    2> /dev/null
}

# health PREFIX: /api/health, as PREFIX_health_status=; the served build in
# BUILD.
health() {
  local code s
  code=$(curl -sS -o "$L/$1-health.json" --max-time 20 -w '%{http_code}' \
    "$ORIGIN/api/health" 2> "$L/$1-health.err")
  s=$?
  rl "${1}_health_status=${code:-000}"
  [ "$s" -ne 0 ] && errline "${1}_health_line" "$L/$1-health.err"
  BUILD=$(jq -r '.build // ""' "$L/$1-health.json" 2> /dev/null)
  rm -f "$L/$1-health.json"
}

# fn_code HEADERFILE BODYFILE NAME: one call of account-access with the
# headers in HEADERFILE and the JSON body in BODYFILE; prints the HTTP
# status.
fn_code() {
  local code
  code=$(curl -sS -o "$L/$3.json" --max-time 30 -w '%{http_code}' -X POST \
    -H @"$1" -H 'Content-Type: application/json' \
    --data-binary @"$2" "$FN_URL" 2> "$L/$3.err")
  printf '%s' "${code:-000}"
}

# log_read PREFIX START: the [api-keys] lines the functions logged since
# START (epoch seconds), read through the logs route, as "kind variable
# entry" lines in $L/PREFIX-log.txt (entry - for a line with no entry). Sets
# LOG_READ=yes when the route served the read.
log_read() {
  local p=$1 code s e
  s=$(date -u -r "$2" +%Y-%m-%dT%H:%M:%SZ)
  e=$(date -u -r $(($(date -u +%s) + 60)) +%Y-%m-%dT%H:%M:%SZ)
  code=$(curl -sS -G -o "$L/$p-logs.json" --max-time 30 -w '%{http_code}' \
    -H @"$L/mgmt.h" "$API/projects/$REF/analytics/endpoints/logs" \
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

# ---- Step 0: the tools ------------------------------------------------------

step 0 "the tools"
export GODEBUG=asyncpreemptoff=1
[ "$FROM" -gt 1 ] && rl "s0_resumed_from=$FROM"
TF_VERSION=$(terraform version 2> /dev/null | head -n 1 | sed -n 's/^Terraform //p')
rl "s0_terraform=${TF_VERSION:-none}"
rl "s0_godebug=$GODEBUG"
NODE_MAJOR=$(node --version 2> /dev/null | cut -d. -f1)
rl "s0_node=${NODE_MAJOR:-none}"
for t in aws jq curl git; do
  command -v "$t" > /dev/null && rl "s0_$t=yes" || rl "s0_$t=no"
done
gh auth status > /dev/null 2>&1 && rl "s0_gh_signed_in=yes" \
  || rl "s0_gh_signed_in=no"
printf '%s' "$ATTEMPT" | grep -Eq '^[0-9]{8}T[0-9]{6}Z[.][0-9a-f]{4,40}$' \
  && rl "s0_attempt_shape=ok" || rl "s0_attempt_shape=bad"
is_sha "$DEPLOY" && rl "s0_deploy_commit_shape=ok" || rl "s0_deploy_commit_shape=bad"
rl "s0_unattended=$UNATTENDED"
[ "$PLAN_ONLY" = yes ] && rl "s0_plan_only=yes"
gate 0 "Step 1 (the target)" \
  's0_terraform=v1.17.*' 's0_godebug=asyncpreemptoff=1' 's0_node=v24' \
  's0_aws=yes' 's0_jq=yes' 's0_curl=yes' 's0_git=yes' 's0_gh_signed_in=yes' \
  's0_attempt_shape=ok' 's0_deploy_commit_shape=ok'

# ---- Step 1: the target -----------------------------------------------------

step 1 "the target, the deploy commit and the root's state of record"
REF=$(tfvar project_ref "$SB_VARS")
PID=$(tfvar public_project_id "$SB_VARS")
ORIGIN=$(tfvar public_origin "$SB_VARS")
ORG=$(tfvar organization_id "$SB_VARS")
ACCOUNT_WANT=$(tfvar aws_account_id "$AWS_VARS")
REGION=$(tfvar aws_region "$AWS_VARS")
PARAMETER_PATH=$(tfvar parameter_path "$AWS_VARS")
FN_URL="https://$REF.supabase.co/functions/v1/account-access"
rl "s1_project_ref=${REF:-none}"
rl "s1_project_id=${PID:-none}"
rl "s1_public_origin=${ORIGIN:-none}"
rl "s1_organization=${ORG:-none}"
rl "s1_region=${REGION:-none}"
rl "s1_parameter_path=${PARAMETER_PATH:-none}"
test -n "$ACCOUNT_WANT" && rl "s1_account_read=yes" || rl "s1_account_read=no"
if grep -Eq '^[[:space:]]*functions_(secret|publishable)_key_name[[:space:]]*=' \
  "$SB_VARS" 2> /dev/null; then
  rl "s1_tfvars_names=set"
else
  rl "s1_tfvars_names=absent"
fi
N=0
for n in "$NAME_S" "$NAME_P"; do
  grep -q "name = \"$n\"" "$FS_FILE" 2> /dev/null && N=$((N + 1))
done
rl "s1_module_names_sent=$N"
git -C "$ROOT" status --porcelain -- "$T" "$MODULE" > "$L/s1-status.out" \
  2> "$L/s1-status.err"
S=$?
rl "s1_status_exit=$S"
[ "$S" -ne 0 ] && errline s1_status_line "$L/s1-status.err"
[ "$S" -eq 0 ] && [ ! -s "$L/s1-status.out" ] && rl "s1_tree_clean=yes" \
  || rl "s1_tree_clean=no"
HEAD_SHA=$(git -C "$ROOT" rev-parse HEAD 2> /dev/null)
is_sha "$HEAD_SHA" && rl "s1_head=$HEAD_SHA" || rl "s1_head=none"
if git -C "$ROOT" cat-file -e "$DEPLOY^{commit}" 2> /dev/null; then
  rl "s1_deploy_commit_present=yes"
  rl "s1_deploy_commit=$DEPLOY"
  [ "$(git -C "$ROOT" rev-parse -q --verify "$EVIDENCE_REF" 2> /dev/null)" = "$DEPLOY" ] \
    && rl "s1_evidence_ref=equal" || rl "s1_evidence_ref=differs"
  PARENT=$(git -C "$ROOT" rev-parse -q --verify "$DEPLOY^1" 2> /dev/null)
  is_sha "$PARENT" && rl "s1_parent_sha=$PARENT" || rl "s1_parent_sha=none"
  rl "s1_deploy_planning_paths=$(git -C "$ROOT" ls-tree -r --name-only "$DEPLOY" \
    2> /dev/null | grep -c '^\.planning/')"
  git -C "$ROOT" diff --quiet HEAD "$DEPLOY" -- . ':!.planning' 2> /dev/null \
    && rl "s1_deploy_tree_ok=yes" || rl "s1_deploy_tree_ok=no"
else
  rl "s1_deploy_commit_present=no"
fi
SETTINGS_KEYS=$(sed -n 's/^ADVISOR_SETTINGS_KEYS=//p' "$ADVISOR" 2> /dev/null | tail -n 1)
SETTINGS_KEYS=$(printf '%s' "$SETTINGS_KEYS" | tr ',' '\n' | grep -E '^[a-z_][a-z0-9_]*$' \
  | LC_ALL=C sort -u | paste -s -d, -)
[ -n "$SETTINGS_KEYS" ] || SETTINGS_KEYS=none
rl "s1_advisor_settings=$SETTINGS_KEYS"
gate 1 "Step 2 (the secrets)" \
  's1_project_ref=cofbsatfrdysyphajsky' \
  's1_project_id=00000000-0000-0000-0000-000000000001' \
  's1_public_origin=https://staging.openvaa.org' 's1_organization=?*' \
  's1_region=eu-north-1' 's1_parameter_path=/openvaa/staging/frontend' \
  's1_account_read=yes' 's1_tfvars_names=absent' 's1_module_names_sent=2' \
  's1_status_exit=0' 's1_tree_clean=yes' 's1_head=[0-9a-f]*' \
  's1_deploy_commit_present=yes' 's1_evidence_ref=equal' 's1_parent_sha=[0-9a-f]*' \
  's1_deploy_planning_paths=0' 's1_deploy_tree_ok=yes'

# ---- Step 2: the secrets ----------------------------------------------------

step 2 "the secrets"
WANT_N=2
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
gate 2 "the next step" "s2_secrets_read=$WANT_N" 's2_token_shape=ok'

# ---- Step 3: the AWS session and the root's inputs --------------------------
if want 3; then

step 3 "the AWS session, the root's other inputs and terraform init"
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
  's3_account_read_exit=0' 's3_account_ok=yes' 's3_dns_mail_init_exit=0' \
  's3_smtp_output_exit=0' 's3_smtp_read=yes' 's3_identity_read_exit=0' \
  's3_identity_values_read=yes' 's3_init_exit=0'

fi

# ---- Step 4: the prechecks, read-only ---------------------------------------
if want 4; then

step 4 "the prechecks, read-only"
health s4
[ -n "$BUILD" ] && [ "$BUILD" = "$PARENT" ] && rl "s4_served_build=parent" \
  || { [ -n "$BUILD" ] && [ "$BUILD" = "$DEPLOY" ] && rl "s4_served_build=deploy" \
    || rl "s4_served_build=other"; }
for w in deploy destroy; do
  gh run list --workflow "$w.yml" --json status --limit 20 \
    > "$L/s4-$w-runs.json" 2> "$L/s4-$w-runs.err"
  S=$?
  rl "s4_${w}_runs_read_exit=$S"
  [ "$S" -ne 0 ] && errline "s4_${w}_runs_line" "$L/s4-$w-runs.err"
  rl "s4_${w}_runs_active=$(jq '[.[] | select(.status != "completed")] | length' \
    "$L/s4-$w-runs.json" 2> /dev/null || echo unread)"
done
CODE=$(mgmt_get s4-keys "projects/$REF/api-keys?reveal=false" "$L/s4-keys.json")
rl "s4_keys_status=$CODE"
for k in publishable secret; do
  jq -e --arg t "$k" 'any(.[]?; type == "object" and .type == $t and .name == "default")' \
    "$L/s4-keys.json" > /dev/null 2>&1 && rl "s4_${k}_default_listed=yes" \
    || rl "s4_${k}_default_listed=no"
done
[ "$CODE" = 200 ] || errline s4_keys_line "$L/s4-keys.json"
rm -f "$L/s4-keys.json"
secret_names s4
rl "s4_names_count=$(grep -c . "$L/s4-names.txt")"
rl "s4_names_state=$(names_state s4)"
CODE=$(mgmt_get s4-org "organizations/$ORG" "$L/s4-org.json")
PLAN_NAME=$(jq -r '.plan // "unread"' "$L/s4-org.json" 2> /dev/null | tr -cd 'a-z_' | cut -c1-30)
[ "$CODE" = 200 ] || PLAN_NAME=unread
rl "s4_org_plan=${PLAN_NAME:-unread}"
rm -f "$L/s4-org.json"
gate 4 "Step 5 (the plan)" \
  's4_health_status=200' 's4_served_build=parent' 's4_deploy_runs_read_exit=0' \
  's4_deploy_runs_active=0' 's4_destroy_runs_read_exit=0' 's4_destroy_runs_active=0' \
  's4_keys_status=200' 's4_publishable_default_listed=yes' \
  's4_secret_default_listed=yes' 's4_secrets_status=200' \
  's4_names_state=absent|present'

fi

# ---- Step 5: the plan -------------------------------------------------------
if want 5; then

step 5 "the plan of the root, gated to the two names"
tf plan -input=false -no-color -lock-timeout=60s -detailed-exitcode \
  -out="$L/names.tfplan" > "$L/s5-plan.log" 2>&1
S=$?
rl "s5_plan_exit=$S"
case $S in
  0 | 2) plan_facts s5 "$L/names.tfplan" ;;
  *) errline s5_plan_line "$L/s5-plan.log" ;;
esac
if [ "$(value_of s4_names_state)" = present ] && [ "$S" -eq 2 ] \
  && [ "$SETTINGS_KEYS" != none ] \
  && [ "$(value_of s5_changed_address)" = "$SET_ADDR" ]; then
  # Both names are present and only the settings keys remain: an apply whose
  # secrets half landed and whose settings half did not.
  set -- 's5_plan_exit=2' 's5_show_exit=0' 's5_facts_exit=0' \
    's5_changed_resources=1' "s5_changed_address=$SET_ADDR" 's5_actions=update' \
    's5_fs_changed_attributes=none' 's5_names_added=none' 's5_names_removed=none' \
    's5_values_changed=none' 's5_settings_changed_attributes=auth' \
    "s5_settings_auth_changed=$SETTINGS_KEYS" 's5_settings_api_changed=none'
elif [ "$(value_of s4_names_state)" = present ]; then
  [ "$S" -eq 0 ] && rl "s4_already=yes"
  set -- 's5_plan_exit=0' 's5_show_exit=0' 's5_facts_exit=0' \
    's5_changed_resources=0' 's4_already=yes'
else
  set -- 's5_plan_exit=2' 's5_show_exit=0' 's5_facts_exit=0' \
    "s5_names_added=$NAME_P,$NAME_S" 's5_names_removed=none' \
    's5_values_changed=none' 's5_added_default=yes'
  # secret_digests is computed from the secrets; it may change only by the
  # two names, with every digest already there unchanged.
  if [ "$(value_of s5_fs_changed_attributes)" = secret_digests,secrets ]; then
    set -- "$@" 's5_fs_changed_attributes=secret_digests,secrets' \
      "s5_digest_names_added=$NAME_P,$NAME_S|unknown" \
      's5_digest_names_removed=none|unknown' 's5_digest_values_changed=none|unknown'
  else
    set -- "$@" 's5_fs_changed_attributes=secrets'
  fi
  if [ "$SETTINGS_KEYS" != none ] \
    && [ "$(value_of s5_changed_address)" = "$FS_ADDR $SET_ADDR" ]; then
    set -- "$@" 's5_changed_resources=2' 's5_actions=update update' \
      's5_settings_changed_attributes=auth' \
      "s5_settings_auth_changed=$SETTINGS_KEYS" 's5_settings_api_changed=none'
  else
    set -- "$@" 's5_changed_resources=1' "s5_changed_address=$FS_ADDR" \
      's5_actions=update'
  fi
fi
gate 5 "Step 6 (WRITES the two names)" "$@"
if [ "$PLAN_ONLY" = yes ]; then
  rm -f "$L/names.tfplan"
  echo "  --plan-only: nothing is applied."
  rl "next=apply"
  CUR=6
  DONE=yes
  exit 0
fi

fi

# ---- Step 6: the apply ------------------------------------------------------
if want 6; then

step 6 "the two names applied, by the apply of the saved plan"
if [ "$(value_of s4_already)" = yes ]; then
  echo "  Both names are present and the plan holds no change; nothing is"
  echo "  applied."
  set -- 's4_already=yes'
else
  confirm 6 "Step 6 WRITES to staging: terraform apply of the plan step 5 saved" \
    "and checked, which adds the function secrets $NAME_S and" \
    "$NAME_P, both valued default, and changes no other" \
    "secret; with them, when plan 03 recorded settings keys, the auth" \
    "settings $SETTINGS_KEYS. The functions staging runs now do not read the" \
    "two names."
  tf apply -input=false -no-color -lock-timeout=60s "$L/names.tfplan" \
    > "$L/s6-apply.log" 2>&1
  S=$?
  rl "s6_apply_exit=$S"
  [ "$S" -ne 0 ] && errline s6_apply_line "$L/s6-apply.log"
  set -- 's6_confirmed=yes' 's6_apply_exit=0'
fi
rm -f "$L/names.tfplan"
tf plan -input=false -no-color -lock-timeout=60s -detailed-exitcode \
  > "$L/s6-after.log" 2>&1
S=$?
rl "s6_plan_after_exit=$S"
[ "$S" -ne 0 ] && [ "$S" -ne 2 ] && errline s6_plan_after_line "$L/s6-after.log"
secret_names s6
rl "s6_names_after=$(paste -s -d, - < "$L/s6-names.txt")"
rl "s6_names_state=$(names_state s6)"
gate 6 "the push of the deploy commit" "$@" 's6_plan_after_exit=0' \
  's6_secrets_status=200' 's6_names_state=present'
rl "next=push"
CUR=7
DONE=yes
exit 0

fi

# ---- Step 7: after the deploy, read-only ------------------------------------
if want 7; then

step 7 "after the deploy: the served build, the named entries and the probe"
health s7
[ -n "$BUILD" ] && [ "$BUILD" = "$DEPLOY" ] && rl "s7_served_build_ok=yes" \
  || rl "s7_served_build_ok=no"
CODE=$(curl -sS -L -o "$L/s7-page.html" --max-time 20 -w '%{http_code}' \
  "$ORIGIN/" 2> "$L/s7-page.err")
rl "s7_page_status=${CODE:-000}"
PUB_KEY=$(served_key "$L/s7-page.html")
rm -f "$L/s7-page.html"
case $PUB_KEY in
  sb_publishable_?*) rl "s7_served_shape=publishable" ;;
  '') rl "s7_served_shape=empty" ;;
  *) rl "s7_served_shape=other" ;;
esac
printf 'apikey: %s\nAuthorization: Bearer %s\n' "$PUB_KEY" "$PUB_KEY" > "$L/pub.h"
jq -n --arg pid "$PID" \
  '{operation: "check-code", project_id: $pid, code: "names-sitting-check"}' \
  > "$L/check-body.json"
jq -n --arg pid "$PID" \
  '{operation: "confirm-address", project_id: $pid,
    email: "names-sitting@example.invalid", locale: "en"}' \
  > "$L/confirm-body.json"
{
  echo "select timestamp, event_message"
  echo "from logs"
  echo "where source = 'function_logs'"
  echo "  and event_message like '%[api-keys]%'"
  echo "order by timestamp desc"
  echo "limit 200"
} > "$L/logs.sql"
START=$(($(date -u +%s) - 21600))
TRIES=0
X5=0
FIRST=
CONFIRM_FIRST=
while :; do
  TRIES=$((TRIES + 1))
  CODE=$(fn_code "$L/pub.h" "$L/check-body.json" s7-fn)
  [ -n "$FIRST" ] || FIRST=$CODE
  case $CODE in 5[0-9][0-9]) X5=$((X5 + 1)) ;; esac
  [ "$TRIES" = 1 ] && case $CODE in 5[0-9][0-9]) errline s7_access_line "$L/s7-fn.json" ;; esac
  rm -f "$L/s7-fn.json"
  CCODE=$(fn_code "$L/pub.h" "$L/confirm-body.json" s7-confirm)
  [ -n "$CONFIRM_FIRST" ] || CONFIRM_FIRST=$CCODE
  case $CCODE in 5[0-9][0-9]) X5=$((X5 + 1)) ;; esac
  [ "$TRIES" = 1 ] && case $CCODE in
    5[0-9][0-9]) errline s7_confirm_line "$L/s7-confirm.json" ;;
  esac
  rm -f "$L/s7-confirm.json"
  log_read s7 "$START"
  [ "$LOG_READ" = yes ] || break
  grep -qxF "publishable SUPABASE_PUBLISHABLE_KEYS default" "$L/s7-log.txt" \
    && grep -qxF "secret SUPABASE_SECRET_KEYS default" "$L/s7-log.txt" && break
  [ "$TRIES" -ge 12 ] && break
  sleep 10
done
rl "check_code_status=$FIRST"
rl "s7_confirm_status=$CONFIRM_FIRST"
rl "s7_access_status=$CODE"
rl "s7_access_5xx=$X5"
rl "s7_log_status=$LOG_STATUS"
rl "s7_log_tries=$TRIES"
if [ "$LOG_READ" = yes ]; then
  rl "log_source=api"
  while read -r k v n; do
    if [ "$n" = - ]; then
      rl "log_line=[api-keys] the $k key is read from $v"
    else
      rl "log_line=[api-keys] the $k key is read from $v entry $n"
    fi
  done < "$L/s7-log.txt"
  if grep -qxF "publishable SUPABASE_PUBLISHABLE_KEYS default" "$L/s7-log.txt" \
    && grep -qxF "secret SUPABASE_SECRET_KEYS default" "$L/s7-log.txt"; then
    rl "s7_log_entry_seen=yes"
    rl "names_deployed=default"
  else
    rl "s7_log_entry_seen=no"
    rl "names_deployed=not-seen"
  fi
  rl "s7_log_legacy=$(awk '$2 == "SUPABASE_ANON_KEY" || $2 == "SUPABASE_SERVICE_ROLE_KEY" { n++ }
    END { print n + 0 }' "$L/s7-log.txt")"
  set -- 's7_log_entry_seen=yes'
else
  rl "log_source=unreadable"
  rl "names_deployed=unread"
  errline s7_log_line "$L/s7-log.err"
  set --
fi
# The probe's catalog connection, as deploy.yml makes it: the session
# pooler, verify-full against the Supabase root, the password in the
# environment of the probe's process alone.
POOLER_HOST=$(gh variable get SUPABASE_POOLER_HOST --env staging 2> "$L/s7-gh.err")
S=$?
rl "s7_pooler_read_exit=$S"
[ "$S" -ne 0 ] && errline s7_pooler_line "$L/s7-gh.err"
case $POOLER_HOST in
  *.pooler.supabase.com) rl "s7_pooler_host_read=yes" ;;
  *) rl "s7_pooler_host_read=no"; POOLER_HOST= ;;
esac
test -s "$ROOT/$CA" && rl "s7_root_present=yes" || rl "s7_root_present=no"
if [ -n "$POOLER_HOST" ]; then
  SUPABASE_ACCESS_TOKEN=$TOKEN SUPABASE_PUBLISHABLE_KEY=$PUB_KEY \
    PGHOST=$POOLER_HOST PGPORT=5432 PGUSER="postgres.$REF" PGDATABASE=postgres \
    PGSSLMODE=verify-full PGSSLROOTCERT="$ROOT/$CA" PGCONNECT_TIMEOUT=10 \
    PGPASSFILE="$L/empty.pgpass" PGPASSWORD=$DB_PASS \
    node infra/scripts/probe-hosted.mjs --root "$T" \
    > "$L/s7-probe.out" 2> "$L/s7-probe.err"
  S=$?
else
  : > "$L/s7-probe.out"
  echo "the probe was not run: no pooler host" > "$L/s7-probe.err"
  S=2
fi
rl "s7_probe_exit=$S"
rl "s7_probe_passed=$(grep -c '^PASS ' "$L/s7-probe.out")"
rl "s7_probe_failed=$(grep -c '^FAIL ' "$L/s7-probe.out")"
grep -E '^(FAIL|COULD NOT RUN) ' "$L/s7-probe.out" > "$L/s7-bad.txt"
scrub "$L/s7-bad.txt" > "$L/s7-bad-scrubbed.txt"
while IFS= read -r x; do rl "s7_probe_line=$x"; done < "$L/s7-bad-scrubbed.txt"
[ "$S" -ne 0 ] && [ ! -s "$L/s7-bad-scrubbed.txt" ] \
  && errline s7_probe_line "$L/s7-probe.err"
ISSUED=$(sed -n 's/^NOTE key-model: issued \([^;]*\);.*/\1/p' "$L/s7-probe.out" \
  | head -n 1 | tr -cd 'A-Za-z0-9_/, ')
rl "s7_key_model_issued=${ISSUED:-none}"
NOTE=$(grep -m 1 '^NOTE key-model:' "$L/s7-probe.out")
case $NOTE in
  *'legacy keys enabled'*) x=enabled ;;
  *'legacy keys disabled'*) x=disabled ;;
  *'legacy keys endpoint gone'*) x=gone ;;
  *'legacy keys not read'*) x=unread ;;
  *) x=none ;;
esac
rl "s7_legacy_state=$x"
gate 7 "the end of the sitting" "$@" \
  's7_health_status=200' 's7_served_build_ok=yes' 's7_page_status=200' \
  's7_served_shape=publishable' 'check_code_status=[1-4][0-9][0-9]' \
  's7_confirm_status=[1-4][0-9][0-9]' 's7_access_5xx=0' \
  'log_source=api|unreadable' 's7_pooler_read_exit=0' 's7_pooler_host_read=yes' \
  's7_root_present=yes' 's7_probe_exit=0' 's7_probe_failed=0'
CUR=8
DONE=yes
exit 0

fi
