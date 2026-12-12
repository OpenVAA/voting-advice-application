#!/usr/bin/env bash
# Phase 210, the operator session (plan 04 writes the core and the rehearsal
# part; plan 05 adds the staging-auth and production parts; plan 06 runs it).
# One script with parts, so one record file carries the whole sitting.
#
# The rehearsal part rehearses the launch runbook's incident steps on staging:
# the maintenance page switched on and off with the settings command, a
# rollback to an older image by digest and the restore of the running one, and
# one client error followed from the endpoint into CloudWatch and PostHog.
#
# The staging-auth part makes the attended auth checks on staging: the bank
# sign-in with the identity provider's test environment, and the halves of the
# shared sign-in budget that 207-09 left open.
#
# The exception-count part reads, in staging's PostHog, the $exception count of
# the client error the rehearsal's step 3 posted, from the probe and the time
# the record holds; it reads only.
#
# The production part makes the pre-launch checks on the production project,
# attended, and writes nothing to it, by construction: every psql call runs with
# PGOPTIONS='-c default_transaction_read_only=on' and opens its session with
# the same setting, which a session pooler cannot drop, so the database refuses
# any write; the probe's psql is given the same through PROBE_PSQL; CONTESTANT_ACCESS_SET is unset for every call of the settings command,
# which then only reads; no Terraform runs; aws is asked only for
# sts get-caller-identity, logs start-query and logs get-query-results; and the
# one POST is check 1's, which the function refuses before it reads anything.
# Closing the production Contestant App before launch is the runbook's own
# step, made by hand with the settings command; it is not part of this script.
#
# Run it from anywhere, on the operator's workstation (macOS bash 3.2 is fine):
#   bash <path to this file> --part rehearsal --record FILE [--from STEP]
#     [--rollback-to TAG] [--posthog-project ID] [--client-error-wait SECONDS]
#     [--secrets-file F]
#   bash <path to this file> --part rehearsal --secrets-check --secrets-file F
#   bash <path to this file> --part exception-count --record FILE
#     [--posthog-project ID] [--secrets-file F]
#   bash <path to this file> --part exception-count --secrets-check --secrets-file F
#   bash <path to this file> --part staging-auth --record FILE
#     --budget email|code|both|none [--budget-codes FILE] [--from STEP]
#   bash <path to this file> --part production --record FILE
#     --downstream-root PATH [--probe-checkout PATH]
#     [--production-log-group NAME] [--from STEP]
#
# Flags:
#   --part NAME              Required. The part to run: rehearsal (steps 0 to
#                            3), exception-count (12), staging-auth (4 and 5)
#                            or production (6 to 11). Any other name exits 2
#                            before anything is called. rehearsal and
#                            exception-count take --secrets-file and
#                            --secrets-check. staging-auth and production are
#                            attended only: with --secrets-file or
#                            --secrets-check they exit 2, decided from the
#                            arguments before the secrets file is opened and
#                            before any call.
#   --record FILE            Required (but with --secrets-check). key=value lines,
#                            appended to and never truncated, so every part
#                            writes the same file; each run opens with a
#                            part=<name> started=<UTC> line. FILE must lie
#                            outside the working tree; its directory must exist.
#   --from STEP              Resume at STEP, a step of the part; the default is
#                            the part's first step. Earlier values are read
#                            back from the record.
#   --rollback-to TAG        The image to roll back to in step 2, its 40-hex tag
#                            (the commit id the image was built from). Without
#                            it, the newest image in the registry whose digest
#                            differs from the running one.
#   --posthog-project ID     The staging PostHog project, read in steps 3 and
#                            12. Default 347462.
#   --client-error-wait S    How long step 3 polls PostHog. Default 600 seconds.
#   --secrets-file F         Unattended mode (below).
#   --secrets-check          With --secrets-file: load and derive, print
#                            SECRETS_FROM_FILE, SECRETS_DERIVED and
#                            SECRETS_MISSING (names only), exit 0 or 2.
#   --budget HALVES          Required for staging-auth: the halves of the
#                            shared sign-in budget step 5 checks, email, code,
#                            both, or none when 207-09 settled them.
#   --budget-codes FILE      The code half's four claimed staging test codes,
#                            one per line; mode 600 or 400, outside the working
#                            tree. Without it (or when FILE does not exist) the
#                            code half records BUDGET_CODE=not-run.
#   --downstream-root PATH   Required for production: the downstream clone's
#                            infra/envs/nuorten-2027/supabase. Its
#                            terraform.tfvars gives the production ref and
#                            project id, which are never printed or recorded.
#   --probe-checkout PATH    The upstream checkout the conformance probe runs
#                            from, at the upstream commit the downstream deploy
#                            took. Default: this checkout.
#   --production-log-group N The production frontend's log group. Default
#                            /openvaa/nuorten-2027/frontend.
#
# Unattended (--secrets-file F): the secrets come from F, NAME=value lines,
# mode 600 or 400, outside the working tree unless Git ignores it. Only these
# names are taken from it: SUPABASE_ACCESS_TOKEN, SUPABASE_DB_PASSWORD, PGHOST,
# PGPORT, PGUSER, PGDATABASE, PGPASSWORD, PGSSLMODE, PGSSLROOTCERT,
# POSTHOG_PERSONAL_API_KEY. The file is parsed, never sourced, and no value is
# printed. What it lacks is derived where that is safe: for the rehearsal only,
# the database connection (PGPASSWORD from SUPABASE_DB_PASSWORD; the session
# pooler's host from the Management API, user postgres.<ref>, port 5432,
# verify-full against the committed root); for the rehearsal and
# exception-count, POSTHOG_PERSONAL_API_KEY from the keychain item
# openvaa-staging-posthog-read (30 s bound). A name still missing stops the script before step 0 with
# SECRETS_MISSING=<names> (exit 2). AWS SSO and gh stay the workstation's own.
# Unattended, the terminal is never opened: every WRITES confirmation is
# answered y and recorded (stepN_confirmed=y unattended=yes), and any other
# question stops the session (GATE_FAIL ... reason=unattended-question).
# Attended, the same names come from the shell's environment.
#
# The rehearsal part (each step marked "Reads only" or "WRITES (after y)"; a
# WRITES step does nothing to a hosted system until the operator types y):
#   0  Preconditions. Reads only. The tools, the AWS account (aws sts),
#      terraform version, no deploy.yml run active (gh), terraform init of
#      infra/envs/staging/aws (lock file read-only) and its outputs
#      cluster_name, service_name and log_group_name read one by one; the
#      registry from registry_url, staging's ref and project id from
#      infra/envs/staging/supabase/terraform.tfvars; the database connection
#      (from the environment, or derived unattended) with `select 1`, its ref
#      equal to staging's; the settings command's read under a read-only
#      transaction, recorded as STAGING_* lines and OPEN_FOR_VOTERS (a page
#      already under maintenance stops here); SERVED_BUILD_START from
#      /api/health. Needs AWS SSO, gh and PG*.
#   1  The maintenance page. WRITES (after y): underMaintenance=true with the
#      settings command (MAINTENANCE_ON=yes); then
#      https://staging.openvaa.org/en and the Contestant App's sign-in page
#      /en/contestant/login read over HTTPS, redirects followed, for the
#      underMaintenance value the server fetched and embedded in the page.
#      Not the document title: the server renders it without the maintenance
#      suffix, which the browser adds after hydration (observed locally,
#      210-04-local-checks.md, A4_TITLE_IN_SSR=no, A4_SETTINGS_IN_SSR=yes). On
#      a project open to voters /en must carry true (MAINTENANCE_SERVED_EN); on
#      a closed one the sign-in page must not, because an anonymous visitor of
#      a closed project is not served the switch (the runbook's documented
#      limit; MAINTENANCE_ANON_CLOSED_PROJECT=not-shown). Then
#      underMaintenance=false (MAINTENANCE_OFF=yes) and both pages read again,
#      neither carrying true. /api/health answers 200 before, between and
#      after. Each page is polled every 10 s for up to 2 minutes. Needs PG*.
#   2  Rollback and restore. WRITES (after y): no deploy.yml run active; the
#      running digest R (running-image-digest.sh) and its tag; the target P,
#      the image --rollback-to names or the newest in the registry whose
#      digest differs from R; both tags and digests recorded, digest form and
#      P != R gated. A plan with P that must make exactly two changes
#      (delete-create module.frontend.aws_ecs_task_definition.app, update
#      module.frontend.aws_ecs_service.app), the apply with request-loop.sh
#      reading /api/health beside it (LOOP_ROLLBACK), the service stable,
#      /api/health serving P's tag twice 30 s apart (ROLLBACK_APPLIED=yes,
#      ROLLBACK_BUILD_SERVED, ROLLBACK_SECONDS). Then the restore: no run
#      active, a plan with R under the same gate, the apply with the loop
#      (LOOP_RESTORE), stable, /api/health serving R's tag
#      (RESTORE_BUILD_SERVED), a -detailed-exitcode plan with R exiting 0
#      (RESTORE_PLAN=No changes), RESTORE_DONE=yes. Needs AWS SSO and gh.
#   3  One client error. WRITES one record (after y): PROBE=probe-210-<12
#      letters>, a client error record with that build posted to
#      /api/client-error with Origin: https://staging.openvaa.org and no
#      Sec-GPC (CLIENT_ERROR_POST; a 403 is retried once with
#      Sec-Fetch-Site: same-origin, and the line names the header that
#      passed; any other answer stops the step). Its Logs Insights count in
#      the service's log group, polled every 30 s for up to 5 minutes
#      (CW_CLIENT_ERRORS, CW_APP; no count stops the step). Then
#      posthog-read.sh --mode exception-count, polled every 60 s for up to
#      --client-error-wait (PH_EXCEPTION_EVENTS, PH_POLLS,
#      PH_FIRST_SEEN_SECONDS), recorded and not gated; without a key,
#      PH_EXCEPTION_EVENTS=not-read reason=no-key. Needs AWS SSO; the PostHog
#      key from the environment or the keychain item.
#
# The exit trap of the rehearsal puts staging back on any exit after step 0:
#   - the maintenance page: when the record's last MAINTENANCE_ON line comes
#     after its last MAINTENANCE_OFF=yes line, underMaintenance=false with
#     the settings command and its read-back (MAINTENANCE_OFF=yes by=trap);
#   - the image: when the record shows a rollback apply started and no
#     RESTORE_DONE=yes after it, the same gated restore as step 2 (no run
#     active, a plan with the recorded R making exactly the two changes, the
#     apply, stable, /api/health serving R's tag, a clean plan). After an
#     apply that failed, or a plan that differs, it applies nothing, prints the
#     restore command and records RESTORE_PENDING=yes for the operator.
#   A trap that leaves anything for the operator exits 3.
#
# The exception-count part (unattended from the secrets file, or attended):
#  12  The rehearsal's client error in PostHog. Reads only. From the record:
#      the last PROBE line, which must be probe-210-<12 lowercase letters>
#      (else GATE_FAIL reason=record-lacks-the-rehearsal-probe), the last
#      step3_date before it, in the form YYYY-MM-DDTHH:MM:SSZ
#      (record-lacks-the-step-3-date), and the first CLIENT_ERROR_POST after it,
#      which must begin 204 (the-rehearsal-posted-no-client-error). The key from
#      the environment (the secrets file puts it there) or the keychain item
#      (no-posthog-key). The window is fixed by the record, so a repeated run
#      asks the same question: [step3_date - 60 s, step3_date + 3600 s)
#      (PH_PROBE, PH_SINCE, PH_UNTIL). One call of posthog-read.sh --mode
#      exception-count, no poll (posthog_read_exit). A count is recorded as
#      PH_EXCEPTION_EVENTS=<n> and not gated, 0 included: a 0 is checked in
#      PostHog's SQL editor before it is read as no event. Any other answer
#      records PH_EXCEPTION_EVENTS=not-read reason=<the answer's line> and stops
#      (posthog-read-failed). No database, Management API, AWS, Terraform or
#      GitHub call. Needs the PostHog key only.
#   The part writes nothing, so its exit trap does nothing.
#
# The staging-auth part (attended only; staging only):
#   4  The bank sign-in on staging. Reads only (it signs in an
#      identity-provider test identity the operator controls). The tools and
#      /api/health (STAGING_HEALTH); then the Contestant App's sign-in address
#      is printed, the operator signs in there with the identity provider's
#      test environment and answers whether the sign-in completed and landed
#      in the app (CHECK4_BANK_SIGN_IN=completed|failed). Recorded, not gated.
#   5  The shared sign-in budget for each half --budget names. WRITES (after
#      y): it changes no row, but it spends staging's sign-in budget. Per
#      half, 31 wrong-password sign-ins inside five minutes from this machine,
#      the password a random string made here and never printed:
#        email: the email sign-in form post to /contestant/login/email with
#               Origin: https://staging.openvaa.org, no redirect followed,
#               for the smoke contestant's address (SMOKE_CONTESTANT_EMAIL in
#               the shell; without it BUDGET_EMAIL=not-run
#               reason=no-smoke-contestant-email);
#        code:  the code-sign-in operation of account-access on staging's
#               project with the four codes of --budget-codes, eight, eight,
#               eight and seven attempts (without the file BUDGET_CODE=not-run
#               reason=no-codes-file).
#      Each answer is classified by its status, and for the code half by the
#      result word of its body, then dropped: no body is kept or recorded.
#      BUDGET_<HALF>_FIRST_CLIENT=<rate-limited>/<31>, the counts of each class,
#      BUDGET_<HALF>_SECONDS and BUDGET_<HALF>_IN_WINDOW (yes when the 31 took
#      at most 300 s), and BUDGET_WINDOW_END=<UTC>, five minutes after the last
#      attempt: staging may refuse sign-ins until then. Both paths answer a
#      refusal for the rate limit as they answer a wrong password (the form
#      with 400, the code sign-in with invalid-credentials), so the first
#      client's count can read 0 although the limit was reached. Then the
#      operator signs in correctly from a device on another network (the email
#      half with a staging account the operator can sign in to by email, the
#      code half with the last code of the file, which took seven attempts,
#      and its password) and answers BUDGET_<HALF>_OTHER_NETWORK=signed-in|
#      rate-limited|other (rate-limited: refused although the credentials were
#      right), and, optionally, whether staging's auth log (Supabase
#      dashboard, Logs, Auth) shows rate-limit refusals in the window
#      (BUDGET_<HALF>_AUTH_LOG_429=yes|no|not-read). The rule:
#        shared       the other network was refused for the rate limit;
#        per-client   the other network signed in, the 31 were inside the
#                     window, and the limit was seen reached (a rate-limited
#                     answer to the first client, or the auth log's yes);
#        inconclusive anything else.
#      recorded as BUDGET_<HALF>=shared|per-client|inconclusive. With --budget
#      none, BUDGET=not-run reason=settled-by-207-09, and nothing is sent.
#   The part leaves nothing to put back: its exit trap does nothing.
#
# The production part (attended only; it writes nothing). The production ref
# and project id are redacted from every line written to the record or the
# terminal; the ref is recorded as PRODUCTION_REF_SHA8, the first 8 hex digits
# of its SHA-256. Steps 7 to 11 record their findings and never stop on them;
# only step 6's safety checks stop, and they run again before the first step of
# a resumed run.
#   6  Preconditions. Reads only. The tools; the downstream root's
#      terraform.tfvars gives the ref and the project id, and the ref differs
#      from staging's project_ref (PRODUCTION_REF_SHA8); PGHOSTADDR and
#      PGSERVICE unset; the PG* connection from the operator's shell names the
#      production ref (pooler user postgres.<ref> on a session pooler host, or
#      the direct host db.<ref>.supabase.co), not staging's, not port 6543
#      (PG_REF_OK); SUPABASE_ACCESS_TOKEN and SUPABASE_PUBLISHABLE_KEY set,
#      names only, the key's prefix publishable (SUPABASE_NAMES_OK); select 1,
#      and the session's default_transaction_read_only reads on (PG_READ_ONLY);
#      AWS reachable (AWS_REACHABLE). Needs PG*, the two Supabase names, AWS.
#      What the shell lacks is asked at the terminal or derived from the access
#      token (ENV_ASKED, ENV_DERIVED, names only): the token and the database
#      password without echo, then the pooler host and the publishable key from
#      the Management API, each asked when it does not answer. When AWS is not
#      reachable and AWS_PROFILE is unset, a profile is asked and tried once.
#   7  The conformance probe. Reads only. node infra/scripts/probe-hosted.mjs
#      --root <downstream root>, run from --probe-checkout (PROBE_EXIT,
#      PROBE_UPSTREAM_COMMIT, DOWNSTREAM_COMMIT, PROBE_PASSED, and the names of
#      failed checks only, PROBE_FAILED). Its own psql runs read-only too. A
#      function or migration finding may be version skew: run it from an
#      upstream checkout at the commit the downstream deploy took.
#   8  The todo's check 1. Reads only. One POST of {} to the project's
#      identity-callback with a wrong x-identity-callback-secret, the url and
#      header given to curl on standard input (CHECK1_STATUS, CHECK1_RESULT;
#      401 refused expected, 500 configuration means the secret is unset).
#   9  The deployment settings. Reads only. check-deployment-settings.sql
#      (SETTINGS_CHECK_EXIT, ACCESS_CALLER_MAX, and SETTINGS_CHECK_FINDING on
#      a finding).
#  10  The carried reads. Reads only. DEFAULT_LOCALE (projects.default_locale),
#      APP_NAME_OVERRIDE=present|absent (customization #>
#      array['translationOverrides','dynamic.appName'] of the project's
#      settings), and BASE_LOCALE_LINES_30D, the Logs Insights count of the
#      boot-log line "but this build's base locale is" over 30 days in
#      --production-log-group, or LOG_READ=not-found when the group does not
#      exist. The query id is never recorded.
#  11  The launch state. Reads only. The settings command's read form
#      (LAUNCH_CONTESTANT_APP, LAUNCH_CONTESTANT_EDITING,
#      LAUNCH_UNDER_MAINTENANCE, LAUNCH_CANDIDATE_REGISTRATION_MODES,
#      LAUNCH_OPEN_FOR_VOTERS); then the part's last line before its done
#      line, PRODUCTION_WRITES=none.
#   The part writes nothing, so its exit trap does nothing.
#
# The record: a failed gate prints GATE_FAIL step=N reason=... and exits 3;
# resume with --from N, which appends to the same record and reads earlier
# values back from it. Step 2 refuses to start while the record shows a
# rollback that was not restored (its exit trap then tries the gated restore);
# after RESTORE_PENDING=yes, restore by hand with the printed command, then
# append the line RESTORE_DONE=yes by=operator to the record. Every exit
# status is read on the line after its command. No secret is written to the
# record or printed, and none is put on a command line: the Management API
# token reaches curl as a header on standard input, every other secret reaches
# its tool through the environment.
#
# Exit: 0 when the part's steps ran to the end; 2 on a usage error or a refused
# argument; 3 on a gate, a declined write or anything the trap left pending.
#
# SITTING_TTY, SITTING_ROOT, SITTING_SCRIPTS and SITTING_NO_WAIT replace the
# terminal, the repository root, infra/scripts and the waits for the self-test
# (210-session-selftest.sh); an operator sets none of them.
#
# The helper block below is copied from phase 207's
# 207-session-1.sh (secrets file, record, gates, reads, the digest plan gate),
# not shared with it, so that script stays as its own sitting tested it.

