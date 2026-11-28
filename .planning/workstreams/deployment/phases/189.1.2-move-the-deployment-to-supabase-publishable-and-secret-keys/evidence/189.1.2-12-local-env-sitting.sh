#!/usr/bin/env bash
# The local .env sitting of phase 189.1.2 (plan 12) as one script: the
# workstation's root .env moves from the three retired Supabase key names
# to the two new ones, with the values the running local stack reports.
# After each step the script checks the named lines against what the step
# must print and goes on by itself when all match; on a mismatch it shows
# each line and asks y or n. Nothing is retried.
#
# Run it from any directory:
#   bash <path to this file> --attempt ID [--keys sb|legacy] [--from N]
#
# --keys sb (the default) writes the stack's PUBLISHABLE_KEY and SECRET_KEY;
# --keys legacy writes its ANON_KEY and SERVICE_ROLE_KEY under the same new
# names, for a checkout on which the sb_ keys do not work locally.
#
# Steps:
#   0  the tools: Node 24, the repository's Supabase CLI, git, yarn, the
#      retired-name guard, and the attempt id's shape. Reads only.
#   1  the stack's status, read once: the two values the mode selects,
#      each one's shape as a word. Reads only.
#   2  the root .env: present, and how many of the three retired names
#      and of the two new names it assigns, as counts. Reads only.
#   3  WRITES the root .env, only after you type y. First a backup beside
#      it, .env.backup-<UTC time>, mode 600, never over an earlier one;
#      then one rewrite through a temporary file and one mv:
#        PUBLIC_SUPABASE_ANON_KEY   becomes PUBLIC_SUPABASE_PUBLISHABLE_KEY
#        SUPABASE_SERVICE_ROLE_KEY  becomes SUPABASE_SECRET_KEY
#        SUPABASE_ANON_KEY          is deleted
#      A new name already in the file keeps its place and gets the value;
#      every other line stays byte for byte. When the new names already
#      hold the stack's values and no retired name is left, nothing is
#      written and the reply says s3_already=yes.
#   4  the result: the guard's exit on the file and on the functions'
#      .env, the counts again, the other lines compared with the backup,
#      the backup ignored by Git, and yarn check:env-local. Reads only.
#      It prints the one command that restores the backup.
#
# --from N (1 to 4) resumes a stopped sitting at step N. Steps 0 to 2
# always run. Step 3, the only one that writes, runs only when N is at
# most 3, and even then it reads the file first and writes nothing when
# the rename is already in place.
#
# No value is printed, and nothing is typed but y or n. The keys go from
# the status into the file through awk's environment. The clean-up runs
# on every exit, an interrupt too: the temporary files are removed and
# the reply is printed, copied to the clipboard, and saved to
# tmp/189.1.2/local-env-reply-<attempt>-<UTC time>.txt (Git ignores tmp/).
#
# SITTING_TTY, SITTING_ROOT, SITTING_SUPABASE_BIN and SITTING_ENV_FILE
# replace the terminal, the repository root, the Supabase CLI and the
# file for the self-test; an operator sets none of them.

usage() {
  echo "usage: bash $0 --attempt ID [--keys sb|legacy] [--from N]" >&2
  exit 2
}

ATTEMPT=
KEYS=sb
FROM=1
while [ $# -gt 0 ]; do
  [ $# -ge 2 ] || usage
  case $1 in
    --attempt) ATTEMPT=$2 ;;
    --keys) KEYS=$2 ;;
    --from) FROM=$2 ;;
    *) usage ;;
  esac
  shift 2
done
case $ATTEMPT in '' | *[!A-Za-z0-9.]*) usage ;; esac
case $KEYS in sb | legacy) ;; *) usage ;; esac
case $FROM in [1-4]) ;; *) echo "--from takes a step from 1 to 4" >&2; exit 2 ;; esac

