# Phase 225: Question Weights - Research

**Researched:** 2026-12-20
**Domain:** `@openvaa/matching` (category subspaces), `@openvaa/app-shared` settings, voter context state, the question flow's keyboard model, analytics vocabulary
**Confidence:** HIGH (every claim below was read in the tree at d29043f55)

## Summary

The matching package already weights the global distance (`MatchingSpace.fromQuestions` puts `questionWeights[q.id] ?? 1` on each first-order dimension, and `metric.ts` weights both distance and maximum, so scores stay 0–100 %). Category submatches ignore those weights because `createSubspace` rebuilds each subspace from a 0/1 mask (`packages/matching/src/space/createSubspace.ts`). D-01 is a two-line change (`createSubspace({ questions, subset, questionWeights })` multiplies the mask by the base weight; `MatchingAlgorithm.match` passes `options.questionWeights`) plus doc comments and tests. All-default weights are byte-identical to the unweighted path because every weight is then 1 or 0 exactly as before, which the golden test pins.

The frontend has no weights anywhere (`grep questionWeights apps/frontend/src` is empty). `matchState.svelte.ts` calls `algorithm.match({ ..., options: { questionGroups } })`; the weights go in beside `questionGroups`. Weights get their own localStorage state next to `answerState` (`localStorageState('VoterContext-questionWeights', {})`), so the `Answers` shape, `countAnswers` and `hasMatchableAnswer` stay untouched (ARCHITECTURE.md Anti-Pattern 3, WEIGHT-02). Validation happens in a `$derived` read against the options the current settings resolve, because settings arrive after the store is read.

The keyboard model is the one real behaviour change. Today `QuestionChoices.svelte` lets native arrow keys move and check the radio, dispatches nothing on arrows, and dispatches `onChange` on keyboard focus-out (`onKeyboardFocusOut`) or on Space/Enter keyup; the voter layout's `handleAnswer` both saves and auto-advances. So today an arrow press followed by Tab saves and jumps. D-09 needs a split between "select" (save, never advance) and "confirm" (advance when auto-advance is on). The repo already has the shared key handler `handleRadioGroupKeydown` (`components/input/radioGroupKeys.ts`, used by `RadioGroup` and `VideoSettings`), which gives arrows/Home/End with wrapping and `preventDefault`, so no native `click` fires on arrows.

No schema change is needed: settings are JSONB, the voter app only reads open projects' rows, and `get_public_app_settings` serves the Contestant/Admin entry screens of closed projects only (A10).

## User Constraints (from CONTEXT.md)

### Locked Decisions
D-01 category scores always weighted (unconditional, no option); D-02 control above the answer options on each opinion question page; D-03 options and labels configurable, presets as defaults, label default `{w}×` via `Intl.NumberFormat`, tooltip names the weight to ≤ 3 significant figures and is the accessible description; D-04 weight independent of answer, never counts toward `minimumAnswers`, delete clears its weight, start over clears all; D-05 `matching.questionWeights: 'none' | 'half-normal-double' | Array<{ weight; label? }>`, exactly one weight-1 option (default), positive finite, ≥ 2 options, presets in app-shared, strict schema with rejection tests, no Admin control; D-06 `questions.autoAdvance?: boolean` (unset: on when weights off, off when on); D-07 entity page shows non-default weights; D-08 intro step when weights on, only where steps show; D-09 answer choices a real radiogroup, arrows select+save never advance, Enter/Space confirm and advance when auto-advance on, same with weights off, weight control a named radiogroup; D-10 `answer_setWeight {questionId, weight}` / `answer_resetWeight {questionId}`; storage separate, only non-default weights, unknown values dropped on read.

### Claude's Discretion
Component names and boundaries, tooltip mechanism (shared DaisyUI tooltip, hover and focus), event names, translation keys, fixture shape, whether the weight control reuses answer-choice styles.

