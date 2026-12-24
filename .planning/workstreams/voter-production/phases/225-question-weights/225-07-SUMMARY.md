---
phase: 225-question-weights
plan: 07
subsystem: frontend-voter-flow
tags: [question-weights, auto-advance, intro, a11y]
requires: [225-04, 225-05, 225-06]
provides:
  - QuestionWeightInput above the answer input on every opinion question page while weights are on (data-testid voter-questions-weight)
  - handleConfirm advances only when voterCtx.autoAdvance
  - the question's delete button clears its weight with its answer
  - IntroSteps item dynamic.intro.list.questionWeights after the opinions step while weights are on
affects: [225-09, 225-10]
tech-stack:
  added: []
  patterns: []
key-files:
  created: []
  modified:
    - apps/frontend/src/routes/(voters)/(located)/questions/+layout.svelte
    - apps/frontend/src/lib/dynamic-components/introSteps/IntroSteps.svelte
    - apps/frontend/src/lib/dynamic-components/introSteps/IntroSteps.svelte.test.ts
decisions:
  - The weight control sits first in the primaryActions snippet, before the input's {#key} comment and block, so the comment stays next to the block it explains
metrics:
  duration: 25min
  completed: 2026-12-20
---

# Phase 225 Plan 07: Weight control in the question flow Summary

The voter question flow now carries the importance control above the answer options while the project offers weights, confirms advance only under the resolved auto-advance setting, and the delete button clears the weight with the answer; the intro steps gain the importance step.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Question layout: control, auto-advance gate, delete clears weight | e848f4ac0 | (voters)/(located)/questions/+layout.svelte |
| 2 | The weights intro step | d67397f3d | IntroSteps.svelte, IntroSteps.svelte.test.ts |

## Behaviour

- `{#if voterCtx.questionWeights.enabled}<QuestionWeightInput options selected={getWeight(question.id)} name="questionWeight-{id}" onChange={setWeight} data-testid="voter-questions-weight" class="mb-md" />` first in `primaryActions`, outside the input's `{#key}`, no `view-transition-name`. Weight and answer are independent (D-04): the control is shown whether or not the question is answered.
- `handleConfirm`: after the single-choice/boolean and answered checks, `if (!voterCtx.autoAdvance) return;` before `disabled = true` and the timer. Arrows still only save (plan 04), so D-09 holds with weights on or off.
- `handleDelete`: `voterCtx.questionWeights.resetWeight(question.id)` after `answers.deleteAnswer`; `handleAnswer`'s implicit deletes are unchanged (A7).
- Layout docblock `## Settings` lists `matching.questionWeights` and `questions.autoAdvance`.
- `IntroSteps`: `{#if getQuestionWeightOptions(voterCtx.appSettings.matching.questionWeights).length > 0}` item after the opinions item; docblock prose and `### Settings` updated. `IntroSteps` is the one list both `/intro` and the front page render, so the step follows `intro.showSteps` / `frontPage.showSteps` without other change.

## Tests

- Red first: the weights-on IntroSteps test failed (no `questionWeights` item); the weights-off test passed before and after, as a control (an absence cannot be red before the feature).
- Green: introSteps 7 tests; `vitest run "src/routes/(voters)" src/lib/utils/viewTransition` 12 files, 82 tests (the `(located)` layout tracking test included).
- The layout change has no unit harness of its own (none exists for the questions layout); plan 10's throwaway E2E proves the control, the auto-advance gate and delete in the browser.

## Checks

- Frontend `check`: 4369 files, 0 errors, 0 warnings.
- `git diff --exit-code -- "apps/frontend/src/routes/(voters)/(located)/+layout.ts"` clean; no new `view-transition-name` in the questions layout; `viewTransition.ts` untouched; `questionWeights` / `autoAdvance` never destructured.
- Lint chain `LINTCHAIN_OK`; `yarn test:unit` (DENO_CERT set) 27 of 27 turbo tasks, frontend 14120 passed / 33 skipped, `test:unit:tests` 603, `test:unit:infra` 1050.
- No E2E run (shipped default `'none'`; plan 10 holds the throwaway). Delta 0.

## Deviations from Plan

- The gates ran with plan 08's first, uncommitted edits (entityDetails tests and the `EntityOpinions` weight line) in the working tree; the frontend count includes their 4 tests. Plan 08 reruns the gates on its own commits.
- The control is inserted before the `{#key}` comment rather than between the comment and the block (placement unchanged: before the input, outside the key).

## Flags for Kalle's localized-images branch

None of these changed in this plan: storedSettings, storedImage, storedCustomization or staticSettings schemas, ImageSlot.svelte, brandingActions.ts, brandingUpload.ts, the provider's customization resolution, account mail settings.

## Self-Check: PASSED

Commits e848f4ac0 and d67397f3d are in `git log`; the modified files exist.
