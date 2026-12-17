---
phase: 197-slow-first-route-load-fixed
verified: 2026-11-29T16:30:00Z
status: passed
score: 4/4 must-haves verified (2 by operator override)
overrides_applied: 2
overrides:
  - must_have: "The root cause of the slow first route load is named and backed by evidence sampled during a failing run (host load, dev-server module timings or request traces), not inferred."
    reason: "Eight instrumented runs in plan 197-04 (baseline, cold burst K=3 and K=5 twice each, a 6-worker full run at load1 up to 29) never reproduced the signature, so no failing run could be sampled. Closed as not reproducible on this box at 3 workers; leading candidate class 4 (cold transforms during concurrent first loads), closest miss recorded from 197-04-w6-1."
    accepted_by: "operator (197-DIAGNOSIS.md § Operator decision, 'Close 197 on evidence')"
    accepted_at: "2026-11-29"
  - must_have: "A negative control reproduces the failure on the unfixed tree (or with the fix reverted) and the same control is green with the fix."
    reason: "No fix was made, so there is no red arm; plans 197-05 and 197-06 skipped by the same decision. Criterion waived."
    accepted_by: "operator (197-DIAGNOSIS.md § Operator decision)"
    accepted_at: "2026-11-29"
---

# Phase 197: Slow First Route Load Fixed Verification Report

**Phase Goal (ROADMAP):** Full E2E runs are green repeatably, because the intermittent slow first route load has a named root cause and a fix.
**Goal as amended by the operator decision of 2026-11-29:** close on evidence. Full E2E runs are shown green repeatably on the instrumented harness; the cause is recorded as not reproducible with a leading candidate; no fix, no control; no timeout raised and no retry added; the todo closed on that record.
**Verified:** 2026-11-29 at branch `feat/v2.18-contestant-production`, HEAD `e8252aa40` (phases 197-200 merged)
**Status:** passed
**Re-verification:** No (initial verification)

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Root cause named from evidence sampled during a failing run | PASSED (override) | Override: not reproducible; accepted by the operator on 2026-11-29. The record holds up: 197-DIAGNOSIS.md § Runs / § Classification / § Named cause document the eight green runs; the run dirs exist in `/home/user/vaa-wt/p197/tests/e2e-runs/197-04-*` (`197-04-w6-1` wrapper-exit 0; the 7168 ms figure is in its `timing.json`, the 9075 ms figure in its `devserver.log`). The instrumentation that would sample a future failure exists on the merged branch (`tests/scripts/e2e-run.sh` host-state sampler, `--vite-debug`, `--workers`; `tests/scripts/e2e-timing.mjs`; `cold-reopen` annotation). |
| 2 | Negative control red unfixed / green fixed | PASSED (override) | Override: waived (no fix, no red arm); accepted by the operator on 2026-11-29. 197-05-SUMMARY.md and 197-06-SUMMARY.md both have `status: skipped`, empty key-files, and cite the decision. No fix commit exists in `git log ba862d9d5..e8252aa40 | grep '(197'` (only the 7 instrumentation/probe code commits from plans 01-03). |
| 3 | N consecutive complete full runs green, N fixed in advance, no void, no did-not-run | VERIFIED | N = 3 fixed in 197-07-PLAN.md (must_haves and objective). Run dirs `/home/user/vaa-wt/p197/tests/e2e-runs/197-07-full-{1,2,3}`: each `wrapper-exit` 0, `exit` 0, no `VOID-*` file, `summary.json` void null, total 750 / passed 750 / failed 0 / flaky 0 / skipped 0 / didNotRun 0; `results.json` stats expected 750 unexpected 0 flaky 0 skipped 0; `env-posture.txt` workers_override=none, observed_workers=3; 0 'optimized dependencies changed' lines. Started/ended times are serial (10:28-11:09, 11:12-11:54, 11:56-12:39Z). All three ran at head `ca550e967`; `git diff 8d843c8e7 ca550e967 -- . ':!.planning'` and `git diff 6da709bd0 ca550e967 -- . ':!.planning'` are both empty, so the runs served the pinned CLOSING_HEAD / EVIDENCE_HEAD code tree, and `ca550e967` is an ancestor of `e8252aa40`. Additionally, the merged branch run `tests/e2e-runs/v218-merged-full` (head `e8252aa40`) is 773/773, unexpected 0, flaky 0, skipped 0, wrapper-exit 0, no void marker, observed_workers 3. |
| 4 | No timeout raised and no retry added as the fix; todo closed on that record | VERIFIED | `git log ba862d9d5..8d843c8e7` over the four budget files (`timeouts.ts`, `playwright.config.ts`, `contestantLoginPage.fixture.ts`, `registerAndStoreSession.ts`) lists exactly `c0f6f9107` and `67d454fd3`. Diffs read: `c0f6f9107` only extends `PROBE_TEST_MATCH` with `coldStartBurst`; `67d454fd3` only imports `test` and pushes a `cold-reopen` annotation after a timed-out form wait (no budget, attempt count or reopen bound changed). `--workers` in `e2e-run.sh` is opt-in and unused in the closing runs (`workers_override=none`). After the phase, the only later change to a budget file on the merged branch is `faa0b7800` (phase 200), which adds two locator accessors to the login fixture, no timeout or retry. Todo: renamed `pending/` -> `completed/2026-11-01-e2e-intermittent-slow-first-route-load.md` in `a6bde9d6b` (R086); nothing left in `.planning/todos/pending/`; its `## Resolution (2026-11-29, phase 197)` section states "Closed on evidence by operator decision. No fix was made." and cites the closing runs and § Criterion 4. |

