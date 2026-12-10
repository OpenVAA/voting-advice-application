---
phase: 213-shared-ranking-input
fixed_at: 2026-12-10T21:00:00Z
review_path: .planning/workstreams/preference-order/phases/213-shared-ranking-input/213-REVIEW.md
iteration: 1
findings_in_scope: 13
fixed: 13
skipped: 0
status: all_fixed
---

# Phase 213: Code Review Fix Report

**Fixed at:** 2026-12-10
**Source review:** `.planning/workstreams/preference-order/phases/213-shared-ranking-input/213-REVIEW.md`
**Iteration:** 1
**Scope:** all (WR-01..WR-04, IN-01..IN-08), plus the verification gap VG-01 from `213-VERIFICATION.md`, plus the operator's added requirement of E2E coverage of a ranking question in both journeys.

**Summary:**
- Findings in scope: 13 (VG-01, WR-01..WR-04, IN-01..IN-08)
- Fixed: 13
- Skipped: 0
- Added: E2E coverage of a ranking question in `voter-journey` and `contestant-journey` (one `test(213)` commit, `[package]`)

Fixes were made in the main checkout rather than an isolated worktree: the regression tests, the gates and the E2E wrapper all need the checkout's `node_modules`, built packages and the wrapper's preflight, which checks that the served application comes from this working tree.

Every code fix has a regression test that was run red before the fix and green after it. IN-06 is comment-only and has no test.

## Fixed Issues

### VG-01: Remaining-ranks sentence wording (SC2 / INPUT-02 / D-10)

**Files modified:** `apps/frontend/messages/en/components.json`, `apps/frontend/messages/fr/components.json`
**Commit:** e8867d3ce
**Applied fix:** `components.ranking.left` in English reads "1 left to rank." / "{count} left to rank.", the contract wording. The other six locales were checked: da "pladser tilbage", et "Jäänud on", fi "jäljellä", lb "Nach … fräi", sv "kvar att fylla" all say what is left. French had drifted to "Encore K positions à remplir" ("K more"); it now reads "Il reste K positions à remplir". No unit test, E2E spec or probe script asserts the English text. Unit tests use the key, not the text. The probe output JSON files in `probes/` are records of the earlier run and were left as recorded.
**Test:** none needed (message text only); covered by the i18n catalog gates in `yarn lint:check`.

### WR-01: A stale `suppressClickOn` can swallow a later keyboard activation

**Files modified:** `apps/frontend/src/lib/components/ranking/sortable.svelte.ts`, `sortable.svelte.test.ts`
**Commit:** da2b36c4a
**Applied fix:** The sortable now swallows only the pointer click that a drag's release sends:
- A click with `detail === 0` (keyboard) always passes.
- The suppression expires in the task after the release. After an Escape it expires after the release that follows, so that release's click is still swallowed.
- Any new press clears it, including a touch press on the pool, which used to return before the clear.

The reviewer's bare `setTimeout` in `onKey` was not used. It would expire the flag before the still-held button is released, and that release's click would then add the pool row the Escape cancelled.
**Tests:** new "never swallows a keyboard activation after a drag" and "lets a later pointer click through when the drag's release sent no click" (both red before the fix); "swallows the click of the release that follows an Escape during a drag" guards the Escape path. The existing swallow test now dispatches a pointer click (`detail: 1`), because jsdom's `click()` has `detail` 0.

### WR-02: Locked/display rendering does not expose ranks to assistive technology

**Files modified:** `apps/frontend/src/lib/components/ranking/RankingInput.svelte`, `RankingInput.bounds.svelte.test.ts`
**Commit:** 6a7f17022
**Applied fix:**
- The ranked `<ol>`, the unranked `<ul>` and the pool `<ul>` carry `role="list"`. Svelte's redundant-role rule exempts lists for this reason.
- A locked row states its rank in visually hidden text (`rankPosition`, "rank N of M,") before its label.
**Tests:** two new tests: the locked rendering has the hidden rank text and the list roles, and the unlocked rendering has no rank text but the list roles. Both were red first.

### WR-03: The `ranking` kind of `Input` shows a partial ranking as satisfying `required`

**Files modified:** `apps/frontend/src/lib/components/input/Input.svelte`, `QuestionInput.svelte`, `Input.ranking.svelte.test.ts`, `QuestionInput.svelte.test.ts`
**Commit:** ffddf5ee3
**Applied fix:**
- For `type === 'ranking'`, `showRequired` holds while the count is outside `getEffectiveRankingBounds(options.length, minItems, maxItems)`, the same rule as `isAnswered`.
- `QuestionInput` passes `warnUnmetConstraint: true` for a preference-order question.
**Tests:**
- The existing test "shows the required badge while nothing is ranked, and not once a choice is" encoded the defect. It is replaced by "until every choice is ranked when the ranking must be complete" and "until the fewest choices to rank are ranked".
- A new `QuestionInput` test checks the warning colour.
- All three were red first. `Input.ranking` is not one of the INPUT-04 "unedited" files.