set -u
umask 077

STAGING=https://staging.openvaa.org
AWS_ACCOUNT=471112560111
export AWS_REGION=${AWS_REGION:-eu-north-1}
POSTHOG_ITEM=openvaa-staging-posthog-read
SIGN_IN_PATH=/en/contestant/login
EXPECTED_CHANGES="delete-create module.frontend.aws_ecs_task_definition.app
update module.frontend.aws_ecs_service.app"

usage() {
  echo "usage: bash $0 --part rehearsal --record FILE [--from STEP] [--rollback-to TAG]" >&2
  echo "         [--posthog-project ID] [--client-error-wait SECONDS] [--secrets-file F]" >&2
  echo "       bash $0 --part rehearsal --secrets-check --secrets-file F" >&2
  echo "       bash $0 --part exception-count --record FILE [--posthog-project ID] [--secrets-file F]" >&2
  echo "       bash $0 --part exception-count --secrets-check --secrets-file F" >&2
  echo "       bash $0 --part staging-auth --record FILE --budget email|code|both|none" >&2
  echo "         [--budget-codes FILE] [--from STEP]" >&2
  echo "       bash $0 --part production --record FILE --downstream-root PATH" >&2
  echo "         [--probe-checkout PATH] [--production-log-group NAME] [--from STEP]" >&2
  exit 2
}
refuse() { echo "REFUSED: $*" >&2; exit 2; }

PART=
RECORD=
FROM=
SECRETS_FILE=
SECRETS_CHECK=no
ROLLBACK_TO=
PH_PROJECT=347462
CLIENT_ERROR_WAIT=600
BUDGET=
BUDGET_CODES=
DOWNSTREAM_ROOT=
PROBE_CHECKOUT=
PROD_LOG_GROUP=/openvaa/nuorten-2027/frontend

while [ $# -gt 0 ]; do
  case $1 in
    --part) [ $# -ge 2 ] || usage; PART=$2; shift 2 ;;
    --record) [ $# -ge 2 ] || usage; RECORD=$2; shift 2 ;;
    --from) [ $# -ge 2 ] || usage; FROM=$2; shift 2 ;;
    --secrets-file) [ $# -ge 2 ] || usage; SECRETS_FILE=$2; shift 2 ;;
    --secrets-check) SECRETS_CHECK=yes; shift ;;
    --rollback-to) [ $# -ge 2 ] || usage; ROLLBACK_TO=$2; shift 2 ;;
    --posthog-project) [ $# -ge 2 ] || usage; PH_PROJECT=$2; shift 2 ;;
    --client-error-wait) [ $# -ge 2 ] || usage; CLIENT_ERROR_WAIT=$2; shift 2 ;;
    --budget) [ $# -ge 2 ] || usage; BUDGET=$2; shift 2 ;;
    --budget-codes) [ $# -ge 2 ] || usage; BUDGET_CODES=$2; shift 2 ;;
    --downstream-root) [ $# -ge 2 ] || usage; DOWNSTREAM_ROOT=$2; shift 2 ;;
    --probe-checkout) [ $# -ge 2 ] || usage; PROBE_CHECKOUT=$2; shift 2 ;;
    --production-log-group) [ $# -ge 2 ] || usage; PROD_LOG_GROUP=$2; shift 2 ;;
    *) usage ;;
  esac
done

# ---- arguments ----------------------------------------------------------------

# The steps of each part, in order. One case: a later part is added beside the rehearsal.
part_steps() {
  case $1 in
    rehearsal) echo "0 1 2 3" ;;
    exception-count) echo "12" ;;
    staging-auth) echo "4 5" ;;
    production) echo "6 7 8 9 10 11" ;;
    *) return 1 ;;
  esac
}

[ -n "$PART" ] || refuse "--part NAME is required"
PART_STEPS=$(part_steps "$PART") || refuse "unknown part: $(printf '%s' "$PART" | tr -cd 'A-Za-z0-9_-' | cut -c1-40)"
# The attended parts take no secrets file: decided here, from the arguments
# alone, before the file is opened and before anything is called.
case $PART in
  staging-auth | production)
    if [ -n "$SECRETS_FILE" ] || [ "$SECRETS_CHECK" = yes ]; then
      refuse "the part $PART is attended only: it takes no --secrets-file or --secrets-check, and the file was not opened"
    fi ;;
esac
# The prefix of the part's function names (<prefix>_step<N>, exit_trap_<prefix>).
PFX=$(printf '%s' "$PART" | tr '-' '_')
FIRST_STEP=${PART_STEPS%% *}
LAST_STEP=${PART_STEPS##* }
[ -n "$FROM" ] || FROM=$FIRST_STEP
case $FROM in *[!0-9]*) refuse "--from must be a step number" ;; esac
case " $PART_STEPS " in
  *" $FROM "*) ;;
  *) refuse "step $FROM is not a step of the part $PART ($PART_STEPS)" ;;
esac
if [ "$PART" = production ]; then
  [ -n "$DOWNSTREAM_ROOT" ] \
    || refuse "--downstream-root PATH is required for the part production: the downstream clone's infra/envs/nuorten-2027/supabase"
  printf '%s' "$PROD_LOG_GROUP" | grep -Eq '^/[A-Za-z0-9/_.-]+$' \
    || refuse "--production-log-group must be a log group name beginning with /"
  # Every psql call of this part, the probe's own included, runs in a read-only
  # transaction, and no settings value is ever set.
  export PGOPTIONS='-c default_transaction_read_only=on'
  unset CONTESTANT_ACCESS_SET
fi
if [ "$PART" = staging-auth ]; then
  case $BUDGET in
    email | code | both | none) ;;
    '') refuse "--budget email|code|both|none is required for the part staging-auth" ;;
    *) refuse "--budget must be email, code, both or none" ;;
  esac
fi
if [ "$SECRETS_CHECK" = yes ]; then
  [ -n "$SECRETS_FILE" ] || refuse "--secrets-check needs --secrets-file F"
else
  [ -n "$RECORD" ] || refuse "--record FILE is required"
fi
if [ -n "$ROLLBACK_TO" ]; then
  echo "$ROLLBACK_TO" | grep -Eq '^[0-9a-f]{40}$' || refuse "--rollback-to must be a full 40-hex image tag"
