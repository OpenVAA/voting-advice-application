---
phase: 250-test-speed-measure-then-cut
verified: 2026-12-13T17:40:00Z
status: passed
score: 6/6 must-haves verified
overrides_applied: 0
gaps_closed:
  - truth: "The unit suites stay green: no test fails after the phase's changes (CONTEXT: speed-ups only where the suites stay green; CLAUDE.md: no task completes while a test fails)"
    status: closed
    closed_by: 71568d138
    closed: 2026-12-13
    reason: "Plan 06 (3b1305405) added `workers: 1,` to the new `contestant-identity-provider-matrix` project in tests/playwright.config.ts. Plan 03's guard test reads every trimmed line starting with `workers:` and expects exactly the one top-level expression, so `yarn test:unit:tests` is red at HEAD: 1 failed | 572 passed (573). The config had 1 `workers:` line at 4967c3cca and has 2 at 3b1305405 and HEAD. Plan 06 ran eslint, typecheck:tests, comment hygiene and Prettier but not test:unit:tests; `yarn test:unit` (which includes it) and CI will be red."
    artifacts:
      - path: "tests/tests/utils/e2eRunPosture.test.ts"
        issue: "`the mirrored expression > matches the workers line of tests/playwright.config.ts` fails: received ['workers: 1,', \"workers: process.env.CI ? 1 : ... : 6,\"]"
      - path: "tests/playwright.config.ts"
        issue: "line ~538 `workers: 1,` in the matrix project is a second line the guard picks up"
    missing:
      - "Narrow the guard to the defineConfig-level workers line (e.g. filter lines that start with `workers: process.env.CI`, or assert exactly one line containing `process.env.CI ?` and that it equals CONFIG_WORKERS_EXPRESSION), keeping it able to fail when that expression changes"
      - "Re-run `yarn test:unit:tests` green (573/573)"
---

# Phase 250: Test Speed — Measure, Then Cut Verification Report

**Phase Goal:** The full E2E run and the unit suites are faster on this host and in CI, with no test weakened, skipped or retried into green.
**Verified:** 2026-12-13T17:40Z
**Status:** passed (gap closed by 71568d138)
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | SC1: E2E and unit measurement recorded with commands | ✓ VERIFIED | 250-MEASUREMENT.md (phase attribution, wrapper start/restore, concurrency, slowest 30, seeding/teardown, cold server; reproduce commands) and 250-MEASUREMENT-UNIT.md (per workspace Turbo, root suites, pgTAP, commands). `timing.json` of both runs: 98 / 99 phases; phase 2 997.3/909.4 -> 943.2/922.0, phase 3 405.9/318.7 -> 380.5/379.9, matching the doc |
| 2 | SC2: every candidate made or recorded with why not | ✓ VERIFIED | Disposition table C1-C9, D1-D4 with results; C3 made and reverted (b1ada5aef, b3449eee4 — diff from base contains no admin-session change); C7/C8/D1-D4 reasons recorded |
| 3 | SC3: final full run green, same count and titles, faster, saving in minutes | ✓ VERIFIED | Independently parsed `results.json`: both 1030 tests, all `expected`, every test exactly one result (no retry, no did-not-run), stats unexpected/flaky/skipped 0; wrapper-exit 0 both, no VOID marker, final worktree-status empty, `head` 7fea5426e (later commits touch `.planning/` only). Title multiset (file › describes › title) symmetric difference: 0. Only project deltas: contestant-identity-provider 48 -> 34, contestant-identity-provider-matrix 0 -> 14, and exactly those 14 titles moved. Saving: Playwright 3173.3 -> 3025.0 s = 148.3 s (2.5 min); wrapper 12:24:28-13:18:00 (3212 s) -> 16:42:29-17:33:25 (3056 s) = 156 s (2.6 min). Same posture (vite_debug, no watch, no db reset, 3 workers, 4 CPUs) |
| 4 | SC4: `expected_workers` honours `--workers` and `E2E_SLOW_HOST` | ✓ VERIFIED | e2e-run.sh `config_workers`/`expected_workers`; 250-final env-posture `expected_workers=3` (baseline recorded 6); the 10 behavioural cases in e2eRunPosture.test.ts pass |
| 5 | SC5: listed todos closed | ✓ VERIFIED | Four todos in `.planning/todos/completed/` with `resolves_phase: 250` and a resolution section (env-posture, select-election, missing-shared-step incl. the hydration wait, storage volume as measured); none left in pending; cold-server todo pending with a "Checked in phase 250" note (CONTEXT listed it as "check") |
| 6 | No test weakened, skipped, retried; unit suites stay green | ✗ FAILED | Diff `30234d9c7..HEAD -- tests/ apps/frontend/vitest.config.ts`: no `.skip`/`.fixme`/`.only`, no retries, no timeout raised; one fixed `waitForTimeout(500)` replaced by `expectEntityLoaded()`; the walk now asserts its landed election (tightened); helpers replaced by the shared step with the same assertions. Frontend file set identical (my `vitest list --filesOnly` at the base config vs HEAD: 451 = 451, diff empty; 123 node + 328 jsdom). **But `yarn test:unit:tests` is red at HEAD (see gap)** |

