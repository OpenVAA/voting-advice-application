# shellcheck shell=bash
#
# common.sh -- The pieces the load-check wrappers share: the pinned k6 image, the staging target and its Supabase ref, the base URL and --confirm-target rule, and the key check. Sourced by `infra/scripts/load-check.sh` and by every other load-check wrapper, after `scripts/lib/cli.sh` (it calls usage_error); it runs nothing on its own.
#
# The sourcing script sets BASE_URL and CONFIRM_TARGET before it calls check_base_and_target.

# k6 2.4.0, pinned by digest.
K6_IMAGE="grafana/k6:2.4.0@sha256:d41bb79cd8de5a7ad619b53570e3712633e8bff0937010a5c6c57a4747e7a276"
# The one hosted target a load run may have.
STAGING_URL="https://staging.openvaa.org"
# The staging Supabase project, the `project_ref` of `infra/envs/staging/supabase/terraform.tfvars`: for the staging base, https://<this ref>.supabase.co is the only Supabase origin admitted.
STAGING_SUPABASE_REF="cofbsatfrdysyphajsky"
# A local base: the host as seen from the k6 container, on any port.
LOCAL_BASE_RE='^http://host\.docker\.internal:[1-9][0-9]{0,4}$'
# The local Supabase API as seen from the k6 container, the only Supabase origin of a local base.
LOCAL_SUPABASE_ORIGIN="http://host.docker.internal:54321"

# Refuses, with exit 2, a base URL off the allow-list and a --confirm-target that is missing for staging or that differs from the base URL.
check_base_and_target() {
  [ -n "$BASE_URL" ] || usage_error "--base-url is required"
  if [ "$BASE_URL" = "$STAGING_URL" ]; then
    [ -n "$CONFIRM_TARGET" ] || usage_error "a staging run needs --confirm-target $STAGING_URL"
    [ "$CONFIRM_TARGET" = "$BASE_URL" ] || usage_error "--confirm-target is not the base URL"
  elif [[ "$BASE_URL" =~ $LOCAL_BASE_RE ]]; then
    if [ -n "$CONFIRM_TARGET" ] && [ "$CONFIRM_TARGET" != "$BASE_URL" ]; then
      usage_error "--confirm-target is not the base URL"
    fi
  else
    usage_error "--base-url must be $STAGING_URL or http://host.docker.internal:<port>"
  fi
}

# Reads the key from the environment, never from an argument, and refuses one that bypasses row-level security.
KEY_CHECK_JS='
const key = process.env.SUPABASE_PUBLISHABLE_KEY ?? "";
const never = "the load check never takes a key that bypasses row-level security";
function stop(reason) {
  console.error(reason);
  process.exit(1);
}
if (key.startsWith("sb_secret_")) stop(`SUPABASE_PUBLISHABLE_KEY holds a secret key, and ${never}`);
const segments = key.split(".");
if (segments.length === 3) {
  let payload = null;
  try { payload = JSON.parse(Buffer.from(segments[1], "base64url").toString("utf8")); } catch { payload = null; }
  if (payload === null || typeof payload !== "object" || Array.isArray(payload))
    stop(`SUPABASE_PUBLISHABLE_KEY is a JWT whose payload cannot be read, so its role cannot be checked, and ${never}`);
  if (payload.role === "service_role") stop(`SUPABASE_PUBLISHABLE_KEY holds a JWT whose role is service_role, and ${never}`);
}
'
