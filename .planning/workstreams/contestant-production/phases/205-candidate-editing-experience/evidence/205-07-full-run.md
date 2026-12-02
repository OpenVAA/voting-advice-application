# Phase 205 — closing full-suite run (deferred to the orchestrator)

PHASE_E2E=deferred

Under the wave B execution rules (2026-12-01) no E2E run is made in the phase worktree: the closing full run is made by the orchestrator on the merged wave tree. This file holds what that run is judged against.

- Branch: `gsd/v2.18-phase-205-exec`, HEAD at the end of the source work: `61404fd22` (2026-12-01).
- Baseline: the last full run on record, `tests/e2e-runs/196-full`, 773/773 at `94df882d2` (760 titles), unless a later full run is on record when the orchestrator runs.
- Migrations: Phase 205 adds none; this tree holds `00001`..`00007`.

## Command (as the plan asks)

```bash
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/205-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/205-full --no-db-reset --no-watch'
```

`tests/e2e-runs/205-db-check.sh` is the script in 205-01-PLAN.md's conventions block. Exit 8 → keep the dir and run again under `205-full-2`; exit 9 → record and restore the stack.

## Expected per-project deltas against the baseline

| Plan | `perm-candidate-editing` | `data-setup-perm-candidate-editing` | `data-teardown-perm-candidate-editing` | `contestant-a11y-scan` | Others |
|------|--------------------------|-------------------------------------|----------------------------------------|------------------------|--------|
| 205-01 | +5 (3 tests, 2 scans) | +1 | +1 | +0 | +0 |
| 205-02 | +6 (4 tests, 2 scans) | — | — | +0 | +0 |
| 205-03 | +8 (4 tests, 4 scans) | — | — | +0 | +0 |
| 205-04 | +0 | — | — | +0 | +0 |
| 205-05 | +5 (3 tests, 2 scans) | — | — | +0 | +0 |
| 205-06 | +4 (2 tests, 2 scans) | — | — | +0 (reach of `cand-question-unsaved-logout` rewritten) | +0 |
| **Sum** | **+28** | **+1** | **+1** | **+0** | **+0** |

Measured with `cd tests && npx playwright test --list --project perm-candidate-editing`: 28 tests in `[perm-candidate-editing]`, plus the setup and the teardown. Phases merged into the wave tree add their own rows, each from its SUMMARY.

## Unit suite

`yarn test:unit` at `61404fd22`: every workspace green except `@openvaa/dev-seed`'s integration-tier wiring test (no root `.env` in the worktree; `deferred-items.md` item 2); turbo stopped before the frontend, whose suite was then run alone: 357 files, 9901 passed, 33 skipped, 0 failed.

## Result

To be filled by the orchestrator's run: exit status, totals (passed, failed, did not run, flaky, skipped), the per-project table (baseline, expected, actual) and the applied migrations before and after. `PHASE_E2E=green` only for a complete, non-void run with 0 failed and 0 did-not-run tests whose counts reconcile.

## Wave B close (2026-12-02)

**Red-first browser runs not shown.** Per the operator's ruling of 2026-12-02 (`.planning/v2.18-OPERATOR-DECISIONS-2026-12-01.md` § 5), the perm-chain red-first runs of this phase (`perm-candidate-editing`) are not shown in a browser; their unit and component tests were seen red first. Covering green run: `tests/e2e-runs/waveB-201fix-perm-closed-2`, `--project perm-closed-project`, 872/872 (205's +30 included), exit 0, no void marker.
