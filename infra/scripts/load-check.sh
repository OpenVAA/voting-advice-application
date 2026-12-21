#!/usr/bin/env bash
#
# load-check.sh -- Run the voter-journey load check with k6 and print the capacity figure of the run.
#
# What it does. It checks the target, the journey and the steps, then runs k6 2.4.0 from the official `grafana/k6` image, pinned by digest, with `infra/scripts/load-check/voter-journey.js`. Each step is one arrival rate in journeys per minute, held for --step-seconds; the steps run one after the other. k6 writes its summary to <out>/summary.json, and the script then prints:
#   ```text
#   k6_exit=<n>
#   step=<i> rate_per_min=<r> page_p95_ms=<x> relay_p95_ms=<y> error_rate=<e> dropped=<n> met=yes|no   (one per step)
#   figure_journeys_per_minute=<rate of the highest step that met every threshold with every step below it, or 0>
#   figure_step=<i or none>
#   bytes_received_per_journey=<bytes k6 received over the journeys it ran, or none>
#   storage_bytes_per_journey=<Content-Length of the Storage responses over the journeys it ran, or none>
#   ```
# k6 exits 99 when a threshold was crossed, which is expected at a step above the capacity, and also when the run was aborted at errors above 5 % for a minute. The method is written in `infra/scripts/load-check/README.md`.
#
# A remote target is one deployment's https origin, typed twice, in --base-url and in --confirm-target, so it is never taken from one paste. A journey's base must equal the origin, so a deployment other than staging needs a journey recorded on it.
#
# Several journeys on several hosts, the multi-project scenario. --journey may be repeated, each `<file>` or `<file>@<weight>`, the weight a positive whole number, 1 when none is given; --base-url and --confirm-target may be repeated, the n-th --confirm-target repeating the n-th https base URL character for character. Each journey's base must be one of the base URLs, every rule below applies to each journey and each base URL, and the journeys ask one Supabase host between them. Each step's rate is shared among the journeys by weight, a journey running rate x weight / (the sum of the weights) journeys per minute, and k6 tags every request with its journey's host. After the lines above the script prints, per host and step:
#   ```text
#   host=<host[:port]> step=<i> rate_per_min=<r> page_p95_ms=<x> error_rate=<e>
#   ```
# With one journey and one base URL the run is the single-journey run, whatever weight it was given.
#
# What it refuses, each with exit 2 before anything is run:
#   - a base URL that is neither an https origin, `https://<host>[:<port>]` with a lowercase host and no user info, path, query or fragment, one trailing `/` dropped, nor http://host.docker.internal:<port>, nor a local tenant base http://<label>.localhost:<port> of one lower-case label;
#   - an https base URL without --confirm-target, or with a --confirm-target that does not repeat --base-url character for character; with several base URLs, the n-th https base URL without an n-th --confirm-target that repeats it, or more --confirm-target than https base URLs;
#   - a base URL given twice;
#   - a --journey weight that is not a positive whole number;
#   - with several journeys or base URLs, a journey whose base is not one of the base URLs, or journeys that ask two Supabase hosts between them;
#   - steps that do not rise strictly, or a step above --max-rate;
#   - a journey whose base is not the base URL without its trailing `/`, or that holds a request to any host but the base host and one Supabase host, a page or asset request off the base host, a data request off the Supabase host, or a request to /auth/v1/, /functions/v1/, /api/usage or /_app/immutable/;
#   - a journey whose Supabase host is not the one admitted for its base: for the staging base only https://<STAGING_SUPABASE_REF>.supabase.co, the staging project pinned in `load-check/common.sh`; for a local base or a local tenant base only http://host.docker.internal:54321, the local Supabase API, and no other local port; for any other https origin one <ref>.supabase.co host;
#   - a journey with a data request when SUPABASE_PUBLISHABLE_KEY is empty;
#   - a shell that sets the retired SUPABASE_ANON_KEY and leaves SUPABASE_PUBLISHABLE_KEY empty, with a message naming the replacement;
#   - a SUPABASE_PUBLISHABLE_KEY that is a secret key (`sb_secret_`), a JWT whose role is `service_role` or a JWT whose payload cannot be read, since the load check never takes a key that bypasses row-level security;
#   - an --out that already exists.
#
# k6 runs with the host name host.docker.internal mapped to the Docker host's gateway, so a local run reaches the host from a Linux Docker as from Docker Desktop, and with `--add-host <label>.localhost:host-gateway` for each local tenant base, since inside the container a name under localhost is otherwise the container's own loopback. A local tenant base is a tenant of a host-mode dev server on this machine; the server must listen on 0.0.0.0, as for any local run on Linux. With --no-relay the journey posts no relay batch: its relay p95 prints as none, no step is met, the figure and its step print as none, and the run is read for its egress lines alone.
#
# What it does not record: the publishable key, or a legacy anon JWT, reaches k6 through the environment, `-e SUPABASE_PUBLISHABLE_KEY` with no value on the command line, and is never printed or written. Several journeys reach k6 as files mounted at /journey/<n>.json and as JOURNEYS, a JSON array of their container paths, weights, hosts, bases and admitted Supabase origins; no journey's content is on the command line. No response body and no header is written anywhere.
#
# Usage:
#   ```sh
#   infra/scripts/load-check.sh --base-url http://host.docker.internal:5275 \
#     --journey infra/scripts/load-check/local-journey.json --steps 1 --step-seconds 60 --max-rate 5 --out tmp/run
#   SUPABASE_PUBLISHABLE_KEY=... infra/scripts/load-check.sh --base-url https://staging.openvaa.org \
#     --confirm-target https://staging.openvaa.org --journey <journey.json> --steps 5,10,20 --max-rate 20 --out <dir>
#   SUPABASE_PUBLISHABLE_KEY=... infra/scripts/load-check.sh --base-url http://t-a.localhost:5173 --base-url http://t-b.localhost:5173 \
#     --journey infra/scripts/load-check/local-multi-journey-a.json@1 --journey infra/scripts/load-check/local-multi-journey-b.json@1 \
#     --steps 2 --step-seconds 30 --max-rate 5 --no-relay --out tmp/multi
#   infra/scripts/load-check.sh --self-test
#   ```
#
#   --base-url <url>        REQUIRED, repeatable. An https origin `https://<host>[:<port>]`, http://host.docker.internal:<port> or http://<label>.localhost:<port>.
#   --journey <file>[@<w>]  REQUIRED, repeatable. The journey file: { base, routeId, locale, requests: [{ method, url, kind, body? }] }, kind being page, asset or data; <w>, its weight, a positive whole number, default 1.
#   --steps <list>          REQUIRED. Comma-separated arrival rates in journeys per minute, e.g. 5,10,20.
#   --step-seconds <n>      OPTIONAL. The length of each step in seconds. Default: 300.
#   --max-rate <n>          REQUIRED. The highest rate a step may have.
#   --confirm-target <url>  REQUIRED for each https base URL, repeatable. The n-th must repeat the n-th https --base-url character for character.
#   --out <dir>             REQUIRED. A directory that does not exist yet; its parent must. k6 writes summary.json there.
#   --no-relay              OPTIONAL. Post no relay batch to /api/usage after the page requests.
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
SCRIPT_NAME="load-check.sh"
USAGE_LINE="--base-url <url>... --journey <file>[@<weight>]... --steps <list> --max-rate <n> --out <new dir> [--step-seconds <n>] [--confirm-target <url>]... [--no-relay] | --self-test | -h | --help"
# shellcheck source=../../scripts/lib/cli.sh
. "$SCRIPT_DIR/../../scripts/lib/cli.sh"
# shellcheck source=../../scripts/lib/self-test.sh
. "$SCRIPT_DIR/../../scripts/lib/self-test.sh"
# shellcheck source=../../scripts/lib/https-origin.sh
. "$SCRIPT_DIR/../../scripts/lib/https-origin.sh"
K6_DIR="$SCRIPT_DIR/load-check"
# shellcheck source=load-check/common.sh
. "$SCRIPT_DIR/load-check/common.sh"