fi
case $PH_PROJECT in '' | *[!0-9]*) refuse "--posthog-project must be a number" ;; esac
case $CLIENT_ERROR_WAIT in '' | *[!0-9]*) refuse "--client-error-wait must be a whole number of seconds" ;; esac
[ "$CLIENT_ERROR_WAIT" -ge 60 ] || refuse "--client-error-wait must be at least 60"

if [ -n "${SITTING_ROOT:-}" ]; then
  REPO=$SITTING_ROOT
else
  REPO=$(cd "$(dirname "$0")" && git rev-parse --show-toplevel 2> /dev/null) \
    || refuse "run this file from a clone of the repository"
fi
REPO=$(cd "$REPO" && pwd -P) || refuse "no repository root"
SCRIPTS=${SITTING_SCRIPTS:-$REPO/infra/scripts}
AWS_ROOT=$REPO/infra/envs/staging/aws
SB_TFVARS=$REPO/infra/envs/staging/supabase/terraform.tfvars
tfvar() { sed -n "s/^$1 *= *\"*\([^\"]*\)\"*.*/\1/p" "$2" 2> /dev/null | head -n 1 | tr -d ' '; }
REF=$(tfvar project_ref "$SB_TFVARS")
[ -n "$REF" ] || refuse "no project_ref in infra/envs/staging/supabase/terraform.tfvars"

# The production ref and project id, from the downstream root; read here so
# that every line written from now on is redacted of them.
PROD_REF=
PROD_PROJECT_ID=
if [ "$PART" = production ]; then
  DOWNSTREAM_ROOT=$(cd "$DOWNSTREAM_ROOT" 2> /dev/null && pwd -P) || refuse "the downstream root does not exist"
  [ -f "$DOWNSTREAM_ROOT/terraform.tfvars" ] || refuse "the downstream root holds no terraform.tfvars"
  PROBE_CHECKOUT=$(cd "${PROBE_CHECKOUT:-$REPO}" 2> /dev/null && pwd -P) || refuse "the probe checkout does not exist"
  PROD_REF=$(tfvar project_ref "$DOWNSTREAM_ROOT/terraform.tfvars")
  PROD_PROJECT_ID=$(tfvar public_project_id "$DOWNSTREAM_ROOT/terraform.tfvars")
fi
# Every occurrence of the production ref and project id, as fixed strings.
redact() {
  awk -v a="$PROD_REF" -v b="$PROD_PROJECT_ID" '
    function r(s, t, w,   i, o) {
      if (t == "") return s
      o = ""
      while ((i = index(s, t)) > 0) { o = o substr(s, 1, i - 1) w; s = substr(s, i + length(t)) }
      return o s
    }
    { print r(r($0, a, "<production-ref>"), b, "<production-project>") }'
}

if [ -n "$RECORD" ]; then
  REC_DIR=$(cd "$(dirname "$RECORD")" 2> /dev/null && pwd -P) || refuse "the record's directory does not exist"
  RECORD=$REC_DIR/$(basename "$RECORD")
  case "$RECORD/" in
    "$REPO"/*) refuse "the record file must lie outside the working tree ($REPO)" ;;
  esac
fi

SCRATCH=$(mktemp -d "${TMPDIR:-/tmp}/210-session.XXXXXX") || refuse "no scratch directory"
TRAP_ARMED=no
LOOP_PID=
cleanup() {
  [ -n "$LOOP_PID" ] && kill "$LOOP_PID" 2> /dev/null
  rm -rf "$SCRATCH"
}
on_exit() {
  local st=$?
  trap - EXIT INT TERM HUP
  if [ "$TRAP_ARMED" = yes ]; then
    TRAP_ARMED=no
    exit_trap_"$PFX"
    [ $? = 0 ] || st=3
  fi
  cleanup
  exit "$st"
}
trap on_exit EXIT
trap 'exit 130' INT TERM HUP

# ---- unattended: the secrets file ---------------------------------------------

SECRET_NAMES="SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD PGHOST PGPORT PGUSER PGDATABASE PGPASSWORD
  PGSSLMODE PGSSLROOTCERT POSTHOG_PERSONAL_API_KEY"
SECRET_NAMES=$(echo $SECRET_NAMES)
UNATTENDED=no
SECRETS_FROM_FILE=0
SECRETS_DERIVED=
PG_ROOT_CA=$REPO/infra/certs/supabase-root-2021-ca.crt

mode_of() { stat -c %a "$1" 2> /dev/null || stat -f %Lp "$1" 2> /dev/null; }
derived() { SECRETS_DERIVED="${SECRETS_DERIVED:+$SECRETS_DERIVED,}$1"; }
is_set() { eval "[ -n \"\${$1:-}\" ]"; }
# Runs a command for at most $1 seconds (perl's alarm); fails when perl is absent.
bounded() {
  local s=$1
  shift
  command -v perl > /dev/null 2>&1 || return 1
  perl -e 'alarm shift; exec @ARGV or exit 127' "$s" "$@"
}

# The allowed NAME=value lines of the secrets file, exported; never sourced.
load_secrets() {
  local line name value
  while IFS= read -r line || [ -n "$line" ]; do
    line=${line%$'\r'}
    case $line in '' | '#'*) continue ;; esac
    line=${line#export }
    name=${line%%=*}
    [ "$name" != "$line" ] || continue
    case " $SECRET_NAMES " in *" $name "*) ;; *) continue ;; esac
    value=${line#*=}
    [ -n "$value" ] || continue
    export "$name=$value"
    SECRETS_FROM_FILE=$((SECRETS_FROM_FILE + 1))
  done < "$SECRETS_FILE"
  value=
}

# The PostHog key from the keychain, within 30 s; nothing when the item is absent.
posthog_key_from_keychain() {
  local v
  is_set POSTHOG_PERSONAL_API_KEY && return 0
  v=$(bounded 30 security find-generic-password -s "$POSTHOG_ITEM" -w 2> /dev/null)
  if [ -n "$v" ]; then
    export POSTHOG_PERSONAL_API_KEY="$v"
    v=
    return 0
  fi
  return 1
}

# What the file lacks and can be derived safely; names only are recorded.
derive_secrets() {
  if [ "$PART" = rehearsal ]; then
    derive_database
  fi
  case $PART in
    rehearsal | exception-count)
      if ! is_set POSTHOG_PERSONAL_API_KEY; then
        posthog_key_from_keychain && derived POSTHOG_PERSONAL_API_KEY
      fi ;;
  esac
}

# The staging database connection: the password from SUPABASE_DB_PASSWORD, the
# session pooler from the Management API, and the PG* defaults.
derive_database() {
  local host
  if ! is_set PGPASSWORD && is_set SUPABASE_DB_PASSWORD; then
    export PGPASSWORD="$SUPABASE_DB_PASSWORD"
    derived PGPASSWORD
  fi
  if ! is_set PGHOST && is_set SUPABASE_ACCESS_TOKEN; then
    printf 'Authorization: Bearer %s\n' "$SUPABASE_ACCESS_TOKEN" \
      | curl -sS -m 30 -o "$SCRATCH/pooler-pre.json" -H @- \
        "https://api.supabase.com/v1/projects/$REF/config/database/pooler" 2> /dev/null
    host=$(jq -r '[.[]? | select(.database_type == "PRIMARY")][0].db_host // empty' \
      "$SCRATCH/pooler-pre.json" 2> /dev/null)
    rm -f "$SCRATCH/pooler-pre.json"
    if printf '%s' "$host" | grep -Eq '^[a-z0-9-]+[.]pooler[.]supabase[.]com$'; then
      unset PGHOSTADDR PGSERVICE
      export PGHOST="$host"
      derived PGHOST
      if ! is_set PGUSER; then
        export PGUSER="postgres.$REF"
        derived PGUSER
      fi
    fi
  fi
  if is_set PGHOST; then
    is_set PGPORT || { export PGPORT=5432; derived PGPORT; }
    is_set PGDATABASE || { export PGDATABASE=postgres; derived PGDATABASE; }
    if ! is_set PGSSLMODE && [ -f "$PG_ROOT_CA" ]; then
      export PGSSLMODE=verify-full PGSSLROOTCERT="$PG_ROOT_CA"
      derived PGSSLMODE
    fi
    export PGCONNECT_TIMEOUT=${PGCONNECT_TIMEOUT:-10}
  fi
}

# The names the part's steps from --from on read. For the rehearsal
# POSTHOG_PERSONAL_API_KEY is optional: without it step 3 records
# PH_EXCEPTION_EVENTS=not-read. The exception-count part reads nothing else.
required_secrets() {
  local n=
  case $PART in
    rehearsal) n="PGHOST PGUSER PGPASSWORD" ;;
    exception-count) n="POSTHOG_PERSONAL_API_KEY" ;;
  esac
  echo $n
}

# The code half's codes file: mode 600 or 400, outside the working tree, four
# codes. It is read here only to count its lines; no code is printed.
if [ "$PART" = staging-auth ] && [ -n "$BUDGET_CODES" ]; then
  if [ -e "$BUDGET_CODES" ]; then
    [ -f "$BUDGET_CODES" ] && [ -r "$BUDGET_CODES" ] || refuse "cannot read the codes file"
    case $(mode_of "$BUDGET_CODES") in
      600 | 400) ;;
      *) refuse "the codes file must be mode 600 or 400, readable by its owner only" ;;
    esac
    BC_DIR=$(cd "$(dirname "$BUDGET_CODES")" && pwd -P) || refuse "no directory for the codes file"
    BUDGET_CODES=$BC_DIR/$(basename "$BUDGET_CODES")
    case "$BC_DIR/" in
      "$REPO"/*) refuse "the codes file must lie outside the working tree ($REPO)" ;;
    esac
    [ "$(tr -d ' \r\t' < "$BUDGET_CODES" | grep -c .)" = 4 ] \
      || refuse "the codes file must hold four codes, one per line"
  else
    BUDGET_CODES=
  fi
fi

if [ -n "$SECRETS_FILE" ]; then
  UNATTENDED=yes
  [ -f "$SECRETS_FILE" ] && [ -r "$SECRETS_FILE" ] || refuse "cannot read the secrets file"
  case $(mode_of "$SECRETS_FILE") in
    600 | 400) ;;
    *) refuse "the secrets file must be mode 600 or 400, readable by its owner only" ;;
  esac
  SF_DIR=$(cd "$(dirname "$SECRETS_FILE")" && pwd -P) || refuse "no directory for the secrets file"
  case "$SF_DIR/" in
    "$REPO"/*)
      git -C "$REPO" check-ignore -q "$SF_DIR/$(basename "$SECRETS_FILE")" 2> /dev/null \
        || refuse "the secrets file is inside the working tree and not ignored by Git" ;;
  esac
  load_secrets
  derive_secrets
  MISSING=
  for name in $(required_secrets); do
    is_set "$name" || MISSING="${MISSING:+$MISSING,}$name"
  done
  if [ "$SECRETS_CHECK" = yes ]; then
    echo "SECRETS_FROM_FILE=$SECRETS_FROM_FILE"
    echo "SECRETS_DERIVED=${SECRETS_DERIVED:-none}"
    echo "SECRETS_MISSING=${MISSING:-none}"
    [ -z "$MISSING" ] && exit 0
    exit 2
  fi
  if [ -n "$MISSING" ]; then
    echo "SECRETS_MISSING=$MISSING" >&2
    refuse "the secrets file and the derivations give no value for: $MISSING"
  fi
fi

if [ "$FROM" = "$FIRST_STEP" ]; then
  [ ! -e "$RECORD" ] || [ -f "$RECORD" ] || refuse "the record path exists and is not a file"
  touch "$RECORD" 2> /dev/null || refuse "cannot write the record file"
else
  [ -f "$RECORD" ] || refuse "--from needs the record file of the stopped session"
fi

# Unattended, the terminal is never opened: no answer is ever read.
if [ "$UNATTENDED" = yes ]; then
  exec 9< /dev/null
else
  TTY=${SITTING_TTY:-/dev/tty}
  exec 9< "$TTY" || refuse "no terminal to ask the operator on"
fi

# ---- helpers ------------------------------------------------------------------

now() { date -u +%Y-%m-%dT%H:%M:%SZ; }
emit() {
  local line=$1
  if [ -n "$PROD_REF$PROD_PROJECT_ID" ]; then line=$(printf '%s\n' "$1" | redact); fi
  echo "$line"
  echo "$line" >> "$RECORD"
}
# The mode line; unattended, how many names came from the file and which were derived.
emit_mode() {
  if [ "$UNATTENDED" = yes ]; then
    emit "UNATTENDED=yes secrets_from_file=$SECRETS_FROM_FILE secrets_derived=${SECRETS_DERIVED:-none}"
  else
    emit "UNATTENDED=no"
  fi
}
gate() {
  emit "GATE_FAIL step=$1 reason=$2"
  echo "The session stopped at step $1. Fix the cause, then resume with --part $PART --from $1." >&2
  exit 3
}
# The last value of KEY in the record.
recall() { sed -n "s/^$1=//p" "$RECORD" | tail -n 1; }
# The number of the record's last line that begins with PREFIX, or 0.
last_line() {
  awk -v p="$1" 'substr($0, 1, length(p)) == p { n = NR } END { print n + 0 }' "$RECORD"
}
nap() { [ -n "${SITTING_NO_WAIT:-}" ] || sleep "$1"; }
CUR_STEP=$FROM
# Unattended, a question stops the session: nothing is read and nothing guessed.
ask() {
  printf '%s ' "$1"
  ANSWER=
  if [ "$UNATTENDED" = yes ]; then
    echo
    emit "UNATTENDED_QUESTION=$(printf '%s' "$1" | tr -cd 'A-Za-z0-9 ._,()/-' | cut -c1-120)"
    gate "$CUR_STEP" unattended-question
  fi
  [ "${ASK_SILENT:-no}" = yes ] && stty -echo < "${TTY:-/dev/tty}" 2> /dev/null
  read -r ANSWER <&9 || ANSWER=
  echo
}
# A secret asked at the terminal is not echoed; only its name is ever recorded.
ask_secret() {
  ASK_SILENT=yes ask "$1"
  stty echo < "${TTY:-/dev/tty}" 2> /dev/null
}
confirm() {
  local step=$1
  shift
  echo
  printf '  %s\n' "$@"
  if [ "$UNATTENDED" = yes ]; then
    echo "Step $step: y (unattended)"
    emit "step${step}_confirmed=y unattended=yes"
    return 0
  fi
  ask "Type y to make this write, anything else to stop:"
  [ "$ANSWER" = y ] || gate "$step" operator-declined
  emit "step${step}_confirmed=y"
}
need_env() {
  local step=$1 name
  shift
  for name in "$@"; do
    eval "[ -n \"\${$name:-}\" ]" || gate "$step" "missing-env-$name"
  done
}
iso() { date -u -r "$1" +%Y-%m-%dT%H:%M:%SZ 2> /dev/null || date -u -d "@$1" +%Y-%m-%dT%H:%M:%SZ; }
# The inverse of iso: seconds since the epoch of a YYYY-MM-DDTHH:MM:SSZ time.
epoch_of() {
  TZ=UTC date -j -f %Y-%m-%dT%H:%M:%SZ "$1" +%s 2> /dev/null || TZ=UTC date -d "$1" +%s 2> /dev/null
}
health_build() {
  curl -sS -m 20 -o "$SCRATCH/health.json" "$STAGING/api/health" 2> /dev/null || return 1
  jq -r '.build // empty' "$SCRATCH/health.json" 2> /dev/null
}
health_code() {
  curl -sS -m 20 -o /dev/null -w '%{http_code}' "$STAGING/api/health" 2> /dev/null
}
sql() { psql -X -w -A -t -q -v ON_ERROR_STOP=1 -c "$1" 2> "$SCRATCH/psql.err"; }
# The planned changes of a saved plan, one "<actions> <address>" line each, no values.
plan_changes() {
  terraform -chdir="$AWS_ROOT" show -json "$1" > "$SCRATCH/plan.json" 2> /dev/null || return 1
  jq -r '.resource_changes[] | select(.change.actions != ["no-op"] and .change.actions != ["read"])
    | "\(.change.actions | join("-")) \(.address)"' "$SCRATCH/plan.json" | sort
}
# Logs Insights: the result rows of QUERY over [FROM, TO] as "count|value" lines,
# the value being the field m or, grouped by it, attributes.app.
logs_query() {
  local qid status i=0
  qid=$(aws logs start-query --log-group-name "$LOG_GROUP" --start-time "$1" --end-time "$2" \
    --query-string "$3" --query queryId --output text 2> /dev/null) || return 1
  while :; do
    i=$((i + 1))
    aws logs get-query-results --query-id "$qid" --output json > "$SCRATCH/q.json" 2> /dev/null || return 1
    status=$(jq -r '.status' "$SCRATCH/q.json")
    [ "$status" = Complete ] && break
    [ "$i" -lt 60 ] || return 1
    nap 2
  done
  jq -r '.results[] | (map({(.field): .value}) | add) | "\(.n // 0)|\(.m // .["attributes.app"] // "-")"' "$SCRATCH/q.json" \
    | tr -d '\r' | cut -c1-200
}

# ---- helpers of the rehearsal ---------------------------------------------------

# The settings command on staging's project. $1 is the output file; a set is
# given as CONTESTANT_ACCESS_SET in the caller's environment.
settings_cmd() {
  PUBLIC_PROJECT_ID="$STAGING_PROJECT_ID" psql -X -w -f "$SCRIPTS/contestant-access.sql" > "$1" 2> "$SCRATCH/settings.err"
}
# The value of one output line of the settings command, without its source.
settings_value() { sed -n "s/^$1=\([^ ]*\).*/\1/p" "$2" | tail -n 1; }
# The underMaintenance value a page's server-rendered HTML carries, after its
# redirects: true or false from the settings the server fetched for the page
# and embedded in it (escaped JSON), absent when the page carries none (a
# closed project answers an anonymous visitor without it), unreadable when the
# page could not be read. The document title is not used: the server renders
# it without the maintenance suffix, which the browser adds after hydration.
page_maintenance() {
  local v
  curl -sS -L --max-redirs 5 -m 30 -o "$SCRATCH/page.html" "$STAGING$1" 2> /dev/null || { echo unreadable; return; }
  v=$(grep -oE 'underMaintenance\\*"[[:space:]]*:[[:space:]]*(true|false)' "$SCRATCH/page.html" \
    | sed -n 's/.*:[[:space:]]*//p' | sort -u | tr '\n' ' ')
  case $v in
    'true ') echo true ;;
    'false ') echo false ;;
    '') echo absent ;;
    *) echo mixed ;;
  esac
}
# Polls page_maintenance of $1 every 10 s for up to 2 minutes until it is $2
# (true), or until it is anything but true ($2=not-true); prints the last value.
maintenance_state() {
  local path=$1 want=$2 i=0 state
  while :; do
    i=$((i + 1))
    state=$(page_maintenance "$path")
    if [ "$want" = true ] && [ "$state" = true ]; then break; fi
    if [ "$want" = not-true ] && { [ "$state" = false ] || [ "$state" = absent ]; }; then break; fi
    [ "$i" -lt 13 ] || break
    nap 10
  done
  echo "$state"
}
health_200() {
  local c
  c=$(health_code)
  emit "health_$2=$c"
  [ "$c" = 200 ] || gate "$1" "health-not-200-$2"
}
# Gate: no deploy.yml run in progress or queued. Returns 1 when one is or gh fails.
no_run_active() {
  gh run list --workflow deploy.yml --limit 20 --json status \
    --jq '[.[] | select(.status != "completed")] | length' > "$SCRATCH/active" 2> /dev/null
  local rc=$?
  emit "gh_run_list_exit=$rc"
  [ "$rc" = 0 ] || return 1
  [ "$(tr -d '[:space:]' < "$SCRATCH/active")" = 0 ]
}
# The request loop against /api/health, started beside an apply.
loop_start() {
  [ -n "$LOOP_PID" ] && kill "$LOOP_PID" 2> /dev/null
  rm -f "$SCRATCH/loop-stop"
  "$SCRIPTS/request-loop.sh" --url "$STAGING/api/health" --out "$SCRATCH/loop-$1.csv" \
    --until "$SCRATCH/loop-stop" --interval 1 > "$SCRATCH/loop-$1.out" 2> /dev/null &
  LOOP_PID=$!
}
# The loop refuses a stop file that exists at its start, so the stop file is
# made only once the loop has emptied its output file (at most 10 s).
loop_stop() {
  local rc i=0
  while [ ! -e "$SCRATCH/loop-$1.csv" ] && [ "$i" -lt 100 ] && kill -0 "$LOOP_PID" 2> /dev/null; do
    sleep 0.1
    i=$((i + 1))
  done
  touch "$SCRATCH/loop-stop"
  wait "$LOOP_PID" 2> /dev/null
  rc=$?
  LOOP_PID=
  emit "loop_$1_exit=$rc"
  emit "$2=$(grep -m1 '^requests=' "$SCRATCH/loop-$1.out" 2> /dev/null)"
}
# Polls /api/health until it serves $1, every 15 s for up to 5 minutes.
await_build() {
  local want=$1 i=0 b
  while :; do
    i=$((i + 1))
    b=$(health_build)
    [ "$b" = "$want" ] && { echo "$b"; return 0; }
    [ "$i" -lt 20 ] || { echo "$b"; return 1; }
    nap 15
  done
}
restore_command() {
  echo "terraform -chdir=infra/envs/staging/aws plan -input=false -var image_digest=$1 -out=tfplan" \
    "&& terraform -chdir=infra/envs/staging/aws apply tfplan"
}

