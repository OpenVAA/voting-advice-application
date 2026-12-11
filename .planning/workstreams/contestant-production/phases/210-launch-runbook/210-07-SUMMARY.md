---
phase: 210-launch-runbook
plan: 07
subsystem: operations
tags: [launch-runbook, evidence, docs, ops-04, full-suite-e2e, phase-close]
status: complete

requires:
  - phase: 210-06
    provides: "the sitting's record of all three parts and the operator's approval of the runbook"
provides:
  - "evidence/210-session.md: the sitting from its record lines, each part dated, the approval quoted with its date"
  - "dated staging observations in the runbook, the operations page and the authentication page's residual"
  - "the database skill's line on infra/scripts/contestant-access.sql"
  - "the pre-launch todo, OPS-04, STATE and VALIDATION set from what the sitting showed"
  - "evidence/210-07-full-run.md: the phase's green full-suite run 210-full-5, 1018/1018, reconciled against 207-final-full-5"
affects: [phase-210-verification, launch]

actuals:
  tokens: 22800
  tasks: 3
  commits: 4
plan_head_before: 8b77e7dbd7f243c1a5323c2220e320f636381389
plan_head_after: be1cefc42a573e9baeda6c2de98663db99518635
requirements-addressed: [OPS-04]
requirements-completed: []

key-files:
  created:
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session.md
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-07-full-run.md
    - .planning/todos/pending/2026-12-11-210-staging-posthog-exception-count-not-read.md
    - .planning/todos/pending/2026-12-11-210-production-app-name-override-absent.md
    - .planning/todos/pending/2026-12-11-210-production-start-up-log-not-read.md
    - .planning/todos/pending/2026-12-11-210-production-probe-rows-read-whole.md
    - .planning/todos/pending/2026-12-11-210-confirm-page-press-before-hydration.md
  modified:
    - apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md
    - apps/docs/src/routes/(content)/developers-guide/deployment/operations/+page.md
    - apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md
    - .claude/skills/database/rls-policy-map.md
    - tests/tests/fixtures/contestant/authConfirmPage.fixture.ts
    - tests/tests/utils/mailedLink.test.ts
    - .planning/todos/pending/2026-11-20-189-pre-launch-auth-checks-on-the-production-project.md
    - .planning/workstreams/contestant-production/REQUIREMENTS.md
    - .planning/workstreams/contestant-production/STATE.md
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/210-VALIDATION.md
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/210-OPERATOR-DECISIONS.md

decisions:
  - "210-07-A: three false statements of the approved runbook corrected in prose and a dated pooler read-only sentence added; no command and no **When:** line changed (fenced-block hash equal at APPROVAL_HEAD and HEAD)"
  - "210-07-B: OPS-04 stays Pending until the rehearsal's $exception count is read in PostHog; the pre-launch auth todo stays pending because the sign-in budget was not run"
  - "210-07-C: the confirm-page race found by the full runs is fixed in the E2E fixture (press only after hydration); the product's pre-hydration press is a todo, not changed"

metrics:
  started: 2026-12-11T09:10:27Z
  completed: 2026-12-11T11:40:00Z
  duration: "about 2 h 30 min (about 2 h 10 min of it E2E runs)"
---

# Phase 210 Plan 07: The sitting on record and the phase's full run, Summary

The 2026-12-11 sitting is now on record from its record lines, with the operator's approval quoted and dated. The
docs carry what staging showed, each observation dated. OPS-04 stays Pending, with its one unread item named. The
phase ends on a complete green full-suite run, `210-full-5`: 1018 of 1018 at `c9e7db150`, with no project moved
against `207-final-full-5`.

## Commits

| Task | Commit | What |
|---|---|---|
| 1 | `1d0c1ecec` | `evidence/210-session.md`, the runbook's dated observations and corrections, the operations page's rollback sentence, the authentication page's budget residual, the database skill's line |
| 2 | `ab2197aa6` | the pre-launch todo's dated section and the four new todos, the OPS-04 row, STATE's carried bullet, VALIDATION |
| 3 (fix) | `c9e7db150` | `pressContinue` waits for the confirm page's hydration; the `openMailedLink` unit test's fake page answers the wait |
| 3 | `be1cefc42` | `evidence/210-07-full-run.md`, decision 210-07-C, the confirm-page todo, VALIDATION complete |

## What the plan established

- **The sitting.** `evidence/210-session.md` records three parts, all dated 2026-12-11:
  - the staging rehearsal (steps 0 to 3);
  - staging-auth;
  - the production part, by `PRODUCTION_REF_SHA8=40c4a146` only.

  It also holds 210-04's local checks of 2026-12-08, `CAPACITY=filled` and `CAPACITY_RECHECK=unchanged`, and the
  seven 207 todos routed to the sitting, none of them walked. It ends with `APPROVAL=approved`,
  `APPROVAL_DATE=2026-12-11`, `APPROVAL_HEAD=4c6ec4f64…` and the operator's words quoted.
- **The approved runbook is unchanged where it counts.** The fenced blocks and the `**When:**` lines hash the same at
  `APPROVAL_HEAD` as at HEAD: `fc5f63b7…` strict, `68f99610…` with indented fences. The edits are dated
  observations plus the three prose corrections of decision 210-07-A.
- **The sign-in budget residual.** Neither half was run on staging, so the authentication page says the question
  stays open and that a deployment treats the budget as shared until it is measured. It names the two remedies.
- **OPS-04 is Pending.** SC1, SC3 and SC4 have evidence. SC2's `$exception` count in PostHog was not read
  (`PH_EXCEPTION_EVENTS=not-read reason=no-key`), so the row names that item, under decision 210-07-B. The item line
  stays unticked, and `requirements.mark-complete` was not run.