**Score:** 5/6 truths verified

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| playwright.config `workers` | e2e-run.sh `config_workers` | e2eRunPosture.test.ts guard | ✗ guard broken by the matrix project's `workers: 1` |
| contestant-identity-provider | contestant-identity-provider-matrix | complementary `grepInvert`/`grep` over one regex, `dependencies` | ✓ WIRED (results: 34 tests over slots 0,1,2; matrix 14 tests on one slot after it) |
| LONG_SERIAL_FIRST | `projects` | QUEUED_PROJECTS, with throw guards | ✓ WIRED (stragglers start at 3.6 s / 0 s in final) |
| resultsPage.openEntityDetailsForCard | organizationDetail, voter-results-redraw, perm-show-feedback-survey | fixture call | ✓ WIRED |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Harness unit suite | `yarn test:unit:tests` | 1 failed, 572 passed (e2eRunPosture mirrored expression) | ✗ FAIL |
| Frontend file set unchanged | `vitest list --filesOnly` with base config vs HEAD | 451 vs 451, identical | ✓ PASS |
| Run results | node parse of both results.json | 1030/1030, title diff 0, 14-test move only | ✓ PASS |

Frontend test totals (12245 passed, 33 skipped) are taken from 250-MEASUREMENT-UNIT.md, not re-run here (heavy run excluded by the brief); the identical file set supports them.

### Requirements Coverage

Success criteria 1-5 as above; no REQUIREMENTS.md IDs beyond them.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (phase-modified files) | - | TBD/FIXME/XXX/TODO/HACK added | none found | - |

### Human Verification Required

None.

### Gaps Summary

The E2E side of the goal is met and checks out against the run directories: green, identical titles except the recorded 14-test move, 2.5 min (Playwright) / 2.6 min (wrapper) faster, arithmetic correct. The unit-suite side has one regression: plan 06's `workers: 1` in the new matrix project trips plan 03's guard test, so `yarn test:unit:tests` (and hence `yarn test:unit`) is red at HEAD. The fix is a one-line narrowing of the guard's filter; then re-run `yarn test:unit:tests`. No E2E re-run is needed for it.

Notes (not gaps): the phase-2/3 and IdP savings are from one run per arm (acknowledged, ~30 s noise); contestant-identity-provider's busy time rose 284.5 -> 373.8 s under contention; phase 63 has 32 s of slack left (admin-access queued behind the IdP describes).

---

_Verified: 2026-12-13T17:40Z_
_Verifier: Claude (gsd-verifier)_

## Gap closure (2026-12-13)

- The `e2eRunPosture.test.ts` guard now reads only the config's top-level `workers` line (`71568d138`); `yarn test:unit:tests` 577/577 and `yarn test:unit` 27/27 tasks green.
- The nine code-review findings are fixed (250-REVIEW.md § Fixes).
- After merging `akita-ship-wip` at `42560169a` (`db7eefe31`), the full run `tests/e2e-runs/250-rebased-ref` (same posture, `--vite-debug`) is green: 1029/1029, 0 unexpected, flaky, skipped or did-not-run, Playwright 49.9 min. Against `250-final` the only title difference is `perm-access-disable › voterApp disabled: / + /elections show maintenance; /contestant available`, deleted on akita by `fc0e10348` (the `voterApp` setting retired; `perm-closed-project` covers the page). This run is the reference for phases 251-253.
