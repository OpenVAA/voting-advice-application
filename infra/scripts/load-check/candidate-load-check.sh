#!/usr/bin/env bash
#
# candidate-load-check.sh -- Run the candidate load test with k6 and print the figure of the run in sessions per minute.
#
# What it does. It checks the target, the Supabase origin, the accounts file, the password, the key and the steps, then runs k6 from the image pinned in `common.sh` with `candidate-journey.js` beside it. One k6 iteration is one synthetic candidate session: the sign-in through the frontend's form, the protected home, the profile with its autosaved long text and its Save, then --questions question moves of the shape measured in `candidate-journey-shape.json`, with --think-seconds between them. Each step is one arrival rate in sessions (sign-ins) per minute, held for --step-seconds; the steps run one after the other. k6 writes its summary to <out>/summary.json, and the script then prints:
#   ```text
#   k6_exit=<n>
#   step=<i> rate_per_min=<r> signed_in_sessions=<n> signin_p95_ms=<x> save_p95_ms=<y> page_p95_ms=<z> signin_success=<s> signin_attempts=<n> signin_refused=<n> error_rate=<e> save_changed=<n> journey_failed=<n> dropped=<n> met=yes|no   (one per step)
#   figure_sessions_per_minute=<rate of the highest step that met every threshold with every step below it, or 0>
#   figure_step=<i or none>
#   figure_meets_assumed_peak=yes|no
#   assumed_... and session_... lines: the launch-day assumptions and the session parameters of the run
#   ```
# signin_refused is k6's count of the step's sign-ins that were not answered with a session, the count of record for refused sign-ins. The k6 container is named openvaa-k6-candidate-<pid of this script>, so a monitor can find it in `docker stats`.
# k6 exits 99 when a threshold was crossed, which is expected at a step above the capacity, and also when the run was aborted at page or save errors above 5 % for a minute. The method is written in `README.md` beside this script.
#
# What it refuses, each with exit 2 before anything is run:
#   - a base URL that is neither https://staging.openvaa.org nor http://host.docker.internal:<port>, the staging URL without --confirm-target, or a --confirm-target that is not the base URL (`check_base_and_target` of `common.sh`);
#   - a --supabase-url that is not the one admitted for the base: https://<STAGING_SUPABASE_REF>.supabase.co for staging, http://host.docker.internal:54321 for a local base;
#   - steps that do not rise strictly, or a step above --max-rate;
#   - an accounts file that is missing, that lies inside this repository, that is not an accounts file of `load-accounts create`, that holds fewer accounts than the run starts sessions, or fewer opinion questions than --questions; with --first-sign-in, an account without a link token;
#   - an empty LOAD_CANDIDATE_PASSWORD, unless --first-sign-in;
#   - an empty SUPABASE_PUBLISHABLE_KEY, a shell that sets only the retired SUPABASE_ANON_KEY, and a key that bypasses row-level security (`KEY_CHECK_JS` of `common.sh`);
#   - an --out that already exists.
# The k6 script itself refuses a request to /auth/v1/, /functions/v1/, /storage/v1/ or /api/usage, a post to any frontend path but the two sign-in forms, and any RPC but `upsert_answers`, `get_entity_user_data` and `get_entity_notices`.
#
# What it does not record: the password and the key reach k6 through the environment, named on the `docker run` command line without their values, and are never printed or written. The accounts file is mounted read-only. The access token of each session is decoded in memory from the session cookie and never leaves k6. No response body is written anywhere.
#
# Usage:
#   ```sh
#   LOAD_CANDIDATE_PASSWORD=... SUPABASE_PUBLISHABLE_KEY=... infra/scripts/load-check/candidate-load-check.sh \
#     --base-url http://host.docker.internal:5275 --supabase-url http://host.docker.internal:54321 \
#     --accounts <file outside the repo> --steps 2,4 --step-seconds 60 --max-rate 5 --out <new dir>
#   infra/scripts/load-check/candidate-load-check.sh --self-test
#   ```
#
#   --base-url <url>        REQUIRED. https://staging.openvaa.org or http://host.docker.internal:<port>.
#   --confirm-target <url>  REQUIRED for staging. Must equal --base-url.
#   --supabase-url <url>    REQUIRED. The Supabase origin admitted for the base.
#   --accounts <file>       REQUIRED. The accounts file of `load-accounts create`, outside this repository.
#   --steps <list>          REQUIRED. Comma-separated arrival rates in sessions per minute, e.g. 5,10,25,50,75.
#   --max-rate <n>          REQUIRED. The highest rate a step may have.
#   --step-seconds <n>      OPTIONAL. The length of each step in seconds. Default: 300.
#   --questions <n>         OPTIONAL. Question moves per session. Default: 20.
#   --think-seconds <n>     OPTIONAL. Seconds between two question moves. Default: 15.
#   --autosaves <n>         OPTIONAL. Autosave writes of the long text on the profile. Default: 3.
#   --first-sign-in         OPTIONAL. Sign in with each account's link token at /auth/confirm instead of the password.
#   --out <dir>             REQUIRED. A directory that does not exist yet; its parent must. k6 writes summary.json there.
#   --self-test             Run the refusal cases against a stand-in docker. Needs no Docker and no network. Each case prints `self_test <name> PASS|FAIL`.
#   -h, --help              Print this header and exit 0.
#
# Exit codes:
#   0:  k6 exited 0 or 99 and the figure was printed, or every self-test case passed
#   1:  k6 exited otherwise, no summary was written, or a self-test case failed
#   2:  usage error, or a refusal above