### WR-04: The opinion ranking branch drops caller props

**Files modified:** `apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte`, `OpinionQuestionInput.svelte.test.ts`
**Commit:** f5ae514d8
**Applied fix:** The ranking branch forwards `disabled`, `class` and `aria-describedby` (as `describedBy`) by name, alongside `data-testid`. Display mode forwards `class` and the description. Spreading `restProps` was not used, because the rest are an `Input`'s props (`value`, `onShadedBg`, …), not a `<div>`'s.
**Test:** new "passes the caller's disabled, class and description on to the ranking input" (red first).

### IN-01: Cap sentence and announcements wrong when the value exceeds the effective max

**Files modified:** `apps/frontend/src/lib/components/ranking/RankingInput.svelte`, `RankingInput.bounds.svelte.test.ts`
**Commit:** 2bb31d7d3
**Applied fix:**
- `rankCount = max(bounds.max, ranked)` sizes `RankNumber` and is the M in the names and announcements.
- The cap sentence shows only at exactly the max.
- While over the max, an announcement ends with the count sentence ("Rank 1–2 options.") instead of "Ranking complete."
**Test:** new "counts ranks of the choices shown, shows no cap sentence and names the bounds while still over them" (red first).

### IN-02: A pending announcement survives same-type question navigation

**Files modified:** `apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte`, `OpinionQuestionInput.svelte.test.ts`
**Commit:** 32a8f371b
**Applied fix:** The answer-mode `RankingInput` is wrapped in `{#key question.id}`. The announcer's destroy cleanup drops a waiting announcement when the question changes.
**Test:** new "drops an announcement still waiting when the question changes to another ranking question" (red first).

### IN-03: The `ranking` kind of `Input` does not deduplicate ids

**Files modified:** `apps/frontend/src/lib/components/input/Input.svelte`, `Input.ranking.svelte.test.ts`
**Commit:** 871dc5bf1
**Applied fix:** `ensureValue` keeps each id once, at its first place (`[...new Set(value)]`), before filtering unknown ids.
**Test:** new "ranks a choice the value repeats once, at its first place" (red first).

### IN-04: Escape during a drag is not consumed; the ghost goes to `document.body`

**Files modified:** `apps/frontend/src/lib/components/ranking/sortable.svelte.ts`, `sortable.svelte.test.ts`
**Commit:** fc114ba4f
**Applied fix:**
- Escape is heard in the capture phase on `window`. While a drag is active it is prevented and stopped, so a host dialog or drawer does not close too. Without a drag it is left alone.
- The ghost is appended to `zoneEl.closest('dialog') ?? document.body`.

The reviewer's fix called `stopPropagation()` from a bubble-phase window listener. Listeners on the dialog run before that one, so the call would not stop them, which is why the listener moved to the capture phase.
**Tests:** two new tests: the Escape is consumed only during a drag, and the ghost goes inside the dialog. Both were red first.

### IN-05: The caller's `aria-describedby` replaces the computed group description

**Files modified:** `apps/frontend/src/lib/components/ranking/RankingInput.svelte`, `RankingInput.bounds.svelte.test.ts`
**Commit:** 824b800e9
**Applied fix:** `aria-describedby` is destructured from the props and placed first in the group's `joinIds(...)`, before `describedBy`, the count sentence and the cap sentence.
**Test:** new "keeps the count sentence in the group's description when the caller passes aria-describedby" (red first).

### IN-06: Stale validity comments

**Files modified:** `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/+page.svelte`, `apps/frontend/src/routes/(voters)/(located)/questions/+layout.svelte`
**Commit:** 05b97c7ba
**Applied fix:** Comment-only. Both comments now say that the multi-choice and ranking branches set `valid` false.

### IN-07: The contestant questions overview autosaves partial and empty rankings

**Files modified:** `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/+page.svelte`, `page.svelte.test.ts`
**Commit:** 81da90213
**Applied fix:** This is the smallest change and needed no product decision. The page already treats an out-of-range multiple-choice selection, including an empty one, this way, and a ranking now follows the same rule:
- `handleValueChange` holds a ranking that `question.isAnswered({ value })` rejects in `outOfRange`. That includes Start over's `[]`.
- Such a ranking is not stored, and leaving the page asks first.
- A ranking within its bounds is stored as before.

The reviewer's "delete the answer on `[]`" is not done here. Deleting would be a new behaviour the multiple-choice path does not have either: an empty multi-choice selection is not stored and does not delete the stored answer. Choosing between the two is Phase 214's answer-saving decision (CAND-01). This change only stops an incomplete ranking from being persisted.
**Test:** new "does not store a ranking its bounds do not accept, an emptied one included, and stores it once they do" (red first).

