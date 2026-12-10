---
phase: 211-ranking-answers-in-the-data-model-and-matching
reviewed: 2026-12-10T08:30:00Z
depth: standard
files_reviewed: 34
files_reviewed_list:
  - apps/frontend/src/lib/analytics/pageviewRoutes.ts
  - apps/frontend/src/lib/components/input/QuestionInput.svelte
  - apps/frontend/src/lib/components/input/QuestionInput.svelte.test.ts
  - apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte.test.ts
  - apps/frontend/src/lib/utils/matching/allMissingReference.test.ts
  - apps/frontend/src/lib/utils/matching/borda.ts
  - apps/frontend/src/lib/utils/matching/borda.test.ts
  - apps/frontend/src/lib/utils/matching/imputeParentAnswers.ts
  - apps/frontend/src/lib/utils/matching/imputeParentAnswers.test.ts
  - apps/frontend/src/lib/utils/matching/index.ts
  - packages/core/src/index.ts
  - packages/core/src/matching/preferenceOrder.ts
  - packages/core/src/matching/preferenceOrder.test.ts
  - packages/data/src/core/objectTypes.ts
  - packages/data/src/index.ts
  - packages/data/src/internal.ts
  - packages/data/src/objects/questions/base/answer.type.ts
  - packages/data/src/objects/questions/base/questionTypes.ts
  - packages/data/src/objects/questions/variants/preferenceOrderQuestion.ts
  - packages/data/src/objects/questions/variants/preferenceOrderQuestion.type.ts
  - packages/data/src/objects/questions/variants/preferenceOrderQuestion.test.ts
  - packages/data/src/objects/questions/variants/variants.ts
  - packages/data/src/root/dataRoot.ts
  - packages/data/src/root/dataRoot.test.ts
  - packages/data/src/testUtils/testData.ts
  - packages/data/src/utils/formatAnswer.type.ts
  - packages/data/src/utils/typeGuards.ts
  - packages/data/src/utils/typeGuards.test.ts
  - packages/matching/src/algorithms/matchingAlgorithm.ts
  - packages/matching/src/question/index.ts
  - packages/matching/src/question/rankedPreferenceQuestion.ts
  - packages/matching/tests/algorithms.test.ts
  - packages/matching/tests/rankedPreference.test.ts
  - CLAUDE.md (project rules) and .agents/code-review-checklist.md
findings:
  critical: 0
  warning: 4
  info: 5
  total: 9
status: issues_found
---

# Phase 211: Code Review Report

**Reviewed:** 2026-12-10T08:30:00Z
**Depth:** standard
**Files Reviewed:** 33 source/test files (plus the project rules)
**Status:** issues_found

## Narrative Findings (AI reviewer)

## Summary

I reviewed the diff `16519672a..HEAD` for the listed files. The changes cover the core pair encoding, `PreferenceOrderQuestion` and its registration, guards and formatting, `RankedPreferenceQuestion`, the MATCH-04 reference filter, the Borda imputation and the `QuestionInput` placeholder.

What I checked and found correct:
- The pair encoding matches D-08: row-major pairs, Max/Min/Neutral, a scalar for n = 2, and all-missing for `[]` or a missing value.
- The data class delegates to the core helper. `_ensureValue` treats a duplicate or malformed item as missing for the whole value and drops stale ids. Bounds are checked only in `isAnswered`.
- `isMultipleChoiceQuestion` still matches only the categorical type.
- `formatAnswer` sends the ranking through the `multipleTextAnswer` formatter.
- The MATCH-04 filter still lets `normalizeValue` errors propagate, and the partly-missing throw is unchanged.
- I found no comment-hygiene violations in the added lines.
- ESLint is clean on the changed sources.
- 403 frontend unit tests pass in `components/input`, `components/questions` and `utils/matching`.

