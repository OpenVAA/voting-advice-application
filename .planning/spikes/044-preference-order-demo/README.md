---
spike: 044
name: preference-order-demo
type: standard
validates: "Given the 041a input with 042b drag on OrderedSelection, when a user ranks by mixing tap, keyboard and drag, then the pool hides when empty, items never return, and a read-only display renders the same Array<Id> for InfoAnswer and for a voter-vs-entity comparison"
verdict: VALIDATED
related: [041, 042, 043]
tags: [svelte5, preference-order, info-answer, display, mobile, axe]
---

# Spike 044: Preference order end to end

## How to Run
The demo's source is stashed in `source/` (it was `apps/frontend/src/routes/spike/preference-order/`, removed after Phase 211). To run it again, copy `source/` back to that route path. Since Phase 213 plan 02 the page renders the shared `RankingInput` from `#lib/components/ranking/`; the spike's own `RankingButtons`, `RankingPool`, `RankingGrab`, `spikeLog` and `sortable` are in git at `e92bfc452`.

`?v=044` on `/spike/preference-order`; `node .planning/spikes/044-preference-order-demo/probe.mjs` writes `probe-output.json` and `{desktop,mobile}-{1-empty,2-partial,3-complete}.png`.

## Results
- Tap two, Enter the rest: value `["health","climate","economy","education","security"]`, pool hidden, desktop and iPhone 13 identical.
- `RankingDisplay` renders `answer` as an `<ol>` (or `vaa-tag`s), lists unranked items as "Not ranked: …", and with `otherAnswer` badges each item with the other party's rank ("You: #3", "You: not ranked") — the `InfoAnswer` `TODO[preferenceOrder]` branch and the entity-opinions comparison in one component.
- axe wcag2a/aa/21aa: only `scrollable-region-focusable` on the demo page's debug log.
- Trail: the first screenshots showed pool items as bare bulleted text — both themes set daisyUI `--border: 0px`, so `btn-outline` has no outline. The build should use the project `Button` (or an explicit border), not `btn-outline`.

## Decisions the build needs (not answerable by a spike)
1. **Partial rankings:** is an answer valid before every item is ranked (the demo allows it; display handles it)? Or a `minRanked` like multi-choice `minSelections`?
2. **Opinion or info:** whether a ranking counts in matching — the todo leaves it open; this decides whether the opinion input (`OpinionQuestionInput`) needs it or only `QuestionInput`.
3. **Reset:** with no return to the pool, is a "Start over" button wanted?

## Follow-up round (operator feedback, 2026-12-09)
`node .planning/spikes/044-preference-order-demo/probe-dragfix.mjs` → `probe-dragfix-output.json`, `fix-{1-partial-rows,2-dragging,3-removed}.png`.
- **Freeze, root cause:** each handle kept its own press while `draggingId` was shared. A press that left its handle before the 6px threshold was never cleared, so a later drag crossing that handle hit `ghost` undefined (`Cannot read properties of undefined`) and stalled. Fix: one tracked press for the whole sortable, its move/up/cancel heard on `window`; Escape, window blur and a buttonless mouse move cancel; `selectstart`/`dragstart` are prevented while pressed. Probe: stale press + drag across it, a fling out of the box, Escape: no page error, no ghost left.
- **Cue:** `h-4` (4px, the Likert line), absolute in the 8px row gap, so no row moves (`rowsStill: true`); hidden at the dragged row's own two gaps (`visibleGap`). The old `h-1` is not on this spacing scale.
- **Rank numbers** sit on the box, outside the cards, and stay put while dragging (`numbersStill: true`).
- **Toggles** on the page: "Pool as rows" (pool items drawn as row cards aligned with the ranked cards, no arrows) and "Removable (partial ranking)" (✕ per ranked row; focus goes to the next row's ✕, else the heading).
- **Announcements:** "Moved Climate to rank 3 of 5.", "Added Climate at rank 1 of 5. 4 left to rank.", "Removed Economy from the ranking. 1 left to rank."

## Round 3 (2026-12-09): fitted rank column, icons, side-by-side comparison
`node .planning/spikes/044-preference-order-demo/probe-compare.mjs` → `probe-compare-output.json`, `r3-{desktop,mobile}.png`.
- Ranked list: no box padding or border, no period after the rank. The numbers sit in a `max-content` grid column (rows are `grid-cols-subgrid`); `RankNumber` overlays an invisible copy of the largest rank, so the ranked list, the pool rows and the comparison all give the column one width (measured equal, desktop and iPhone 13).
- `Icon` gained `moveUp` (arrow_upward_alt), `moveDown` (arrow_downward_alt) and `dragHandle` (drag_indicator), from Material Symbols Rounded, wrapped to the 24-unit box. `SelectMultiplePart` and `MultipleTextPart` now use `moveUp`/`moveDown` for their Move up / Move down buttons instead of the `collapse`/`expand` chevrons. Vite fixes the icon import map when `Icon.svelte` is first transformed: a running dev server needs `Icon.svelte` retransformed (or a restart) to see new SVG files.
- `RankingCompare`: a `<table>` (rank as row header, sides as column headers; screen readers get the grid for free). Entity left, voter right, headed with the Likert display labels (short name, `questions.answers.yourAnswer`) in the same classes. A rank where both chose the same item is one `colspan="2"` cell. Fixed layout splits the two sides evenly; cells top-aligned, cards full width and wrapping. Unranked items follow per side.
- axe: still only the debug log's `scrollable-region-focusable`. The drag probe still passes on the new markup.