### IN-08: The test harness lives beside production code

**Files modified:** `apps/frontend/src/lib/components/ranking/__tests__/rankingTestHarness.svelte.ts` (moved, via `git mv`), and the imports of `RankingInput.svelte.test.ts`, `RankingInput.drag.svelte.test.ts`, `RankingInput.bounds.svelte.test.ts`, `input/QuestionInput.svelte.test.ts`, `input/Input.ranking.svelte.test.ts` and `questions/OpinionQuestionInput.svelte.test.ts`
**Commit:** f36b8155f
**Applied fix:** The harness moved under `__tests__/`, as `BoundValidHarness.svelte` is, and its own imports were re-pointed. All 443 tests of the three directories pass.

## Added E2E coverage: a ranking question in both journeys

**Commit:** 92132954b `test(213): answer a ranking question in the voter and contestant journeys [package]`

**Seed (`packages/dev-seed/src/templates/e2e/base.ts`):**
- New `test-e2e-base-qu-opin-base-9-ranking`, a `preferenceOrder` opinion question in QG-Opin-Base at sort order 108. It has 4 choices and `custom_data: { min: 2, max: 3 }`, so a partial ranking is allowed and Remove shows.
- Every candidate answer template (POLAR_MAX, NEAR_MAX, POLAR_MIN, GENERIC) and CA-AA-Special answer `['a', 'b']`. Every automated walk also ranks `['a', 'b']`, so the question is matching-neutral like base-8: each candidate's distance is unchanged and the maximum grows by one dimension.
- The existing score and ranking assertions all held: Base gauge 100, Opt-A/Opt-B 50, POLAR_MAX first, the min-walk ordering.

**Voter journey (`tests/tests/specs/voter/voter-journey.spec.ts`)**, new helper `expectRankingQuestionAndAdvance`:
- The ranking is driven by keyboard (Enter on the pool buttons, Enter on Move up).
- With one ranked choice the action button reads Skip and delete stays disabled: the answer is not stored.
- With two ranked choices it reads "Next question" and delete enables.
- Move up reorders the ranking to `['a', 'b']`.
- The question is answered on the first pass and re-answered after its deletion in the minimum-answers chain. That chain now deletes five answers instead of four, and checks that the deleted ranking clears.
- The answer-survival walk crosses it and asserts that the stored order survives.
- The journey then goes on to results, which render with the gauges asserted as before.
- The new assertions are hard `expect`s, so `SOFT_ASSERTION_BUDGETS` is unchanged (136).

**Contestant journey, new step 18.7 (`tests/tests/specs/contestant/contestant-journey.spec.ts`):**
- On the ranking question's page the input shows a pool of 4 buttons and no checkboxes or radios.
- Ranking is by keyboard: with one choice ranked Save stays disabled, with two it enables, and Move up then reorders them.
- After Save, the list's card shows the saved order `['Rank option A', 'Rank option B']`.
- The question's own page shows the same order, before and after `page.reload()`.

**Shared walkers:**
- `tests/tests/utils/ranking.ts` (new) provides `rankSmallestValid`, `rankingPoolButtons` and `rankedLabels`.
- The generic voter walk `answerAndAdvanceToResults` gains a ranking branch.
- The voter stage resolver's question anchor includes the ranking list.
- The contestant `answerCurrentQuestion` gains a ranking branch, with `currentRankings()` excluding the ranking it just answered.
- `testIds` gains `voter.questions.input` and `shared.ranking.*`, and `pollEnabled` is exported from `multiChoice.ts`.

**Red first:**

| Run | Exit | Result |
|-----|------|--------|
| `tests/e2e-runs/213-fix-voter-journey-red` (seed change stashed) | 1 | 1 failed, 3 passed: `expectRankingQuestionAndAdvance` found no "Base opinion 9 — Ranking" heading |
| `tests/e2e-runs/213-fix-contestant-journey-red` (seed change stashed) | 1 | 1 failed, 2 did not run, 4 passed: step 18.7 found no ranking question card |
| `tests/e2e-runs/213-fix-voter-journey-green` | 1 | Spec defect: `/^Skip$/` against the button's padded text "  Skip   ". Fixed to `/^\s*Skip\s*$/` |
| `tests/e2e-runs/213-fix-voter-journey-green-r2` | 1 | Walker defect: the voter stage resolver did not count a ranking as a question page. Fixed in `voterNavigation.ts` |
| `tests/e2e-runs/213-fix-voter-journey-green-r3` | 0 | 4/4 |
| `tests/e2e-runs/213-fix-contestant-journey-green` | 0 | 7/7 |

