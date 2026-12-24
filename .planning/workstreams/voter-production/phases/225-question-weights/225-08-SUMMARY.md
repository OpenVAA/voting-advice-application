---
phase: 225-question-weights
plan: 08
subsystem: frontend-entity-details
tags: [question-weights, entity-details, a11y]
requires: [225-05, 225-06]
provides:
  - EntityOpinions questionWeights prop; display-mode QuestionWeightInput (data-testid entity-opinion-weight) under a question's heading when weights are on and the voter's weight is not 1
  - EntityDetails passes voterContext.questionWeights in the Voter App
affects: [225-09, 225-10]
tech-stack:
  added: []
  patterns: []
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/dynamic-components/entityDetails/EntityDetails.svelte
    - apps/frontend/src/lib/dynamic-components/entityDetails/EntityOpinions.svelte
    - apps/frontend/src/lib/dynamic-components/entityDetails/EntityOpinions.type.ts
    - apps/frontend/src/lib/dynamic-components/entityDetails/EntityDetails.svelte.test.ts
decisions:
  - The test's component-context mock fills the `weight` parameter of the three weight messages (others stay keys), so the label `2×` and the explanation are asserted as text
metrics:
  duration: 20min
  completed: 2026-12-20
---

# Phase 225 Plan 08: Voter weight on the entity page Summary

On the entity page's opinions tab, a question the voter has weighted away from the default now shows "Your importance: 2×" (the display-mode control, same label and tooltip explanation as the question page) under its heading, in the Voter App with weights on only.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Weight line in EntityOpinions, passed from EntityDetails | 38acb928c | EntityDetails.svelte, EntityOpinions.svelte, EntityOpinions.type.ts, EntityDetails.svelte.test.ts |

## Behaviour

- `EntityOpinions.type.ts`: `questionWeights?: QuestionWeightState` with TSDoc.
- `EntityOpinions.svelte`: after the `HeadingGroup`, `{#if questionWeights?.enabled && questionWeights.getWeight(id) !== DEFAULT_QUESTION_WEIGHT}` a `QuestionWeightInput mode="display"` (`name="entityWeight-{id}"`, `class="mb-md justify-self-center"`); docblock Properties extended.
- `EntityDetails.svelte`: `let questionWeights = $state<QuestionWeightState | undefined>()` set beside `answers` in the voter-app branch and passed to `EntityOpinions`. The getter returns the context's one `QuestionWeightStateImpl` instance (a class, not proxied by `$state`) whose members read reactive state, so the init read stays live, as `answers` does; no accessor is destructured.

## Tests

- New describe `EntityDetails with question weights` (4 tests) on the ranked candidate's opinions tab, voter answer on the Likert question:
  - weights on, voter weight 2 on the Likert question: exactly one `entity-opinion-weight`, inside the "Agree?" block, text containing `2×`, its `aria-describedby` target reading `Weight 2`
  - weights off: none; Contestant App: none; axe clean with the weight line
- Red first: the first test failed (0 weight lines); the three absence/axe tests passed before the change as controls.
- Green: entityDetails 25 tests (21 existing unchanged).

## Checks

- Frontend `check`: 4369 files, 0 errors, 0 warnings.
- Lint chain `LINTCHAIN_OK`; `yarn test:unit` (DENO_CERT set) 27 of 27 turbo tasks, frontend 14120 passed / 33 skipped.
- No E2E run (shipped default `'none'`; plan 10 holds the throwaway). Delta 0.

## Deviations from Plan

- The component-context mock in `EntityDetails.svelte.test.ts` now fills in the weight messages' `weight` parameter (header comment updated); every other message is still its key, so the existing assertions are unchanged.

## Flags for Kalle's localized-images branch

None of these changed in this plan: storedSettings, storedImage, storedCustomization or staticSettings schemas, ImageSlot.svelte, brandingActions.ts, brandingUpload.ts, the provider's customization resolution, account mail settings.

## Self-Check: PASSED

Commit 38acb928c is in `git log`; the modified files exist.
