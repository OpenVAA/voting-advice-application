#!/usr/bin/env bash
#
# e2e-run.sh -- Perform exactly ONE preflight-confirmed E2E run and leave behind a
#               complete, machine-readable evidence directory.
#
# Usage:
#   - tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/run-01
#   - tests/scripts/e2e-run.sh --run-dir /abs/path/run-01 --project eperm07-term-trigger
#   - tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/run-01 --project perm-locale-subset --no-deps
#   - FRONTEND_PORT=5273 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/run-01
#   - FRONTEND_PORT=5173 PLAYWRIGHT_EDGE_HOST_MODE=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/run-01 --no-db-reset --no-watch --project edge-host-mode
#   - FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/run-01 --no-db-reset --no-watch --project central-bank-id
#   - tests/scripts/e2e-run.sh --self-test
#
#   --run-dir <path>   REQUIRED. Where every artifact for this run lands. A relative path is resolved against the REPO ROOT, never against $PWD, so the script behaves identically from any working directory.
#   --project <name>   OPTIONAL. Restrict the run to one Playwright project. With no
#                      --project the run is the full gate suite, invoked exactly as the root `test:e2e` script does (including --grep-invert @probe).
#   --no-db-reset      OPTIONAL. Skip the database reset; Supabase is still started (via `yarn db:start`) so the readiness poll below has something to poll. Use it to run against a database a previous run left behind -- the suite creates and owns its own project, so a reset is not a precondition of a correct run.
#   --no-watch         OPTIONAL. Start only the frontend dev server (`yarn dev:clean && yarn workspace @openvaa/frontend dev`), not `yarn _dev:concurrent`, which adds the shared-package watcher under `concurrently --kill-others-on-fail`. The Vite process is the same one either starts, so the preflight and the project scoping are unchanged. The packages must already be built (`yarn build`); CI passes it because its build step does that and nothing changes them during the run.
#   --vite-debug       OPTIONAL. Start the dev server with DEBUG=vite:time,vite:deps, which adds to devserver.log, ISO-stamped, Vite's request durations (logged when a response ends, so a request that is never answered leaves no line) and the dependency optimizer's events. Recorded in env-posture.txt as vite_debug.
#   --grep <pattern>   OPTIONAL. Passed to Playwright as --grep <pattern>, to run only the tests whose title matches. Recorded in env-posture.txt as grep.
#   --no-restore       OPTIONAL. Skip the closing restore of the checkout's stack (`yarn db:stop`, then `yarn db:start`) that puts back the edge runtime the identity provider's function server replaced. Meant only for a run followed by stopping the stack, which discards the restore. The stack is left without its edge-runtime container, and a later wrapper run refuses such a stack with status 9 while preparing the identity provider, so before any other use of it run `yarn db:stop && yarn db:start`. restore.txt says the restore was skipped. Recorded in env-posture.txt as restore=skipped (restore=on without the flag).
#   --workers <n>      OPTIONAL. A positive whole number, passed to Playwright as --workers=<n>, overriding the config's worker count. Recorded in env-posture.txt as workers_override.
#   --no-deps          OPTIONAL, and only together with --project. Passed to Playwright as --no-deps, so the named project runs without the projects it depends on. For iterating on one terminal-node spec that seeds its own data; not evidence of a green suite. Recorded in env-posture.txt as no_deps=1.
#
# PLAYWRIGHT_EDGE_HOST_MODE (environment, OPT-IN). Set, the run serves the Edge Functions in host mode: the Edge file also carries PROJECT_RESOLUTION=host, ADMIN_ORIGIN=http://admin.localhost:$FRONTEND_PORT and the template's MAIL_REPLY_TO line, and the Playwright config collects the `edge-host-mode` project. `central-recovery`, `admin-across-hosts` and `two-project-isolation` need this variable together with PLAYWRIGHT_FRONTEND_HOST_MODE. The wrapper refuses the variable without --project as a usage error, before anything is created or started, and the config refuses it with a project that needs another set of variables. The links of such a run start with http://<label>.localhost:5173 and http://admin.localhost:5173, which the local redirect entries admit on port 5173 only, so the wrapper refuses the variable with any other FRONTEND_PORT as a usage error, before anything is created or started. The opt-in run installs the test-only definer helper public.test_project_primary_host_set from apps/supabase/supabase/tests/fixtures/edge-host-mode.psql. The helpers of both host modes, this one and the frontend's below, are dropped together at the start of every run, in case an interrupted opt-in run left one, and in an opt-in run's teardown, before the stack is restored. Installs and drops write their output to host-mode-helpers.log. Recorded in env-posture.txt as edge_mode=host (edge_mode=single without the variable). The specs of every run receive the function server's log path in E2E_EDGE_LOG.
#
# PLAYWRIGHT_DOWNSTREAM_FIXTURE (environment, OPT-IN). Set, the dev server is started with OPENVAA_INSTANCE_DIR naming tests/downstream-fixture/instance, so the app serves the in-repository downstream fixture as its overlay (its Admin page, navigation entry, project selection, messages and asset), and the Playwright config collects the opt-in project `downstream-fixture`. The wrapper refuses the variable without --project as a usage error, before anything is created or started, and the config refuses it with any other project. Only the dev server's process gets the variable; without PLAYWRIGHT_DOWNSTREAM_FIXTURE the dev server is started with OPENVAA_INSTANCE_DIR unset, so it serves the repository's own instance/. Refused together with either host-mode variable as a usage error, before anything is created or started. Recorded in env-posture.txt as instance=fixture (instance=repo without the variable).
#
# PLAYWRIGHT_FRONTEND_HOST_MODE (environment, OPT-IN). Set, the run serves the frontend in host mode on *.localhost:5173, for the opt-in projects `central-bank-id`, which needs this variable alone, and `central-recovery`, `admin-across-hosts` and `two-project-isolation`, which need PLAYWRIGHT_EDGE_HOST_MODE too: the dev server is started with PROJECT_RESOLUTION=host and DEPLOYMENT_HOSTS=admin.localhost, so http://admin.localhost:5173 is the central host, and the mock issuer with MOCK_OIDC_REDIRECT_URIS=http://admin.localhost:5173/api/oidc/central-callback, the one callback it then accepts; without the variable the dev server is started with PROJECT_RESOLUTION and DEPLOYMENT_HOSTS unset. Before Playwright starts, and so before its preflight, the run installs the test-only definer helper public.test_project_subdomain_set from apps/supabase/supabase/tests/fixtures/frontend-host-mode.psql, records the deployment's tenant_zone in tenant-zone-before.txt (the literal NULL when it has none), sets it to localhost, ensures the suite project and maps e2e.localhost to it as its verified primary subdomain host. Playwright is started with .localhost added to NO_PROXY and no_proxy. The teardown, before the stack is restored, deletes every subdomain host under localhost (the non-primary ones first, which the one-primary rule requires; a primary still refused because its project keeps a host of another kind is a warning naming the host and the project), puts the recorded tenant_zone back and drops the helper. Every run that finds tenant_zone = 'localhost' or a subdomain host under localhost at its start, left by an interrupted opt-in run, deletes those hosts and puts tenant_zone back to NULL, logging it. The steps on the hosts and the tenant_zone write their output to frontend-host-mode.log, the helper's to host-mode-helpers.log, and a failed step before Playwright ends the run with status 3. Refused as a usage error, before anything is created or started, without --project, with any FRONTEND_PORT other than 5173 and together with PLAYWRIGHT_DOWNSTREAM_FIXTURE; the config refuses it with a project that needs another set of variables; it may be combined with PLAYWRIGHT_EDGE_HOST_MODE. Recorded in env-posture.txt as frontend_mode=host (frontend_mode=single without the variable).
#
#   --self-test        Instead of an E2E run, exercise the host-suspend heartbeat on its own, in a scratch directory: it must stay silent on an awake host under CPU load, and under a hold shorter than its threshold, and it must end the run as void when it is held with SIGSTOP for longer than the threshold. Then the key server's bind decision: the loopback on macOS, the address a stubbed lookup answers on Linux, and a refusal on Linux when the lookup answers no address or the unspecified one. Needs no database, no dev server and no --run-dir. HEARTBEAT_SELF_TEST_AWAKE_S (default 15) is the length of the loaded leg and HEARTBEAT_SELF_TEST_BUSY_LOOPS (default: one per CPU) the number of busy loops it runs; the leg prints the distribution of the wake-up lateness it observed, which is the measurement the threshold rests on.
#
# Prerequisites:
#   - `yarn install` has run and Playwright browsers are installed (`yarn playwright install`)
#   - Docker is running. This script starts Supabase itself, via `yarn db:reset` (or `yarn db:start` under --no-db-reset).
#   - NOTHING is already listening on $FRONTEND_PORT. This script SPAWNS AND OWNS its own dev server; a surviving listener would either trip Vite's `strictPort` or, worse, wildcard shadow-bind and serve a different checkout to the suite.
#   - Nothing is listening on port 8777 or 9443 (each moved by 10 per stack slot), and `python3` is on the PATH: it serves the identity provider's JWKS document. The stack's edge-runtime container is running, with `bash`, `timeout` and `getent` in it: on Linux the key server's address is looked up there, and on every host the wrapper probes the key server from there.
#
# The script automatically:
#   1. Neutralises the environment -- unsets the three EPERM07_ forcing knobs and CI -- and records the resulting retry/worker posture as evidence
#   2. Records provenance: UTC start timestamp, git HEAD, working-tree cleanliness
#   3. Holds a sleep assertion for the life of the run where `caffeinate` exists (macOS), so that an idle host is not put to sleep under the suite, and records in env-posture.txt whether it does. Then starts the host-suspend heartbeat: a background loop that sleeps a fixed interval and compares the wall-clock time that passed with that interval. A process that is not scheduled does not see time pass, so a gap far beyond the interval means the wrapper was not scheduled for that long, a suspended host (a laptop asleep, a paused virtual machine) being the usual cause, and every deadline Playwright measures on the wall clock has been running through it. On such a gap the run ends as VOID: the marker file VOID-host-suspend.txt is written into the run directory, Playwright is stopped through the teardown of step 9, and the wrapper exits 8. Every beat is recorded in heartbeat.log, one line each: the wall clock in epoch milliseconds, then the milliseconds by which the beat was late. The host's load averages and the processes using the most CPU are recorded in env-posture.txt at the start of the run and again at the start of teardown, and copied into the void marker beside the macOS sleep log of the gap; they decide nothing. Beside the heartbeat a host sampler writes host-state.log, one line of key=value fields every HOST_STATE_INTERVAL_S seconds (default 5) from before the database preparation to the end of teardown: load averages, available memory, used swap, Linux pressure stall information and the executables using the most CPU; it decides nothing either
#   4. Refuses a root .env that still assigns a retired Supabase key variable, or whose SUPABASE_SECRET_KEY holds the legacy service-role JWT (scripts/assert-env-names-current.mjs, whose lines name each one and what to set), then prepares the database: `yarn db:reset` (which starts Supabase first) -- unless --no-db-reset is given, in which case it only runs `yarn db:start` and leaves the existing data in place. The command's output lands in the run directory as db-reset.log or db-start.log, without the stack's status and so without its keys. Then clears the support throttle windows of the projects the specs file tickets into (tests/scripts/fixtures/support-throttle-clear.psql; output in support-throttle-clear.log), so that no run finds a ceiling spent by the one before. Then installs the link-request completion witness, which no migration creates, from apps/supabase/supabase/tests/fixtures/invitation-link-witness.psql (idempotent; a reset removes it); its output lands in witness.log. Every SQL step runs with the host's `psql` when there is one and otherwise with `psql` inside the stack's database container
#   5. POLLS REST + Storage for readiness and asserts the `public-assets` bucket is listed -- `db:status` passing is NOT readiness -- then prepares the identity provider's test environment, starts the mock OIDC issuer and serves `identity-callback` with that environment (see "The identity provider's environment" below)
#   6. ASSERTS $FRONTEND_PORT has no listener, then spawns the frontend dev server -- root `yarn dev` without its `yarn db:start`, so the stack's status and keys are never printed into the log -- with its stdout+stderr redirected into the run directory as devserver.log, and waits for the port to accept connections. It refuses to adopt a foreign listener, and at teardown it kills only processes in its own spawned process group. The dev server is given the identity provider's test environment and trusts the mock issuer's committed certificate through NODE_EXTRA_CA_CERTS
#   7. Runs Playwright, in a process group of its own, with per-run JSON and HTML reporter output; the specs receive the dev server log's path in E2E_DEVSERVER_LOG and the function server's in E2E_EDGE_LOG
#   8. Captures the served-application preflight verdict by counting its fixed failure headline in the captured stdout
#   9. Tears down FROM A TRAP: stops the heartbeat, stops Playwright if it is still running, tears the dev server down, asserts the port has no listener, stops the function server, the JWKS server and the mock issuer, restores the checkout's stack's edge runtime, stops the host sampler, and releases the sleep assertion
#   10. Records the UTC end timestamp and the wrapper's own exit status (wrapper-exit)
#
# The identity provider's environment, described in full in the section The identity provider's environment of tests/README.md. From the committed test keys and the mock issuer's constants, every run prepares, outside the repository, the Edge file, the dev server's environment and the JWKS document; the Edge file's PUBLIC_PROJECT_ID is the one the mailing functions read.
# It serves the JWKS document on port 8777, starts the mock OIDC issuer on port 9443 (each moved by 10 per stack slot), and runs `supabase functions serve identity-callback --no-verify-jwt --env-file <the Edge file>`, which replaces the checkout's stack's edge runtime.
# On every exit once the preparation began, the wrapper restores the stack with `yarn db:stop` then `yarn db:start` and records each check in restore.txt, unless --no-restore is given.
# A preparation that fails, or a stack that is not restored, ends the run with status 9.
# Certificate verification is never disabled: the dev server trusts the one committed certificate (tests/tests/support/mock-oidc-cert.pem) through NODE_EXTRA_CA_CERTS, and the browser contexts of the projects that navigate to the mock issuer set `ignoreHTTPSErrors`. A `yarn test:e2e` against a server started without this environment fails the identity-provider specs; it does not skip them.
#
# Style follows apps/supabase/benchmarks/scripts/run-benchmarks.sh (shebang form, header block, `set -euo pipefail`, script-location-relative paths, "${VAR:-default}" env defaults).
#
# `tests/scripts/determinism-batch.sh` LOOPS this script; it is deliberately a separate, independently testable unit that performs exactly one run.
#
# Exit codes -- the caller must be able to branch on the status alone:
#   0    the run completed and Playwright reported success; under --self-test, every case passed.
#   1    Playwright reported failures; under --self-test, a case failed.
#   2    usage error.
#   3    database preparation failed -- `yarn db:reset`, or `yarn db:start` under --no-db-reset, or, in any run, clearing the support throttle windows, installing the link-request witness, dropping the host-mode helpers, or reading or restoring the deployment's tenant_zone, or, in an opt-in host-mode run, installing its helper or (the frontend host mode) mapping e2e.localhost. The failing step's log in the run directory holds its output.
#   4    the readiness poll timed out (or the secret key it needs, SUPABASE_SECRET_KEY, is unavailable).
#   5    the dev server never started listening, or the port was already occupied before the spawn (this wrapper SPAWNS AND OWNS its server; adopting a foreign one is not evidence).
#   6    the run produced one or more preflight failures, or produced no preflight SUCCESS line at all (an unconfirmed run is not evidence either way).
#   7    the wrapper's preflight literals do not match tests/tests/support/preflight.ts, so its preflight verdict cannot be trusted.
#   8    the run is VOID: the wrapper was not scheduled for SUSPEND_THRESHOLD_MS or more while it ran, as a rule because the host was suspended. Neither a pass nor a test failure, whatever Playwright had reported by then, and it overrides every other status in this table. The run directory holds VOID-host-suspend.txt, which records the gap, the host's state at the start of the run and at the start of teardown and, on macOS, the sleep log inside the gap; the run is made again under a new run directory, and its test failures are not diagnosed.
#   9    the identity provider's environment could not be prepared -- the E2E project id did not resolve, the key server had no address to bind to, or the edge runtime did not reach it, among the rest -- or the checkout's stack could not be restored afterwards (restore.txt names the check that failed). Under --no-restore no restore is made, so only the preparation half applies. It overrides 0 and 1: a run whose stack was not put back is not evidence of a green suite, and a preparation failure is not a test failure. Status 8 still overrides it.
#   10   the root .env still assigns a Supabase key variable that was retired when the keys became publishable and secret keys, or its SUPABASE_SECRET_KEY holds the legacy service-role JWT, with which account-access drops every completion witness. The run stops before the database is prepared; the wrapper's output and env-names.log name each such line and what to set.
#   130  the run was INTERRUPTED (SIGINT/SIGTERM). Never 0: a caller counting consecutive green runs must record an abort as an abort, not as a green.

