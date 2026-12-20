---
phase: 225-question-weights
plan: 04
subsystem: frontend-components
tags: [a11y, keyboard, radiogroup, questions, auto-advance]
requires: []
provides:
  - QuestionChoices answer-mode single-choice fieldset is a radiogroup named by its legend (aria-labelledby)
  - QuestionChoices onConfirm callback; arrows/Home/End select through handleRadioGroupKeydown and call onChange (or onReselect) only; Enter/Space select an unchosen focused choice and confirm; pointer selection changes or reselects and confirms; leaving the group dispatches nothing
  - OpinionQuestionInput onConfirm prop, forwarded to its single-choice and boolean branches
  - voter questions layout handleConfirm, the only place that auto-advances
affects: [225-07, 225-10]
tech-stack:
  added: []
  patterns:
    - select/confirm split on a radio group (onChange per selection, onConfirm per explicit confirmation)
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/components/questions/QuestionChoices.svelte
    - apps/frontend/src/lib/components/questions/QuestionChoices.type.ts
    - apps/frontend/src/lib/components/questions/QuestionChoices.svelte.test.ts
    - apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte
    - apps/frontend/src/lib/components/questions/OpinionQuestionInput.type.ts
    - apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte.test.ts
    - apps/frontend/src/routes/(voters)/(located)/questions/+layout.svelte
decisions:
  - D-09 arrows select and save but never advance; Enter/Space and pointer confirm
  - A5 a pointer click on the already-chosen answer now confirms (and so advances in the voter flow)
  - A6 display mode and multiple-choice checkboxes keep the plain group
metrics:
  duration: 45min (over two executor sessions)
  completed: 2026-12-20
---

# Phase 225 Plan 04: Radiogroup and select/confirm split Summary

Answer choices are now a named radiogroup with the D-09 keyboard model: the arrow keys, Home and End move, select and save without advancing; Enter or Space (and a pointer selection) confirm, and only a confirm advances the voter question flow.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | QuestionChoices select/confirm split and radiogroup | d3d4e4d9e | QuestionChoices.svelte, .type.ts, .svelte.test.ts |
| 2 | OpinionQuestionInput forwards onConfirm | 73e150556 | OpinionQuestionInput.svelte, .type.ts, .svelte.test.ts |
| 3 | The voter layout advances on confirm only | ff622891b | (voters)/(located)/questions/+layout.svelte |

The three task commits were made by an earlier executor that the operator stopped before the SUMMARY; this session checked them against every task and acceptance criterion, re-proved red and green, and ran the gates. No task was missing and no code change was needed.

## Tests

- Red: with the four component files restored to their pre-plan versions (77651f2f2) and the new tests kept, 11 tests failed: the radiogroup name, arrow select without confirm, wrap/Home/End, Enter on the chosen answer, Enter and Space on an unchosen answer, Space after an arrow move, pointer change/reselect + confirm, focus-out after an arrow move, and both `OpinionQuestionInput` forwarding cases. Green controls under the old code: display mode and multiple-choice have no radiogroup, no `onConfirm` does not throw, axe clean.
- Green: `vitest run src/lib/components/questions "src/routes/(voters)"` 15 files, 129 tests.

## Acceptance criteria

- `onKeyboardFocusOut` absent from `QuestionChoices.svelte`; `role={isRadioGroup ? 'radiogroup' : undefined}` present; `onkeyup` count 1 (input only, label's duplicate removed).
- `onConfirm=` count in `OpinionQuestionInput.svelte` is 2 (single-choice and boolean branches).
- `setTimeout(handleJump` has one hit, inside `handleConfirm`; `onConfirm={handleConfirm}` passed to `OpinionQuestionInput`. No `(located)` load change, no new `view-transition-name`.

## Checks

- Frontend `check`: 4356 files, 0 errors, 0 warnings.
- Lint chain: `LINTCHAIN_OK` (turbo lint, eslint tests, typecheck:tests, turbo typecheck, supabase typecheck with DENO_CERT, every `assert:*`).
- `yarn test:unit` (DENO_CERT set): 27 of 27 turbo tasks green. A first run had `@openvaa/dev-seed`'s default-template integration test fail with `fetch failed` because the local Supabase stack was down; after `openvaa-stack-up` the full run was green.
- No E2E run (plan 10 holds the throwaway browser proof). Delta 0.

## Deviations from Plan

- `QuestionChoices`' `selectedId` sync effect now tracks only `selectedId` and the inputs (the internal `selected` write is untracked), so a keyboard selection is not reset to the stored value before the caller has saved it. Needed for the arrow-selects-and-saves model; recorded in commit d3d4e4d9e.
- The label keeps a click-only listener, so its svelte-ignore now names `a11y_click_events_have_key_events` too, with an accepted-warning comment; the fieldset's `onkeydown` carries its own accepted-warning comment as `RadioGroup.svelte` does.

## Behaviour change for the Contestant App

The Contestant App passes no `onConfirm`, so nothing advances there, but an arrow key now calls `onChange` per step (each arrow move stages the answer) instead of once when focus leaves the group. Leaving the group with Tab dispatches nothing.

## Flags for Kalle's localized-images branch

None of these changed in this plan: storedSettings, storedImage, storedCustomization or staticSettings schemas, ImageSlot.svelte, brandingActions.ts, brandingUpload.ts, the provider's customization resolution, account mail settings.

## Self-Check: PASSED

Commits d3d4e4d9e, 73e150556 and ff622891b are in `git log`; the modified files exist.