set -euo pipefail
set -f

export LC_ALL=C

SCRIPT_PATH="${BASH_SOURCE[0]}"
SCRIPT_DIR="$(cd "$(dirname "$SCRIPT_PATH")" && pwd -P)"
SCRIPT_NAME="candidate-load-check.sh"
USAGE_LINE="--base-url <url> --supabase-url <url> --accounts <file> --steps <list> --max-rate <n> --out <new dir> [--confirm-target <url>] [--step-seconds <n>] [--questions <n>] [--think-seconds <n>] [--autosaves <n>] [--first-sign-in] | --self-test | -h | --help"
# shellcheck source=../../../scripts/lib/cli.sh
. "$SCRIPT_DIR/../../../scripts/lib/cli.sh"
# shellcheck source=../../../scripts/lib/self-test.sh
. "$SCRIPT_DIR/../../../scripts/lib/self-test.sh"
# shellcheck source=common.sh
. "$SCRIPT_DIR/common.sh"

BASE_URL=""
CONFIRM_TARGET=""
SUPABASE_URL=""
ACCOUNTS=""
STEPS=""
STEP_SECONDS="300"
MAX_RATE=""
QUESTIONS="20"
THINK_SECONDS="15"
AUTOSAVES="3"
FIRST_SIGN_IN="0"
OUT=""

# Checks the accounts file against the run. Prints nothing on success and one reason on failure, exit 1. It prints no account, address or token.
ACCOUNTS_CHECK_JS='
const fs = require("node:fs");
const [file, sessions, questions, firstSignIn] = process.argv.slice(1);
const linkTypes = ["magiclink", "recovery", "email_change"];
function stop(reason) { process.stderr.write(reason + "\n"); process.exit(1); }
let data;
try { data = JSON.parse(fs.readFileSync(file, "utf8")); } catch { stop("the accounts file is not readable JSON"); }
if (data === null || typeof data !== "object" || Array.isArray(data)) stop("the accounts file is not an object");
if (typeof data.projectId !== "string") stop("the accounts file names no project");
const q = data.questions ?? {};
if (!Array.isArray(q.opinion) || !Array.isArray(q.infoLongText) || !Array.isArray(q.info) || q.infoLongText.length === 0 || q.info.length === 0)
  stop("the accounts file lacks its opinion, long-text or info questions");
if (q.opinion.length < Number(questions)) stop(`the accounts file holds ${q.opinion.length} opinion questions, fewer than --questions ${questions}`);
if (!Array.isArray(data.accounts) || data.accounts.some((a) => typeof a?.email !== "string" || typeof a?.entityId !== "string"))
  stop("the accounts file holds an account without an email and an entity id");
if (data.accounts.length < Number(sessions))
  stop(`the accounts file holds ${data.accounts.length} accounts, fewer than the ${sessions} sessions the steps start`);
if (firstSignIn === "1" && data.accounts.some((a) => typeof a.tokenHash !== "string" || !linkTypes.includes(a.linkType)))
  stop("--first-sign-in needs a link token for every account: create the accounts with --link-tokens");
'