set -euo pipefail

# Auto-detect paths from script location -- cwd-independence is not optional here.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TESTS_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REPO_ROOT="$(cd "$TESTS_DIR/.." && pwd)"

# A checkout with a stack slot drives a stack of its own on ports of its own, and binds its own dev-server, key-server and issuer ports; see scripts/lib/stack-slot.sh. Without a slot nothing below moves.
# shellcheck source=../../scripts/lib/stack-slot.sh
. "$REPO_ROOT/scripts/lib/stack-slot.sh"
if ! stack_slot_export; then
  echo "e2e-run.sh: FATAL -- the stack slot file is malformed; fix or remove $STACK_SLOT_FILE" >&2
  exit 2
fi
STACK_PROJECT_ID="${SUPABASE_PROJECT_ID:-$(sed -n 's/^project_id = "\([^"]*\)"$/\1/p' "$REPO_ROOT/apps/supabase/supabase/config.toml" | head -n 1)}"

# FRONTEND_PORT defaults to 5273 (moved by the stack slot), NOT 5173: on the development host port 5173 is held by a Docker sibling's IPv6 wildcard bind. The port is passed as a shell PREFIX to both the dev server and the Playwright invocation -- never written into .env.
FRONTEND_PORT="${FRONTEND_PORT:-$(stack_slot_port 5273)}"
SUPABASE_URL="${SUPABASE_URL:-http://127.0.0.1:54321}"
READINESS_TIMEOUT_S="${READINESS_TIMEOUT_S:-120}"
DEVSERVER_TIMEOUT_S="${DEVSERVER_TIMEOUT_S:-180}"
# The in-run host sampler writes one line into host-state.log every HOST_STATE_INTERVAL_S seconds.
HOST_STATE_INTERVAL_S="${HOST_STATE_INTERVAL_S:-5}"

# The preflight's headlines are deliberately FIXED so they can be grepped, and both are EXPORTED CONSTANTS in tests/tests/support/preflight.ts so this wrapper can assert it is still grepping for strings that exist (see the drift guard below). Do not parse anything else out of human output.
#
# The SUCCESS headline is what makes the verdict a POSITIVE assertion. A pure absence check (`failures == 0`) cannot distinguish "the preflight passed" from "the preflight never ran" from "the literal was renamed" -- and a run counts as evidence only on a positive verdict.
PREFLIGHT_HEADLINE='E2E PREFLIGHT FAILED'
PREFLIGHT_OK_HEADLINE='E2E PREFLIGHT OK'

# The host-suspend heartbeat beats every HEARTBEAT_INTERVAL_S seconds. A beat that arrives SUSPEND_THRESHOLD_MS or more beyond the interval ends the run as void. The threshold sits between two measured quantities and is deliberately not configurable: the lateness of a beat on an awake host, which stays below a fifth of a second under a CPU load several times the core count, and the length of a system sleep, which is three seconds or more in all but a few cases and often minutes. `--self-test` prints the first for the host it runs on, and every run records its own in heartbeat.log.
HEARTBEAT_INTERVAL_S=2
SUSPEND_THRESHOLD_MS=3000
VOID_MARKER='VOID-host-suspend.txt'
HEARTBEAT_LOG='heartbeat.log'
HOST_STATE_LOG='host-state.log'
# A snapshot of the host's state lists the HOST_SNAPSHOT_TOP processes using the most CPU.
HOST_SNAPSHOT_TOP=10
# How long Playwright gets to shut down on SIGINT -- close its browsers, write its reports -- before its process group is killed.
PW_STOP_GRACE_S=15

RUN_DIR=""
PROJECT=""
VITE_DEBUG=false
GREP=""
WORKERS=""
NO_DEPS=false
DB_RESET=true
WATCH=true
RESTORE=true
SELF_TEST=false
# Whether the Edge Functions run in host mode for this run (PLAYWRIGHT_EDGE_HOST_MODE).
EDGE_HOST_MODE=false
if [ -n "${PLAYWRIGHT_EDGE_HOST_MODE:-}" ]; then EDGE_HOST_MODE=true; fi
# Whether the dev server serves the downstream fixture as its overlay (PLAYWRIGHT_DOWNSTREAM_FIXTURE).
DOWNSTREAM_FIXTURE=false
if [ -n "${PLAYWRIGHT_DOWNSTREAM_FIXTURE:-}" ]; then DOWNSTREAM_FIXTURE=true; fi
# Whether the frontend runs in host mode for this run (PLAYWRIGHT_FRONTEND_HOST_MODE), and whether the deployment's tenant_zone was recorded, after which the teardown puts it back.
FRONTEND_HOST_MODE=false
if [ -n "${PLAYWRIGHT_FRONTEND_HOST_MODE:-}" ]; then FRONTEND_HOST_MODE=true; fi
FRONTEND_ZONE_RECORDED=false
# Whether a host mode's test-only helper may be installed, after which the teardown drops both.
HOST_MODE_HELPER_INSTALLED=false
DEV_PID=""
HEARTBEAT_PID=""
HOST_STATE_PID=""
HOST_AT_START=""
SLEEP_ASSERTION_PID=""
PW_PID=""
TEE_PID=""
PW_PIPE_DIR=""
INTERRUPTED=0
IDP_DIR=""
IDP_STARTED=false
IDP_JWKS_PID=""
IDP_JWKS_BIND=""
IDP_FN_PID=""
EDGE_CONTAINER=""
MOCK_ISSUER_PID=""

# The identity provider's test environment. The mock issuer listens on MOCK_OIDC_PORT, the port of MOCK_ISSUER in tests/tests/support/mockOidcIssuer.ts, which the preparation step checks against the generated issuer. The edge runtime fetches the JWKS document from the host on IDP_JWKS_PORT.
IDP_JWKS_PORT="$(stack_slot_port 8777)"
MOCK_OIDC_PORT="$(stack_slot_port 9443)"
# Exported so that the issuer, the files generated from MOCK_ISSUER and the suite all name the same port.
export MOCK_OIDC_PORT
IDP_READY_TIMEOUT_S=180
MOCK_CERT="$TESTS_DIR/tests/support/mock-oidc-cert.pem"
# The mock issuer's entry, relative to the repository root, which the preparation step starts.
MOCK_ISSUER_ENTRY="tests/tests/support/mockOidcIssuerEntry.ts"
FUNCTIONS_DIR="$REPO_ROOT/apps/supabase/supabase/functions"

usage() {
  # Delimit the header block rather than hardcoding a line range: a fixed `sed -n '2,Np'` truncates the exit-code table the header tells the caller to branch on as soon as the header grows.
  sed -n '2,/^set -euo pipefail/p' "${BASH_SOURCE[0]}" | sed '$d'
}

# A value-taking flag given as the LAST argument must be a USAGE error, not a silent death. `VAR="${2:-}"; shift 2` looks safe but is not: with one positional left, `shift 2` fails, and under `set -euo pipefail` the script dies with exit 1 -- no message, no usage. Exit 1 is "Playwright reported failures" in the table above, so a caller branching on the status alone (which the table says it must be able to do) reads a typo as a test failure.
#
# $1 = flag name, $2 = the caller's remaining argument count ($#).
require_value() {
  if [ "$2" -lt 2 ]; then
    echo "e2e-run.sh: $1 requires a value" >&2
    usage >&2
    exit 2
  fi
}

# --- host-suspend heartbeat ---------------------------------------------------------

# Wall-clock time in whole milliseconds. perl is the sub-second clock macOS and Linux both carry (bash 3.2, which macOS ships, has none of its own); whole seconds from `date` keep the heartbeat beating where perl is absent.
now_ms() {
  perl -MTime::HiRes=time -e 'printf "%d\n", time * 1000' 2> /dev/null || echo "$(date +%s)000"
}

# An epoch-milliseconds value as a UTC stamp, through whichever of the BSD and GNU `date` forms this host has.
utc_of_ms() {
  local seconds=$(($1 / 1000))
  date -u -r "$seconds" +%FT%TZ 2> /dev/null || date -u -d "@$seconds" +%FT%TZ
}

# True while process $1 is running. A child that has exited but is not yet reaped still answers `kill -0`, so the state is read from ps.
is_running() {
  case "$(ps -o stat= -p "$1" 2> /dev/null)" in
    '' | Z*) return 1 ;;
    *) return 0 ;;
  esac
}

# How far beyond one interval the wall clock has moved since the last beat.
heartbeat_measure() {
  HB_NOW_MS="$(now_ms)"
  HB_LATE_MS=$((HB_NOW_MS - HB_LAST_MS - HEARTBEAT_INTERVAL_S * 1000))
}

# Ends the run as void when the last measurement reaches the threshold: the marker first, written whole, then the signal. The owner's teardown decides on the marker, so a signal that arrives late or not at all changes nothing.
heartbeat_void_if_late() {
  if [ "$HB_LATE_MS" -lt "$SUSPEND_THRESHOLD_MS" ]; then
    return 0
  fi
  {
    echo "VOID -- the wrapper was not scheduled for $(((HB_LATE_MS + 500) / 1000)) s during this run."
    echo "The run is evidence about the tree in neither direction: make it again under a new run directory. A suspended host is the usual cause; the host's state at the start of the run and at the start of teardown and the sleep log inside the gap, appended at teardown, tell a sleep from a stall of an awake host."
    echo "last_beat_before_gap_utc=$(utc_of_ms "$HB_LAST_MS")"
    echo "first_beat_after_gap_utc=$(utc_of_ms "$HB_NOW_MS")"
    echo "last_beat_before_gap_ms=$HB_LAST_MS"
    echo "first_beat_after_gap_ms=$HB_NOW_MS"
    echo "gap_ms=$HB_LATE_MS"
    echo "heartbeat_interval_s=$HEARTBEAT_INTERVAL_S"
    echo "suspend_threshold_ms=$SUSPEND_THRESHOLD_MS"
  } > "$HB_DIR/.void-marker.tmp"
  mv -f "$HB_DIR/.void-marker.tmp" "$HB_DIR/$VOID_MARKER"
  kill -USR1 "$HB_OWNER" 2> /dev/null
  exit 0
}

# SIGTERM is how the owner stops the heartbeat. It takes one last measurement first, because a gap that opened after the last full beat is otherwise never compared: a run that ends within one interval of a wake would keep the status Playwright gave it.
heartbeat_stop() {
  kill "$HB_SLEEPER" 2> /dev/null
  heartbeat_measure
  heartbeat_void_if_late
  exit 0
}

# The heartbeat loop. Run it in a background subshell: `( suspend_heartbeat <owner pid> <directory> ) &`.
#
# $1 = the process that is signalled with SIGUSR1 on a suspend, and whose death ends the loop, so a wrapper that was killed outright leaves no heartbeat behind.
# $2 = the directory the marker and the lateness log are written into.
#
# The sleep runs in the background and is waited for, so that SIGTERM interrupts the wait at once instead of being held until the sleep returns.
suspend_heartbeat() {
  set +e
  HB_OWNER="$1"
  HB_DIR="$2"
  HB_SLEEPER=""
  HB_LAST_MS="$(now_ms)"
  trap heartbeat_stop TERM
  while kill -0 "$HB_OWNER" 2> /dev/null; do
    sleep "$HEARTBEAT_INTERVAL_S" &
    HB_SLEEPER=$!
    wait "$HB_SLEEPER"
    heartbeat_measure
    echo "$HB_NOW_MS $HB_LATE_MS" >> "$HB_DIR/$HEARTBEAT_LOG"
    heartbeat_void_if_late
    HB_LAST_MS="$HB_NOW_MS"
  done
}

# --- host state ---------------------------------------------------------------------

# A snapshot of the host, as lines env-posture.txt and the void marker carry: `host_<label>_utc=` and `host_<label>_uptime=` (the load averages are in it), then the HOST_SNAPSHOT_TOP processes using the most CPU as `#   <%cpu> <pid> <command>` comment lines. The executable alone is listed, never its arguments, which can hold secrets of other processes on the host.
host_snapshot() {
  echo "host_${1}_utc=$(date -u +%FT%TZ)"
  echo "host_${1}_uptime=$(uptime 2> /dev/null | sed 's/^ *//')"
  echo "# host_${1}_top_cpu, as %cpu pid command:"
  { LC_ALL=C ps -Ao pcpu=,pid=,comm= 2> /dev/null | LC_ALL=C sort -rn | head -n "$HOST_SNAPSHOT_TOP" | cut -c1-200 | sed 's/^ */#   /'; } || true
}

# The sleep log's entries inside a gap, for the void marker. $1 and $2 are the gap's bounds in epoch milliseconds. On macOS, `pmset -g log` lines open with the local time and name the event in their fourth field; the Sleep and DarkWake entries between the bounds are counted and the first few listed. A host without pmset records that it keeps no log this reads.
host_sleep_log_in_gap() {
  if ! command -v pmset > /dev/null 2>&1; then
    echo "host_sleep_log=none (no pmset on this host)"
    return 0
  fi
  local from to entries
  from="$(date -r "$(($1 / 1000))" '+%Y-%m-%d %H:%M:%S')"
  to="$(date -r "$(($2 / 1000 + 1))" '+%Y-%m-%d %H:%M:%S')"
  entries="$(pmset -g log 2> /dev/null | LC_ALL=C awk -v from="$from" -v to="$to" '
    ($4 == "Sleep" || $4 == "DarkWake") { stamp = $1 " " $2; if (stamp >= from && stamp <= to) print }
  ')"
  echo "host_sleep_log=pmset -g log"
  if [ -z "$entries" ]; then
    echo "host_sleep_entries_in_gap=0"
  else
    echo "host_sleep_entries_in_gap=$(printf '%s\n' "$entries" | wc -l | tr -d ' ')"
    printf '%s\n' "$entries" | head -n 20 | cut -c1-200 | sed 's/^/#   /'
  fi
}