# The gated restore of the running digest. $1 is the step (2) or "trap".
# Returns 0 when RESTORE_DONE=yes is recorded, 1 when it applied nothing and
# the restore is the operator's (RESTORE_PENDING=yes), 2 when its apply failed.
restore_digest() {
  local who=$1 digest tag rc b
  digest=$(recall RUNNING_DIGEST)
  tag=$(recall RUNNING_TAG)
  if ! echo "$digest" | grep -Eq '^sha256:[0-9a-f]{64}$'; then
    emit "restore_refused=no-running-digest-recorded by=$who"
    return 1
  fi
  if ! no_run_active; then
    emit "restore_refused=deploy-run-active-or-unreadable by=$who"
    return 1
  fi
  terraform -chdir="$AWS_ROOT" plan -input=false -no-color -detailed-exitcode -var "image_digest=$digest" \
    -out="$SCRATCH/tfplan-restore" > "$SCRATCH/plan-restore.log" 2>&1
  rc=$?
  emit "restore_plan_exit=$rc by=$who"
  if [ "$rc" = 0 ]; then
    emit "RESTORE_ALREADY=yes"
  else
    if [ "$rc" != 2 ]; then
      emit "restore_refused=plan-failed by=$who"
      return 1
    fi
    if ! plan_changes "$SCRATCH/tfplan-restore" > "$SCRATCH/changes-restore"; then
      emit "restore_refused=plan-show-failed by=$who"
      return 1
    fi
    while IFS= read -r line; do emit "restore_change=$line"; done < "$SCRATCH/changes-restore"
    printf '%s\n' "$EXPECTED_CHANGES" > "$SCRATCH/expected"
    if ! cmp -s "$SCRATCH/changes-restore" "$SCRATCH/expected"; then
      emit "RESTORE_PLAN_DIFFERS=yes by=$who"
      return 1
    fi
    [ "$who" = trap ] || confirm "$who" "Step $who WRITES: applies the plan above, which puts the running image" \
      "$tag ($digest) back."
    emit "RESTORE_APPLY_STARTED=yes by=$who"
    loop_start restore
    terraform -chdir="$AWS_ROOT" apply -input=false -no-color "$SCRATCH/tfplan-restore" > "$SCRATCH/apply-restore.log" 2>&1
    rc=$?
    rm -f "$SCRATCH/tfplan-restore"
    emit "RESTORE_APPLY_EXIT=$rc"
    if [ "$rc" != 0 ]; then
      loop_stop restore LOOP_RESTORE
      return 2
    fi
    aws ecs wait services-stable --cluster "$CLUSTER" --services "$SERVICE" > /dev/null 2>&1
    rc=$?
    emit "restore_stable_exit=$rc"
    b=$(await_build "$tag")
    rc=$?
    loop_stop restore LOOP_RESTORE
    emit "RESTORE_BUILD_SERVED=$b"
    if [ "$rc" != 0 ]; then
      emit "restore_refused=running-build-not-served by=$who"
      return 1
    fi
  fi
  terraform -chdir="$AWS_ROOT" plan -input=false -no-color -detailed-exitcode -var "image_digest=$digest" \
    > "$SCRATCH/plan-restore-check.log" 2>&1
  rc=$?
  emit "restore_check_plan_exit=$rc"
  if [ "$rc" != 0 ]; then
    emit "restore_refused=check-plan-not-clean by=$who"
    return 1
  fi
  emit "RESTORE_PLAN=No changes"
  emit "RESTORE_DONE=yes by=$who"
  return 0
}

# Whether the record shows a rollback apply started and no restore done after it.
rollback_open() {
  local started done
  started=$(last_line "ROLLBACK_APPLY_STARTED=yes")
  done=$(last_line "RESTORE_DONE=yes")
  [ "$started" -gt 0 ] && [ "$started" -gt "$done" ]
}
maintenance_open() {
  local on off
  on=$(last_line "MAINTENANCE_ON=")
  off=$(last_line "MAINTENANCE_OFF=yes")
  [ "$on" -gt 0 ] && [ "$on" -gt "$off" ]
}

