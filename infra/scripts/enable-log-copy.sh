#!/usr/bin/env bash
#
# enable-log-copy.sh -- Switches on the daily copy of one Supabase project's logs into the account's log bucket for one repository, and starts its dry run.
#
# The copy is .github/workflows/copy-logs.yml, which runs only in a repository that holds the variable LOG_COPY_ROLE_ARN. This script:
#   1. checks the tools, the AWS account, that the bucket and the copy role exist, and that the role trusts the repository's default branch;
#   2. checks that the workflow is on the repository's default branch;
#   3. sets the repository variables LOG_COPY_ROLE_ARN, LOG_COPY_BUCKET, LOG_COPY_REGION and LOG_COPY_PROJECT_REF and reads them back;
#   4. stores the secret SUPABASE_ACCESS_TOKEN, sent to gh on standard input and never printed;
#   5. starts the workflow by hand, which is a dry run: it prints, per log table, the rows of the last hour and their field names, and stores nothing.
#
# The token is a Supabase access token that can read the project's logs. It is taken from the environment, or from the file --secrets names, which must be readable by its owner only and lie outside the repository.
#
# Usage:
#   infra/scripts/enable-log-copy.sh --repo <owner>/<name> --project-ref <ref> [--secrets <file>] [--off]
#
#   --repo <owner>/<name>  REQUIRED. The repository whose scheduled job copies the logs.
#   --project-ref <ref>    REQUIRED unless --off. The Supabase project's ref, 20 lower-case letters.
#   --secrets <file>       A file of NAME=value lines that defines SUPABASE_ACCESS_TOKEN.
#   --off                  Remove the variable LOG_COPY_ROLE_ARN, which stops the copy. Nothing else is changed.
#   -h, --help             Print this header and exit 0.
#
# Runs on macOS's bash 3.2. Results: tmp/log-copy/<time>.log, with no secret.
#
# Exit codes:
#   0:  switched on and the dry run started, or switched off
#   1:  a check stopped the run; the last line says which
#   2:  usage error

set -uo pipefail

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
export LC_ALL=C AWS_PAGER="" AWS_PROFILE="${AWS_PROFILE:-openvaa-admin}" GH_PAGER=""

REPO=""
REF=""
SECRETS=""
OFF=0
while [ "$#" -gt 0 ]; do
  case "$1" in
    --repo) REPO="${2:-}"; shift ;;
    --project-ref) REF="${2:-}"; shift ;;
    --secrets) SECRETS="${2:-}"; shift ;;
    --off) OFF=1 ;;
    -h | --help)
      awk 'NR == 1 { next } /^#/ { sub(/^# ?/, ""); print; next } { exit }' "${BASH_SOURCE[0]}"
      exit 0
      ;;
    *)
      echo "enable-log-copy.sh: unknown argument: $1" >&2
      exit 2
      ;;
  esac
  shift
done
case "$REPO" in
  */*) ;;
  *) echo "enable-log-copy.sh: --repo <owner>/<name> is required" >&2; exit 2 ;;
esac
if [ "$OFF" = 0 ] && ! printf '%s' "$REF" | grep -Eq '^[a-z]{20}$'; then
  echo "enable-log-copy.sh: --project-ref must be 20 lower-case letters" >&2
  exit 2
fi

RESULTS="$ROOT/tmp/log-copy/$(date -u +%Y%m%dT%H%M%SZ).log"
mkdir -p "$(dirname "$RESULTS")"
ERRORS=$(
  umask 077
  mktemp "${TMPDIR:-/tmp}/openvaa-log-copy.XXXXXX"
)
trap 'rm -f "$ERRORS"' EXIT

say() { echo "$1" | tee -a "$RESULTS"; }
fail() {
  [ -s "$ERRORS" ] && head -5 "$ERRORS" | cut -c1-300 | sed 's/^/  /' | tee -a "$RESULTS"
  say "STOPPED: $1"
  say "results=$RESULTS"
  exit 1
}
expect() {
  [ "$2" = "$3" ] || fail "$1 is '$2', expected '$3'"
  say "$1=$2 ok"
}
tfvar() { sed -n "s/^ *$1 *= *\"\([^\"]*\)\".*/\1/p" "$ROOT/infra/bootstrap/terraform.tfvars" | head -1; }

for tool in aws gh; do
  command -v "$tool" > /dev/null || fail "$tool is not installed"
done
gh auth status > /dev/null 2> "$ERRORS" || fail "gh is not signed in: run gh auth login"
say "repository=$REPO"

