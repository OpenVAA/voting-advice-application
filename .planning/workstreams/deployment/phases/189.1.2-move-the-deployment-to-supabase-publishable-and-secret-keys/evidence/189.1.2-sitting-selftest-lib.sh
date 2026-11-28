#!/usr/bin/env bash
# The self-test library of phase 189.1.2's operator sittings. A sitting's
# self-test sources this file; it is never run on its own, and it reaches no
# service: every command a sitting would send to AWS, GitHub, Supabase, the
# clipboard or the workstation's own stack is replaced by a stub here.
#
# What it gives a self-test:
#   st_init                 a umask 077 scratch directory, a stub directory
#                           first on PATH, HOME and the AWS files moved into
#                           the scratch directory, and its removal on exit
#   st_stub NAME [BODY]     a stub for NAME; every call is appended to the
#                           call log. Without BODY its output and status
#                           come from the scenario variables STUB_OUT_NAME
#                           and STUB_RC_NAME; with BODY, the bash in BODY
#                           runs with the call's arguments and may read any
#                           scenario variable or $ST_STATE
#   st_require NAME...      names that must be stubbed before st_run starts
#   st_tty ANSWER...        the canned terminal answers, one per line, in
#                           the file SITTING_TTY names
#   st_attempt KEY          a throwaway attempt made by attempt.sh new in
#                           its own ATTEMPT_DIR; the id is in ST_ATTEMPT_ID
#   st_run NAME FILE ARGS   runs FILE under /bin/bash (bash 3.2 on macOS)
#                           with a fresh TMPDIR; refuses to start unless
#                           every required or stubbed command, and
#                           SITTING_SUPABASE_BIN when set, resolves inside
#                           the stub directory. Sets ST_STATUS, ST_OUT
#                           (stdout and stderr) and ST_REPLY (the saved
#                           reply file)
#   st_scenario NAME        starts a scenario: names it and empties the
#                           call log
#   assertions              st_assert_status, st_assert_line,
#                           st_assert_no_line, st_assert_called,
#                           st_assert_not_called, st_assert_out,
#                           st_assert_not_out, st_assert_scratch_gone,
#                           st_assert_no_secret, st_assert_put, and
#                           st_general, which runs the last four with the
#                           reply's first line
#   st_end                  prints the scenarios and the count, and exits
#                           1 when any check failed
#
# Fixture secrets are built by the self-tests at run time; none is written
# in this file.

ST_LIB_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
ST_REPO=$(git -C "$ST_LIB_DIR" rev-parse --show-toplevel) || exit 2
ST_PHASES=$ST_REPO/.planning/workstreams/deployment/phases
ST_ATTEMPT_SH=$ST_PHASES/183-terraform-foundation-and-supabase-as-code/tools/attempt.sh
ST_REAL_PATH=$PATH
ST_PASS=0
ST_FAIL=0
ST_SCENARIOS=
ST_SCENARIO_COUNT=0
ST_FAILED_SCENARIOS=
ST_CUR=
ST_STUBBED=
ST_REQUIRED=
ST_STATUS=
ST_OUT=
ST_REPLY=
ST_ATTEMPT_ID=

st_cleanup() {
  [ -n "${ST_SCRATCH:-}" ] && rm -rf "$ST_SCRATCH"
}

st_init() {
  ST_SCRATCH=$(umask 077; mktemp -d "${TMPDIR:-/tmp}/sitting-selftest.XXXXXX") \
    || { echo "st_init: no scratch directory" >&2; exit 2; }
  trap st_cleanup EXIT
  ST_STUBS=$ST_SCRATCH/stubs
  ST_STATE=$ST_SCRATCH/state
  ST_CALLS=$ST_SCRATCH/calls.log
  mkdir -p "$ST_STUBS" "$ST_STATE" "$ST_SCRATCH/home" "$ST_SCRATCH/tmp"
  : > "$ST_CALLS"
  unset AWS_PROFILE AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY \
    AWS_SESSION_TOKEN AWS_REGION AWS_DEFAULT_REGION GH_TOKEN GITHUB_TOKEN \
    SUPABASE_ACCESS_TOKEN SITTING_ROOT SITTING_TTY SITTING_ENV_FILE \
    SITTING_SUPABASE_BIN
  export ST_CALLS ST_STATE
  export HOME=$ST_SCRATCH/home
  export AWS_CONFIG_FILE=$ST_SCRATCH/no-aws-config
  export AWS_SHARED_CREDENTIALS_FILE=$ST_SCRATCH/no-aws-credentials
  export PATH="$ST_STUBS:$PATH"
}

