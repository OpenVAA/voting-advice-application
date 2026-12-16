---
phase: 251-ci-speed-and-tooling
plan: 07
subsystem: e2e-wrapper, ci
tags: [e2e, wrapper, ci, playwright-queue]
requires: [251-06]
provides:
  - "e2e-run.sh --no-restore: skips the closing yarn db:stop/db:start; restore=skipped in env-posture.txt, 'restore: skipped (--no-restore)' in restore.txt; exit 9's restore half does not apply"
  - "restore_wanted, the teardown's restore decision, unit-tested by extraction"
  - "admin-access last in LONG_SERIAL_FIRST"
  - "e2e-visual's run and e2e-tests' consent-free run pass --no-restore, held by mainWorkflowGates"
affects: [tests/scripts/e2e-run.sh, tests/playwright.config.ts, .github/workflows/main.yaml]
tech-stack:
  added: []
  patterns: ["wrapper decision extracted into a top-level function and tested with sed + clean bash"]
key-files:
  created:
    - tests/tests/utils/e2eRunRestore.test.ts
    - .planning/workstreams/test-speed-debt/phases/251-ci-speed-and-tooling/deferred-items.md
  modified:
    - tests/scripts/e2e-run.sh
    - tests/README.md
    - tests/playwright.config.ts
    - .github/workflows/main.yaml
    - scripts/tests/mainWorkflowGates.test.ts
decisions:
  - "--no-restore is NOT safe back-to-back: a wrapper run right after one exits 9 at preparation (edge-runtime container gone). The flag is documented for a run followed only by stopping the stack"
  - "CI: --no-restore on 2 wrapper runs (e2e-visual, consent-free); the main E2E run keeps its restore, which the consent-free run needs"
  - "admin-access appended last to LONG_SERIAL_FIRST; it is fullyParallel: false, so the list's doc comment already fits and was not changed"
metrics:
  duration: ~25 min
  completed: 2026-12-13
  tasks: 3
  commits: 4
requirements-completed: []
---

# Phase 251 Plan 07: --no-restore and admin-access queue order Summary

The wrapper takes `--no-restore`, which skips its closing stack restart (17 s here: stop 6 s, start 10 s). The back-to-back proof failed, though: a wrapper run right after a `--no-restore` run refuses the stack with exit 9. So the flag is documented, and wired in CI, only for runs that are followed by nothing but "Stop Supabase". That is two CI runs (e2e-visual, consent-free), not three. `admin-access` is now queued first among the unlisted projects of its phase.

## Commits

| Task | Commit | What |
| ---- | ------ | ---- |
| 1 | bce46bea2 | `--no-restore`, `restore_wanted`, restore.txt/env-posture.txt records, header + README, `e2eRunRestore.test.ts` |
| 2 | e0979df1c | `'admin-access'` appended to `LONG_SERIAL_FIRST` |
| 1 (fix) | d4b171b2c | flag docs narrowed after run B: for a run followed only by stopping the stack |
| 3 | 1490510d3 | `--no-restore` on e2e-visual and the consent-free run; `mainWorkflowGates` rule and three planted-copy controls |

## Proofs

**Task 1**
- RED (before the wrapper edit): `yarn test:unit:tests e2eRunRestore` gave 4 failed / 4 (no `restore_wanted`, no flag in `--help`).
- GREEN: `e2eRunRestore` + `e2eRunPosture` 14/14. `bash -n` clean. `--self-test` passed 12 cases. `e2eDocPreconditionGate` 7/7. `grep -c -- '--no-restore' e2e-run.sh` gives 7.
- Default path unchanged: in teardown, `if [ "$IDP_STARTED" = true ]` became `if [ "$(restore_wanted)" = yes ]`. `restore_stack` and the 0/1 to 9 mapping are untouched. The skip line and the restore.txt note sit in a new `elif [ "$IDP_STARTED" = true ]` branch. Run C confirms `restore: ok`.

**Task 2**
- `npx playwright test --list`: 1032 tests in 159 files before and after. `--project admin-access`: 872 tests in 138 files.
- `node tests/scripts/e2e-project-graph.mjs`: exit 0, with byte-identical sorted output before and after (no phase or dependency change).
- `yarn test:unit:tests`: 27 files, 581 tests.

**Targeted E2E runs (bank-auth, `--no-db-reset --no-watch`, E2E_SLOW_HOST=1)**

