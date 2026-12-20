# Phase 225: Question Weights - Context

**Gathered:** 2026-12-20
**Status:** Ready for planning
**Source:** discussion with Kalle in the project thread (2026-12-20); questions prepared from the code at 2159e6a39 and research/ARCHITECTURE.md § 5, research/FEATURES.md § L1

<domain>
## Phase Boundary

When a project enables weights, a voter can say how much each opinion question matters to them, and their overall and category match scores reflect it (WEIGHT-01..07, L1, L23, #827), without touching answers saved before. Out of scope: a review step after the questions (Wahl-O-Mat style), live top results (Phase 226), an Admin App control for the weights setting (v2.21 owns the settings editor), and events other than setting and unsetting a weight.

</domain>

<decisions>
## Implementation Decisions

### D-01 Category scores always weighted (WEIGHT-04, #827) — Kalle: "the weights should automatically apply to the categories as well"
`@openvaa/matching` applies `questionWeights` to category submatches unconditionally: `createSubspace` multiplies the subset's 0/1 mask by the base weights, and `MatchingAlgorithm.match` passes `options.questionWeights` through. No opt-in option. Update the doc comments in `matchingAlgorithm.type.ts` that say weights do not apply to subgroups. Unit tests: a weight scales its dimension in both global and category distances; all-default weights give exactly the unweighted result (golden, WEIGHT-03); category and overall scores agree for a one-category question set.

### D-02 Control on each question page
A weight control sits above the answer options on each opinion question page while weights are on. No post-questions review step in this phase.

### D-03 Weights and labels fully customisable (WEIGHT-01 widened) — Kalle's override
Weights and their labels are configurable, with presets as smart defaults. A label defaults to `{w}×`, the weight formatted with the locale's number formatting (`Intl.NumberFormat`, so `0,5×` in Finnish). The control shows an explanation tooltip that names the actual numeric weight, rounded to at most 3 significant figures (so screen readers read a short number); the tooltip text is also the option's accessible description. WEIGHT-01's "0.5, 1 or 2" becomes "the options the project configures (preset 0.5 / 1 / 2)".

### D-04 Weight independent of the answer
A weight can be set before or after answering. A weight never counts as an answer and does not help reach `matching.minimumAnswers`. Deleting an answer clears its weight; starting over clears all weights.

### D-05 Setting shape — Kalle's override
`matching.questionWeights: 'none' | 'half-normal-double' | Array<{ weight: number; label?: LocalizedString }>`, default `'none'`. A custom list must contain exactly one option with weight 1, which is the default; every weight is positive and finite; at least 2 options. `'half-normal-double'` = weights 0.5, 1, 2 with default labels. Presets live in `@openvaa/app-shared` so the stored-settings schema can enumerate them. Planner may add one more preset (e.g. `'normal-double'`, Wahl-O-Mat style) if it costs nothing; record it. Stored-settings schema entry (strict) plus rejection tests (no weight-1 option, two weight-1 options, non-positive weight, one option). No Admin App control.

### D-06 Auto-advance setting (WEIGHT-05)
New `questions.autoAdvance?: boolean`. Unset means on when weights are off and off when weights are on; an explicit value wins.

### D-07 Entity page (WEIGHT-06)
The entity page shows the voter's weight on a question only when it is not the default (weight 1), using the same label and tooltip as the control.

### D-08 Intro step
With weights on, the intro steps list gains a step saying the voter can also say how important each question is. It shows only where the steps show (`intro.showSteps`, `frontPage.showSteps`).

### D-09 Keyboard and radiogroup (WEIGHT-07, L23)
The answer choices are a real radiogroup (`role="radiogroup"` with an accessible name). Arrow keys move and select, which saves the answer but never moves to the next question; Enter or Space confirms and, when auto-advance is on, advances. Same keyboard behaviour with weights off. Proven by an E2E (throwaway now, canonical at Phase 229). The weight control is also a radiogroup (fieldset/legend or `role="radiogroup"` named "Importance").

### D-10 Events for setting and unsetting a weight — Kalle: "add events for (un)setting the weight"
Two events, e.g. `answer_setWeight { questionId, weight }` and `answer_resetWeight { questionId }`, added to `events.schema.ts` and the relay allowlist. No entity names, no scores, no answer values. Phase 228's privacy review (ANLT-01) covers them; ANLT-01's weight part lands here.

### Storage (WEIGHT-02)
Weights are stored apart from answers in their own localStorage state (`VoterContext-questionWeights`), as numbers keyed by question id; only non-default weights are stored. On read, a value that is not one of the current options is dropped (falls back to 1), so a tampered or stale value never reaches `MatchingSpace`. Answers' stored shape is unchanged.

### Testing
Standing rule 2026-12-18: no full suite (that is Phase 229); new feature tests are throwaway, tightly scoped E2E tests on existing fixtures and join the canonical suite only at milestone close; phase completion uses a targeted spec or such a throwaway test. Unit tests as usual, including the matching golden test.

### Claude's Discretion
Component names and boundaries, the tooltip mechanism (the shared DaisyUI tooltip pattern, hover and focus), event names, translation keys, fixture shape, whether the weight control reuses the answer-choice component styles.

</decisions>

<canonical_refs>
## Canonical References

- `packages/matching/src/space/createSubspace.ts`, `space/matchingSpace.ts`, `algorithms/matchingAlgorithm.ts`, `algorithms/matchingAlgorithm.type.ts`, `distance/metric.ts`
- `apps/frontend/src/lib/contexts/voter/matchState.svelte.ts`, `voterContext.svelte.ts`, `answerState.svelte.ts`
- `apps/frontend/src/routes/(voters)/(located)/questions/+layout.svelte` (handleAnswer auto-advance)
- `apps/frontend/src/lib/components/questions/QuestionChoices.svelte` (keyboard handling)
- `packages/app-shared/src/settings/dynamicSettings.type.ts`, `dynamicSettings.ts`, `data/schemas/storedSettings.schema.ts`
- `apps/frontend/src/lib/analytics/events.schema.ts` and the relay allowlist
- research/ARCHITECTURE.md § 5, research/FEATURES.md § L1, L5, L23
- CLAUDE.md § Context Destructuring Rule; § Results Navigation Invariants

</canonical_refs>