st_stub() {
  local name=$1 body=${2:-}
  {
    echo '#!/bin/bash'
    echo "ST_NAME=$name"
    echo 'printf "%s\n" "$ST_NAME $*" >> "$ST_CALLS"'
    if [ -n "$body" ]; then
      printf '%s\n' "$body"
    else
      echo 'eval "o=\${STUB_OUT_$ST_NAME-}; c=\${STUB_RC_$ST_NAME-0}"'
      echo '[ -n "$o" ] && printf "%s\n" "$o"'
      echo 'exit "$c"'
    fi
  } > "$ST_STUBS/$name"
  chmod 700 "$ST_STUBS/$name"
  case " $ST_STUBBED " in *" $name "*) ;; *) ST_STUBBED="$ST_STUBBED $name" ;; esac
}

st_require() {
  ST_REQUIRED="$ST_REQUIRED $*"
}

st_tty() {
  printf '%s\n' "$@" > "$ST_SCRATCH/tty"
  export SITTING_TTY=$ST_SCRATCH/tty
}

st_attempt() {
  local out
  out=$(PATH=$ST_REAL_PATH ATTEMPT_DIR=$ST_SCRATCH/attempts \
    /bin/bash "$ST_ATTEMPT_SH" new "$1" 2>&1) \
    || { echo "st_attempt: attempt.sh new failed: $out" >&2; exit 2; }
  ST_ATTEMPT_KEY=$1
  ST_ATTEMPT_ID=${out%% *}
}