# One line of host state for host-state.log, as space-separated key=value fields: ms (epoch milliseconds), load1/load5/load15, mem_avail_kb, swap_used_kb, the avg10 of the some and full lines of Linux pressure stall information for cpu, memory and io (psi_<resource>_<some|full>_avg10), and top, the HOST_SNAPSHOT_TOP processes using the most CPU as <%cpu>:<executable> joined by commas. A source this host does not have gives `na`. The executable alone is listed, never its arguments, which can hold secrets of other processes on the host.
host_state_line() {
  local load="" l1=na l5=na l15=na mem=na swap=na psi="" res res_key kind v top
  if [ -r /proc/loadavg ]; then
    load="$(cut -d' ' -f1-3 /proc/loadavg 2> /dev/null)" || load=""
  else
    load="$(sysctl -n vm.loadavg 2> /dev/null | tr -d '{}')" || load=""
  fi
  # shellcheck disable=SC2086 # split into the three averages on purpose
  set -- $load
  if [ $# -ge 3 ]; then
    l1="$1" l5="$2" l15="$3"
  fi
  if [ -r /proc/meminfo ]; then
    mem="$(LC_ALL=C awk '$1 == "MemAvailable:" { print $2 }' /proc/meminfo 2> /dev/null)" || mem=""
    swap="$(LC_ALL=C awk '$1 == "SwapTotal:" { t = $2 } $1 == "SwapFree:" { f = $2 } END { if (t != "" && f != "") print t - f }' /proc/meminfo 2> /dev/null)" || swap=""
    [ -n "$mem" ] || mem=na
    [ -n "$swap" ] || swap=na
  fi
  for res in cpu memory io; do
    for kind in some full; do
      v=""
      if [ -r "/proc/pressure/$res" ]; then
        v="$(LC_ALL=C awk -v k="$kind" '$1 == k { for (i = 2; i <= NF; i++) if ($i ~ /^avg10=/) { sub(/^avg10=/, "", $i); print $i } }' "/proc/pressure/$res" 2> /dev/null)" || v=""
      fi
      case "$res" in memory) res_key=mem ;; *) res_key="$res" ;; esac
      psi="$psi psi_${res_key}_${kind}_avg10=${v:-na}"
    done
  done
  top="$({ LC_ALL=C ps -Ao pcpu=,pid=,comm= 2> /dev/null | LC_ALL=C sort -rn | head -n "$HOST_SNAPSHOT_TOP" | LC_ALL=C awk '{ c = $3; for (i = 4; i <= NF; i++) c = c "_" $i; printf "%s%s:%s", (NR > 1 ? "," : ""), $1, substr(c, 1, 100) }'; } || true)"
  echo "ms=$(now_ms) load1=$l1 load5=$l5 load15=$l15 mem_avail_kb=$mem swap_used_kb=$swap${psi} top=${top:-na}"
}

# SIGTERM is how the owner stops the sampler: it stops the sleep it waits for, writes one last line and exits 0.
host_state_stop() {
  kill "$HS_SLEEPER" 2> /dev/null
  host_state_line >> "$HS_DIR/$HOST_STATE_LOG" 2> /dev/null
  exit 0
}

# The host sampler loop, beside the heartbeat. Run it in a background subshell: `( host_state_sampler <owner pid> <directory> ) &`.
#
# $1 = the process whose death ends the loop, so a wrapper that was killed outright leaves no sampler behind.
# $2 = the directory host-state.log is written into.
#
# It records and decides nothing: it never signals the owner and never writes the void marker, so it changes no exit status. The sleep runs in the background and is waited for, so that SIGTERM ends it at once.
host_state_sampler() {
  set +e
  HS_OWNER="$1"
  HS_DIR="$2"
  HS_SLEEPER=""
  trap host_state_stop TERM
  while kill -0 "$HS_OWNER" 2> /dev/null; do
    host_state_line >> "$HS_DIR/$HOST_STATE_LOG" 2> /dev/null
    sleep "$HOST_STATE_INTERVAL_S" &
    HS_SLEEPER=$!
    wait "$HS_SLEEPER"
  done
}

# --- the key server's address ------------------------------------------------------------

# Defined before the self-test, which exercises the bind decision.

# What `host.docker.internal` resolves to inside the stack's edge-runtime container, as `getent hosts host.docker.internal` prints it there: the address first.
edge_bridge_lookup() {
  docker exec "$EDGE_CONTAINER" getent hosts host.docker.internal 2> /dev/null
}

# True when $1 is one IPv4 or IPv6 address that names an interface: not empty, nothing but address characters, and not the unspecified address, all of whose digits are zero and on which a server listens on every interface.
is_interface_address() {
  case "$1" in
    '' | *[!0-9A-Fa-f.:]*) return 1 ;;
    *[1-9A-Fa-f]*) return 0 ;;
    *) return 1 ;;
  esac
}

# Prints the address the key server binds to, IDP_JWKS_BIND: 127.0.0.1 on macOS; on Linux, the first field of what `host.docker.internal` resolves to inside the edge-runtime container. Fails, printing nothing, when that answer is no interface address, or on any other kernel, so that the server is never bound to every interface.
# $1 is the kernel name (default `uname -s`) and $2 the command that prints the lookup (default edge_bridge_lookup); the self-test passes both.
idp_jwks_bind_address() {
  local kernel="${1:-$(uname -s)}" lookup="${2:-edge_bridge_lookup}" address=""
  case "$kernel" in
    Darwin) address=127.0.0.1 ;;
    Linux) address="$("$lookup" | awk 'NR == 1 { print $1 }')" || address="" ;;
  esac
  is_interface_address "$address" || return 1
  printf '%s' "$address"
}

# The host of a URL for the address $1: an IPv6 address in brackets.
url_host() {
  case "$1" in
    *:*) printf '[%s]' "$1" ;;
    *) printf '%s' "$1" ;;
  esac
}

# The status line the key server answers to the edge runtime: from inside the edge-runtime container, bash's /dev/tcp opens host.docker.internal on IDP_JWKS_PORT and asks for /jwks, within 10 s. HTTP/1.1, so that the server keeps the connection open and the probe closes it first, as the edge runtime's own fetch does (see the server's note on TIME_WAIT). Empty when nothing answers.
edge_jwks_probe() {
  docker exec "$EDGE_CONTAINER" timeout 10 bash -c 'exec 3<> "/dev/tcp/host.docker.internal/$1" && printf "GET /jwks HTTP/1.1\r\nHost: host.docker.internal\r\n\r\n" >&3 && head -n 1 <&3' probe "$IDP_JWKS_PORT" 2> /dev/null | tr -d '\r' || true
}

# --- the worker count ------------------------------------------------------------------

# The worker count tests/playwright.config.ts resolves with CI unset, as this script leaves it: 4 under GitHub Actions, 3 on a declared slow host (E2E_SLOW_HOST=1), otherwise 6. e2eRunPosture.test.ts holds it to the config's expression.
config_workers() {
  if [ "${GITHUB_ACTIONS:-}" = true ]; then
    echo 4
  elif [ "${E2E_SLOW_HOST:-}" = 1 ]; then
    echo 3
  else
    echo 6
  fi
}

# The worker count the run uses: --workers when one was given, otherwise the config's.
expected_workers() {
  if [ -n "${WORKERS:-}" ]; then
    echo "$WORKERS"
  else
    config_workers
  fi
}

# --- heartbeat self-test --------------------------------------------------------------

ST_SIGNALS=0
ST_FAILED=0
ST_CASES=0
ST_PIDS=""
ST_SCRATCH=""
ST_HB=""
ST_DIR=""

st_case() {
  # $1 = pass | FAIL, $2 = the case, $3 = what was observed
  ST_CASES=$((ST_CASES + 1))
  if [ "$1" != pass ]; then
    ST_FAILED=$((ST_FAILED + 1))
  fi
  echo "self-test: $1  $2: $3"
}

st_start() {
  # $1 = case directory name. Starts one heartbeat owned by this shell.
  ST_DIR="$ST_SCRATCH/$1"
  mkdir -p "$ST_DIR"
  ST_SIGNALS=0
  (suspend_heartbeat "$$" "$ST_DIR") &
  ST_HB=$!
  ST_PIDS="$ST_PIDS $ST_HB"
}

st_marker() {
  if [ -f "$ST_DIR/$VOID_MARKER" ]; then echo present; else echo absent; fi
}

st_max_late() {
  LC_ALL=C awk 'BEGIN { max = "none" } { if (max == "none" || $2 > max) max = $2 } END { print max }' "$ST_DIR/$HEARTBEAT_LOG" 2> /dev/null
}

