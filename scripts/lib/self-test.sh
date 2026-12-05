# shellcheck shell=bash
#
# self-test.sh -- The helpers of the self-tests that shell scripts of this repository carry. Sourced, never run.
#
# A self-test opens with st_begin, which sets ST_CASES, ST_FAILED and ST_SERVER_PIDS and creates ST, the self-test's temporary directory, and closes with st_finish. st_start_server reads ST_SERVER_JS, the Node.js server it starts, and adds each server's id to ST_SERVER_PIDS.

# st_begin <stem> <tool>...: creates ST, private to the user, and removes it and stops every server on exit. When a tool is not on the PATH, fails the tools-on-path case, prints the summary and returns 1.
st_begin() {
  local stem="$1" tool
  shift
  ST_CASES=0
  ST_FAILED=0
  ST_SERVER_PIDS=""
  ST="$(umask 077; mktemp -d "${TMPDIR:-/tmp}/openvaa-$stem-test.XXXXXX")"
  trap st_cleanup EXIT
  for tool in "$@"; do
    if ! command -v "$tool" > /dev/null 2>&1; then
      st_result "tools-on-path" fail
      st_finish
      return 1
    fi
  done
}

# Stops the servers st_start_server started and removes ST.
st_cleanup() {
  st_stop_servers
  [ -z "${ST:-}" ] || rm -rf "$ST"
}

# Stops the servers st_start_server started, waits for each to exit and empties ST_SERVER_PIDS.
st_stop_servers() {
  local pid
  for pid in ${ST_SERVER_PIDS:-}; do
    kill "$pid" 2> /dev/null || true
    wait "$pid" 2> /dev/null || true
  done
  ST_SERVER_PIDS=""
}

# Prints the summary line and returns 0 when no case failed.
st_finish() {
  echo "self_test summary cases=$ST_CASES failed=$ST_FAILED"
  [ "$ST_FAILED" -eq 0 ]
}

# $1 = case name, $2 = pass or fail. Prints the case's line and counts it.
st_result() {
  ST_CASES=$((ST_CASES + 1))
  if [ "$2" = "pass" ]; then
    echo "self_test $1 PASS"
  else
    echo "self_test $1 FAIL"
    ST_FAILED=$((ST_FAILED + 1))
  fi
}

# st_expect <case> <condition...>: the case passes when the condition holds.
st_expect() {
  local name="$1"
  shift
  if "$@"; then st_result "$name" pass; else st_result "$name" fail; fi
}

# Whether the text $1 holds the string $2.
st_has() { case "$1" in *"$2"*) return 0 ;; *) return 1 ;; esac; }
# Whether the text $1 does not hold the string $2.
st_lacks() { case "$1" in *"$2"*) return 1 ;; *) return 0 ;; esac; }
# Whether $1 and $2 are the same string.
st_equals() { [ "$1" = "$2" ]; }

# st_start_server <mode> [<argument>...]: starts a server of the given mode and sets ST_PORT. The server receives the mode, the file it writes the port it listens on to, then the further arguments.
st_start_server() {
  local port_file="$ST/port.$1" waited=0
  node -e "$ST_SERVER_JS" "$1" "$port_file" "${@:2}" &
  ST_SERVER_PIDS="$ST_SERVER_PIDS $!"
  while [ ! -s "$port_file" ] && [ "$waited" -lt 50 ]; do
    sleep 0.1
    waited=$((waited + 1))
  done
  ST_PORT="$(cat "$port_file" 2> /dev/null || true)"
  [ -n "$ST_PORT" ]
}