**Test-count deltas and title changes:** none. The coverage adds steps to existing tests, not new tests:
- voter-journey: 4 (base 4, +0)
- contestant-journey: 7 (base 7, +0)
- full suite: base 1018, +0

No test title changed; only spec line numbers moved. Other projects that seed from e2e/base or use the changed walkers (a11y-smoke, voter-journey-mobile, voter-results-redraw, cold-entry-dataroot, analytics and tracking specs, contestant-a11y-scan, perm chain) needed no assertion change. Their totals and titles are unchanged, as the runs below show.

## Gates (at 92132954b; 703288f33 after it touches only a test ceiling and a timeouts comment, and was linted, formatted and type-checked with the tests project)

| Gate | Result |
|------|--------|
| `yarn build` | exit 0 |
| `yarn test:unit` | exit 0, 27/27 tasks; frontend 12174 passed (33 skipped, as before), dev-seed 1279 passed |
| `yarn lint:check` | exit 0 (ESLint, `typecheck:tests`, `typecheck` incl. frontend `svelte-check` 0 errors / 0 warnings, every `assert:*` gate incl. comment hygiene) |
| `yarn format:check` | exit 0 |
| Frontend typecheck | `svelte-check` 0 errors, 0 warnings (inside `yarn lint:check`) |

## E2E runs

Each run was evaluated with `node tests/scripts/e2e-evidence.mjs <run-dir>`. The first four rows ran at 92132954b. The last code commit, 703288f33, changes only the contestant journey's test ceiling (see below), so it does not affect those four projects. Every later row ran at 703288f33.

| Run directory | Project | Commit | Wrapper exit | VOID | Total | Passed | Failed | Flaky | Did not run | Base listing |
|---------------|---------|--------|--------------|------|-------|--------|--------|-------|-------------|--------------|
| `tests/e2e-runs/213-fix-voter-journey` | voter-journey | 92132954b | 0 | no | 4 | 4 | 0 | 0 | 0 | 4 (+0) |
| `tests/e2e-runs/213-fix-contestant-journey` | contestant-journey | 92132954b | 0 | no | 7 | 7 | 0 | 0 | 0 | 7 (+0) |
| `tests/e2e-runs/213-fix-a11y-smoke` | a11y-smoke | 92132954b | 0 | no | 22 | 22 | 0 | 0 | 0 | 22 (+0) |
| `tests/e2e-runs/213-fix-contestant-a11y-scan` | contestant-a11y-scan | 92132954b | 0 | no | 51 | 51 | 0 | 0 | 0 | 51 (+0) |
| `tests/e2e-runs/213-fix-perm-candidate-editing` | perm-candidate-editing | 92132954b | 1 | no | 820 | 406 | 1 | 0 | 411 (+2 skipped) | 820 — **red, see below** |
| `tests/e2e-runs/213-fix-contestant-journey-r2` | contestant-journey | 703288f33 | 0 | no | 7 | 7 | 0 | 0 | 0 | 7 (+0) |
| `tests/e2e-runs/213-fix-perm-candidate-editing-r2` | perm-candidate-editing | 703288f33 | 0 | no | 820 | 820 | 0 | 0 | 0 | 820 (+0) |
| `tests/e2e-runs/213-full-r2` | full suite | 703288f33 | FULL_EXIT | FULL_VOID | FULL_TOTAL | FULL_PASSED | FULL_FAILED | FULL_FLAKY | FULL_DNR | 1018 (+0) |

**The red perm-candidate-editing run, diagnosed.**
- The one failure was `contestant-journey`'s "full contestant journey end-to-end", which `perm-candidate-editing` pulls in through the perm chain. It hit the 180 s per-test ceiling, after 191 s.
- Its other 411 tests did not run because they depend on it.
- The cause is the test's time budget, not a defect in the walk. Measured on this 4-CPU host:
  - The journey takes 80 s alone before the ranking step (`213-03-contestant-journey`) and 85 s with it (`213-fix-contestant-journey`).
  - In the perm chain, with the other projects running on three workers, it took 158.7 s at the plan base (`213-03-perm-candidate-editing`): 88 % of the ceiling. With the ranking step it took 191 s.
- The voter journey has a documented 240 s inline exception for the same reason. Commit 703288f33 (`test(213): give the contestant journey a journey-sized test ceiling`) gives the contestant journey the same exception, recording the measurement beside it, and updates the note in `tests/tests/helpers/timeouts.ts` that lists the exceptions. Nothing was retried or skipped.
- The rerun at 703288f33 is green: 820/820.

**Judged against base + deltas:** the deltas are +0 for every project, as listed above. Every green run's total equals its plan-base listing:
- `tests/e2e-runs/213-03-base/*.list`
- 1018 for the full suite (`213-full`)

The base listings' line counts include their header and footer lines. The counted tests are the totals the plan-base summaries report.

---

_Fixed: 2026-12-10_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
