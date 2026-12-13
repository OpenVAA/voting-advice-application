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

(Filled in after the run.)