# want K: whether step K runs on this invocation.
want() {
  [ "$1" -le 2 ] || [ "$1" -ge "$FROM" ]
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
# The script's own output, kept on 4 and 5: an interrupt during a function
# whose output goes to a log runs the traps with that log as the output.
exec 4>&1 5>&2

ENV_FILE=${SITTING_ENV_FILE:-$ROOT/.env}
FUNC_ENV=$ROOT/apps/supabase/supabase/functions/.env
GUARD=$ROOT/scripts/assert-env-names-current.mjs
SUPA=${SITTING_SUPABASE_BIN:-$ROOT/node_modules/.bin/supabase}
REPLY_DIR=$ROOT/tmp/189.1.2
RETIRED="PUBLIC_SUPABASE_ANON_KEY SUPABASE_ANON_KEY SUPABASE_SERVICE_ROLE_KEY"
NEW="PUBLIC_SUPABASE_PUBLISHABLE_KEY SUPABASE_SECRET_KEY"
ALL_NAMES='PUBLIC_SUPABASE_ANON_KEY|SUPABASE_ANON_KEY|SUPABASE_SERVICE_ROLE_KEY'
ALL_NAMES="$ALL_NAMES|PUBLIC_SUPABASE_PUBLISHABLE_KEY|SUPABASE_SECRET_KEY"
ASSIGN='^[[:space:]]*(export[[:space:]]+)?'

L=$(umask 077; mktemp -d "${TMPDIR:-/tmp}/openvaa-sitting.XXXXXX") || exit 2
: > "$L/reply.txt"
CUR=0
STOPPED=
DONE=
TMPW=
BACKUP=
S3_RAN=
PUBV=
SECV=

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
  exec 1>&4 2>&5
  [ -z "$STOPPED" ] && [ "$DONE" != yes ] && STOPPED=$CUR
  local body gone=no stamp reply n=1
  body=$(test -s "$L/reply.txt" && sed 's/^/answer_/' "$L/reply.txt")
  [ -n "$TMPW" ] && rm -f "$TMPW"
  test -n "$L" && rm -rf "$L" && gone=yes
  unset PUBV SECV
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  (umask 077; mkdir -p "$REPLY_DIR")
  reply=$REPLY_DIR/local-env-reply-$ATTEMPT-$stamp.txt
  while [ -e "$reply" ]; do
    n=$((n + 1))
    reply=$REPLY_DIR/local-env-reply-$ATTEMPT-$stamp-$n.txt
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
trap 'exec 1>&4 2>&5; echo; echo "Interrupted."; exit 130' INT TERM

shape_of() {
  case $1 in
    '') echo none ;;
    sb_publishable_?*) echo sb_publishable ;;
    sb_secret_?*) echo sb_secret ;;
    eyJ?*) echo jwt ;;
    *) echo other ;;
  esac
}

# count_names FILE NAME...: how many of the names FILE assigns.
count_names() {
  local f=$1 n c=0
  shift
  for n in "$@"; do
    grep -Eq "$ASSIGN$n[[:space:]]*=" "$f" && c=$((c + 1))
  done
  echo "$c"
}

# env_value NAME: the first value FILE assigns to NAME, without quotes.
env_value() {
  sed -n -E "s/$ASSIGN$1[[:space:]]*=[[:space:]]*//p" "$ENV_FILE" \
    | head -n 1 | sed -e 's/^["'\'']//' -e 's/["'\'']$//'
}

file_mode() {
  stat -f %Lp "$1" 2> /dev/null || stat -c %a "$1" 2> /dev/null
}

other_lines() {
  grep -Ev "$ASSIGN($ALL_NAMES)[[:space:]]*=" "$1"
}