# The exit trap of the rehearsal. Returns 0 when nothing is left for the operator.
exit_trap_rehearsal() {
  local left=no rc started a_rollback a_restore differs
  [ -n "$RECORD" ] && [ -f "$RECORD" ] || return 0
  [ -n "${STAGING_PROJECT_ID:-}" ] || STAGING_PROJECT_ID=$(recall STAGING_PROJECT_ID)
  if maintenance_open; then
    emit "TRAP_MAINTENANCE=restoring"
    if [ -n "$STAGING_PROJECT_ID" ]; then
      CONTESTANT_ACCESS_SET=underMaintenance=false settings_cmd "$SCRATCH/trap-off.out"
      rc=$?
    else
      rc=99
    fi
    emit "trap_maintenance_off_exit=$rc"
    if [ "$rc" = 0 ] && [ "$(settings_value after_under_maintenance "$SCRATCH/trap-off.out")" = false ]; then
      emit "MAINTENANCE_OFF=yes by=trap"
    else
      emit "MAINTENANCE_RESTORE_PENDING=yes"
      echo "Switch the maintenance page off by hand:" >&2
      echo "  PUBLIC_PROJECT_ID=<staging project> CONTESTANT_ACCESS_SET=underMaintenance=false psql -X -f infra/scripts/contestant-access.sql" >&2
      left=yes
    fi
  fi
  if rollback_open; then
    started=$(last_line "ROLLBACK_APPLY_STARTED=yes")
    a_rollback=$(awk -v s="$started" 'NR > s && /^ROLLBACK_APPLY_EXIT=/ { sub(/^ROLLBACK_APPLY_EXIT=/, ""); v = $0 } END { print v }' "$RECORD")
    a_restore=$(awk -v s="$started" 'NR > s && /^RESTORE_APPLY_EXIT=/ { sub(/^RESTORE_APPLY_EXIT=/, ""); v = $0 } END { print v }' "$RECORD")
    differs=$(awk -v s="$started" 'NR > s && /^RESTORE_PLAN_DIFFERS=yes/ { v = "yes" } END { print v }' "$RECORD")
    if [ "$a_rollback" != 0 ] || { [ -n "$a_restore" ] && [ "$a_restore" != 0 ]; } || [ "$differs" = yes ]; then
      emit "TRAP_DIGEST=applies-nothing rollback_apply_exit=${a_rollback:-none} restore_apply_exit=${a_restore:-none} restore_plan_differs=${differs:-no}"
      rc=1
    else
      emit "TRAP_DIGEST=restoring"
      [ -n "${CLUSTER:-}" ] || CLUSTER=$(recall CLUSTER)
      [ -n "${SERVICE:-}" ] || SERVICE=$(recall SERVICE)
      restore_digest trap
      rc=$?
    fi
    if [ "$rc" != 0 ]; then
      emit "RESTORE_PENDING=yes"
      echo "The running image was not restored. Check the service, then restore it by hand:" >&2
      echo "  $(restore_command "$(recall RUNNING_DIGEST)")" >&2
      echo "and append the line RESTORE_DONE=yes by=operator to the record." >&2
      left=yes
    fi
  fi
  [ "$left" = no ]
}

# ---- the run's start ------------------------------------------------------------

emit "part=$PART started=$(now)"
[ "$FROM" = "$FIRST_STEP" ] || emit "resumed_from=$FROM"
emit_mode
TRAP_ARMED=yes

# ---- rehearsal step 0: preconditions (reads only) ---------------------------------

rehearsal_recall() {
  CLUSTER=$(recall CLUSTER)
  SERVICE=$(recall SERVICE)
  LOG_GROUP=$(recall LOG_GROUP)
  REPOSITORY=$(recall REPOSITORY)
  STAGING_PROJECT_ID=$(recall STAGING_PROJECT_ID)
  OPEN_FOR_VOTERS=$(recall OPEN_FOR_VOTERS)
  [ -n "$CLUSTER" ] && [ -n "$SERVICE" ] && [ -n "$LOG_GROUP" ] && [ -n "$REPOSITORY" ] \
    && [ -n "$STAGING_PROJECT_ID" ] && [ -n "$OPEN_FOR_VOTERS" ] \
    || gate "$FROM" record-lacks-step-0-values-resume-from-0
}

tf_output() {
  terraform -chdir="$AWS_ROOT" output -raw "$1" 2> /dev/null
}

rehearsal_step0() {
  local t rc ref v
  for t in aws terraform curl gh git psql jq awk sed perl; do
    command -v "$t" > /dev/null 2>&1 || gate 0 "missing-tool-$t"
  done
  emit "TOOLS_OK=yes"
  need_env 0 PGHOST PGUSER

  aws sts get-caller-identity --query Account --output text > "$SCRATCH/account" 2> /dev/null
  rc=$?
  emit "aws_sts_exit=$rc"
  [ "$rc" = 0 ] || gate 0 aws-session
  [ "$(tr -d '[:space:]' < "$SCRATCH/account")" = "$AWS_ACCOUNT" ] || gate 0 aws-account-not-staging
  emit "ACCOUNT_OK=yes"

  terraform version > "$SCRATCH/tfv" 2>&1
  rc=$?
  emit "terraform_version_exit=$rc"
  [ "$rc" = 0 ] || gate 0 terraform-version
  emit "TERRAFORM_VERSION=$(head -n 1 "$SCRATCH/tfv" | sed 's/^Terraform v//')"

  no_run_active || gate 0 deploy-run-active
  emit "NO_RUN_ACTIVE=yes"

  terraform -chdir="$AWS_ROOT" init -input=false -no-color -lockfile=readonly > "$SCRATCH/init.log" 2>&1
  rc=$?
  emit "tf_init_exit=$rc"
  [ "$rc" = 0 ] || gate 0 terraform-init
  CLUSTER=$(tf_output cluster_name)
  SERVICE=$(tf_output service_name)
  LOG_GROUP=$(tf_output log_group_name)
  [ -n "$CLUSTER" ] && [ -n "$SERVICE" ] && [ -n "$LOG_GROUP" ] || gate 0 terraform-outputs-missing
  emit "CLUSTER=$CLUSTER"
  emit "SERVICE=$SERVICE"
  emit "LOG_GROUP=$LOG_GROUP"
  v=$(tfvar registry_url "$AWS_ROOT/terraform.tfvars")
  REPOSITORY=${v##*/}
  [ -n "$REPOSITORY" ] && [ "$REPOSITORY" != "$v" ] || gate 0 no-registry-url
  emit "REPOSITORY=$REPOSITORY"
  emit "STAGING_REF=$REF"
  STAGING_PROJECT_ID=$(tfvar public_project_id "$SB_TFVARS")
  echo "$STAGING_PROJECT_ID" | grep -Eq '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' \
    || gate 0 no-staging-project-id
  emit "STAGING_PROJECT_ID=$STAGING_PROJECT_ID"

  # The database the PG* variables reach must be staging's: its ref is in the
  # pooler user (postgres.<ref>) or the direct host (db.<ref>.supabase.co).
  case ${PGUSER:-} in
    postgres.*) ref=${PGUSER#postgres.} ;;
    *) ref=$(printf '%s' "${PGHOST:-}" | sed -n 's/^db[.]\([a-z0-9]*\)[.]supabase[.]co$/\1/p') ;;
  esac
  [ -n "$ref" ] || gate 0 pg-ref-unknown
  [ "$ref" = "$REF" ] || gate 0 pg-not-staging
  emit "PG_REF_OK=yes"
  psql -X -w -A -t -q -c 'select 1' > "$SCRATCH/pg-pre" 2>&1
  rc=$?
  emit "pg_preflight_exit=$rc"
  [ "$rc" = 0 ] || gate 0 pg-connection

  PGOPTIONS="${PGOPTIONS:+$PGOPTIONS }-c default_transaction_read_only=on" settings_cmd "$SCRATCH/settings-read.out"
  rc=$?
  emit "settings_read_exit=$rc"
  [ "$rc" = 0 ] || gate 0 settings-read
  emit "STAGING_CONTESTANT_APP=$(sed -n 's/^contestant_app=//p' "$SCRATCH/settings-read.out")"
  emit "STAGING_CONTESTANT_EDITING=$(sed -n 's/^contestant_editing=//p' "$SCRATCH/settings-read.out")"
  emit "STAGING_UNDER_MAINTENANCE=$(sed -n 's/^under_maintenance=//p' "$SCRATCH/settings-read.out")"
  emit "STAGING_CANDIDATE_REGISTRATION_MODES=$(sed -n 's/^candidate_registration_modes=//p' "$SCRATCH/settings-read.out")"
  OPEN_FOR_VOTERS=$(settings_value open_for_voters "$SCRATCH/settings-read.out")
  case $OPEN_FOR_VOTERS in true | false) ;; *) gate 0 open-for-voters-unreadable ;; esac
  emit "OPEN_FOR_VOTERS=$OPEN_FOR_VOTERS"
  [ "$(settings_value under_maintenance "$SCRATCH/settings-read.out")" = false ] || gate 0 maintenance-already-on

  v=$(health_build)
  emit "SERVED_BUILD_START=$v"
  echo "$v" | grep -Eq '^[0-9a-f]{40}$' || gate 0 served-build-unreadable
}

# ---- rehearsal step 1: the maintenance page (WRITES after y) ----------------------

rehearsal_step1() {
  local rc en signin
  health_200 1 before
  confirm 1 "Step 1 WRITES to staging's project: underMaintenance=true with the settings command," \
    "then false again once the pages are read (about 2 minutes). Every visitor of staging sees" \
    "the maintenance page in between."
  CONTESTANT_ACCESS_SET=underMaintenance=true settings_cmd "$SCRATCH/on.out"
  rc=$?
  emit "maintenance_on_exit=$rc"
  case $rc in
    0) ;;
    3) gate 1 maintenance-on-refused ;;
    *) emit "MAINTENANCE_ON=unknown"; gate 1 maintenance-on-connection ;;
  esac
  [ "$(settings_value after_under_maintenance "$SCRATCH/on.out")" = true ] \
    || { emit "MAINTENANCE_ON=unknown"; gate 1 maintenance-on-not-read-back; }
  emit "MAINTENANCE_ON=yes"
  emit "maintenance_changed=$(settings_value changed "$SCRATCH/on.out")"

  if [ "$OPEN_FOR_VOTERS" = true ]; then
    en=$(maintenance_state /en true)
    emit "MAINTENANCE_SERVED_EN=$en"
    [ "$en" = true ] || gate 1 maintenance-not-served
    signin=$(maintenance_state "$SIGN_IN_PATH" true)
    emit "MAINTENANCE_SERVED_SIGNIN=$signin"
  else
    # A closed project answers an anonymous visitor four stored values only,
    # and underMaintenance is not one of them: the sign-in page stays as it is.
    signin=$(maintenance_state "$SIGN_IN_PATH" true)
    emit "MAINTENANCE_SERVED_SIGNIN=$signin"
    [ "$signin" != true ] || gate 1 closed-project-sign-in-shows-maintenance
    [ "$signin" != unreadable ] || gate 1 sign-in-page-unreadable
    emit "MAINTENANCE_ANON_CLOSED_PROJECT=not-shown"
    en=$(maintenance_state /en true)
    emit "MAINTENANCE_SERVED_EN=$en"
  fi
  health_200 1 during

  CONTESTANT_ACCESS_SET=underMaintenance=false settings_cmd "$SCRATCH/off.out"
  rc=$?
  emit "maintenance_off_exit=$rc"
  [ "$rc" = 0 ] || gate 1 maintenance-off
  [ "$(settings_value after_under_maintenance "$SCRATCH/off.out")" = false ] || gate 1 maintenance-off-not-read-back
  emit "MAINTENANCE_OFF=yes"
  en=$(maintenance_state /en not-true)
  emit "MAINTENANCE_SERVED_EN_AFTER=$en"
  signin=$(maintenance_state "$SIGN_IN_PATH" not-true)
  emit "MAINTENANCE_SERVED_SIGNIN_AFTER=$signin"
  case "$en $signin" in
    *true* | *unreadable* | *mixed*) gate 1 maintenance-still-served ;;
  esac
  health_200 1 after
}

# ---- rehearsal step 2: rollback and restore (WRITES after y) ----------------------

