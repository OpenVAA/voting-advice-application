#!/usr/bin/env bash
# The functions' .env sitting of phase 190.1 (plan 07) as one script: the
# workstation's apps/supabase/supabase/functions/.env loses the Supabase key
# names 189.1.2 retired and gains the two key-name variables plan 06 made
# required. After each step the script checks the named lines against what
# the step must print and goes on by itself when all match; on a mismatch
# it shows each line and asks y or n. Nothing is retried.
#
# Run it from any directory:
#   bash <path to this file> --attempt ID [--from N]
#
# Steps:
#   0  the tools: Node 24, git, yarn, the retired-name guard, and the
#      attempt id's shape. Reads only.
#   1  the file: present, a regular file inside the repository, ignored by
#      Git; and the functions' template beside it. Reads only.
#   2  the names, never a value: each retired name the file assigns, by
#      name and line, from the guard's retiredAssignments; whether it
#      assigns FUNCTIONS_SECRET_KEY_NAME and FUNCTIONS_PUBLISHABLE_KEY_NAME
#      (s2_secret_key_name=, s2_publishable_key_name=); and the changes
#      step 3 would make. Reads only.
#   3  WRITES the file, only after you type y. First a backup beside it,
#      .env.backup-<UTC time>, mode 600, never over an earlier one; then
#      one node program reads the file, makes every change and writes it
#      back through a temporary file and one rename, keeping its mode:
#        a retired name is handled as the guard's RETIRED_NAMES says:
#          "rename it to X"  the line becomes X, keeping its value
#          "delete it"       the line is removed
#        a rename is a deletion instead when the file already assigns X,
#        or when the renamed line would be one the guard refuses (a JWT
#        under SUPABASE_SECRET_KEY): no function reads a key from this
#        file, the runtime injects them; a SUPABASE_SECRET_KEY line that
#        already holds a JWT is deleted for the same reason;
#        each of the two key-name variables the file does not assign is
#        appended with the value functions/.env.example gives it.
#      Every other line stays byte for byte. When nothing is to change,
#      nothing is written and the reply says s3_already=yes.
#   4  the result: the guard's exit on the file, the names again, the
#      other lines compared with the backup, the backup ignored by Git,
#      and yarn check:env-local. Reads only. It prints the one command
#      that restores the backup.
#
# --from N (1 to 4) resumes a stopped sitting at step N. Steps 0 to 2
# always run. Step 3, the only one that writes, runs only when N is at
# most 3, and even then it writes nothing when nothing is to change.
#
# No value is printed, and nothing is typed but y or n. The clean-up runs
# on every exit, an interrupt too: the temporary files are removed and the
# reply is printed, copied to the clipboard, and saved to
# tmp/190.1/functions-env-reply-<attempt>-<UTC time>.txt (Git ignores tmp/).
#
# --file PATH replaces the file, and SITTING_TTY and SITTING_ROOT the
# terminal and the repository root, for the self-test; an operator sets
# none of them.

usage() {
  echo "usage: bash $0 --attempt ID [--from N]" >&2
  exit 2
}

ATTEMPT=
FROM=1
FILE_ARG=
while [ $# -gt 0 ]; do
  [ $# -ge 2 ] || usage
  case $1 in
    --attempt) ATTEMPT=$2 ;;
    --from) FROM=$2 ;;
    --file) FILE_ARG=$2 ;;
    *) usage ;;
  esac
  shift 2
done
case $ATTEMPT in '' | *[!A-Za-z0-9.]*) usage ;; esac
case $FROM in [1-4]) ;; *) echo "--from takes a step from 1 to 4" >&2; exit 2 ;; esac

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
exec 4>&1 5>&2