# A local base of this script: the host as seen from the k6 container, or one tenant label under localhost, each on any port.
LOCAL_RUN_BASE_RE='^http://(host\.docker\.internal|[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.localhost):[1-9][0-9]{0,4}$'
LOCAL_RUN_BASE_WORDS='http://host.docker.internal:<port> or http://<label>.localhost:<port>'

# Each repeated flag, in the order given.
BASE_URLS=()
CONFIRM_TARGETS=()
JOURNEY_SPECS=()
STEPS=""
STEP_SECONDS="300"
MAX_RATE=""
OUT=""
RELAY="on"
# Set by check_arguments. For one journey and one base URL: the base, the journey file and the one Supabase origin the journey may ask, or empty for any one <ref>.supabase.co host.
BASE_URL=""
JOURNEY=""
SUPABASE_ORIGIN=""
# Set by check_arguments for several journeys or base URLs: the base URLs without their trailing `/`, the Supabase origin admitted for each, the journey files in their order, the tenant labels to map to the Docker host's gateway, and the journeys as k6 reads them.
BASES=()
BASE_SUPABASE_ORIGINS=()
JOURNEY_FILES=()
JOURNEY_WEIGHTS=()
TENANT_LABELS=()
JOURNEYS_JSON=""

# Checks the steps and the journey file with the rules of load-check/journey.js, the module k6 applies them with again.
# Prints nothing on success and one reason on failure, exit 1. The journey reaches node as a path, never as text on the command line.
PLAN_CHECK_JS='
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const [rules, file, steps, maxRate, baseUrl, keyPresent, supabaseOrigin] = process.argv.slice(1);
const { journeyProblem, parseSteps } = await import(pathToFileURL(rules).href);
function stop(reason) { process.stderr.write(reason + "\n"); process.exit(1); }
try { parseSteps(steps, Number(maxRate)); } catch (error) { stop(error.message); }
let journey;
try { journey = JSON.parse(readFileSync(file, "utf8")); } catch { stop("journey refused: the journey is not readable JSON"); }
const problem = journeyProblem(journey, baseUrl, keyPresent === "yes", supabaseOrigin === "" ? null : supabaseOrigin);
if (problem !== null) stop(`journey refused: ${problem}`);
'

