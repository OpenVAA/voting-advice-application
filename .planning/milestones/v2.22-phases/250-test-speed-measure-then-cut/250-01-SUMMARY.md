---
phase: 250-test-speed-measure-then-cut
plan: 01
subsystem: e2e-harness-tooling
tags: [e2e, timing, playwright, measurement]
requires: []
provides:
  - "e2e-timing.mjs --graph/--schedule: per-phase makespan, straggler, lower bound, slack; slots, worker processes, utilisation, concurrency, slowest 30, pre/post spans, restore seconds (timing.json `schedule`)"
  - "e2e-project-graph.mjs: the loaded tests/playwright.config.ts project graph as JSON"
  - "250-MEASUREMENT.md: the baseline attributed by phase and the C1-C9/D1-D4 dispositions"
affects: [250-02, 250-03, 250-04, 250-05, 250-06]
tech-stack:
  added: []
  patterns: ["phases mirrored from Playwright 1.63 createPhasesTask over a config-derived graph"]
key-files:
  created:
    - tests/scripts/e2e-project-graph.mjs
    - .planning/workstreams/test-speed-debt/phases/250-test-speed-measure-then-cut/250-MEASUREMENT.md
  modified:
    - tests/scripts/e2e-timing.mjs
    - tests/scripts/e2e-report.mjs
    - tests/tests/utils/e2eTiming.test.ts
    - tests/tests/utils/e2eReport.test.ts
decisions:
  - "The suite runs in 98 Playwright phases, not 66: a teardown's wait closure includes the teardowns of the projects in it, so the 33 perm/IdP/closed teardowns run as sequential phases (measured 3136-3162 s)"
  - "Serial groups for non-fullyParallel projects are keyed by the spec file that loads a test (new `specFile` record field), not the declaring file, because helper-declared themed scans report the helper as their file"
  - "C1's measured bound on this host is 175 s (phase 2 slack 87.9 s, phase 3 slack 87.2 s); C4's is 164 s (phase 63 slack)"
metrics:
  duration: "about 45 min"
  completed: 2026-12-13
requirements-completed: [SC-1, SC-2]
---

# Phase 250 Plan 01: E2E Schedule Analysis and Baseline Measurement Summary

`e2e-timing.mjs` now explains a run's wall time by Playwright scheduling phase from a config-derived project graph (`e2e-project-graph.mjs`), and `250-MEASUREMENT.md` attributes the 53.5 min baseline phase by phase (summing to the wrapper wall within 0.2 s) with a disposition for each of the 13 candidates.

## Tasks

