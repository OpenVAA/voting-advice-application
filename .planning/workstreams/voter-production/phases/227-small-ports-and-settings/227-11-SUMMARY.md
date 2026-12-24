---
phase: 227-small-ports-and-settings
plan: 11
subsystem: E2E (phase close)
tags: [e2e, throwaway, targeted-runs, phase-close, PORT-01, PORT-02, PORT-03, PORT-04, PORT-05, PORT-06]
requires: ["227-10"]
provides:
  - "parked throwaway: throwaway/227-small-ports.throwaway.spec.ts (eight tests on e2e/base: PORT-01, 02, 04, 05, 06)"
  - "red-then-green browser proof of the base-dataset ports, and targeted runs of the nine projects the phase serves, at their baselines"
  - "verification inputs for Phase 227"
affects: [228, 229]
key-files:
  created:
    - .planning/workstreams/voter-production/phases/227-small-ports-and-settings/throwaway/227-small-ports.throwaway.spec.ts
  modified:
    - .planning/workstreams/voter-production/STATE.md
    - .planning/workstreams/voter-production/ROADMAP.md
    - .planning/workstreams/voter-production/REQUIREMENTS.md
decisions:
  - "The throwaway opens the Regional election's candidate list by address after the shared walk, because the walk lands on the first election in the address and the address sorts election ids, so which election comes first depends on the seeded UUIDs"
  - "PORT-01's second reading reloads the same results page after the settings write instead of walking again in a fresh context: the answers are then the same by construction"
metrics:
  completed: 2026-12-21
  tasks: 3
---

# Phase 227 Plan 11: Phase close — base-dataset throwaway, targeted runs, verification inputs Summary

The base-dataset ports are proven in a browser. The `227-small-ports` throwaway (eight tests on `e2e/base`) was red with the feature consumers at the phase base and the metric forced to Manhattan: exactly tests 2 and 4-8 failed, each at its designed assertion. It was green on HEAD and is parked under the phase's `throwaway/`. The nine existing projects that drive the changed surfaces ran green, one run each, every project at its baseline count except the one planned delta, `perm-missing-nominations` +1. No product change was needed.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | The base-dataset throwaway, red first, green, parked | a92f06025 |
| 2 | Targeted runs of the existing projects the phase serves | (run artefacts only) |
| 3 | Verification inputs, hand edits, commit, push | docs commit after a92f06025 |

## Task 1: the throwaway

`tests/tests/specs/voter/227-small-ports.throwaway.spec.ts` ran under `voter-alliance` through an uncommitted widening of `tests/playwright.config.ts` (`testMatch: /(voter-alliance|227-small-ports\.throwaway)\.spec\.ts/`, `fullyParallel: false`, `workers: 1`). Each test writes its settings merged over the seeded row, and restores the row and any question `custom_data` it wrote in `finally`. Every axe scan goes through `assertAxeScan` (three `FixtureAxeRoute`s, anchored on the warning, the picker line and the top range label). The full `yarn lint:check` (with `DENO_CERT`) passed with the spec in place as an intent-to-add file: exit 0, the a11y-scan wiring guard at 0 violations.

What it proves (titles fixed by the plan):

| Test | Proof |
| ---- | ----- |
| 1. nothing changes by default | No `question-heading-number` (the tag keeps its `i/k` suffix), no `question-basic-info-arguments` after expanding Read more, no `ranking-range-top`/`-bottom` on `qu-opin-base-9-ranking`, no `ranking-compare-range-*` rows in the drawer, no `voter-results-few-nominations-warning` |
| 2. euclidean changes an intermediate score | `[ca-aa-1] Generic AA One` in Regional / CO-Reg-N after the 'max' walk: **Manhattan 51 %**, then with `matching.distanceMetric: 'euclidean'` and a reload of the same results **Euclidean 41 %** |
| 3. a stored directional metric falls back to manhattan | stored `'directional'`: 51 %; the seeded row restored and the page reloaded: 51 % |
| 4. the results warn on the candidate tab only | `thresholds.candidate: 1000`, `showIn: ['results']`: one warning on the candidate tab, axe passes with it shown, none on the parties tab |
| 5. the constituency picker announces few candidates | `showIn: ['picker']`: `voter-constituencies-few-nominations` is there with `role="status"` and no line before a pick, holds a line after it, axe passes; the results then show no warning. `showIn: []` (fresh context): no region before or after a pick, no results warning |
| 6. the question number follows the category tag | `showQuestionNumber: true`: `question-heading-number` reads `n/N`, follows `category-tag` in document order, and the tag has no `i/k` suffix |
| 7. pros and cons show in the basic info | `custom_data.arguments` (cons stored first) on `qu-opin-base-1-likert5`, `showArgumentsInBasicInfo: true`, `interactiveInfo.enabled: false`: inside the expander, the pros group precedes the cons group |
| 8. range labels frame the ranking list | `rangeLabels` `{ top: { en: 'Most important' }, bottom: { en: 'Least important' } }` on `qu-opin-base-9-ranking`: the drawer's opinions tab shows both `ranking-compare-range-*` rows; on the question page (answer mode) top precedes the list and the list precedes bottom; axe passes |