**Score:** 4/4 (2 verified directly, 2 passed by operator override)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `tests/scripts/e2e-run.sh` | host-state sampler, `--vite-debug`, `--grep`, `--workers` | VERIFIED | 15 matching references; present unchanged at `e8252aa40` |
| `tests/scripts/e2e-timing.mjs` + `tests/tests/utils/e2eTiming.test.ts` | post-run timing analysis | VERIFIED | present on the merged branch; produced the `timing.json` in each closing run |
| `tests/tests/specs/_probes/coldStartBurst.probe.spec.ts` | cold-start burst probe, excluded from the gate suite | VERIFIED | matched by `PROBE_TEST_MATCH`; `@probe` excluded by `--grep-invert @probe` |
| `tests/tests/fixtures/contestant/contestantLoginPage.fixture.ts` | `cold-reopen` annotation | VERIFIED | annotation push present; phase 200's later edit adds accessors only |
| `197-DIAGNOSIS.md` | runs, classification, operator decision, closing runs, criterion 4 | VERIFIED | all sections present; figures checked against run artifacts |
| `.planning/todos/completed/2026-11-01-e2e-intermittent-slow-first-route-load.md` | todo closed on record | VERIFIED | moved and resolved |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| Closing runs | pinned code tree | `head` file vs CLOSING_HEAD / EVIDENCE_HEAD | WIRED | code diff outside `.planning` empty |
| Phase code | merged branch | merge into `feat/v2.18-contestant-production` | WIRED | all phase code files present at `e8252aa40`; only the phase 200 accessor edit differs |
| Todo resolution | DIAGNOSIS record | cited sections and run dirs | WIRED | references resolve |

### Data-Flow Trace (Level 4)

Not applicable (test-harness and planning phase, nothing rendered).

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Closing runs green | read `summary.json` / `results.json` stats in each 197-07-full-N | 750/750, 0 failed/flaky/skipped/didNotRun | PASS |
| No void marker | `ls VOID*` in each run dir and v218-merged-full | none | PASS |
| Merged branch green | `results.json` stats of v218-merged-full | expected 773, unexpected 0, flaky 0, skipped 0 | PASS |
| Code-tree pin | `git diff 8d843c8e7 ca550e967 -- . ':!.planning'` | empty | PASS |

No E2E run, stack command or `yarn db:*` was started by this verification, as instructed.

### Probe Execution

The phase's probe (`coldStartBurst.probe.spec.ts`) is a Playwright `@probe` spec that needs the full stack; it was not run here, per the instruction not to start any E2E run. Its 197-04 runs (`197-04-burst-k3-*`, `197-04-burst-k5-*`) exist as recorded. Not a gap: under the amended goal the probe is diagnostic, not a closing criterion.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| PERF-05 | 197-01..07 | Slow first route load has a named root cause and a fix shown by a negative control | SATISFIED: closed on evidence (operator decision 2026-11-29) | Root cause and control waived by the operator; repeatable green shown by three closing runs plus the merged run. REQUIREMENTS.md still shows `[ ]` / Pending: the orchestrator is to tick it as "closed on evidence (operator decision 2026-11-29)"; not edited here as instructed. |

No orphaned requirements: PERF-05 is the only ID mapped to phase 197.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `tests/scripts/e2e-run.sh` | 434, 914, 1497 | `XXX` | Info | `mktemp` templates, not debt markers |

No TBD/FIXME/TODO debt markers in the phase's code files.

### Human Verification Required

None. The operator decision that amends criteria 1 and 2 is already recorded verbatim; nothing else needs a human check.

### Residual risk (informational, not a gap)

The defect's root cause is not shown and no fix exists. 197-07-PLAN.md itself notes that three green runs cannot statistically prove a roughly 1-in-5 defect gone; the waived control would have carried that proof. Should the defect recur, the harness now records host state, Vite timings and cold reopens in every run, and the class-4 warm-up remedy is on record in 197-DIAGNOSIS.md § Proposed fix.

### Gaps Summary

None. Against the goal as amended by the operator decision, the record holds up: three serial green closing full runs on the pinned code tree (plus a green merged-branch run), no timeout raise or retry introduced, the todo moved to completed with its resolution, and plans 05 and 06 recorded as skipped.

---

_Verified: 2026-11-29_
_Verifier: Claude (gsd-verifier)_
