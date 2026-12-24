# shellcheck shell=bash
#
# common.sh -- The pieces the load-check wrappers share: the pinned k6 image, the staging target and its Supabase ref, the local base and Supabase origin, the Supabase origin admitted for a base, the key check and the self-test helpers. Sourced by `infra/scripts/load-check.sh` and by every other load-check wrapper, after `scripts/lib/cli.sh` (it calls usage_error) and `scripts/lib/self-test.sh` (it calls st_result); it runs nothing on its own.
#
# The sourcing script sets BASE_URL before it calls admitted_supabase_origin, and SCRIPT_PATH, the wrapper itself, before its self-test calls st_run.

# k6 2.4.0, pinned by digest.
K6_IMAGE="grafana/k6:2.4.0@sha256:d41bb79cd8de5a7ad619b53570e3712633e8bff0937010a5c6c57a4747e7a276"
# The one hosted target a load run may have.
STAGING_URL="https://staging.openvaa.org"
# The staging Supabase project, the `project_ref` of `infra/envs/staging/supabase/terraform.tfvars`: for the staging base, https://<this ref>.supabase.co is the only Supabase origin admitted.
STAGING_SUPABASE_REF="cofbsatfrdysyphajsky"
# A local base: the host as seen from the k6 container, on any port.
LOCAL_BASE_RE='^http://host\.docker\.internal:[1-9][0-9]{0,4}$'
# A local tenant base of a host-mode dev server: one lower-case label under localhost, on any port. Admitted by `load-check.sh` alone, which maps the name to the Docker host's gateway.
LOCAL_TENANT_BASE_RE='^http://([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)\.localhost:[1-9][0-9]{0,4}$'
# The local Supabase API as seen from the k6 container, the only Supabase origin of a local base.
LOCAL_SUPABASE_ORIGIN="http://host.docker.internal:54321"

# The one Supabase origin a journey may ask for the base URL: the local Supabase API for a local base or a local tenant base, the pinned staging project for the staging base, and nothing, which admits any one <ref>.supabase.co host, for any other https origin.
admitted_supabase_origin() {
  if [[ "$BASE_URL" =~ $LOCAL_BASE_RE ]] || [[ "$BASE_URL" =~ $LOCAL_TENANT_BASE_RE ]]; then
    printf '%s\n' "$LOCAL_SUPABASE_ORIGIN"
  elif [ "$BASE_URL" = "$STAGING_URL" ]; then
    printf 'https://%s.supabase.co\n' "$STAGING_SUPABASE_REF"
  fi
}

# Reads the key from the environment, never from an argument, and refuses one that bypasses row-level security, by privilegedKeyProblem of scripts/lib/privileged-key.mjs, the module the hosted probe refuses keys with.
KEY_CHECK_JS='
import { pathToFileURL } from "node:url";
const [rules] = process.argv.slice(1);
const { privilegedKeyProblem } = await import(pathToFileURL(rules).href);
const problem = privilegedKeyProblem(
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "",
  "SUPABASE_PUBLISHABLE_KEY",
  "the load check never takes a key that bypasses row-level security"
);
if (problem !== null) {
  process.stderr.write(problem + "\n");
  process.exit(1);
}
'

# Refuses, with exit 2, a SUPABASE_PUBLISHABLE_KEY that bypasses row-level security. Needs node on the PATH.
check_publishable_key() {
  local reason
  reason="$(node --input-type=module -e "$KEY_CHECK_JS" "$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../scripts/lib" && pwd -P)/privileged-key.mjs" 2>&1)" ||
    usage_error "key refused: $reason"
}

# Self-test helpers. Each wrapper's self-test opens with st_begin and puts its stand-in docker in $ST/bin; the stand-in creates $ST/docker-called when it runs and writes its arguments to $ST/docker-args.

# Runs the wrapper with the stand-in docker first on the PATH; sets ST_STATUS and ST_CALLED (yes when docker was run).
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

# A JWT-shaped value of the given payload text; the signature is not checked.
st_jwt() {
  printf '%s.%s.c2ln' "$(printf '{"alg":"HS256"}' | base64 | tr '+/' '-_' | tr -d '=\n')" "$(printf '%s' "$1" | base64 | tr '+/' '-_' | tr -d '=\n')"
}