There are no blockers. The main concern is the Borda branch. Its choice-order tie-break and its padding to `effectiveMax` produce strict preferences that no child expressed, and those preferences then count in matching. The other warnings cover:
- a misreporting inherited getter,
- an exported bounds rule that does not validate its input,
- a spike route that now has a permanent production exception.

## Warnings

### WR-01: Borda imputation invents strict preferences between choices the children left tied, and they count in matching

**File:** `apps/frontend/src/lib/utils/matching/borda.ts:32-33`, `apps/frontend/src/lib/utils/matching/imputeParentAnswers.ts:118-125`
**Issue:** `borda()` breaks every score tie by choice order and returns `maxLength` ids. The caller passes `question.effectiveMax`, which is n when no bounds are set or when only `min` is set. So the imputed party ranking is almost always complete, even when the children ranked only a few choices or split evenly between two of them.

In the pair encoding, an unranked/unranked pair is `Neutral`, while a ranked pair is ±0.5. The tie-break therefore turns pairs the children left tied into full preferences that matching uses:
- One candidate answers `D>B` (n = 4). The party becomes `D>B>A>C` (see the test `Should order the unranked choices of a single partial ranking by choice order`). The A/C pair, which the candidate left Neutral, is now A > C.
- A voter answers `D>B>C>A`. On the A/C pair this voter is half a pair-unit from the candidate but a full unit from the party.
- Two candidates split `A>B…` / `B>A…`. The party gets A > B. The 1:1 split becomes a strict preference for whichever choice comes first in the question's data, and choice order is an editorial accident.

The bias compounds in the alliance pass. Its children are the organisation proxies, which already carry the padded rankings, so the arbitrary order is fed back into a second Borda round. D-11 and research §300 do specify "ties broken by choice order, truncated to the effective max". However, matching does not need a bounds-satisfying answer: `PreferenceOrderQuestion`'s own docstring says "matching uses any valid ranking". So padding to the bounds buys nothing for matching and costs accuracy. This needs an operator ruling rather than a silent ship.
**Fix:** End the imputed ranking where the scores stop separating choices, and never break a tie into a strict order inside the output. One way to do this is to keep only the choices whose total beats the score every choice would get if no child ranked it:

```ts
// sum of unranked scores a choice would get if no child ranked it
const floor = rankings.reduce((s, r) => s + (n - 1 - r.length) / 2, 0);
const sorted = choiceIds
  .map((id, index) => ({ id, index, total: totals.get(id)! }))
  .sort((a, b) => b.total - a.total || a.index - b.index);
// cut where only all-unranked-level choices remain, or at the first tie straddling the cut
let k = sorted.findIndex((c) => c.total <= floor);
if (k === -1) k = sorted.length;
k = Math.min(k, maxLength);
while (k > 0 && k < sorted.length && sorted[k - 1].total === sorted[k].total) k--;
return sorted.slice(0, k).map(({ id }) => id);
```

If the operator keeps D-11 as written, document in `borda.ts` that ties are resolved by choice order and that this adds pairwise preferences to matching. Also add a matching-level test that pins the resulting distance, so the trade-off is visible.

### WR-02: `PreferenceOrderQuestion.allowDuplicates` can report `true`, and the data type accepts `allowDuplicates`/`ordered`, which mean nothing for a ranking

**File:** `packages/data/src/objects/questions/variants/preferenceOrderQuestion.ts:97-99` (with the inherited `multipleChoiceQuestion.ts:26-28`); `packages/data/src/objects/questions/variants/preferenceOrderQuestion.type.ts:6-9`
**Issue:** The class overrides the `ordered` getter to `true`. It inherits `allowDuplicates`, though, and that getter reads `this.data.ordered` rather than `this.ordered`: `return !this.data.ordered && (this.data.allowDuplicates ?? false)`. A ranking question whose data carries `allowDuplicates: true` (from custom data or a future provider lift) therefore reports `allowDuplicates === true`.