# The rewrite. It reads the file twice: the first pass finds where each
# new line goes (an existing new-name line, else the retired line, else
# for the public key the un-prefixed retired line, else the end), the
# second writes it.
AWK_REWRITE='
function lead(s) {
  if (match(s, /^[ \t]*(export[ \t]+)?/)) return substr(s, 1, RLENGTH)
  return ""
}
function is(s, n) { return s ~ ("^[ \t]*(export[ \t]+)?" n "[ \t]*=") }
function pub(s) {
  return is(s, "PUBLIC_SUPABASE_PUBLISHABLE_KEY") ||
    is(s, "PUBLIC_SUPABASE_ANON_KEY") || is(s, "SUPABASE_ANON_KEY")
}
function sec(s) {
  return is(s, "SUPABASE_SECRET_KEY") || is(s, "SUPABASE_SERVICE_ROLE_KEY")
}
FNR == 1 { pass++ }
pass == 1 {
  if (is($0, "PUBLIC_SUPABASE_PUBLISHABLE_KEY") && !pn) pn = FNR
  if (is($0, "PUBLIC_SUPABASE_ANON_KEY") && !po) po = FNR
  if (is($0, "SUPABASE_ANON_KEY") && !pa) pa = FNR
  if (is($0, "SUPABASE_SECRET_KEY") && !sn) sn = FNR
  if (is($0, "SUPABASE_SERVICE_ROLE_KEY") && !so) so = FNR
  next
}
FNR == 1 { pt = pn ? pn : (po ? po : pa); st = sn ? sn : so }
pub($0) {
  if (FNR == pt) print lead($0) "PUBLIC_SUPABASE_PUBLISHABLE_KEY=" ENVIRON["NEWPUB"]
  next
}
sec($0) {
  if (FNR == st) print lead($0) "SUPABASE_SECRET_KEY=" ENVIRON["NEWSEC"]
  next
}
{ print }
END {
  if (!pt) print "PUBLIC_SUPABASE_PUBLISHABLE_KEY=" ENVIRON["NEWPUB"]
  if (!st) print "SUPABASE_SECRET_KEY=" ENVIRON["NEWSEC"]
}'

# ---- Step 0: the tools ------------------------------------------------------

CUR=0
say "Step 0: the tools"
[ "$FROM" -gt 1 ] && rl "s0_resumed_from=$FROM"
rl "s0_keys_mode=$KEYS"
rl "s0_node=$(node --version 2> /dev/null | cut -d. -f1)"
test -x "$SUPA" && rl "s0_supabase_cli=yes" || rl "s0_supabase_cli=no"
for t in git yarn; do
  command -v "$t" > /dev/null && rl "s0_$t=yes" || rl "s0_$t=no"
done
test -f "$GUARD" && rl "s0_guard_script=yes" || rl "s0_guard_script=no"
printf '%s' "$ATTEMPT" | grep -Eq '^[0-9]{8}T[0-9]{6}Z[.][0-9a-f]{4,40}$' \
  && rl "s0_attempt_shape=ok" || rl "s0_attempt_shape=bad"
gate 0 "Step 1 (the stack's status)" \
  's0_node=v24' 's0_supabase_cli=yes' 's0_git=yes' 's0_yarn=yes' \
  's0_guard_script=yes' 's0_attempt_shape=ok'

# ---- Step 1: the stack's status ---------------------------------------------

CUR=1
say "Step 1: the stack's status, read once"
case $KEYS in
  sb) PN=PUBLISHABLE_KEY SN=SECRET_KEY PW=sb_publishable SW=sb_secret ;;
  legacy) PN=ANON_KEY SN=SERVICE_ROLE_KEY PW=jwt SW=jwt ;;
esac
STATUS=$(cd "$ROOT/apps/supabase" && "$SUPA" status -o env 2> "$L/s1.err")
S=$?
rl "s1_status_exit=$S"
[ "$S" -ne 0 ] && errline s1_status_line "$L/s1.err"
PUBV=$(printf '%s\n' "$STATUS" | sed -n "s/^$PN=//p" | head -n 1 \
  | sed -e 's/^"//' -e 's/"$//')
SECV=$(printf '%s\n' "$STATUS" | sed -n "s/^$SN=//p" | head -n 1 \
  | sed -e 's/^"//' -e 's/"$//')
unset STATUS
MISSING=
[ -n "$PUBV" ] && rl "s1_public_present=yes" \
  || { rl "s1_public_present=no"; MISSING=$PN; }
[ -n "$SECV" ] && rl "s1_privileged_present=yes" \
  || { rl "s1_privileged_present=no"; MISSING="${MISSING:+$MISSING and }$SN"; }