**Red edits** (worktree only, `git diff --cached --quiet` held, undone with `git restore --worktree -- apps`): `QuestionHeading.svelte`, `questions/+layout.svelte`, the entity-tab results `+layout.svelte`, `constituencies/+page.svelte` and `OpinionQuestionInput.svelte` restored from `21890188d`, and `toDistanceMetric` edited to return Manhattan for every name. The dev server compiled the mixed tree.

Failing lines in `227-throwaway-red-2`, the red of record (`e2e_check.py red` exits 0; tests 1 and 3 pass):

| Test | Failing assertion |
| ---- | ----------------- |
| 2 | `expect.poll(() => intermediateScore(page)).not.toBe(manhattan)`: still 51 |
| 4 | `expect(warning).toHaveCount(1)`: 0 |
| 5 | `expect(region).toHaveCount(1)` (`voter-constituencies-few-nominations`): 0 |
| 6 | `expect(number).toHaveText(/^\d+\/\d+$/)`: element not found |
| 7 | `expect(args).toBeVisible()` (`question-basic-info-arguments`): not found |
| 8 | `expect(drawer.getByTestId('ranking-compare-range-top')).toContainText('Most important')`: not found |

After the green of record, the widening was reverted (`git checkout tests/playwright.config.ts`), the spec moved to `phases/227-small-ports-and-settings/throwaway/` and only the parked copy committed (a92f06025). `apps`, `packages` and `tests` are clean.

## Task 2 and the run table

Every run is `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<dir> --no-db-reset --no-watch --project <p>` under the `flock`. No run was void, and no database reset was needed.

| Run dir | Tree | Exit | Void | Passed | Failed | Did not run | Verdict |
| ------- | ---- | ---- | ---- | ------ | ------ | ----------- | ------- |
| 227-throwaway-red | f46584161 + widening + red edits | 1 | no | 5 | 6 | 0 | The designed six failed and `e2e_check.py red` passes, but tests 1 and 3 passed only because the address happened to list Regional first (deviation 1), so the red was repeated with the corrected spec |
| 227-throwaway | f46584161 + widening | 1 | no | 7 | 4 | 0 | Spec defect, not product: the walk landed on Municipal, so `Generic AA One` was absent (tests 1, 2, 3, 8). Deviation 1 |
| 227-throwaway-red-2 | f46584161 + widening + red edits, corrected spec | 1 | no | 5 | 6 | 0 | **Red of record.** Exactly tests 2 and 4-8, each at its designed assertion |
| 227-throwaway-2 | f46584161 + widening, corrected spec | 0 | no | 11 | 0 | 0 | **Green of record.** `voter-alliance` 9 = 1 + 8; `e2e_check.py green … 226-close-voter-alliance '{"voter-alliance": 9}'` exits 0 |
| 227-close-a11y-smoke | a92f06025 | 0 | no | 28 | 0 | 0 | Green, at baseline |
| 227-close-voter-results-redraw | a92f06025 | 0 | no | 7 | 0 | 0 | Green, at baseline |
| 227-close-cold-entry-dataroot | a92f06025 | 0 | no | 7 | 0 | 0 | Green, at baseline |
| 227-close-voter-journey-mobile | a92f06025 | 0 | no | 3 | 0 | 0 | Green, at baseline |
| 227-close-voter-nominations | a92f06025 | 0 | no | 3 | 0 | 0 | Green, at baseline |
| 227-close-performance | a92f06025 | 0 | no | 3 | 0 | 0 | Green, at baseline |
| 227-close-analytics-default-standalone (`PLAYWRIGHT_ANALYTICS_STANDALONE=1`) | a92f06025 | 0 | no | 28 | 0 | 0 | Green, at baseline |
| 227-close-analytics-consent-free (`PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free`) | a92f06025 | 0 | no | 7 | 0 | 0 | Green, at baseline |
| 227-close-perm-contestant-nominations (the chain: anchor, every perm entry through `perm-contestant-nominations`, 121 projects) | a92f06025 | 0 | no | 878 | 0 | 0 | Green (55 min). `e2e_check.py green … 220-09-full-1,226-throwaway '{"perm-org-matching": 3, "perm-missing-nominations": 2}'` exits 0 |