### Deferred Ideas (OUT OF SCOPE)
Post-questions review step; live top results (Phase 226); Admin App control (v2.21); other events.

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| WEIGHT-01 | Voter sets each opinion question's weight from configured options, translated labels, changeable | §2 settings, §5 component, §6 flow |
| WEIGHT-02 | Weights stored apart; old answers load unchanged | §4 storage |
| WEIGHT-03 | Weights change scores; golden test for all-default | §1 matching, §4 matchState |
| WEIGHT-04 | Category submatches weighted (#827), unit tests | §1 |
| WEIGHT-05 | Auto-advance its own setting, off by default with weights | §2, §6 |
| WEIGHT-06 | Entity page shows the voter's weight | §7 |
| WEIGHT-07 | Arrow keys move without submitting; radiogroup; E2E (L23) | §3, §9 |

## Architectural Responsibility Map

| Concern | Owner | File(s) |
|---------|-------|---------|
| Weighted category distance | `@openvaa/matching` | `space/createSubspace.ts`, `algorithms/matchingAlgorithm.ts`, `.type.ts` |
| Setting vocabulary, presets, option resolution, auto-advance rule | `@openvaa/app-shared` | new `settings/questionWeights.ts`, `dynamicSettings(.type).ts`, `data/schemas/storedSettings.schema.ts` |
| Weight persistence and validation | voter context | new `contexts/voter/questionWeightState.svelte.ts`, `voterContext.svelte.ts`, `matchState.svelte.ts` |
| Keyboard model, radiogroup, confirm | base component | `components/questions/QuestionChoices.svelte`, `OpinionQuestionInput.svelte` |
| Weight control + label/tooltip | base component | new `components/questions/QuestionWeightInput.svelte`, new `lib/utils/questionWeights.ts` |
| Flow: placement, advance, delete | route layout | `routes/(voters)/(located)/questions/+layout.svelte` |
| Intro step | dynamic component | `dynamic-components/introSteps/IntroSteps.svelte` |
| Entity page | dynamic component | `dynamic-components/entityDetails/EntityDetails.svelte`, `EntityOpinions.svelte` |
| Events | analytics vocabulary | `lib/analytics/events.schema.ts` (+ fixtures, tests, docs table) |

## Findings

### 1. Matching (D-01, WEIGHT-03/04, #827)

- `createSubspace` (7 lines of logic) sets weight 0 for every question outside the subset and leaves the rest to default 1. Change: optional `questionWeights?: Record<Id, number>`; inside the subset the weight is `questionWeights?.[q.id] ?? 1`, outside 0. Callers that pass none keep today's output exactly.
- `MatchingAlgorithm.match` line `options.questionGroups.map((g) => createSubspace({ questions, subset: g.questions }))` → add `questionWeights: options.questionWeights`. The global space already receives them through `projectToNormalizedSpace`.
- `matchingAlgorithm.type.ts` comments say weights are disregarded for subgroups (two places); rewrite to say they apply to both.
- `metric.ts` weights distance and maximum alike; a subspace whose weights are all 0 returns `COORDINATE.Extent / 2` (50 %), unchanged.
- Tests (in `tests/space.test.ts` and `tests/algorithms.test.ts`): (a) `createSubspace` with weights → subset dims carry their weight, others 0; (b) a weight scales its dimension in global and category distances; (c) golden: for a fixture with several questions, groups and targets, `match` with `questionWeights` mapping every id to 1 deep-equals `match` without the option (distances and every submatch distance); (d) one-category set: each target's single submatch distance equals its global distance with non-default weights; (e) a subgroup that holds only a weight-0 question gives 50 %.
- Docs: `packages/matching/README.md` (feature list and the line "The OpenVAA frontend sets no per-question weights"), `.claude/skills/matching/algorithm-reference.md` step 4c.
- This is a package behaviour change for any consumer that passes both `questionGroups` and `questionWeights`: commit with the `[package]` tag (openvaa-pr convention). No consumer in the tree passes weights today.

### 2. Settings (D-03, D-05, D-06)

- `DynamicSettings.matching` gains `questionWeights: QuestionWeightsSetting` (default `'none'` in `dynamicSettings.ts`); `questions` gains `autoAdvance?: boolean` (no default, so "unset" stays observable).
- New `packages/app-shared/src/settings/questionWeights.ts`: `QUESTION_WEIGHT_PRESETS` (`'half-normal-double'`: 0.5, 1, 2; `'normal-double'`: 1, 2 — A2), `DEFAULT_QUESTION_WEIGHT = 1`, `type QuestionWeightOption = { weight: number; label?: LocalizedString }`, `type QuestionWeightsSetting = 'none' | keyof typeof QUESTION_WEIGHT_PRESETS | Array<QuestionWeightOption>`, `getQuestionWeightOptions(setting): ReadonlyArray<QuestionWeightOption>` (`[]` for `'none'`), `resolveAutoAdvance({ autoAdvance, questionWeights }): boolean` (explicit wins; otherwise `getQuestionWeightOptions(questionWeights).length === 0`). Export from the settings barrel.
- Schema: `QuestionWeightsSettingSchema = z.union([z.literal('none'), z.enum(preset keys), z.array(z.strictObject({ weight: z.number().positive(), label: LocalizedStringSchema.optional() })).min(2).refine(exactly one weight === 1).refine(weights unique)])` — zod 4's `z.number()` already rejects `Infinity`/`NaN`. Placed in `storedSettings.schema.ts` under `matching`, wrapped `.optional().catch(undefined)` (A1) so a bad value never drops `matching.minimumAnswers`; `questions.autoAdvance: z.boolean().optional()`. The exported member schema carries the rejection tests (no weight-1 option, two weight-1 options, 0, negative, `Infinity`, one option, duplicate weights, unknown key in an option, unknown preset string); the root schema tests show a bad member parses as absent and keeps `minimumAnswers`.
- Parse posture: the provider uses `parseWithPartialPreserve`, which drops a whole top-level member when any nested value fails; `contestantApp.questions` already uses `.catch(undefined)` for the same sibling-protection reason (schema doc lines 70 and 203-207). Update the schema's doc comment that names the exception.

### 3. Keyboard model and radiogroup (D-09, WEIGHT-07, L23)

- Current: native radios; `handleClick` ignores keyboard-originated clicks; `handleKeyUp` on BOTH the `<label>` and the `<input>` (the keyup bubbles, so Space/Enter can trigger the callback twice); `use:onKeyboardFocusOut` dispatches on leaving the group. The voter layout passes only `onChange`, so `onReselect` is a no-op there.
- Target: fieldset `onkeydown` → `handleRadioGroupKeydown(event, name, choose)`; `choose(radio)` sets `selected`, checks it and calls `onChange({ question, value })` (saves, never advances). One keyup handler for Space/Enter: select the focused radio if it is not yet the value (→ `onChange`), then `onConfirm?.({ question, value })`. Pointer click: `triggerCallback(value)` as today, then `onConfirm`. Remove the focus-out dispatch (arrows already saved). `handleRadioGroupKeydown` also chooses on Enter at keydown when the radio has no form; the keyup confirm then finds the value already chosen and fires only `onConfirm` — make sure `onChange` fires once.
- Radiogroup: in answer mode, radio branch only: `role="radiogroup"` on the fieldset plus `aria-labelledby` pointing at the legend's id (ARIA in HTML allows `radiogroup` on `fieldset`; the explicit labelledby keeps the name whatever the AT's legend handling). Display mode and checkbox mode unchanged (A6).
- `OpinionQuestionInput` gains `onConfirm?: (details: { question }) => void`, passed to the single-choice and boolean `QuestionChoices` branches (boolean maps nothing; confirm carries no value).
- Contestant app passes no `onConfirm`; arrows there now stage the answer step by step instead of on focus-out (A5). `contestant-journey` drives no arrow keys on choices (grep), so no canonical spec depends on focus-out.
- Unit tests in `QuestionChoices.svelte.test.ts` (jsdom, `mount` + dispatched `KeyboardEvent`/`MouseEvent` as in `components/input/RadioGroup.svelte.test.ts`; axe via `expectNoAxeViolations` from `#lib/testing/axe.ts`): role and name; ArrowRight saves next choice (onChange once) and no onConfirm; Home/End; Enter on a saved choice → onConfirm only; Space on unsaved → onChange then onConfirm; pointer click → onChange then onConfirm; Tab out → nothing; display mode has no radiogroup role.

