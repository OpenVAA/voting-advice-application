# Phase 210: the launch sitting

The sitting of plan 210-06, from its record (`evidence/210-session-record.txt`), the evidence of plans 210-04 and
210-06 (`evidence/210-04-local-checks.md`, `evidence/210-06-before-the-sitting.md`) and `210-06-SUMMARY.md`. Every
`NAME=value` line below is copied from one of them; nothing here was measured again. The production project is named
only by `PRODUCTION_REF_SHA8`.

The sitting ran `evidence/210-session.sh` at the tree of `849cf22e7` (the production part) and earlier commits of the
same day (the rehearsal and the staging-auth part), into one record file outside the repository. Its three parts ran
on 2026-12-11.

## Part 1: the staging rehearsal (SC2), 2026-12-11

Run unattended by the orchestrator at top level from the staging secrets file, under the standing arrangement for
unattended sittings. Started `2026-12-11T06:31:52Z`, stopped once at step 2 and resumed with `--from 2` at
`2026-12-11T06:42:53Z`, done `2026-12-11T06:50:12Z`.

### Step 0: the starting state, 06:31:52Z

```
TOOLS_OK=yes
ACCOUNT_OK=yes
TERRAFORM_VERSION=1.17.2
NO_RUN_ACTIVE=yes
CLUSTER=openvaa-staging
SERVICE=openvaa-staging-frontend
LOG_GROUP=/openvaa/staging/frontend
REPOSITORY=openvaa-frontend
STAGING_REF=cofbsatfrdysyphajsky
STAGING_PROJECT_ID=00000000-0000-0000-0000-000000000001
PG_REF_OK=yes
STAGING_CONTESTANT_APP=true source=stored
STAGING_CONTESTANT_EDITING=open source=stored
STAGING_UNDER_MAINTENANCE=false source=stored
STAGING_CANDIDATE_REGISTRATION_MODES=email,code,identity_provider source=stored
OPEN_FOR_VOTERS=true
SERVED_BUILD_START=953763b5564548cb7e1803c4e9a0cbac28d72faa
```

Staging was open to voters, so step 1 exercised the open case only: the closed-project limit of the maintenance page
(an anonymous visitor of a project closed to voters is not answered `underMaintenance`) was not exercised on staging.

### Step 1: the maintenance page on and off, 06:32:22Z

```
health_before=200
maintenance_on_exit=0
MAINTENANCE_ON=yes
maintenance_changed=yes
MAINTENANCE_SERVED_EN=true
MAINTENANCE_SERVED_SIGNIN=true
health_during=200
maintenance_off_exit=0
MAINTENANCE_OFF=yes
MAINTENANCE_SERVED_EN_AFTER=false
MAINTENANCE_SERVED_SIGNIN_AFTER=false
health_after=200
```

The page is read from the settings embedded in the served HTML (`MAINTENANCE_SERVED_*`), not from its title: plan
210-04 measured that the server-rendered title carries no maintenance suffix (`A4_TITLE_IN_SSR=no`,
`A4_SETTINGS_IN_SSR=yes`).

### Step 2: the rollback by digest and its restore, 06:32:26Z, resumed 06:42:53Z

The first attempt stopped before any apply:

```
rollback_plan_exit=1
GATE_FAIL step=2 reason=rollback-plan
```

The workstation's terraform was the Intel build, and the Intel AWS provider it starts did not answer within
terraform's 60-second plugin start limit. The step was resumed with a native arm64 terraform 1.17.2, checksum-verified
against HashiCorp's `SHA256SUMS` and first on the `PATH` for that run only (`init -lockfile=readonly`, no tracked file
changed). The resumed step:

```
RUNNING_DIGEST=sha256:57124ce3cea8122838dcd1d3cbc2752ec3b0ddb81c99149df3d679257b7c53e5
RUNNING_TAG=953763b5564548cb7e1803c4e9a0cbac28d72faa
ROLLBACK_TARGET_SOURCE=registry-newest-other
ROLLBACK_TARGET_DIGEST=sha256:870d63c85747002c122dfca516baca69194af3032b68c1929a703a33ab9a89cf
ROLLBACK_TARGET_TAG=a04debaf82fad82fc99735f670deaa42061f2dc5
rollback_plan_exit=0
ROLLBACK_PLAN_LINE=Plan: 1 to add, 1 to change, 1 to destroy.
rollback_change=delete-create module.frontend.aws_ecs_task_definition.app
rollback_change=update module.frontend.aws_ecs_service.app
ROLLBACK_APPLY_EXIT=0
rollback_stable_exit=0
LOOP_ROLLBACK=requests=189 non_2xx=0 first_utc=2026-12-11T06:43:13Z last_utc=2026-12-11T06:46:45Z
ROLLBACK_BUILD_SERVED=a04debaf82fad82fc99735f670deaa42061f2dc5
ROLLBACK_SECONDS=182
ROLLBACK_APPLIED=yes
restore_plan_exit=2 by=2
restore_change=delete-create module.frontend.aws_ecs_task_definition.app
restore_change=update module.frontend.aws_ecs_service.app
RESTORE_APPLY_EXIT=0
restore_stable_exit=0
LOOP_RESTORE=requests=131 non_2xx=0 first_utc=2026-12-11T06:47:02Z last_utc=2026-12-11T06:49:29Z
RESTORE_BUILD_SERVED=953763b5564548cb7e1803c4e9a0cbac28d72faa
restore_check_plan_exit=0
RESTORE_PLAN=No changes
RESTORE_DONE=yes by=2
```

The rollback to the image of `a04debaf8` took 182 s from the apply to a stable service serving it, with 189 requests
through the public name and none answered other than 2xx; the restore of the running digest served `953763b55` again
after 131 requests, none other than 2xx, and a plan with the recorded digest then showed no changes, so staging's state
and service agree. No `RESTORE_PENDING` line was written.

### Step 3: one client error in CloudWatch and PostHog, 06:49:40Z

```
PROBE=probe-210-xmdoiypmuatv
CLIENT_ERROR_POST=204 header=origin
CW_CLIENT_ERRORS=1
CW_APP=voter
cw_polls=1
PH_EXCEPTION_EVENTS=not-read reason=no-key
```

The record posted with same-origin headers was answered 204 and found once in CloudWatch, grouped under the Voter App,
on the first poll. The PostHog count was not read: no personal API key was available to the sitting (no keychain
item), so whether the same record arrived as an `$exception` event is open. A pending todo carries it
(`2026-12-11-210-staging-posthog-exception-count-not-read.md`). Plan 210-09 read it later the same day: one event
(§ Part 4).

## Part 2: the staging auth checks, 2026-12-11

Attended. Started `2026-12-11T07:55:29Z`, done `2026-12-11T08:03:40Z`.

```
TOOLS_OK=yes
STAGING_HEALTH=200
CHECK4_BANK_SIGN_IN=completed
BUDGET_EMAIL=not-run reason=no-smoke-contestant-email
BUDGET_CODE=not-run reason=no-codes-file
```

- **Check 4, a bank sign-in completes:** completed on staging at step 4 (07:55:29Z), with the operator's own bank
  identity. Staging's identity provider accepts real identities (210-06-SUMMARY: "registration and re-registration
  both sign in").
- **The shared sign-in budget:** neither half ran (08:03:40Z): the email half had no `SMOKE_CONTESTANT_EMAIL` in the
  shell and the code half no codes file. Neither half was settled by phase 207 either (`BUDGET_EMAIL_SETTLED=no`,
  `BUDGET_CODE_SETTLED=no`, `evidence/210-06-before-the-sitting.md`). Whether the auth service counts these sign-ins
  per client or once for the deployment is therefore still unmeasured. No `BUDGET_*_VERDICT` line was written.

## Part 3: the production checks (SC3), 2026-12-11

Attended, from the operator's shell. Started `2026-12-11T08:22:23Z`, stopped once at step 6 before any production
read, resumed at `2026-12-11T08:31:49Z`, done `2026-12-11T08:32:12Z`.

The first attempt:

```
PRODUCTION_REF_SHA8=40c4a146
ENV_ASKED=SUPABASE_ACCESS_TOKEN,PGPASSWORD
ENV_DERIVED=PGHOST,PGUSER,PGPORT,PGDATABASE,SUPABASE_PUBLISHABLE_KEY
PG_REF_OK=yes
SUPABASE_NAMES_OK=yes
PG_READ_ONLY=off
GATE_FAIL step=6 reason=pg-not-read-only
```

The session pooler did not pass `PGOPTIONS` on, so the session's `default_transaction_read_only` read `off` and the
gate stopped the part before its first production read. `849cf22e7` makes every production psql session set
`default_transaction_read_only = on` as its first command; the resumed part:

```
PRODUCTION_REF_SHA8=40c4a146
PG_REF_OK=yes
SUPABASE_NAMES_OK=yes
PG_READ_ONLY=on
AWS_REACHABLE=yes
PROBE_UPSTREAM_COMMIT=6530591f2aac4979575353faa2d7844799ac785e
DOWNSTREAM_COMMIT=c44df81ff3fc038da2ac7bf7894b4bbf0502254a
PROBE_EXIT=1
PROBE_PASSED=22
PROBE_FAILED=rows.read-whole
CHECK1_STATUS=401
CHECK1_RESULT=refused
SETTINGS_CHECK_EXIT=0
ACCESS_CALLER_MAX=30
DEFAULT_LOCALE=fi
APP_NAME_OVERRIDE=absent
LOG_READ=failed
BASE_LOCALE_LINES_30D=not-read
LAUNCH_READ_EXIT=0
LAUNCH_CONTESTANT_APP=true source=stored
LAUNCH_CONTESTANT_EDITING=open source=default
LAUNCH_UNDER_MAINTENANCE=false source=default
LAUNCH_CANDIDATE_REGISTRATION_MODES=identity_provider source=stored
LAUNCH_OPEN_FOR_VOTERS=false
PRODUCTION_WRITES=none
```

Each line read:

- **The conformance probe (runbook check 1, step 7, 08:32:01Z):** 22 checks passed and one failed, `rows.read-whole`.
  It is not version skew: it names neither a function nor a migration. The check reads the root's project's
  nominations with the publishable key and needs more than 1000 of them, read whole; a project closed to voters
  (`LAUNCH_OPEN_FOR_VOTERS=false`) answers no row to that key, and the check's own finding for that case says the
  project may be closed or hold no nominations. The finding's text was not recorded, so which of its cases answered is
  not on record. The check can pass only once the production project is open to voters with its nominations imported:
  a pending todo carries the re-run (`2026-12-11-210-production-probe-rows-read-whole.md`).