# The same rules for several journeys: each journey's base is one of the base URLs, each journey passes journeyProblem for its base, and the journeys ask one Supabase host between them.
# Prints the journeys as k6 reads them, a JSON array of { file, weight, host, base, supabaseOrigin }, the file being its path in the container; on a refusal prints one reason, exit 1.
MULTI_PLAN_CHECK_JS='
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const [rules, steps, maxRate, keyPresent, baseCount, ...rest] = process.argv.slice(1);
const { journeyProblem, journeySupabaseOrigin, parseSteps } = await import(pathToFileURL(rules).href);
function stop(reason) { process.stdout.write(reason + "\n"); process.exit(1); }
try { parseSteps(steps, Number(maxRate)); } catch (error) { stop(error.message); }
const admitted = new Map();
for (let index = 0; index < Number(baseCount); index++) admitted.set(rest[2 * index], rest[2 * index + 1]);
const groups = rest.slice(2 * Number(baseCount));
const journeys = [];
let shared = null;
for (let index = 0; index * 3 < groups.length; index++) {
  const [spec, file, weight] = groups.slice(index * 3, index * 3 + 3);
  let journey;
  try { journey = JSON.parse(readFileSync(file, "utf8")); } catch { stop(`journey refused: --journey ${spec}: the journey is not readable JSON`); }
  const base = journey?.base;
  if (typeof base !== "string" || !admitted.has(base)) stop(`journey refused: --journey ${spec}: the journey base is not one of the base URLs`);
  const origin = admitted.get(base) === "" ? null : admitted.get(base);
  const problem = journeyProblem(journey, base, keyPresent === "yes", origin);
  if (problem !== null) stop(`journey refused: --journey ${spec}: ${problem}`);
  const supabase = journeySupabaseOrigin(journey, base);
  if (supabase !== null) {
    if (shared !== null && shared.origin !== supabase)
      stop(`journey refused: the journeys name more than one Supabase host: --journey ${shared.spec} and --journey ${spec}`);
    shared ??= { origin: supabase, spec };
  }
  journeys.push({ file: `/journey/${index + 1}.json`, weight: Number(weight), host: base.replace(/^https?:\/\//, ""), base, supabaseOrigin: origin });
}
process.stdout.write(JSON.stringify(journeys) + "\n");
'

# Checks every base URL and pairs each https one with its --confirm-target: with one base URL, the one --confirm-target as before; with several, the n-th --confirm-target with the n-th https base URL.
check_base_urls() {
  local index base confirm label https_count=0 known

  [ "${#BASE_URLS[@]}" -gt 0 ] || usage_error "--base-url is required"
  if [ "${#BASE_URLS[@]}" -eq 1 ]; then
    [ "${#CONFIRM_TARGETS[@]}" -le 1 ] || usage_error "more --confirm-target than https:// base URLs"
    # The journey check and k6 receive the origin without its trailing slash.
    BASE_URL="$(confirmed_target "${BASE_URLS[0]}" "${CONFIRM_TARGETS[0]:-}" "$LOCAL_RUN_BASE_RE" "$LOCAL_RUN_BASE_WORDS")"
    BASES=("$BASE_URL")
    https_count="${#CONFIRM_TARGETS[@]}"
  else
    for index in "${!BASE_URLS[@]}"; do
      base="${BASE_URLS[$index]}"
      confirm=""
      if ! [[ "$base" =~ $LOCAL_RUN_BASE_RE ]]; then
        confirm="${CONFIRM_TARGETS[$https_count]:-}"
        https_count=$((https_count + 1))
      fi
      base="$(confirmed_target "$base" "$confirm" "$LOCAL_RUN_BASE_RE" "$LOCAL_RUN_BASE_WORDS")"
      for known in ${BASES[@]+"${BASES[@]}"}; do
        [ "$known" != "$base" ] || usage_error "--base-url $base is given twice"
      done
      BASES+=("$base")
    done
    [ "${#CONFIRM_TARGETS[@]}" -le "$https_count" ] || usage_error "more --confirm-target than https:// base URLs"
  fi
  for base in "${BASES[@]}"; do
    BASE_URL="$base"
    BASE_SUPABASE_ORIGINS+=("$(admitted_supabase_origin)")
    if [[ "$base" =~ $LOCAL_TENANT_BASE_RE ]]; then
      label="${BASH_REMATCH[1]}"
      case " ${TENANT_LABELS[*]-} " in
        *" $label "*) ;;
        *) TENANT_LABELS+=("$label") ;;
      esac
    fi
  done
  BASE_URL="${BASES[0]}"
  SUPABASE_ORIGIN="${BASE_SUPABASE_ORIGINS[0]}"
}

# Splits each --journey into its file and its weight, `<file>` or `<file>@<weight>`; a file whose own name holds `@` is taken whole.
split_journeys() {
  local spec file weight weight_re='^[1-9][0-9]*$'

  [ "${#JOURNEY_SPECS[@]}" -gt 0 ] || usage_error "--journey is required"
  for spec in "${JOURNEY_SPECS[@]}"; do
    file="$spec"
    weight=1
    if [ ! -f "$spec" ] && [[ "$spec" == *@* ]]; then
      file="${spec%@*}"
      weight="${spec##*@}"
      [[ "$weight" =~ $weight_re ]] || usage_error "--journey weight must be a positive whole number: $spec"
    fi
    [ -f "$file" ] || usage_error "--journey is not a file"
    JOURNEY_FILES+=("$file")
    JOURNEY_WEIGHTS+=("$weight")
  done
  JOURNEY="${JOURNEY_FILES[0]}"
}

# Whether the run has one journey on one base URL, the form whose k6 invocation names the journey alone.
single_journey() {
  [ "${#BASES[@]}" -eq 1 ] && [ "${#JOURNEY_FILES[@]}" -eq 1 ]
}

check_arguments() {
  local rate_re='^[1-9][0-9]*$' reason key_present=no index
  local -a groups=()

  check_base_urls

  [ -n "$MAX_RATE" ] || usage_error "--max-rate is required"
  [[ "$MAX_RATE" =~ $rate_re ]] || usage_error "--max-rate must be a positive whole number"
  [[ "$STEP_SECONDS" =~ $rate_re ]] || usage_error "--step-seconds must be a positive whole number"
  [ -n "$STEPS" ] || usage_error "--steps is required"

  [ -n "$OUT" ] || usage_error "--out is required"
  [ ! -e "$OUT" ] || usage_error "--out already exists; give a new directory"
  [ -d "$(dirname "$OUT")" ] || usage_error "the parent directory of --out does not exist"

  split_journeys
  command -v node > /dev/null 2>&1 || usage_error "node is not on the PATH"
  if [ -z "${SUPABASE_PUBLISHABLE_KEY:-}" ] && [ -n "${SUPABASE_ANON_KEY:-}" ]; then
    usage_error "SUPABASE_ANON_KEY is no longer read: give the key as SUPABASE_PUBLISHABLE_KEY"
  fi
  if [ -n "${SUPABASE_PUBLISHABLE_KEY:-}" ]; then
    key_present=yes
    check_publishable_key
  fi
  if single_journey; then
    reason="$(node --input-type=module -e "$PLAN_CHECK_JS" "$K6_DIR/journey.js" "$JOURNEY" "$STEPS" "$MAX_RATE" "$BASE_URL" "$key_present" "$SUPABASE_ORIGIN" 2>&1)" ||
      usage_error "$reason"
    return 0
  fi
  for index in "${!BASES[@]}"; do groups+=("${BASES[$index]}" "${BASE_SUPABASE_ORIGINS[$index]}"); done
  for index in "${!JOURNEY_FILES[@]}"; do
    groups+=("${JOURNEY_SPECS[$index]%@*}" "${JOURNEY_FILES[$index]}" "${JOURNEY_WEIGHTS[$index]}")
  done
  JOURNEYS_JSON="$(node --input-type=module -e "$MULTI_PLAN_CHECK_JS" "$K6_DIR/journey.js" "$STEPS" "$MAX_RATE" "$key_present" "${#BASES[@]}" "${groups[@]}" 2>&1)" ||
    usage_error "$JOURNEYS_JSON"
}

run_check() {
  local out_abs file_abs index label k6_exit=0
  local -a docker_args

  command -v docker > /dev/null 2>&1 || usage_error "docker is not on the PATH"
  mkdir "$OUT"
  out_abs="$(cd "$OUT" && pwd -P)"

  docker_args=(run --rm -i --user "$(id -u):$(id -g)" --add-host host.docker.internal:host-gateway)
  # Inside the container a name under localhost is the container's own loopback; each tenant base is mapped to the Docker host's gateway instead.
  for label in ${TENANT_LABELS[@]+"${TENANT_LABELS[@]}"}; do
    docker_args+=(--add-host "$label.localhost:host-gateway")
  done
  docker_args+=(-v "$K6_DIR:/scripts:ro")
  if single_journey; then
    file_abs="$(cd "$(dirname "$JOURNEY")" && pwd -P)/$(basename "$JOURNEY")"
    docker_args+=(
      -v "$file_abs:/journey/journey.json:ro"
      -v "$out_abs:/out"
      -e STEPS="$STEPS"
      -e STEP_SECONDS="$STEP_SECONDS"
      -e BASE_URL="$BASE_URL"
      -e JOURNEY=/journey/journey.json
      -e RELAY="$RELAY"
      -e SUPABASE_ORIGIN="$SUPABASE_ORIGIN"
    )
  else
    for index in "${!JOURNEY_FILES[@]}"; do
      file_abs="$(cd "$(dirname "${JOURNEY_FILES[$index]}")" && pwd -P)/$(basename "${JOURNEY_FILES[$index]}")"
      docker_args+=(-v "$file_abs:/journey/$((index + 1)).json:ro")
    done
    docker_args+=(
      -v "$out_abs:/out"
      -e STEPS="$STEPS"
      -e STEP_SECONDS="$STEP_SECONDS"
      -e JOURNEYS="$JOURNEYS_JSON"
      -e RELAY="$RELAY"
    )
  fi
  # The key is named without a value, so docker reads it from this environment and it never appears in a process list.
  docker_args+=(-e SUPABASE_PUBLISHABLE_KEY -e K6_NO_USAGE_REPORT=true "$K6_IMAGE" run /scripts/voter-journey.js)
  SUPABASE_PUBLISHABLE_KEY="${SUPABASE_PUBLISHABLE_KEY:-}" docker "${docker_args[@]}" < /dev/null || k6_exit=$?

  echo "k6_exit=$k6_exit"
  [ -s "$out_abs/summary.json" ] || { echo "load-check.sh: no summary was written" >&2; return 1; }
  node "$K6_DIR/figure.mjs" "$out_abs/summary.json" || return 1
  case "$k6_exit" in
    0 | 99) return 0 ;;
    *) return 1 ;;
  esac
}