rehearsal_step2() {
  local rc r rtag p ptag line t0 t1 b1 b2
  # A rollback the record shows unrestored is the trap's to restore, under its
  # gate; reading R again now would read the rolled-back image.
  if rollback_open; then
    emit "ROLLBACK_OPEN_IN_RECORD=yes"
    gate 2 rollback-open-in-the-record
  fi
  no_run_active || gate 2 deploy-run-active
  "$SCRIPTS/running-image-digest.sh" --cluster "$CLUSTER" --service "$SERVICE" > "$SCRATCH/digest" 2> /dev/null
  rc=$?
  emit "running_digest_exit=$rc"
  [ "$rc" = 0 ] || gate 2 running-digest
  r=$(sed -n 's/^running_image_digest=//p' "$SCRATCH/digest")
  echo "$r" | grep -Eq '^sha256:[0-9a-f]{64}$' || gate 2 running-digest-form
  aws ecr describe-images --repository-name "$REPOSITORY" --image-ids "imageDigest=$r" \
    --query 'imageDetails[0].imageTags[0]' --output text > "$SCRATCH/rtag" 2> /dev/null
  rc=$?
  emit "running_tag_exit=$rc"
  [ "$rc" = 0 ] || gate 2 running-tag
  rtag=$(tr -d '[:space:]' < "$SCRATCH/rtag")
  echo "$rtag" | grep -Eq '^[0-9a-f]{40}$' || gate 2 running-tag-form
  emit "RUNNING_DIGEST=$r"
  emit "RUNNING_TAG=$rtag"

  if [ -n "$ROLLBACK_TO" ]; then
    ptag=$ROLLBACK_TO
    aws ecr describe-images --repository-name "$REPOSITORY" --image-ids "imageTag=$ptag" \
      --query 'imageDetails[0].imageDigest' --output text > "$SCRATCH/pdigest" 2> /dev/null
    rc=$?
    emit "rollback_target_exit=$rc"
    [ "$rc" = 0 ] || gate 2 rollback-to-not-in-the-registry
    p=$(tr -d '[:space:]' < "$SCRATCH/pdigest")
    emit "ROLLBACK_TARGET_SOURCE=flag"
  else
    aws ecr describe-images --repository-name "$REPOSITORY" \
      --query 'reverse(sort_by(imageDetails,&imagePushedAt))[:20].[imageTags[0],imageDigest]' \
      --output text > "$SCRATCH/images" 2> /dev/null
    rc=$?
    emit "registry_list_exit=$rc"
    [ "$rc" = 0 ] || gate 2 registry-list
    p=
    ptag=
    while IFS=$(printf '\t') read -r t line; do
      [ -n "$line" ] || continue
      if [ "$line" != "$r" ] && echo "$t" | grep -Eq '^[0-9a-f]{40}$'; then
        ptag=$t
        p=$line
        break
      fi
    done < "$SCRATCH/images"
    emit "ROLLBACK_TARGET_SOURCE=registry-newest-other"
  fi
  emit "ROLLBACK_TARGET_DIGEST=$p"
  emit "ROLLBACK_TARGET_TAG=$ptag"
  echo "$p" | grep -Eq '^sha256:[0-9a-f]{64}$' || gate 2 rollback-target-digest-form
  echo "$ptag" | grep -Eq '^[0-9a-f]{40}$' || gate 2 rollback-target-tag-form
  [ "$p" != "$r" ] || gate 2 rollback-target-is-the-running-digest

  no_run_active || gate 2 deploy-run-active
  terraform -chdir="$AWS_ROOT" plan -input=false -no-color -var "image_digest=$p" \
    -out="$SCRATCH/tfplan-rollback" > "$SCRATCH/plan-rollback.log" 2>&1
  rc=$?
  emit "rollback_plan_exit=$rc"
  [ "$rc" = 0 ] || gate 2 rollback-plan
  emit "ROLLBACK_PLAN_LINE=$(grep -m1 -E '^(Plan:|No changes)' "$SCRATCH/plan-rollback.log")"
  plan_changes "$SCRATCH/tfplan-rollback" > "$SCRATCH/changes-rollback" || gate 2 plan-show
  while IFS= read -r line; do emit "rollback_change=$line"; done < "$SCRATCH/changes-rollback"
  printf '%s\n' "$EXPECTED_CHANGES" > "$SCRATCH/expected"
  cmp -s "$SCRATCH/changes-rollback" "$SCRATCH/expected" || gate 2 plan-changes-more-than-the-task-definition
  confirm 2 "Step 2 WRITES: applies the plan above. Staging then serves the older image" \
    "$ptag until the restore that follows puts $rtag back (about 10 minutes in all)."
  emit "ROLLBACK_APPLY_STARTED=yes"
  t0=$(date -u +%s)
  loop_start rollback
  terraform -chdir="$AWS_ROOT" apply -input=false -no-color "$SCRATCH/tfplan-rollback" > "$SCRATCH/apply-rollback.log" 2>&1
  rc=$?
  rm -f "$SCRATCH/tfplan-rollback"
  emit "ROLLBACK_APPLY_EXIT=$rc"
  if [ "$rc" != 0 ]; then
    loop_stop rollback LOOP_ROLLBACK
    gate 2 rollback-apply
  fi
  aws ecs wait services-stable --cluster "$CLUSTER" --services "$SERVICE" > /dev/null 2>&1
  rc=$?
  emit "rollback_stable_exit=$rc"
  if [ "$rc" != 0 ]; then
    loop_stop rollback LOOP_ROLLBACK
    gate 2 rollback-not-stable
  fi
  b1=$(await_build "$ptag")
  rc=$?
  t1=$(date -u +%s)
  if [ "$rc" != 0 ]; then
    loop_stop rollback LOOP_ROLLBACK
    emit "ROLLBACK_BUILD_SERVED=$b1"
    gate 2 rollback-build-not-served
  fi
  nap 30
  b2=$(health_build)
  loop_stop rollback LOOP_ROLLBACK
  emit "ROLLBACK_BUILD_SERVED=$b2"
  [ "$b1" = "$ptag" ] && [ "$b2" = "$ptag" ] || gate 2 rollback-build-not-served-twice
  emit "ROLLBACK_SECONDS=$((t1 - t0))"
  emit "ROLLBACK_APPLIED=yes"

  restore_digest 2
  rc=$?
  case $rc in
    0) ;;
    2) gate 2 restore-apply ;;
    *) gate 2 restore ;;
  esac
}

# ---- rehearsal step 3: one client error (WRITES one record after y) ---------------

rehearsal_step3() {
  local nonce probe code header t0 i rows n app ph polls first since out line
  nonce=$(LC_ALL=C tr -dc 'a-z' < /dev/urandom 2> /dev/null | head -c 12)
  echo "$nonce" | grep -Eq '^[a-z]{12}$' || gate 3 nonce
  probe=probe-210-$nonce
  emit "PROBE=$probe"
  printf '{"kind":"error","routeId":"/(voters)/elections","build":"%s","error":{"type":"TypeError","message":"probe %s","frames":[]}}' \
    "$probe" "$nonce" > "$SCRATCH/report.json"
  confirm 3 "Step 3 WRITES one client error record to staging's log and PostHog, with the build" \
    "$probe and the message 'probe $nonce'."
  t0=$(date -u +%s)
  code=$(curl -sS -m 20 -o /dev/null -w '%{http_code}' -X POST \
    -H 'Content-Type: application/json' -H "Origin: $STAGING" \
    --data-binary @"$SCRATCH/report.json" "$STAGING/api/client-error" 2> /dev/null)
  header=origin
  if [ "$code" = 403 ]; then
    emit "client_error_post_first=403"
    code=$(curl -sS -m 20 -o /dev/null -w '%{http_code}' -X POST \
      -H 'Content-Type: application/json' -H 'Sec-Fetch-Site: same-origin' \
      --data-binary @"$SCRATCH/report.json" "$STAGING/api/client-error" 2> /dev/null)
    header=sec-fetch-site
  fi
  emit "CLIENT_ERROR_POST=$code header=$header"
  [ "$code" = 204 ] || gate 3 "client-error-post-${code:-none}"

  i=0
  n=0
  app=-
  while :; do
    i=$((i + 1))
    nap 30
    rows=$(logs_query "$((t0 - 60))" "$(($(date -u +%s) + 60))" \
      "filter msg = \"Client error\" and attributes.clientBuild = \"$probe\" | stats count() as n by attributes.app")
    if [ $? = 0 ]; then
      n=$(printf '%s\n' "$rows" | awk -F'|' '{ s += $1 } END { printf "%d", s }')
      app=$(printf '%s\n' "$rows" | awk -F'|' 'NF > 1 && $1 > 0 { print $2; exit }')
    fi
    [ "$n" -ge 1 ] && break
    [ "$i" -lt 10 ] || break
  done
  emit "CW_CLIENT_ERRORS=$n"
  emit "CW_APP=${app:--}"
  emit "cw_polls=$i"
  [ "$n" -ge 1 ] || gate 3 client-error-not-in-the-log

  if ! posthog_key_from_keychain; then
    emit "PH_EXCEPTION_EVENTS=not-read reason=no-key"
    return 0
  fi
  since=$(iso "$((t0 - 60))")
  polls=0
  first=none
  ph=0
  while :; do
    polls=$((polls + 1))
    nap 60
    "$SCRIPTS/posthog-read.sh" --project "$PH_PROJECT" --mode exception-count --probe "$probe" \
      --since "$since" --until "$(iso "$(($(date -u +%s) + 60))")" > "$SCRATCH/ph.out" 2> /dev/null
    rc=$?
    emit "posthog_read_exit=$rc poll=$polls"
    line=$(grep -m1 -E '^(ph_exception_events|ph_query_status|ph_result)=' "$SCRATCH/ph.out")
    case $line in
      ph_exception_events=*) ph=${line#ph_exception_events=} ;;
      *)
        emit "PH_EXCEPTION_EVENTS=not-read reason=$(printf '%s' "${line:-no-output}" | tr -cd 'A-Za-z0-9_=-' | cut -c1-60)"
        emit "PH_POLLS=$polls"
        return 0 ;;
    esac
    case $ph in '' | *[!0-9]*) ph=0 ;; esac
    if [ "$ph" -ge 1 ]; then
      first=$(($(date -u +%s) - t0))
      break
    fi
    [ $((polls * 60)) -lt "$CLIENT_ERROR_WAIT" ] || break
  done
  emit "PH_EXCEPTION_EVENTS=$ph"
  emit "PH_POLLS=$polls"
  emit "PH_FIRST_SEEN_SECONDS=$first"
}

# ---- the attended parts ------------------------------------------------------------

# A step of an attended part stops at once when the run is unattended. The
# argument check already refuses a secrets file for these parts; this is the
# second guard, inside every step.
attended_only() {
  [ "$UNATTENDED" = no ] || gate "$1" "$PART-step-is-attended-only"
}
# Asks $1 until the answer is one of the words in $2, at most three times.
# Sets WORD; returns 1 when no answer was one of them.
ask_word() {
  local i=0
  WORD=
  while [ "$i" -lt 3 ]; do
    i=$((i + 1))
    ask "$1"
    case " $2 " in
      *" $ANSWER "*) [ -n "$ANSWER" ] && { WORD=$ANSWER; return 0; } ;;
    esac
    echo "Type one of: $2"
  done
  return 1
}

# ---- staging-auth step 4: the bank sign-in on staging (reads only) ------------------

staging_auth_prepare() {
  STAGING_PROJECT_ID=$(tfvar public_project_id "$SB_TFVARS")
  echo "$STAGING_PROJECT_ID" | grep -Eq '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' \
    || gate "$FROM" no-staging-project-id
}

staging_auth_step4() {
  local t
  attended_only 4
  for t in curl jq awk sed tr; do
    command -v "$t" > /dev/null 2>&1 || gate 4 "missing-tool-$t"
  done
  emit "TOOLS_OK=yes"
  emit "STAGING_HEALTH=$(health_code)"
  echo
  echo "Open the Contestant App's sign-in page on staging:"
  echo "  $STAGING$SIGN_IN_PATH"
  echo "Choose the bank sign-in, sign in with one of the identity provider's test identities, and"
  echo "follow the flow to its end."
  ask_word "Did the sign-in complete and land in the Contestant App? Type completed or failed:" \
    "completed failed" || gate 4 no-answer
  emit "CHECK4_BANK_SIGN_IN=$WORD"
}

# ---- staging-auth step 5: the shared sign-in budget (WRITES after y) ----------------

# The class of one sign-in answer: rate-limited, refused, signed-in or other.
# $1 is the half, $2 the status, $3 the body's file (read here, never kept).
classify_answer() {
  [ "$2" = 429 ] && { echo rate-limited; return; }
  if [ "$1" = email ]; then
    case $2 in
      400) echo refused ;;
      303) echo signed-in ;;
      *) echo other ;;
    esac
    return
  fi
  if [ "$2" = 200 ] && grep -q '"result" *: *"invalid-credentials"' "$3" 2> /dev/null; then
    echo refused
  elif [ "$2" = 200 ] && grep -q '"result" *: *"signed-in"' "$3" 2> /dev/null; then
    echo signed-in
  elif grep -q '"error" *: *"too-many-requests"' "$3" 2> /dev/null; then
    echo rate-limited
  else
    echo other
  fi
}
# The code of attempt $1 (1 to 31): the file's first three codes eight times
# each, the fourth seven times.
code_of_attempt() {
  tr -d ' \r\t' < "$BUDGET_CODES" | grep . | sed -n "$((($1 - 1) / 8 + 1))p"
}
# One sign-in attempt of half $1 with password $2; prints the answer's status.
budget_attempt() {
  local code
  if [ "$1" = email ]; then
    BUDGET_E="$SMOKE_CONTESTANT_EMAIL" BUDGET_P="$2" \
      jq -rn '"email=\(env.BUDGET_E | @uri)&password=\(env.BUDGET_P | @uri)"' > "$SCRATCH/budget-body"
    code=$(curl -sS -m 20 -o "$SCRATCH/budget-answer" -w '%{http_code}' -X POST \
      -H "Origin: $STAGING" -H 'Accept: text/html' -H 'Content-Type: application/x-www-form-urlencoded' \
      --data-binary @"$SCRATCH/budget-body" "$STAGING/contestant/login/email" 2> /dev/null)
  else
    BUDGET_C="$3" BUDGET_P="$2" BUDGET_PID="$STAGING_PROJECT_ID" \
      jq -nc '{operation: "code-sign-in", project_id: env.BUDGET_PID, code: env.BUDGET_C, password: env.BUDGET_P}' \
      > "$SCRATCH/budget-body"
    code=$(curl -sS -m 20 -o "$SCRATCH/budget-answer" -w '%{http_code}' -X POST \
      -H 'Content-Type: application/json' \
      --data-binary @"$SCRATCH/budget-body" "https://$REF.supabase.co/functions/v1/account-access" 2> /dev/null)
  fi
  rm -f "$SCRATCH/budget-body"
  echo "${code:-000}"
}