st_cleanup() {
  local status=$?
  set +e
  # shellcheck disable=SC2086 # a list of pids, split on purpose
  kill -KILL $ST_PIDS 2> /dev/null
  # The scratch directory holds one directory per case and, in each, only the files a heartbeat or a host sampler writes and the pid list of the void-path case. They are removed by name and the directories with rmdir, so nothing is ever deleted recursively.
  local dir
  if [ -n "$ST_SCRATCH" ] && [ -d "$ST_SCRATCH" ]; then
    for dir in "$ST_SCRATCH"/*/; do
      [ -d "$dir" ] || continue
      rm -f "$dir$HEARTBEAT_LOG" "$dir$VOID_MARKER" "$dir.void-marker.tmp" "$dir$HOST_STATE_LOG" "${dir}pids"
      rmdir "$dir"
    done
    rmdir "$ST_SCRATCH"
  fi
  exit "$status"
}

self_test() {
  set +e
  local awake_s busy hold_short_s hold_long_s settle_s i loops beats waited gap children child alive kernel bind s
  local owner hs lines bad gone wrapper_status hb_pid hs_pid
  awake_s="${HEARTBEAT_SELF_TEST_AWAKE_S:-15}"
  busy="${HEARTBEAT_SELF_TEST_BUSY_LOOPS:-$(getconf _NPROCESSORS_ONLN 2> /dev/null || echo 4)}"
  for i in "$awake_s" "$busy"; do
    case "$i" in
      '' | *[!0-9]*)
        echo "e2e-run.sh: HEARTBEAT_SELF_TEST_AWAKE_S and HEARTBEAT_SELF_TEST_BUSY_LOOPS must be whole numbers" >&2
        exit 2
        ;;
    esac
  done
  # Whole seconds throughout. A hold delays one beat by at most its own length, so a hold one second short of the threshold stays below it whatever the phase of the beat; a hold of threshold + interval + 1 s delays a beat by more than the threshold whatever the phase.
  hold_short_s=$((SUSPEND_THRESHOLD_MS / 1000 - 1))
  if [ "$hold_short_s" -lt 1 ]; then hold_short_s=1; fi
  hold_long_s=$(((SUSPEND_THRESHOLD_MS + 999) / 1000 + HEARTBEAT_INTERVAL_S + 1))
  settle_s=$((HEARTBEAT_INTERVAL_S + 1))

  ST_SCRATCH="$(mktemp -d "${TMPDIR:-/tmp}/e2e-run-self-test.XXXXXX")" || exit 1
  trap st_cleanup EXIT
  trap 'exit 130' INT TERM
  trap 'ST_SIGNALS=$((ST_SIGNALS + 1))' USR1
  echo "self-test: interval ${HEARTBEAT_INTERVAL_S} s, threshold ${SUSPEND_THRESHOLD_MS} ms; loaded leg ${awake_s} s with ${busy} busy loop(s)"

  # 1. Awake under CPU load: no marker, no signal, and the loop kept beating.
  st_start awake-loaded
  loops=""
  i=0
  while [ "$i" -lt "$busy" ]; do
    (
      trap 'exit 0' TERM
      while :; do :; done
    ) &
    loops="$loops $!"
    i=$((i + 1))
  done
  ST_PIDS="$ST_PIDS$loops"
  sleep "$awake_s"
  # shellcheck disable=SC2086 # a list of pids, split on purpose
  kill -TERM $loops 2> /dev/null
  # shellcheck disable=SC2086
  wait $loops 2> /dev/null
  kill -TERM "$ST_HB" 2> /dev/null
  wait "$ST_HB" 2> /dev/null
  beats="$(wc -l < "$ST_DIR/$HEARTBEAT_LOG" 2> /dev/null | tr -d ' ')"
  echo "self-test: wake-up lateness under load, ms beyond the interval: $(sort -n -k2,2 "$ST_DIR/$HEARTBEAT_LOG" 2> /dev/null | LC_ALL=C awk '
    { v[NR] = $2 }
    END {
      if (NR == 0) { print "no beat recorded"; exit }
      p95 = int(NR * 0.95); if (p95 < NR * 0.95) p95 += 1
      p99 = int(NR * 0.99); if (p99 < NR * 0.99) p99 += 1
      printf "%d beat(s), min %d, median %d, p95 %d, p99 %d, max %d", NR, v[1], v[int((NR + 1) / 2)], v[p95], v[p99], v[NR]
    }')"
  if [ "$(st_marker)" = absent ] && [ "$ST_SIGNALS" = 0 ] && [ "${beats:-0}" -ge 1 ]; then
    st_case pass "awake under load for ${awake_s} s" "no marker, no signal, ${beats} beat(s), largest lateness $(st_max_late) ms"
  else
    st_case FAIL "awake under load for ${awake_s} s" "marker $(st_marker), signals $ST_SIGNALS, ${beats:-0} beat(s), largest lateness $(st_max_late) ms"
  fi

  # 2. Held for less than the threshold: still silent.
  st_start held-short
  sleep "$settle_s"
  kill -STOP "$ST_HB"
  sleep "$hold_short_s"
  kill -CONT "$ST_HB"
  sleep "$settle_s"
  if [ "$(st_marker)" = absent ] && [ "$ST_SIGNALS" = 0 ]; then
    st_case pass "held with SIGSTOP for ${hold_short_s} s, below the threshold" "no marker, no signal, largest lateness $(st_max_late) ms"
  else
    st_case FAIL "held with SIGSTOP for ${hold_short_s} s, below the threshold" "marker $(st_marker), signals $ST_SIGNALS, largest lateness $(st_max_late) ms"
  fi
  kill -TERM "$ST_HB" 2> /dev/null
  wait "$ST_HB" 2> /dev/null

  # 3. Held for longer than the threshold, which is what a suspend looks like from inside: the marker, one signal, and the loop ends itself.
  st_start held-long
  sleep "$settle_s"
  kill -STOP "$ST_HB"
  sleep "$hold_long_s"
  kill -CONT "$ST_HB"
  waited=0
  while [ "$(st_marker)" = absent ] && [ "$waited" -lt $((settle_s + 2)) ]; do
    sleep 1
    waited=$((waited + 1))
  done
  sleep 1
  gap="$(sed -n 's/^gap_ms=//p' "$ST_DIR/$VOID_MARKER" 2> /dev/null)"
  if [ "$(st_marker)" = present ] && [ "$ST_SIGNALS" = 1 ] && [ "${gap:-0}" -ge "$SUSPEND_THRESHOLD_MS" ] && ! is_running "$ST_HB"; then
    st_case pass "held with SIGSTOP for ${hold_long_s} s, above the threshold" "marker written with gap_ms=${gap}, one signal, the loop ended itself"
  else
    st_case FAIL "held with SIGSTOP for ${hold_long_s} s, above the threshold" "marker $(st_marker), gap_ms=${gap:-none}, signals $ST_SIGNALS, loop $(is_running "$ST_HB" && echo still running || echo ended)"
  fi
  kill -KILL "$ST_HB" 2> /dev/null
  wait "$ST_HB" 2> /dev/null

  # 4. Stopped by its owner: the loop and the sleep it was waiting for are both gone, and nothing is reported.
  st_start stopped
  sleep 1
  children="$(pgrep -P "$ST_HB" 2> /dev/null | tr '\n' ' ')"
  kill -TERM "$ST_HB" 2> /dev/null
  wait "$ST_HB" 2> /dev/null
  sleep 1
  alive=""
  for child in $children; do
    if is_running "$child"; then alive="$alive $child"; fi
  done
  if [ -n "$children" ] && [ -z "$alive" ] && ! is_running "$ST_HB" && [ "$(st_marker)" = absent ] && [ "$ST_SIGNALS" = 0 ]; then
    st_case pass "stopped by its owner mid-interval" "the loop and its sleep (pid ${children% }) are gone, no marker, no signal"
  else
    st_case FAIL "stopped by its owner mid-interval" "children '${children% }', still running '${alive# }', marker $(st_marker), signals $ST_SIGNALS"
  fi

  # 5. Held for longer than the threshold and stopped by its owner before its next beat: the last measurement still reports the gap.
  st_start held-then-stopped
  sleep "$settle_s"
  kill -STOP "$ST_HB"
  sleep "$hold_long_s"
  kill -TERM "$ST_HB"
  kill -CONT "$ST_HB"
  wait "$ST_HB" 2> /dev/null
  sleep 1
  gap="$(sed -n 's/^gap_ms=//p' "$ST_DIR/$VOID_MARKER" 2> /dev/null)"
  if [ "$(st_marker)" = present ] && [ "$ST_SIGNALS" = 1 ] && [ "${gap:-0}" -ge "$SUSPEND_THRESHOLD_MS" ]; then
    st_case pass "held for ${hold_long_s} s, then stopped by its owner before the next beat" "marker written with gap_ms=${gap}, one signal"
  else
    st_case FAIL "held for ${hold_long_s} s, then stopped by its owner before the next beat" "marker $(st_marker), gap_ms=${gap:-none}, signals $ST_SIGNALS"
  fi

  # 6. The host sampler writes contract-shaped lines, ends on SIGTERM, and ends by itself when its owner dies.
  ST_DIR="$ST_SCRATCH/host-state"
  mkdir -p "$ST_DIR"
  sleep 30 &
  owner=$!
  ST_PIDS="$ST_PIDS $owner"
  (HOST_STATE_INTERVAL_S=1 host_state_sampler "$owner" "$ST_DIR") &
  hs=$!
  ST_PIDS="$ST_PIDS $hs"
  sleep 3
  lines="$(wc -l < "$ST_DIR/$HOST_STATE_LOG" 2> /dev/null | tr -d ' ')"
  bad="$(LC_ALL=C awk '!/^ms=[0-9]+ load1=/ || !/ psi_cpu_some_avg10=/ || !/ top=/' "$ST_DIR/$HOST_STATE_LOG" 2> /dev/null | wc -l | tr -d ' ')"
  kill -TERM "$hs" 2> /dev/null
  wait "$hs" 2> /dev/null
  if [ "${lines:-0}" -ge 2 ] && [ "$bad" = 0 ] && ! kill -0 "$hs" 2> /dev/null; then
    st_case pass "the host sampler at a 1 s interval, stopped by SIGTERM" "${lines} contract-shaped line(s), the sampler is gone"
  else
    st_case FAIL "the host sampler at a 1 s interval, stopped by SIGTERM" "${lines:-0} line(s), ${bad} malformed, sampler $(kill -0 "$hs" 2> /dev/null && echo still running || echo gone)"
  fi
  (HOST_STATE_INTERVAL_S=1 host_state_sampler "$owner" "$ST_DIR") &
  hs=$!
  ST_PIDS="$ST_PIDS $hs"
  sleep 1
  kill -KILL "$owner" 2> /dev/null
  wait "$owner" 2> /dev/null
  gone=false
  waited=0
  while [ "$waited" -lt 4 ]; do
    if ! is_running "$hs"; then
      gone=true
      break
    fi
    sleep 0.5
    waited=$((waited + 1))
  done
  wait "$hs" 2> /dev/null
  if [ "$gone" = true ]; then
    st_case pass "the host sampler whose owner dies" "gone within 2 intervals"
  else
    st_case FAIL "the host sampler whose owner dies" "still running 2 intervals after its owner died"
  fi

  # 7. The void path with a host sampler alongside: an owner that tears down as the wrapper does on a suspend (SIGUSR1, then the sampler stopped, then exit 8) leaves no sampler behind.
  ST_DIR="$ST_SCRATCH/host-state-void"
  mkdir -p "$ST_DIR"
  (
    set +e
    owner="$(exec sh -c 'echo "$PPID"')"
    (suspend_heartbeat "$owner" "$ST_DIR") &
    hb_pid=$!
    (host_state_sampler "$owner" "$ST_DIR") &
    hs_pid=$!
    echo "$hb_pid $hs_pid" > "$ST_DIR/pids"
    trap 'kill -TERM "$hs_pid" 2> /dev/null; wait "$hs_pid" 2> /dev/null; kill -TERM "$hb_pid" 2> /dev/null' EXIT
    trap 'exit 8' USR1
    while :; do
      sleep 1 &
      wait $!
    done
  ) &
  owner=$!
  ST_PIDS="$ST_PIDS $owner"
  waited=0
  while [ ! -s "$ST_DIR/pids" ] && [ "$waited" -lt 10 ]; do
    sleep 1
    waited=$((waited + 1))
  done
  read -r hb_pid hs_pid < "$ST_DIR/pids"
  ST_PIDS="$ST_PIDS $hb_pid $hs_pid"
  sleep "$settle_s"
  kill -STOP "$hb_pid"
  sleep "$hold_long_s"
  kill -CONT "$hb_pid"
  wait "$owner" 2> /dev/null
  wrapper_status=$?
  sleep 1
  if [ "$(st_marker)" = present ] && [ "$wrapper_status" = 8 ] && ! is_running "$hs_pid" && ! is_running "$hb_pid"; then
    st_case pass "the void path with a host sampler alongside, held with SIGSTOP for ${hold_long_s} s" "marker written, owner exited 8, no sampler and no heartbeat left behind"
  else
    st_case FAIL "the void path with a host sampler alongside, held with SIGSTOP for ${hold_long_s} s" "marker $(st_marker), owner status ${wrapper_status}, sampler $(is_running "$hs_pid" && echo still running || echo gone), heartbeat $(is_running "$hb_pid" && echo still running || echo gone)"
  fi

  # 8. The key server's bind address on macOS: the loopback, decided on this host when it is one, where Docker Desktop forwards `host.docker.internal` to it.
  kernel="$(uname -s)"
  if [ "$kernel" = Darwin ]; then
    bind="$(idp_jwks_bind_address)"
  else
    bind="$(idp_jwks_bind_address Darwin)"
  fi
  s=$?
  if [ "$s" = 0 ] && [ "$bind" = 127.0.0.1 ]; then
    st_case pass "the key server's bind address on macOS (this host: $kernel)" "127.0.0.1"
  else
    st_case FAIL "the key server's bind address on macOS (this host: $kernel)" "status $s, address '${bind}'"
  fi

  # 9. On Linux, the address `host.docker.internal` resolves to inside the edge-runtime container, its first field.
  st_lookup_bridge() { printf '172.17.0.1      host.docker.internal\n'; }
  bind="$(idp_jwks_bind_address Linux st_lookup_bridge)"
  s=$?
  if [ "$s" = 0 ] && [ "$bind" = 172.17.0.1 ]; then
    st_case pass "the key server's bind address on Linux" "the address the lookup answers, 172.17.0.1"
  else
    st_case FAIL "the key server's bind address on Linux" "status $s, address '${bind}'"
  fi

  # 10. On Linux, a lookup that answers no address refuses with status 1, rather than binding to every interface.
  st_lookup_none() { return 2; }
  bind="$(idp_jwks_bind_address Linux st_lookup_none)"
  s=$?
  if [ "$s" = 1 ] && [ -z "$bind" ]; then
    st_case pass "the key server's bind address on Linux, with no address for host.docker.internal" "refused (status $s), no address"
  else
    st_case FAIL "the key server's bind address on Linux, with no address for host.docker.internal" "status $s, address '${bind}'"
  fi

  # 11. On Linux, a lookup that answers the unspecified address refuses with status 1 too: it would listen on every interface.
  st_lookup_unspecified() { printf '%s.%s.%s.%s host.docker.internal\n' 0 0 0 0; }
  bind="$(idp_jwks_bind_address Linux st_lookup_unspecified)"
  s=$?
  if [ "$s" = 1 ] && [ -z "$bind" ]; then
    st_case pass "the key server's bind address on Linux, with the unspecified address for host.docker.internal" "refused (status $s), no address"
  else
    st_case FAIL "the key server's bind address on Linux, with the unspecified address for host.docker.internal" "status $s, address '${bind}'"
  fi

  if [ "$ST_FAILED" = 0 ]; then
    echo "e2e-run.sh: self-test passed: $ST_CASES case(s)." >&2
    exit 0
  fi
  echo "e2e-run.sh: self-test FAILED: $ST_FAILED of $ST_CASES case(s)." >&2
  exit 1
}

# --- argument parsing -------------------------------------------------------------

while [ $# -gt 0 ]; do
  case "$1" in
    --run-dir)
      require_value --run-dir $#
      RUN_DIR="$2"
      shift 2
      ;;
    --project)
      require_value --project $#
      PROJECT="$2"
      shift 2
      ;;
    --no-db-reset)
      # Boolean: no require_value call, one shift.
      DB_RESET=false
      shift
      ;;
    --no-watch)
      WATCH=false
      shift
      ;;
    --vite-debug)
      VITE_DEBUG=true
      shift
      ;;
    --no-restore)
      RESTORE=false
      shift
      ;;
    --grep)
      require_value --grep $#
      GREP="$2"
      shift 2
      ;;
    --workers)
      require_value --workers $#
      case "$2" in
        '' | *[!0-9]* | 0 | 0*)
          echo "e2e-run.sh: --workers takes a positive whole number, not '$2'" >&2
          usage >&2
          exit 2
          ;;
      esac
      WORKERS="$2"
      shift 2
      ;;
    --no-deps)
      NO_DEPS=true
      shift
      ;;
    --self-test)
      SELF_TEST=true
      shift
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    *)
      echo "e2e-run.sh: unknown argument '$1'" >&2
      usage >&2
      exit 2
      ;;
  esac
done

if [ "$SELF_TEST" = true ]; then
  if [ -n "$RUN_DIR" ] || [ -n "$PROJECT" ] || [ "$DB_RESET" != true ] || [ "$WATCH" != true ] || [ "$VITE_DEBUG" != false ] || [ -n "$GREP" ] || [ -n "$WORKERS" ] || [ "$NO_DEPS" != false ]; then
    echo "e2e-run.sh: --self-test takes no other argument" >&2
    exit 2
  fi
  self_test
fi

if [ -z "$RUN_DIR" ]; then
  echo "e2e-run.sh: --run-dir is required" >&2
  exit 2
fi

# Without --project, --no-deps would drop the dependency edges of the whole suite, which orders the specs that share the served project; refused before anything is created or started.
if [ "$NO_DEPS" = true ] && [ -z "$PROJECT" ]; then
  echo "e2e-run.sh: --no-deps needs --project <name>" >&2
  usage >&2
  exit 2
fi

# A mode variable makes the run serve what only its own opt-in projects expect; refused before anything is created or started.
if [ -z "$PROJECT" ]; then
  modes_set=""
  if [ "$EDGE_HOST_MODE" = true ]; then modes_set="$modes_set PLAYWRIGHT_EDGE_HOST_MODE"; fi
  if [ "$FRONTEND_HOST_MODE" = true ]; then modes_set="$modes_set PLAYWRIGHT_FRONTEND_HOST_MODE"; fi
  if [ "$DOWNSTREAM_FIXTURE" = true ]; then modes_set="$modes_set PLAYWRIGHT_DOWNSTREAM_FIXTURE"; fi
  if [ -n "$modes_set" ]; then
    echo "e2e-run.sh: --project <name> is needed with the opt-in variables set:$modes_set" >&2
    usage >&2
    exit 2
  fi
fi

# The Edge host-mode run's links are admitted by the local redirect entries on port 5173 only; refused before anything is created or started.
if [ "$EDGE_HOST_MODE" = true ] && [ "$FRONTEND_PORT" != 5173 ]; then
  echo "e2e-run.sh: PLAYWRIGHT_EDGE_HOST_MODE needs FRONTEND_PORT=5173, not FRONTEND_PORT=$FRONTEND_PORT: the host-mode links start with http://<label>.localhost:5173, which the local redirect entries admit on port 5173 only" >&2
  exit 2
fi

# The downstream fixture's run is a single-project run of its own and is never combined with the Edge Functions in host mode; refused before anything is created or started.
if [ "$DOWNSTREAM_FIXTURE" = true ] && [ "$EDGE_HOST_MODE" = true ]; then
  echo "e2e-run.sh: PLAYWRIGHT_DOWNSTREAM_FIXTURE and PLAYWRIGHT_EDGE_HOST_MODE cannot be set together: the downstream fixture's run is its own single-project run" >&2
  exit 2
fi

# The host-mode frontend is served on *.localhost:5173, and the mock issuer registers its central callback on that port; refused before anything is created or started.
if [ "$FRONTEND_HOST_MODE" = true ] && [ "$FRONTEND_PORT" != 5173 ]; then
  echo "e2e-run.sh: PLAYWRIGHT_FRONTEND_HOST_MODE needs FRONTEND_PORT=5173, not FRONTEND_PORT=$FRONTEND_PORT: the host-mode frontend is served on http://e2e.localhost:5173 and http://admin.localhost:5173, the mock issuer's registered callback is on port 5173, and the local redirect entries admit port 5173 only" >&2
  exit 2
fi

# The downstream fixture's run is a single-project run of its own; refused before anything is created or started.
if [ "$DOWNSTREAM_FIXTURE" = true ] && [ "$FRONTEND_HOST_MODE" = true ]; then
  echo "e2e-run.sh: PLAYWRIGHT_DOWNSTREAM_FIXTURE and PLAYWRIGHT_FRONTEND_HOST_MODE cannot be set together: the downstream fixture's run is its own single-project run" >&2
  exit 2
fi

# Resolve a relative --run-dir against the REPO ROOT (not $PWD) so the script is cwd-independent for relative and absolute paths alike.
case "$RUN_DIR" in
  /*) : ;;
  *) RUN_DIR="$REPO_ROOT/$RUN_DIR" ;;
esac

mkdir -p "$RUN_DIR"

# --- preflight literal drift guard ---------------------------------------------------

# Both greps below are only as good as the strings they look for. Bind them to the source of truth HERE, loudly, rather than through a comment: a rename in preflight.ts with a stale copy here would otherwise agree on "0 preflight failures" forever, which is precisely the false confirmation this wrapper exists to prevent.
PREFLIGHT_SRC="$TESTS_DIR/tests/support/preflight.ts"
for literal in "$PREFLIGHT_HEADLINE" "$PREFLIGHT_OK_HEADLINE"; do
  if ! grep -qF "$literal" "$PREFLIGHT_SRC" 2> /dev/null; then
    echo "e2e-run.sh: FATAL -- the literal '$literal' is not present in $PREFLIGHT_SRC." >&2
    echo "            This wrapper's preflight verdict is derived by grepping for it, so it" >&2
    echo "            would silently report a confirmed run. Re-sync the constants." >&2
    exit 7
  fi
done

# --- identity provider environment ------------------------------------------------------

# True while a process listens on TCP port $1.
port_held() {
  lsof -nP -iTCP:"$1" -sTCP:LISTEN > /dev/null 2>&1
}

# The HTTP status of an OPTIONS request to the function $1, or 000 when nothing answers.
function_options_status() {
  local code
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 -X OPTIONS "$SUPABASE_URL/functions/v1/$1" 2> /dev/null)" || true
  printf '%s' "${code:-000}"
}

# True when an HTTP status is below 500 and something answered.
answered_below_500() {
  case "$1" in
    2?? | 3?? | 4??) return 0 ;;
    *) return 1 ;;
  esac
}

# The functions of the tree: every directory under the functions directory that holds an index.ts.
function_names() {
  local d
  for d in "$FUNCTIONS_DIR"/*/; do
    if [ -f "${d}index.ts" ]; then basename "$d"; fi
  done
  return 0
}

