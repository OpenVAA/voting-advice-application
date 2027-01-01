# shellcheck shell=bash
#
# steps.sh -- The helpers of the operator scripts that run a procedure step by step and stop at the first step that answers something else. Sourced after cli.sh, never run.
#
# The sourcing script sets LOG, the file every result is appended to, before it calls a helper. The helpers work with and without `set -e`.

# $1 = a `key=value` result. Printed and appended to the log.
result() {
  echo "$1"
  echo "$1" >> "$LOG"
}

# $1 = the failed step, $2 = a note. Records `failed=<step>` and the note in the log, prints both and the log's path, and exits 1.
fail() {
  result "failed=$1"
  note "$2"
  echo "$SCRIPT_NAME: $2" >> "$LOG"
  note "the log is $LOG"
  exit 1
}

# $1 = step, $2 = what was read, $3 = what is expected.
expect() {
  [ "$2" = "$3" ] || fail "$1" "expected $3, read $2"
  result "$1=$2"
}