The heads of the 227-throwaway runs are f46584161 and of the 227-close runs a92f06025. The only commit between them adds the parked copy under `.planning/`, so the product tree is the same.

### Counts and deltas

| Project | Run | Passed | Baseline (dir) | Delta |
| ------- | --- | ------ | -------------- | ----- |
| voter-alliance | 227-throwaway-2 | 9 (1 + 8 throwaway) | 1 (226-close-voter-alliance) + 8 | 0 canonical; the 8 are not counted after parking |
| a11y-smoke | 227-close-a11y-smoke | 26 | 26 (226-close-a11y-smoke) | 0 |
| voter-results-redraw | 227-close-voter-results-redraw | 5 | 5 (226-close-voter-results-redraw) | 0 |
| cold-entry-dataroot | 227-close-cold-entry-dataroot | 5 | 5 (226-close-cold-entry-dataroot) | 0 |
| voter-journey-mobile | 227-close-voter-journey-mobile | 1 | 1 (226-close-voter-journey-mobile) | 0 |
| voter-nominations | 227-close-voter-nominations | 1 | 1 (226-close-voter-nominations) | 0 |
| performance | 227-close-performance | 1 | 1 (226-close-performance) | 0 |
| analytics-default-standalone | 227-close-analytics-default-standalone | 26 | 26 (226-close-analytics-default-standalone-2) | 0 |
| analytics-consent-free | 227-close-analytics-consent-free | 5 | 5 (226-close-analytics-consent-free) | 0 |
| perm-missing-nominations | 227-close-perm-contestant-nominations | 2 | 1 (226-throwaway) | **+1** (227-08, as planned) |
| perm-org-matching | 227-close-perm-contestant-nominations | 3 | 3 (226-throwaway) | 0 |
| perm-contestant-nominations | 227-close-perm-contestant-nominations | 164 | 164 (220-09-full-1) | 0 |
| perm-organization-editing | 227-close-perm-contestant-nominations | 47 | 47 (220-09-full-1) | 0 |
| perm-unnominated-entities | 227-close-perm-contestant-nominations | 76 | 76 (220-09-full-1) | 0 |
| every other project of the chain run (voter-journey 3, perm-interactive-info 4, perm-hide-category-tags 1, contestant-entity-selection 48, admin-nomination-review 47, …) | 227-close-perm-contestant-nominations | = baseline | 226-throwaway | 0 |

Every setup and teardown project in these runs passed at its baseline count too. **Title pins:** no canonical title changed in this plan; the phase's only title change is 227-08's in `perm-missing-nominations`. **Net phase delta for the Phase 229 full run:** +1, in `perm-missing-nominations`.

**Chain baseline method.** `git diff --stat 4551e4e61..21890188d` over the perm-organization-editing, perm-unnominated-entities and perm-contestant-nominations specs and `tests/tests/setup/perm` is not empty (10 files). The `--list` counts at HEAD were taken for the three projects: `perm-contestant-nominations` 164, `perm-organization-editing` 47, `perm-unnominated-entities` 76, each equal to its `220-09-full-1` count, so no extra override was needed and the plan's fixed overrides (`{"perm-org-matching": 3, "perm-missing-nominations": 2}` over `220-09-full-1,226-throwaway`) stand.

## Verification inputs

### Requirement to evidence

