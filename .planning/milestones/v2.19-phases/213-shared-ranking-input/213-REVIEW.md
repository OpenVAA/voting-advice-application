---
phase: 213-shared-ranking-input
reviewed: 2026-12-10T00:00:00Z
depth: standard
files_reviewed: 27
files_reviewed_list:
  - apps/frontend/src/lib/components/input/Input.svelte
  - apps/frontend/src/lib/components/input/Input.type.ts
  - apps/frontend/src/lib/components/input/QuestionInput.svelte
  - apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte
  - apps/frontend/src/lib/components/questions/OpinionQuestionInput.type.ts
  - apps/frontend/src/lib/components/questions/__tests__/BoundValidHarness.svelte
  - apps/frontend/src/lib/components/ranking/RankingInput.svelte
  - apps/frontend/src/lib/components/ranking/RankingInput.type.ts
  - apps/frontend/src/lib/components/ranking/RankNumber.svelte
  - apps/frontend/src/lib/components/ranking/RankNumber.type.ts
  - apps/frontend/src/lib/components/ranking/sortable.svelte.ts
  - apps/frontend/src/lib/components/ranking/index.ts
  - apps/frontend/src/lib/components/ranking/rankingTestHarness.svelte.ts
  - apps/frontend/src/lib/utils/orderedSelection.svelte.ts
  - apps/frontend/src/lib/components/input/Input.ranking.svelte.test.ts
  - apps/frontend/src/lib/components/input/Input.described.svelte.test.ts
  - apps/frontend/src/lib/components/input/Input.focusReturn.svelte.test.ts
  - apps/frontend/src/lib/components/input/QuestionInput.svelte.test.ts
  - apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte.test.ts
  - apps/frontend/src/lib/components/ranking/RankingInput.svelte.test.ts
  - apps/frontend/src/lib/components/ranking/RankingInput.bounds.svelte.test.ts
  - apps/frontend/src/lib/components/ranking/RankingInput.drag.svelte.test.ts
  - apps/frontend/src/lib/components/ranking/sortable.svelte.test.ts
  - apps/frontend/src/lib/utils/orderedSelection.svelte.test.ts
  - packages/matching/tests/rankedPreference.test.ts
  - apps/frontend/messages/en/components.json
  - apps/frontend/messages/{da,et,fi,fr,lb,sv}/components.json (ranking keys)
findings:
  critical: 0
  warning: 4
  info: 8
  total: 12
status: issues_found
---

# Phase 213: Code Review Report

**Reviewed:** 2026-12-10
**Depth:** standard
**Files Reviewed:** 27
**Status:** issues_found

## Summary

I reviewed the phase's source diff (`af8faf50e..HEAD`): `OrderedSelection` in `lib/utils`, the new `components/ranking/` directory (`RankingInput`, `RankNumber`, the pointer sortable), the `ranking` kind of `Input`, the `QuestionInput` mapping, the `OpinionQuestionInput` ranking branch, and the ranking strings in all seven locales. Decisions D-01..D-20 were treated as intended behaviour. Examples are the unkeyed ranked rows, "K left" counted against the effective max, display mode not drawing `otherAnswer`, and contestant/voter save gating being left to Phases 214 and 215.

The core logic holds up:
- `OrderedSelection` add, move and remove are correct, including clamping and the `full` guard.
- The bounds come from `getEffectiveRankingBounds` and are not re-implemented.
- The synchronous `valid` assignment in the opinion branch is correct.
- In all seven locales the keys and placeholders match `en`.
- The new and changed comments contain no planning references or historical narrative.

The defects found are in four areas:
- a click-suppression flag in the sortable that can swallow a later keyboard activation;
- rank information that assistive technology cannot read in the locked/display rendering;
- the `ranking` kind of `Input` giving a misleading required state for partial rankings;
- the opinion branch silently dropping caller props that every other branch honours.

## Warnings

### WR-01: A stale `suppressClickOn` can swallow a later keyboard activation of a pool row

**File:** `apps/frontend/src/lib/components/ranking/sortable.svelte.ts:173,180,223,233-238`
**Issue:** After a drag, `onUp` and `onKey` set `suppressClickOn = press.node`. Only two things clear it: a click on that node (line 235) or a new pointer press on any handle (line 223). The design assumes the browser always sends one click to the pressed node after the release. That assumption fails in at least two reachable cases:
- `setPointerCapture` throws. The error is caught silently at lines 122-126, and a release away from the node then sends no click to it.
- A drag from a pool row is cancelled by a release more than 24 px outside the list. The pool row stays in the DOM, and whether the click goes to the captured node or to the common ancestor differs between engines.

