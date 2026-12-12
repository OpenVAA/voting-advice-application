---
phase: 197-slow-first-route-load-fixed
plan: 04
subsystem: e2e-harness
tags: [e2e, diagnosis, evidence, cold-start, perf]
requires:
  - 197-01 (host-state.log, --vite-debug, --grep, --workers)
  - 197-02 (e2e-timing.mjs, cold-reopen annotation)
  - 197-03 (cold-burst probe and its extraction)
provides:
  - 197-DIAGNOSIS.md (Runs, Classification, Named cause, Proposed fix, Control for criterion 2, Notes)
  - 197-idle-check.sh (comm and PID only)
  - tests/e2e-runs/197-baseline, the reference run for every ratio in the phase
affects: [197-05, 197-06, 197-07]
tech-stack:
  added: []
  patterns: [code-tree pin per run, idle check before every locked run]
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/197-slow-first-route-load-fixed/197-DIAGNOSIS.md
    - .planning/workstreams/contestant-production/phases/197-slow-first-route-load-fixed/197-idle-check.sh
  modified: []
decisions:
  - "No stressor reproduced the signature on this box at EVIDENCE_HEAD 6acf1eed8: baseline 750/750, cold burst K=3 x2 and K=5 x2 green, 6-worker full run 750/750 at load1 up to 29"
  - "Leading candidate, not reproduced: class 4 in its transform form (cold first SSR/client transforms under concurrent first loads); the optimizer hold, optimizer reloads (4b), route toggles (1) and outside load (3) are rejected by the logs"
  - "197-baseline (3 workers, --vite-debug, 750/750) is the phase's timing reference"
metrics:
  duration: ~2 h wall (08:20Z to 10:22Z)
  completed: 2026-11-29
requirements: [PERF-05]
---

# Phase 197 Plan 04: Evidence batch and diagnosis Summary

Eight instrumented runs were made on one pinned code tree with the box idle. All are green and none is void, so **no stressor reproduced the signature**. 197-DIAGNOSIS.md says so instead of naming a cause. It records the closest miss: at 6 workers, a cold first `/contestant` load took 9075 ms and a cold first sign-in form 7168 ms. These are class-4-shaped transform costs that sit within the live budgets. The next step needs the operator's decision at plan 05.

**Sibling sessions (phases 198, 199, 200) may resume:** this plan's evidence batch is over, and its last run's stack restore ended at 10:18:16Z.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | Box idle and HEAD pinned (checkpoint resolved by the operator) | 6acf1eed8 |
| 2 | Evidence batch: overhead pair, baseline, burst K=3 x2, K=5 x2, 6-worker run | 93d61eaae |
| 3 | Classify by signature, name the cause (no reproduction), fix and control | a02f54107 |

## Checkpoint resolution (Task 1)

- Operator, in the orchestrating session, about 2026-11-29T07:40Z: "Box idle, start 197-04".
- Before relaying it, the orchestrator checked: no e2e-run.sh, Playwright or Vite process; siblings 198, 199 and 200 paused with clean worktrees; load 0.34.
- My idle check at 08:22:13Z: load 0.15, `own-root: 103 claude`, `stack-processes: 0`, `NO-FOREIGN-PROCESS`. The box had been rebooted 3 minutes earlier.
- `EVIDENCE_HEAD=6da709bd04ba9b7fe31e35b8580bd1e5b0dff0d8`.
- Calibration with the stack up showed one `stack: <pid> node` line and `NO-FOREIGN-PROCESS`.

## E2E runs (each under `flock -o "$HOME/.openvaa-e2e-v2.lock"`, exact commands in 197-DIAGNOSIS.md § Runs)

| Run | Kind | Verdict | Executed / failed / didNotRun |
| --- | --- | --- | --- |
| 197-04-overhead-off | voter-journey, no --vite-debug | green, exit 0 | 4 / 0 / 0 |
| 197-04-overhead-on | voter-journey, --vite-debug | green, exit 0 | 4 / 0 / 0 |
| 197-baseline | full, 3 workers, --vite-debug | green, exit 0 | 750 / 0 / 0 (gate listing 750) |
| 197-04-burst-k3-1 / -2 | cold burst K=3 | green (per-leg rule) | 1 / 0 / 0 each |
| 197-04-burst-k5-1 / -2 | cold burst K=5 | green (per-leg rule) | 1 / 0 / 0 each |
| 197-04-w6-1 | full, --workers 6, --vite-debug | green, exit 0 | 750 / 0 / 0 |

- **Every run's checks:**
  - before the run: idle check `NO-FOREIGN-PROCESS`, load1 below 1.0, code-tree pin 0, `porcelain-pre: []`;
  - after the run: `pin-post` 0;
  - both verdict scripts agree.
