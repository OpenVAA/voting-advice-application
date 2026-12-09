---
phase: 207-portrait-caching-and-election-scale-load
plan: 12
subsystem: load-test-and-hosted-auth-settings
tags: [load-06, gap-closure, operator-sitting, staging, supabase-auth, rate-limits, terraform, k6, e2e-full-run]
status: complete
requires: ["207-10", "207-11", "207-14"]
provides:
  - "evidence/207-12-full-run.md: the phase's full-suite run, tests/e2e-runs/207-final-full-3, 1018/1018 at c07971dfe, deltas +0 against 206-full"
  - "evidence/207-12-session-2.md: session 2 on staging; rate_limit_token_refresh 600 applied through the staging Supabase root and read back; PEAK_MET=yes figure=75 peak=50, 0 refused sign-ins at every step; staging restored and torn down"
  - "LOAD-06 complete in REQUIREMENTS; VALIDATION manual row green, session-2 line, rows 207-10-01 to 207-12-03"
  - "infra/envs/staging/supabase/README.md: dated observation of the token-limit apply"
  - "session-script fixes 0be5d3180 (step 5 records the create error, pre-cleans load accounts) and 37e6e5e18 (step 9 balances removals across resumes on the read-back, records its errors); self-test 48 scenarios"
affects: ["207-13 (the CI evidence run, at HEAD after this plan)", "210-06 (capacity source: evidence/207-12-session-2.md)"]
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-12-full-run.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-12-session-2.md
  modified:
    - .planning/workstreams/contestant-production/REQUIREMENTS.md
    - .planning/workstreams/contestant-production/STATE.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-VALIDATION.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-OPERATOR-DECISIONS.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1.sh
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1-selftest.sh
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1-guide.md
    - infra/envs/staging/supabase/README.md
tech-stack:
  added: []
  patterns:
    - "a sitting that bulk-writes hosted Auth accounts pre-cleans on resume and balances its removals on the read-back, not on per-attempt counts"
key-decisions:
  - "LOAD-06 is met at session 2: rate_limit_token_refresh 600 on staging, figure 75 signed-in sessions a minute against the assumed peak of 50, no refused sign-in at any step"
  - "BOUND stays unnamed with PEAK_MET=yes: the figure is a lower bound (the highest step tested, MAX_RATE=75, met every threshold)"
  - "Staging Auth's admin-API failures under sustained admin writes (network errors, one 503) are an observation for phase 210, not a LOAD-06 bound"
  - "Two workstation leftovers outside apps/docs (tests/node_modules, root frontend/) count as gate residue (207-12-A); the full run gets the .env.example environment without writing a .env (207-12-B)"
requirements-completed: [LOAD-06]
metrics:
  started: 2026-12-09T12:55Z
  completed: 2026-12-09T20:32Z
  duration: about 7 h 40 min wall clock (full run about 50 min; session 2 13:53Z to 20:24Z with seven resumes)
actuals:
  tokens: 15800
  tasks: 3
  commits: 4
plan_head_before: c07971dfe543a922981ad97c1918d371ada0cf51
plan_head_after: 29b551e4d4fab30c3e49e5fe0d8ddcce4cf3d80e
---

# Phase 207 Plan 12: The phase's full run and session 2 on staging: LOAD-06 met at 75 sign-ins a minute Summary

**Staging's Auth token limit went from 150 to 600 per 5 minutes through the staging Supabase root, and the same
candidate load test on the same served application then signed in every session at every step.** Session 2 measured
75 signed-in sessions a minute against the assumed peak of 50, with 0 refused sign-ins at every step. Session 1 had
been refused above about 30 a minute. The build it deployed (snapshot `953763b55`) is the tree of the phase's green
full run: `207-final-full-3`, 1018/1018 at `c07971dfe`. LOAD-06 is complete.

## Tasks

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 (tracer) | The phase-end gates and the full-suite run on the tree session 2 deploys | `aa3e9942b` | `evidence/207-12-full-run.md`, `STATE.md`, `207-OPERATOR-DECISIONS.md` (207-12-A, 207-12-B) |
| 2 (checkpoint, orchestrator) | Session 2 on staging, unattended, reply bound as `207-12-2` | `0be5d3180`, `37e6e5e18` (session-script fixes during the sitting) | `evidence/207-session-1.sh`, `evidence/207-session-1-selftest.sh`, `evidence/207-session-1-guide.md` |
| 3 | Session 2's evidence, the LOAD-06 decision, the VALIDATION rows and the runbook observation | `29b551e4d` | `evidence/207-12-session-2.md`, `REQUIREMENTS.md`, `207-VALIDATION.md`, `infra/envs/staging/supabase/README.md` |

## Task 1: the full run

- **Gates on `c07971dfe`.** These exited 0: build, `test:unit`, `terraform fmt`, the module init and test (17 passed),
  the candidate self-test (`cases=35 failed=0`) and the session self-test. `lint:check` and `format:check` were red
  only from residue: the `apps/docs` files and two workstation leftovers (207-12-A). Each was green without its
  residue.