| Run | Flags | Exit | Void | bank-auth passed / failed / did not run | Wall | Restore |
| --- | ----- | ---- | ---- | --------------------------------------- | ---- | ------- |
| 251-07-a-norestore | `--no-restore` | 0 | no | 14 / 0 / 0 (16 with setup + teardown) | 26 s | `restore=skipped`; restore.txt `restore: skipped (--no-restore)` |
| 251-07-b-after | none, right after A | **9** | no | not reached | 3 s | none (preparation refused) |
| 251-07-c-default | none, after a manual `yarn db:stop && yarn db:start` | 0 | no | 14 / 0 / 0 | 42 s | `restore: ok`, stop 6 s + start 10 s |
| 251-07-d-head | none, at HEAD 1490510d3 | 0 | no | 14 / 0 / 0 | 41 s | `restore: ok`, stop 6 s + start 11 s |

- The bank-auth titles of A, C and D equal 250-rebased-ref's 14, sorted and diffed.
- Measured cost the flag saves: 17 s a run (C's restore.txt, 19:46:39 to 19:46:56).

**Task 3**
- RED, with the test extended and main.yaml unchanged: 5 failed / 12 passed. The live rule named 2 violations (both last runs lack the flag). The per-job check gave `[false]` for e2e-visual where `[true]` was expected. The three controls failed on the baseline (one plant did not apply, two returned extra violations).
- GREEN: `mainWorkflowGates` 17/17. `yarn workspace @openvaa/repo-gates test:unit` 357 passed / 1 skipped. `yarn test:unit:infra` 29 files / 1046 tests. `yarn lint:workflows`: actionlint found nothing. `grep -c 'e2e-run.sh.*--no-restore' main.yaml` gives 2.
- `infra/scripts/main-e2e-workflow.test.ts` does not pin the wrapper command lines, so it is unchanged.

## Test-count deltas against 250-rebased-ref

No test was added or removed. Every project's delta is 0, and the `--list` total is 1032 before and after. The bank-auth titles are unchanged. The queue effect of `admin-access` is judged in plan 08's full run.

## Deviations from Plan

**1. [Plan branch, measured] Run B red: `--no-restore` is not safe back-to-back**
- **Found during:** Task 2, run B.
- **Issue:** B exited 9 three seconds in: "the edge-runtime container supabase_edge_runtime_openvaa-local is not running, so host.docker.internal could not be looked up inside it". When `supabase functions serve` stops, it removes the container (after A, `docker ps -a` listed no edge container). `yarn db:start` alone does not bring it back, and the wrapper's preparation needs it before it starts its own function server. The research note's assumption that "the next wrapper run starts `supabase functions serve` itself" missed that preparation step.
- **Root cause, not flake:** this is deterministic. Making the next run restart the stack itself would only move the same 17 s, so I did not do it.
- **Action, per the plan's fallback:** the flag's docs (wrapper header, tests/README.md) now say it is for a run followed only by stopping the stack, and that a later wrapper run refuses with 9 (commit d4b171b2c). CI wires it on 2 runs, not 3. The test asserts that an earlier wrapper run in a job does NOT pass it. I restored the stack with `yarn db:stop && yarn db:start`, and green runs C and D followed.
- **Unmet must-have:** "A wrapper run made right after a `--no-restore` run prepares the identity provider and passes" is false as measured. The plan anticipated this case.
- **CI saving:** about 2 x 19 s a pipeline (e2e-visual, consent-free), not 3 x.

**2. [Rule 2 - Test scope] Rule asserted generally, with planted-copy controls**
- The CI rule is a function over every job of main.yaml: the last wrapper run passes the flag and only Stop Supabase (`if: always()`) runs a command after it, and earlier wrapper runs do not pass it. It has standing controls for a missing flag, a flag before another wrapper run, and a command planted before Stop Supabase.

## Deferred

- `deferred-items.md`: e2e-tests' "Print the edge runtime's log" step runs `docker logs` on a container recreated by the restore, so it holds none of the run's function log. The run's `idp-functions.log` holds it. This predates the plan, and the step is pinned by `infra/scripts/main-e2e-workflow.test.ts`.

## Coordination check

`git log $(git merge-base HEAD <b>)..<b>` on the six plan files plus `infra/scripts/main-e2e-workflow.test.ts`:
- origin/feat/voter-production-readiness: `836744f95`, on tests/playwright.config.ts (a voter-journey timing entry, 136 to 139), not `LONG_SERIAL_FIRST`.
- origin/feat/admin-content-editing: `68df53905`, on tests/playwright.config.ts (admin-a11y-scan project and `PERM_CHAIN_ANCHOR`), not `LONG_SERIAL_FIRST`.
- origin/akita-ship-wip, origin/feat/v2.18-contestant-production: 0 commits.
- No overlap with any line this plan changed.

## Stack state

The stack ended in its normal state: run D ended with `restore: ok`, and the edge-runtime container is running. STATE.md and ROADMAP.md were not touched, per the orchestrator.

## Self-Check: PASSED