# One half of the budget check: the 31 attempts, the operator's answers, the verdict.
budget_half() {
  local h=$1 H pw i code cls rl=0 rf=0 si=0 ot=0 t0 t1 secs inwin other auth verdict end how
  H=$(printf '%s' "$h" | tr 'a-z' 'A-Z')
  pw=$(LC_ALL=C tr -dc 'A-Za-z0-9' < /dev/urandom 2> /dev/null | head -c 24)
  [ "${#pw}" = 24 ] || gate 5 random-password
  t0=$(date -u +%s)
  emit "BUDGET_${H}_STARTED=$(iso "$t0")"
  i=0
  while [ "$i" -lt 31 ]; do
    i=$((i + 1))
    if [ "$h" = email ]; then
      code=$(budget_attempt email "$pw")
    else
      code=$(budget_attempt code "$pw" "$(code_of_attempt "$i")")
    fi
    cls=$(classify_answer "$h" "$code" "$SCRATCH/budget-answer")
    rm -f "$SCRATCH/budget-answer"
    case $cls in
      rate-limited) rl=$((rl + 1)) ;;
      refused) rf=$((rf + 1)) ;;
      signed-in) si=$((si + 1)) ;;
      *) ot=$((ot + 1)) ;;
    esac
  done
  pw=
  t1=$(date -u +%s)
  secs=$((t1 - t0))
  inwin=no
  [ "$secs" -le 300 ] && inwin=yes
  end=$(iso "$((t1 + 300))")
  emit "BUDGET_${H}_FIRST_CLIENT=$rl/31"
  emit "budget_${h}_answers=refused:$rf rate-limited:$rl signed-in:$si other:$ot"
  emit "BUDGET_${H}_SECONDS=$secs"
  emit "BUDGET_${H}_IN_WINDOW=$inwin"
  emit "BUDGET_WINDOW_END=$end"

  if [ "$h" = email ]; then
    how="by email, with a staging account you can sign in to (not the smoke contestant's)"
  else
    how="by code, with the last code of the codes file and its password"
  fi
  echo
  echo "Now, from a device on another network (a phone on mobile data, its Wi-Fi off), sign in"
  echo "correctly to $STAGING$SIGN_IN_PATH"
  echo "$how, before $end."
  ask_word "Type signed-in, rate-limited (refused although the credentials were right) or other:" \
    "signed-in rate-limited other" || gate 5 no-answer
  other=$WORD
  emit "BUDGET_${H}_OTHER_NETWORK=$other"
  echo
  echo "Optional: staging's auth log (Supabase dashboard, Logs, Auth) from $(iso "$t0") to $end."
  if ask_word "Does it show rate-limit refusals (429, over_request_rate_limit)? Type yes, no or skip:" \
    "yes no skip"; then
    auth=$WORD
  else
    auth=skip
  fi
  [ "$auth" = skip ] && auth=not-read
  emit "BUDGET_${H}_AUTH_LOG_429=$auth"

  verdict=inconclusive
  if [ "$other" = rate-limited ]; then
    verdict=shared
  elif [ "$other" = signed-in ] && [ "$inwin" = yes ] && { [ "$rl" -ge 1 ] || [ "$auth" = yes ]; }; then
    verdict=per-client
  fi
  emit "BUDGET_${H}=$verdict"
}

staging_auth_step5() {
  local halves= h
  attended_only 5
  if [ "$BUDGET" = none ]; then
    emit "BUDGET=not-run reason=settled-by-207-09"
    return 0
  fi
  for h in email code; do
    case $BUDGET in "$h" | both) ;; *) continue ;; esac
    if [ "$h" = email ] && [ -z "${SMOKE_CONTESTANT_EMAIL:-}" ]; then
      emit "BUDGET_EMAIL=not-run reason=no-smoke-contestant-email"
      continue
    fi
    if [ "$h" = code ] && [ -z "$BUDGET_CODES" ]; then
      emit "BUDGET_CODE=not-run reason=no-codes-file"
      continue
    fi
    halves="${halves:+$halves }$h"
  done
  [ -n "$halves" ] || return 0
  confirm 5 "Step 5 changes no row, but it spends staging's sign-in budget: for each half ($halves)," \
    "31 wrong-password sign-ins inside five minutes from this machine. Staging may refuse sign-ins" \
    "for five minutes after each half (this machine's, and everyone's if the budget is shared)."
  for h in $halves; do
    budget_half "$h"
  done
}

# The staging-auth part writes no row and changes no setting: nothing to put back.
exit_trap_staging_auth() { return 0; }

# ---- production: the pre-launch checks (attended; writes nothing) -------------------

# Every psql call of the production part: a read-only transaction, no settings
# value, and the project id as the only input. PGOPTIONS is given whole here,
# so nothing the shell set can reopen a writable transaction. A session pooler
# does not pass startup options on, so the session's first command sets the
# same default; -q keeps its command tag out of the output.
RO_SET='set default_transaction_read_only = on'
ro_psql() {
  env -u CONTESTANT_ACCESS_SET PGOPTIONS='-c default_transaction_read_only=on' \
    PUBLIC_PROJECT_ID="$PROD_PROJECT_ID" psql -q -c "$RO_SET" "$@"
}
sha8() {
  if command -v shasum > /dev/null 2>&1; then
    printf '%s' "$1" | shasum -a 256 | cut -c1-8
  else
    printf '%s' "$1" | sha256sum | cut -c1-8
  fi
}

# The safety checks of step 6. They run before any production call, in step 6
# and again before the first step of a resumed run; each one that fails stops.
# What the operator's shell lacks for the production part is asked at the
# terminal, or derived from the access token where the Management API answers:
# the session pooler's host and user, the port and database, and the
# publishable key. The access token and the database password are asked without
# echo. Only the names asked or derived are recorded.
production_prompt_env() {
  local host key asked= got=
  if [ -z "${SUPABASE_ACCESS_TOKEN:-}" ]; then
    ask_secret "Supabase access token of the production project's organisation (sbp_..., not shown):"
    [ -z "$ANSWER" ] || { export SUPABASE_ACCESS_TOKEN="$ANSWER"; asked="$asked,SUPABASE_ACCESS_TOKEN"; }
  fi
  if [ -z "${PGHOST:-}" ] && [ -n "${SUPABASE_ACCESS_TOKEN:-}" ]; then
    printf 'Authorization: Bearer %s\n' "$SUPABASE_ACCESS_TOKEN" \
      | curl -sS -m 30 -o "$SCRATCH/pooler-prod.json" -H @- \
        "https://api.supabase.com/v1/projects/$PROD_REF/config/database/pooler" 2> /dev/null
    host=$(jq -r '[.[]? | select(.database_type == "PRIMARY")][0].db_host // empty' \
      "$SCRATCH/pooler-prod.json" 2> /dev/null)
    rm -f "$SCRATCH/pooler-prod.json"
    if printf '%s' "$host" | grep -Eq '^[a-z0-9-]+[.]pooler[.]supabase[.]com$'; then
      export PGHOST="$host"
      got="$got,PGHOST"
    fi
  fi
  if [ -z "${PGHOST:-}" ]; then
    ask "Production session pooler host (aws-0-<region>.pooler.supabase.com):"
    [ -z "$ANSWER" ] || { export PGHOST="$ANSWER"; asked="$asked,PGHOST"; }
  fi
  [ -n "${PGUSER:-}" ] || { export PGUSER="postgres.$PROD_REF"; got="$got,PGUSER"; }
  [ -n "${PGPORT:-}" ] || { export PGPORT=5432; got="$got,PGPORT"; }
  [ -n "${PGDATABASE:-}" ] || { export PGDATABASE=postgres; got="$got,PGDATABASE"; }
  if [ -z "${PGPASSWORD:-}" ] && [ ! -f "${PGPASSFILE:-$HOME/.pgpass}" ]; then
    ask_secret "Production database password of postgres (not shown):"
    [ -z "$ANSWER" ] || { export PGPASSWORD="$ANSWER"; asked="$asked,PGPASSWORD"; }
  fi
  if [ -z "${SUPABASE_PUBLISHABLE_KEY:-}" ] && [ -n "${SUPABASE_ACCESS_TOKEN:-}" ]; then
    printf 'Authorization: Bearer %s\n' "$SUPABASE_ACCESS_TOKEN" \
      | curl -sS -m 30 -o "$SCRATCH/keys-prod.json" -H @- \
        "https://api.supabase.com/v1/projects/$PROD_REF/api-keys?reveal=false" 2> /dev/null
    key=$(jq -r '[.[]? | select(.type == "publishable") | .api_key][0] // empty' \
      "$SCRATCH/keys-prod.json" 2> /dev/null)
    rm -f "$SCRATCH/keys-prod.json"
    case $key in
      sb_publishable_*) export SUPABASE_PUBLISHABLE_KEY="$key"; got="$got,SUPABASE_PUBLISHABLE_KEY" ;;
    esac
  fi
  if [ -z "${SUPABASE_PUBLISHABLE_KEY:-}" ]; then
    ask "Production publishable key (sb_publishable_...):"
    [ -z "$ANSWER" ] || { export SUPABASE_PUBLISHABLE_KEY="$ANSWER"; asked="$asked,SUPABASE_PUBLISHABLE_KEY"; }
  fi
  ANSWER=
  emit "ENV_ASKED=${asked#,}"
  emit "ENV_DERIVED=${got#,}"
}

production_safety() {
  local t ref rc
  attended_only 6
  for t in node psql curl jq aws git awk sed env; do
    command -v "$t" > /dev/null 2>&1 || gate 6 "missing-tool-$t"
  done
  command -v shasum > /dev/null 2>&1 || command -v sha256sum > /dev/null 2>&1 || gate 6 missing-tool-shasum
  echo "$PROD_REF" | grep -Eq '^[a-z]{20}$' || gate 6 downstream-tfvars-no-project-ref
  echo "$PROD_PROJECT_ID" | grep -Eq '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' \
    || gate 6 downstream-tfvars-no-project-id
  [ "$PROD_REF" != "$REF" ] || gate 6 production-ref-is-staging
  emit "PRODUCTION_REF_SHA8=$(sha8 "$PROD_REF")"
  production_prompt_env

  # The connection must reach the production ref and nothing else: no
  # address or service file that could stand in for the host checked here.
  [ -z "${PGHOSTADDR:-}" ] && [ -z "${PGSERVICE:-}" ] || gate 6 pghostaddr-or-pgservice-set
  need_env 6 PGHOST PGUSER
  [ "${PGPORT:-5432}" != 6543 ] || gate 6 pg-transaction-pooler-port
  case $PGUSER in
    postgres.*)
      ref=${PGUSER#postgres.}
      printf '%s' "$PGHOST" | grep -Eq '^[a-z0-9-]+[.]pooler[.]supabase[.]com$' || gate 6 pg-host-not-a-session-pooler
      ;;
    *) ref=$(printf '%s' "$PGHOST" | sed -n 's/^db[.]\([a-z0-9]*\)[.]supabase[.]co$/\1/p') ;;
  esac
  [ -n "$ref" ] || gate 6 pg-ref-unknown
  [ "$ref" != "$REF" ] || gate 6 pg-is-staging
  [ "$ref" = "$PROD_REF" ] || gate 6 pg-not-the-downstream-ref
  emit "PG_REF_OK=yes"

  need_env 6 SUPABASE_ACCESS_TOKEN SUPABASE_PUBLISHABLE_KEY
  case $SUPABASE_PUBLISHABLE_KEY in
    sb_publishable_*) ;;
    *) gate 6 publishable-key-not-publishable ;;
  esac
  emit "SUPABASE_NAMES_OK=yes"

  ro_psql -X -w -A -t -q -c 'select 1' > "$SCRATCH/pg-pre" 2> /dev/null
  rc=$?
  emit "pg_preflight_exit=$rc"
  [ "$rc" = 0 ] || gate 6 pg-connection
  ro_psql -X -w -A -t -q -c 'show default_transaction_read_only' > "$SCRATCH/pg-ro" 2> /dev/null
  rc=$?
  emit "PG_READ_ONLY=$(tr -d '[:space:]' < "$SCRATCH/pg-ro")"
  [ "$rc" = 0 ] && [ "$(tr -d '[:space:]' < "$SCRATCH/pg-ro")" = on ] || gate 6 pg-not-read-only
}

