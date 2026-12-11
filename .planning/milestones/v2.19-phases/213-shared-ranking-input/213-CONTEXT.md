# Phase 213: Shared Ranking Input - Context

**Gathered:** 2026-12-09
**Status:** Ready for planning
**Source:** `.planning/workstreams/preference-order/v2.19-211-213-DISCUSSION-POINTS.md` §0 and §C. The operator was away and asked for autonomous work; every decision is that document's ★ RECOMMENDED option. Overruling one means editing both files and re-planning.

<domain>
## Phase Boundary

One accessible ranking input, built on an `OrderedSelection` class shared with the ordered multiple-choice input, answers a ranking question in both apps through `QuestionInput` (info) and `OpinionQuestionInput` (opinion; answer and display modes). Requirements INPUT-01..04. INPUT-05's route-level axe scan and VoiceOver walk are Phase 216's, but everything built here meets the axe gate and ships in all seven locales. `RankingDisplay`, `RankingCompare`, `InfoAnswer`'s ranking branch and deleting the spike route are Phase 215's. Depends on Phase 211.

</domain>

<decisions>
## Implementation Decisions

### Factual baseline
- **D-01:** The discussion document's §0 facts 4, 12 and 13 hold: Phase 211 leaves `preferenceOrder` mapped to `undefined` in `QuestionInput`'s `INPUT_TYPES` (this phase replaces it); `RankNumber` is used by the input and moves in this phase; the spike sets no focus after a drop and falls back to a heading, both against INPUT-02.

### Shared selection (C1)
- **D-02:** `OrderedSelection` moves to `apps/frontend/src/lib/utils/orderedSelection.svelte.ts` with its test, and gains a `max` option (`add` refuses beyond it) and `clear()`. Only `createPointerSortable` is kept (the native variant and the spike log are dropped), in `apps/frontend/src/lib/components/ranking/sortable.svelte.ts`, beside the markup it reads.

### Component shape (C2, C3)
- **D-03:** A standalone `RankingInput` in a new `apps/frontend/src/lib/components/ranking/` directory (barrel, `@component` docstring, co-located `.type.ts`), with `RankNumber` beside it. `OpinionQuestionInput`'s ranking branch renders `RankingInput` directly. A new `Input` kind, `type: 'ranking'`, renders it inside `Input`'s label/info/error/required/lock chrome, and `QuestionInput` maps `preferenceOrder` to it.
- **D-04:** Props: `id`, `label`, `options: Array<AnyChoice>`, `min?`, `max?`, bindable `value: Array<Id>`, `onChange(ids)` called on every action (partial counts and `[]` included), `disabled`, `locked` (ranked rows without controls and no pool), `describedBy`. The `Input` kind maps `minItems`/`maxItems` to `min`/`max`. The caller owns validity.

### Look and rules (C4, C5, C7, C11)
- **D-05:** Pool items are rows: each a native `<button>` card in the ranked rows' grid, with an empty `RankNumber` cell, the `dragHandle` icon, and the ranked cards' background and radius (not `btn-outline`). The roadmap note "pool items use the project `Button`" is read as "not `btn-outline`". Ranked list per spike 044 rounds 2–3: no box border or padding; rank numbers without a period in a fitted `max-content` column; `moveUp`/`moveDown`/`close` icons through `Button variant="icon"` with `text` as name and title.
- **D-06:** Controls follow the effective bounds from Phase 211's class: when a complete ranking is required (effective min = n), rows have Move up / Move down and a "Start over" button shows while anything is ranked and the input is not locked; otherwise each row also has Remove and there is no Start over.
- **D-07:** Once the effective max is reached, the pool's buttons are hidden and one sentence names the cap and the remedy ("remove one to rank another"). After the add that fills the ranking, focus goes to the new row's Move up button, else its Remove.
- **D-08:** One sentence under the input, set as its description, states the count ("Rank all 5." / "Rank your top 3." / "Rank at least 2." / "Rank 2 to 4."), drawn in the warning colour under `warnUnmetConstraint` like multiple-choice.