`_ensureValue` happens to reject duplicates anyway. But `getChoices()` reads `this.allowDuplicates` and skips `removeDuplicates`, so any other caller of `getChoices` (Phase 213's input, Phase 215's display) would see duplicated choices. The getter is also public API, and it now gives a wrong answer for this question type. `PreferenceOrderQuestionData extends MultipleChoiceQuestionData`, so it accepts both meaningless flags without complaint.
**Fix:** Override the getter, and preferably remove the fields from the data type:

```ts
/** A ranking never repeats a choice. */
get allowDuplicates(): boolean {
  return false;
}
```

```ts
export interface PreferenceOrderQuestionData
  extends Omit<MultipleChoiceQuestionData<typeof QUESTION_TYPE.PreferenceOrder, undefined>, 'allowDuplicates' | 'ordered'> { ... }
```

### WR-03: `getEffectiveRankingBounds`, exported as "the one rule", accepts input the constructor rejects and can return `min > max`

**File:** `packages/data/src/objects/questions/variants/preferenceOrderQuestion.ts:32-42`
**Issue:** D-04 exports this function so that Phase 212's dev-seed and Phase 213's input "use the same rule without a copy". Only the constructor validates the bounds, though; the pure function does not. The function returns invalid bounds without any error:
- `getEffectiveRankingBounds(4, 3, 2)` gives `{ min: 3, max: 2 }`.
- `getEffectiveRankingBounds(4, 0)` gives `{ min: 0, max: 4 }`.
- `getEffectiveRankingBounds(4, 1.5)` gives `{ min: 1.5, … }`.
- `getEffectiveRankingBounds(0)` gives `{ min: 0, max: 0 }`.

Phase 212 will feed raw `custom_data.min/max` into it, and the seeded or rendered bounds will then disagree with what the class would accept.
**Fix:** Move the validation into the shared rule, have the constructor call it, and keep one implementation:

```ts
export function assertRankingBounds(id: Id, min?: number | null, max?: number | null): void { /* the constructor's two checks */ }
export function getEffectiveRankingBounds(choiceCount: number, min?: number | null, max?: number | null) {
  assertRankingBounds('(bounds)', min, max);
  ...
}
```

Alternatively, document the precondition in the TSDoc and add a test pinning the behaviour for invalid input.

### WR-04: The throwaway spike page gets a permanent production route exception and stays publicly reachable

**File:** `apps/frontend/src/lib/analytics/pageviewRoutes.ts:103-108`
**Issue:** To satisfy the route-tree test, this phase lists `'/spike/preference-order'` as a hard-coded string literal in `PAGES_WITHOUT_PAGEVIEW`; every other entry is a `ROUTE` constant. The effect is to approve shipping a spike demo route in the production build. `hooks.server.ts` has no gate for it, so anyone can open `/spike/preference-order` on a deployment. The review brief itself calls this "throwaway spike code".

The route-tree test does catch a stale entry, so the literal will fail loudly when the spike is deleted. The underlying problem is that the spike ships at all.
**Fix:** Either move the spike out of `src/routes` (a Storybook-style harness, or a route excluded from production builds), or gate it in `hooks.server.ts` (for example, 404 unless `dev`). Then drop the exception. If it must stay for now, add a `ROUTE` constant and an explicit removal ticket instead of a bare literal.

## Info

### IN-01: `let t` shadows the newly introduced translation `t` in `QuestionInput`

**File:** `apps/frontend/src/lib/components/input/QuestionInput.svelte:44,74`
**Issue:** This change adds `const { t } = getComponentContext()`, and the existing `$derived.by` declares `let t = INPUT_TYPES[...]`. That shadows the translation function inside the block. Lint does not flag it, but a later edit that calls `t('…')` in that block would call a string.
**Fix:** Rename the local to `inputType`.

### IN-02: `borda()` is exported from the utils barrel but miscounts silently if its precondition is broken

