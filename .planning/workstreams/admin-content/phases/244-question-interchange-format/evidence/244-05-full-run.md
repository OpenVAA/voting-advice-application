# 244-05 — the phase's full E2E run `244-full`

## Expected total, written before the run

- **Last full run on record** (STATE.md on HEAD): `243-full`, read by its absolute path
  `/home/user/wt-243/tests/e2e-runs/243-full/summary.json`. HEAD `ee1234fa1`, total 1028, passed 1028, failed 0, flaky 0,
  skipped 0, didNotRun 0, 138 projects. `ee1234fa1` is an ancestor of this worktree's HEAD.
- **Plans committed on this HEAD since that run, with their E2E test-count deltas** (from each plan's SUMMARY and
  `*-e2e.md` evidence on HEAD):

| Plan | Delta | Source |
|---|---|---|
| 244-01 | 0 | 244-01-SUMMARY § E2E (no project affected, no spec or fixture) |
| 244-02 | 0 | 244-02-SUMMARY / `evidence/244-02-e2e.md` (every project of each closure delta 0, titles equal) |
| 244-03 | 0 | 244-03-SUMMARY / `evidence/244-03-bundle-and-e2e.md` (`voter-journey` 3/3, delta 0) |
| 244-04 | 0 | 244-04-SUMMARY / `evidence/244-04-e2e.md` ("Summed deltas for the phase-close full run: +0 tests") |
| 244-05 | 0 | this plan changes no spec, fixture or source the suite drives (skills, README, evidence) |
| 241-01 | 0 | 241-01-SUMMARY (no E2E; helper self-tests only) |
| 241-02, 241-03 | 0 | already inside `243-full` (`d5e39461b`, `dc9c7af45` are ancestors of `ee1234fa1`); no E2E in either plan |
| 241-04 | 0 | 241-04-SUMMARY / `241-04-e2e.md` ("summed project delta for this plan is 0") |
| 241-05 | 0 | 241-05-SUMMARY / `241-05-e2e.md` |
| 241-06 | 0 | 241-06-SUMMARY / `241-06-e2e.md` |
| 241-07 | 0 | 241-07-SUMMARY / `241-07-e2e.md` (all 118 projects of the admin-access closure +0) |
| 241-08 | 0 | 241-08-SUMMARY / `241-08-e2e.md` |
| 241-09 | not on HEAD | no `241-09` commit on HEAD (`git log --grep=241-09 HEAD` empty) and no `admin-a11y-scan` project in `tests/playwright.config.ts`; contributes nothing to this run |

- **Expected: passed 1028 (= 1028 + 0), skipped 0, failed 0, flaky 0, didNotRun 0, 138 projects, titles equal to
  `243-full`.** If a later pull before the hold brings in 241-09, this section is recomputed and recommitted before the
  run starts.

## Run

Command (one hold, from `/home/user/wt-244`, detached and polled; `E2E_SLOW_HOST=1`):

```
flock -o /tmp/claude-0/openvaa-stack.lock bash -c 'cd /home/user/wt-244 && G=.planning/workstreams/admin-content/phases/244-question-interchange-format/scripts/applied-gate.sh && (docker ps --format "{{.Names}}" | command grep -qx supabase_edge_runtime_openvaa-local || (yarn db:stop && yarn db:start)) && yarn db:reset && $G 05-full with-00029 && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/244-full --no-db-reset --no-watch'
```

Hold acquired 2026-12-13T14:32:46Z (the lock was free). The edge runtime container was not up, so the hold ran
`yarn db:stop && yarn db:start` before the reset. Gate line (`evidence/244-applied-versions.txt`):

`2026-12-13T14:33:05Z bc2547025 05-full applied=[00001 … 00027 00028 00029] PASS` (all 29 versions, `00028` applied
because `00028_question_integrity_guards.sql` is committed on HEAD).

## Result

| Field | Value |
|---|---|
| Run dir | `/home/user/wt-244/tests/e2e-runs/244-full` |
| HEAD (`head`) | `bc2547025a1d0f90481922b373fd0e17e952a3eb` (contains 244-01..05's commits and 241-01..08's) |
| Started / ended | 2026-12-13T14:33:05Z / 2026-12-13T15:26:39Z (Playwright 52.9 min, 3 workers under `E2E_SLOW_HOST=1`) |
| Wrapper exit | 0 (hold exit 0); preflight failures 0, successes 1; restore ok; no `VOID-host-suspend.txt` |
| Counts (`node tests/scripts/e2e-evidence.mjs tests/e2e-runs/244-full`) | total 1028, passed 1028, failed 0, flaky 0, skipped 0, didNotRun 0 |
| Expected | passed 1028, skipped 0 — **met** |

## Per-project reconciliation against `243-full`

Baseline: `/home/user/wt-243/tests/e2e-runs/243-full/summary.json` (`byProject`) and `results.json`.

- `byProject` counts (total, passed, failed, flaky, skipped, didNotRun; `durationMs` ignored) compared for all 138
  projects of each run: **0 differ**, no project added or removed.
- Test titles (project :: suite path > title, from `results.json`): 1028 in each, **0 added, 0 removed**.

`244-full` is the new last full run on record.
