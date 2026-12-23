#!/usr/bin/env bash
#
# check-resolved-settings.sh -- Check that a GitHub Environment's settings name the deployment the resolve job picked.
#
# The `plan` and `deploy` jobs of `deploy.yml` run this script before their first call to AWS, so a misconfigured environment fails there. It checks, in this order, and ends with status 1 and one `::error::` line at the first that does not hold:
#   1. DEPLOY_ENVIRONMENT is set, and equals KEY, the resolved deployment.
#   2. CONFIGURED_ROLE_ARN, when set, equals RESOLVED_ROLE_ARN: a configured role that differs from the resolved one is refused rather than ignored.
#   3. `public_origin` of `$SUPABASE_ROOT/terraform.tfvars` is assigned exactly once as a quoted string and equals `https://$DOMAIN`, so the smoke run's target and the address read again after it are one origin.
#
# Usage (from a workflow step, with the environment below):
#
#   ```sh
#   infra/scripts/check-resolved-settings.sh
#   ```
#
#   -h, --help  Print this header and exit 0.
#
# Environment:
#   KEY                  REQUIRED. The resolved deployment's key.
#   RESOLVED_ROLE_ARN    REQUIRED. The resolved deploy role.
#   SUPABASE_ROOT        REQUIRED. The resolved Supabase root, relative to the repository root.
#   DOMAIN               REQUIRED. The resolved deployment's domain.
#   DEPLOY_ENVIRONMENT   The environment's variable DEPLOY_ENVIRONMENT; unset or empty fails.
#   CONFIGURED_ROLE_ARN  The environment's variable AWS_DEPLOY_ROLE_ARN; unset or empty is allowed.
#
# Prints `deployment=<key>` and, once read, `public_origin=<origin>`. Every value it prints is public.
#
# Exit codes:
#   0:  the settings name the resolved deployment
#   1:  a check failed
#   2:  usage error
#
# `set -x` must not be added.

set -euo pipefail

SCRIPT_PATH="${BASH_SOURCE[0]}"
SCRIPT_NAME="check-resolved-settings.sh"
USAGE_LINE="[-h | --help]"
# shellcheck source=../../scripts/lib/cli.sh
. "$(dirname "$SCRIPT_PATH")/../../scripts/lib/cli.sh"

REPO_ROOT="$(cd "$(dirname "$SCRIPT_PATH")/../.." && pwd)"

if [ "$#" -gt 0 ]; then
  case "$1" in
    -h | --help)
      print_header
      exit 0
      ;;
    *) usage_error "unknown argument: $1" ;;
  esac
fi

DEPLOY_ENVIRONMENT="${DEPLOY_ENVIRONMENT:-}"
CONFIGURED_ROLE_ARN="${CONFIGURED_ROLE_ARN:-}"

cd "$REPO_ROOT"

echo "deployment=$KEY"
if [ -z "$DEPLOY_ENVIRONMENT" ]; then
  echo "::error::The variable DEPLOY_ENVIRONMENT is not set; it must be $KEY."
  exit 1
fi
if [ "$DEPLOY_ENVIRONMENT" != "$KEY" ]; then
  echo "::error::The variable DEPLOY_ENVIRONMENT is $DEPLOY_ENVIRONMENT, not the resolved deployment $KEY."
  exit 1
fi
if [ -n "$CONFIGURED_ROLE_ARN" ] && [ "$CONFIGURED_ROLE_ARN" != "$RESOLVED_ROLE_ARN" ]; then
  echo "::error::The variable AWS_DEPLOY_ROLE_ARN is $CONFIGURED_ROLE_ARN, not the resolved deploy role $RESOLVED_ROLE_ARN."
  exit 1
fi
origin=$(tfvar_value "$SUPABASE_ROOT/terraform.tfvars" public_origin) || {
  echo "::error::public_origin is not assigned exactly once as a quoted string in $SUPABASE_ROOT/terraform.tfvars."
  exit 1
}
echo "public_origin=$origin"
if [ "$origin" != "https://$DOMAIN" ]; then
  echo "::error::public_origin of $SUPABASE_ROOT/terraform.tfvars is '$origin', not https://$DOMAIN."
  exit 1
fi