- **The full run.** `210-full-5` passed 1018 of 1018, with wrapper exit 0, no void marker and restore ok. Expected
  1018 is `207-final-full-5`'s 1018 plus 0, and 1021 tests are listed minus 3 `_probes`. All 138 projects are
  unchanged. `evidence/210-07-full-run.md` has the record, the gates and the four kept red runs.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The confirm page was pressed before hydration in the E2E fixture**
- **Found during:** Task 3. `invitation-landing.spec.ts:104` failed in `210-full-2` and in `210-full-4`.
- **Issue:** Continue was pressed while the page's modules were still loading. The form posted natively, the action
  spent the link, and the hydrating router's start cancelled the redirect chain, so the browser stayed on
  `/auth/confirm`. This is diagnosed from the `210-full-4` trace alone and was not reproduced in isolation.
- **Fix:** `pressContinue` now first waits for the post-navigation focus reset (`waitForNavigationFocusReset`), the
  helper's documented sign of hydration. The unit test's fake page answers that wait. The product side is todo
  `2026-12-11-210-confirm-page-press-before-hydration.md`, under decision 210-07-C.
- **Files modified:** `tests/tests/fixtures/contestant/authConfirmPage.fixture.ts`,
  `tests/tests/utils/mailedLink.test.ts`
- **Commit:** `c9e7db150`

**2. [Rule 3 - Blocking] The E2E wrapper had no secret key in this checkout**
- **Found during:** Task 3. `210-full` exited 4 before any spec ran.
- **Issue:** this checkout has no root `.env`, and the orchestrator forbids reading one.
- **Fix:** as in 207-12, a scratchpad runner exported `.env.example`'s 31 assignments plus the local stack's URL and
  two keys, taken from `supabase status -o env` with no value printed. With only the URL and the keys
  (`210-full-2`), `voter-pageview-only` failed on the missing `ANALYTICS_PROVIDER=log`, so the runner gives the whole
  `.env.example` environment.
- **Files modified:** none in the repository.

**3. [Rule 3 - Blocking] `yarn test:unit` turbo task red on a missing SUPABASE_URL**
- **Found during:** the Task 3 gates.
- **Issue:** dev-seed's integration file reports `SUPABASE_URL is unset` while a local stack answers. Turbo's strict
  env mode passes no such value in this checkout.
- **Fix:** the parts were run directly with the stack's values, and all exited 0: dev-seed 1290, `assert:unit-coverage`,
  `test:unit:tests` 536 and `test:unit:infra` 968. Nothing was changed.

### Other notes

- **`other_uuids=1` in Task 1's verify** is an artefact of grepping two files at once: grep prefixes each match with
  its file name. Counted with `grep -oh`, the evidence and the docs hold 0 uuids other than staging's project id.
- **`lint:check` and `format:check` red from residue only:**
  - `apps/docs/src/lib/navigation.config.ts` is another agent's uncommitted change, with 208 `quotes` errors.
  - `frontend/.svelte-kit/` is untracked and holds 1639 files.
  - `typecheck:tests` gives the 11 known `Buffer`/`Uint8Array` errors of `deferred-items.md`.
  - Every other part of the chain exited 0.
- **Run `210-full-3`** was red from a host Wi-Fi link flap (`net::ERR_NETWORK_CHANGED` at 09:56:15Z, matching
  `configd` and `mDNSResponder` log lines), not from the tree. It was kept and the suite run again.
- **The `contestant-journey` timeout of `210-full-2`** is attributed to host load by judgement, not by measurement.
  The load average stood at 25, and steps that take 1 s took 10 s. It passed in runs 3, 4 and 5.
- **Killing a stray process was refused.** An orphaned `terraform-provider-aws` in `infra/envs/staging/aws` had used
  about one core for about 5 h. The auto-mode classifier refused killing it, so it was left alone and the runs were
  made beside it.

## Operator decisions

Three decisions are recorded in `210-OPERATOR-DECISIONS.md`: 210-07-A (the prose corrections of the approved page),
210-07-B (OPS-04 Pending, the pre-launch todo pending) and 210-07-C (the fixture fix, and the product's early press
as a todo). Each states how to reverse it.

## Hand-off to the orchestrator

- **CI evidence run.** The phase-end CI evidence run must show the `sql-lint` job's new step,
  `bash infra/scripts/check-contestant-access.sh`, green. It passed locally (`contestant_access_check=pass`). This
  plan pushed nothing.
- **`LAUNCH_CONTESTANT_APP=true` is stored on production.** The operator's closing step of the sitting was not taken
  in this plan.
- **Open items:**
  - The seven 207 todos routed to the sitting are still pending and were not walked.
  - Five todos are new:
    - the staging PostHog `$exception` count;
    - the production `APP_NAME_OVERRIDE`, absent;
    - the production start-up log, not read;
    - the production probe's `rows.read-whole`;
    - the confirm page's early press.
  - The pre-launch auth todo is still pending (the budget halves, the `rate_limit_verify` sizing, the
    `Sb-Forwarded-For` check).

## Known Stubs

None.

## Threat Flags

None. The fixture change adds no network endpoint, auth path or schema change.

## Self-Check

## Self-Check: PASSED

- The seven created files exist: `evidence/210-session.md`, `evidence/210-07-full-run.md` and the five new todos.
- `git merge-base --is-ancestor` finds all four commits: `1d0c1ecec`, `ab2197aa6`, `c9e7db150` and `be1cefc42`.
- `tests/e2e-runs/210-full-5` holds no `VOID-host-suspend.txt`, and its wrapper exit is 0.
- `e2e-evidence.mjs` reports total 1018, passed 1018, failed 0, flaky 0, skipped 0, didNotRun 0.
- The plan's verify: `Expected: 1018` is present, and `totals_exit=0`.