| Requirement | Unit / component | Canonical E2E | Throwaway (parked) | Targeted runs |
| ----------- | ---------------- | ------------- | ------------------ | ------------- |
| PORT-01 Euclidean metric | `distanceMetric.test.ts`; `matchState` distance-metric cases (Manhattan 50/50, Euclidean 29/50, switch recomputes, same name does not) (227-03) | none (default unchanged) | `227-small-ports` tests 2-3: Generic AA One 51 % Manhattan, 41 % Euclidean, stored `directional` 51 % | `performance` (matches time with the derived algorithm), `voter-results-redraw`, chain `perm-org-matching` (exact Manhattan organization scores) |
| PORT-02 few-candidates warning | `fewNominationsWarning.test.ts` (227-01); elections load and selector (227-06); constituency load and page, entity-tab layout with axe (227-07) | none | `227-small-ports` tests 4-5 (results, constituency picker, axe on both); `227-elections-nominations` (election picker, 227-08) | `a11y-smoke`, `voter-results-redraw`, `cold-entry-dataroot` |
| PORT-03 auto-select the only election with nominations | `electionsOnOffer.test.ts`, elections `page.load.test.ts`, `ElectionSelector.svelte.test.ts` (227-06); `currentResultsElectionOf`, election-tab layout (227-03, 227-07) | `perm-missing-nominations` (2 tests, rewritten in 227-08; green in 227-pmn-3, 227-10-pmn and the chain run here) | `227-elections-nominations` (auto-skip with one election nominated) | chain `perm-contestant-nominations` (shared `ElectionSelector`), `analytics-default-standalone` |
| PORT-04 question number n/N | `QuestionHeading.svelte.test.ts` matrix with axe (227-04) | none (default unchanged; `perm-hide-*-tags` in the chain) | `227-small-ports` tests 1, 6 | chain (contestant projects render `QuestionHeading`), `voter-journey-mobile` |
| PORT-05 pros and cons in the basic info | `QuestionBasicInfo.svelte.test.ts`, `hasArguments` (227-04) | none (`perm-interactive-info` in the chain) | `227-small-ports` tests 1, 7 | chain `perm-interactive-info`, `analytics-consent-free` |
| PORT-06 ranking range labels | 88 ranking component cases with axe, `OpinionQuestionInput`, `InfoAnswer`, `localizeRangeLabels` (227-02, 227-05); default seed Test 16e | none (e2e seeds carry no labels) | `227-small-ports` tests 1, 8 (answer mode, drawer comparison, axe) | `a11y-smoke` (ranking question and drawer comparison scans) |

Local gates on the phase's last code commit (`5ddb38bca`) are in 227-10-SUMMARY: build, `lint:check`, `format:check`, frontend check, 26 asserts and `test:unit` green.

### Decisions to record

- **Setting names:** `matching.distanceMetric` (`'manhattan' | 'euclidean'`; anything else falls back to Manhattan), `elections.fewNominationsWarning` (`thresholds.candidate`, `thresholds.organization`, `showIn`), `questions.showQuestionNumber`, `questions.showArgumentsInBasicInfo`; `customData.rangeLabels` on preference-order questions.
- **A1:** the shipped `fewNominationsWarning` default is `showIn: ['results', 'picker']` with no threshold, so nothing warns until a project sets a threshold.
- **A3:** one extra light counts request (`getNominationCounts`) on each picker load, and only when needed (more than one election, or the warning on the picker).
- The election picker warns only where the election's constituency is known.
- PORT-05 is Voter App only. PORT-04 and PORT-06 apply in both apps (`QuestionHeading` and the ranking views are shared).
- All-empty falls back to today's behaviour: when no election has nominations (or the counts read fails), every election stays on offer and nothing is disabled.
- **Deviation from D-03:** `results/[[electionTab]]/+layout.ts` stays URL-only instead of switching its single-election check to "elections with nominations". That load runs before the nominations stream in, and awaiting the streamed parent data there would block the results load (research Q3). The client fallbacks in the three results levels and `currentResultsElection` pick the only election with nominations instead.
- **Plan 07, the accordion:** the results election picker is shown only when `dataRoot.elections.length > 1 && electionsWithNominations.length > 1`, with `electionsWithNominations` as its options; the `dynamic.results.multipleElections` line follows the same count.
- **Plan 04, the number's test id:** on the existing number span, with no wrapper, so the `PreHeading` flex layout is unchanged.

### Human verification

- Native review of the da, et, fr and lb copy of the eight new strings (fi and sv through the usual review sheets).
- A screen-reader pass of the disabled election option (its "No candidates yet" description) and of the constituency picker's status region (lines announced after a pick).
- The look of the range labels at 320 px, on the question page and in the drawer's comparison table.

## Flag list for Kalle's localized-images branch

`git diff --name-only 21890188d..HEAD`:

| File | Changed | Commit |
| ---- | ------- | ------ |
| `packages/app-shared/src/data/schemas/storedSettings.schema.ts` | yes: members `matching.distanceMetric`, `elections.fewNominationsWarning`, `questions.showQuestionNumber`, `questions.showArgumentsInBasicInfo`; two imports; header doc sentence on caught members | 04a817f17 |
| `packages/app-shared/src/settings/dynamicSettings.type.ts`, `dynamicSettings.ts` | yes: the four settings and their defaults; the `elections` block's lead sentence | 04a817f17 |
| `packages/app-shared/src/data/customData.type.ts` | yes: `Question.rangeLabels` | 04a817f17 |
| storedImage / storedCustomization / staticSettings schemas, `ImageSlot.svelte`, `brandingActions.ts`, `brandingUpload.ts`, account mail settings | unchanged | — |