[ -n "$MISSING" ] && rl "s1_error_line=the status prints no $MISSING line"
rl "s1_public_shape=$(shape_of "$PUBV")"
rl "s1_privileged_shape=$(shape_of "$SECV")"
gate 1 "Step 2 (the root .env, names only)" \
  's1_status_exit=0' 's1_public_present=yes' 's1_privileged_present=yes' \
  "s1_public_shape=$PW" "s1_privileged_shape=$SW"

# ---- Step 2: the root .env, names only --------------------------------------

CUR=2
say "Step 2: the root .env, names only"
if [ -f "$ENV_FILE" ]; then
  rl "s2_env_present=yes"
  R=$(count_names "$ENV_FILE" $RETIRED)
  N=$(count_names "$ENV_FILE" $NEW)
  rl "s2_retired_names=$R"
  rl "s2_new_names=$N"
  [ $((R + N)) -gt 0 ] && rl "s2_names_found=yes" || rl "s2_names_found=no"
  other_lines "$ENV_FILE" > "$L/s2-other.txt"
else
  rl "s2_env_present=no"
fi
gate 2 "Step 3 (THE REWRITE of the root .env)" \
  's2_env_present=yes' 's2_retired_names=[0-3]' 's2_new_names=[0-2]' \
  's2_names_found=yes'

# ---- Step 3: the rewrite ----------------------------------------------------
if want 3; then

CUR=3
S3_RAN=yes
say "Step 3: the rewrite"
R=$(count_names "$ENV_FILE" $RETIRED)
if [ "$R" -eq 0 ] && [ -n "$PUBV" ] && [ -n "$SECV" ] \
  && [ "$(env_value PUBLIC_SUPABASE_PUBLISHABLE_KEY)" = "$PUBV" ] \
  && [ "$(env_value SUPABASE_SECRET_KEY)" = "$SECV" ]; then
  rl "s3_already=yes"
  echo "  The new names already hold the stack's values; nothing is written."
  gate 3 "Step 4 (the result)" 's3_already=yes'
else
  if [ "$(shape_of "$PUBV")" != "$PW" ] || [ "$(shape_of "$SECV")" != "$SW" ]; then
    rl "s3_refused=shape"
    echo "  The status did not give both values in the shape --keys $KEYS"
    echo "  asks for, so nothing is written."
    STOPPED=3
    exit 1
  fi
  confirm 3 "Step 3 REWRITES ${ENV_FILE#$ROOT/}, after a backup beside it:" \
    "  PUBLIC_SUPABASE_ANON_KEY  -> PUBLIC_SUPABASE_PUBLISHABLE_KEY" \
    "  SUPABASE_SERVICE_ROLE_KEY -> SUPABASE_SECRET_KEY" \
    "  SUPABASE_ANON_KEY         -> deleted" \
    "  with the stack's $PN and $SN; every other line is kept."
  STAMP=$(date -u +%Y%m%dT%H%M%SZ)
  B=$ENV_FILE.backup-$STAMP
  i=1
  while [ -e "$B" ]; do
    i=$((i + 1))
    B=$ENV_FILE.backup-$STAMP-$i
  done
  (umask 077; set -C; cat "$ENV_FILE" > "$B") 2> "$L/s3-backup.err"
  S=$?
  rl "s3_backup_exit=$S"
  if [ "$S" -ne 0 ]; then
    errline s3_backup_line "$L/s3-backup.err"
    STOPPED=3
    exit 1
  fi
  BACKUP=$B
  rl "s3_backup_mode=$(file_mode "$B")"
  TMPW=$(umask 077; mktemp "$(dirname "$ENV_FILE")/.env.rewrite.XXXXXX") \
    || { rl "s3_rewrite_exit=1"; STOPPED=3; exit 1; }
  NEWPUB=$PUBV NEWSEC=$SECV awk "$AWK_REWRITE" "$ENV_FILE" "$ENV_FILE" \
    > "$TMPW" 2> "$L/s3-rewrite.err"
  S=$?
  if [ "$S" -eq 0 ]; then
    M=$(file_mode "$ENV_FILE")
    [ -n "$M" ] && chmod "$M" "$TMPW"
    mv -f "$TMPW" "$ENV_FILE" 2>> "$L/s3-rewrite.err"
    S=$?
  fi
  rl "s3_rewrite_exit=$S"
  [ "$S" -ne 0 ] && errline s3_rewrite_line "$L/s3-rewrite.err"
  rm -f "$TMPW"
  TMPW=
  gate 3 "Step 4 (the result)" \
    's3_confirmed=yes' 's3_backup_exit=0' 's3_backup_mode=600' \
    's3_rewrite_exit=0'
