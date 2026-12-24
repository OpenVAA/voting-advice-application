---
phase: 225
slug: question-weights
status: approved
created: 2026-12-20
reviewed_by: planner (no interactive user; default path)
---

# Phase 225 — UI Design Contract

Scope: the weight control on the voter question page, its display form on the entity page, the intro step, and the keyboard model of the answer choices. Everything else on these pages is unchanged. Tokens are the existing Tailwind/DaisyUI theme (derived per project since Phase 217); no new colours, fonts or spacing tokens.

## Weight control (`QuestionWeightInput`, answer mode)

| Property | Contract |
|----------|----------|
| Placement | `questions/+layout.svelte` `primaryActions`, directly above the answer input, centred, `mb-md` gap to the choices. Rendered only while the project's `matching.questionWeights` resolves to options. Outside the input's `{#key}`; no `view-transition-name`. |
| Structure | `<fieldset>` named by a visible `<legend>`: `questions.weights.legend` ("Importance"), `small-label` style, centred above the options. One native `<input type="radio">` per option, all sharing `name="questionWeight-{questionId}"`, inside a `<label>` that is the visible segment. |
| Look | A DaisyUI `join` of segments: each label `join-item btn btn-sm`, the checked one `btn-primary` (via `has-[:checked]:`), others `btn-ghost` with a `border-base-300` outline; the radio itself is visually hidden (`sr-only`, still focusable). Minimum target 44×44 CSS px on touch (`min-h-touch`/`min-w-touch` or padding equivalent). Focus: the segment shows the theme's focus ring (`has-[:focus-visible]:outline-2 outline-offset-2 outline-primary`). |
| Labels | Default `t('questions.weights.label', { weight })` with `weight = Intl.NumberFormat(locale, { maximumSignificantDigits: 3 })`, e.g. `0,5×` in fi, `0.5×` in en. A configured `label` (LocalizedString) replaces it via `translate`. |
| Tooltip | DaisyUI `tooltip tooltip-top` wrapping each segment, text in a `.tooltip-content` child: `t('questions.weights.description', { weight })` (weight formatted as above), e.g. "Weight 2: this question counts 2 times as much as a question of normal importance." Shown on hover and `:focus-visible`; hoverable (`pointer-events: auto` on the content); dismissible with Escape (hidden until blur or pointer-leave). The visual tooltip is `aria-hidden`; the same text is an `sr-only` element referenced by the radio's `aria-describedby`. |
| Value | Controlled: `checked={option.weight === selected}`; no `bind:group`. Initial value `voterCtx.questionWeights.getWeight(question.id)` (1 when unset). |
| Keyboard | One tab stop. Arrow keys / Home / End move and select (`handleRadioGroupKeydown`), which saves the weight immediately; Space selects the focused option. Never advances the question. |
| Test ids | `voter-questions-weight` (fieldset), `question-weight-option` (each radio). |

## Weight on the entity page (`QuestionWeightInput`, display mode)

| Property | Contract |
|----------|----------|
| When | Voter app only, weights enabled, and the voter's weight for the question is not 1. |
| Where | `EntityOpinions`, between the question heading and the answers, centred. |
| Content | One line, `small-label text-secondary`: `t('questions.weights.yourWeight', { weight: <label> })` ("Your importance: 2×"), with the same tooltip and the same `sr-only` description (`aria-describedby` on the line's focusable wrapper `tabindex="0"` so keyboard users reach the tooltip). No radios. |
| Test id | `entity-opinion-weight`. |

## Intro step

`IntroSteps` adds `t('dynamic.intro.list.questionWeights')` ("You can also say how important each question is to you") right after the opinions step when weights are enabled. It appears wherever the list already appears (`intro.showSteps`, `frontPage.showSteps`); no new gate.

## Answer choices keyboard model (`QuestionChoices`, all projects, weights on or off)

| Input | Behaviour |
|-------|-----------|
| Tab | Focus enters the group on the checked choice (or the first). Leaving the group dispatches nothing. |
| Arrow keys, Home, End | Move focus and select, wrapping at the ends; the answer is saved; the question never advances. |
| Enter / Space | Select the focused choice if not yet the answer (saved), then confirm: with auto-advance on, the flow advances after the existing `DELAY.md`; with it off, nothing more. |
| Pointer | Select and confirm, as today; a click on the already-chosen answer also confirms. |
| Semantics | Answer-mode single-choice fieldset: `role="radiogroup"`, `aria-labelledby` the `sr-only` legend holding the question text. Display mode and multi-choice checkboxes unchanged. |

## Auto-advance

Resolved as `questions.autoAdvance ?? !weightsEnabled`. With it off, the voter moves on with the existing Next button (QuestionActions), unchanged.

## Copywriting (en; all seven catalogues get translations)

| Key | en |
|-----|----|
| `questions.weights.legend` | Importance |
| `questions.weights.label` | {weight}× |
| `questions.weights.description` | Weight {weight}: this question counts {weight} times as much as a question of normal importance. |
| `questions.weights.yourWeight` | Your importance: {weight} |
| `dynamic.intro.list.questionWeights` | You can also say how important each question is to you |

## Accessibility

- WCAG 2.1 AA: both radiogroups named (legend / labelledby); weight options described by the tooltip text; 1.4.13 hoverable + dismissible tooltip; 2.1.1 every action by keyboard; 3.2.2 no change of context on arrow selection (the reason arrows never advance); 2.5.5-equivalent touch size on segments; contrast from the derived theme (`btn-primary` / `primary-content` pair already AA by Phase 217).
- Axe scans in the component tests for both modes and for `QuestionChoices` answer mode.
- Reduced motion: the control has no animation.
