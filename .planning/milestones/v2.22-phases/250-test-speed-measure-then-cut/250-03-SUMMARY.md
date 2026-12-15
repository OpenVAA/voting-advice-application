---
phase: 250-test-speed-measure-then-cut
plan: 03
subsystem: e2e-harness
tags: [e2e, playwright, scheduling, env-posture]
requires: [250-01, 250-02]
provides:
  - "e2e-run.sh config_workers / expected_workers: env-posture.txt's expected_workers honours --workers and E2E_SLOW_HOST"
  - "e2eRunPosture.test.ts: the wrapper's worker mirror held to the config's workers expression"
  - "playwright.config.ts LONG_SERIAL_FIRST / QUEUED_PROJECTS: long single-worker projects queued first in phases 2 and 3"
affects: [250-06]
tech-stack:
  added: []
  patterns: ["stable reorder of BASE_PROJECTS for queue order; derivations keep reading BASE_PROJECTS"]
key-files:
  created:
    - tests/tests/utils/e2eRunPosture.test.ts
  modified:
    - tests/scripts/e2e-run.sh
    - tests/playwright.config.ts
decisions:
  - "The duplicate check sits in the same guard as the unknown-name check, one error naming every offending entry"
  - "QUEUED_PROJECTS is built with flatMap/filter rather than find(...)! so no non-null assertion is needed"
metrics:
  duration: "about 50 min (18.3 min of it the targeted run)"
  completed: 2026-12-13
requirements-completed: [SC-2, SC-4]
---

# Phase 250 Plan 03: Worker Posture and Longest-first Queue Order Summary

`env-posture.txt` now records the worker count the run actually uses: `--workers` when given, otherwise the config's own choice, `E2E_SLOW_HOST` included. A unit test holds the wrapper's mirror to the config's expression. The ten long single-worker projects of phases 2 and 3 are queued ahead of every other project, longest first. A targeted run of the anchor closure was green (390/390) and phase 3 now sits at its lower bound.

## Tasks

| Task | Commit | Files |
|------|--------|-------|
| 1: expected_workers mirrors the config, --workers winning (TDD) | ec74a4fc5 | tests/scripts/e2e-run.sh, tests/tests/utils/e2eRunPosture.test.ts, tests/playwright.config.ts (comment) |
| 2: longest-first queue order for phases 2 and 3 | 032c0bc64 | tests/playwright.config.ts |
| 3: targeted proof run | no commit (the run directory is gitignored) | tests/e2e-runs/250-03-lpt |

## Branch checks (before editing)

`git log --oneline $(git merge-base HEAD origin/<br>)..origin/<br> -- tests/scripts/e2e-run.sh tests/playwright.config.ts tests/tests/utils/e2eRunPosture.test.ts`:
- origin/feat/admin-content-editing, origin/akita-ship-wip: empty.
- origin/feat/voter-production-readiness, origin/feat/v2.18-contestant-production: `836744f95` only. It changes the voter-journey soft-assertion budget from 136 to 139, and this branch already has 139 at line 61, so there is no conflict. Neither branch touches e2e-run.sh.

## Task 1 evidence

- RED, with the test written before the change: 9 of 10 failed. The 8 function cases failed with `posture: line 2: config_workers: command not found` (and the same for `expected_workers`), and the posture-line case failed because the line was absent. The case for the config expression passed, as it should.
- GREEN: `yarn test:unit:tests e2eRunPosture keyArgvHygiene withholdStackKeys` passed 3 files and 33 tests. The full `yarn test:unit:tests` passed 25 files and 573 tests. `bash -n` was clean, and `grep -c "echo 4 || echo 6"` returns 0. Shellcheck is not installed on this host, so there was no shell lint to run.
- The test runs both functions under 6 environments for config_workers and 6 for expected_workers. With `WORKERS` set to 2 or 5, `--workers` wins over GitHub Actions and the slow host.

## Task 2 evidence