- **Expected total.** 1018 = `206-full` 1018 + 0. `--list` gave `LISTED_TOTAL=1018`, and no file under `tests/` has
  changed since `d8666e2dd`.
- **The runs.**
  - `207-final-full`: wrapper exit 4, no `SUPABASE_SECRET_KEY`; no spec ran.
  - `207-final-full-2`: red, 489 passed, 1 failed, 528 did not run. `voter-pageview-only` failed because the run's
    environment lacked `ANALYTICS_PROVIDER=log`. The root cause was the environment (207-12-B), not the tree.
  - `207-final-full-3`: **green**. 1018/1018, wrapper exit 0, no void marker, restore ok, every project equal to its
    `--list` count (`PROJECTS_EQUAL_TO_LIST=yes`).
  - The two failed runs are kept and not counted.
- **Deltas** against `206-full`: +0 for every project, and no title changed.

## Task 2: session 2 (orchestrator, top level)

The orchestrator bound the reply as attempt `20261209T135314Z.aa3e9942b`, with `SESSION_COMPLETE=yes`,
`PEAK_MET=yes` and `LOAD06_NEEDED=no`. The sitting had seven resumes:

- **One for the AWS SSO token** at step 1.
- **Four at step 5:**
  - network errors, once with a host sleep and once with a network drop;
  - one unrecorded create failure, fixed by `0be5d3180`;
  - one Auth-admin 503.
- **Two at step 9:**
  - an unrecorded teardown failure;
  - an unbalanced count, 11 accounts removed uncounted, fixed by `37e6e5e18`.

The table in `evidence/207-12-session-2.md` gives each one. Both fixes are confined to `.planning/`, so the served
tree did not change and no full run was repeated.

## Task 3: evidence and decision

- **`evidence/207-12-session-2.md`.** It follows `207-09-session-1.md`'s shape and contains:
  - the command and the attempts table;
  - the record lines by step, verbatim, leaving out only the generator log's home path;
  - the served tree, re-run here: `git diff --quiet` exits 0 for `aa3e9942b` against `953763b55`, for `c07971dfe`
    against `aa3e9942b`, for `c07971dfe` against `953763b55`, and for `c07971dfe` against `37e6e5e18`, all outside
    `.planning/`; the snapshot has 0 `.planning` files;
  - the auth-limit lines;
  - the per-step table;
  - the clean-up;
  - the observation about the admin API;
  - the decision and `SECRET_GREP_COUNT=0`.
- **REQUIREMENTS.** `- [x] **LOAD-06**`, traceability `Complete (session 2: PEAK_MET=yes figure=75 peak=50; …)`.
- **VALIDATION.**
  - the manual row is ✅;
  - a `**Session 2 (2026-12-09, plan 12):**` line was added;
  - ten per-task rows were added: `207-10-01`, `207-10-02`, `207-11-01` to `207-11-03`, `207-14-01`, `207-14-02` and
    `207-12-01` to `207-12-03`.
- **Staging runbook.** It has one dated row in § Observations: the one-change plan from 150 to 600, apply exit 0,
  `No changes`, a read-back of 600, the other limits unchanged, and the admin-API failures. The row names no plan or
  decision id, and `prettier --check` exits 0.
- **(d).** No code fix was made outside `.planning/` during Task 2. No targeted or full rerun was needed.

## Verification

| Check | Result |
|---|---|
| Task 1 verify (`206-run-check.py --green` + six project counts, `PROJECTS_EQUAL_TO_LIST=yes`, `E2E_FULL_HEAD`, STATE line) | passed at Task 1 (`aa3e9942b`) |
| Task 2 verify (`attempt.sh bound 207-12-2 OPERATOR_REPLY plan=207-12 task=2`, record `SESSION_COMPLETE=yes`) | `TASK2_VERIFY_OK` (orchestrator) |
| Task 3 verify (decision lines, `AUTH_LIMIT_READBACK_OK=yes`, secret grep 0, REQUIREMENTS and VALIDATION matching `PEAK_MET=yes`, README row) | `TASK3_VERIFY_OK` |
| Secret-pattern grep over the record file | 0 |
| `git diff --quiet c07971dfe HEAD -- . ':!.planning'` before Task 3's commit (at `37e6e5e18`) | exit 0 |
| After Task 3: `git diff --name-only c07971dfe HEAD -- . ':!.planning'` | `infra/envs/staging/supabase/README.md` only (a docs row) |
| Served application unchanged between session 1's build and session 2's: `git diff --quiet a04debaf8 953763b55 -- apps/frontend apps/supabase packages ':!packages/dev-seed'` | exit 0 |
| Session self-test at HEAD | exit 0, `ALL 48 SCENARIOS PASSED (468 checks)` |
| `yarn prettier --check infra/envs/staging/supabase/README.md` | exit 0 |
| Task 3 commit with hooks | passed |

