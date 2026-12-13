---
phase: 210-launch-runbook
plan: 06
subsystem: operations
tags: [operator-session, launch-runbook, capacity, staging-rehearsal, production-read-only, approval]
status: complete

requires:
  - phase: 210-03
    provides: "the runbook page with the capacity marker"
  - phase: 210-05
    provides: "evidence/210-session.sh with its staging-auth and production parts, self-test and guide"
provides:
  - "the runbook's capacity section filled from 207-12-session-2 (75 sign-in sessions a minute, a lower bound)"
  - "evidence/210-06-before-the-sitting.md: the capacity source lines and BUDGET_FLAG=both"
  - "evidence/210-session-record.txt: the record of all three parts, checked for secrets and production identifiers"
  - "the operator's approval of the runbook (SC4)"
affects: [210-07]

actuals:
  tasks: 3
  commits: 7
plan_head_before: 2073237611b37d58efda82551868af92f650d8e4
plan_head_after: 4c6ec4f64778858efbb685ccddd2dc4c8b4055a5
requirements-addressed: [OPS-04]
requirements-completed: []

key-files:
  created:
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-06-before-the-sitting.md
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session-record.txt
  modified:
    - apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session.sh
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session-selftest.sh
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session-guide.md
    - apps/frontend/src/lib/contestant/components/termsOfUse/TermsOfUseForm.svelte
    - apps/frontend/src/lib/contestant/components/termsOfUse/TrackingOptOut.svelte
    - apps/frontend/src/routes/contestant/login/+page.svelte
---

# Phase 210 Plan 06: The launch sitting — Summary

The runbook carries the measured capacity, the sitting's three parts are on record from one day (2026-12-11), and the operator approved the runbook as the launch procedure of `nuorten-2027`.

## Task Commits

| Task | Commit | What |
| --- | --- | --- |
| 1 | `747e6b720` | The capacity figure from `207-12-session-2.md` and the budget halves (executor) |
| 2 | `108a552b6` | Deviation: the production part asks at the terminal for what the shell lacks |
| 2 | `849cf22e7` | Deviation: every production psql session opens read-only, through a session pooler too |
| 2 | `4c6ec4f64` | The sitting's record |
| UAT | `6e39f2e3d`, `7bc9c02d2` | The operator's two UAT notes (see below) |

## Task 1

- `CAPACITY=filled` from `207-12-session-2.md` (session 1 had `LOAD06_NEEDED=yes`; session 2 closed it): 75 sign-in sessions a minute on staging, 2026-12-09, build `953763b55`, a lower bound (`BOUND=unnamed`), against a peak of 50 a minute, met.
- `BUDGET_EMAIL_SETTLED=no`, `BUDGET_CODE_SETTLED=no`, `BUDGET_FLAG=both`. `SELFTEST_EXIT=0`.

## Task 2: the sitting

`RESTORE_DONE=yes`, no `RESTORE_PENDING`. Two stops, each resumed with `--from`:

- **Rehearsal, step 2 (`rollback-plan`), before any apply.** The workstation's terraform is the Intel build; the Intel AWS provider it starts did not answer within terraform's 60-second plugin start limit (the same binary started from a native parent serves in about a second). The rehearsal resumed with a native arm64 terraform 1.17.2 (checksum-verified against HashiCorp's SHA256SUMS, kept in the session scratch, first on the PATH for that run only; `init -lockfile=readonly`, no tracked file changed). It was run by the orchestrator at top level from the secrets file, under the standing rule, with `AWS_PROFILE=AdministratorAccess-471112560111` after the operator renewed SSO.
- **Production, step 6 (`pg-not-read-only`), before any production read.** The session pooler does not pass `PGOPTIONS` on, so `default_transaction_read_only` read `off`. Fixed in `849cf22e7`; the resumed run read `PG_READ_ONLY=on`.

Results:

| Part | Lines |
| --- | --- |
| rehearsal | `MAINTENANCE_ON=yes`, `MAINTENANCE_OFF=yes`; `ROLLBACK_APPLIED=yes` (182 s, 189 requests, 0 non-2xx), `RESTORE_BUILD_SERVED=953763b…`, `RESTORE_PLAN=No changes`; `CLIENT_ERROR_POST=204`, `CW_CLIENT_ERRORS=1`, `PH_EXCEPTION_EVENTS=not-read reason=no-key` |
| staging-auth | `CHECK4_BANK_SIGN_IN=completed` (with the operator's real Bank ID: staging accepts real identities, registration and re-registration both sign in); `BUDGET_EMAIL=not-run reason=no-smoke-contestant-email`, `BUDGET_CODE=not-run reason=no-codes-file` |
| production | `PG_REF_OK=yes`, `PG_READ_ONLY=on`, `PROBE_EXIT=1` (`PROBE_PASSED=22`, `PROBE_FAILED=rows.read-whole`), `CHECK1_STATUS=401` refused, `SETTINGS_CHECK_EXIT=0`, `ACCESS_CALLER_MAX=30`, `DEFAULT_LOCALE=fi`, `APP_NAME_OVERRIDE=absent`, `LOG_READ=failed`, `BASE_LOCALE_LINES_30D=not-read`, launch state read, `PRODUCTION_WRITES=none` |

The record's checks before commit: secret-pattern count 0, `ref_words=0`, `other_uuids=0`.

## Task 3: the approval (SC4)

APPROVAL=approved
APPROVAL_DATE=2026-12-11
APPROVAL_HEAD=4c6ec4f64778858efbb685ccddd2dc4c8b4055a5

The operator's words, in their own message in the main session, after the page, its sections and the findings above were shown:

> approve

## Deviations from Plan

1. **The production part asks for its environment** (`108a552b6`), at the operator's request: the access token and database password without echo, the pooler host and user, port, database and publishable key derived from the token through the Management API (each asked when it does not answer), an AWS profile asked when no session answers. Names only are recorded (`ENV_ASKED`, `ENV_DERIVED`). New self-test scenario.
2. **Read-only through a session pooler** (`849cf22e7`): the session's first command sets `default_transaction_read_only = on`; the probe's psql gets the same through `PROBE_PSQL`. The self-test's psql stub now models a pooler that drops startup options. Self-test: 38 scenarios, 399 checks, all passing.
3. **UAT notes from the operator** during the sitting, fixed at once: the terms-of-use and usage-data checkbox lines stretch to the container's width (`6e39f2e3d`); "Sign in with Bank ID" is a ghost button, not a primary one (`7bc9c02d2`). Prettier and ESLint clean; no browser run yet. Plan 07's full run covers them (they touch the login, terms-of-use and identity-provider pages the contestant specs drive).

## Notes for plan 07

- Findings for the docs and follow-ups: the probe's `rows.read-whole`; `APP_NAME_OVERRIDE=absent` on production; `LOG_READ=failed` (the AWS session did not reach the production log group, or the group name differs); both budget halves not run, so whether the sign-in budget is shared stays open; the PostHog count not read (no keychain item); staging's bank sign-in takes real identities, which the runbook's wording about test identities should match; an Intel terraform on Apple silicon cannot start the AWS provider in time, so the runbook's hand plans need a native terraform.
- The runbook's PGOPTIONS-based read-only statements, if any, should name the in-session `set` that a session pooler requires.

## Self-Check: PASSED

- `grep -c capacity-figure-pending` on the page: 0.
- The record holds `part=rehearsal`, `part=staging-auth` and `part=production` lines, `RESTORE_DONE=yes`, `PRODUCTION_WRITES=none`; pattern count 0, `ref_words=0`, `other_uuids=0`.
- `APPROVAL=approved` with its date and the operator's words.