**File:** `apps/frontend/src/lib/utils/matching/borda.ts:26,33`
**Issue:** `unrankedScore` uses `ranking.length`. A stale or duplicated id therefore changes every unranked choice's score, and can make it negative when `ranking.length > n`. A `maxLength <= 0` makes `slice` drop items from the end. `imputeParentAnswers` ensures the rankings first, so the only call site is safe. The function is still public (`export * from './borda'`).
**Fix:** Count only the ids that are in `choiceIds` (deduplicated) when computing the unranked score, and clamp `maxLength` to `[0, n]`. Alternatively, stop re-exporting `borda` from `index.ts`.

### IN-03: The core helper and the example class do not guard their own preconditions

**File:** `packages/core/src/matching/preferenceOrder.ts:12-14,25-50`; `packages/matching/src/question/rankedPreferenceQuestion.ts:22-26`
**Issue:**
- `preferenceOrderDimensions(1)` and `preferenceOrderDimensions(0)` return 0, and a negative or non-integer count returns nonsense.
- `normalizePreferenceOrder` with duplicate `choiceIds` compares a choice with itself.
- `RankedPreferenceQuestion` checks `values.length >= 2` but not that the value ids are unique.

The data class is protected by `validateChoices`, so this affects only direct core/matching consumers.
**Fix:** Throw for `choiceCount < 2` or a non-integer count, and check uniqueness in the `RankedPreferenceQuestion` constructor.

### IN-04: Bounds-invalid answers are "unanswered" but still matched, and they block party imputation

**File:** `packages/data/src/objects/questions/variants/preferenceOrderQuestion.ts:141-146`; `apps/frontend/src/lib/utils/matching/imputeParentAnswers.ts:87`
**Issue:** By D-02, a stored ranking shorter than `effectiveMin` has `isAnswered === false`. `isAnswered` is the rule the apps use to hide entities and count remaining questions. Yet that same ranking is matched as-is.

`imputeParentAnswers` selects parents by `getAnswer(q) == null`, not by `!isAnswered`. So a party whose own one-item ranking fails a complete-ranking requirement is not imputed from its candidates. It is matched on its one item, while the UI treats it as unanswered. This follows the decision record, but the two views of "answered" will surface in Phase 215.
**Fix:** Record the intended rule in Phase 215's context, or make the imputation selector use `!question.isAnswered(...)` for ranking questions.

### IN-05: The `@openvaa/app-shared` extended-data types still mark preference order as "Not supported yet"

**File:** `packages/app-shared/src/data/extendedData.type.ts:54-57,77` (outside this review's file list)
**Issue:** `@openvaa/data` now supports the type, but the commented-out stubs remain. Their owner is Phase 212 (storage and the provider lift); this note is so the stub is not missed.
**Fix:** Uncomment or replace them in Phase 212.

---

_Reviewed: 2026-12-10T08:30:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

## Fixes Applied (2026-12-10)

- **WR-01** (operator ruling: use the partial order): `c428d9b9b`. `borda` returns the partial ranking its scores support. It ends before the first tie and before any choice scoring no more than an unranked choice; a tie at the top imputes nothing.
- **WR-02, WR-03**: `417010aa7`. `allowDuplicates` is always `false`, and the data type omits `allowDuplicates`/`ordered`. `getEffectiveRankingBounds` and the constructor both validate through the exported `assertValidRankingBounds`.
- **WR-04** (operator: remove the spike page, stash the code in `.planning`): `f456d2cc4`. The route moved to `.planning/spikes/044-preference-order-demo/source/` and the pageview exception was dropped. This also clears the `svelte-check` warnings the verification noted.
- **Info items:** left open.
- **Gates:** build, test:unit, lint, format, comment hygiene and `svelte-check` (0/0) are green.
- **Targeted E2E:** `perm-org-matching` passed 488/488 with its chain, and `voter-journey` passed 4/4. Both wrapper runs exited 0 with no void marker.