# ---------------------------------------------------------------------------------------------------
# Self-test. A stand-in docker on the PATH records whether it was called; no container runs.
# ---------------------------------------------------------------------------------------------------

st_journey() {
  local file="$1" base="$2"
  shift 2
  {
    printf '{ "base": "%s", "routeId": "/(voters)", "locale": "en", "requests": [' "$base"
    local first=1 entry
    for entry in "$@"; do
      [ "$first" -eq 1 ] || printf ', '
      first=0
      printf '%s' "$entry"
    done
    printf '] }\n'
  } > "$file"
}

self_test() {
  local local_url="http://host.docker.internal:5275" https_url="https://deploy.example.org" supabase="https://abcdefghijklmnop.supabase.co" args
  local local_supabase="http://host.docker.internal:54321"

  # Each case sets the key variables it needs; none is taken from the calling shell.
  unset SUPABASE_PUBLISHABLE_KEY SUPABASE_ANON_KEY

  st_begin load-check node || return 1
  mkdir "$ST/bin" "$ST/runs"

  # The stand-in docker records that it ran and its arguments, and writes a one-step summary where /out is mounted.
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
{ "load_check": { "kind": "voter", "steps": [1], "step_seconds": 60 }, "metrics": {} }
JSON
exit 0
STUB
  chmod +x "$ST/bin/docker"

  st_journey "$ST/https.json" "$https_url" '{ "method": "GET", "url": "https://deploy.example.org/", "kind": "page" }'
  st_journey "$ST/https-data.json" "$https_url" \
    '{ "method": "GET", "url": "https://deploy.example.org/", "kind": "page" }' \
    "{ \"method\": \"GET\", \"url\": \"$supabase/rest/v1/elections\", \"kind\": \"data\" }"
  st_journey "$ST/https-local-supabase.json" "$https_url" \
    '{ "method": "GET", "url": "https://deploy.example.org/", "kind": "page" }' \
    "{ \"method\": \"GET\", \"url\": \"$local_supabase/rest/v1/elections\", \"kind\": \"data\" }"
  st_journey "$ST/local.json" "$local_url" '{ "method": "GET", "url": "http://host.docker.internal:5275/", "kind": "page" }'
  st_journey "$ST/foreign.json" "$local_url" \
    '{ "method": "GET", "url": "http://host.docker.internal:5275/", "kind": "page" }' \
    '{ "method": "GET", "url": "https://example.org/", "kind": "page" }'
  st_journey "$ST/auth.json" "$local_url" \
    '{ "method": "GET", "url": "http://host.docker.internal:5275/", "kind": "page" }' \
    "{ \"method\": \"POST\", \"url\": \"$supabase/auth/v1/token\", \"kind\": \"data\" }"
  st_journey "$ST/function.json" "$local_url" \
    "{ \"method\": \"POST\", \"url\": \"$supabase/functions/v1/account-access\", \"kind\": \"data\" }"
  st_journey "$ST/two-supabase.json" "$https_url" \
    "{ \"method\": \"GET\", \"url\": \"$supabase/rest/v1/elections\", \"kind\": \"data\" }" \
    '{ "method": "GET", "url": "https://qrstuvwxyzabcdef.supabase.co/rest/v1/elections", "kind": "data" }'
  st_journey "$ST/asset-off-base.json" "$local_url" \
    '{ "method": "GET", "url": "http://host.docker.internal:5275/", "kind": "page" }' \
    "{ \"method\": \"GET\", \"url\": \"$local_supabase/storage/v1/object/public/x.png\", \"kind\": \"asset\" }"
  st_journey "$ST/unknown-kind.json" "$local_url" \
    '{ "method": "GET", "url": "http://host.docker.internal:5275/", "kind": "font" }'
  st_journey "$ST/data.json" "$local_url" \
    "{ \"method\": \"GET\", \"url\": \"$local_supabase/rest/v1/elections\", \"kind\": \"data\" }"
  st_journey "$ST/staging-local-supabase.json" "$STAGING_URL" \
    '{ "method": "GET", "url": "https://staging.openvaa.org/", "kind": "page" }' \
    "{ \"method\": \"GET\", \"url\": \"$local_supabase/rest/v1/elections\", \"kind\": \"data\" }"
  st_journey "$ST/local-other-port.json" "$local_url" \
    '{ "method": "GET", "url": "http://host.docker.internal:54322/rest/v1/elections", "kind": "data" }'
  st_journey "$ST/staging-other-ref.json" "$STAGING_URL" \
    '{ "method": "GET", "url": "https://staging.openvaa.org/", "kind": "page" }' \
    '{ "method": "GET", "url": "https://abcdefghijklmnopqrst.supabase.co/rest/v1/elections", "kind": "data" }'
  st_journey "$ST/staging-pinned-ref.json" "$STAGING_URL" \
    '{ "method": "GET", "url": "https://staging.openvaa.org/", "kind": "page" }' \
    "{ \"method\": \"GET\", \"url\": \"https://$STAGING_SUPABASE_REF.supabase.co/rest/v1/elections\", \"kind\": \"data\" }"

  st_refused "https-origin-without-confirm-target-is-refused" "needs --confirm-target" \
    --base-url "$https_url" --journey "$ST/https.json" --steps 1 --max-rate 5 --out "$ST/runs/a"
  st_refused "confirm-target-that-differs-is-refused" "--confirm-target is not the base URL" \
    --base-url "$https_url" --confirm-target "$https_url/" --journey "$ST/https.json" \
    --steps 1 --max-rate 5 --out "$ST/runs/b"
  st_refused "step-above-max-rate-is-refused" "above --max-rate" \
    --base-url "$local_url" --journey "$ST/local.json" --steps 1,6 --max-rate 5 --out "$ST/runs/c"
  st_refused "steps-that-fall-are-refused" "--steps must rise strictly" \
    --base-url "$local_url" --journey "$ST/local.json" --steps 20,10 --max-rate 50 --out "$ST/runs/c2"
  st_refused "repeated-step-is-refused" "--steps must rise strictly" \
    --base-url "$local_url" --journey "$ST/local.json" --steps 5,10,10 --max-rate 50 --out "$ST/runs/c3"
  st_refused "foreign-host-in-journey-is-refused" "neither the base host nor the Supabase host admitted for this base" \
    --base-url "$local_url" --journey "$ST/foreign.json" --steps 1 --max-rate 5 --out "$ST/runs/d"
  mkdir "$ST/runs/existing"
  st_refused "existing-out-is-refused" "--out already exists" \
    --base-url "$local_url" --journey "$ST/local.json" --steps 1 --max-rate 5 --out "$ST/runs/existing"
  st_refused "non-https-base-url-is-refused" "--base-url must be" \
    --base-url "http://example.org" --confirm-target "http://example.org" --journey "$ST/local.json" \
    --steps 1 --max-rate 5 --out "$ST/runs/e"
  st_refused "base-url-with-path-is-refused" "--base-url must be" \
    --base-url "$https_url/questions" --confirm-target "$https_url/questions" --journey "$ST/https.json" \
    --steps 1 --max-rate 5 --out "$ST/runs/e2"
  st_refused "loopback-base-url-is-refused" "--base-url must be" \
    --base-url "http://127.0.0.1:5275" --journey "$ST/local.json" --steps 1 --max-rate 5 --out "$ST/runs/f"
  st_refused "journey-base-that-differs-is-refused" "the journey base is not the base URL" \
    --base-url "http://host.docker.internal:5276" --journey "$ST/local.json" --steps 1 --max-rate 5 --out "$ST/runs/g"
  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_refused "auth-path-in-journey-is-refused" "asks a refused path" \
    --base-url "$local_url" --journey "$ST/auth.json" --steps 1 --max-rate 5 --out "$ST/runs/h"
  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_refused "function-path-in-journey-is-refused" "asks a refused path" \
    --base-url "$local_url" --journey "$ST/function.json" --steps 1 --max-rate 5 --out "$ST/runs/i"
  st_refused "asset-off-base-host-is-refused" "asset request 1 is not on the base host" \
    --base-url "$local_url" --journey "$ST/asset-off-base.json" --steps 1 --max-rate 5 --out "$ST/runs/l"
  st_refused "unknown-kind-is-refused" "has kind font" \
    --base-url "$local_url" --journey "$ST/unknown-kind.json" --steps 1 --max-rate 5 --out "$ST/runs/m"
  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_refused "second-supabase-host-is-refused" "more than one Supabase host" \
    --base-url "$https_url" --confirm-target "$https_url" --journey "$ST/two-supabase.json" --steps 1 --max-rate 5 --out "$ST/runs/j"
  SUPABASE_PUBLISHABLE_KEY="" st_refused "data-request-without-key-is-refused" "SUPABASE_PUBLISHABLE_KEY is empty" \
    --base-url "$local_url" --journey "$ST/data.json" --steps 1 --max-rate 5 --out "$ST/runs/k"
  SUPABASE_ANON_KEY=st-fake-key st_refused "retired-key-name-only-is-refused" "give the key as SUPABASE_PUBLISHABLE_KEY" \
    --base-url "$local_url" --journey "$ST/data.json" --steps 1 --max-rate 5 --out "$ST/runs/n"
  SUPABASE_PUBLISHABLE_KEY="sb_secret_""st-fake" st_refused "secret-key-is-refused" "holds a secret key" \
    --base-url "$local_url" --journey "$ST/data.json" --steps 1 --max-rate 5 --out "$ST/runs/o"
  SUPABASE_PUBLISHABLE_KEY="$(st_jwt '{"role":"service_role"}')" st_refused "service-role-jwt-is-refused" "role is service_role" \
    --base-url "$local_url" --journey "$ST/data.json" --steps 1 --max-rate 5 --out "$ST/runs/p"
  SUPABASE_PUBLISHABLE_KEY="$(st_jwt 'not-json')" st_refused "unreadable-jwt-is-refused" "payload cannot be read" \
    --base-url "$local_url" --journey "$ST/data.json" --steps 1 --max-rate 5 --out "$ST/runs/q"
  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_refused "local-supabase-origin-refused-for-staging-base" \
    "neither the base host nor the Supabase host admitted for this base" --base-url "$STAGING_URL" --confirm-target "$STAGING_URL" \
    --journey "$ST/staging-local-supabase.json" --steps 1 --max-rate 5 --out "$ST/runs/r"
  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_refused "local-other-port-refused" "neither the base host nor the Supabase host admitted for this base" \
    --base-url "$local_url" --journey "$ST/local-other-port.json" --steps 1 --max-rate 5 --out "$ST/runs/s"
  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_refused "staging-other-supabase-ref-refused" \
    "neither the base host nor the Supabase host admitted for this base" --base-url "$STAGING_URL" --confirm-target "$STAGING_URL" \
    --journey "$ST/staging-other-ref.json" --steps 1 --max-rate 5 --out "$ST/runs/t"

  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_run --base-url "$STAGING_URL" --confirm-target "$STAGING_URL" \
    --journey "$ST/staging-pinned-ref.json" --steps 1 --max-rate 5 --out "$ST/runs/staging-ok"
  if [ "$ST_STATUS" -eq 0 ] && [ "$ST_CALLED" = "yes" ]; then
    st_result "staging-pinned-supabase-ref-admitted" pass
  else
    st_result "staging-pinned-supabase-ref-admitted" fail
  fi
  if grep -qxF "SUPABASE_ORIGIN=https://$STAGING_SUPABASE_REF.supabase.co" "$ST/docker-args" 2> /dev/null; then
    st_result "staging-supabase-origin-passed-to-k6" pass
  else
    st_result "staging-supabase-origin-passed-to-k6" fail
  fi
  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_run --base-url "$local_url" --journey "$ST/data.json" --steps 1 --max-rate 5 \
    --no-relay --out "$ST/runs/no-relay"
  if [ "$ST_STATUS" -eq 0 ] && grep -qxF 'RELAY=off' "$ST/docker-args" 2> /dev/null; then
    st_result "no-relay-passed-to-k6" pass
  else
    st_result "no-relay-passed-to-k6" fail
  fi

  SUPABASE_PUBLISHABLE_KEY=st-fake-key-value st_run \
    --base-url "$local_url" --journey "$ST/data.json" --steps 1 --step-seconds 60 --max-rate 5 --out "$ST/runs/ok"
  args="$(cat "$ST/docker-args" 2> /dev/null || true)"
  if [ "$ST_STATUS" -eq 0 ] && [ "$ST_CALLED" = "yes" ]; then st_result "valid-run-calls-docker" pass; else st_result "valid-run-calls-docker" fail; fi
  if [ "$ST_STATUS" -eq 0 ] && [ "$ST_CALLED" = "yes" ]; then
    st_result "local-supabase-origin-admitted-for-local-base" pass
  else
    st_result "local-supabase-origin-admitted-for-local-base" fail
  fi
  if awk 'previous == "--add-host" && $0 == "host.docker.internal:host-gateway" { found = 1 } { previous = $0 } END { exit !found }' \
    "$ST/docker-args" 2> /dev/null; then
    st_result "add-host-passed-to-docker" pass
  else
    st_result "add-host-passed-to-docker" fail
  fi
  if grep -qxF 'RELAY=on' "$ST/docker-args" 2> /dev/null; then st_result "relay-on-by-default" pass; else st_result "relay-on-by-default" fail; fi
  if grep -qxF "SUPABASE_ORIGIN=$local_supabase" "$ST/docker-args" 2> /dev/null; then
    st_result "local-supabase-origin-passed-to-k6" pass
  else
    st_result "local-supabase-origin-passed-to-k6" fail
  fi
  # Read from the file: piped from printf into `grep -q` under pipefail, a match fails whenever grep exits before printf has written the lines after it.
  if grep -qxF -- "$K6_IMAGE" "$ST/docker-args" 2> /dev/null; then st_result "valid-run-uses-pinned-image" pass; else st_result "valid-run-uses-pinned-image" fail; fi
  if grep -qxF 'SUPABASE_PUBLISHABLE_KEY' "$ST/docker-args" 2> /dev/null; then st_result "valid-run-names-key-without-value" pass; else st_result "valid-run-names-key-without-value" fail; fi
  case "$args$(cat "$ST/run.out")" in
    *st-fake-key-value*) st_result "valid-run-keeps-key-off-command-line-and-output" fail ;;
    *) st_result "valid-run-keeps-key-off-command-line-and-output" pass ;;
  esac
  if grep -qx 'k6_exit=0' "$ST/run.out" && grep -qx 'figure_journeys_per_minute=0' "$ST/run.out"; then
    st_result "valid-run-prints-exit-and-figure" pass
  else
    st_result "valid-run-prints-exit-and-figure" fail
  fi

  # An https origin, confirmed, runs; k6 receives it without its trailing slash. The stand-in docker never contacts the host.
  st_run --base-url "$https_url/" --confirm-target "$https_url/" --journey "$ST/https.json" \
    --steps 1 --step-seconds 60 --max-rate 5 --out "$ST/runs/https-ok"
  if [ "$ST_STATUS" -eq 0 ] && [ "$ST_CALLED" = "yes" ]; then
    st_result "https-origin-with-confirm-target-runs" pass
  else
    st_result "https-origin-with-confirm-target-runs" fail
  fi
  if grep -qxF "BASE_URL=$https_url" "$ST/docker-args" 2> /dev/null; then
    st_result "https-origin-reaches-k6-without-trailing-slash" pass
  else
    st_result "https-origin-reaches-k6-without-trailing-slash" fail
  fi
  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_run --base-url "$https_url" --confirm-target "$https_url" \
    --journey "$ST/https-data.json" --steps 1 --max-rate 5 --out "$ST/runs/https-data"
  if [ "$ST_STATUS" -eq 0 ] && [ "$ST_CALLED" = "yes" ] && grep -qxF 'SUPABASE_ORIGIN=' "$ST/docker-args" 2> /dev/null; then
    st_result "https-origin-admits-one-supabase-ref" pass
  else
    st_result "https-origin-admits-one-supabase-ref" fail
  fi
  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_refused "local-supabase-origin-refused-for-https-base" \
    "neither the base host nor the Supabase host admitted for this base" --base-url "$https_url" --confirm-target "$https_url" \
    --journey "$ST/https-local-supabase.json" --steps 1 --max-rate 5 --out "$ST/runs/u"

  multi_self_test
  st_finish
}

