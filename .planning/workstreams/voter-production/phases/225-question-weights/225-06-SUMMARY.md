---
phase: 225-question-weights
plan: 06
subsystem: frontend-components
tags: [a11y, radiogroup, tooltip, i18n, question-weights]
requires: [225-02]
provides:
  - formatQuestionWeight, questionWeightLabel, questionWeightDescription (apps/frontend/src/lib/utils/questionWeights.ts)
  - QuestionWeightInput (answer mode fieldset + native radios + tooltips; display mode "Your importance" line), exported from components/questions
  - messages questions.weights.legend/label/description/yourWeight and dynamic.intro.list.questionWeights in da, en, et, fi, fr, lb, sv; regenerated TranslationKey
affects: [225-07, 225-08, 225-09, 225-10]
tech-stack:
  added: []
  patterns:
    - DaisyUI tooltip with an aria-hidden .tooltip-content and an sr-only twin referenced by aria-describedby, dismissible with Escape
key-files:
  created:
    - apps/frontend/src/lib/utils/questionWeights.ts
    - apps/frontend/src/lib/utils/questionWeights.test.ts
    - apps/frontend/src/lib/components/questions/QuestionWeightInput.svelte
    - apps/frontend/src/lib/components/questions/QuestionWeightInput.type.ts
    - apps/frontend/src/lib/components/questions/QuestionWeightInput.svelte.test.ts
  modified:
    - apps/frontend/src/lib/components/questions/index.ts
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/questions.json
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/dynamic.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - apps/frontend/src/lib/i18n/tests/translations.test.ts
decisions:
  - fr questions.weights.legend is "Importance", the same word as en; added to the same-as-base allowlist
  - A configured label that translates to an empty string falls back to the default {weight}× label
  - Display mode's focusable line sits inside the tooltip wrapper, because DaisyUI shows a tooltip on :hover or :has(:focus-visible), which does not match the focused wrapper itself
metrics:
  duration: 45min
  completed: 2026-12-20
---

# Phase 225 Plan 06: Weight control, helpers and messages Summary

The weight control exists in both modes with its label and explanation helpers, and every message the phase needs is in all seven catalogues; nothing renders it yet (plans 07 and 08 place it).

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Messages in seven catalogues and the label helpers | cabd816c3 | 14 catalogue files, translationKey.ts, questionWeights.ts, questionWeights.test.ts, translations.test.ts |
| 2 | QuestionWeightInput (answer and display modes) | e29c282fa | QuestionWeightInput.svelte, .type.ts, .svelte.test.ts, components/questions/index.ts |

## Messages

| Key | en | fi |
|-----|----|----|
| `questions.weights.legend` | Importance | Tärkeys |
| `questions.weights.label` | {weight}× | {weight}× |
| `questions.weights.description` | Weight {weight}: this question counts {weight} times as much as a question of normal importance. | Paino {weight}: tämä kysymys painaa {weight} kertaa niin paljon kuin tavallisen tärkeä kysymys. |
| `questions.weights.yourWeight` | Your importance: {weight} | Sinun painotuksesi: {weight} |
| `dynamic.intro.list.questionWeights` | You can also say how important each question is to you | Voit myös kertoa, kuinka tärkeä kukin kysymys sinulle on |

sv (Betydelse / Vikt … / Din viktning), da (Betydning / Vægt … / Din vægtning), et (Olulisus / Kaal … / Sinu kaal), fr (Importance / Poids … / Votre importance), lb (Wichtegkeet / Gewiicht … / Är Wichtegkeet) translated in full; `{weight}` is the only placeholder everywhere. `paraglide:compile` and `generate:translation-key-type` run; the five keys are in `translationKey.ts`. These are machine translations by the executor and fall under the native review sheets like any other new string.

## Component