## Notes for later phases

- **Phase 228 (analytics):** no events were added in Phase 227. The few-candidates warning (shown, per place) and the election-picker auto-skip are candidates for events if wanted; the pickers, the results and the question page keep their existing events.
- **Phase 229 (tests):**
  - Adopt or discard the two parked throwaways: `throwaway/227-elections-nominations.throwaway.spec.ts` (on `perm-missing-nominations`, see 227-08) and `throwaway/227-small-ports.throwaway.spec.ts` (on `voter-alliance`). Both write shared rows (the settings row, and here question `custom_data`), so each needs `workers: 1` on its project or a dataset of its own.
  - On adoption, register their test ids in `testIds.ts`: `question-heading-number`, `question-basic-info-arguments`, `ranking-range-top`/`-bottom`, `ranking-compare-range-top`/`-bottom`, `voter-results-few-nominations-warning`, `voter-constituencies-few-nominations`(`-warning`). The spec reads `category-tag` as a literal; `testIds.ts` already has it as `categoryTag`.
  - The canonical `perm-missing-nominations` is already rewritten; the full run will show `perm-missing-nominations` +1 against the last full run, and no other delta from this phase.
  - The shared 'max' walk (`answerAndAdvanceToResults`) lands on the first election in the results address, and `buildRoute` sorts array params, so it is the election with the lexically smaller UUID: Regional in one seeding, Municipal in the next. This predates Phase 227 (`buildRoute.ts` sorts since 2024). `voter-alliance.spec.ts`'s header says the walk lands on Regional; the spec passes either way because Alliance A is nominated in both. A spec that needs one election should open it by address, as this throwaway does.
- **Parked paths:** `.planning/workstreams/voter-production/phases/227-small-ports-and-settings/throwaway/227-small-ports.throwaway.spec.ts` (rerun: copy to `tests/tests/specs/voter/`, widen `voter-alliance` as above, expect `voter-alliance` 9) and `…/throwaway/227-elections-nominations.throwaway.spec.ts`.

## Deviations from Plan

1. **[Rule 1 - Bug, spec] The landing election.** The first green run (`227-throwaway`) failed tests 1, 2, 3 and 8: the shared walk landed on Municipal, where `Generic AA One` is not nominated. The walk clicks the first election in the results picker, whose order is the address's, and `buildRoute` sorts the `electionId` array, so the first election is the one with the smaller random UUID; the first red run had happened to seed Regional first. The spec now opens `/results/<el-reg>/candidates` by address after every walk (`gotoCandidates`), and the red was repeated with the corrected spec (`227-throwaway-red-2`) before the green of record. No product change: the order is pre-existing behaviour (see the Phase 229 note).
2. **PORT-01's second reading reloads instead of walking again in a fresh context.** The plan says "fresh context, same answers". Reloading the same results page after the settings write re-reads the settings with the answers unchanged by construction, and saves a second walk; test 5's `showIn: []` half does use a fresh context.
3. **Test 6 and 7 reach the question by address.** After `walkUntilQuestionsIntro`, the spec opens `/questions/<id>?<the located search>` for `qu-opin-base-1-likert5`, so the question under test does not depend on which question the walk shows first.
4. **Full `yarn lint:check` with the spec as intent-to-add.** The repository guards scan tracked files, so the spec was `git add -N`'d for the run and reset afterwards (nothing staged). Exit 0.
5. STATE.md, ROADMAP.md and REQUIREMENTS.md were edited by hand, not with the `gsd-sdk` helpers, as instructed. Phase 227 is recorded as 11/11 plans done with verification pending; the phase's verification status is left to the verifier.

## Self-Check: PASSED

- The parked spec exists under `throwaway/`, and `tests/tests/specs/voter/227-small-ports.throwaway.spec.ts` does not. `tests/playwright.config.ts` equals HEAD; `apps`, `packages` and `tests` are clean.
- Commit a92f06025 is in `git log`, as are the phase commits the flag list and the decisions cite (04a817f17, 5ddb38bca, fc6925984).
- The plan's Task 1 and Task 2 verify commands both pass: `227-throwaway-red-2` passes `e2e_check.py red`, `227-throwaway-2` and every `227-close-*` run pass `e2e_check.py green` against their baselines, none with a void marker.