# The cases of a run with several journeys or several base URLs.
multi_self_test() {
  local tenant_a="http://t-a.localhost:5173" tenant_b="http://t-b.localhost:5173" https_url="https://deploy.example.org"
  local https_other="https://other.example.org" local_url="http://host.docker.internal:5275" local_supabase="http://host.docker.internal:54321"
  local args

  st_journey "$ST/tenant-a.json" "$tenant_a" \
    "{ \"method\": \"GET\", \"url\": \"$tenant_a/\", \"kind\": \"page\" }" \
    "{ \"method\": \"GET\", \"url\": \"$local_supabase/rest/v1/elections?project_id=eq.a\", \"kind\": \"data\" }"
  st_journey "$ST/tenant-b.json" "$tenant_b" \
    "{ \"method\": \"GET\", \"url\": \"$tenant_b/\", \"kind\": \"page\" }" \
    "{ \"method\": \"GET\", \"url\": \"$local_supabase/rest/v1/elections?project_id=eq.b\", \"kind\": \"data\" }"
  st_journey "$ST/tenant-b-auth.json" "$tenant_b" \
    "{ \"method\": \"GET\", \"url\": \"$tenant_b/\", \"kind\": \"page\" }" \
    "{ \"method\": \"POST\", \"url\": \"$local_supabase/auth/v1/token\", \"kind\": \"data\" }"
  st_journey "$ST/https-page.json" "$https_url" "{ \"method\": \"GET\", \"url\": \"$https_url/\", \"kind\": \"page\" }"
  st_journey "$ST/https-other-page.json" "$https_other" "{ \"method\": \"GET\", \"url\": \"$https_other/\", \"kind\": \"page\" }"
  st_journey "$ST/local-page.json" "$local_url" "{ \"method\": \"GET\", \"url\": \"$local_url/\", \"kind\": \"page\" }"
  st_journey "$ST/https-ref-a.json" "$https_url" \
    "{ \"method\": \"GET\", \"url\": \"https://abcdefghijklmnop.supabase.co/rest/v1/elections\", \"kind\": \"data\" }"
  st_journey "$ST/https-ref-b.json" "$https_other" \
    "{ \"method\": \"GET\", \"url\": \"https://qrstuvwxyzabcdef.supabase.co/rest/v1/elections\", \"kind\": \"data\" }"

  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_refused "multi-journey-base-not-a-base-url-is-refused" \
    "is not one of the base URLs" --base-url "$tenant_a" \
    --journey "$ST/tenant-a.json" --journey "$ST/tenant-b.json" --steps 2 --max-rate 5 --out "$ST/runs/m1"
  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_refused "multi-journeys-on-two-supabase-hosts-are-refused" \
    "the journeys name more than one Supabase host" --base-url "$https_url" --confirm-target "$https_url" \
    --base-url "$https_other" --confirm-target "$https_other" \
    --journey "$ST/https-ref-a.json" --journey "$ST/https-ref-b.json" --steps 2 --max-rate 5 --out "$ST/runs/m2"
  st_refused "multi-second-https-base-without-confirm-is-refused" "needs --confirm-target" \
    --base-url "$https_url" --confirm-target "$https_url" --base-url "$https_other" \
    --journey "$ST/https-page.json" --journey "$ST/https-other-page.json" --steps 2 --max-rate 5 --out "$ST/runs/m3"
  st_refused "multi-confirm-of-another-https-base-is-refused" "--confirm-target is not the base URL" \
    --base-url "$https_url" --confirm-target "$https_other" --base-url "$https_other" --confirm-target "$https_url" \
    --journey "$ST/https-page.json" --journey "$ST/https-other-page.json" --steps 2 --max-rate 5 --out "$ST/runs/m3b"
  st_refused "multi-extra-confirm-is-refused" "more --confirm-target than https:// base URLs" \
    --base-url "$https_url" --confirm-target "$https_url" --confirm-target "$https_other" --base-url "$local_url" \
    --journey "$ST/https-page.json" --journey "$ST/local-page.json" --steps 2 --max-rate 5 --out "$ST/runs/m3c"
  st_refused "multi-repeated-base-url-is-refused" "--base-url $tenant_a is given twice" \
    --base-url "$tenant_a" --base-url "$tenant_a" --journey "$ST/tenant-a.json" --steps 2 --max-rate 5 --out "$ST/runs/m3d"
  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_refused "multi-zero-weight-is-refused" "--journey weight must be a positive whole number" \
    --base-url "$tenant_a" --base-url "$tenant_b" \
    --journey "$ST/tenant-a.json@0" --journey "$ST/tenant-b.json" --steps 2 --max-rate 5 --out "$ST/runs/m4"
  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_refused "multi-fractional-weight-is-refused" "--journey weight must be a positive whole number" \
    --base-url "$tenant_a" --base-url "$tenant_b" \
    --journey "$ST/tenant-a.json@1.5" --journey "$ST/tenant-b.json" --steps 2 --max-rate 5 --out "$ST/runs/m5"
  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_refused "multi-word-weight-is-refused" "--journey weight must be a positive whole number" \
    --base-url "$tenant_a" --base-url "$tenant_b" \
    --journey "$ST/tenant-a.json@" --journey "$ST/tenant-b.json" --steps 2 --max-rate 5 --out "$ST/runs/m5b"
  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_refused "two-label-localhost-base-is-refused" "--base-url must be" \
    --base-url "http://x.t-a.localhost:5173" --journey "$ST/tenant-a.json" --steps 2 --max-rate 5 --out "$ST/runs/m6"
  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_refused "upper-case-localhost-base-is-refused" "--base-url must be" \
    --base-url "http://T-a.localhost:5173" --journey "$ST/tenant-a.json" --steps 2 --max-rate 5 --out "$ST/runs/m7"
  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_refused "multi-second-base-malformed-is-refused" "--base-url must be" \
    --base-url "$tenant_a" --base-url "http://localhost:5173" \
    --journey "$ST/tenant-a.json" --steps 2 --max-rate 5 --out "$ST/runs/m8"
  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_refused "multi-second-journey-refusal-applies" "--journey $ST/tenant-b-auth.json: request 1 asks a refused path" \
    --base-url "$tenant_a" --base-url "$tenant_b" \
    --journey "$ST/tenant-a.json" --journey "$ST/tenant-b-auth.json" --steps 2 --max-rate 5 --out "$ST/runs/m9"

  SUPABASE_PUBLISHABLE_KEY=st-fake-key-value st_run --base-url "$tenant_a" --base-url "$tenant_b" \
    --journey "$ST/tenant-a.json@3" --journey "$ST/tenant-b.json@1" --steps 4,8 --step-seconds 60 --max-rate 8 --out "$ST/runs/m-ok"
  args="$(cat "$ST/docker-args" 2> /dev/null || true)"
  if [ "$ST_STATUS" -eq 0 ] && [ "$ST_CALLED" = "yes" ]; then
    st_result "multi-two-localhost-tenants-run" pass
  else
    st_result "multi-two-localhost-tenants-run" fail
  fi
  if awk 'previous == "--add-host" { hosts[$0] = 1 } { previous = $0 }
      END { exit !(hosts["host.docker.internal:host-gateway"] && hosts["t-a.localhost:host-gateway"] && hosts["t-b.localhost:host-gateway"]) }' \
    "$ST/docker-args" 2> /dev/null; then
    st_result "multi-add-host-per-localhost-base" pass
  else
    st_result "multi-add-host-per-localhost-base" fail
  fi
  if grep -qxF 'JOURNEYS=[{"file":"/journey/1.json","weight":3,"host":"t-a.localhost:5173","base":"http://t-a.localhost:5173","supabaseOrigin":"http://host.docker.internal:54321"},{"file":"/journey/2.json","weight":1,"host":"t-b.localhost:5173","base":"http://t-b.localhost:5173","supabaseOrigin":"http://host.docker.internal:54321"}]' \
    "$ST/docker-args" 2> /dev/null; then
    st_result "multi-journeys-and-weights-passed-to-k6" pass
  else
    st_result "multi-journeys-and-weights-passed-to-k6" fail
  fi
  case "$args" in
    *'"requests"'* | *st-fake-key-value* | *JOURNEY=* | *BASE_URL=*) st_result "multi-command-line-holds-no-journey-text-or-key" fail ;;
    *) st_result "multi-command-line-holds-no-journey-text-or-key" pass ;;
  esac
  if grep -qxF "$ST/tenant-a.json:/journey/1.json:ro" "$ST/docker-args" && grep -qxF "$ST/tenant-b.json:/journey/2.json:ro" "$ST/docker-args"; then
    st_result "multi-journeys-mounted-in-order" pass
  else
    st_result "multi-journeys-mounted-in-order" fail
  fi

  st_run --base-url "$https_url" --confirm-target "$https_url" --base-url "$local_url" \
    --journey "$ST/https-page.json" --journey "$ST/local-page.json" --steps 2 --max-rate 5 --out "$ST/runs/m-mixed"
  if [ "$ST_STATUS" -eq 0 ] && [ "$ST_CALLED" = "yes" ]; then
    st_result "multi-https-base-with-confirm-and-local-base-run" pass
  else
    st_result "multi-https-base-with-confirm-and-local-base-run" fail
  fi

  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_run --base-url "$tenant_a" --journey "$ST/tenant-a.json" \
    --steps 2 --max-rate 5 --out "$ST/runs/m-single-tenant"
  if [ "$ST_STATUS" -eq 0 ] && grep -qxF "BASE_URL=$tenant_a" "$ST/docker-args" && grep -qxF 't-a.localhost:host-gateway' "$ST/docker-args"; then
    st_result "single-localhost-base-runs-with-its-add-host" pass
  else
    st_result "single-localhost-base-runs-with-its-add-host" fail
  fi

  SUPABASE_PUBLISHABLE_KEY=st-fake-key st_run --base-url "$tenant_a" --base-url "$tenant_b" \
    --journey "$K6_DIR/local-multi-journey-a.json@1" --journey "$K6_DIR/local-multi-journey-b.json@1" \
    --steps 2 --step-seconds 30 --max-rate 5 --no-relay --out "$ST/runs/m-committed"
  if [ "$ST_STATUS" -eq 0 ] && [ "$ST_CALLED" = "yes" ]; then
    st_result "committed-multi-journeys-admitted" pass
  else
    st_result "committed-multi-journeys-admitted" fail
  fi

  st_run --base-url "$local_url" --journey "$ST/local-page.json@2" --steps 2 --max-rate 5 --out "$ST/runs/m-single-weight"
  if [ "$ST_STATUS" -eq 0 ] && grep -qxF 'JOURNEY=/journey/journey.json' "$ST/docker-args" && ! grep -q '^JOURNEYS=' "$ST/docker-args"; then
    st_result "single-weighted-journey-runs-as-today" pass
  else
    st_result "single-weighted-journey-runs-as-today" fail
  fi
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
      --base-url | --journey | --steps | --step-seconds | --max-rate | --confirm-target | --out)
        require_value "$1" "$#"
        case "$1" in
          --base-url) BASE_URLS+=("$2") ;;
          --journey) JOURNEY_SPECS+=("$2") ;;
          --steps) STEPS="$2" ;;
          --step-seconds) STEP_SECONDS="$2" ;;
          --max-rate) MAX_RATE="$2" ;;
          --confirm-target) CONFIRM_TARGETS+=("$2") ;;
          --out) OUT="$2" ;;
        esac
        shift 2
        ;;
      --no-relay)
        RELAY="off"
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