- Answer mode: `<fieldset>` (rest props, caller's `data-testid`) with visible `small-label` legend, a DaisyUI `join`; per option a `tooltip tooltip-top` wrapper holding a `join-item btn btn-sm min-h-touch min-w-touch` label (`btn-ghost`, `has-[:checked]:btn-primary`, focus ring via `has-[:focus-visible]:`), the `sr-only` native radio (`checked={weight === selected}`, no `bind:group`, `aria-describedby`, `data-testid="question-weight-option"`), the `aria-hidden` `.tooltip-content` (`pointer-events-auto`) and its `sr-only` twin outside the label so the description does not join the radio's name. Fieldset `onkeydown`: Escape dismisses the tooltips, other keys go to `handleRadioGroupKeydown` (checks the radio, calls `onChange(Number(value))`); radio `onchange` serves pointer and Space. Dismissal clears on focusout and pointerleave.
- Display mode: a `<div>` (rest props) with a tooltip wrapper around a `tabindex="0"` `small-label text-secondary` line, `t('questions.weights.yourWeight', { weight: label })`, described by the same explanation. A `selected` weight that no option has is still labelled and explained.
- svelte-ignore comments checked against the compiler: with them stripped the compiler warns exactly at the two static wrappers (`a11y_no_static_element_interactions`) and the focusable line (`a11y_no_noninteractive_tabindex`); the fieldset's `onkeydown` raises no warning, so it carries no ignore.

## Tests

- Red first: both test files failed to import their missing modules.
- `questionWeights.test.ts` 6 tests: fi `0,5`, en `0.5`, `0.333`, `2`, `1,230`; default label with the formatted weight (en and fi), configured label, empty translation falls back, description with the formatted weight.
- `QuestionWeightInput.svelte.test.ts` 11 tests: group legend "Importance", radios named `0.5×`/`1×`/`2×`, `1×` checked, test ids; each radio's description equals its tooltip text; ArrowRight focuses and checks `2×` with one `onChange(2)`; End/Home; a browser-checked radio (Space or pointer) calls `onChange(0.5)` once; re-render with `selected` 0.5 checks `0.5×`; configured label `Double`; Escape hides the tooltip content and blur clears it; display mode line text, description and no radios; axe clean in both modes.
- `vitest run src/lib/components/questions src/lib/utils/questionWeights.test.ts src/lib/i18n`: 3650 passed.

## Checks

- Frontend `check`: 4369 files, 0 errors, 0 warnings.
- Lint chain `LINTCHAIN_OK`; `yarn test:unit` 27 of 27 turbo tasks (frontend 14114 passed / 33 skipped).
- Acceptance: every catalogue holds the four `questions.weights` keys and `dynamic.intro.list.questionWeights`; `questions.weights.legend` in `translationKey.ts`; no `bind:group` in the component; export in `components/questions/index.ts`.
- No E2E run (nothing renders the control yet). Delta 0.

## Deviations from Plan

**1. [Rule 3 - Blocking] fr legend in the same-as-base allowlist**
- **Found during:** Task 1 (`src/lib/i18n` tests)
- **Issue:** `translations.test.ts` refuses a string equal to the base locale's unless its `SAME_AS_BASE_LOCALE` list names it; French "Importance" is the correct word.
- **Fix:** one allowlist entry (reason "the same word in French"), in the file the plan did not list.
- **Commit:** cabd816c3

**2. Display-mode markup.** The focusable line is a child of the tooltip wrapper rather than the wrapper itself (DaisyUI's reveal selectors), and the `sr-only` description sits beside the label rather than inside it (keeps the radio's accessible name to its label). Both are within the UI-SPEC contract.

## Flags for Kalle's localized-images branch

None of these changed in this plan: storedSettings, storedImage, storedCustomization or staticSettings schemas, ImageSlot.svelte, brandingActions.ts, brandingUpload.ts, the provider's customization resolution, account mail settings. (Catalogue files `questions.json` and `dynamic.json` in all seven locales gained keys; a branch that also edits `dynamic.json` may meet a textual merge conflict near `dynamic.intro.list`.)

## Self-Check: PASSED

The five created files exist; commits cabd816c3 and e29c282fa are in `git log`.