st_run() {
  local name=$1 c where
  shift
  for c in $ST_REQUIRED $ST_STUBBED; do
    where=$(command -v "$c")
    if [ "$where" != "$ST_STUBS/$c" ]; then
      echo "REFUSED: $c resolves to '${where:-nothing}', not to the stub" \
        "directory; no sitting runs" >&2
      exit 3
    fi
  done
  case ${SITTING_SUPABASE_BIN:-} in
    '' | "$ST_STUBS"/*) ;;
    *) echo "REFUSED: SITTING_SUPABASE_BIN is outside the stub directory" >&2
       exit 3 ;;
  esac
  rm -rf "$ST_SCRATCH/tmp"
  mkdir "$ST_SCRATCH/tmp"
  ST_OUT=$ST_SCRATCH/out-$ST_SCENARIO_COUNT-$name.txt
  TMPDIR=$ST_SCRATCH/tmp /bin/bash "$@" > "$ST_OUT" 2>&1 < /dev/null
  ST_STATUS=$?
  ST_REPLY=$(sed -n 's/^Saved to //p' "$ST_OUT" | tail -n 1)
}

st_scenario() {
  ST_CUR=$1
  ST_SCENARIO_COUNT=$((ST_SCENARIO_COUNT + 1))
  ST_SCENARIOS="${ST_SCENARIOS:+$ST_SCENARIOS }$1"
  : > "$ST_CALLS"
  echo
  echo "== scenario $ST_SCENARIO_COUNT: $1"
}

st_ok() {
  ST_PASS=$((ST_PASS + 1))
  printf '  PASS %s\n' "$1"
}

st_bad() {
  ST_FAIL=$((ST_FAIL + 1))
  printf '  FAIL %s\n' "$1"
  case " $ST_FAILED_SCENARIOS " in
    *" $ST_CUR "*) ;;
    *) ST_FAILED_SCENARIOS="${ST_FAILED_SCENARIOS:+$ST_FAILED_SCENARIOS }$ST_CUR" ;;
  esac
}

st_check() {
  local desc=$1
  shift
  if "$@"; then st_ok "$desc"; else st_bad "$desc"; fi
}

st_assert_status() {
  if [ "$ST_STATUS" = "$1" ]; then
    st_ok "exit status $1"
  else
    st_bad "exit status $1 (got $ST_STATUS); the last lines of the output:"
    tail -n 25 "$ST_OUT" | sed 's/^/      | /'
  fi
}

st_reply_has() {
  test -n "$ST_REPLY" && test -f "$ST_REPLY" && grep -qxF "answer_$1" "$ST_REPLY"
}

st_assert_line() {
  st_check "reply holds answer_$1" st_reply_has "$1"
}

st_assert_no_line() {
  if test -n "$ST_REPLY" && test -f "$ST_REPLY" \
    && grep -qE "^answer_$1" "$ST_REPLY"; then
    st_bad "reply holds no line matching answer_$1"
  else
    st_ok "reply holds no line matching answer_$1"
  fi
}

st_assert_called() {
  st_check "call log holds /$1/" grep -qE -- "$1" "$ST_CALLS"
}

st_assert_not_called() {
  if grep -qE -- "$1" "$ST_CALLS"; then
    st_bad "call log holds no /$1/"
  else
    st_ok "call log holds no /$1/"
  fi
}

st_assert_out() {
  st_check "output holds '$1'" grep -qF -- "$1" "$ST_OUT"
}

st_assert_not_out() {
  if grep -qF -- "$1" "$ST_OUT"; then
    st_bad "output holds no '$1'"
  else
    st_ok "output holds no '$1'"
  fi
}

st_assert_scratch_gone() {
  st_check "the sitting's temporary directory is gone" \
    test -z "$(ls -A "$ST_SCRATCH/tmp")"
}

# st_assert_no_secret VALUE...: no value in the output, the reply, the call
# log or the clipboard stub's file. The values are never printed.
st_assert_no_secret() {
  local v f found=no
  for v in "$@"; do
    for f in "$ST_OUT" "$ST_REPLY" "$ST_CALLS" "$ST_STATE/clipboard"; do
      test -n "$f" && test -f "$f" && grep -qF -- "$v" "$f" && found=yes
    done
  done
  if [ "$found" = no ]; then
    st_ok "no fixture secret in the output, reply, call log or clipboard"
  else
    st_bad "a fixture secret reached the output, reply, call log or clipboard"
  fi
}

st_assert_put() {
  local rc=1
  if test -n "$ST_REPLY" && test -f "$ST_REPLY"; then
    PATH=$ST_REAL_PATH ATTEMPT_DIR=$ST_SCRATCH/attempts \
      /bin/bash "$ST_ATTEMPT_SH" put "$ST_ATTEMPT_KEY" < "$ST_REPLY" \
      > "$ST_SCRATCH/put.out" 2>&1
    rc=$?
  fi
  if [ "$rc" -eq 0 ]; then
    st_ok "attempt.sh put accepts the reply"
  else
    st_bad "attempt.sh put accepts the reply (status $rc)"
    sed 's/^/      | /' "$ST_SCRATCH/put.out" 2> /dev/null
  fi
}

st_first_line_is_attempt() {
  test -n "$ST_REPLY" && test -f "$ST_REPLY" \
    && test "$(head -n 1 "$ST_REPLY")" = "answer_attempt=$ST_ATTEMPT_ID"
}

# st_general SECRET...: the checks every run must pass.
st_general() {
  st_check "the reply was saved" test -n "$ST_REPLY" -a -f "${ST_REPLY:-/}"
  st_check "the reply begins answer_attempt=<id>" st_first_line_is_attempt
  st_check "the reply was copied to the clipboard stub" \
    cmp -s "${ST_REPLY:-/}" "$ST_STATE/clipboard"
  st_assert_scratch_gone
  st_assert_no_secret "$@"
  st_assert_put
}

st_end() {
  echo
  echo "scenarios: $ST_SCENARIOS"
  if [ "$ST_FAIL" -eq 0 ]; then
    echo "ALL $ST_SCENARIO_COUNT SCENARIOS PASSED ($ST_PASS checks)"
    exit 0
  fi
  echo "FAILED: $ST_FAIL of $((ST_PASS + ST_FAIL)) checks, in: $ST_FAILED_SCENARIOS"
  exit 1
}