### Actions, focus, announcements (C6, C8, C12)
- **D-09:** Start over clears at once (`onChange([])`), focuses the first pool item and announces "Ranking cleared. N left to rank."
- **D-10:** Announcements go through `createLiveAnnouncer` in an always-rendered assertive region. M = the ranks asked for (n for a complete ranking, else the effective max); K = M − ranked. Templates: "Added X at rank N of M. K left to rank." (at K = 0 ending "Ranking complete."), "Moved X to rank N of M.", "Removed X from the ranking. K left to rank.". New strings live under `components.ranking.*` (a plural for "left") in all seven locales (`da, en, et, fi, fr, lb, sv`), real translations; the move buttons reuse `components.input.moveOptionUp/Down`, with names carrying "rank N of M" and the input's label. Focus never falls to `<body>` and never to a heading.
- **D-11:** Drag keeps spike 044's rules: a 4 px cue absolute in the 8 px gap, hidden at the dragged row's own two gaps; a release there or more than 24 px outside the list, Escape, window blur, or a move with no button held changes nothing and announces nothing; one tracked press per sortable, heard on `window`. After a drop that changes the order, focus goes to the dropped row's Move up (Move down when Move up is disabled, else Remove). On touch only a ranked row's handle drags; a tap on a pool item adds it; a swipe on the pool scrolls.

### Opinion input integration (C9, C10)
- **D-12:** `OpinionQuestionInput`'s ranking branch keeps the in-progress ranking in a local `$state`, seeded untracked per `question.id` from `question.ensureValue(answer?.value)`; on each change it sets `valid` synchronously from the class's `isAnswered` before calling `onChange`; the `valid` effect is extended to cover rankings. The voter layout is not edited.
- **D-13:** In display mode the branch shows `answer` through `RankingInput`'s locked rendering (ranked rows with numbers, then the unranked choices). It does not draw `otherAnswer`; Phase 215 renders the comparison from a branch in `EntityOpinions` placed before `OpinionQuestionInput`.

### Tests (C13)
- **D-14:** jsdom component tests for every button and keyboard path, the announcements, focus targets, the Remove/Start over rules, locked and display renderings, both dispatches and `valid`; unit tests for `OrderedSelection` (incl. `max`, `clear`) and for the sortable with stubbed rects and synthetic `PointerEvent`s (threshold, swallowed click, Escape/blur cancel, stale press, touch on the pool, `visibleGap`); plus a recorded re-run of spike probes 041, 042 (with its swipe probe) and 044's `probe-dragfix.mjs` against the spike route re-pointed at the `lib` component. The existing `Input` select-multiple, reorder and keyboard tests pass unedited.

### Plan split (C14)
- **D-15:** Three plans. 213-01: `OrderedSelection` into `lib` with `max`/`clear`, select-multiple rebuilt on it (`.planning/spikes/043-ordered-selection-behaviour/input-rebuild.patch`, re-pointed), the spike route imports from `lib`; targeted runs of `perm-candidate-editing` and `contestant-journey` (INPUT-04). 213-02: `components/ranking/` (input, pool, `RankNumber`, sortable), its strings, its tests, and the probe re-run (INPUT-01..03). 213-03: the `Input` `ranking` kind, the `QuestionInput` entry, the `OpinionQuestionInput` branch (answer, display, `valid`), targeted runs of every project rendering them, and the phase's closing full run, scheduled not to overlap Phase 212's on the shared stack.