- **Overhead:** voter-journey on/off duration ratio is 0.96. devserver.log is 24.9 kB without the flag and 524 kB with it (51 MB in a full run).
- **Key numbers:**
  - The baseline's first `/contestant/login/email` load took 1523 ms; the fifth took 85 ms.
  - At 6 workers: first `/contestant/login/email` 7168 ms (4.7x), first `/questions/<uuid>` 7412 ms (5.1x), a first-pair `/contestant` 9075 ms.
  - At 6 workers the run-phase ratios against the baseline are 1.75 (0-150 s), 1.87 (150-300 s) and 1.01 (remaining 662 tests).
  - The worst burst legs: redirect 3788 ms of 30 000; contestant-sign-in 2852 ms of 10 000, against a warm 322 ms.
- **Open question 4:** "Forced re-optimization" prints because `dev:clean` deletes vite-plugin-svelte's metadata, so the optimizer is forced. It finishes before the first request with "the scanner found every used dependency".
- **Assumption A1:** confirmed. 34 optimized dependencies, including the six `@openvaa/*` workspace packages, and `discovered` is empty.

**Test-count delta against the last full run: 0** in every project. No spec changed; the gate listing is 750 in 140 files at EVIDENCE_HEAD. Title pins: none.

## Deviations from Plan

1. **[Orchestrator ruling] Lock substitution and wrapper form.**
   - Every lock the plan writes as `flock "$HOME/.openvaa-e2e.lock"` was run as `flock -o "$HOME/.openvaa-e2e-v2.lock"`.
   - Each locked shell re-points the stack at this checkout (`(yarn db:stop ... || true) && openvaa-stack-up`) and echoes the in-lock porcelain and HEAD.
   - The plan's verify grep for the literal old lock string therefore counts 0. 197-DIAGNOSIS.md states the substitution at its top.
2. **[Rule 3] The first stack start after the reboot failed** (storage container health-check timeout). The same locked command was repeated and succeeded. This is recorded in § Runs.
3. **Idle-check timing.** The runner waited for load1 below 1.0, with the stack already up from the previous restore, before each idle check. The previous run's restore leaves load above 1 for a minute or two, and the plan treats load1 ≥ 1.0 as "wait".
4. **The overhead pair was analysed twice:** first without a reference, because the baseline did not exist yet, then again with `--reference tests/e2e-runs/197-baseline`. timing.json holds the second analysis.
5. **Step 5 of Task 2 was run**, because no burst run was red. The plan provides for this; it is not an extra run.

## Known Stubs

None (planning artefacts only).

## Threat Flags

None.
- T-197-01 / T-197-11: the idle checks use `comm` only, and no argument-bearing listing appears anywhere. Paths are quoted without query strings and UUIDs are elided; the `/auth/...?` grep finds nothing.
- T-197-12: idle check before every run, every run pinned to the code tree, and periodic in-run idle checks during the full runs, all `NO-FOREIGN-PROCESS`.

## Orchestrator record

- **Checkpoint / decision needed (plan 05 Task 1):** 197-DIAGNOSIS.md § Named cause reads "No stressor reproduced the signature". Plan 05's options for this are `option-no-repro` (stop, replan) or, if the operator accepts the class-4 near miss as the target, `option-class4-warm`. The operator must also answer whether provoked evidence counts for criterion 1. No provoked red exists to qualify.
- **REQUIREMENTS:** PERF-05 is NOT complete. Do not tick it.
- **STATE:** plan 197-04 complete (3 tasks, 2 files). Decisions to add:
  - "197-baseline (3 workers, --vite-debug) 750/750 is the phase timing reference"
  - "No stressor reproduced the slow-first-load signature at 6acf1eed8: burst K=3/K=5 x2 each and a 6-worker full run all green"
  - "Closest miss: 6-worker cold first /contestant 9075 ms (inside the 30 s redirect wait) and first login form 7168 ms (10 s budget); optimizer, reloads, route toggles and outside load ruled out by the logs"
- **Metric:** 197-04, about 2 h, 3 tasks, 2 files.
- **Blocker to add:** "Phase 197 criterion 1 unmet: no failing run sampled on this box; operator decision needed (plan 05 checkpoint)".
- **ROADMAP:** phase 197 plan progress 4/7.
- **Siblings:** phases 198, 199 and 200 may resume.

## Self-Check: PASSED

- 197-DIAGNOSIS.md and 197-idle-check.sh: FOUND.
- Commits 6acf1eed8, 93d61eaae and a02f54107: FOUND.
- Run dirs tests/e2e-runs/197-04-overhead-off, -overhead-on, 197-baseline, 197-04-burst-k3-1, -k3-2, -k5-1, -k5-2 and 197-04-w6-1: FOUND (git-ignored), each with timing.json. The four burst dirs also have cold-burst.json.
