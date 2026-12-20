# Phase 226: Live Top Results - Context

**Gathered:** 2026-12-20
**Status:** Ready for research (perf measurement first), then planning
**Source:** discussion with Kalle (2026-12-20, four questions); questions prepared from the code at 5b64437c4, research/ARCHITECTURE.md § 5 (Live results integration), research/PITFALLS.md Pitfall 7, research/FEATURES.md § L2

<domain>
## Phase Boundary

When a project enables it, the question flow shows the voter's top N matches, updating as they answer and weight questions (LIVE-01..04), without slowing the move to the next question and without breaking the results-navigation invariants. Out of scope: analytics events for the preview (Phase 228 decides under its privacy review; this phase sends none), A/B test conditions (Phase 228), an Admin App control for the setting (v2.21 owns the settings editor), and any change to what the results page shows.

</domain>

<decisions>
## Implementation Decisions

### D-01 Split `matchState` lazily (LIVE-02) — Kalle chose this over a separate lean cell
`matchState` is restructured into lazy per-election, per-entity-type cells, which both the results page and the preview read, so the preview pays only for the cell it reads (one election, one entity type). Whatever `voterCtx.matches` returns today must stay the same: same values, same ranking, same submatches and parent imputation for the results page. Unit tests pin equality with the current whole-tree output. The recompute must not delay the move to the next question. Research measures the current cost, and the cost after the split, on the largest E2E dataset before the design is fixed (roadmap research flag). Deferring the preview's read until after navigation settles is allowed on top of the split if the measurement calls for it.

### D-02 Setting shape: generic chip contents and own threshold — Kalle: "C, but make it generic in form; score is the only prop now (it could list name etc. in the future)"
`questions.resultsPreview?: { enabled: boolean; entityType: 'candidate' | 'organization'; numResults: number; minAnswers?: number; contents: Array<'score'>; initiallyOpen: boolean }` (names are the planner's to settle). The defaults are `enabled: false` and `contents: ['score']`.
- `contents` is a list of optional chip parts, like `results.cardContents`. Today the only member is `'score'`. An empty list shows rank, avatar and name only, with no percentages (the operator's anti-anchoring option). New parts (for example a party tag) can be added later without a schema break.
- `minAnswers` is the preview's own threshold and defaults to `matching.minimumAnswers`. The effective threshold is `max(minAnswers, matching.minimumAnswers)`, because there are no matches before results are available.
- The strict `StoredSettingsSchema` gets an entry plus rejection tests. A bad stored value parses as absent, which turns the preview off (225 A1 precedent).
- Publishers' docs state the neutrality trade-off (anchoring, steering) next to the setting.

### D-03 Chip opens an unrouted drawer (LIVE-03)
A chip opens the entity in the voter app's `DrawerHost` through `openEntityDrawer` with local state on the questions layout. The URL does not change, the `(located)` load is not touched, and the open drawer is a modal, so the name-strip class already covers any view transition. The drawer closes with Escape, the close button or the backdrop, not with browser Back. It closes before a question-to-question navigation.

### D-04 Placement, disclosure and open-state setting — Kalle: "A + C, but make closed/open by default a setting, interacting with min answers"
The preview sits in `questions/+layout.svelte` above the question hero, as a disclosure (a button with `aria-expanded` and a labelled region, "Your top matches so far"). It is not an `aria-live` region, so re-ranking is never announced. Each chip's accessible name gives its rank and name, and the score when `contents` shows it. The strip has its own `view-transition-name` (one name for the strip, none per chip). The chips use a keyed `{#each}` with `animate:flip`, whose duration is 0 under `prefers-reduced-motion`. `initiallyOpen` decides the behaviour:
- **`initiallyOpen: true`**: the disclosure starts collapsed and opens by itself once the threshold is reached.
- **`initiallyOpen: false`**: it starts collapsed and never opens by itself.
- In both modes, a voter who opens it before the threshold sees "Answer {n} more questions to preview your results" (plural forms, every catalogue) in place of the chips.

### Testing
Standing rule 2026-12-18: no full suite until Phase 229. New feature tests are throwaway E2E tests run through an uncommitted config widening, then parked under `phases/226-live-top-results/throwaway/`. The phase closes on targeted existing projects, which must include the invariant guards (`voter-results-redraw`, `cold-entry-dataroot`) and `a11y-smoke`. Unit tests as usual, including the `matchState` equality test and the setting's rejection tests. The LIVE-02 measurement is recorded in the phase's verification.

### Claude's Discretion
Component and file names (`ResultsPreview` under `lib/dynamic-components/`), the chip component and whether it reuses `Avatar`/`MatchScore`, setting member names, translation keys, the seeded fixture for the throwaway tests, and the large dataset used for the measurement (if no E2E template is large enough, a seeded scale template from dev-seed).

### Assumptions for Kalle to confirm or overrule (defaults taken unless he says otherwise)
- **A1** `initiallyOpen` defaults to `true` (auto-open at the threshold), the first behaviour Kalle listed.
- **A2** The voter's own open or closed choice is remembered for the session (sessionStorage). Once a voter has collapsed an auto-opened strip, it does not open by itself again.
- **A3** Election: `voterCtx.currentResultsElection`, else the first selected election. With several elections, only that one is shown. There is no election switcher in the strip.
- **A4** `numResults` defaults to 3 and is capped at 10, and `entityType` defaults to `'candidate'`.
- **A5** The preview reads matches through the context only. It never destructures `matches`/`selectedElections` and never aliases `dataRoot` (CLAUDE.md § Context Destructuring Rule).

</decisions>