fi

fi

# ---- Step 4: the result -----------------------------------------------------
if want 4; then

CUR=4
say "Step 4: the result"
node "$GUARD" "$ENV_FILE" > "$L/s4-guard.out" 2>&1
S=$?
rl "s4_guard_exit=$S"
if [ "$S" -ne 0 ]; then
  rl "s4_guard_lines=$(grep -c . "$L/s4-guard.out")"
  errline s4_guard_line "$L/s4-guard.out"
fi
node "$GUARD" "$FUNC_ENV" > "$L/s4-fguard.out" 2>&1
S=$?
rl "s4_functions_guard_exit=$S"
[ "$S" -ne 0 ] && errline s4_functions_guard_line "$L/s4-fguard.out"
rl "s4_retired_names=$(count_names "$ENV_FILE" $RETIRED)"
rl "s4_new_names=$(count_names "$ENV_FILE" $NEW)"
if [ -n "$PUBV" ] && [ -n "$SECV" ] \
  && [ "$(env_value PUBLIC_SUPABASE_PUBLISHABLE_KEY)" = "$PUBV" ] \
  && [ "$(env_value SUPABASE_SECRET_KEY)" = "$SECV" ]; then
  rl "s4_values_current=yes"
else
  rl "s4_values_current=no"
fi
NEWEST=
for b in "$ENV_FILE".backup-*; do
  [ -e "$b" ] && NEWEST=$b
done
# The other lines are compared with the state this sitting started from:
# its own backup, the newest backup on a resume past step 3, or the file
# as step 2 read it when nothing was written.
if [ -n "$BACKUP" ]; then
  REF=$BACKUP
elif [ -z "$S3_RAN" ] && [ -n "$NEWEST" ]; then
  REF=$NEWEST
else
  REF=
fi
if [ -n "$REF" ]; then
  other_lines "$REF" > "$L/s4-before.txt"
else
  cp "$L/s2-other.txt" "$L/s4-before.txt" 2> /dev/null
fi
other_lines "$ENV_FILE" > "$L/s4-after.txt"
cmp -s "$L/s4-before.txt" "$L/s4-after.txt" \
  && rl "s4_other_lines_same=yes" || rl "s4_other_lines_same=no"
[ -n "$BACKUP" ] || BACKUP=$NEWEST
if [ -n "$BACKUP" ]; then
  git -C "$(dirname "$BACKUP")" check-ignore -q "$(basename "$BACKUP")" \
    && rl "s4_backup_ignored=yes" || rl "s4_backup_ignored=no"
  rl "s4_backup_mode=$(file_mode "$BACKUP")"
else
  rl "s4_backup_ignored=none"
fi
(cd "$ROOT" && yarn check:env-local) > "$L/s4-check.out" 2>&1
S=$?
rl "s4_check_env_local_exit=$S"
[ "$S" -ne 0 ] && errline s4_check_env_local_line "$L/s4-check.out"
if [ -n "$BACKUP" ]; then
  echo
  echo "To put the file back as it was before the rewrite, run:"
  printf '  cp -p \\\n    %q \\\n    %q\n' "${BACKUP#$ROOT/}" "${ENV_FILE#$ROOT/}"
fi
gate 4 "the end of the sitting" \
  's4_guard_exit=0' 's4_functions_guard_exit=0' 's4_retired_names=0' \
  's4_new_names=2' 's4_values_current=yes' 's4_other_lines_same=yes' \
  's4_backup_ignored=yes' 's4_check_env_local_exit=0'

fi

CUR=5
DONE=yes
exit 0