if [ "$OFF" = 1 ]; then
  gh variable delete LOG_COPY_ROLE_ARN --repo "$REPO" 2> "$ERRORS" || fail "the variable could not be removed"
  say "log_copy=off"
  say "results=$RESULTS"
  exit 0
fi

# Step 1.
ACCOUNT=$(tfvar aws_account_id)
REGION=$(tfvar aws_region)
BUCKET=$(tfvar bucket_name)
ROLE="$(tfvar name_prefix)-audit-log-copy"
[ -n "$ACCOUNT" ] && [ -n "$REGION" ] && [ -n "$BUCKET" ] || fail "infra/bootstrap/terraform.tfvars names no account, region or log bucket"
aws sts get-caller-identity > /dev/null 2> "$ERRORS" || aws sso login < /dev/tty > /dev/tty 2>&1 || fail "the AWS sign-in failed"
expect aws_account "$(aws sts get-caller-identity --query Account --output text 2> "$ERRORS")" "$ACCOUNT"
aws s3api head-bucket --bucket "$BUCKET" > /dev/null 2> "$ERRORS" || fail "the log bucket $BUCKET does not exist: apply the bootstrap root first"
say "log_bucket=$BUCKET ok"
ROLE_ARN=$(aws iam get-role --role-name "$ROLE" --query Role.Arn --output text 2> "$ERRORS") \
  || fail "the role $ROLE does not exist: set audit_logging.log_copy_subjects and apply the bootstrap root first"
say "log_copy_role=$ROLE_ARN"
BRANCH=$(gh api "repos/$REPO" --jq .default_branch 2> "$ERRORS") || fail "the repository could not be read"
TRUSTED=$(aws iam get-role --role-name "$ROLE" --query 'Role.AssumeRolePolicyDocument' --output json 2> "$ERRORS" \
  | grep -c "/${REPO#*/}[@:][^\"]*:ref:refs/heads/$BRANCH\"\|/${REPO#*/}:ref:refs/heads/$BRANCH\"")
[ "$TRUSTED" -ge 1 ] || fail "the role does not trust $REPO's branch $BRANCH: add its subject to audit_logging.log_copy_subjects"
say "role_trusts_branch=$BRANCH ok"

# Step 2.
gh api "repos/$REPO/contents/.github/workflows/copy-logs.yml?ref=$BRANCH" --jq .name > /dev/null 2> "$ERRORS" \
  || fail "copy-logs.yml is not on $REPO's branch $BRANCH yet: merge it there first"
say "workflow_on_default_branch=ok"

# The token, from the environment or the secrets file.
if [ -z "${SUPABASE_ACCESS_TOKEN:-}" ] && [ -n "$SECRETS" ]; then
  [ -f "$SECRETS" ] || fail "the secrets file does not exist"
  case "$(cd "$(dirname "$SECRETS")" && pwd -P)/" in
    "$ROOT"/*) fail "the secrets file lies inside the repository" ;;
  esac
  [ -z "$(find "$SECRETS" -perm +077 2> /dev/null || find "$SECRETS" -perm /077)" ] || fail "the secrets file is readable by others"
  # shellcheck disable=SC1090
  . "$SECRETS"
fi
[ -n "${SUPABASE_ACCESS_TOKEN:-}" ] || fail "SUPABASE_ACCESS_TOKEN is not set: give it in the environment or with --secrets"

# Step 3.
set_variable() {
  gh variable set "$1" --repo "$REPO" --body "$2" 2> "$ERRORS" || fail "the variable $1 could not be set"
  expect "variable_$1" "$(gh variable get "$1" --repo "$REPO" 2> "$ERRORS")" "$2"
}
set_variable LOG_COPY_BUCKET "$BUCKET"
set_variable LOG_COPY_REGION "$REGION"
set_variable LOG_COPY_PROJECT_REF "$REF"

# Step 4.
printf '%s' "$SUPABASE_ACCESS_TOKEN" | gh secret set SUPABASE_ACCESS_TOKEN --repo "$REPO" 2> "$ERRORS" \
  || fail "the secret could not be stored"
say "secret_SUPABASE_ACCESS_TOKEN=stored"

# The switch goes last, so that a scheduled run never starts half configured.
set_variable LOG_COPY_ROLE_ARN "$ROLE_ARN"

# Step 5.
gh workflow run copy-logs.yml --repo "$REPO" --ref "$BRANCH" 2> "$ERRORS" || fail "the dry run could not be started"
say "dry_run=started"
say "see it with: gh run list --repo $REPO --workflow copy-logs.yml --limit 1"
say "DONE"
say "results=$RESULTS"
