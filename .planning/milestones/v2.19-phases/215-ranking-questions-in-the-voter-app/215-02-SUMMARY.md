---
phase: 215-ranking-questions-in-the-voter-app
plan: 02
subsystem: frontend
tags: [voter-app, ranking, entity-details, matching, e2e]
requires:
  - "Plan 215-01: RankingDisplay, RankingCompare, lib/testing/axe.ts"
  - "Phase 211: PreferenceOrderQuestion.ensureValue, formatAnswer's ranking branch, Borda imputation"
provides:
  - "EntityOpinions ranking branch: RankingCompare (both ranked), RankingDisplay (one side), the entity's own in the Contestant App's preview"
  - "InfoAnswer ranking branch: RankingDisplay, or one escaped tag per ranked choice in the tag format"
  - "EntityInfo lays an info ranking out vertically"
  - "The voter's answer on an entity's opinions passes through question.ensureAnswer (review WR-01)"
  - "voter-journey: a cleared ranking is deleted from the persisted store, and CA-AA-Special's ranking is the comparison table"
affects:
  - "Phase 216: route-level scans and E2E of info rankings and of the preview build on these displays"
tech-stack:
  added: []
  patterns: ["stored-answer count read from localStorage in the journey, where the UI cannot tell a stored [] from a deletion"]
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/dynamic-components/entityDetails/EntityOpinions.svelte
    - apps/frontend/src/lib/dynamic-components/entityDetails/EntityInfo.svelte
    - apps/frontend/src/lib/dynamic-components/entityDetails/EntityDetails.svelte.test.ts
    - apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte
    - apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte.test.ts
    - apps/frontend/src/lib/contexts/voter/matchState.svelte.test.ts
    - tests/tests/specs/voter/voter-journey.spec.ts
    - tests/tests/utils/testIds.ts
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/** (InfoAnswer, EntityOpinions pages)
decisions:
  - "215-02: InfoAnswer's formatTagItem escapes each label before sanitizeHtml. The T-215-03 test showed sanitizeHtml alone keeps a label's <img> (it strips only the handler); the escaping also covers the existing multiple-choice tag path, whose labels are plain text"
  - "215-02: the EntityDetails voter cases that need a question the entity has not answered use a stored ranking of a removed choice. answeredQuestions lists it, and getAnswer ensures it to no answer"
  - "215-02: the review fixes (WR-01, IN-01) landed before the targeted runs, so one set of targeted runs and one full run cover the final code commit"
metrics:
  completed: 2026-12-11
  duration: 300min
  tasks: 4
  files: 10
requirements-completed: [VOTER-01, VOTER-02, VOTER-03, VOTER-04]
---

# Phase 215 Plan 02: Rankings on entity pages, in the results and in the flow — Summary

An entity's opinions show a ranking question as `RankingCompare` when both the entity and the voter ranked, as the single ranking under the existing notice otherwise, and as the entity's own ranking in the Contestant App's preview. An info ranking is a `RankingDisplay` in a vertical info item, or one tag per ranked choice on cards. A `matchState` test proves through the real algorithm that a voter's ranking moves candidate and party scores. `voter-journey` proves that clearing a ranking deletes the stored answer and that CA-AA-Special's ranking is the captioned comparison table. The phase closes on a green full run, 1018/1018.

**Plan base:** `89d03895bf5a21efaee88bc6e491d7cd9c55a172`

## E2E baseline (plan base)

| Project | `--list` Total |
|---|---|
| voter-journey | 4 |
| voter-prefs-tracking | 848 |
| a11y-smoke | 22 |
| voter-journey-mobile | 3 |
| voter-results-redraw | 7 |
| cold-entry-dataroot | 5 |
| voter-alliance | 3 |

Listings in `tests/e2e-runs/215-02-base/`.

## Commits

| Commit | What |
|---|---|
| `b1d75ef4c` | feat: the `EntityOpinions`, `InfoAnswer` and `EntityInfo` ranking branches, the escaped tag item, `EntityDetails` and `InfoAnswer` cases |
| `deb6bf4d5` | test: `matchState` with ranking questions through the real algorithm |
| `39dc71b94` | test: the `voter-journey` checks and the four `shared.ranking` test ids |
| `76f49289a` | docs: the regenerated `InfoAnswer` and `EntityOpinions` pages |
| `ec8014e09` | test: the `matchState` test's matches typed as answer holders (the first `yarn lint:check`, which runs typecheck, was red on it) |
| `0db61e468`, `4641c76f2` | the review fixes WR-01 and IN-01 (`215-REVIEW-FIX.md`) |

## Red first

- **Component cases at the plan base.** With the three source files reverted to `89d03895b` and the new tests in place, 9 cases failed. These were 4 `InfoAnswer` cases (the list, the tags, the removed id, the hostile label) and 5 `EntityDetails` cases (the preview, the compare, the voter-only display, the entity-only display, the vertical info list). Two cases passed at the base because they pin behaviour that already held: the "neither" notice, and axe on the opinions tab.
- **The escaping.** With the ranking branch in place but `formatTagItem` unescaped, the hostile-label case failed with one `<img>` left by `sanitizeHtml`.
- **matchState, mutation A.** The ranking question was dropped from the questions passed to the tree. Both cases then failed with tied scores (`expected 100 to be greater than 100`). Reverted.
- **matchState, mutation B.** `imputeParentAnswers` left `value` unset in the preference-order branch. The party case failed on a tie (`expected 50 to be greater than 50`), and the candidate case stayed green, as it should. Reverted; `git diff` of `matchState.svelte.ts`, `lib/utils/matching` and `countAnswers.ts` is empty.
- **voter-journey, Red A** (`tests/e2e-runs/215-02-journey-red-delete`, exit 1, 3/4 passed, 1 failed, 0 did not run). Both delete branches of the voter questions layout's `handleAnswer` were skipped (`false &&`). The run failed in the Q→Q step at the stored-count poll of `expectClearedRankingDeletedAndRestored` (`Expected: 8, Received: 9`) and nowhere earlier. Reverted with `git checkout`.
- **voter-journey, Red B** (`tests/e2e-runs/215-02-journey-red-compare`, exit 1, 3/4 passed, 1 failed). The `EntityOpinions` ranking branch was disabled (`&& false`). The run failed in the CA-AA-Special step at `expectRankingComparison`'s `ranking-compare` visibility, and nowhere earlier. Reverted.
- **Green** (`tests/e2e-runs/215-02-journey-green`, at `b1d75ef4c` + the uncommitted spec, exit 0, 4/4). The journey test took 51.6 s against its 240 s ceiling, so no concern.

## Gates

At `f798cb43a` (after the review fixes): `yarn build` 0, `yarn test:unit` 0, `yarn lint:check` 0, `yarn format:check` 0. Also `validate:links` 0 findings; the asserts `unit-coverage`, `i18n-catalog-namespaces`, `a11y-scan-wiring`, `comment-hygiene`, `e2e-coverage-tags`, `test-keys-scope`, `declared-imports` and `declared-binaries` each 0.

The first `lint:check` at `76f49289a` was red on a type error in the `matchState` test. It was fixed in `ec8014e09`.

## Targeted E2E (after the last code commit `4641c76f2`, all at `f798cb43a`)

| Run | Exit | Counts | Base | Delta |
|---|---|---|---|---|
| `tests/e2e-runs/215-02-voter-prefs-tracking-r2` | 0 | 848/848 | 848 | +0 |
| `tests/e2e-runs/215-02-a11y-smoke` | 0 | 22/22 | 22 | +0 |
| `tests/e2e-runs/215-02-voter-journey-mobile` | 0 | 3/3 | 3 | +0 |
| `tests/e2e-runs/215-02-voter-results-redraw` | 0 | 7/7 | 7 | +0 |
| `tests/e2e-runs/215-02-cold-entry-dataroot` | 0 | 5/5 | 5 | +0 |
| `tests/e2e-runs/215-02-voter-alliance` | 0 | 3/3 | 3 | +0 |

Every run had 0 failed, flaky, skipped or did-not-run tests, and none was void. Titles are pinned in every project: the `--list` at HEAD equals the plan-base listing, line numbers aside.

`voter-prefs-tracking`'s closure holds `voter-journey`, `contestant-journey`, `contestant-a11y-scan` and the four perm projects that open an entity page or the preview.

`tests/e2e-runs/215-02-voter-prefs-tracking` (no suffix) was cut off at 720/848 when the session's container was restarted: wrapper exit 143 (SIGTERM), no `results.json`, and no failure in its log up to then. It is kept and not counted. It is neither a completed run nor a void one, so it was made again as `-r2` after `openvaa-stack-up`.

## Closing full run

`tests/e2e-runs/215-full` at `f798cb43a`: wrapper exit 0, not void, **1018/1018 passed**, 0 failed, flaky, skipped or did-not-run.

Expected total: `214-full`'s 1018 + 215-01's +0 + 215-02's +0 = **1018**. The gate-suite listing at the run's HEAD (`npx playwright test -c tests/playwright.config.ts ./tests --grep-invert @probe --list`) is also 1018. Skipped is 0, as in `214-full`.

**`tests/e2e-runs/215-full` is the new last full run on record.**

## Deviations

1. **Labels escaped in `InfoAnswer`'s tag items** (Rule 1, a security bug found by the plan's own XSS test): `sanitizeHtml` keeps an `<img>`.
2. **Review fixes before the E2E runs.** The order was execute → gates → review → fixes → targeted runs → full run, so the E2E runs cover the final code commit once. Without this, the targeted runs and the full run would have had to be made twice.
3. **`contestant-journey.spec.ts` differs from the phase base.** The change is 215-01's settled progress read (see `215-01-SUMMARY.md`), not this plan's.

## Untouched since the phase base

`git diff 81cc8561f --stat -- apps/frontend/src/routes packages/dev-seed/src/templates/e2e/base.ts` is empty. Since the plan base, `git diff` of `OpinionQuestionInput.svelte`, `RankingInput.svelte`, `countAnswers.ts`, the voter questions layout, `matchState.svelte.ts` and `lib/utils/matching` is empty.

## Self-Check: PASSED