### 4. State and storage (D-04, WEIGHT-02/03)

- `localStorageState` already versions and expires payloads (`persistedState.svelte.ts`); a tampered payload that is not valid JSON falls back to the default.
- `questionWeightState({ track, options: () => ReadonlyArray<QuestionWeightOption> })` class: `#store = localStorageState('VoterContext-questionWeights', {} as Record<Id, number>)`; `weights` = `$derived` of entries whose value is one of `options().map(o => o.weight)` and is not 1 (and `{}` when options are empty, i.e. weights off); `enabled` = options non-empty; `getWeight(id)` = `weights[id] ?? 1`; `setWeight(id, weight)` (weight 1 → `resetWeight`; a weight not among the options is ignored with a `log.error`); `resetWeight(id)` (no-op and no event when nothing stored); `reset()`. Arrow-field methods, as `answerState`, so they survive detachment.
- Events (A8): `setWeight` tracks `answer_setWeight { questionId, weight }`; `resetWeight` tracks `answer_resetWeight { questionId }` only when a stored weight was removed; `reset()` tracks nothing (start over already sends `answer_resetAll`).
- `voterContext.svelte.ts`: `#questionWeights = questionWeightState({ track, options: () => getQuestionWeightOptions(this.#appSettings.matching.questionWeights) })`; `matchState` deps gain `questionWeights: () => this.#questionWeights.weights`; `matchState` passes `questionWeights` in `options` (only when non-empty, so the weights-off call is literally today's call); `resetVoterData` calls `this.#questionWeights.reset()`; surface getters `questionWeights` (the state) and `autoAdvance` (`resolveAutoAdvance(...)` over `appSettings.questions.autoAdvance` and `matching.questionWeights`). Add both to `voterContext.type.ts` with the "reactive accessor, never destructure" note.
- `countAnswers` and `#resultsAvailable` are untouched, so a weight never counts toward `minimumAnswers` (D-04); a unit test pins it.
- Matching cost: weights change triggers one `matchState` recompute, same as an answer; nothing on the question page reads `matches` today.

### 5. Weight control component (D-03, D-09, D-07)

- No DaisyUI `tooltip` use in the tree yet; daisyUI 5.8.2's `.tooltip` shows on `:hover` and `:has(:focus-visible)`, content via a `.tooltip-content` child. WCAG 1.4.13: make the content hoverable (`pointer-events: auto` on `.tooltip-content`, it is a child so hovering it keeps `.tooltip:hover`) and dismissible (Escape hides it until blur/pointer-leave). The text is also an `sr-only` description referenced by `aria-describedby` on the radio, so AT never depends on the visual tooltip.
- `lib/utils/questionWeights.ts`: `formatQuestionWeight(weight, locale)` = `new Intl.NumberFormat(locale, { maximumSignificantDigits: 3 }).format(weight)` (A4); `questionWeightLabel(option, { locale, t, translate })` = `translate(option.label)` when a label is set and non-empty, else `t('questions.weights.label', { weight: formatQuestionWeight(...) })`; `questionWeightDescription(weight, { locale, t })` = `t('questions.weights.description', { weight })`.
- `QuestionWeightInput.svelte`: props `options`, `selected` (number), `mode: 'answer' | 'display'`, `onChange(weight)`, `name`. Answer mode: `<fieldset>` + visible `<legend>` "Importance" (`questions.weights.legend`), native radios with `checked={option.weight === selected}` (controlled, no `bind:group`, so a reused instance never keeps a stale check), `onkeydown` via `handleRadioGroupKeydown`, joined segmented look (DaisyUI `join` + `btn`-like labels, visible focus ring). Display mode: one line "Your importance: {label}" (`questions.weights.yourWeight`) with the same tooltip/description, no radios.

### 6. Question flow (D-02, D-04, D-06, D-09)

- `questions/+layout.svelte` `primaryActions` snippet: the weight control goes above the `{#key}`ed `OpinionQuestionInput`, outside the key, shown when `voterCtx.questionWeights.enabled`. `name` includes the question id.
- `handleAnswer` loses the `setTimeout(handleJump)` block; new `handleConfirm({ question })` advances when `voterCtx.autoAdvance` and `isSingleChoiceQuestion || isBooleanQuestion` and an answer is saved (`disabled = true; setTimeout(handleJump, DELAY.md)`), as before.
- `handleDelete` also calls `voterCtx.questionWeights.resetWeight(question.id)` (A7: the implicit deletes inside `handleAnswer` keep the weight).
- Results-navigation invariants: no `(located)` load change; no `view-transition-name` on the weight control.
- Context Destructuring Rule: read `voterCtx.questionWeights` and `voterCtx.autoAdvance` through the context; `answers` stays a destructured stable reference as today.

### 7. Entity page (D-07, WEIGHT-06)

`EntityDetails.svelte` reads `voterContext.answers` once at init for the voter app; add `questionWeights` the same way (the state object is a stable reference whose `weights`/`getWeight` read reactive state) and pass it to `EntityOpinions` as an optional prop. In `EntityOpinions`, under the question heading, render `QuestionWeightInput mode="display"` when `questionWeights?.enabled` and `getWeight(id) !== 1`. The Contestant App's preview passes nothing. Test id `entity-opinion-weight`.

### 8. Intro step (D-08)

`IntroSteps.svelte` lists `dynamic.intro.list.*`; add `<li>{t('dynamic.intro.list.questionWeights')}</li>` after `opinions` when `getQuestionWeightOptions(ctx.appSettings.matching.questionWeights).length > 0`. It already renders only where `intro.showSteps` / `frontPage.showSteps` include it, so the gate is inherited.

### 9. Events (D-10)

`events.schema.ts` is the closed vocabulary; the relay rebuilds every event from it (`relay.ts` imports `parseBatch` and `isSensitiveEvent`), so "relay allowlist" = adding the two strict members. `events.fixtures.ts` is `Record<EventName, WireEvent>` (compile error without samples); `eventCatalogue.test.ts` requires a row per event in `apps/docs/.../configuration/analytics/+page.md`. Attributes: `{ questionId: IdSchema, weight: z.number().positive() }` and `{ questionId: IdSchema }`. Add both to `SENSITIVE_EVENTS` (A8) and update its doc comment.

### 10. Testing under the standing rule (2026-12-18)

No new canonical E2E. Plan 10 runs targeted existing projects (`perm-branding` with the throwaway pulls the perm anchor, which contains `voter-journey` and `contestant-journey`; plus `a11y-smoke`, `voter-journey-mobile`, `voter-results-redraw`, `cold-entry-dataroot`, `voter-alliance`), and one throwaway spec on the `perm-branding` dataset (2 Likert-5 questions, one category, candidates answer the median `3`; A11). With the voter at Q1=3, Q2=5 the candidate's score is 75 % unweighted, 67 % with Q2 at 2×, 83 % with Q2 at 0.5×, and its one category submatch equals the overall score. Baseline counts: `tests/e2e-runs/223-full` (1127 listed).

## Common Pitfalls

1. **Destructuring `voterCtx.questionWeights`' members or `voterCtx.autoAdvance`** — capture at init and never update. Read through the context.
2. **`bind:group` on the weight radios in a layout-persistent component** — the native check survives Q→Q reuse (the reason `QuestionChoices` sets `inputs[selected].checked` by hand). Use controlled `checked`.
3. **Double dispatch on Space/Enter** — today both the label and the input handle keyup. One handler.
4. **Partial-preserve blast radius** — a strict member failing inside `matching` drops `minimumAnswers` too unless caught (A1).
5. **Passing `questionWeights: {}` vs undefined** — both give weight 1, but keep the weights-off call identical to today's for the golden reasoning.
6. **Weight stored for a question in another election** — harmless: matching ignores ids not in `questions`.
7. **Forgetting `paraglide:compile` and `generate:translation-key-type`** after catalogue edits — typecheck fails on `t('questions.weights.*')`.

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest (matching, app-shared: node; frontend: jsdom, `mount`, `expectNoAxeViolations`), Playwright (targeted + throwaway only) |
| Quick run | `yarn workspace <ws> vitest run <path>` |
| Unit suite | `yarn test:unit` |

### Phase Requirements → Test Map

| Req | Behaviour | Type | Command |
|-----|-----------|------|---------|
| WEIGHT-04 | category subspace weighted | unit | `yarn workspace @openvaa/matching vitest run tests/space.test.ts tests/algorithms.test.ts` |
| WEIGHT-03 | golden all-default; matchState weights | unit | same + `yarn workspace @openvaa/frontend vitest run src/lib/contexts/voter` |
| WEIGHT-01/05 | setting schema, presets, auto-advance rule | unit | `yarn workspace @openvaa/app-shared vitest run src/settings/questionWeights.test.ts src/data/schemas/storedSettings.schema.test.ts` |
| WEIGHT-02 | separate store, validation on read, answers untouched | unit | `yarn workspace @openvaa/frontend vitest run src/lib/contexts/voter/questionWeightState.svelte.test.ts` |
| WEIGHT-07 | keyboard + radiogroup | mount + E2E throwaway | `yarn workspace @openvaa/frontend vitest run src/lib/components/questions` + plan 10 throwaway |
| WEIGHT-01/06 | control, label, tooltip, entity display | mount + axe | `yarn workspace @openvaa/frontend vitest run src/lib/components/questions src/lib/dynamic-components/entityDetails` |
| D-10 | events | unit | `yarn workspace @openvaa/frontend vitest run src/lib/analytics` |

### Sampling Rate
Per task: its vitest files. Per plan: workspace vitest + `svelte-check` for frontend plans. Phase: plan 10 gates, targeted runs, throwaway.

### Wave 0 Gaps
None: all frameworks exist; each new test file is created red-first by its task.

## Security Domain

| Threat | Mitigation |
|--------|------------|
| Tampered localStorage weight reaches `MatchingSpace` (NaN, negative, huge) | validated on read against the configured options; anything else dropped (fallback 1) |
| Stored settings inject a bad weight (0, negative, Infinity) | strict schema; a failing member parses as absent |
| Events leak answer values / names / scores | attributes are `questionId` and a configured weight only; strict members; both sensitive |
| Settings label XSS | `LocalizedString` rendered as text by Svelte, never `{@html}` |

## Assumptions Log

A1–A11 are recorded in 225-CONTEXT.md § Decisions after research.

## Sources

- Tree at d29043f55: files named above (read).
- research/ARCHITECTURE.md § 5, research/FEATURES.md § L1, L5, L23.
- daisyUI 5.8.2 `components/tooltip.css` (node_modules).