# ---- production step 6: preconditions (reads only) ----------------------------------

production_step6() {
  local rc
  production_safety
  aws sts get-caller-identity --query Account --output text > /dev/null 2>&1
  rc=$?
  if [ "$rc" != 0 ] && [ -z "${AWS_PROFILE:-}" ]; then
    ask "AWS profile with a session in the deployment's account ($(aws configure list-profiles 2> /dev/null | tr '\n' ' ')):"
    if [ -n "$ANSWER" ]; then
      export AWS_PROFILE="$ANSWER"
      emit "AWS_PROFILE_ASKED=yes"
      aws sts get-caller-identity --query Account --output text > /dev/null 2>&1
      rc=$?
    fi
  fi
  emit "aws_sts_exit=$rc"
  [ "$rc" = 0 ] || gate 6 aws-session
  emit "AWS_REACHABLE=yes"
}

# ---- production step 7: the conformance probe (reads only) ---------------------------

production_step7() {
  local rc names
  attended_only 7
  emit "PROBE_UPSTREAM_COMMIT=$(git -C "$PROBE_CHECKOUT" rev-parse HEAD 2> /dev/null)"
  emit "DOWNSTREAM_COMMIT=$(git -C "$DOWNSTREAM_ROOT" rev-parse HEAD 2> /dev/null)"
  if [ ! -f "$PROBE_CHECKOUT/infra/scripts/probe-hosted.mjs" ]; then
    emit "PROBE_EXIT=not-run reason=no-probe-in-the-checkout"
    return 0
  fi
  printf '#!/bin/sh\nexec psql -q -c %s "$@"\n' "'$RO_SET'" > "$SCRATCH/ro-psql"
  chmod 700 "$SCRATCH/ro-psql"
  (cd "$PROBE_CHECKOUT" && PROBE_PSQL="$SCRATCH/ro-psql" node infra/scripts/probe-hosted.mjs --root "$DOWNSTREAM_ROOT") \
    > "$SCRATCH/probe.out" 2> /dev/null
  rc=$?
  emit "PROBE_EXIT=$rc"
  redact < "$SCRATCH/probe.out" | sed 's/^/  probe: /'
  emit "PROBE_PASSED=$(grep -c '^PASS ' "$SCRATCH/probe.out")"
  names=$(sed -n 's/^FAIL \([^:]*\):.*/\1/p' "$SCRATCH/probe.out" | tr -cd 'A-Za-z0-9._\n-' | paste -sd, -)
  emit "PROBE_FAILED=${names:-none}"
  names=$(sed -n 's/^COULD NOT RUN \([^:]*\):.*/\1/p' "$SCRATCH/probe.out" | tr -cd 'A-Za-z0-9._\n-' | paste -sd, -)
  [ -z "$names" ] || emit "PROBE_COULD_NOT_RUN=$names"
  rm -f "$SCRATCH/probe.out"
}

# ---- production step 8: the todo's check 1 (reads only) -----------------------------

production_step8() {
  local wrong code result
  attended_only 8
  wrong=wrong-$(LC_ALL=C tr -dc 'a-f0-9' < /dev/urandom 2> /dev/null | head -c 32)
  printf 'url = "https://%s.supabase.co/functions/v1/identity-callback"\nheader = "x-identity-callback-secret: %s"\nheader = "Content-Type: application/json"\n' \
    "$PROD_REF" "$wrong" > "$SCRATCH/check1.cfg"
  code=$(curl -sS -m 20 -K - -o "$SCRATCH/check1.json" -w '%{http_code}' -X POST --data-binary '{}' \
    < "$SCRATCH/check1.cfg" 2> /dev/null)
  rm -f "$SCRATCH/check1.cfg"
  result=$(jq -r '.result // .error // empty' "$SCRATCH/check1.json" 2> /dev/null | tr -cd 'a-z-' | cut -c1-30)
  rm -f "$SCRATCH/check1.json"
  emit "CHECK1_STATUS=${code:-000}"
  emit "CHECK1_RESULT=${result:-none}"
}

# ---- production step 9: the deployment settings (reads only) -----------------------

production_step9() {
  local rc v
  attended_only 9
  ro_psql -X -w -f "$SCRIPTS/check-deployment-settings.sql" > "$SCRATCH/ds.out" 2> "$SCRATCH/ds.err"
  rc=$?
  emit "SETTINGS_CHECK_EXIT=$rc"
  v=$(sed -n 's/^access_caller_max=//p' "$SCRATCH/ds.out" | tail -n 1 | tr -cd '0-9')
  emit "ACCESS_CALLER_MAX=${v:-none}"
  if [ "$rc" = 3 ]; then
    emit "SETTINGS_CHECK_FINDING=$(grep -o 'check-deployment-settings: [^;]*' "$SCRATCH/ds.err" | head -n 1 | cut -c1-160)"
  fi
}

# ---- production step 10: the carried reads (reads only) -----------------------------

# The Logs Insights count of the boot-log line over 30 days, or not-read. A
# start-query that failed leaves its error in qid.err, read by the caller.
base_locale_count() {
  local qid t1 i=0 st
  t1=$(date -u +%s)
  aws logs start-query --log-group-name "$PROD_LOG_GROUP" --start-time "$((t1 - 30 * 86400))" --end-time "$t1" \
    --query-string "filter @message like \"but this build's base locale is\" | stats count() as n" \
    --query queryId --output text > "$SCRATCH/qid" 2> "$SCRATCH/qid.err"
  if [ $? != 0 ]; then
    echo not-read
    return
  fi
  rm -f "$SCRATCH/qid.err"
  qid=$(tr -d '[:space:]' < "$SCRATCH/qid")
  rm -f "$SCRATCH/qid"
  while :; do
    i=$((i + 1))
    aws logs get-query-results --query-id "$qid" --output json > "$SCRATCH/q.json" 2> /dev/null \
      || { echo not-read; return; }
    st=$(jq -r '.status' "$SCRATCH/q.json")
    [ "$st" = Complete ] && break
    [ "$i" -lt 60 ] || { echo not-read; return; }
    nap 2
  done
  jq -r '[.results[] | (map({(.field): .value}) | add) | .n // "0" | tonumber] | add // 0' "$SCRATCH/q.json"
}

production_step10() {
  local rc v n
  attended_only 10
  cat > "$SCRATCH/carry.sql" << 'SQL'
\set ON_ERROR_STOP on
\unset project_id
\getenv project_id PUBLIC_PROJECT_ID
SELECT 'default_locale=' || coalesce((SELECT default_locale FROM public.projects WHERE id = $1::uuid), 'none') \bind :project_id \g
SELECT 'app_name_override=' || coalesce((SELECT (customization #> array['translationOverrides', 'dynamic.appName']) IS NOT NULL FROM public.app_settings WHERE project_id = $1::uuid)::text, 'no-row') \bind :project_id \g
SQL
  ro_psql -X -w -A -t -q -f "$SCRATCH/carry.sql" > "$SCRATCH/carry.out" 2> /dev/null
  rc=$?
  emit "carry_read_exit=$rc"
  v=$(sed -n 's/^default_locale=//p' "$SCRATCH/carry.out" | tr -cd 'A-Za-z_-' | cut -c1-20)
  emit "DEFAULT_LOCALE=${v:-unread}"
  case $(sed -n 's/^app_name_override=//p' "$SCRATCH/carry.out") in
    true) emit "APP_NAME_OVERRIDE=present" ;;
    false) emit "APP_NAME_OVERRIDE=absent" ;;
    no-row) emit "APP_NAME_OVERRIDE=absent reason=no-settings-row" ;;
    *) emit "APP_NAME_OVERRIDE=unread" ;;
  esac
  n=$(base_locale_count)
  if [ "$n" = not-read ]; then
    if grep -q ResourceNotFoundException "$SCRATCH/qid.err" 2> /dev/null; then
      emit "LOG_READ=not-found"
    else
      emit "LOG_READ=failed"
    fi
  else
    emit "LOG_READ=yes"
  fi
  emit "BASE_LOCALE_LINES_30D=$n"
}

# ---- production step 11: the launch state, then the end of the part (reads only) -----

production_step11() {
  local rc k
  attended_only 11
  ro_psql -X -w -f "$SCRIPTS/contestant-access.sql" > "$SCRATCH/launch.out" 2> /dev/null
  rc=$?
  emit "LAUNCH_READ_EXIT=$rc"
  for k in contestant_app contestant_editing under_maintenance candidate_registration_modes open_for_voters; do
    emit "LAUNCH_$(printf '%s' "$k" | tr 'a-z' 'A-Z')=$(sed -n "s/^$k=//p" "$SCRATCH/launch.out" | tail -n 1)"
  done
}

# The production part writes nothing: nothing to put back.
exit_trap_production() { return 0; }

# ---- exception-count step 12: the rehearsal's client error in PostHog (reads only) --

# The rehearsal's last probe, the step 3 date before it and the first client
# error answer after it, one per line, each empty when the record lacks it.
rehearsal_probe_lines() {
  awk '
    /^step3_date=/ { d = substr($0, 12) }
    /^PROBE=/ { p = substr($0, 7); pd = d; c = ""; seen = 1 }
    /^CLIENT_ERROR_POST=/ { if (seen && c == "") c = substr($0, 19) }
    END { print p; print pd; print c }' "$RECORD"
}

exception_count_step12() {
  local probe date post t since upto rc line n
  rehearsal_probe_lines > "$SCRATCH/probe.lines"
  { read -r probe; read -r date; read -r post; } < "$SCRATCH/probe.lines"
  printf '%s' "$probe" | grep -Eq '^probe-210-[a-z]{12}$' || gate 12 record-lacks-the-rehearsal-probe
  printf '%s' "$date" | grep -Eq '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$' \
    || gate 12 record-lacks-the-step-3-date
  t=$(epoch_of "$date")
  case $t in '' | *[!0-9]*) gate 12 record-lacks-the-step-3-date ;; esac
  case $post in 204*) ;; *) gate 12 the-rehearsal-posted-no-client-error ;; esac
  is_set POSTHOG_PERSONAL_API_KEY || posthog_key_from_keychain || gate 12 no-posthog-key
  since=$(iso "$((t - 60))")
  upto=$(iso "$((t + 3600))")
  emit "PH_PROBE=$probe"
  emit "PH_SINCE=$since"
  emit "PH_UNTIL=$upto"
  "$SCRIPTS/posthog-read.sh" --project "$PH_PROJECT" --mode exception-count --probe "$probe" \
    --since "$since" --until "$upto" > "$SCRATCH/ph.out" 2> /dev/null
  rc=$?
  emit "posthog_read_exit=$rc"
  line=$(grep -m1 -E '^(ph_exception_events|ph_query_status|ph_result)=' "$SCRATCH/ph.out")
  n=
  case $line in ph_exception_events=*) n=${line#ph_exception_events=} ;; esac
  case $n in
    '' | *[!0-9]*)
      emit "PH_EXCEPTION_EVENTS=not-read reason=$(printf '%s' "${line:-no-output}" | tr -cd 'A-Za-z0-9_=-' | cut -c1-60)"
      gate 12 posthog-read-failed ;;
  esac
  emit "PH_EXCEPTION_EVENTS=$n"
  if [ "$n" = 0 ]; then
    echo "A count of 0 is checked in PostHog's SQL editor before it is read as no event:"
    echo "  SELECT count() FROM events WHERE event = '\$exception' AND properties.clientBuild = '$probe'"
  fi
}

# The exception-count part writes nothing: nothing to put back.
exit_trap_exception_count() { return 0; }

# ---- the run --------------------------------------------------------------------

case $PART in
  rehearsal)
    [ "$FROM" = 0 ] || rehearsal_recall
    ;;
  exception-count)
    # Step 12 reads all it needs from the record itself.
    ;;
  staging-auth)
    staging_auth_prepare
    ;;
  production)
    # A resumed run makes step 6's safety checks before its first step.
    [ "$FROM" = 6 ] || production_safety
    ;;
esac

for s in $PART_STEPS; do
  [ "$s" -ge "$FROM" ] || continue
  echo
  echo "==== $PART step $s"
  CUR_STEP=$s
  emit "step${s}_date=$(now)"
  "${PFX}_step$s"
  emit "step${s}_done=yes"
done
# The production part ends with its statement that it wrote nothing.
[ "$PART" != production ] || emit "PRODUCTION_WRITES=none"
emit "part=$PART done=$(now)"
exit 0
