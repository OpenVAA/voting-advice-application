---
phase: 216-ranking-questions-end-to-end-seed-data-specs-sign-off-and-do
plan: 01
subsystem: dev-seed, e2e
tags: [dev-seed, ranking, e2e, visual-regression]
requires:
  - "Phase 213: base-9 in the base dataset; Phase 215: RankingDisplay on the info tab and the preview"
provides:
  - "test-e2e-base-qu-info-ranking: a complete info ranking (3 choices, no bounds, sort order 12), answered C, A, B by every candidate with the default info answers"
  - "The demo template: a partial (5 choices, max 3) and a complete (4 choices) opinion ranking and a complete info ranking in a new info category; opinion questions round-robin over the opinion categories only"
  - "testIds.shared.ranking.{startOver,displayLabel,displayUnranked}"
  - "voter-journey: CA-AA-Special's info tab holds 15 items and the info ranking reads C, A, B"
  - "Visual baselines re-captured in the pinned container"
affects:
  - "216-02 (journeys), 216-04 (scans) build on the info ranking"
key-files:
  modified:
    - packages/dev-seed/src/templates/e2e/base.ts
    - packages/dev-seed/tests/templates/base.test.ts
    - packages/dev-seed/src/templates/default.ts
    - packages/dev-seed/src/templates/defaults/questions-override.ts
    - packages/dev-seed/tests/templates/default.test.ts
    - packages/dev-seed/tests/integration/default-template.integration.test.ts
    - packages/dev-seed/src/cli/help.ts
    - packages/dev-seed/README.md
    - tests/tests/specs/voter/voter-journey.spec.ts
    - tests/tests/specs/contestant/contestant-journey.spec.ts
    - tests/tests/utils/testIds.ts
    - tests/playwright.config.ts
    - tests/tests/specs/visual/__screenshots__/visual-regression.spec.ts/*.png (all four)
decisions:
  - "216-01: the questions override reads category_type from ctx.refs.question_categories, which the pipeline fills with the full emitted rows (the public type narrows them to the external id); a category with no type counts as opinion, the generator's default"
  - "216-01: the demo's info ranking is required false and allow_open false; the opinion rankings keep the opinion rows' required/allow_open true"
  - "216-01: voter-journey's soft-assertion budget grows 136 -> 139 for the three info-ranking checks (header records the reason); the label check is written on one line so the budget's counter sees it"
  - "216-01: all four visual baselines committed, not only the two contestant ones: the voter shots were already stale since base-9 was added in 213 (last baseline 2026-12-06, base-9 2026-12-10); a check run with the old voter PNGs failed 2/8 (2098 px, CA-AA-Special 82 % -> 83 %)"
metrics:
  completed: 2026-12-11
  tasks: 3
requirements-completed: [DEV-01, DEV-02]
---

# Phase 216 Plan 01: Ranking questions in both datasets — Summary

Both datasets now hold ranking questions. The base E2E dataset gains one complete info ranking, which every candidate with the default info answers ranks C, A, B. The demo template gains a partial and a complete opinion ranking and a complete info ranking in a new info category. Every pin of the demo's mix now says 29 questions and 5 categories. The one journey expectation the new row breaks (CA-AA-Special's 14 info items) is updated red first, and the 14 base-dataset projects that read info answers, the profile or the preview are green at +0. The visual baselines were re-captured in the pinned container.

## Commits

| Commit | What |
|--------|------|
| e8e83181c | feat: the base dataset's complete info ranking, with unit tests [package] |
| 6aeb2c5fc | feat: the demo template's three rankings, the opinion-only round-robin and every pin [package] |
| 437d38a1a | test: voter-journey 15 info items + the ranking's order, the profile list, the three test ids, the soft budget |
| 4b842f0c9 | test: the four visual baselines, re-captured in the pinned container |

## Red first

- `base.test.ts` "ranking questions": 3 failed at the plan base (the row was missing), green after.
- `default.test.ts`: 10 failed at the plan base (Tests 11, 12, 16a–d, 23, 24, 27, 28), green after; 34/34.
- `tests/e2e-runs/216-01-voter-journey-red` (seed changed, spec not): exit 1, 3/4, the single failure `toHaveCount` 14 expected, 15 received on the info items, nowhere else. (An earlier attempt, `216-01-voter-journey-red-aborted-dirty`, aborted at config load because the spec was being edited during the run; it is not evidence.)
- `contestant-journey`'s `expectQuestionsVisible` is not an exact list, so adding `[qu-info-ranking]` is a non-red addition.

## Demo seed evidence

`yarn db:reset-with-data` (exit 0: 29 questions, 5 question categories, 327 candidates), then:

```
select q.external_id, qc.category_type, jsonb_array_length(q.choices), q.custom_data->'max', count(answered), count(array answers) ...
 seed_q_026 | opinion | 5 | 3 | 327 | 327
 seed_q_027 | opinion | 4 |   | 327 | 327
 seed_q_028 | info    | 4 |   | 327 | 327
```

`tests/integration/default-template.integration.test.ts` against the local stack (SUPABASE_URL, keys from `supabase status -o env`, `DEV_SEED_INTEGRATION_REQUIRED=1`, `npx vitest run tests/integration/default-template.integration.test.ts` in `packages/dev-seed`): 3/3 passed. Whole dev-seed unit suite: 1287/1287.

## Targeted runs (after the last code commit, 437d38a1a; `--no-db-reset --no-watch`, one project each)

| Project | Dir | Exit | Passed/Total | Plan base | Delta |
|---------|-----|------|--------------|-----------|-------|
| voter-journey | 216-01-voter-journey | 0 | 4/4 | 4 | +0 |
| voter-journey-mobile | 216-01-voter-journey-mobile | 0 | 3/3 | 3 | +0 |
| cold-entry-dataroot | 216-01-cold-entry-dataroot | 0 | 5/5 | 5 | +0 |
| cold-entry-dataroot-contestant | 216-01-cold-entry-dataroot-contestant | 0 | 5/5 | 5 | +0 |
| voter-results-redraw | 216-01-voter-results-redraw | 0 | 7/7 | 7 | +0 |
| contestant-journey | 216-01-contestant-journey | 0 | 7/7 | 7 | +0 |
| contestant-a11y-scan | 216-01-contestant-a11y-scan | 0 | 51/51 | 51 | +0 |
| a11y-smoke | 216-01-a11y-smoke | 0 | 22/22 | 22 | +0 |
| contestant-entry-phone | 216-01-contestant-entry-phone | 0 | 118/118 | 118 | +0 |
| contestant-entry-scan | 216-01-contestant-entry-scan | 0 | 47/47 | 47 | +0 |
| admin-contestants | 216-01-admin-contestants | 0 | 48/48 | 48 | +0 |
| admin-nomination-review | 216-01-admin-nomination-review | 0 | 49/49 | 49 | +0 |
| voter-alliance | 216-01-voter-alliance | 0 | 3/3 | 3 | +0 |
| voter-portrait-cache | 216-01-voter-portrait-cache | 0 | 3/3 | 3 | +0 |

None void; 0 failed, flaky or did-not-run. Titles unchanged (no test added or renamed). Plan-base listings in `tests/e2e-runs/216-01-base/`.

## Visual baselines (D-05)

The pinned image `mcr.microsoft.com/playwright@sha256:eff16c30…` was present locally. With the host prerequisites (`yarn build`, the stack up, `PUBLIC_PROJECT_ID=…e2 yarn workspace @openvaa/frontend dev --host 0.0.0.0`):

- `216-01-visual-rebaseline` (`--update-snapshots-all`): exit 0, 8/8. All four PNGs changed.
- `216-01-visual-check` (the two voter PNGs restored to HEAD): exit 1, 2 failed: voter-results-desktop and -mobile differ by 2098 px. CA-AA-Special's card reads 83 % where the old baseline read 82 %, and its first submatch 89 where it read 88. The baselines date from 2026-12-06, before base-9 joined the walk (2026-12-10), so they were stale before this phase.
- `216-01-visual-rebaseline-r2` (`--update-snapshots-all`): exit 0. `216-01-visual-check-r2` (no update flag): exit 0, 8/8 expected, 0 unexpected. All four PNGs committed.

## Deviations

- The soft-assertion budget guard in `tests/playwright.config.ts` had to be raised (136 → 139). The plan did not list it.
- All four visual baselines are committed, not two (reason above).

## Self-Check: PASSED