FUNC_DIR=$ROOT/apps/supabase/supabase/functions
ENV_FILE=${FILE_ARG:-$FUNC_DIR/.env}
case $ENV_FILE in /*) ;; *) ENV_FILE=$ROOT/$ENV_FILE ;; esac
TEMPLATE=$FUNC_DIR/.env.example
GUARD=$ROOT/scripts/assert-env-names-current.mjs
REPLY_DIR=$ROOT/tmp/190.1
TOUCHED='PUBLIC_SUPABASE_ANON_KEY|SUPABASE_ANON_KEY|SUPABASE_SERVICE_ROLE_KEY'
TOUCHED="$TOUCHED|PUBLIC_SUPABASE_PUBLISHABLE_KEY|SUPABASE_SECRET_KEY"
TOUCHED="$TOUCHED|FUNCTIONS_SECRET_KEY_NAME|FUNCTIONS_PUBLISHABLE_KEY_NAME"
ASSIGN='^[[:space:]]*(export[[:space:]]+)?'

L=$(umask 077; mktemp -d "${TMPDIR:-/tmp}/openvaa-sitting.XXXXXX") || exit 2
: > "$L/reply.txt"
CUR=0
STOPPED=
DONE=
BACKUP=
S3_RAN=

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
    -e 's/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+/(ADDRESS)/g' \
    -e 's/([0-9]{1,3}[.]){3}[0-9]{1,3}/(IP)/g' \
    -e 's|[A-Za-z0-9+/_-]{32,}|(LONG)|g' \
    -e 's/[=:]/ /g' -e 's/[[:space:]]+/ /g' -e 's/^ //' \
    | grep -v '^ *$' | cut -c 1-160
}

errline() {
  local x
  x=$(scrub "$2" | grep -m 1 -i -E 'error|fail|denied|not found|refus|missing|not set')
  [ -n "$x" ] || x=$(scrub "$2" | tail -n 1)
  rl "$1=${x:-(no output)}"
}

value_of() {
  awk -v n="$1=" 'index($0, n) == 1 { f = 1; v = substr($0, length(n) + 1) }
    END { if (f) print v; else print "\001" }' "$L/reply.txt"
}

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
  printf '  \033[31m%s line(s) differ: answer n.\033[0m\n' "$bad"
  printf '\nGo on to %s anyway? [y/n] ' "$next"
  read -r ans <&3 || ans=n
  echo
  case $ans in
    y | Y | yes) ;;
    *) STOPPED=$step; exit 1 ;;
  esac
}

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
  rm -f "$(dirname "$ENV_FILE")"/.env.functions-rewrite.* 2> /dev/null
  test -n "$L" && rm -rf "$L" && gone=yes
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  (umask 077; mkdir -p "$REPLY_DIR")
  reply=$REPLY_DIR/functions-env-reply-$ATTEMPT-$stamp.txt
  while [ -e "$reply" ]; do
    n=$((n + 1))
    reply=$REPLY_DIR/functions-env-reply-$ATTEMPT-$stamp-$n.txt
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

file_mode() {
  stat -f %Lp "$1" 2> /dev/null || stat -c %a "$1" 2> /dev/null
}

other_lines() {
  grep -Ev "$ASSIGN($TOUCHED)[[:space:]]*=" "$1"
}

# The one program that reads and writes the file. `plan` prints the changes;
# `apply` makes them. It prints names, line numbers and counts, never a value.
# Arguments: MODE FILE GUARD TEMPLATE.
NODE_PROGRAM='
import { chmodSync, readFileSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const [mode, file, guardPath, templatePath] = process.argv.slice(1);
const guardFile = realpathSync(guardPath);
const { RETIRED_NAMES, retiredAssignments, jwtSecretKeyLines } = await import(pathToFileURL(guardFile).href);
const { parseEnvAssignments } = await import(
  pathToFileURL(path.join(path.dirname(guardFile), "assert-env-pair-registry.mjs")).href
);
const KEY_NAME_VARIABLES = ["FUNCTIONS_SECRET_KEY_NAME", "FUNCTIONS_PUBLISHABLE_KEY_NAME"];

const text = readFileSync(file, "utf8");
const lines = text.split("\n");
const assignments = parseEnvAssignments(text);
const assigned = new Set(assignments.map((a) => a.name));
const template = new Map(parseEnvAssignments(readFileSync(templatePath, "utf8")).map((a) => [a.name, a.value]));

const renamed = [];
const deleted = [];
const removeLines = new Set();
const renamedTo = new Set();
const jwtLines = new Set(jwtSecretKeyLines(text));

for (const a of assignments) {
  if (RETIRED_NAMES.has(a.name)) {
    const advice = RETIRED_NAMES.get(a.name);
    const rename = /^rename it to ([A-Z_][A-Z0-9_]*)/.exec(advice);
    if (rename) {
      const to = rename[1];
      const line = lines[a.line - 1].replace(new RegExp("^(\\s*(?:export\\s+)?)" + a.name + "(?=\\s*=)"), "$1" + to);
      if (assigned.has(to) || renamedTo.has(to) || jwtSecretKeyLines(line).length > 0) {
        removeLines.add(a.line);
        deleted.push(a.name);
      } else {
        lines[a.line - 1] = line;
        renamedTo.add(to);
        renamed.push(a.name + "->" + to);
      }
    } else if (/^delete it/.test(advice)) {
      removeLines.add(a.line);
      deleted.push(a.name);
    } else {
      console.error("the guard gives " + a.name + " an action that is neither a rename nor a deletion");
      process.exit(3);
    }
  } else if (jwtLines.has(a.line)) {
    removeLines.add(a.line);
    deleted.push(a.name);
  }
}

const appended = [];
let out = lines.filter((_, i) => !removeLines.has(i + 1)).join("\n");
for (const name of KEY_NAME_VARIABLES) {
  if (assigned.has(name)) continue;
  const value = template.get(name);
  if (!value) {
    console.error(name + " is not assigned in the template " + templatePath);
    process.exit(3);
  }
  if (out.length > 0 && !out.endsWith("\n")) out += "\n";
  out += name + "=" + value + "\n";
  appended.push(name);
}

const list = (xs) => (xs.length ? xs.join(",") : "none");
const retired = retiredAssignments(text);
console.log("retired=" + list(retired.map((r) => r.name + " line " + r.line)));
console.log("retired_count=" + retired.length);
console.log("jwt_secret_key_lines=" + jwtLines.size);
for (const name of KEY_NAME_VARIABLES) {
  const field = name.replace(/^FUNCTIONS_/, "").toLowerCase();
  console.log(field + "=" + (assigned.has(name) ? "present" : "absent"));
}
console.log("renamed=" + list(renamed));
console.log("deleted=" + list(deleted));
console.log("appended=" + list(appended));
const work = renamed.length + deleted.length + appended.length;
console.log("work=" + work);

if (mode === "apply" && work > 0) {
  const fileMode = statSync(file).mode & 0o777;
  const tmp = path.join(path.dirname(file), ".env.functions-rewrite." + process.pid);
  try {
    writeFileSync(tmp, out, { mode: fileMode, flag: "wx" });
    chmodSync(tmp, fileMode);
    renameSync(tmp, file);
  } catch (error) {
    try {
      unlinkSync(tmp);
    } catch {}
    console.error("the rewrite failed: " + (error.code ?? "unknown error"));
    process.exit(4);
  }
  console.log("written=yes");
} else if (mode === "apply") {
  console.log("written=no");
}
'

# run_program MODE STEP: runs the program and records each of its lines
# under the step's prefix; returns its exit status.
run_program() {
  local mode=$1 step=$2 s line
  node --input-type=module -e "$NODE_PROGRAM" "$mode" "$ENV_FILE" "$GUARD" "$TEMPLATE" \
    > "$L/$step.out" 2> "$L/$step.err"
  s=$?
  rl "${step}_program_exit=$s"
  while IFS= read -r line; do
    rl "${step}_$line"
  done < "$L/$step.out"
  [ "$s" -ne 0 ] && errline "${step}_program_line" "$L/$step.err"
  return "$s"
}

# ---- Step 0: the tools ------------------------------------------------------

CUR=0
say "Step 0: the tools"
[ "$FROM" -gt 1 ] && rl "s0_resumed_from=$FROM"
rl "s0_node=$(node --version 2> /dev/null | cut -d. -f1)"
for t in git yarn; do
  command -v "$t" > /dev/null && rl "s0_$t=yes" || rl "s0_$t=no"
done
test -f "$GUARD" && rl "s0_guard_script=yes" || rl "s0_guard_script=no"
printf '%s' "$ATTEMPT" | grep -Eq '^[0-9]{8}T[0-9]{6}Z[.][0-9a-f]{4,40}$' \
  && rl "s0_attempt_shape=ok" || rl "s0_attempt_shape=bad"
gate 0 "Step 1 (the file)" \
  's0_node=v24' 's0_git=yes' 's0_yarn=yes' 's0_guard_script=yes' \
  's0_attempt_shape=ok'

# ---- Step 1: the file -------------------------------------------------------

CUR=1
say "Step 1: the file"
ROOT_P=$(cd "$ROOT" && pwd -P)
DIR_P=$(cd "$(dirname "$ENV_FILE")" 2> /dev/null && pwd -P)
case ${DIR_P:-/nonexistent}/ in
  "$ROOT_P"/*)
    rl "s1_file=${ENV_FILE#$ROOT/}"
    rl "s1_file_under_repo=yes"
    ;;
  *)
    rl "s1_file=outside the repository"
    rl "s1_file_under_repo=no"
    ;;
esac
if [ -f "$ENV_FILE" ] && [ ! -L "$ENV_FILE" ]; then
  rl "s1_file_present=yes"
else
  rl "s1_file_present=no"
  echo "  Make it from the template first:"
  echo "    cp apps/supabase/supabase/functions/.env.example \\"
  echo "      apps/supabase/supabase/functions/.env"
fi
git -C "$(dirname "$ENV_FILE")" check-ignore -q "$(basename "$ENV_FILE")" 2> /dev/null \
  && rl "s1_file_ignored=yes" || rl "s1_file_ignored=no"
test -f "$TEMPLATE" && rl "s1_template_present=yes" || rl "s1_template_present=no"
gate 1 "Step 2 (the names)" \
  's1_file_under_repo=yes' 's1_file_present=yes' 's1_file_ignored=yes' \
  's1_template_present=yes'

# ---- Step 2: the names ------------------------------------------------------

CUR=2
say "Step 2: the names, never a value"
run_program plan s2
other_lines "$ENV_FILE" > "$L/s2-other.txt"
gate 2 "Step 3 (THE REWRITE of the functions' .env)" \
  's2_program_exit=0' 's2_work=[0-9]*'

# ---- Step 3: the rewrite ----------------------------------------------------
if want 3; then

CUR=3
S3_RAN=yes
say "Step 3: the rewrite"
if [ "$(value_of s2_work)" = 0 ]; then
  rl "s3_already=yes"
  echo "  No retired name, and both key-name variables present; nothing is written."
  gate 3 "Step 4 (the result)" 's3_already=yes'
else
  confirm 3 "Step 3 REWRITES ${ENV_FILE#$ROOT/}, after a backup beside it:" \
    "  renamed:  $(value_of s2_renamed)" \
    "  deleted:  $(value_of s2_deleted)" \
    "  appended: $(value_of s2_appended)" \
    "  Every other line is kept."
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
  run_program apply s3
  gate 3 "Step 4 (the result)" \
    's3_confirmed=yes' 's3_backup_exit=0' 's3_backup_mode=600' \
    's3_program_exit=0' 's3_written=yes'
fi

fi

# ---- Step 4: the result -----------------------------------------------------
if want 4; then

CUR=4
say "Step 4: the result"
# By its physical path: the guard runs its check only when invoked by the
# path it resolves to, and exits 0 without checking otherwise.
GUARD_P=$(cd "$(dirname "$GUARD")" && pwd -P)/$(basename "$GUARD")
node "$GUARD_P" "$ENV_FILE" > "$L/s4-guard.out" 2>&1
S=$?
rl "s4_guard_exit=$S"
[ "$S" -ne 0 ] && errline s4_guard_line "$L/s4-guard.out"
run_program plan s4
NEWEST=
for b in "$ENV_FILE".backup-*; do
  [ -e "$b" ] && NEWEST=$b
done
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
echo
echo "A running edge runtime keeps the environment it started with:"
echo "restart the stack (yarn db:stop && yarn db:start) before yarn dev."
gate 4 "the end of the sitting" \
  's4_guard_exit=0' 's4_program_exit=0' 's4_work=0' \
  's4_secret_key_name=present' 's4_publishable_key_name=present' \
  's4_other_lines_same=yes' \
  's4_backup_ignored=yes|none' 's4_check_env_local_exit=0'

fi

CUR=5
DONE=yes
exit 0
