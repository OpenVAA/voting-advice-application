---
phase: 216-ranking-questions-end-to-end-seed-data-specs-sign-off-and-do
plan: 02
subsystem: e2e
tags: [e2e, ranking, matching, voter-journey, contestant-journey]
requires:
  - "216-01: the base dataset's complete info ranking (test-e2e-base-qu-info-ranking), answered C, A, B"
provides:
  - "voter-journey 'ranking matching': a voter's re-ranking moves POLAR_MAX's and POLAR_MIN's scores down, keeps their order, shows in POLAR_MAX's comparison table and is undone by restoring the ranking"
  - "contestant-journey 13.6: the complete info ranking ranked, moved, cleared and saved by keyboard on the profile, Save blocked until all three are ranked, focus kept on the input after Start over, the row within the viewport"
  - "contestant-journey 21: the preview shows the info ranking and base-9 as the candidate's own ranking lists, with no comparison table"
  - "tests/tests/utils/ranking.ts rerank(scope, labels); testIds.shared.ranking.compareLabel; contestantPreviewPage.expectRanking"
affects:
  - "216-04 (scans) reuses the walk to base-9 and the drawer's opinions tab"
key-files:
  modified:
    - tests/tests/specs/voter/voter-journey.spec.ts
    - tests/tests/specs/contestant/contestant-journey.spec.ts
    - tests/tests/utils/ranking.ts
    - tests/tests/utils/testIds.ts
    - tests/tests/fixtures/contestant/contestantPreviewPage.fixture.ts
decisions:
  - "216-02: the comparison's row labels are read through a new test id, ranking-compare-label, on RankingCompare's label cells (already rendered by the component; the test id was missing from the test-id map only)"
  - "216-02: the voter test pins equality of the restored scores with the first reading, which proves the re-ranking alone moved them"
metrics:
  completed: 2026-12-11
  tasks: 2
requirements-completed: [DEV-02]
---

# Phase 216 Plan 02: Ranking questions in the journeys — Summary

A voter's ranking now has browser proof that it moves the results. Re-ranking base-9 from A, B to D, C lowers both polar candidates' scores while their order holds. POLAR_MAX's comparison table shows the two rankings side by side with no shared rank. Restoring A, B gives back the first scores exactly. On the Contestant App, the unregistered candidate ranks the complete info ranking by keyboard: Save is blocked until all three are ranked, then Move up, Start over and a reload are walked. The preview shows both of the candidate's rankings as ordered lists, without a comparison table.

## Commits

| Commit | What |
|--------|------|
| 71e4d9c11 | test: voter-journey 'ranking matching', `rerank`, the `compareLabel` test id |
| 3c885671d | test: contestant-journey 13.6 (profile) and 21 (preview), `expectRanking` |

## Red first (each change local, never committed; `git diff HEAD -- apps/` empty after)

| Run | Local change | Exit | Result | Where it failed |
|-----|--------------|------|--------|-----------------|
| 216-02-voter-red | the voter's matching dropped preference-order questions | 1 | 4/5 | `after.max < before.max` (100 vs 100), the new test only |
| 216-02-voter-green | none (spec only) | 0 | 5/5 | — |
| 216-02-contestant-red | `InfoAnswer.svelte` ranking branch disabled | 1 | 4 passed, 1 failed, 2 skipped (serial) | the preview's info ranking labels (step 21) |
| 216-02-contestant-red-opinions | `EntityOpinions.svelte` ranking branch disabled | 1 | 4 passed, 1 failed, 2 skipped | the preview's opinions ranking labels (step 21) |
| 216-02-contestant-red-profile | `RankingInput.svelte` focus after Start over removed | 1 | 4 passed, 1 failed, 2 skipped | `pool.first()` toBeFocused (step 13.6) |

An earlier attempt, `216-02-contestant-red-opinions-aborted-wrong-mutation`, disabled only the contestant sub-branch, which falls through to the same display; it was stopped and is not evidence.

## Targeted runs (after the last code commit, 3c885671d; `--no-db-reset --no-watch`, one project each)

| Project | Dir | Exit | Passed/Total | Plan base | Delta |
|---------|-----|------|--------------|-----------|-------|
| voter-journey | 216-02-voter-journey | 0 | 5/5 | 4 | +1 |
| contestant-journey | 216-02-contestant-journey | 0 | 7/7 | 7 | +0 |
| voter-journey-mobile | 216-02-voter-journey-mobile | 0 | 3/3 | 3 | +0 |
| contestant-a11y-scan | 216-02-contestant-a11y-scan | 0 | 51/51 | 51 | +0 |
| cold-entry-dataroot-contestant | 216-02-cold-entry-dataroot-contestant | 0 | 5/5 | 5 | +0 |

None void; 0 failed, flaky or did-not-run. Titles pinned against `tests/e2e-runs/216-02-base/`: voter-journey adds exactly one, `ranking matching › re-ranking the ranking question moves every candidate who ranked it by the same distance, and restoring it restores the scores`; every other title is unchanged.

## Gates

`yarn typecheck:tests` clean; eslint on the changed spec, fixture and util files clean; the soft-assertion budget is unchanged (the new assertions are hard).

## Deviations

- `testIds.shared.ranking.compareLabel` was added (not listed in the plan) so the comparison's two columns are read by test id rather than by cell position.

## Self-Check: PASSED