In either case the flag stays on the pool `<button>`. A keyboard user who later tabs to that row and presses Enter or Space fires a click with `detail === 0`, and the capture listener calls `stopImmediatePropagation()` on it. The add does nothing and nothing is announced. This breaks the button equivalent that D-11 and INPUT-02 rely on.
**Fix:** Swallow only pointer-originated clicks, and let the flag expire:
```ts
function click(e: MouseEvent): void {
  if (suppressClickOn !== node || e.detail === 0) return;
  suppressClickOn = undefined;
  e.stopImmediatePropagation();
  e.preventDefault();
}
// in onUp / onKey, after setting suppressClickOn:
setTimeout(() => (suppressClickOn = undefined), 0);
```
Add a sortable test: a drag cancelled outside the zone, followed by a synthetic `click` with `detail: 0` on the same pool button, must still add the choice.

### WR-02: The locked/display rendering does not expose rank numbers to assistive technology

**File:** `apps/frontend/src/lib/components/ranking/RankingInput.svelte:243-246,323`; `apps/frontend/src/lib/components/ranking/RankNumber.svelte:170`
**Issue:** `RankNumber` is `aria-hidden="true"`. Its docstring says this is because "the rank is part of the name of the row's controls". In `locked` rendering there are no controls, which affects:
- `OpinionQuestionInput` display mode (lines 211-217);
- the `Input` kind when `locked`;
- the contestant's locked answers.

The only remaining carrier of rank is the `<ol>`. It has Tailwind `list-none` (`list-style: none`), and WebKit/VoiceOver removes list semantics from such lists unless `role="list"` is explicit. On VoiceOver, the target platform of INPUT-05, a displayed ranking is therefore read as plain lines with no rank. The unranked `<ul>` (line 323) and the pool `<ul aria-labelledby>` (line 342-345) have the same problem: the pool list's `aria-labelledby` lands on an element with no role and is ignored. This fails WCAG 1.3.1, because the ordered relationship is visual only. The phase is required to meet the AA gate for what it builds, even though the VoiceOver walk itself is Phase 216's.
**Fix:** Add `role="list"` to the `<ol>` and both `<ul>`s. When `locked`, also give the ranked row an accessible rank, for example `<span class="sr-only">{rankPosition(index)}</span>` before the label, or render `RankNumber` without `aria-hidden` in locked mode.

### WR-03: The `ranking` kind of `Input` shows a partial ranking as satisfying `required`, with no unmet-count warning

**File:** `apps/frontend/src/lib/components/input/Input.svelte:224-228`; `apps/frontend/src/lib/components/input/QuestionInput.svelte:108-114`
**Issue:** `showRequired` is `required && isEmptyValue(value)`. For a ranking this turns false after the first pick, even when the ranking is still below `effectiveMin` (for example 1 of "Rank all 5"). `PreferenceOrderQuestion.isAnswered` returns false for that value. The contestant profile counts required info questions with `isAnswered` (`unansweredQuestionsOf`), so the page still reports the question as missing while the field's own required badge has gone. `QuestionInput` never passes `warnUnmetConstraint` for the ranking kind, so the count sentence stays secondary-coloured too. On the info-question path nothing on the field explains why the question is still unanswered.
**Fix:** For `type === 'ranking'`, judge `showRequired` by the bounds, for example `required && !(count >= effectiveMin && count <= effectiveMax)`. One way is to let `RankingInput` expose `bounds`; another is to pass `minItems`/`maxItems` into the check. Also have `QuestionInput` set `warnUnmetConstraint: true` in the preference-order branch, as the contestant opinion pages do.

### WR-04: The opinion ranking branch drops every caller prop except `data-testid`

**File:** `apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte:192-217`
**Issue:** Every other branch spreads `restProps`. The single-choice, boolean and multiple-choice `QuestionChoices` branches and `NumberScaleInput` all receive `{...restProps}`, which carries `disabled`, `class`, `onShadedBg`, ARIA attributes and so on. The ranking branch passes only `restProps['data-testid']`. A caller that disables the opinion input therefore gets a ranking that stays fully operable: buttons, drag, and Start over all keep working. Any `class` or ARIA attribute the caller supplies is lost as well. No current caller passes `disabled`, so this is latent today, but `OpinionQuestionInputProps` advertises it for every type.
**Fix:** Forward the props `RankingInput` understands, for example `disabled={restProps.disabled}`, `class={restProps.class}`, `describedBy={restProps['aria-describedby']}`. Alternatively, spread a filtered `restProps` as the other branches do, putting the explicit props after it so the typed `value` wins.

## Info

### IN-01: The cap sentence and announcements are wrong when the value holds more ranks than the effective max