- Graph before and after (`e2e-project-graph.mjs`): 139 projects each, with the same names. Comparing each project's definition with its deps sorted found no differences (`defs differ: []`). globalWorkers and globalFullyParallel are equal, and the non-listed projects keep their relative order.
- Phases (the baseline's `e2e-timing.mjs --schedule` run once with each graph): 98 against 98 phases, with identical phase sets. The order differs only in phases 2 and 3.
- Guard red: with `no-such-project` and a second `voter-journey` added temporarily, the emitter exited 1 with `LONG_SERIAL_FIRST names no-such-project, voter-journey, which is not a declared project or is listed twice. Correct the name or drop the duplicate.` The temporary entries were reverted (`grep -c no-such-project` returns 0) and none were committed.
- The emitter also loads cleanly with `PLAYWRIGHT_NO_A11Y=1 PLAYWRIGHT_NO_PERF=1`, so no listed project is env-gated.
- The plan's verify command printed `order ok 139`. Prettier check, `yarn typecheck:tests` and `yarn eslint --no-warn-ignored` all pass; the config is in eslint's ignore list. `yarn assert:comment-hygiene` reports 0 violations.

## Task 3: targeted run `tests/e2e-runs/250-03-lpt` (`--project perm-1e1cg1co`, after 032c0bc64)

- Wrapper exit 0, with no VOID marker. The run went from 14:23:30Z to 14:41:48Z: 18.3 min wrapper wall, Playwright 1063 s, schedule wall 1057 s on 3 slots, utilisation 94 %.
- The verdict was `VERDICT OK: 390 tests -- passed 390, failed 0, flaky 0, skipped 0, did not run 0`, and the spec verdict for admin-contestants and admin-nomination-review passed.
- env-posture.txt: `workers_override=none`, `expected_workers=3`, `observed_workers=3`, `observed_retries=0`.
- Per-project test counts (run/baseline) show a delta of 0 for all 31 projects: data-setup-base 1/1, admin-account-flows 25/25, admin-contestants 46/46, admin-nomination-review 47/47, contestant-entry-scan 45/45, voter-journey 3/3, contestant-email-registration 17/17, contestant-password-recovery 6/6, auth-setup 2/2, eperm07-term-trigger 1/1, voter-pageview-only 1/1, voter-locale-prefix 3/3, voter-portrait-cache 1/1, candidate-mail 3/3, contestant-code-registration 6/6, data-setup-passwordless-session 1/1, data-setup-contestant-journey 1/1, data-setup-entity-selection 3/3, contestant-entity-selection 48/48, contestant-entry-phone 67/67, contestant-journey 3/3, contestant-a11y-scan 46/46, client-error-reporting 5/5, contestant-terms-gate-phone 2/2, data-setup-perm-1e1cg1co 1/1, perm-1e1cg1co 1/1, and the five teardowns 1/1 each.

### Schedule against the baseline

| | Baseline (full run) | This run (anchor closure) |
|---|---|---|
| Phase 2 makespan | 997.3 s (bound 909.4, slack 87.9) | 652.4 s (bound 638.5, slack 13.8) |
| Phase 2 long-first starts | admin-contestants 490 s, admin-nomination-review 519 s, admin-account-flows 408 s, contestant-entry-scan 577 s | 0.0 s, 0.0 s, 0.0 s, then contestant-entry-scan at 204.6 s on the first freed slot |
| Phase 3 makespan | 405.9 s (bound 318.7, slack 87.2) | 392.9 s (bound 392.1, slack 0.7) |
| Phase 3 starts | contestant-entity-selection at offset 98.3 s | entity-selection, entry-phone and journey all at offset 0.0-0.2 s |

- The phase-2 makespan is not comparable to the full run. This run leaves out the phase-2 projects outside the anchor closure: a11y-smoke, performance, bank-auth, cold-entry-dataroot, voter-dark-mode, voter-journey-mobile, voter-alliance, voter-nominations, voter-results-redraw, invitation-contract and invitation-landing. Their definitions did not change, only their queue position. Their concurrency under the new order is proven by the phase's final full run (plan 06), which is also where the saving is judged.
- Phase 3 saved only 13 s here, against the 1.5 min the plan expected. Phase 3 has no work outside the closure, so this run already holds all of it. contestant-entity-selection now starts alongside the other two long serial projects, and its busy time rose from 306.9 s to 392.1 s under that three-way contention, so the phase is now at its lower bound (slack 0.7 s). Phase 3 cannot gain any more from queue order alone on this host. admin-contestants likewise rose from about 504 s to 540 s while it ran beside the other two admin projects. Plan 06 should read these per-project busy times as well as the makespans.

## Deviations from Plan

1. **[Rule 1 - Precision] Combined guard.** The unknown-name check and the duplicate check are one guard that names every offending entry, rather than two throws. The red proof used one entry of each kind and both were named.
2. **The test extracts with sed inside bash.** As the plan suggested, the test pulls both functions out with a single `sed -n` that `bash -c` runs through `eval`. The environment holds only `PATH` plus the case's own variables, so `CI`, `GITHUB_ACTIONS`, `E2E_SLOW_HOST` and `WORKERS` are unset unless a case sets them.
3. **No shellcheck.** It is not installed here and the repo does not lint shell in CI, so there was nothing to compare against.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: tests/tests/utils/e2eRunPosture.test.ts; tests/scripts/e2e-run.sh contains `config_workers` and `expected_workers=$(expected_workers)`; tests/playwright.config.ts contains `LONG_SERIAL_FIRST` and `QUEUED_PROJECTS`
- FOUND commits: ec74a4fc5, 032c0bc64
- FOUND: tests/e2e-runs/250-03-lpt/wrapper-exit = 0, env-posture.txt expected_workers=3