### Clarifications from research (2026-12-09)
- **D-16:** `RankingInput` also takes `warnUnmetConstraint?: boolean` (D-08's warning colour); `OpinionQuestionInput` and the `Input` kind pass it through.
- **D-17:** `locked` hides the pool's controls, not its content: in locked and display rendering, the unranked choices are listed as a static, non-interactive list after the ranked rows (D-13).
- **D-18:** Effective bounds come from Phase 211's exported pure `getEffectiveRankingBounds(choiceCount, min?, max?)` from `@openvaa/data` (211-CONTEXT D-04), never re-implemented here. The opinion branch computes `valid` with the class's `isAnswered` called on an answer object (`{ value }`), not a bare value. In `QuestionInput`, the ranking branch comes before the `isChoiceQuestion` branch.
- **D-19:** 213-02 trims the superseded spike variants (041b grab mode, 042a native drag, `RankingGrab`, `RankingButtons`, `RankingPool`, the native sortable, `spikeLog`) and keeps `RankingCompare` and `RankingDisplay` for Phase 215, re-pointing `RankingCompare`'s `RankNumber` import to `lib`. The spike page keeps one variant that renders the `lib` `RankingInput`. The spike probes are copied into the phase directory with the edits they need (no `__spikeLog`, no removed variants, screenshots into the phase directory); the component keeps the test ids `ranking-list`, `ranking-pool`, `drop-cue`, `ranking-status` and the sortable's `data-*` hooks so the copies work.
- **D-20:** `Input.focusReturn.svelte.test.ts` and `Input.described` gain a `ranking` example (they enumerate every kind); INPUT-04's "unedited" rule applies to `Input.reorder`, `Input.selectMultiple` and `Input.selectMultipleKeyboard` only. Targeted runs for 213-03: `voter-journey`, `contestant-journey`, `perm-candidate-editing`, `a11y-smoke`, `contestant-a11y-scan`; the closing full run covers the rest.

### Claude's Discretion
- Internal sub-component split of `RankingInput` (e.g. a pool sub-component), test file names, and exact key names under `components.ranking.*`.

</decisions>

<specifics>
## Specific Ideas

- Spike 044 rounds 2–3 screenshots and probes: `.planning/spikes/044-preference-order-demo/` (`fix-*.png`, `r3-*.png`, `probe-dragfix.mjs`, `probe-compare*.mjs`).
- The operator's round-2/3 asks, all binding: pool rows look like ranked rows without arrows; numbers outside the cards on the box background, static while dragging; 4 px cue taking no vertical space and hidden where the order would not change; "Moved to rank 2 of 5"-style announcements; remove buttons for partial rankings; no box padding/border; no period after numbers; fitted rank column; `Icon` names `moveUp`/`moveDown`/`dragHandle`.

</specifics>

<canonical_refs>
## Canonical References

- `.planning/spikes/041-ranking-keyboard-aria/README.md`, `042-ranking-pointer-drag/README.md`, `043-ordered-selection-behaviour/README.md`, `044-preference-order-demo/README.md` — the settled UI and its evidence
- `apps/frontend/src/routes/spike/preference-order/` — spike code to move (RankingButtons, RankingPool, sortable, orderedSelection + test, RankNumber)
- `.planning/workstreams/preference-order/REQUIREMENTS.md` — INPUT-01..05
- `.planning/workstreams/preference-order/ROADMAP.md` § Phase 213 and § Standing rules
- `.planning/workstreams/preference-order/v2.19-211-213-DISCUSSION-POINTS.md` — §0 and §C
- `.planning/workstreams/preference-order/phases/211-ranking-answers-in-the-data-model-and-matching/211-CONTEXT.md` — D-04 (effective bounds getters), D-07 (the placeholder this phase replaces)
- `.claude/skills/components/` — runes-era API, `concatClass`, axe gate, context reactivity
- `CLAUDE.md` — Svelte 5 context destructuring rule, comment hygiene, E2E rule

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `apps/frontend/src/lib/components/input/liveAnnouncer.svelte.ts` (`createLiveAnnouncer`, `ANNOUNCEMENT_DELAY_MS`)
- `Button` (`variant="icon"`), `Icon` (`moveUp`, `moveDown`, `dragHandle`, `close`)
- `input/parts/SelectMultiplePart.svelte` — the production move-button naming pattern

### Established Patterns
- `Input`'s kinds are a typed union (`input/Input.type.ts`); `parts/` are not exported
- `OpinionQuestionInput` dispatches by type guard; unknown types render `error.unsupportedQuestion`; its multi-choice branch keeps local selection per `question.id`
- jsdom has `PointerEvent` but no layout: drag geometry needs stubbed rects

### Integration Points
- `input/Input.svelte` + `Input.type.ts` (new `ranking` kind), `input/QuestionInput.svelte` (`INPUT_TYPES`)
- `questions/OpinionQuestionInput.svelte` (ranking branch, `valid`)
- E2E projects driving the ordered select-multiple: `perm-candidate-editing` (`ordered-choices.spec.ts`), `contestant-journey`

</code_context>

<deferred>
## Deferred Ideas

- `RankingDisplay`, `RankingCompare`, the `EntityOpinions` comparison branch, `InfoAnswer`'s ranking branch, deleting the spike route → Phase 215
- Route-level axe scan and VoiceOver walk → Phase 216 (INPUT-05)
- Grab mode / Alt+↑/↓, long-press drag from the pool, auto-scroll while dragging → Future / out of scope
- Reusing `OrderedSelection` in `MultipleTextPart` → optional, not required

</deferred>

---

*Phase: 213-shared-ranking-input*
*Context gathered: 2026-12-09*
