# Phase 205 — closing full-suite run (made by the orchestrator on the merged wave tree)

PHASE_E2E: recorded under § Wave B final full run below (green).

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

Filled below (§ Wave B final full run) from the orchestrator's run: exit status, totals (passed, failed, did not run, flaky, skipped), the per-project table (baseline, expected, actual) and the applied migrations before and after. `PHASE_E2E=green` only for a complete, non-void run with 0 failed and 0 did-not-run tests whose counts reconcile.

## Wave B close (2026-12-02)

**Red-first browser runs not shown.** Per the operator's ruling of 2026-12-02 (`.planning/v2.18-OPERATOR-DECISIONS-2026-12-01.md` § 5), the perm-chain red-first runs of this phase (`perm-candidate-editing`) are not shown in a browser; their unit and component tests were seen red first. Covering green run: `tests/e2e-runs/waveB-201fix-perm-closed-2`, `--project perm-closed-project`, 872/872 (205's +30 included), exit 0, no void marker.

## Wave B final full run (2026-12-02)

PHASE_E2E=green

- **Run:** `tests/e2e-runs/waveB-final-full`, `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/waveB-final-full --no-db-reset --no-watch` (no `--project`) under the shared E2E lock, on branch `gsd/v2.18-wave-b-merge`. Run HEAD `f76480489`; its code is that of `5eeccd496`, the last code commit (the commits after it change `.planning/` only). Started 2026-12-02T11:06:31Z, ended 11:56:40Z (49.1 min, 3 workers).
- **Result:** 872 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run (`results.json` stats: expected 872, unexpected 0, flaky 0, skipped 0). Wrapper exit 0, no `VOID-host-suspend.txt`. Migrations 00001–00010 applied, equal to the tree's (`00008_nomination_write_integrity`, `00009_project_default_locale`, `00010_candidate_mail_locale_and_brand`).
- **Baseline:** `tests/e2e-runs/196-full`, 773/773 at `94df882d2`.
- **Reconciliation**, per project from the two runs' `results.json`. Every project not listed has the same count in both runs:

| Project | 196-full | waveB-final-full | Delta | Named delta (source) |
|---|---|---|---|---|
| `perm-contestant-nominations` | 106 | 164 | +58 | Phase 201: 201-03 +3, 201-04 +7, 201-05 +40, 201-06 +8 (`201-07-full-run.md`) |
| `voter-locale-prefix` | 0 | 3 | +3 | Phase 202: 202-02 (`202-06-full-run.md`) |
| `candidate-mail` | 0 | 3 | +3 | Phase 203: 203-04 (`203-04-SUMMARY.md`) |
| `client-error-reporting` | 0 | 5 | +5 | Phase 204: 204-03 (`204-04-full-run.md`) |
| `perm-candidate-editing` | 0 | 28 | +28 | Phase 205: 205-01..06 (`205-07-full-run.md`) |
| `data-setup-perm-candidate-editing` | 0 | 1 | +1 | Phase 205: 205-01 |
| `data-teardown-perm-candidate-editing` | 0 | 1 | +1 | Phase 205: 205-01 |
| **Total** | **773** | **872** | **+99** | 58 + 3 + 3 + 5 + 30 |

Every project's actual delta equals its named delta; no project differs.

- **Dev-server log scans** (`tests/e2e-runs/waveB-final-full/devserver.log`, 8554 lines): `but this build's base locale is` 0 lines; `project_default_locale answered no value` 0; `reading 'map'` 0; `"msg":"Client error"` 7 lines, all probe lines of `client-error-reporting` (see the Phase 204 evidence), 0 non-probe findings; `"msg":"Client error reports dropped"` 0. Vite's `[Unhandled error]` / `[Unhandled rejection]` client lines: 21, of which 7 are the same probes and 14 are `AbortError: The play() request was interrupted …` rejections of a media element (the reporter drops an `AbortError` by design, so they produce no `Client error` record).
- **Earlier wave B runs on the merged tree:** `waveB-full-1`, `waveB-full-2` (red; diagnosed and fixed by the commits listed below), `waveB-201fix-perm-closed-1` (red), `waveB-201fix-perm-closed-2` (`--project perm-closed-project`, 872/872, exit 0, no void marker), then the red-first and voter-guard runs recorded in the plans' evidence files (operator decisions 2026-12-01 § 5).

### Phase 205 on this run

- **Count:** `perm-candidate-editing` 28 = 0 + 28, `data-setup-perm-candidate-editing` 1, `data-teardown-perm-candidate-editing` 1, `contestant-a11y-scan` unchanged (the rewritten reach of `cand-question-unsaved-logout`, +0); every other project +0 from this phase. This run is also the covering run of 205-01..06.
- **Wave B fix commits touching this phase's code or specs:** `0f54f56b8` fix(205): bind each answer input's validity to a defined value (`questions/all/+page.svelte`; its unit case was red before the fix). Without it the every-question page rendered no card in the dev runtime (`props_invalid_value`), which the stubbed unit test had hidden.
- - **Frontend unit suite on the same tree** (`yarn workspace @openvaa/frontend test:unit` at `f76480489`, run at this close): 373 files passed, 1 skipped; 10133 tests passed, 33 skipped; exit 0. The repository-wide `yarn test:unit`, `test:db` and `db:lint:sql` were not re-made at this close (no database is touched by it); the database legs were green on each phase branch (see the gates above) and the merged tree's migrations applied cleanly in the full run.

### Not covered by the browser

- The perm-chain red-first browser runs of 205-01, 205-03 (02 and 03), 205-05 and 205-06 are **not shown** (operator ruling 2026-12-02, § 5); their unit and component tests were seen red first, and the browser tests are shown green only.