# The name of the stack's edge-runtime container; empty when the stack's project id could not be read.
edge_container_name() {
  if [ -n "$STACK_PROJECT_ID" ]; then printf 'supabase_edge_runtime_%s' "$STACK_PROJECT_ID"; fi
}

# The issuer the edge-runtime container carries: that one variable, read by name, and nothing else of its environment.
edge_issuer() {
  docker exec "$EDGE_CONTAINER" printenv IDENTITY_PROVIDER_ISSUER 2> /dev/null | head -n 1 || true
}

# Stops a job started under `set -m`, whose pid is also its process-group id: SIGTERM to the group, then SIGKILL after 30 s.
stop_group() {
  local pid="$1" waited=0
  [ -n "$pid" ] || return 0
  kill -TERM -"$pid" 2> /dev/null || kill -TERM "$pid" 2> /dev/null
  while is_running "$pid" && [ "$waited" -lt 30 ]; do
    sleep 1
    waited=$((waited + 1))
  done
  if is_running "$pid"; then kill -KILL -"$pid" 2> /dev/null || kill -KILL "$pid" 2> /dev/null; fi
  wait "$pid" 2> /dev/null
  return 0
}

# Ends the run with status 9: the identity provider's environment could not be prepared. The teardown stops what was started and restores the stack.
idp_fail() {
  echo "e2e-run.sh: FATAL -- the identity provider's environment could not be prepared: $*" >&2
  echo "prepare: FAILED -- $*" >> "$RUN_DIR/idp-env.txt"
  exit 9
}

# Writes the Edge file, the dev server's environment and the JWKS document into $IDP_DIR, from the committed test keys and the mock issuer's constants. The Edge file's ASSETS_URL is the PUBLIC_SUPABASE_URL the dev server reads, so a mailed logo is fetched from the origin the browser uses. Prints nothing of what it writes.
generate_identity_provider_files() {
  (
    cd "$REPO_ROOT" &&
      IDP_OUT="$IDP_DIR" IDP_PROJECT_ID="$E2E_PROJECT_ID_RESOLVED" IDP_SITE_URL="http://127.0.0.1:$FRONTEND_PORT" \
        IDP_EDGE_HOST_MODE="$( [ "$EDGE_HOST_MODE" = true ] && echo 1 || echo 0 )" IDP_ADMIN_ORIGIN="http://admin.localhost:$FRONTEND_PORT" \
        IDP_ASSETS_URL="$(read_env_var PUBLIC_SUPABASE_URL)" IDP_JWKS_URI="http://host.docker.internal:$IDP_JWKS_PORT/jwks" npx --no-install tsx -e '
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { decryptionJwks, sigPrivJwk, sigPubJwk } from "./tests/tests/utils/testKeys";
import { MOCK_AUDIENCE, MOCK_ISSUER } from "./tests/tests/support/mockOidcIssuer";
import { edgeEnvLines } from "./tests/tests/utils/edgeEnvFile";
const out = process.env.IDP_OUT;
const template = readFileSync("apps/supabase/supabase/functions/.env.example", "utf8").split("\n");
const shellQuoted = (value) => "\x27" + value.replace(/\x27/g, "\x27\\\x27\x27") + "\x27";
if (!process.env.IDP_ASSETS_URL) throw new Error("PUBLIC_SUPABASE_URL is set neither in the environment nor in the root .env");
const serverSecret = randomBytes(32).toString("hex");
writeFileSync(
  join(out, "edge.env"),
  edgeEnvLines({
    template,
    projectId: process.env.IDP_PROJECT_ID,
    siteUrl: process.env.IDP_SITE_URL,
    assetsUrl: process.env.IDP_ASSETS_URL,
    jwksUri: process.env.IDP_JWKS_URI,
    serverSecret,
    provider: { decryptionJwks, clientId: MOCK_AUDIENCE, issuer: MOCK_ISSUER },
    hostMode: process.env.IDP_EDGE_HOST_MODE === "1" ? { adminOrigin: process.env.IDP_ADMIN_ORIGIN } : undefined
  }).join("\n") + "\n",
  { mode: 0o600 }
);
const frontend = {
  PUBLIC_IDENTITY_PROVIDER_TYPE: "idura-ftn",
  IDURA_DOMAIN: new URL(MOCK_ISSUER).host,
  IDURA_SIGNING_JWKS: JSON.stringify([sigPrivJwk]),
  IDURA_SIGNING_KEY_KID: String(sigPrivJwk.kid),
  IDENTITY_PROVIDER_DECRYPTION_JWKS: JSON.stringify(decryptionJwks),
  IDENTITY_PROVIDER_JWKS_URI: MOCK_ISSUER + "/.well-known/openid-configuration/jwks",
  IDENTITY_PROVIDER_ISSUER: MOCK_ISSUER,
  PUBLIC_IDENTITY_PROVIDER_CLIENT_ID: MOCK_AUDIENCE,
  IDENTITY_CALLBACK_SERVER_SECRET: serverSecret
};
writeFileSync(
  join(out, "frontend.env"),
  Object.entries(frontend).map(([name, value]) => "export " + name + "=" + shellQuoted(value)).join("\n") + "\n",
  { mode: 0o600 }
);
writeFileSync(join(out, "playwright.env"), "export IDENTITY_CALLBACK_SERVER_SECRET=" + shellQuoted(serverSecret) + "\n", {
  mode: 0o600
});
writeFileSync(join(out, "expected-issuer"), MOCK_ISSUER + "\n");
mkdirSync(join(out, "jwks"));
writeFileSync(join(out, "jwks", "jwks"), JSON.stringify({ keys: [sigPubJwk] }));
'
  )
}