**E2E.** The phase's full run is `207-final-full-3`: 1018/1018, deltas +0 against `206-full`. Task 3 changed no
spec, fixture or served file, so no targeted run follows it. Project counts and titles are unchanged.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] The session script stopped without recording its error, and failed to balance after a
partial teardown (Task 2, orchestrator)**
- **Found during:** Task 2, at step 5 and step 9.
- **Issue:**
  - `accounts-create` and `accounts-teardown` failed without recording an error line.
  - A resume of step 5 would have created accounts on top of the leftovers of the stopped batch.
  - Step 9 compared the count removed in its last attempt with the count created, so it stopped at
    `created=5000 removed=4989` although the read-back found 0 left.
- **Fix:**
  - `0be5d3180`: step 5 records the redacted error and pre-cleans the load accounts before the probe.
  - `37e6e5e18`: step 9 balances on the read-back across resumes (`ACCOUNTS_BALANCE_OK=yes basis=readback`,
    `ACCOUNTS_UNACCOUNTED=`) and records its errors.
  - Both are `.planning/`-only, with self-test scenarios.
- **Commits:** `0be5d3180`, `37e6e5e18`

**2. [Rule 1 - Correctness] Corrected a served-tree claim before commit (Task 3)**
- **Issue:** A draft sentence compared the sessions' applications by `git diff d8666e2dd c07971dfe -- apps/frontend
  packages`, which is not empty: `packages/dev-seed` changed.
- **Fix:** The evidence uses the measured comparison of the two deployed builds instead. That is
  `a04debaf8..953763b55` over `apps/frontend apps/supabase packages`, excluding `packages/dev-seed`, which the frontend
  does not depend on, and it exits 0.

Otherwise the plan ran as written.

## Operator decisions

- **207-12-A** (Task 1). The workstation leftovers `tests/node_modules/` and the root `frontend/` count as gate
  residue.
- **207-12-B** (Task 1). The full run gets the `.env.example` environment without writing a `.env`.
- No new decision in Task 3.

## Observation: staging Auth's admin API

On 2026-12-09 the admin API failed intermittently under sustained account creation and deletion at concurrency 4:

- two network errors;
- one 503 after 703 of 2,067 deletions;
- two unrecorded batch failures.

Session 1 saw none of these with the same 5,000 accounts. It is not a LOAD-06 bound, because the candidates' sign-ins
go to `/auth/v1/token`, and k6 counted 0 refused and an `error_rate` of 0. It is recorded in the evidence and the
staging runbook for phase 210 and the operator.

## Threat model

- **T-207-38 (mitigate).** The record holds no secret, by construction and by a grep count of 0. The evidence's grep
  count is 0. The secrets file was read by the script only.
- **T-207-39 (mitigate).** Only the named run `48317498431` was approved. Its `staging` environment was approved twice, once
  for the plan job and once for the deploy job, each of which waited on it.
- **T-207-40 (mitigate).** The load project was separate (`--copy override`). The teardown read back 0/0/0,
  `ACCOUNTS_BALANCE_OK=yes` and `CHECK_SEED_EXIT=0`.
- **T-207-41 (accept).** Staging serves `rate_limit_token_refresh` 600, as its tracked value.

## Known Stubs

None.

## Notes for later plans

- **207-13 (CI evidence run; the orchestrator pushes).**
  - Run it at HEAD after this plan's metadata commit.
  - Outside `.planning/`, that tree differs from the full run's `c07971dfe` only in
    `infra/envs/staging/supabase/README.md`: one Observations row, prettier-clean, and the Task 3 commit's hooks
    passed.
  - The phase's E2E figure is `207-final-full-3`, 1018/1018.
  - The local `lint:check` and `format:check` were red only from workstation residue (207-12-A). CI's clean checkout
    answers those gates.
  - LOAD-06 is complete, so the phase does not route to another `--gaps` round.
- **210-06 (capacity).**
  - The source is `evidence/207-12-session-2.md`, whose name holds `session-2`.
  - Record lines: `figure_sessions_per_minute=75` at `rate_limit_token_refresh` 600, `SERVED_BUILD=953763b55…` and
    `PEAK_PER_MINUTE=50`, under `ASSUMPTIONS=candidates:5000 first_hour_share:0.20 peak_factor:3
    peak_per_minute:50`. Also `PEAK_MET=yes`, `LOAD06_NEEDED=no BOUND=unnamed` and `AUTH_BUDGET_PER_MINUTE=120`.
    Measured 2026-12-09.
  - `BOUND=unnamed`, so the figure is a lower bound: the highest step tested met every threshold.
  - Where the headroom ends first (the record's reading, not a bound): task CPU. Step 5 averaged 61 % and peaked at
    71 %, above the autoscaling target of 60, and the service had scaled to 2 tasks by the run's end (ceiling 2).
  - Production's token limit is sized by the hosted-settings page's rule. Staging's 600 is not production's value.
- **210 (operator).** A sitting that bulk-creates or bulk-deletes hosted Auth accounts should expect to resume. The
  session script now pre-cleans and balances across resumes.

## Self-Check: PASSED

- FOUND: `evidence/207-12-full-run.md`, `evidence/207-12-session-2.md`
- FOUND in HEAD's history: `aa3e9942b`, `0be5d3180`, `37e6e5e18`, `29b551e4d`
- Task 3 verify: `TASK3_VERIFY_OK`