**File:** `apps/frontend/src/lib/components/ranking/RankingInput.svelte:84-86,137,246,374`
**Issue:** Neither `question.ensureValue` nor `Input.ensureValue` trims a ranking to `max`. Such a value can come from a stored answer written before the max was lowered. With one, `capReached` shows "You have ranked the most allowed, {max} options" while more than `max` rows are listed. `ranksLeft` goes negative, so `leftText()` announces "Ranking complete." `RankNumber max={bounds.max}` also sizes the rank column narrower than the highest rank shown.
**Fix:** Size `RankNumber` by `Math.max(bounds.max, selection.selected.length)`. When the count exceeds `bounds.max`, show the over-cap sentence ("Remove N to …"), or let the warning-coloured count sentence carry it and suppress the cap sentence.

### IN-02: A pending announcement survives same-type question navigation

**File:** `apps/frontend/src/lib/components/ranking/RankingInput.svelte:91`; `apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte:76-84`
**Issue:** The voter layout keys the input on `question.type`, so `RankingInput` stays mounted when moving from one ranking question to the next, and only `currentRanking` is reseeded. An announcement written in the last `ANNOUNCEMENT_DELAY_MS` before the user presses Next fires on the next question. For example, "Added X at rank 3 of 5. Ranking complete." names a choice that is not on the page.
**Fix:** Expose a `reset()` on the announcer, or key `RankingInput` on `question.id` inside the ranking branch.

### IN-03: The `ranking` kind of `Input` does not deduplicate ids

**File:** `apps/frontend/src/lib/components/input/Input.svelte:290-295`; `apps/frontend/src/lib/utils/orderedSelection.svelte.ts:25-26`
**Issue:** `ensureValue` filters unknown ids but keeps duplicates, and `OrderedSelection.selected` maps every id, so `['a','a']` renders two rank rows for one choice. `PreferenceOrderQuestion._ensureValue` treats duplicates as missing. `QuestionInput` is safe, but a direct `Input type="ranking"` user is not.
**Fix:** `value = [...new Set(...)]` in the ranking branch of `ensureValue`, or dedupe in `OrderedSelection.selected` for `ordered`.

### IN-04: Escape during a drag is not consumed, and the ghost goes to `document.body`

**File:** `apps/frontend/src/lib/components/ranking/sortable.svelte.ts:148,178-182`
**Issue:** `onKey` cancels the drag but does not `preventDefault()` or `stopPropagation()`, so inside a modal `<dialog>` or a drawer the same Escape also closes the host. The ghost is appended to `document.body`, so inside a top-layer dialog it is painted beneath the dialog. No current host is modal.
**Fix:** In `onKey`, call `e.preventDefault(); e.stopPropagation();` when a drag is active. Append the ghost to `zoneEl?.closest('dialog') ?? document.body`.

### IN-05: The caller's `aria-describedby` silently replaces the computed group description

**File:** `apps/frontend/src/lib/components/ranking/RankingInput.svelte:238-239`
**Issue:** `{...concatClass(restProps, …)}` is spread after `aria-describedby={groupDescription}`. A caller who passes `aria-describedby` instead of `describedBy` therefore drops the count and cap sentences from the group's description.
**Fix:** Destructure `'aria-describedby'` from props and merge it into `joinIds(...)`, or spread `restProps` first.

### IN-06: A stale validity comment in the contestant question page

**File:** `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/+page.svelte:105`
**Issue:** The comment still says "only the multi-choice branch ever sets it false". This phase's ranking branch now sets `valid` false too. The file is outside the diff, but the change that made the comment wrong is in this phase.
**Fix:** Update the comment, either here or in Phase 214, which owns that page.

### IN-07: The contestant questions overview autosaves partial and empty rankings (Phase 214 hand-off)

**File:** `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/+page.svelte:122-145`
**Issue:** `handleValueChange` gates only `isMultipleChoiceQuestion`, which matches `objectType` exactly and so is false for preference order. Every `RankingInput` change, including below-min partials and Start over's `[]`, is staged with `autosave.stage`. The roadmap gives answer saving to Phase 214 (CAND-01), so this is recorded here so the hand-off is not lost, not counted as a defect of this phase.
**Fix:** In Phase 214, gate with `question.isAnswered({ value })` and delete the answer on `[]`.

### IN-08: The test harness lives beside production code and imports `vitest`

**File:** `apps/frontend/src/lib/components/ranking/rankingTestHarness.svelte.ts:6`
**Issue:** The harness is a `.svelte.ts` module in the component directory, not under `__tests__/` as `BoundValidHarness.svelte` is. The barrel does not export it, but nothing stops a production import that would pull in `vitest`.
**Fix:** Move it to `components/ranking/__tests__/rankingTestHarness.svelte.ts`.

---

_Reviewed: 2026-12-10_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
