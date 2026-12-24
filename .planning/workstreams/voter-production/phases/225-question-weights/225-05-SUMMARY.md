---
phase: 225-question-weights
plan: 05
subsystem: frontend-contexts
tags: [voter-context, matching, question-weights, localStorage, analytics]
requires: [225-01, 225-02, 225-03]
provides:
  - questionWeightState({ track, options }) under its own localStorage key VoterContext-questionWeights, validated on read against the current options
  - QuestionWeightState type (enabled, options, weights, getWeight, setWeight, resetWeight, reset), exported from contexts/voter
  - matchState questionWeights dep passed to algorithm.match (left out when empty)
  - voter context questionWeights and autoAdvance reactive accessors; resetVoterData clears the weights
affects: [225-07, 225-08, 225-10]
tech-stack:
  added: []
  patterns:
    - persisted state read through a validating $derived (stored values outside the current options never surface)
key-files:
  created:
    - apps/frontend/src/lib/contexts/voter/questionWeightState.svelte.ts
    - apps/frontend/src/lib/contexts/voter/questionWeightState.type.ts
    - apps/frontend/src/lib/contexts/voter/questionWeightState.svelte.test.ts
  modified:
    - apps/frontend/src/lib/contexts/voter/index.ts
    - apps/frontend/src/lib/contexts/voter/matchState.svelte.ts
    - apps/frontend/src/lib/contexts/voter/matchState.svelte.test.ts
    - apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts
    - apps/frontend/src/lib/contexts/voter/voterContext.type.ts
decisions:
  - matchState's questionWeights dep is optional (omitted = no weights), so the existing matchState tests and any other caller stay unchanged
  - A stored value that is not a current option is removed by resetWeight without an answer_resetWeight event (the voter never saw it)
  - A stored payload that is not a plain object (an array, a string) reads as no weights
metrics:
  duration: 35min
  completed: 2026-12-20
---

# Phase 225 Plan 05: Question weight state and matching Summary

The voter's weights now live in their own validated `localStorage` state, move the overall and category scores through `matchState`, and are reachable with the resolved auto-advance flag on the voter context; answers' storage and answer counting are untouched.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | questionWeightState, tests first | 69193ed7d | questionWeightState.svelte.ts, .type.ts, .svelte.test.ts, contexts/voter/index.ts |
| 2 | matchState and the voter context | c462c2cfd | matchState.svelte.ts, matchState.svelte.test.ts, voterContext.svelte.ts, voterContext.type.ts |

## Behaviour

- `questionWeightState`: `#store = localStorageState('VoterContext-questionWeights', {})`; `#options = $derived(options())`; `#weights` keeps stored entries that are finite numbers among the option weights and not 1, frozen. `enabled` = options non-empty. `setWeight(id, 1)` delegates to `resetWeight`; a weight not among the options logs `log.error` and stores nothing; otherwise stores and tracks `answer_setWeight { questionId, weight }`. `resetWeight` removes a stored entry and tracks `answer_resetWeight { questionId }` only when the entry was a valid weight. `reset()` stores `{}` and tracks nothing (start over is covered by `answer_resetAll`, A8).
- `matchState`: new optional dep `questionWeights`; `options: { questionGroups, ...(weights non-empty ? { questionWeights: { ...weights } } : {}) }`.
- Voter context: `#questionWeights = questionWeightState({ track, options: () => getQuestionWeightOptions(appSettings.matching.questionWeights) })`, fed to `matchState`; `#autoAdvance = $derived(resolveAutoAdvance(...))`; getters `questionWeights` and `autoAdvance`, typed with TSDoc naming them reactive accessors never to destructure; `resetVoterData` calls `#questionWeights.reset()`. `#resultsAvailable` and `countAnswers` unchanged.

## Tests

- Red first: `questionWeightState.svelte.test.ts` failed to import the module; the matchState weighting and recompute tests failed with equal distances (0.25 vs 0.25) before the dep existed. The "no `questionWeights` key" case and the count-answers case passed before as controls.
- `questionWeightState.svelte.test.ts` 12 tests: set (state, stored payload, track), default weight removes and tracks reset, resetWeight removes and tracks, no event without a stored weight, non-option refused with one `log.error`, stored `{ q1: 3, q2: 'x', q3: 0.5, q4: 1 }` reads as `{ q3: 0.5 }`, a non-object payload reads as none, a stale value is removed silently, weights off then on without reload, reset clears without tracking, frozen weights, the answer store key never written.
- `matchState.svelte.test.ts` +4: no `questionWeights` key without weights; real `MatchingAlgorithm` on two Likert-5 questions in one category, voter and candidate differing only on q2: `{ q2: 2 }` increases the distance, and the single category submatch equals the overall distance; changing a `$state` weights source recomputes (`{ q2: 0.5 }` lowers the distance); a weight on an unanswered question leaves the below-minimum branch (no `Match`) and `countAnswers` at 1.
- `vitest run src/lib/contexts`: 848 passed.

## Checks

- Frontend `check`: 4359 files, 0 errors, 0 warnings (one cast error in the new test fixed before the commit).
- Lint chain `LINTCHAIN_OK`; `yarn test:unit` 27 of 27 turbo tasks (frontend 14087 passed / 33 skipped).
- `git diff --stat` of `answerState.svelte.ts` and `countAnswers.ts` empty; `grep VoterContext-answerStore questionWeightState.svelte.ts` finds nothing.
- No E2E run (shipped default `'none'`, no visible UI yet). Delta 0.

## Deviations from Plan

- **`questionWeights` dep optional in `matchState`.** The plan typed it as required; optional keeps the existing tests and callers unchanged, and the voter context always passes it.
- **Stale stored value and non-object payload.** Not in the plan's behaviour block; handled as above (silent removal, read as none) and tested, so `resetWeight` never fires an event for a weight the voter never saw and an array payload cannot leak index keys as question ids.
- No voterContext-level test of `resetVoterData` clearing weights: the voter context has no unit harness; the clear is `#questionWeights.reset()`, whose behaviour is tested in the state's tests. Plan 10's throwaway covers start over in the browser.

## Flags for Kalle's localized-images branch

None of these changed in this plan: storedSettings, storedImage, storedCustomization or staticSettings schemas, ImageSlot.svelte, brandingActions.ts, brandingUpload.ts, the provider's customization resolution, account mail settings.

## Self-Check: PASSED

The three created files exist; commits 69193ed7d and c462c2cfd are in `git log`.