# The sessions the steps start, as the k6 script counts them: each step its rate times its length in minutes, rounded up, and one more.
planned_sessions() {
  local step total=0
  for step in ${STEPS//,/ }; do
    total=$((total + (step * STEP_SECONDS + 59) / 60 + 1))
  done
  echo "$total"
}

# The real path of the repository this script lies in.
repo_root() {
  git -C "$SCRIPT_DIR" rev-parse --show-toplevel 2> /dev/null || (cd "$SCRIPT_DIR/../../.." && pwd -P)
}

check_arguments() {
  local rate_re='^[1-9][0-9]*$' count_re='^[0-9]+$' step previous="" reason admitted root accounts_real

  check_base_and_target
  if [[ "$BASE_URL" =~ $LOCAL_BASE_RE ]]; then admitted="$LOCAL_SUPABASE_ORIGIN"; else admitted="https://$STAGING_SUPABASE_REF.supabase.co"; fi
  [ -n "$SUPABASE_URL" ] || usage_error "--supabase-url is required"
  [ "$SUPABASE_URL" = "$admitted" ] || usage_error "--supabase-url must be $admitted for this base"

  [ -n "$MAX_RATE" ] || usage_error "--max-rate is required"
  [[ "$MAX_RATE" =~ $rate_re ]] || usage_error "--max-rate must be a positive whole number"
  [[ "$STEP_SECONDS" =~ $rate_re ]] || usage_error "--step-seconds must be a positive whole number"
  [[ "$QUESTIONS" =~ $rate_re ]] || usage_error "--questions must be a positive whole number"
  [[ "$THINK_SECONDS" =~ $count_re ]] || usage_error "--think-seconds must be a whole number"
  [[ "$AUTOSAVES" =~ $count_re ]] || usage_error "--autosaves must be a whole number"
  [ -n "$STEPS" ] || usage_error "--steps is required"
  [[ "$STEPS" =~ ^[0-9]+(,[0-9]+)*$ ]] || usage_error "--steps must be comma-separated whole numbers"
  for step in ${STEPS//,/ }; do
    [[ "$step" =~ $rate_re ]] || usage_error "--steps holds $step, not a positive whole number"
    [ "$step" -le "$MAX_RATE" ] || usage_error "--steps holds $step, above --max-rate $MAX_RATE"
    [ -z "$previous" ] || [ "$step" -gt "$previous" ] || usage_error "--steps must rise strictly; $step follows $previous"
    previous="$step"
  done

  [ -n "$OUT" ] || usage_error "--out is required"
  [ ! -e "$OUT" ] || usage_error "--out already exists; give a new directory"
  [ -d "$(dirname "$OUT")" ] || usage_error "the parent directory of --out does not exist"

  [ -n "$ACCOUNTS" ] || usage_error "--accounts is required"
  [ -f "$ACCOUNTS" ] || usage_error "--accounts is not a file"
  root="$(repo_root)"
  accounts_real="$(cd "$(dirname "$ACCOUNTS")" && pwd -P)/$(basename "$ACCOUNTS")"
  case "$accounts_real" in
    "$root"/*) usage_error "--accounts lies inside the repository; keep the accounts file outside it" ;;
  esac

  if [ "$FIRST_SIGN_IN" != "1" ] && [ -z "${LOAD_CANDIDATE_PASSWORD:-}" ]; then
    usage_error "LOAD_CANDIDATE_PASSWORD is empty: export the password the accounts were created with"
  fi

  command -v node > /dev/null 2>&1 || usage_error "node is not on the PATH"
  if [ -z "${SUPABASE_PUBLISHABLE_KEY:-}" ] && [ -n "${SUPABASE_ANON_KEY:-}" ]; then
    usage_error "SUPABASE_ANON_KEY is no longer read: give the key as SUPABASE_PUBLISHABLE_KEY"
  fi
  [ -n "${SUPABASE_PUBLISHABLE_KEY:-}" ] || usage_error "SUPABASE_PUBLISHABLE_KEY is empty"
  reason="$(node -e "$KEY_CHECK_JS" 2>&1)" || usage_error "key refused: $reason"
  reason="$(node -e "$ACCOUNTS_CHECK_JS" "$accounts_real" "$(planned_sessions)" "$QUESTIONS" "$FIRST_SIGN_IN" 2>&1)" \
    || usage_error "accounts refused: $reason"
  ACCOUNTS="$accounts_real"
}

run_check() {
  local out_abs k6_exit=0

  command -v docker > /dev/null 2>&1 || usage_error "docker is not on the PATH"
  mkdir "$OUT"
  out_abs="$(cd "$OUT" && pwd -P)"

  # The password and the key are named without values, so docker reads them from this environment and they never appear in a process list.
  LOAD_CANDIDATE_PASSWORD="${LOAD_CANDIDATE_PASSWORD:-}" SUPABASE_PUBLISHABLE_KEY="$SUPABASE_PUBLISHABLE_KEY" docker run --rm -i \
    --name "openvaa-k6-candidate-$$" \
    --user "$(id -u):$(id -g)" \
    --add-host host.docker.internal:host-gateway \
    -v "$SCRIPT_DIR:/scripts:ro" \
    -v "$ACCOUNTS:/accounts/accounts.json:ro" \
    -v "$out_abs:/out" \
    -e STEPS="$STEPS" \
    -e STEP_SECONDS="$STEP_SECONDS" \
    -e BASE_URL="$BASE_URL" \
    -e SUPABASE_URL="$SUPABASE_URL" \
    -e STAGING_SUPABASE_REF="$STAGING_SUPABASE_REF" \
    -e ACCOUNTS=/accounts/accounts.json \
    -e QUESTIONS="$QUESTIONS" \
    -e THINK_SECONDS="$THINK_SECONDS" \
    -e AUTOSAVES="$AUTOSAVES" \
    -e FIRST_SIGN_IN="$FIRST_SIGN_IN" \
    -e LOAD_CANDIDATE_PASSWORD \
    -e SUPABASE_PUBLISHABLE_KEY \
    -e K6_NO_USAGE_REPORT=true \
    "$K6_IMAGE" run --quiet /scripts/candidate-journey.js < /dev/null || k6_exit=$?

  echo "k6_exit=$k6_exit"
  [ -s "$out_abs/summary.json" ] || { echo "$SCRIPT_NAME: no summary was written" >&2; return 1; }
  node "$SCRIPT_DIR/figure.mjs" "$out_abs/summary.json" || return 1
  case "$k6_exit" in
    0 | 99) return 0 ;;
    *) return 1 ;;
  esac
}

# ---------------------------------------------------------------------------------------------------
# Self-test. A stand-in docker on the PATH records whether it was called and its arguments; no container runs.
# ---------------------------------------------------------------------------------------------------

ST_CASES=0
ST_FAILED=0
ST=""

st_cleanup() {
  [ -z "$ST" ] || rm -rf "$ST"
}

# Runs the script with the stand-in docker first on the PATH; sets ST_STATUS and ST_CALLED (yes when docker was run).
st_run() {
  ST_STATUS=0
  rm -f "$ST/docker-called" "$ST/docker-args"
  PATH="$ST/bin:$PATH" bash "$SCRIPT_PATH" "$@" > "$ST/run.out" 2>&1 || ST_STATUS=$?
  if [ -e "$ST/docker-called" ]; then ST_CALLED=yes; else ST_CALLED=no; fi
}

# A refusal: exit 2, the expected reason in the output, and docker never called.
st_refused() {
  local name="$1" reason="$2"
  shift 2
  st_run "$@"
  if [ "$ST_STATUS" -eq 2 ] && [ "$ST_CALLED" = "no" ] && grep -qF -- "$reason" "$ST/run.out"; then
    st_result "$name" pass
  else
    st_result "$name" fail
  fi
}

# Passes when the last run called docker and the condition (the remaining arguments, a command) holds.
st_check() {
  local name="$1"
  shift
  if [ "$ST_STATUS" -eq 0 ] && [ "$ST_CALLED" = "yes" ] && "$@"; then st_result "$name" pass; else st_result "$name" fail; fi
}

# A JWT-shaped value of the given payload text; the signature is not checked.
st_jwt() {
  printf '%s.%s.c2ln' "$(printf '{"alg":"HS256"}' | base64 | tr '+/' '-_' | tr -d '=\n')" "$(printf '%s' "$1" | base64 | tr '+/' '-_' | tr -d '=\n')"
}

# An accounts file of $2 accounts, with link tokens when $3 is yes.
st_accounts() {
  node -e '
const [file, count, tokens] = process.argv.slice(1);
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const accounts = Array.from({ length: Number(count) }, (_, i) => ({
  email: `load-207-${String(i).padStart(4, "0")}@example.org`,
  entityId: id(1000 + i),
  ...(tokens === "yes" ? { tokenHash: `st-token-${i}`, linkType: "magiclink" } : {})
}));
const opinion = Array.from({ length: 20 }, (_, i) => id(100 + i));
require("node:fs").writeFileSync(file, JSON.stringify({ projectId: id(1), electionId: id(2), constituencyId: id(3),
  questions: { opinion, infoLongText: [id(200)], info: [id(201)] }, accounts }));
' "$1" "$2" "$3"
}

self_test() {
  local local_url="http://host.docker.internal:5275" local_supabase="$LOCAL_SUPABASE_ORIGIN"
  local staging_supabase="https://$STAGING_SUPABASE_REF.supabase.co"
  local -a local_run

  # Each case sets the secrets it needs; none is taken from the calling shell.
  unset SUPABASE_PUBLISHABLE_KEY SUPABASE_ANON_KEY LOAD_CANDIDATE_PASSWORD

  ST="$(umask 077; mktemp -d "${TMPDIR:-/tmp}/openvaa-candidate-load-check-test.XXXXXX")"
  trap st_cleanup EXIT
  # The wrapper mounts the canonical path of the accounts file, so the cases compare against the canonical scratch path (a symlinked TMPDIR such as macOS's /var/folders resolves to /private/var/folders).
  ST="$(cd "$ST" && pwd -P)"
  mkdir "$ST/bin" "$ST/runs"

  if ! command -v node > /dev/null 2>&1; then
    st_result "node-on-path" fail
    echo "self_test summary cases=$ST_CASES failed=$ST_FAILED"
    return 1
  fi

  # The stand-in docker records that it ran and its arguments, and writes a one-step candidate summary where /out is mounted.
  cat > "$ST/bin/docker" << 'STUB'
#!/usr/bin/env bash
here="$(dirname "$0")/.."
: > "$here/docker-called"
printf '%s\n' "$@" > "$here/docker-args"
for arg in "$@"; do
  case "$arg" in
    *:/out) out="${arg%:/out}" ;;
  esac
done
cat > "$out/summary.json" << 'JSON'
{ "load_check": { "kind": "candidate", "steps": [1], "step_seconds": 60, "questions": 5, "think_seconds": 5, "autosaves": 3, "first_sign_in": false, "assumptions": { "candidates": 5000, "first_hour_share": 0.2, "peak_factor": 3, "peak_per_minute": 50 } }, "metrics": {} }
JSON
exit 0
STUB
  chmod +x "$ST/bin/docker"

  st_accounts "$ST/accounts.json" 20 no
  st_accounts "$ST/few.json" 2 no
  st_accounts "$ST/links.json" 20 yes
  printf '{ "accounts": [] }\n' > "$ST/not-accounts.json"

  export LOAD_CANDIDATE_PASSWORD="st-fake-password-value"
  export SUPABASE_PUBLISHABLE_KEY="st-fake-key-value"
  local_run=(--base-url "$local_url" --supabase-url "$local_supabase" --steps 1 --step-seconds 60 --max-rate 5)

  st_refused "staging-without-confirm-target-is-refused" "needs --confirm-target" \
    --base-url "$STAGING_URL" --supabase-url "$staging_supabase" --accounts "$ST/accounts.json" --steps 1 --max-rate 5 --out "$ST/runs/a"
  st_refused "confirm-target-that-differs-is-refused" "--confirm-target is not the base URL" \
    --base-url "$STAGING_URL" --confirm-target "https://staging.openvaa.org/" --supabase-url "$staging_supabase" \
    --accounts "$ST/accounts.json" --steps 1 --max-rate 5 --out "$ST/runs/b"
  st_refused "base-url-outside-allowlist-is-refused" "--base-url must be" \
    --base-url "https://example.org" --supabase-url "$local_supabase" --accounts "$ST/accounts.json" --steps 1 --max-rate 5 --out "$ST/runs/c"
  st_refused "loopback-base-url-is-refused" "--base-url must be" \
    --base-url "http://127.0.0.1:5275" --supabase-url "$local_supabase" --accounts "$ST/accounts.json" --steps 1 --max-rate 5 --out "$ST/runs/d"
  st_refused "supabase-url-not-matching-base-refused" "--supabase-url must be $local_supabase" \
    --base-url "$local_url" --supabase-url "$staging_supabase" --accounts "$ST/accounts.json" --steps 1 --max-rate 5 --out "$ST/runs/e"
  st_refused "staging-other-supabase-ref-refused" "--supabase-url must be $staging_supabase" \
    --base-url "$STAGING_URL" --confirm-target "$STAGING_URL" --supabase-url "https://abcdefghijklmnopqrst.supabase.co" \
    --accounts "$ST/accounts.json" --steps 1 --max-rate 5 --out "$ST/runs/f"
  st_refused "step-above-max-rate-is-refused" "above --max-rate" \
    "${local_run[@]}" --steps 1,6 --accounts "$ST/accounts.json" --out "$ST/runs/g"
  st_refused "steps-that-fall-are-refused" "--steps must rise strictly" \
    "${local_run[@]}" --steps 4,2 --accounts "$ST/accounts.json" --out "$ST/runs/h"
  st_refused "repeated-step-is-refused" "--steps must rise strictly" \
    "${local_run[@]}" --steps 2,2 --accounts "$ST/accounts.json" --out "$ST/runs/i"
  mkdir "$ST/runs/existing"
  st_refused "existing-out-is-refused" "--out already exists" \
    "${local_run[@]}" --accounts "$ST/accounts.json" --out "$ST/runs/existing"
  st_refused "accounts-missing-refused" "--accounts is not a file" \
    "${local_run[@]}" --accounts "$ST/absent.json" --out "$ST/runs/j"
  st_refused "accounts-inside-repo-refused" "--accounts lies inside the repository" \
    "${local_run[@]}" --accounts "$SCRIPT_DIR/candidate-journey-shape.json" --out "$ST/runs/k"
  st_refused "not-an-accounts-file-refused" "accounts refused:" \
    "${local_run[@]}" --accounts "$ST/not-accounts.json" --out "$ST/runs/l"
  st_refused "too-few-accounts-refused" "fewer than the 3 sessions the steps start" \
    "${local_run[@]}" --steps 2 --accounts "$ST/few.json" --out "$ST/runs/m"
  st_refused "more-questions-than-the-accounts-file-refused" "fewer than --questions 21" \
    "${local_run[@]}" --questions 21 --accounts "$ST/accounts.json" --out "$ST/runs/n"
  st_refused "first-sign-in-without-link-tokens-refused" "--first-sign-in needs a link token" \
    "${local_run[@]}" --first-sign-in --accounts "$ST/accounts.json" --out "$ST/runs/o"
  LOAD_CANDIDATE_PASSWORD="" st_refused "password-empty-refused" "LOAD_CANDIDATE_PASSWORD is empty" \
    "${local_run[@]}" --accounts "$ST/accounts.json" --out "$ST/runs/p"
  SUPABASE_PUBLISHABLE_KEY="" st_refused "key-missing-is-refused" "SUPABASE_PUBLISHABLE_KEY is empty" \
    "${local_run[@]}" --accounts "$ST/accounts.json" --out "$ST/runs/q"
  SUPABASE_PUBLISHABLE_KEY="" SUPABASE_ANON_KEY=st-fake-key st_refused "retired-key-name-only-is-refused" \
    "give the key as SUPABASE_PUBLISHABLE_KEY" "${local_run[@]}" --accounts "$ST/accounts.json" --out "$ST/runs/r"
  SUPABASE_PUBLISHABLE_KEY="sb_secret_""st-fake" st_refused "secret-key-is-refused" "holds a secret key" \
    "${local_run[@]}" --accounts "$ST/accounts.json" --out "$ST/runs/s"
  SUPABASE_PUBLISHABLE_KEY="$(st_jwt '{"role":"service_role"}')" st_refused "service-role-jwt-is-refused" "role is service_role" \
    "${local_run[@]}" --accounts "$ST/accounts.json" --out "$ST/runs/t"
  SUPABASE_PUBLISHABLE_KEY="$(st_jwt 'not-json')" st_refused "unreadable-jwt-is-refused" "payload cannot be read" \
    "${local_run[@]}" --accounts "$ST/accounts.json" --out "$ST/runs/u"

  st_run --base-url "$STAGING_URL" --confirm-target "$STAGING_URL" --supabase-url "$staging_supabase" \
    --accounts "$ST/accounts.json" --steps 1 --max-rate 5 --step-seconds 60 --out "$ST/runs/staging-ok"
  st_check "staging-pinned-supabase-ref-admitted" grep -qxF "SUPABASE_URL=$staging_supabase" "$ST/docker-args"

  LOAD_CANDIDATE_PASSWORD="" st_run "${local_run[@]}" --first-sign-in --accounts "$ST/links.json" --out "$ST/runs/first"
  st_check "first-sign-in-passed" grep -qxF 'FIRST_SIGN_IN=1' "$ST/docker-args"

  st_run "${local_run[@]}" --accounts "$ST/accounts.json" --out "$ST/runs/ok"
  st_check "valid-run-calls-docker" true
  st_check "password-sign-in-by-default" grep -qxF 'FIRST_SIGN_IN=0' "$ST/docker-args"
  st_check "valid-run-uses-pinned-image" grep -qxF -- "$K6_IMAGE" "$ST/docker-args"
  st_check "add-host-passed-to-docker" awk \
    'previous == "--add-host" && $0 == "host.docker.internal:host-gateway" { found = 1 } { previous = $0 } END { exit !found }' \
    "$ST/docker-args"
  st_check "password-named-without-value" grep -qxF 'LOAD_CANDIDATE_PASSWORD' "$ST/docker-args"
  st_check "key-named-without-value" grep -qxF 'SUPABASE_PUBLISHABLE_KEY' "$ST/docker-args"
  if grep -qF -e 'st-fake-password-value' -e 'st-fake-key-value' "$ST/docker-args" "$ST/run.out"; then
    st_result "secrets-kept-off-command-line-and-output" fail
  else
    st_check "secrets-kept-off-command-line-and-output" true
  fi
  st_check "accounts-mounted-read-only" grep -qxF "$ST/accounts.json:/accounts/accounts.json:ro" "$ST/docker-args"
  st_check "k6-container-named" awk \
    'previous == "--name" && $0 ~ /^openvaa-k6-candidate-[0-9]+$/ { found = 1 } { previous = $0 } END { exit !found }' \
    "$ST/docker-args"
  st_check "valid-run-prints-exit-and-figure" grep -qx 'k6_exit=0' "$ST/run.out"
  if ! grep -qx 'figure_sessions_per_minute=0' "$ST/run.out" || ! grep -qx 'assumed_peak_per_minute=50' "$ST/run.out"; then
    st_result "valid-run-prints-figure-and-assumptions" fail
  else
    st_result "valid-run-prints-figure-and-assumptions" pass
  fi
  st_check "step-line-counts-failed-journeys" grep -qE '^step=1 .* save_changed=0 journey_failed=0 dropped=0 met=no$' "$ST/run.out"

  echo "self_test summary cases=$ST_CASES failed=$ST_FAILED"
  [ "$ST_FAILED" -eq 0 ]
}

# ---------------------------------------------------------------------------------------------------

main() {
  case "${1:-}" in
    --self-test)
      [ "$#" -eq 1 ] || { usage_line; exit 2; }
      self_test || exit 1
      exit 0
      ;;
    -h | --help)
      print_header
      exit 0
      ;;
  esac

  while [ "$#" -gt 0 ]; do
    case "$1" in
      --base-url | --confirm-target | --supabase-url | --accounts | --steps | --step-seconds | --max-rate | --questions | --think-seconds | --autosaves | --out)
        require_value "$1" "$#"
        case "$1" in
          --base-url) BASE_URL="$2" ;;
          --confirm-target) CONFIRM_TARGET="$2" ;;
          --supabase-url) SUPABASE_URL="$2" ;;
          --accounts) ACCOUNTS="$2" ;;
          --steps) STEPS="$2" ;;
          --step-seconds) STEP_SECONDS="$2" ;;
          --max-rate) MAX_RATE="$2" ;;
          --questions) QUESTIONS="$2" ;;
          --think-seconds) THINK_SECONDS="$2" ;;
          --autosaves) AUTOSAVES="$2" ;;
          --out) OUT="$2" ;;
        esac
        shift 2
        ;;
      --first-sign-in)
        FIRST_SIGN_IN="1"
        shift
        ;;
      *)
        usage_error "unknown argument: $1"
        ;;
    esac
  done

  check_arguments
  run_check || exit 1
  exit 0
}

main "$@"