# Step 5b: prepare the environment, serve the JWKS document and `identity-callback`, and wait until the edge runtime carries the generated issuer.
prepare_identity_provider() {
  local p f expected observed code waited holders probe
  for p in "$IDP_JWKS_PORT" "$MOCK_OIDC_PORT"; do
    if port_held "$p"; then
      holders="$(lsof -nP -tiTCP:"$p" -sTCP:LISTEN 2> /dev/null | tr '\n' ' ')" || true
      idp_fail "port $p already has a listener (pids: ${holders% })"
    fi
  done
  if [ ! -f "$MOCK_CERT" ]; then idp_fail "the mock issuer's certificate $MOCK_CERT is missing"; fi
  if ! command -v python3 > /dev/null 2>&1; then idp_fail "python3 is not on the PATH; it serves the JWKS document"; fi
  EDGE_CONTAINER="$(edge_container_name)"
  if [ -z "$EDGE_CONTAINER" ]; then idp_fail "the project id could not be read from apps/supabase/supabase/config.toml"; fi
  echo "edge_container=$EDGE_CONTAINER" >> "$RUN_DIR/idp-env.txt"

  IDP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/e2e-run-idp.XXXXXX")" || idp_fail "no temporary directory could be made"
  case "$IDP_DIR" in
    "$REPO_ROOT" | "$REPO_ROOT"/*) idp_fail "the temporary directory is inside the repository" ;;
  esac
  chmod 700 "$IDP_DIR"
  if ! generate_identity_provider_files; then idp_fail "the files could not be generated from the committed test keys"; fi
  for f in edge.env frontend.env playwright.env expected-issuer jwks/jwks; do
    if [ ! -s "$IDP_DIR/$f" ]; then idp_fail "the generated file $f is missing or empty"; fi
  done
  expected="$(tr -d '\n' < "$IDP_DIR/expected-issuer")"
  case "$expected" in
    *":$MOCK_OIDC_PORT") ;;
    *) idp_fail "the mock issuer's issuer does not name port $MOCK_OIDC_PORT" ;;
  esac

  if ! IDP_JWKS_BIND="$(idp_jwks_bind_address)"; then
    IDP_JWKS_BIND=""
    # On Linux the lookup runs inside the edge-runtime container, which is down after a host restart until the stack is restarted.
    if [ "$(uname -s)" = Linux ] && [ "$(docker inspect -f '{{.State.Running}}' "$EDGE_CONTAINER" 2> /dev/null)" != true ]; then
      idp_fail "the edge-runtime container $EDGE_CONTAINER is not running, so host.docker.internal could not be looked up inside it; restart the stack with yarn db:stop, then yarn db:start"
    fi
    idp_fail "the JWKS server has no address to bind to: on $(uname -s), host.docker.internal resolves to no interface address inside $EDGE_CONTAINER (getent hosts host.docker.internal), and the server is never bound to every interface"
  fi
  echo "jwks_bind=$IDP_JWKS_BIND" >> "$RUN_DIR/idp-env.txt"

  echo "e2e-run.sh: serving the JWKS document on $IDP_JWKS_BIND port $IDP_JWKS_PORT ..."
  set -m
  # A threaded static server bound to the one address given, as `python3 -m http.server --bind` is, but speaking HTTP/1.1 with keep-alive, so the edge runtime pools its connection and closes it itself.
  # When the server closes first, Docker Desktop's network stack holds that connection's TIME_WAIT for about a minute and silently drops a new connection that reuses its port, and the JWKS fetch in identity-callback times out.
  python3 -c '
import argparse, functools, http.server, socket
arguments = argparse.ArgumentParser()
arguments.add_argument("--bind", required=True)
arguments.add_argument("port", type=int)
arguments.add_argument("directory")
options = arguments.parse_args()
class Handler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
class Server(http.server.ThreadingHTTPServer):
    address_family = socket.AF_INET6 if ":" in options.bind else socket.AF_INET
Server((options.bind, options.port), functools.partial(Handler, directory=options.directory)).serve_forever()
' --bind "$IDP_JWKS_BIND" "$IDP_JWKS_PORT" "$IDP_DIR/jwks" > "$RUN_DIR/idp-jwks-server.log" 2>&1 < /dev/null &
  IDP_JWKS_PID=$!
  set +m
  waited=0
  while :; do
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "http://$(url_host "$IDP_JWKS_BIND"):$IDP_JWKS_PORT/jwks" 2> /dev/null)" || true
    if [ "$code" = 200 ]; then break; fi
    if ! is_running "$IDP_JWKS_PID"; then idp_fail "the JWKS server exited before answering; see $RUN_DIR/idp-jwks-server.log"; fi
    if [ "$waited" -ge 30 ]; then idp_fail "the JWKS server did not answer 200 within 30 s (last status ${code:-none})"; fi
    sleep 1
    waited=$((waited + 1))
  done
  echo "jwks_server=http://$(url_host "$IDP_JWKS_BIND"):$IDP_JWKS_PORT/jwks answered 200" >> "$RUN_DIR/idp-env.txt"
  echo "e2e-run.sh: key server bound to $IDP_JWKS_BIND"

  echo "e2e-run.sh: starting the mock OIDC issuer on 127.0.0.1 port $MOCK_OIDC_PORT ..."
  set -m
  (
    cd "$REPO_ROOT" || exit 1
    # The frontend host-mode run's provider registers the central callback alone, so a tenant's own callback is refused at authorize.
    if [ "$FRONTEND_HOST_MODE" = true ]; then
      export MOCK_OIDC_REDIRECT_URIS="http://admin.localhost:$FRONTEND_PORT/api/oidc/central-callback"
    else
      unset MOCK_OIDC_REDIRECT_URIS
    fi
    MOCK_OIDC_PORT="$MOCK_OIDC_PORT" exec npx --no-install tsx "$MOCK_ISSUER_ENTRY"
  ) > "$RUN_DIR/mock-issuer.log" 2>&1 < /dev/null &
  MOCK_ISSUER_PID=$!
  set +m
  # The issuer's certificate is self-signed, so the readiness probe does not verify it; the dev server trusts it through NODE_EXTRA_CA_CERTS.
  waited=0
  while :; do
    code="$(curl -sk -o /dev/null -w '%{http_code}' --max-time 5 "$expected/.well-known/openid-configuration/jwks" 2> /dev/null)" || true
    if [ "$code" = 200 ]; then break; fi
    if ! is_running "$MOCK_ISSUER_PID"; then idp_fail "the mock issuer exited before answering; see $RUN_DIR/mock-issuer.log"; fi
    if [ "$waited" -ge 30 ]; then idp_fail "the mock issuer did not answer 200 within 30 s (last status ${code:-none})"; fi
    sleep 1
    waited=$((waited + 1))
  done
  echo "mock_issuer=$expected answered 200" >> "$RUN_DIR/idp-env.txt"

  echo "e2e-run.sh: serving identity-callback with the generated Edge file ..."
  # From here on the checkout's stack's edge runtime is being replaced: every exit restores it.
  IDP_STARTED=true
  set -m
  (
    cd "$REPO_ROOT/apps/supabase/supabase" &&
      exec npx --no-install supabase functions serve identity-callback --no-verify-jwt --env-file "$IDP_DIR/edge.env"
  ) > "$RUN_DIR/idp-functions.log" 2>&1 < /dev/null &
  IDP_FN_PID=$!
  set +m
  # The default container answers OPTIONS until it is replaced, so readiness is the generated issuer read back from the container, not the status alone.
  waited=0
  while :; do
    if ! is_running "$IDP_FN_PID"; then idp_fail "the function server exited before it was ready; see $RUN_DIR/idp-functions.log"; fi
    observed="$(edge_issuer)"
    code="$(function_options_status identity-callback)"
    if [ "$observed" = "$expected" ] && answered_below_500 "$code"; then break; fi
    if [ "$waited" -ge "$IDP_READY_TIMEOUT_S" ]; then
      idp_fail "identity-callback did not carry the generated issuer and answer OPTIONS below 500 within ${IDP_READY_TIMEOUT_S} s (OPTIONS $code)"
    fi
    sleep 2
    waited=$((waited + 2))
  done
  # The edge runtime that now carries the issuer must reach the key server, or every identity-provider test fails on a JWKS fetch that times out.
  probe="$(edge_jwks_probe)"
  echo "jwks_reachable_from_edge=${probe:-none}" >> "$RUN_DIR/idp-env.txt"
  case "$probe" in
    *" 200"*) echo "e2e-run.sh: the edge runtime reached the key server: $probe" ;;
    *) idp_fail "the edge runtime did not reach the key server: the probe from inside $EDGE_CONTAINER to host.docker.internal:$IDP_JWKS_PORT/jwks answered '${probe:-nothing}', not 200" ;;
  esac
  {
    echo "IDENTITY_PROVIDER_ISSUER=$observed"
    echo "identity_callback_options=$code"
    echo "ready_after_s=$waited"
    echo "node_extra_ca_certs=${MOCK_CERT#"$REPO_ROOT"/}"
    echo "prepare: ok"
  } >> "$RUN_DIR/idp-env.txt"
  echo "e2e-run.sh: identity-callback ready after ${waited} s (OPTIONS $code, the generated issuer read back)"
}

# Removes the generated files by name and their directories with rmdir, so nothing is ever deleted recursively.
remove_identity_provider_files() {
  [ -n "$IDP_DIR" ] && [ -d "$IDP_DIR" ] || return 0
  rm -f "$IDP_DIR/edge.env" "$IDP_DIR/frontend.env" "$IDP_DIR/playwright.env" "$IDP_DIR/expected-issuer" "$IDP_DIR/jwks/jwks"
  rmdir "$IDP_DIR/jwks" 2> /dev/null
  if ! rmdir "$IDP_DIR" 2> /dev/null; then
    echo "e2e-run.sh: WARNING -- the temporary directory $IDP_DIR holds a file this wrapper did not write; it was left in place" >&2
  fi
  return 0
}

# Prints yes when teardown restores the checkout's stack: the function server replaced its edge runtime and --no-restore was not given. Prints no otherwise.
restore_wanted() {
  if [ "${IDP_STARTED:-false}" = true ] && [ "${RESTORE:-true}" = true ]; then
    echo yes
  else
    echo no
  fi
}

# Restores the checkout's stack after the function server: `yarn db:stop` then `yarn db:start`, because stopping the function server removes the edge-runtime container and `yarn db:start` alone does not bring it back. Writes every check into restore.txt; true only when every check held.
# The two commands run in process groups of their own, which job control gives them: a terminal sends Ctrl-C to its foreground group, and Node takes the interrupts this shell ignores as deadly again.
restore_stack() {
  local ok=true s started_s stop_s fn code tries names p
  {
    echo "restore started: $(date -u +%FT%TZ)"
    if ! cd "$REPO_ROOT"; then
      echo "cd to the repository root: FAILED"
      ok=false
    fi
    set -m
    started_s=$(date +%s)
    (
      yarn db:stop 2>&1 | node "$SCRIPT_DIR/withhold-stack-keys.mjs" > "$RUN_DIR/restore-db-stop.log"
      exit "${PIPESTATUS[0]}"
    ) < /dev/null &
    wait "$!"
    s=$?
    stop_s=$(($(date +%s) - started_s))
    echo "yarn db:stop: exit $s after ${stop_s} s"
    [ "$s" -eq 0 ] || ok=false
    started_s=$(date +%s)
    (
      yarn db:start 2>&1 | node "$SCRIPT_DIR/withhold-stack-keys.mjs" > "$RUN_DIR/restore-db-start.log"
      exit "${PIPESTATUS[0]}"
    ) < /dev/null &
    wait "$!"
    s=$?
    set +m
    echo "yarn db:start: exit $s after $(($(date +%s) - started_s)) s"
    [ "$s" -eq 0 ] || ok=false
    running_names="$(docker ps --format '{{.Names}}' 2> /dev/null || true)"
    if printf '%s\n' "$running_names" | grep -x -- "$EDGE_CONTAINER" > /dev/null; then
      echo "edge-runtime container $EDGE_CONTAINER: running"
    else
      echo "edge-runtime container $EDGE_CONTAINER: NOT running"
      ok=false
    fi
    names="$(function_names)"
    if [ -z "$names" ]; then
      echo "no directory with an index.ts under apps/supabase/supabase/functions/"
      ok=false
    fi
    for fn in $names; do
      tries=0
      code="$(function_options_status "$fn")"
      while ! answered_below_500 "$code" && [ "$tries" -lt 30 ]; do
        sleep 2
        tries=$((tries + 1))
        code="$(function_options_status "$fn")"
      done
      echo "OPTIONS $fn: $code"
      answered_below_500 "$code" || ok=false
    done
    for p in "$IDP_JWKS_PORT" "$MOCK_OIDC_PORT"; do
      if port_held "$p"; then
        echo "port $p: STILL HELD"
        ok=false
      else
        echo "port $p: free"
      fi
    done
    echo "restore ended: $(date -u +%FT%TZ)"
    if [ "$ok" = true ]; then echo "restore: ok"; else echo "restore: FAILED"; fi
  } > "$RUN_DIR/restore.txt" 2>&1
  sed 's/^/e2e-run.sh: restore -- /' "$RUN_DIR/restore.txt"
  [ "$ok" = true ]
}

# --- teardown ---------------------------------------------------------------------

# Deterministic teardown from a TRAP: an interrupted run must not leave a listener behind to poison the next iteration of the batch.
cleanup() {
  local status=$?
  set +e
  # From here on the marker decides, not the signal: a beat that lands during teardown must not cut the teardown short.
  trap '' USR1
  # This shell ignores interrupts through the whole teardown, and the stack's restore runs out of their reach, so that a second Ctrl-C cannot leave the stack without its edge runtime or with the host mode's hosts and helpers.
  trap '' INT TERM
  # The heartbeat first. SIGTERM makes it take one last measurement, so a suspend it has not reported yet still leaves its marker before the status is settled below.
  if [ -n "$HEARTBEAT_PID" ]; then
    kill -TERM "$HEARTBEAT_PID" 2> /dev/null
    wait "$HEARTBEAT_PID" 2> /dev/null
  fi
  # The host's state as the run ends, taken before the stack is restored, which loads the host on its own account.
  local host_at_end=""
  if [ -f "$RUN_DIR/env-posture.txt" ]; then
    host_at_end="$(host_snapshot end)"
    echo "$host_at_end" >> "$RUN_DIR/env-posture.txt"
  fi
  # An interrupted run must NEVER report success. `$?` at trap entry is whatever the last command returned, which is routinely 0 mid-run -- so a caller looping this script would count an aborted run as a green, and a count of consecutive green runs would be silently wrong. Force the conventional 128+SIGINT status instead.
  if [ "$INTERRUPTED" = "1" ] && [ "$status" = "0" ]; then
    status=130
  fi
  # Playwright is still running only when the wait in step 7 was cut short, by an interrupt or by the heartbeat. SIGINT to its process group is what a terminal Ctrl-C delivers: Playwright closes its browsers and writes its reports. Whatever outlives the grace period is killed.
  local waited
  if [ -n "$PW_PID" ]; then
    kill -INT -"$PW_PID" 2> /dev/null
    waited=0
    while is_running "$PW_PID" && [ "$waited" -lt "$PW_STOP_GRACE_S" ]; do
      sleep 1
      waited=$((waited + 1))
    done
    kill -KILL -"$PW_PID" 2> /dev/null
    wait "$PW_PID" 2> /dev/null
    echo "$?" > "$RUN_DIR/exit"
  fi
  # tee ends by itself once every writer of the pipe is gone; it is not left behind if one is not.
  if [ -n "$TEE_PID" ]; then
    waited=0
    while is_running "$TEE_PID" && [ "$waited" -lt 5 ]; do
      sleep 1
      waited=$((waited + 1))
    done
    kill -TERM "$TEE_PID" 2> /dev/null
    wait "$TEE_PID" 2> /dev/null
  fi
  if [ -n "$PW_PIPE_DIR" ]; then
    rm -f "$PW_PIPE_DIR/stdout"
    rmdir "$PW_PIPE_DIR" 2> /dev/null
  fi
  if [ -n "$DEV_PID" ]; then
    # Kill the whole process group -- `yarn _dev:concurrent` fans out into concurrently + watch:shared + vite, and killing only the parent orphans the listener.
    stop_group "$DEV_PID"
  fi
  # Belt and braces: kill whatever still holds the port -- but ONLY processes in OUR OWN process group. The unscoped form `kill -9 $holders` would SIGKILL an operator's own `yarn dev`, or any unrelated process that happens to hold this port, on a run this wrapper did not start it for. `set -m` above puts the spawned job in its own group whose pgid equals $DEV_PID, so pgid membership is exactly "we spawned it".
  local holders pid pgid foreign
  holders="$(lsof -nP -tiTCP:"$FRONTEND_PORT" -sTCP:LISTEN 2>/dev/null || true)"
  foreign=""
  if [ -n "$holders" ] && [ -n "$DEV_PID" ]; then
    for pid in $holders; do
      pgid="$(ps -o pgid= -p "$pid" 2>/dev/null | tr -d ' ')"
      if [ "$pgid" = "$DEV_PID" ]; then
        kill -9 "$pid" 2>/dev/null
      else
        foreign="$foreign $pid"
      fi
    done
    sleep 1
  elif [ -n "$holders" ]; then
    foreign="$holders"
  fi
  if [ -n "$foreign" ]; then
    echo "e2e-run.sh: WARNING -- port $FRONTEND_PORT is held by process(es) this wrapper did" >&2
    echo "            not spawn; leaving them alone:$foreign" >&2
  fi
  holders="$(lsof -nP -tiTCP:"$FRONTEND_PORT" -sTCP:LISTEN 2>/dev/null || true)"
  if [ -n "$holders" ]; then
    echo "e2e-run.sh: WARNING -- port $FRONTEND_PORT still has a listener after teardown: $holders" >&2
  fi
  # The identity provider's servers, then the checkout's stack.
  if [ -n "$IDP_FN_PID" ]; then
    stop_group "$IDP_FN_PID"
    IDP_FN_PID=""
  fi
  if [ -n "$IDP_JWKS_PID" ]; then
    stop_group "$IDP_JWKS_PID"
    IDP_JWKS_PID=""
  fi
  if [ -n "$MOCK_ISSUER_PID" ]; then
    stop_group "$MOCK_ISSUER_PID"
    MOCK_ISSUER_PID=""
  fi
  remove_identity_provider_files
  # The frontend host mode's hosts and zone are put back while the stack is still up; what fails here the next run's start retries.
  if [ "$FRONTEND_ZONE_RECORDED" = true ]; then
    echo "restore at teardown: $(date -u +%FT%TZ)" >> "$FRONTEND_LOG"
    if ! frontend_hosts_delete; then
      echo "e2e-run.sh: WARNING -- deleting the hosts under localhost failed; see $FRONTEND_LOG. The next run's start deletes them." >&2
    fi
    if database_psql -v zone="$(cat "$RUN_DIR/tenant-zone-before.txt")" >> "$FRONTEND_LOG" 2>&1 << 'SQL'; then
UPDATE private.deployment_settings SET tenant_zone = NULLIF(:'zone', 'NULL');
SQL
      FRONTEND_ZONE_RECORDED=false
    else
      echo "e2e-run.sh: WARNING -- restoring the recorded tenant_zone failed; see $FRONTEND_LOG. The next run's start puts a tenant_zone of localhost back to NULL." >&2
    fi
  fi
  if [ "$HOST_MODE_HELPER_INSTALLED" = true ] && ! drop_host_mode_helpers; then
    echo "e2e-run.sh: WARNING -- dropping the host-mode helpers failed; see $RUN_DIR/host-mode-helpers.log. The next run's start drops them." >&2
  fi
  if [ "$(restore_wanted)" = yes ]; then
    echo "e2e-run.sh: restoring the checkout's stack's edge runtime: yarn db:stop, then yarn db:start ..."
    if ! restore_stack; then
      echo "e2e-run.sh: FATAL -- the checkout's stack was not restored; see $RUN_DIR/restore.txt" >&2
      case "$status" in
        0 | 1) status=9 ;;
      esac
    fi
  elif [ "$IDP_STARTED" = true ]; then
    echo "e2e-run.sh: --no-restore -- the checkout's stack's edge runtime was left as the function server left it; run yarn db:stop && yarn db:start before other use of the stack"
    echo "restore: skipped (--no-restore)" >> "$RUN_DIR/restore.txt"
  fi
  if [ -s "$RUN_DIR/$HEARTBEAT_LOG" ] && [ -f "$RUN_DIR/env-posture.txt" ]; then
    LC_ALL=C awk '{ if ($2 > max) max = $2 } END { printf "heartbeat_beats=%d\nheartbeat_max_late_ms=%d\n", NR, max }' "$RUN_DIR/$HEARTBEAT_LOG" >> "$RUN_DIR/env-posture.txt"
  fi
  # A suspended host voids the run whatever else happened to it: the status is 8 if and only if the marker exists.
  if [ -f "$RUN_DIR/$VOID_MARKER" ]; then
    status=8
    local gap_ms gap_from gap_until gap_from_ms gap_until_ms
    gap_ms="$(sed -n 's/^gap_ms=//p' "$RUN_DIR/$VOID_MARKER")"
    gap_from="$(sed -n 's/^last_beat_before_gap_utc=//p' "$RUN_DIR/$VOID_MARKER")"
    gap_until="$(sed -n 's/^first_beat_after_gap_utc=//p' "$RUN_DIR/$VOID_MARKER")"
    gap_from_ms="$(sed -n 's/^last_beat_before_gap_ms=//p' "$RUN_DIR/$VOID_MARKER")"
    gap_until_ms="$(sed -n 's/^first_beat_after_gap_ms=//p' "$RUN_DIR/$VOID_MARKER")"
    {
      echo "# The host at the start of the run and at the start of teardown, then the sleep log inside the gap."
      echo "$HOST_AT_START"
      echo "$host_at_end"
      host_sleep_log_in_gap "${gap_from_ms:-0}" "${gap_until_ms:-0}"
    } >> "$RUN_DIR/$VOID_MARKER" 2> /dev/null
    echo "e2e-run.sh: VOID -- the wrapper was not scheduled for about $(((gap_ms + 500) / 1000)) s between $gap_from and $gap_until." >&2
    echo "            This run is evidence about the tree in neither direction: make it again under a" >&2
    echo "            new run directory. The marker records the host's state and sleep log around the gap." >&2
    echo "            Marker: $RUN_DIR/$VOID_MARKER" >&2
    # On a GitHub Actions runner the failed step carries the name too, so the job is not read as a red tree.
    if [ -n "${GITHUB_ACTIONS:-}" ]; then
      echo "::error title=E2E run VOID (host suspended)::The runner did not run for about $(((gap_ms + 500) / 1000)) s during the E2E run. The run is void, not a test failure: re-run the job."
    fi
  fi
  # The host sampler is stopped once the teardown is done, so that its samples cover the teardown. It writes nothing that decides the status.
  if [ -n "$HOST_STATE_PID" ]; then
    kill -TERM "$HOST_STATE_PID" 2> /dev/null
    wait "$HOST_STATE_PID" 2> /dev/null
  fi
  # The assertion is released last, so that it covers the teardown too.
  if [ -n "$SLEEP_ASSERTION_PID" ]; then
    kill -TERM "$SLEEP_ASSERTION_PID" 2> /dev/null
    wait "$SLEEP_ASSERTION_PID" 2> /dev/null
  fi
  echo "$status" > "$RUN_DIR/wrapper-exit"
  date -u +%FT%TZ > "$RUN_DIR/ended"
  exit "$status"
}
on_signal() {
  INTERRUPTED=1
  exit 130
}
# The heartbeat's signal. The marker is already written when it arrives; the exit runs the teardown above, which stops Playwright and settles the status. A SIGUSR1 with no marker behind it did not come from the heartbeat, and ends the run as any other interrupt does.
on_suspend() {
  if [ -f "$RUN_DIR/$VOID_MARKER" ]; then
    exit 8
  fi
  INTERRUPTED=1
  exit 130
}
trap on_signal INT TERM
trap on_suspend USR1
trap cleanup EXIT

# --- 1. neutralise the environment, and record that it was neutralised --------------

# The forcing knobs must never leak into a run used as evidence.
unset EPERM07_FORCE_BUDGET_MS EPERM07_FORCE_CPU_RATE EPERM07_NO_VT || true
# CI matters TWICE over: with it set the config buys `retries: 3` and collapses to a single worker (`retries` and `workers` in playwright.config.ts), changing both the retry posture and the contention environment the failure actually lives in. A green produced that way proves nothing, and would itself be the "retried-until-green" the cardinal rule forbids.
unset CI || true

HOST_AT_START="$(host_snapshot start)"
{
  echo "# Environment posture for this run."
  echo "# Written BEFORE the run; the observed_* lines are appended from results.json AFTER it,"
  echo "# so the posture is auditable rather than asserted. The heartbeat_beats and"
  echo "# heartbeat_max_late_ms lines and the host_end_ snapshot are appended at teardown."
  echo "# The host-state samples taken through the run are in host-state.log."
  echo "ci_env=unset"
  echo "eperm07_knobs=unset"
  echo "frontend_port=$FRONTEND_PORT"
  echo "db_reset=$DB_RESET"
  echo "package_watcher=$WATCH"
  echo "vite_debug=$VITE_DEBUG"
  echo "grep=${GREP:-none}"
  echo "workers_override=${WORKERS:-none}"
  if [ "$RESTORE" = true ]; then echo "restore=on"; else echo "restore=skipped"; fi
  echo "no_deps=$( [ "$NO_DEPS" = true ] && echo 1 || echo 0 )"
  echo "edge_mode=$( [ "$EDGE_HOST_MODE" = true ] && echo host || echo single )"
  echo "instance=$( [ "$DOWNSTREAM_FIXTURE" = true ] && echo fixture || echo repo )"
  echo "frontend_mode=$( [ "$FRONTEND_HOST_MODE" = true ] && echo host || echo single )"
  echo "expected_retries=0"
  echo "expected_workers=$(expected_workers)"
  echo "heartbeat_interval_s=$HEARTBEAT_INTERVAL_S"
  echo "suspend_threshold_ms=$SUSPEND_THRESHOLD_MS"
  echo "host_state_interval_s=$HOST_STATE_INTERVAL_S"
  echo "host_state_log=$HOST_STATE_LOG"
  # Machine capacity at run start. Recorded, never enforced: a run is not refused for a busy machine, but an outlier can then be attributed from the run directory instead of reconstructed from outside it.
  echo "cpu_count=$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo unknown)"
  echo "containers_running=$(docker ps -q 2>/dev/null | wc -l | tr -d ' ')"
  echo "$HOST_AT_START"
} > "$RUN_DIR/env-posture.txt"

# --- 2. provenance ------------------------------------------------------------------

date -u +%FT%TZ > "$RUN_DIR/started"
git -C "$REPO_ROOT" rev-parse HEAD > "$RUN_DIR/head"
# A dirty tree is RECORDED, not rejected -- this wrapper is also run on work in progress.
git -C "$REPO_ROOT" status --porcelain > "$RUN_DIR/worktree-status.txt"
{
  echo "dirty_files=$(wc -l < "$RUN_DIR/worktree-status.txt" | tr -d ' ')"
} >> "$RUN_DIR/env-posture.txt"

echo "e2e-run.sh: run dir $RUN_DIR"
echo "e2e-run.sh: HEAD    $(cat "$RUN_DIR/head")"

# --- 3. sleep assertion and host-suspend heartbeat ---------------------------------------

# An idle host is put to sleep by the operating system, and the start of that transition spoils a run even when the CPU never stops and the heartbeat below sees no gap: the page's socket to the dev server closes, and the dev server's client answers a closed socket by reloading the page under the test. `caffeinate` holds the display, idle, disk and system sleep assertions until this wrapper exits (`-w`), and `-u` turns the display on when it is off. An assertion prevents an idle sleep; it does not prevent the sleep a closed lid forces. Whether one is held is recorded, so a run made where the command does not exist says so.
if command -v caffeinate > /dev/null 2>&1; then
  caffeinate -dimsu -w "$$" &
  SLEEP_ASSERTION_PID=$!
  echo "sleep_assertion=caffeinate -dimsu" >> "$RUN_DIR/env-posture.txt"
else
  echo "sleep_assertion=none" >> "$RUN_DIR/env-posture.txt"
fi

# The heartbeat is started before anything that takes time, so that a suspend during database preparation or the dev server's start voids the run as one during the suite does. A marker or a log an earlier run left in this directory would speak for this run, so both are cleared first.
rm -f "$RUN_DIR/$VOID_MARKER" "$RUN_DIR/.void-marker.tmp"
: > "$RUN_DIR/$HEARTBEAT_LOG"
(suspend_heartbeat "$$" "$RUN_DIR") &
HEARTBEAT_PID=$!
# The host sampler covers the same span and the teardown after it; its PID is recorded so that a run directory can show it is gone.
: > "$RUN_DIR/$HOST_STATE_LOG"
(host_state_sampler "$$" "$RUN_DIR") &
HOST_STATE_PID=$!
echo "host_state_pid=$HOST_STATE_PID" >> "$RUN_DIR/env-posture.txt"

# --- 4. database preparation -----------------------------------------------------------

# A root .env that still assigns a retired key variable would fail later and obscurely: the readiness poll would find no secret key, and the dev server no publishable one. A SUPABASE_SECRET_KEY holding the legacy JWT fails later still, as missing completion witnesses many specs into the run. The guard prints no value and names each line to change.
if ! node "$REPO_ROOT/scripts/assert-env-names-current.mjs" "$REPO_ROOT/.env" 2> "$RUN_DIR/env-names.log"; then
  cat "$RUN_DIR/env-names.log" >&2
  echo "e2e-run.sh: FATAL -- the root .env assigns a retired Supabase key variable or a legacy JWT secret key (lines above); change each line as it says, then run again." >&2
  exit 10
fi

# `yarn db:reset` is `yarn db:start && ... reset`, so it is ALSO what starts Supabase. A --no-db-reset that merely skipped this block would leave nothing to poll in step 5, turning a clean exit 3 into an exit 4 readiness timeout that names the wrong cause. The no-reset branch therefore still starts Supabase, and keeps exit 3 for a database-preparation failure.
#
# Starting Supabase ends with the stack's status, keys included, and the run directory is evidence that gets attached to a report or uploaded from CI. Both commands are therefore written through withhold-stack-keys.mjs, which copies everything else unchanged. The pipeline's status is the first failing command's (`pipefail`, set above), so a failed filter fails this step exactly as a failed start does, and nothing unfiltered is written in either case.
if [ "$DB_RESET" = true ]; then
  echo "e2e-run.sh: yarn db:reset (starts Supabase first) ..."
  if ! (cd "$REPO_ROOT" && yarn db:reset 2>&1 | node "$SCRIPT_DIR/withhold-stack-keys.mjs" > "$RUN_DIR/db-reset.log"); then
    echo "e2e-run.sh: FATAL -- yarn db:reset failed; see $RUN_DIR/db-reset.log" >&2
    exit 3
  fi
else
  echo "e2e-run.sh: --no-db-reset -- yarn db:start only, existing data left in place ..."
  if ! (cd "$REPO_ROOT" && yarn db:start 2>&1 | node "$SCRIPT_DIR/withhold-stack-keys.mjs" > "$RUN_DIR/db-start.log"); then
    echo "e2e-run.sh: FATAL -- yarn db:start failed; see $RUN_DIR/db-start.log" >&2
    exit 3
  fi
fi

# Runs psql on the stack's database as its owner, with the SQL on stdin or in the arguments. The host may have no psql; the stack's database container always does.
DB_CONTAINER="supabase_db_$STACK_PROJECT_ID"
if command -v psql > /dev/null 2>&1; then
  database_psql() { psql "postgresql://postgres:postgres@127.0.0.1:${SUPABASE_DB_PORT:-54322}/postgres" -v ON_ERROR_STOP=1 "$@"; }
else
  database_psql() { docker exec -i "$DB_CONTAINER" psql -U postgres -v ON_ERROR_STOP=1 "$@"; }
fi

# The support specs file tickets into projects whose ids are fixed, and the hourly throttle windows those tickets take from outlive a run, so every run starts with them cleared.
if ! database_psql < "$REPO_ROOT/tests/scripts/fixtures/support-throttle-clear.psql" > "$RUN_DIR/support-throttle-clear.log" 2>&1; then
  echo "e2e-run.sh: FATAL -- clearing the support throttle windows failed; see $RUN_DIR/support-throttle-clear.log" >&2
  exit 3
fi

# The link-request completion witness is a test instrument that no migration creates, so it is installed into the database after every start and reset, before any spec runs. The file is idempotent and ends by telling PostgREST to reload its schema, so the two functions are served at once.
WITNESS_FIXTURE="$REPO_ROOT/apps/supabase/supabase/tests/fixtures/invitation-link-witness.psql"
echo "e2e-run.sh: installing the link-request witness ..."
if ! database_psql < "$WITNESS_FIXTURE" > "$RUN_DIR/witness.log" 2>&1; then
  echo "e2e-run.sh: FATAL -- installing the link-request witness failed; see $RUN_DIR/witness.log" >&2
  exit 3
fi

# Each host mode has one test-only helper that writes a verified host, which no API role can: a primary custom host for the Edge host mode, a subdomain host for the frontend's. The frontend's fixture also installs a helper that sets the deployment's admin_second_factor, and records the value it found in a table; the drop writes that value back before it drops the table, so a value an interrupted run left is put back at the next run's start. A helper is installed for an opt-in run alone.
drop_host_mode_helpers() {
  echo "drop: $(date -u +%FT%TZ)" >> "$RUN_DIR/host-mode-helpers.log"
  database_psql >> "$RUN_DIR/host-mode-helpers.log" 2>&1 << 'SQL'
DROP FUNCTION IF EXISTS public.test_project_primary_host_set (uuid, text);
DROP FUNCTION IF EXISTS public.test_project_subdomain_set (uuid, text);
DROP FUNCTION IF EXISTS public.test_admin_second_factor_set (text);
DO $$
BEGIN
  IF to_regclass('private.test_admin_second_factor_before') IS NOT NULL THEN
    UPDATE private.deployment_settings s SET admin_second_factor = b.value FROM private.test_admin_second_factor_before b;
    DROP TABLE private.test_admin_second_factor_before;
  END IF;
END $$;
NOTIFY pgrst, 'reload schema';
SQL
}
# Installs the helper in the fixture file $1.
install_host_mode_helper() {
  echo "install $(basename "$1"): $(date -u +%FT%TZ)" >> "$RUN_DIR/host-mode-helpers.log"
  database_psql < "$1" >> "$RUN_DIR/host-mode-helpers.log" 2>&1
}
if ! drop_host_mode_helpers; then
  echo "e2e-run.sh: FATAL -- dropping the host-mode helpers failed; see $RUN_DIR/host-mode-helpers.log" >&2
  exit 3
fi
if [ "$EDGE_HOST_MODE" = true ] || [ "$FRONTEND_HOST_MODE" = true ]; then HOST_MODE_HELPER_INSTALLED=true; fi
if [ "$EDGE_HOST_MODE" = true ]; then
  echo "e2e-run.sh: installing the Edge host-mode helper ..."
  if ! install_host_mode_helper "$REPO_ROOT/apps/supabase/supabase/tests/fixtures/edge-host-mode.psql"; then
    echo "e2e-run.sh: FATAL -- installing the Edge host-mode helper failed; see $RUN_DIR/host-mode-helpers.log" >&2
    exit 3
  fi
fi
if [ "$FRONTEND_HOST_MODE" = true ]; then
  echo "e2e-run.sh: installing the frontend host-mode helper ..."
  if ! install_host_mode_helper "$REPO_ROOT/apps/supabase/supabase/tests/fixtures/frontend-host-mode.psql"; then
    echo "e2e-run.sh: FATAL -- installing the frontend host-mode helper failed; see $RUN_DIR/host-mode-helpers.log" >&2
    exit 3
  fi
fi

# A tenant zone of localhost, or a subdomain host under it, found at the start of any run was left by an interrupted opt-in run and is put back first, so no recorded zone is ever localhost.
FRONTEND_LOG="$RUN_DIR/frontend-host-mode.log"
# Deletes every subdomain host under localhost: the non-primary ones in one statement, then each primary on its own, since a primary whose project keeps a host of another kind is refused with OV104 and is reported as a WARNING line naming the host and the project.
frontend_hosts_delete_sql() {
  cat << 'SQL'
DELETE FROM public.project_domains WHERE kind = 'subdomain' AND host LIKE '%.localhost' AND NOT is_primary;
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT d.host, d.project_id FROM public.project_domains d WHERE d.kind = 'subdomain' AND d.host LIKE '%.localhost' AND d.is_primary LOOP
    BEGIN
      DELETE FROM public.project_domains WHERE host = r.host;
    EXCEPTION WHEN SQLSTATE 'OV104' THEN
      RAISE WARNING 'frontend host mode: the primary host % of project % was kept: the project has a host of another kind (OV104)', r.host, r.project_id;
    END;
  END LOOP;
END $$;
SQL
}
# Runs the delete; a kept primary is repeated on stderr from the log.
frontend_hosts_delete() {
  local out
  out="$(frontend_hosts_delete_sql | database_psql 2>&1)" || {
    printf '%s\n' "$out" >> "$FRONTEND_LOG"
    return 1
  }
  printf '%s\n' "$out" >> "$FRONTEND_LOG"
  if printf '%s\n' "$out" | grep -q 'WARNING:'; then
    printf '%s\n' "$out" | grep 'WARNING:' | sed 's/^/e2e-run.sh: /' >&2
    echo "e2e-run.sh: WARNING -- a host under localhost was kept; see $FRONTEND_LOG. The next run's start deletes it again." >&2
  fi
}
leftover="$(database_psql -At -c "SELECT (s.tenant_zone IS NOT DISTINCT FROM 'localhost') OR EXISTS (SELECT 1 FROM public.project_domains d WHERE d.kind = 'subdomain' AND d.host LIKE '%.localhost') FROM private.deployment_settings s" 2>> "$FRONTEND_LOG")" || {
  echo "e2e-run.sh: FATAL -- reading the deployment's tenant_zone failed; see $FRONTEND_LOG" >&2
  exit 3
}
if [ "$leftover" = t ]; then
  echo "leftover at start: $(date -u +%FT%TZ)" >> "$FRONTEND_LOG"
  if ! frontend_hosts_delete || ! database_psql -c "UPDATE private.deployment_settings SET tenant_zone = NULL WHERE tenant_zone = 'localhost'" >> "$FRONTEND_LOG" 2>&1; then
    echo "e2e-run.sh: FATAL -- restoring a tenant_zone left by an earlier frontend host-mode run failed; see $FRONTEND_LOG" >&2
    exit 3
  fi
  echo "e2e-run.sh: restored a tenant_zone left by an earlier frontend host-mode run" | tee -a "$FRONTEND_LOG"
fi

# --- 5. readiness poll (NOT a status check) -------------------------------------------

# Read a variable from the environment, falling back to the root .env. Never hardcode a key into a committed script (CLAUDE.md: never commit secrets).
read_env_var() {
  local name="$1"
  local value="${!name:-}"
  if [ -z "$value" ] && [ -f "$REPO_ROOT/.env" ]; then
    # Strip surrounding quotes and any CR; octal escapes avoid quoting ambiguity.
    value="$(grep -E "^${name}=" "$REPO_ROOT/.env" | head -1 | cut -d= -f2- | tr -d '\042\047\r')"
  fi
  printf '%s' "$value"
}

SECRET_KEY="$(read_env_var SUPABASE_SECRET_KEY)"
if [ -z "$SECRET_KEY" ]; then
  echo "e2e-run.sh: FATAL -- SUPABASE_SECRET_KEY not in the environment or $REPO_ROOT/.env;" >&2
  echo "            the public-assets readiness assertion cannot run, and skipping it silently" >&2
  echo "            is what wedges an unattended batch." >&2
  exit 4
fi

echo "e2e-run.sh: polling REST + Storage readiness (deadline ${READINESS_TIMEOUT_S}s) ..."
# `db:status` passing is NOT readiness: a db:reset can leave Storage briefly 502-ing, and in an unattended batch that difference is one wedged run versus a wasted night.
readiness_deadline=$(( $(date +%s) + READINESS_TIMEOUT_S ))
ready=false
while [ "$(date +%s)" -lt "$readiness_deadline" ]; do
  rest_code="$(curl -s -o /dev/null -w '%{http_code}' "$SUPABASE_URL/rest/v1/" || echo 000)"
  # The headers go through --config on a process substitution fed by the printf builtin, so the key never reaches a command line.
  buckets="$(curl -s --config <(printf 'header = "apikey: %s"\nheader = "Authorization: Bearer %s"\n' "$SECRET_KEY" "$SECRET_KEY") \
    "$SUPABASE_URL/storage/v1/bucket" || true)"
  # 2xx OR 4xx both prove the endpoint is answering (a 401/404 is a live service).
  if [[ "$rest_code" =~ ^[24] ]] && printf '%s' "$buckets" | grep -qF 'public-assets'; then
    ready=true
    break
  fi
  sleep 2
done

if [ "$ready" != true ]; then
  echo "e2e-run.sh: FATAL -- readiness poll timed out after ${READINESS_TIMEOUT_S}s" >&2
  echo "            last REST status: ${rest_code:-none}; public-assets listed: no" >&2
  exit 4
fi
echo "e2e-run.sh: Supabase ready (REST $rest_code, public-assets bucket present)"

# The served application must query the SAME project the harness seeds, and the Edge file's PUBLIC_PROJECT_ID, the one the mailing functions read, names it too. The harness's own resolveE2eProjectId decides it, from E2E_PROJECT_ID in the environment or the root .env, so the wrapper and the harness cannot disagree. The dev server reads its public environment once, at process start, so the value has to be on the spawn -- a shell prefix there wins over the repo-root .env, which deliberately carries the DEFAULT project so a plain `yarn dev` still shows a locally seeded app.
if ! E2E_PROJECT_ID_RESOLVED="$(
  cd "$REPO_ROOT" &&
    E2E_PROJECT_ID="$(read_env_var E2E_PROJECT_ID)" npx --no-install tsx --input-type=module -e 'import { resolveE2eProjectId } from "@openvaa/dev-seed"; console.log(resolveE2eProjectId())' 2> "$RUN_DIR/e2e-project-id.log"
)" || [ -z "$E2E_PROJECT_ID_RESOLVED" ]; then
  echo "e2e-run.sh: FATAL -- the E2E project id could not be resolved from E2E_PROJECT_ID; see $RUN_DIR/e2e-project-id.log" >&2
  exit 9
fi
echo "e2e_project_id=$E2E_PROJECT_ID_RESOLVED" >> "$RUN_DIR/env-posture.txt"

# --- 5a. the frontend host mode's tenant host ------------------------------------------

# The preflight asks the served project at a tenant host, so the suite project and its host are written before Playwright starts: a run-local tenant zone, the project, and e2e.localhost as its verified primary subdomain host.
if [ "$FRONTEND_HOST_MODE" = true ]; then
  echo "e2e-run.sh: mapping e2e.localhost to the suite project ..."
  frontend_host_fail() {
    echo "e2e-run.sh: FATAL -- the frontend host mode's tenant host could not be written ($1); see $FRONTEND_LOG" >&2
    exit 3
  }
  echo "map: $(date -u +%FT%TZ)" >> "$FRONTEND_LOG"
  zone_before="$(database_psql -At -c "SELECT COALESCE(tenant_zone, 'NULL') FROM private.deployment_settings" 2>> "$FRONTEND_LOG")" || frontend_host_fail "reading tenant_zone"
  [ -n "$zone_before" ] || frontend_host_fail "no deployment_settings row"
  printf '%s\n' "$zone_before" > "$RUN_DIR/tenant-zone-before.txt"
  FRONTEND_ZONE_RECORDED=true
  echo "tenant_zone before: $zone_before" >> "$FRONTEND_LOG"
  database_psql -c "UPDATE private.deployment_settings SET tenant_zone = 'localhost'" >> "$FRONTEND_LOG" 2>&1 || frontend_host_fail "setting tenant_zone"
  (
    cd "$REPO_ROOT" || exit 1
    export SUPABASE_URL
    export SUPABASE_SECRET_KEY="$SECRET_KEY"
    E2E_PROJECT_ID="$E2E_PROJECT_ID_RESOLVED" \
      npx --no-install tsx --input-type=module -e 'import { SupabaseAdminClient } from "./tests/tests/utils/supabaseAdminClient.ts"; await new SupabaseAdminClient().ensureProject(process.env.E2E_PROJECT_ID); console.log("ensureProject: done");'
  ) >> "$FRONTEND_LOG" 2>&1 || frontend_host_fail "ensuring the suite project"
  database_psql -At -v project="$E2E_PROJECT_ID_RESOLVED" << 'SQL' >> "$FRONTEND_LOG" 2>&1 || frontend_host_fail "writing e2e.localhost"
SELECT public.test_project_subdomain_set(:'project', 'e2e');
SQL
  mapped="$(database_psql -At -c "SELECT public.project_for_host('e2e.localhost')" 2>> "$FRONTEND_LOG")" || frontend_host_fail "reading project_for_host"
  echo "project_for_host(e2e.localhost): ${mapped:-NULL}" >> "$FRONTEND_LOG"
  [ "$mapped" = "$E2E_PROJECT_ID_RESOLVED" ] || frontend_host_fail "e2e.localhost answers ${mapped:-no project}, not the suite project"
  echo "e2e-run.sh: e2e.localhost serves the suite project"
fi

# --- 5b. the identity provider's environment ---------------------------------------------

echo "e2e-run.sh: preparing the identity provider's test environment ..."
prepare_identity_provider

# --- 6. spawn the dev server, with its output redirected ------------------------

# This redirection is the ONLY available mechanism. Playwright does not manage the frontend dev server in this repo, and making it do so -- by adding a Playwright-managed frontend server entry to the config -- is FORBIDDEN: it would replace the preflight's trust model (a gate that VERIFIES an operator-started server) with one that trusts a Playwright-started one, and reusing an already-running server would reintroduce exactly the "something answered on the port" ambiguity the preflight eliminated. The wrapper owns the server; the harness is not made to.
# The header lists "NOTHING is already listening on $FRONTEND_PORT" as a prerequisite; ASSERT it rather than assume it. Without this check the wait loop below tests the port FIRST and so breaks on its very first poll against a PRE-EXISTING listener -- the `kill -0 "$DEV_PID"` liveness probe never runs, our own dev server can already have died on Vite's `strictPort`, and the wrapper reports "dev server listening" for a server it does not own. That is the "something answered on the port" ambiguity this design exists to eliminate; the served-application preflight catches wrong-checkout, not right-checkout-wrong-owner.
pre_holders="$(lsof -nP -tiTCP:"$FRONTEND_PORT" -sTCP:LISTEN 2>/dev/null || true)"
if [ -n "$pre_holders" ]; then
  echo "e2e-run.sh: FATAL -- port $FRONTEND_PORT already has a listener (pids: $pre_holders)." >&2
  echo "            This wrapper SPAWNS AND OWNS its dev server; adopting a foreign one is" >&2
  echo "            not evidence. Stop it, or re-run with FRONTEND_PORT=<a free port>." >&2
  exit 5
fi

echo "e2e-run.sh: starting dev server on port $FRONTEND_PORT (project $E2E_PROJECT_ID_RESOLVED) -> $RUN_DIR/devserver.log"
set -m # job control: the background job gets its own process group, so the trap can kill the tree
(
  cd "$REPO_ROOT"
  export FRONTEND_PORT PUBLIC_PROJECT_ID="$E2E_PROJECT_ID_RESOLVED"
  # The identity provider's test environment, for this process tree alone, and trust in the mock issuer's one committed certificate.
  # shellcheck source=/dev/null
  . "$IDP_DIR/frontend.env"
  export NODE_EXTRA_CA_CERTS="$MOCK_CERT"
  if [ "$DOWNSTREAM_FIXTURE" = true ]; then
    export OPENVAA_INSTANCE_DIR="$REPO_ROOT/tests/downstream-fixture/instance"
  else
    unset OPENVAA_INSTANCE_DIR
  fi
  if [ "$FRONTEND_HOST_MODE" = true ]; then
    export PROJECT_RESOLUTION=host DEPLOYMENT_HOSTS=admin.localhost
  else
    unset PROJECT_RESOLUTION DEPLOYMENT_HOSTS
  fi
  if [ "$VITE_DEBUG" = true ]; then
    export DEBUG='vite:time,vite:deps'
  fi
  # The stack is already up (step 4) and root `yarn dev` would start it again, printing its keys into devserver.log; `_dev:concurrent` is that script without the start.
  if [ "$WATCH" = true ]; then
    yarn _dev:concurrent
  else
    yarn dev:clean && yarn workspace @openvaa/frontend dev
  fi
) > "$RUN_DIR/devserver.log" 2>&1 &
DEV_PID=$!
set +m

devserver_deadline=$(( $(date +%s) + DEVSERVER_TIMEOUT_S ))
listening=false
while [ "$(date +%s)" -lt "$devserver_deadline" ]; do
  # Liveness FIRST: with the port asserted free above, any listener that appears is ours, but a dev server that died before binding must still be reported as a dead dev server rather than as a timeout.
  if ! kill -0 "$DEV_PID" 2>/dev/null; then
    echo "e2e-run.sh: FATAL -- dev server exited before listening; see $RUN_DIR/devserver.log" >&2
    exit 5
  fi
  if lsof -nP -iTCP:"$FRONTEND_PORT" -sTCP:LISTEN > /dev/null 2>&1; then
    listening=true
    break
  fi
  sleep 2
done

if [ "$listening" != true ]; then
  echo "e2e-run.sh: FATAL -- dev server did not listen on $FRONTEND_PORT within ${DEVSERVER_TIMEOUT_S}s" >&2
  exit 5
fi
echo "e2e-run.sh: dev server listening on $FRONTEND_PORT"

# --- 7. run Playwright ----------------------------------------------------------------

# PLAYWRIGHT_JSON_OUTPUT_FILE / PLAYWRIGHT_HTML_OUTPUT_DIR are honoured by the installed Playwright's reporter-output resolver, so per-run isolation needs NO config change. The config's HTML outputFolder is a single fixed path that repeated runs would overwrite.
# PLAYWRIGHT_HTML_OPEN=never keeps an unattended batch from blocking on a served report.
PW_ARGS=(test -c "$TESTS_DIR/playwright.config.ts")
if [ -n "$PROJECT" ]; then
  PW_ARGS+=(--project="$PROJECT")
else
  # No --project: the FULL gate suite, invoked exactly as the root `test:e2e` does.
  PW_ARGS+=("$TESTS_DIR" --grep-invert @probe)
fi
if [ -n "$GREP" ]; then
  PW_ARGS+=(--grep "$GREP")
fi
if [ -n "$WORKERS" ]; then
  PW_ARGS+=(--workers="$WORKERS")
fi
if [ "$NO_DEPS" = true ]; then
  PW_ARGS+=(--no-deps)
fi
PW_ARGS+=(--reporter=html,json)

echo "e2e-run.sh: npx playwright ${PW_ARGS[*]}"
# Playwright runs as a background job in a process group of its own, and the wrapper waits for it. A shell handles a trapped signal only between foreground commands, but it interrupts `wait` at once: this is what lets the heartbeat's signal, or an interrupt, end the run while the suite is still going, and the group is what the teardown signals to stop it. Its output reaches tee through a named pipe, so tee stays outside that group and still writes the last lines of a suite that was stopped. Playwright's stdin is /dev/null: a background process group must not read the terminal.
PW_PIPE_DIR="$(mktemp -d "${TMPDIR:-/tmp}/e2e-run.XXXXXX")"
mkfifo "$PW_PIPE_DIR/stdout"
tee "$RUN_DIR/stdout.log" < "$PW_PIPE_DIR/stdout" &
TEE_PID=$!
set -m
(
  # The server's secret of this run, for the specs that call `identity-callback` as the dev server does.
  # shellcheck source=/dev/null
  . "$IDP_DIR/playwright.env"
  # Under the frontend host mode the suite's own requests to *.localhost must not go through a proxy.
  if [ "$FRONTEND_HOST_MODE" = true ]; then
    export NO_PROXY="${NO_PROXY:+$NO_PROXY,}.localhost" no_proxy="${no_proxy:+$no_proxy,}.localhost"
  fi
  cd "$REPO_ROOT" &&
    PLAYWRIGHT_JSON_OUTPUT_FILE="$RUN_DIR/results.json" \
      E2E_DEVSERVER_LOG="$RUN_DIR/devserver.log" \
      E2E_EDGE_LOG="$RUN_DIR/idp-functions.log" \
      PLAYWRIGHT_HTML_OUTPUT_DIR="$RUN_DIR/html" \
      PLAYWRIGHT_HTML_OPEN=never \
      FRONTEND_PORT="$FRONTEND_PORT" \
      npx playwright "${PW_ARGS[@]}"
) > "$PW_PIPE_DIR/stdout" 2>&1 < /dev/null &
PW_PID=$!
set +m
set +e
wait "$PW_PID"
PW_STATUS=$?
# Reaped: the teardown has nothing left to stop.
PW_PID=""
wait "$TEE_PID"
TEE_PID=""
set -e
echo "$PW_STATUS" > "$RUN_DIR/exit"
echo "e2e-run.sh: playwright exit $PW_STATUS"

# Append the OBSERVED posture, read back out of the machine-readable report rather than restated from the config -- so the retry/worker claim can be audited, not taken on trust.
if [ -s "$RUN_DIR/results.json" ]; then
  node -e '
    const fs = require("fs");
    const r = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    const retries = [...new Set((r.config.projects || []).map((p) => p.retries))].join(",");
    const out = [
      `observed_workers=${r.config.workers}`,
      `observed_retries=${retries}`,
      `observed_expected=${r.stats.expected}`,
      `observed_unexpected=${r.stats.unexpected}`,
      `observed_flaky=${r.stats.flaky}`,
      `observed_skipped=${r.stats.skipped}`,
      `observed_duration_ms=${Math.round(r.stats.duration)}`
    ].join("\n");
    fs.appendFileSync(process.argv[2], out + "\n");
  ' "$RUN_DIR/results.json" "$RUN_DIR/env-posture.txt"
fi

# --- 8. preflight verdict --------------------------------------------------------------

PREFLIGHT_FAILURES="$(grep -c "$PREFLIGHT_HEADLINE" "$RUN_DIR/stdout.log" || true)"
PREFLIGHT_FAILURES="${PREFLIGHT_FAILURES:-0}"
echo "$PREFLIGHT_FAILURES" > "$RUN_DIR/preflight-failures"
PREFLIGHT_SUCCESSES="$(grep -c "$PREFLIGHT_OK_HEADLINE" "$RUN_DIR/stdout.log" || true)"
PREFLIGHT_SUCCESSES="${PREFLIGHT_SUCCESSES:-0}"
echo "$PREFLIGHT_SUCCESSES" > "$RUN_DIR/preflight-successes"
echo "e2e-run.sh: preflight failures $PREFLIGHT_FAILURES, successes $PREFLIGHT_SUCCESSES"

# --- 9/10. teardown + end timestamp happen in the trap -----------------------------------

if [ "$PREFLIGHT_FAILURES" != "0" ]; then
  echo "e2e-run.sh: FATAL -- the run was not preflight-confirmed; it is not evidence" >&2
  exit 6
fi

# POSITIVE assertion, not merely the absence of a failure: globalSetup runs the preflight exactly once per invocation, so a confirmed run prints this line exactly once. Zero means the gate did not execute -- which is NOT the same fact as "the gate passed", and must not be recorded as one.
if [ "$PREFLIGHT_SUCCESSES" -lt 1 ]; then
  echo "e2e-run.sh: FATAL -- no preflight SUCCESS line ('$PREFLIGHT_OK_HEADLINE') in the run" >&2
  echo "            output, and no failure either. The served-application gate did not run," >&2
  echo "            so this run is unconfirmed and is not evidence." >&2
  exit 6
fi

exit "$PW_STATUS"