- **The identity callback refuses a wrong secret (runbook check 2, the todo's check 1, step 8, 08:32:09Z):** `401`,
  `{"result":"refused"}`.
- **The deployment settings (runbook check 3, step 9, 08:32:10Z):** exit 0, `access_caller_max=30`.
- **The default locale (runbook check 4, step 10, 08:32:10Z):** `fi`.
- **The app name's translation override (runbook check 5, step 10):** absent. The account-access mails of the
  production project therefore do not carry the deployment's name until `translationOverrides['dynamic.appName']` is
  set (the phase-203 hand-off to the downstream workstream). A pending todo carries it
  (`2026-12-11-210-production-app-name-override-absent.md`).
- **The start-up log (runbook check 6, step 10):** not read. The AWS session reached the account
  (`AWS_REACHABLE=yes`) but the read of the production log group failed; whether the session lacked access to it or
  the group's name differs is not on record. A pending todo carries it
  (`2026-12-11-210-production-start-up-log-not-read.md`).
- **The launch state (runbook check 7, step 11, 08:32:12Z):** the Contestant App is open (`contestantApp=true`,
  stored), editing open by default, maintenance off by default, registration through the identity provider only, and
  the project closed to voters. The runbook's first step before launch, closing the Contestant App until launch day
  (operator decision 210-Q4), had not been taken at the time of the read. It is the operator's hand step and is only
  reported here.
- **Writes:** none (`PRODUCTION_WRITES=none`): every production session was read-only, the probe's psql included.

## Part 4: the rehearsal's client error in PostHog (SC2), 2026-12-11

The lines the sitting script's part `exception-count` (step 12) appended to a copy of the committed record outside
the repository, three runs in all:

```
part=exception-count started=2026-12-11T15:11:20Z
UNATTENDED=yes secrets_from_file=3 secrets_derived=none
step12_date=2026-12-11T15:11:20Z
PH_PROBE=probe-210-xmdoiypmuatv
PH_SINCE=2026-12-11T06:48:40Z
PH_UNTIL=2026-12-11T07:49:40Z
posthog_read_exit=1
PH_EXCEPTION_EVENTS=not-read reason=ph_query_status=403
GATE_FAIL step=12 reason=posthog-read-failed
part=exception-count started=2026-12-11T15:17:37Z
UNATTENDED=yes secrets_from_file=3 secrets_derived=none
step12_date=2026-12-11T15:17:37Z
PH_PROBE=probe-210-xmdoiypmuatv
PH_SINCE=2026-12-11T06:48:40Z
PH_UNTIL=2026-12-11T07:49:40Z
posthog_read_exit=1
PH_EXCEPTION_EVENTS=not-read reason=ph_query_status=403
GATE_FAIL step=12 reason=posthog-read-failed
part=exception-count started=2026-12-11T15:23:09Z
UNATTENDED=yes secrets_from_file=3 secrets_derived=none
step12_date=2026-12-11T15:23:09Z
PH_PROBE=probe-210-xmdoiypmuatv
PH_SINCE=2026-12-11T06:48:40Z
PH_UNTIL=2026-12-11T07:49:40Z
posthog_read_exit=0
PH_EXCEPTION_EVENTS=1
step12_done=yes
part=exception-count done=2026-12-11T15:23:10Z
```

Read by the orchestrator at top level (`PH_READ_BY=orchestrator`, `evidence/210-09-posthog-read.md`), unattended from
the staging secrets file, which was not opened. The window is fixed by the record: step 3's
`step3_date=2026-12-11T06:49:40Z` minus 60 s to plus 3600 s, the same in every run. The first two runs (15:11:20Z,
and 15:17:37Z with `--from 12` after the operator changed the key) were answered 403: the personal API key lacked
the query permission, so each stopped at its gate (`posthog-read-failed`, exit 3) and recorded no count. The third
run (15:23:09Z, `--from 12`, after the operator fixed the key) counted one `$exception` event for
`probe-210-xmdoiypmuatv`, exit 0. The record posted at step 3 therefore arrived in staging's PostHog as an
`$exception` event carrying its build as `clientBuild`, so SC2's PostHog half holds, and the exception-count query
has answered on a real PostHog for the first time.

## The local checks (plan 210-04), 2026-12-08

From `evidence/210-04-local-checks.md` (22:39Z to 22:53Z):

```
CHECK2_STATUS=401
CHECK2_RESULT=refused
CHECK2_LOG_NAMES_VARIABLE=0
CHECK2_UNIT=pass
CHECK3_UNIT=pass
CHECK3=superseded-by-start-up-rule
```

- **The todo's check 2** (the function secret unset answers `500 configuration`) could not be observed on the local
  stack: its edge runtime carries the secret and refused a wrong header with `401`. It rests on
  `serverCredential.test.ts` and on the function's step 0 (operator decision 210-04-A).
- **The todo's check 3** (the frontend variable unset) is superseded: with an identity provider configured the
  frontend server refuses to start without `IDENTITY_CALLBACK_SERVER_SECRET`, which `requiredEnv.test.ts` pins
  (operator decision 210-Q2).

## The capacity figure (D-96)

From `evidence/210-06-before-the-sitting.md`: `SOURCE=207-12-session-2.md`, `figure_sessions_per_minute=75`,
`BOUND=unnamed`, `PEAK_MET=yes figure=75 peak=50`, `SERVED_BUILD=953763b5564548cb7e1803c4e9a0cbac28d72faa`, measured
2026-12-09. Re-checked by plan 210-07: no session file of phase 207 is newer than `207-12-session-2.md`, and the
figure on the page is that file's.

```
CAPACITY=filled
CAPACITY_RECHECK=unchanged
```

## Phase 207's items routed here

Operator decision 207-15-A routed seven todos to this phase's sitting: `2026-12-09-a11y-08-c16-…`, `…-c17-…`,
`…-c18-…`, `…-c19-…`, `2026-12-09-c20-served-column-walk-…`, `2026-12-10-207-d85-dashboard-values.md` and
`2026-12-10-207-portrait-cache-lifetime-on-delete.md`. The sitting's record holds no line for any of them: none was
walked or read, so each stays pending as it was.

## The approval (SC4)

```
APPROVAL=approved
APPROVAL_DATE=2026-12-11
APPROVAL_HEAD=4c6ec4f64778858efbb685ccddd2dc4c8b4055a5
```

The operator's words, in their own message in the main session on 2026-12-11, after the page, its sections and the
findings above were shown:

> approve

### The re-approval of the corrected runbook, 2026-12-11

```
REAPPROVAL=approved
REAPPROVAL_DATE=2026-12-11
REAPPROVAL_HEAD=98ff102ae8bf8681dff989d5a3f468707646729b
CMD_HASH_APPROVAL=68f99610d0782ac12d75def50a3e424b334d73661030e58827fd416b5c0a8191
CMD_HASH_SHOWN=3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420
```

What changed since the approval above: WR-04, the project id exported before the production checks and checks 4 and
5 bound to it; WR-03, the rollback's running digest read with its status on its own line; WR-05, the budget bullet
now saying the sign-in budget is not yet measured (prose); and the PostHog outcome sentence (prose,
`PH_EXCEPTION_EVENTS=1`). `CMD_HASH_SHOWN` equals `CMD_HASH_FIX` of `evidence/210-08-command-changes.md`.

The operator's words, in their own message in the main session on 2026-12-11, after the command diff, the budget
bullet before and after and the PostHog outcome were shown (`evidence/210-10-reapproval.md`):

> approve