| Task | Commit | Files |
|------|--------|-------|
| 1 RED: failing tests for the schedule analysis | 674bfe133 | tests/tests/utils/e2eTiming.test.ts, tests/tests/utils/e2eReport.test.ts |
| 1 GREEN: schedule analysis, worker/slot indices | 56666046e | tests/scripts/e2e-timing.mjs, tests/scripts/e2e-report.mjs |
| 2: project-graph emitter | 3c9881d0f | tests/scripts/e2e-project-graph.mjs |
| 1 fix: serial groups by spec file (found in Task 2's baseline check) | 6d89075cc | tests/scripts/e2e-report.mjs, tests/scripts/e2e-timing.mjs, both test files |
| 3: 250-MEASUREMENT.md | 45d6b1084 | 250-MEASUREMENT.md |

## Verification

- `yarn test:unit:tests`: 24 files, 563 tests passed (e2eTiming and e2eReport included).
- `yarn eslint` and `yarn prettier --check` on `tests/scripts` and the two test files: clean. `yarn typecheck:tests`: exit 0. `yarn assert:comment-hygiene`: 0 violations.
- `node tests/scripts/e2e-project-graph.mjs` prints 139 projects (including `_probes`); the process list (chromium, vite, node counts) was identical before and after it ran. With `PLAYWRIGHT_ANALYTICS_STANDALONE=1` set for that one command, the config throws and the emitter exits 1 naming the error.
- `node tests/scripts/e2e-timing.mjs tests/e2e-runs/250-baseline --graph .../project-graph.json --schedule` exits 0: 98 phases, slots 3, utilisation 58 %, phase-2 end 1000.6 s, phase-3 straggler contestant-entity-selection 307.6 s, all matching `250-baseline-projects.txt`.
- Branch check before editing `tests/scripts/`: `git log --oneline $(git merge-base HEAD origin/<br>)..origin/<br> -- tests/scripts/ tests/tests/utils/e2eTiming.test.ts tests/tests/utils/e2eReport.test.ts` was empty for each of origin/feat/voter-production-readiness, origin/feat/admin-content-editing, origin/akita-ship-wip and origin/feat/v2.18-contestant-production.
- The baseline was made at 30234d9c7, not b300f161f as the plan says; `git diff --stat 30234d9c7 HEAD -- tests/` was empty, so the graph emitted at HEAD is the baseline's.
- No E2E run was made. No test, spec, fixture or product file changed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Phase count is 98, not 66**
- **Found during:** Task 2
- **Issue:** The plan and research expect 66 phases. Playwright 1.63's `buildDependentProjects` adds each visited project's teardown to the closure a teardown waits for, so the teardowns chain. The research prototype left that edge out. The run's timestamps (33 single-teardown phases, 3136-3162 s, reverse chain order) confirm 98.
- **Fix:** `phasesOf` mirrors the source exactly; the difference is explained in 250-MEASUREMENT.md "Phase count: 98, not 66".
- **Commit:** 56666046e

**2. [Rule 1 - Bug] Serial groups keyed by the declaring file**
- **Found during:** Task 2's baseline check
- **Issue:** The themed axe scans are declared in `utils/themedAxeScans.ts`, which the JSON reporter reports as their `file`. Grouping a non-fullyParallel project by that file split one spec's serial group in two and understated the lower bound (perm-organization-editing showed 53 s of false slack).
- **Fix:** `classifyTests` records `specFile` (the file of the top-level suite); the schedule groups by it. Tests cover both.
- **Commit:** 6d89075cc

**3. [Rule 1 - Precision] Lower bound uses serial groups, not whole projects**
- **Issue:** The plan's lower bound takes "the longest project busy time among `fullyParallel: false` projects". Such a project still runs its spec files in parallel, so that is not a valid lower bound. The analysis uses the longest serial group: a whole `workers: 1` project, one spec file of a project that is not fullyParallel, or else one test. The field is named `longestSerialS`.
- **Commit:** 56666046e

**4. [Rule 3 - Blocking] dotenv output on stdout**
- **Issue:** Loading the config prints a dotenv line through `console.log`, which would put a line ahead of the JSON on stdout.
- **Fix:** The emitter sends `console.log` and `console.info` to stderr while the config loads (an ESLint `no-console` disable, with its reason). It sets no environment variable.
- **Commit:** 3c9881d0f

## Known limits

- The lower bound cannot see a file-level `test.describe.configure({ mode })`, so phase 63's bound (121.1 s) is optimistic for contestant-identity-provider. 250-MEASUREMENT.md states this; C4's audit measures how much of it is reachable.

## Key measured numbers (250-MEASUREMENT.md)

- Wrapper wall 3212 s: start 32.2 s; phase 2 997.3 s (bound 909.4 s); phase 3 405.9 s (bound 318.7 s); perm chain 1280.7 s (big four 1023.3 s on one slot); analytics 75.8 s; IdP 287.6 s (slack 164.2 s); closed 39.8 s; teardowns 6.8 s; barriers 65.5 s; after the last test 17.9 s (restore 5 s + 11 s).
- 3 slots, 152 worker processes, utilisation 58 %, 28.2 min at concurrency 1.

## Self-Check: PASSED

- FOUND: tests/scripts/e2e-project-graph.mjs, tests/scripts/e2e-timing.mjs, 250-MEASUREMENT.md
- FOUND commits: 674bfe133, 56666046e, 3c9881d0f, 6d89075cc, 45d6b1084
