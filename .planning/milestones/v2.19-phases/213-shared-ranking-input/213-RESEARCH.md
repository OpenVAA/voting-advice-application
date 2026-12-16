# Phase 213: Shared Ranking Input - Research

**Researched:** 2026-12-09
**Domain:** Svelte 5 (runes, attachments) accessible ranking widget in the OpenVAA frontend; `Input`/`QuestionInput`/`OpinionQuestionInput` dispatch; Paraglide i18n in 7 locales; jsdom component tests; Playwright probes
**Confidence:** HIGH for the code facts (read or run this session); MEDIUM for the Phase 211 API this phase consumes (not yet on the tree)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Factual baseline
- **D-01:** The discussion document's §0 facts 4, 12 and 13 hold: Phase 211 leaves `preferenceOrder` mapped to `undefined` in `QuestionInput`'s `INPUT_TYPES` (this phase replaces it); `RankNumber` is used by the input and moves in this phase; the spike sets no focus after a drop and falls back to a heading, both against INPUT-02.

#### Shared selection (C1)
- **D-02:** `OrderedSelection` moves to `apps/frontend/src/lib/utils/orderedSelection.svelte.ts` with its test, and gains a `max` option (`add` refuses beyond it) and `clear()`. Only `createPointerSortable` is kept (the native variant and the spike log are dropped), in `apps/frontend/src/lib/components/ranking/sortable.svelte.ts`, beside the markup it reads.

#### Component shape (C2, C3)
- **D-03:** A standalone `RankingInput` in a new `apps/frontend/src/lib/components/ranking/` directory (barrel, `@component` docstring, co-located `.type.ts`), with `RankNumber` beside it. `OpinionQuestionInput`'s ranking branch renders `RankingInput` directly. A new `Input` kind, `type: 'ranking'`, renders it inside `Input`'s label/info/error/required/lock chrome, and `QuestionInput` maps `preferenceOrder` to it.
- **D-04:** Props: `id`, `label`, `options: Array<AnyChoice>`, `min?`, `max?`, bindable `value: Array<Id>`, `onChange(ids)` called on every action (partial counts and `[]` included), `disabled`, `locked` (ranked rows without controls and no pool), `describedBy`. The `Input` kind maps `minItems`/`maxItems` to `min`/`max`. The caller owns validity.

#### Look and rules (C4, C5, C7, C11)
- **D-05:** Pool items are rows: each a native `<button>` card in the ranked rows' grid, with an empty `RankNumber` cell, the `dragHandle` icon, and the ranked cards' background and radius (not `btn-outline`). The roadmap note "pool items use the project `Button`" is read as "not `btn-outline`". Ranked list per spike 044 rounds 2–3: no box border or padding; rank numbers without a period in a fitted `max-content` column; `moveUp`/`moveDown`/`close` icons through `Button variant="icon"` with `text` as name and title.
- **D-06:** Controls follow the effective bounds from Phase 211's class: when a complete ranking is required (effective min = n), rows have Move up / Move down and a "Start over" button shows while anything is ranked and the input is not locked; otherwise each row also has Remove and there is no Start over.
- **D-07:** Once the effective max is reached, the pool's buttons are hidden and one sentence names the cap and the remedy ("remove one to rank another"). After the add that fills the ranking, focus goes to the new row's Move up button, else its Remove.
- **D-08:** One sentence under the input, set as its description, states the count ("Rank all 5." / "Rank your top 3." / "Rank at least 2." / "Rank 2 to 4."), drawn in the warning colour under `warnUnmetConstraint` like multiple-choice.

#### Actions, focus, announcements (C6, C8, C12)
- **D-09:** Start over clears at once (`onChange([])`), focuses the first pool item and announces "Ranking cleared. N left to rank."
- **D-10:** Announcements go through `createLiveAnnouncer` in an always-rendered assertive region. M = the ranks asked for (n for a complete ranking, else the effective max); K = M − ranked. Templates: "Added X at rank N of M. K left to rank." (at K = 0 ending "Ranking complete."), "Moved X to rank N of M.", "Removed X from the ranking. K left to rank.". New strings live under `components.ranking.*` (a plural for "left") in all seven locales (`da, en, et, fi, fr, lb, sv`), real translations; the move buttons reuse `components.input.moveOptionUp/Down`, with names carrying "rank N of M" and the input's label. Focus never falls to `<body>` and never to a heading.
- **D-11:** Drag keeps spike 044's rules: a 4 px cue absolute in the 8 px gap, hidden at the dragged row's own two gaps; a release there or more than 24 px outside the list, Escape, window blur, or a move with no button held changes nothing and announces nothing; one tracked press per sortable, heard on `window`. After a drop that changes the order, focus goes to the dropped row's Move up (Move down when Move up is disabled, else Remove). On touch only a ranked row's handle drags; a tap on a pool item adds it; a swipe on the pool scrolls.

#### Opinion input integration (C9, C10)
- **D-12:** `OpinionQuestionInput`'s ranking branch keeps the in-progress ranking in a local `$state`, seeded untracked per `question.id` from `question.ensureValue(answer?.value)`; on each change it sets `valid` synchronously from the class's `isAnswered` before calling `onChange`; the `valid` effect is extended to cover rankings. The voter layout is not edited.
- **D-13:** In display mode the branch shows `answer` through `RankingInput`'s locked rendering (ranked rows with numbers, then the unranked choices). It does not draw `otherAnswer`; Phase 215 renders the comparison from a branch in `EntityOpinions` placed before `OpinionQuestionInput`.

#### Tests (C13)
- **D-14:** jsdom component tests for every button and keyboard path, the announcements, focus targets, the Remove/Start over rules, locked and display renderings, both dispatches and `valid`; unit tests for `OrderedSelection` (incl. `max`, `clear`) and for the sortable with stubbed rects and synthetic `PointerEvent`s (threshold, swallowed click, Escape/blur cancel, stale press, touch on the pool, `visibleGap`); plus a recorded re-run of spike probes 041, 042 (with its swipe probe) and 044's `probe-dragfix.mjs` against the spike route re-pointed at the `lib` component. The existing `Input` select-multiple, reorder and keyboard tests pass unedited.

#### Plan split (C14)
- **D-15:** Three plans. 213-01: `OrderedSelection` into `lib` with `max`/`clear`, select-multiple rebuilt on it (`.planning/spikes/043-ordered-selection-behaviour/input-rebuild.patch`, re-pointed), the spike route imports from `lib`; targeted runs of `perm-candidate-editing` and `contestant-journey` (INPUT-04). 213-02: `components/ranking/` (input, pool, `RankNumber`, sortable), its strings, its tests, and the probe re-run (INPUT-01..03). 213-03: the `Input` `ranking` kind, the `QuestionInput` entry, the `OpinionQuestionInput` branch (answer, display, `valid`), targeted runs of every project rendering them, and the phase's closing full run, scheduled not to overlap Phase 212's on the shared stack.

### Claude's Discretion
- Internal sub-component split of `RankingInput` (e.g. a pool sub-component), test file names, and exact key names under `components.ranking.*`.

### Deferred Ideas (OUT OF SCOPE)
- `RankingDisplay`, `RankingCompare`, the `EntityOpinions` comparison branch, `InfoAnswer`'s ranking branch, deleting the spike route → Phase 215
- Route-level axe scan and VoiceOver walk → Phase 216 (INPUT-05)
- Grab mode / Alt+↑/↓, long-press drag from the pool, auto-scroll while dragging → Future / out of scope
- Reusing `OrderedSelection` in `MultipleTextPart` → optional, not required
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| INPUT-01 | A shared ranking input lets a user rank choices by tapping or pressing Enter on a pool item, reorder with per-row Move up / Move down buttons, and drag rows and pool items with mouse, pen or touch; drag is never the only way | Spike code to promote (§ Architecture Patterns 1–3); `{@attach}` verified on native elements and through `Button` (§ Pattern 4); sortable unit-test harness in jsdom (§ Code Examples 3); probe re-run plan (§ Probe re-run) |
| INPUT-02 | Every action is announced ("Added X at rank N of M. K left to rank.", "Moved X to rank N of M.", "Removed X from the ranking.") and focus never falls to the page body | `createLiveAnnouncer` contract (§ Standard Stack); focus-target table incl. the two gaps CONTEXT leaves open (§ Pattern 5); i18n plural syntax and gates (§ Pattern 6) |
| INPUT-03 | Where the question allows a partial ranking, each ranked row has a remove button; where it requires a complete one, a "Start over" button clears the ranking | `OrderedSelection` `removable`/`max`/`clear()` (§ Pattern 1); bounds-rule duplication risk (§ Conflicts, C3) |
| INPUT-04 | The ordered multiple-choice input and the ranking input share one `OrderedSelection` class; the existing ordered multiple-choice behaviour and its tests are unchanged | Spike 043 patch verified to apply cleanly and keep 364/364 green this session (§ Pattern 1); exact E2E project counts (§ Validation Architecture) |
</phase_requirements>

## Summary

Phase 213 promotes the spike-041–044 code in `apps/frontend/src/routes/spike/preference-order/` into production: `OrderedSelection` into `lib/utils`, `createPointerSortable` + `RankNumber` + a new `RankingInput` into `lib/components/ranking/`, then wires the input into `Input` (new `type: 'ranking'` kind), `QuestionInput` (`INPUT_TYPES`) and `OpinionQuestionInput` (a new type-guard branch). No new npm package is needed: Svelte 5.57.1 already supports `{@attach}`, jsdom 30.1.1 has `PointerEvent`, and axe-core 4.13.0 / Playwright 1.63.0 are installed for the probes.

The riskiest work is not the drag code (already proven by spikes) but the gaps between the spike and the locked decisions: the spike's focus fallbacks go to a heading (forbidden by D-10), the spike announces with `M = n` and `K = pool size` (replaced by D-10's arithmetic), the spike has no `max`/cap/Start over/count sentence, its strings are hard-coded English, and its probes depend on spike-only DOM (`h3`, `window.__spikeLog`, `?v=042a`, toggles). Two CONTEXT decisions also need small reconciliations against each other and the code (a `warnUnmetConstraint` pass-through missing from D-04's prop list; D-04's "locked = no pool" versus D-13's "then the unranked choices"), and the `Input.focusReturn` test's exhaustive `Record<InputType, …>` must gain a `ranking` entry or `yarn lint:check` (which runs `svelte-check`) fails.

Phase 211 has not executed yet (only its CONTEXT exists), so the names of `PreferenceOrderQuestion`, its guard and its effective-bounds getters are known only by role. 213 depends on 211; executors must read the shipped class before writing 213-03.

**Primary recommendation:** Apply spike 043's patch re-pointed to `#lib/utils/orderedSelection.svelte.ts` (verified green), then build `RankingInput` from `RankingButtons` + `RankingPool` with every hard-coded string, every heading fallback and the spike arithmetic replaced per D-06..D-11, keep the sortable's DOM hooks (`data-ranked-item`, `data-item-id`, `data-drag-source`, `data-pool-item`) so the probes can be re-pointed with minimal edits, and copy the probes into this phase's directory rather than editing the spike's recorded evidence.

## Project Constraints (from CLAUDE.md)

- **E2E hard rule:** a failing or "did not run" E2E test is a cardinal failure; no flaky exemptions; a void run (exit 8, `VOID-host-suspend.txt`) is no evidence. Within a phase: per-plan targeted one-project runs (`tests/scripts/e2e-run.sh --run-dir … --no-db-reset --project <p>`, one run per project), each new/rewritten test red then green, one targeted green run after the plan's last code commit covering every project whose route/helper the change serves; the phase's final plan makes one full-suite run judged against the last full run with summed deltas.
- **Svelte 5 context destructuring rule:** never destructure a reactive accessor; never alias `dataRoot`. `t` from `getComponentContext()` is a stable reference and safe to destructure (as `Input.svelte:170` and `OpinionQuestionInput.svelte:104` do).
- **Comment hygiene** under `apps/`, `tests/`: no historical narrative, no planning references beyond bare `see phase N`/`see spike N`, nothing addressed to the reviewer, concise. The spike code's comments ("Spike 041a: …", "042b: pointer events …") must be rewritten. Gated by `yarn assert:comment-hygiene` (inside `yarn lint:check`).
- **Svelte warning-accepted format:** `// svelte-warning: accepted — <rationale>` immediately above the line (the spike's `RankingButtons.svelte:57` uses it for a spike reason that will not hold in production).
- **TypeScript strictly**, no `any`; **WCAG 2.1 AA**; **all user-facing strings localized** in all seven locales.
- **Path aliases with extensions:** `#lib/utils/orderedSelection.svelte.ts`, `#lib/components/ranking/index.ts`.
- **Component conventions (`components` skill):** runes only, props from a co-located `.type.ts` extending host attributes, `concatClass` for `class`, `index.ts` barrel, `@component` docstring (load-bearing for the docs generator), `Button variant="icon"` takes name and title from `text`.
- **Code review checklist:** no repeated code, document every new entity, no assertions on exact counts that grow, docs updated (`yarn workspace @openvaa/docs generate:docs`, then format the generated pages: the 206-13 run found unformatted generated pages red under `yarn format:check`).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Selection/order state (`OrderedSelection`) | Browser / Client (UI state in `lib/utils`) | — | Spike 043: UI state, not `@openvaa/data` |
| Ranking widget, pool, drag (`RankingInput`, sortable) | Browser / Client (base component) | Frontend Server (SSR renders static markup; attachments run client-only) | Base component: no data-model or context reads beyond the component context |
| Effective bounds, answer validity (`isAnswered`) | Shared package `@openvaa/data` (Phase 211) | Browser (callers pass bounds in) | D-04: caller owns validity; 211 D-04 owns the bounds rule |
| Dispatch by question type | Browser (`QuestionInput`, `OpinionQuestionInput`) | — | Existing type-guard dispatch |
| Persistence of the answer | Not in this phase (214/215) | — | Voter layout untouched (D-12); contestant saving is 214 |

## Standard Stack

No package is added. Everything is in the tree.

### Core
| Library | Version (verified this session) | Purpose | Why Standard |
|---------|---------|---------|--------------|
| svelte | 5.57.1 [VERIFIED: node_modules/svelte/package.json] | Runes, `{@attach}` attachments (≥5.29), `$props.id()` | Project framework |
| vitest | 5.1.1 [VERIFIED: vitest run banner "RUN v5.1.1"] | Unit and jsdom component tests | Project test runner (`apps/frontend/vitest.config.ts`, `environment: 'jsdom'`) |
| jsdom | 30.1.1 [VERIFIED: node_modules/jsdom/package.json] | DOM for component tests | Has `PointerEvent` (pointerId/pointerType/buttons honoured), `CSS.escape`; **no** `setPointerCapture`, all rects zero [VERIFIED: probe test this session] |
| `createLiveAnnouncer` | in-repo, `apps/frontend/src/lib/components/input/liveAnnouncer.svelte.ts` | Assertive region message with `ANNOUNCEMENT_DELAY_MS` | Already used by `SelectMultiplePart` |
| `Button`, `Icon` | in-repo | Icon buttons; `moveUp`, `moveDown`, `dragHandle`, `close` | `icons.ts:32,37,53,54` |

Verbatim [VERIFIED: apps/frontend/src/lib/components/input/liveAnnouncer.svelte.ts:4]: `export const ANNOUNCEMENT_DELAY_MS = 1000;`
Verbatim [VERIFIED: apps/frontend/src/lib/components/icon/icons.ts:32,37,53,54]: `close: ['material', 'close'],` · `dragHandle: ['material', 'drag_indicator'],` · `moveDown: ['material', 'arrow_downward_alt'],` · `moveUp: ['material', 'arrow_upward_alt'],`

### Supporting (probes only, already installed)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| playwright | 1.63.0 [VERIFIED: node_modules/playwright/package.json] | Spike probes (mouse, CDP touch, swipe) | The D-14 probe re-run |
| axe-core | 4.13.0 [VERIFIED: node_modules/axe-core/package.json] | Probe 041's axe pass on the component | The only axe evidence for the input before Phase 216 |

### Alternatives Considered
Settled by spikes 041/042 and locked: `svelte-dnd-action`/SortableJS rejected (keyed FLIP moves focused nodes; library owns the DOM), native HTML5 DnD rejected (no touch), grab mode deferred.

**Installation:** none.

## Package Legitimacy Audit

This phase installs no external package. Not applicable.

**Packages removed due to [SLOP] verdict:** none. **Packages flagged [SUS]:** none.

## Architecture Patterns

### System Architecture Diagram

```
 user: tap/click/Enter on pool row ─┐   Move up/down / Remove / Start over buttons ─┐   pointer press on handle/pool row ─┐
                                    v                                               v                                      v
                           RankingInput handlers ─────────────────────────> OrderedSelection  <──── createPointerSortable (window listeners,
                           (focus target after tick,                         .add/.move/.moveBy/     threshold 6px, ghost, gap, drop → add(id,gap)/move)
                            announcer.announce(t(...)))                      .remove/.clear  (max,          │ done(id, rank, from) callback
                                    ^                                        removable, ordered)            v
                                    │                                               │ onChange(ids)   RankingInput: focus dropped row's control,
                                    │                                               v                 announce "Added…/Moved…"
                                    │                                  bindable value + onChange(ids)
                                    │                                               │
          ┌─────────────────────────┴───────────────┐                              v
   Input type='ranking' (label/info/error/        OpinionQuestionInput ranking branch:
   required/lock chrome; describedBy)             local $state seeded per question.id from question.ensureValue(answer?.value);
          │ onChange(value)                        valid = question.isAnswered({ value: ids }) SYNC, then onChange({ value, question })
          v                                                      │
   QuestionInput: INPUT_TYPES[preferenceOrder]='ranking',        v
   minItems/maxItems = class effective bounds         voter layout handleAnswer (unchanged): [] → delete; !valid → delete-if-present; else setAnswer
          v                                           contestant question pages (214's saving)
   contestant profile (214's saving)
```

### Recommended Project Structure
```
apps/frontend/src/lib/utils/
├── orderedSelection.svelte.ts          # moved from spike, + max option, + clear(), (+ optional `full` getter)
└── orderedSelection.svelte.test.ts     # spike's 7 tests + max/clear
apps/frontend/src/lib/components/ranking/
├── index.ts                            # barrel: RankingInput, RankNumber, their types
├── RankingInput.svelte / RankingInput.type.ts
├── RankingPool.svelte / RankingPool.type.ts   # discretion: internal sub-component (keep or inline)
├── RankNumber.svelte / RankNumber.type.ts
├── sortable.svelte.ts                  # createPointerSortable + visibleGap only
├── sortable.svelte.test.ts             # stubbed rects + synthetic PointerEvents
└── RankingInput.svelte.test.ts         # button/keyboard/focus/announce/locked paths
apps/frontend/src/lib/components/input/
├── Input.svelte, Input.type.ts         # new 'ranking' kind
├── Input.ranking.svelte.test.ts        # the kind inside the chrome
└── QuestionInput.svelte                # INPUT_TYPES + ranking props branch
apps/frontend/src/lib/components/questions/
├── OpinionQuestionInput.svelte         # ranking branch, valid, display
└── OpinionQuestionInput.svelte.test.ts # new (none exists today)
apps/frontend/messages/<da|en|et|fi|fr|lb|sv>/components.json   # components.ranking.*
```

### Pattern 1: `OrderedSelection` — controlled, getters, the spike 043 patch
**What:** The class holds no state; `items`, `value`, `options` are getters, changes go out through `onChange`. `selected`/`pool` are `$derived` class fields.
**Verified this session:** `git apply --check .planning/spikes/043-ordered-selection-behaviour/input-rebuild.patch` exits 0 against HEAD `4fb9844d1`; applied, `npx vitest run src/lib/components/input src/lib/components/questions src/routes/spike` → **364 passed (364)**, the same count as without it; reverted. [VERIFIED: run this session]
**Re-pointing needed:** one line — the patch's import
`import { OrderedSelection } from '../../../routes/spike/preference-order/orderedSelection.svelte';`
becomes `import { OrderedSelection } from '#lib/utils/orderedSelection.svelte.ts';` (alias style as in `#lib/utils/wallClock.svelte.ts`, `#lib/components/input/liveAnnouncer.svelte.ts`). Import order must satisfy the lint sort (the patch puts it first; ESLint's import sorting will move it among the `#lib` imports — run `yarn lint:fix` on the file). The patch also deletes three handler docstrings; the checklist requires documented functions, so keep (shortened) TSDoc on `handleAddOption`/`handleDeleteOption`/`handleMoveOption`.
**Additions (D-02):** `max` in `OrderedSelectionOptions` (`add` returns -1 when `selected.length >= max`), `clear()` (calls `onChange([])` regardless of `removable`, since Start over exists exactly when rows are not removable). Recommend also a `full` getter (`max !== undefined && selected.length >= max`) so the pool-hiding rule and the cap sentence read one value. `select-multiple` passes no `max`, so its behaviour is unchanged.
**Spike test file** (`orderedSelection.svelte.test.ts`, 7 tests) moves with it; its import becomes `./orderedSelection.svelte` (relative, same dir). It uses `$state` and `$effect.root`, so it must keep the `.svelte.test.ts` suffix.

### Pattern 2: `RankingInput` from `RankingButtons` + `RankingPool`
Rows rendered **by position** (`{#each selection.selected as item, index}` unkeyed) so a move changes text, not nodes (spike 041 trail 3: keyed rows blurred the focused button on 2 of 6 moves). Pool may stay keyed (`(item.id)`), as the spike's is; focus is set explicitly after `tick()`.

What changes from the spike (each a defect against a locked decision or convention):

| Spike behaviour (file:line, read this session) | Required |
|---|---|
| Hard-coded English ("Not yet ranked", "Choose the items below…", `aria-label="Rank {label} as number …"`, `Move … up, rank N of M`, announcements) — `RankingPool.svelte:44,60`, `RankingButtons.svelte:66-69,101,112,142,150,159,168` | `t()` from `getComponentContext()`; keys under `components.ranking.*`; move-button names `t('components.input.moveOptionUp', { option }) + ", " + rankPosition + ", " + label` (D-10, mirrors `SelectMultiplePart.svelte:234,242`) |
| `<h3>` headings for the ranking and pool — `RankingButtons.svelte:112`, `RankingPool.svelte:44` | No headings inside a reusable input (the host page owns the outline; axe `heading-order` flagged the spike page). Use a labelled group (`role="group"` / `aria-labelledby`) and a non-heading pool caption |
| Focus fallback to the heading after the last add / the last remove — `RankingButtons.svelte:78-81,104-107` | D-07 / D-10: a control, never a heading (see Pattern 5) |
| No focus after a drop — `RankingButtons.svelte:58-62` | D-11: dropped row's Move up → Move down → Remove |
| `M = items.length`, `left = pool.length` — `RankingButtons.svelte:66-67` | D-10: `M` = effective max (see Conflicts C5: equals n when a complete ranking is required), `K = M − selected.length` |
| `removable` boolean prop; no `max`, no cap sentence, no Start over, no count sentence | D-06..D-09 |
| Raw `btn btn-ghost btn-xs` buttons with `aria-label` — `RankingButtons.svelte:137-160` | `Button variant="icon" icon="moveUp|moveDown|close" text=…` (D-05) |
| `variant`, `drag`, `poolStyle` props, `spikeLog` | Dropped (D-02, C3); pool always rows |

Keep from the spike (the probes and the sortable read them): `data-ranked-item`, `data-item-id`, `data-index`, `data-drag-source`, `data-pool-item`, `data-move="up|down"`, `data-remove`, `data-testid="ranking-list"`, `"ranking-pool"`, `"drop-cue"`, and a status region test id (recommend `data-testid="ranking-status"` so probe 041 needs no edit there). `sortable.svelte.ts:20` reads `[data-ranked-item]`, `:127` reads `[data-drag-source]`, `:137` strips `data-ranked-item`, `data-pool-item`, `data-item-id`, `data-index` from the ghost, `:207` reads `[data-ranked-item]` for the touch rule, `:210` reads `node.dataset.itemId`.

Grid: `ol` / pool `ul` as `grid grid-cols-[max-content_1fr] gap-x-sm gap-y-8`, `li` as `col-span-2 grid grid-cols-subgrid items-center`; cue `absolute inset-x-0 -top-6 h-4` (`RankingButtons.svelte:116-131`). Spike 044 measured 4 px cue, 8 px gap, `rowsStill`/`numbersStill: true` with these classes, so this theme's spacing scale is pixel-named. [VERIFIED: probe-dragfix-output.json read this session]

### Pattern 3: `createPointerSortable`
Keep `sortable.svelte.ts:88-234` (threshold `DRAG_THRESHOLD = 6`, `visibleGap`, one tracked `press`, window listeners, Escape/blur/buttonless-move cancel, swallowed click via capture listener, touch only on `[data-ranked-item]` handles, 24 px tolerance in `overZone`). Drop `createNativeSortable` (`:39-86`) and the `log` import/calls (`:1,143,166,182`). The `done` callback signature `(id, rank, from: 'pool' | 'ranking')` is what lets the component focus and announce after a drop. Note `begin()` wraps `setPointerCapture` in try/catch (`:122-126`): in jsdom the method does not exist, so the call throws a `TypeError` that the catch swallows — tests pass without a stub, but a test can stub it to assert capture.

`OrderedSelection<{ id: Id }>` is the sortable's parameter type; with `max`, `drop()` (`:28-37`) calls `selection.add(id, gap)` which will now return -1 at the cap and `done` is not called — correct (no announcement for a refused drop). The pool's buttons are hidden at the cap anyway.

### Pattern 4: `{@attach}` on native elements and through `Button`
- On native elements (pool `<button>`, ranked-row handle `<span>`): as in the spike. A falsy attachment (`{@attach undefined}`) is accepted — spike 041a rendered `RankingPool` with `dragHandle` undefined and probe 041 ran green on it. For `disabled`/`locked`, pass `undefined` instead of the handle.
- **Through `Button`: an attachment does reach the rendered `<button>`.** Probe this session: a wrapper rendering `<Button variant="icon" icon="moveUp" text="Up" {@attach (n) => onAttach(n)} />` recorded `['BUTTON']`. Mechanism: `Button` spreads `{...concatClass({ ...restProps, 'aria-describedby': describedBy }, classes)}` (`Button.svelte` markup), and `concatClass` returns `{ ...props, class }` (`components.ts:136-139`); object spread keeps the symbol-keyed attachment prop. [VERIFIED: vitest probe run this session, temp files deleted]
  D-05 keeps pool items native, so this matters only if the planner chooses `Button` somewhere a handle attaches.

### Pattern 5: Focus targets (INPUT-02: never `<body>`, never a heading)

| After | Focus | Source |
|---|---|---|
| Add from pool, ranking not full | Pool item now at the clicked index, else the previous one | spike `RankingPool.svelte:33-39` (unchanged) |
| Add that fills (pool empty or effective max reached) | New row's Move up; if disabled (row 0), its Remove; **recommended further fallback** Move down → Start over | D-07 + recommendation (a single-row ranking has Move up and Move down both disabled; with complete-required n = 1 there is no Remove) |
| Move up/down | Same-direction button of the moved row, else its other button | `SelectMultiplePart.svelte:137-151`, spike `RankingButtons.svelte:85-96` |
| Remove (partial) | Remove of the row now at that index, else the previous row's Remove; **when no row is left: the first pool item** (recommendation — CONTEXT is silent; the spike's heading fallback is forbidden) | spike `:98-108` minus the heading |
| Start over | First pool item | D-09 |
| Drop that changed the order | Dropped row's Move up → Move down → Remove | D-11 |
| Cancelled drag / no-op drop | Unchanged, nothing announced | D-11 |

Implementation pattern (spike trail 2): choose the element first, then `.focus()` — never `a?.focus() ?? b.focus()` (`focus()` returns `undefined`, so the fallback always runs). Query buttons after `await tick()` by `data-move`/`data-remove` + `data-index`; Button forwards `data-*` through rest props.

### Pattern 6: i18n keys, plural syntax and gates
- Catalogue layout: `apps/frontend/messages/<locale>/components.json`, one namespace per file; the seven locale directories are `da en et fi fr lb sv` [VERIFIED: `ls apps/frontend/messages` this session]. New keys go inside the existing `components` object as `components.ranking.*` in each locale's `components.json` (no new file, so `project.inlang/settings.json` `pathPattern` needs no change).
- Reused keys, verbatim [VERIFIED: apps/frontend/messages/en/components.json:32-34,40]: `"itemPosition": "item {position} of {count}",` · `"moveOptionDown": "Move {option} down",` · `"moveOptionUp": "Move {option} up",` · `"optionMoved": "{option} moved to position {position} of {count}",` (D-10 reuses only `moveOptionUp/Down`; the "rank N of M" fragment is a new key since `itemPosition` says "item").
- Plural/variant form used in this repo, verbatim [VERIFIED: apps/frontend/messages/en/questions.json, `questions.multiChoice.selectExact`]:
  ```json
  "selectExact": [{ "declarations": ["input count"], "selectors": ["count"],
    "match": { "count=1": "Select 1 option.", "count=*": "Select {count} options." } }]
  ```
  No catalogue uses a `local x = count: plural` declaration; the repo matches exact counts (`count=1`) with a `*` catch-all listed last (README rule 6: never the category `one`/`zero`; French `one` covers 0).
- Gates a new key must pass (all read this session):
  - `src/lib/i18n/tests/translations.test.ts`: same keys in every locale, same `{placeholders}` and HTML tags per string (`:84-103`), **no string equal to the base locale's unless allowlisted** (`:739-759`) — so `lb`, `da`, `et`, `fr` need real, different text; the generated `TranslationKey` union matches the catalogue (`:830-841`) → run `yarn workspace @openvaa/frontend generate:translation-key-type` after adding keys.
  - `src/lib/i18n/tests/compiledMessages.test.ts`: every variant message must match for 0, 1 and another count → needs `yarn workspace @openvaa/frontend paraglide:compile` first (README "Checking your work").
  - Key-set parity script in `apps/frontend/messages/README.md`.
- Suggested key set (names are Claude's discretion): `poolLabel` ("Not yet ranked"), `emptyHint`, `rankOption` (pool item name, `{option}`, `{rank}`), `rankPosition` ("rank {position} of {count}"), `removeOption` ("Remove {option} from the ranking"), `startOver`, `added` ("Added {option} at rank {rank} of {count}."), `moved`, `removed`, `left` (variant on `count`: "1 left to rank." / "{count} left to rank."), `complete` ("Ranking complete."), `cleared` ("Ranking cleared."), `capReached` (variant: names the cap and "remove one to rank another"), `rankAll`, `rankTop`, `rankAtLeast` (variants on `count`), `rankRange` (`{min}`, `{max}`), plus a display-mode `notRanked` label for D-13's unranked list. Announcements compose two translated sentences ("Added … ." + " " + "K left to rank.").
- Count-sentence mapping (recommendation, D-08 gives only examples): effective min = n → `rankAll(count = n)`; min = max < n → `rankTop(count = max)`; max = n, min < n → `rankAtLeast(count = min)`; else `rankRange(min, max)`. Each needs a `count=1` variant ("Rank your top 1" is wrong English; e.g. "Rank your first choice.").

### Pattern 7: `Input`'s `ranking` kind
- Union entry, mirroring the existing arm verbatim [VERIFIED: apps/frontend/src/lib/components/input/Input.type.ts:64-66]:
  ```ts
  | ({
      type: 'select-multiple';
    } & InputPropsBase<Array<Id>, 'select'>);
  ```
  `options` is typed only when `TElement extends 'select'` (`Input.type.ts:165`), so the new arm must be `InputPropsBase<Array<Id>, 'select'>` to receive `options`; `minItems`/`maxItems` are available for any array `TValue` (`:173,177`). Update their TSDoc (today: "for a `multiple-text` input") and `Input.svelte`'s docstring kind list (`:10-24`).
- In `Input.svelte`: add `ranking` to `isLabelOutside` (multi-control widget, label above as for multi-text, `:182`); `ensureValue()` must coerce a non-array `value` to `[]` for the kind (today only `select*` and multi-text coerce, `:274-298`); render `RankingInput` with `id`, `label`, `options`, `min={minItems}`, `max={maxItems}`, `value`, `disabled={isDisabled}`, `locked`, `describedBy` and an `onChange` that sets `value`, clears `error`, calls `onChange?.(value)`; add it to the `focusablePart` union (`:305`) with an exported `focus()`. `showRequired` already treats `[]` as empty (`isEmptyValue`: `Array.isArray(value) → value.length === 0`, `packages/core/src/matching/missingValue.ts:21`).
- `QuestionInput.svelte` today, verbatim [VERIFIED: apps/frontend/src/lib/components/input/QuestionInput.svelte:46-56]:
  ```ts
  const INPUT_TYPES: Record<QuestionType, InputProps['type']> = {
    [QUESTION_TYPE.Text]: 'text',
    ...
    [QUESTION_TYPE.MultipleChoiceCategorical]: 'select-multiple',
    [QUESTION_TYPE.MultipleText]: 'multiple-text'
  } as const;
  ```
  Phase 211 D-07 changes this to admit `undefined` for `preferenceOrder`; 213 sets it to `'ranking'`. **A ranking branch must precede `isChoiceQuestion(question)` (`:100`)**, because 211 D-05 makes the class join `isChoiceQuestion`: that branch would give it `ordered: undefined` and no bounds. The ranking branch passes `options: question.choices`, `minItems`/`maxItems` = the class's effective bounds (not `customData.minItems/maxItems`, which are the multi-text knobs read at `:87`). The value path `question.ensureValue(value)` (`:124`) already fits (211 D-02 drops stale ids).

### Pattern 8: `OpinionQuestionInput` ranking branch (D-12, D-13)
Copy the multi-choice pattern exactly (`OpinionQuestionInput.svelte:62-92,169-193`):
- Local `let currentRanking = $state<Array<Id>>([])`, seeded in an `$effect` that tracks `question.id` and reads `answer` inside `untrack` (`:64-71`), via `question.ensureValue(answer?.value)` → array or `[]`.
- `valid` for rankings: `question.isAnswered({ value: currentRanking })` — `isAnswered` takes an `Answer` object, not a value (`packages/data/src/objects/questions/base/question.ts:109-112`: `isAnswered(answer?: Answer<unknown> | null): boolean`), and 211 D-02 puts the bounds check in its override. Extend the `valid` `$effect` (`:86-92`) so non-multi-choice, non-ranking types still set `true`.
- `onChange` wrapper: assign `currentRanking`, assign `valid` **synchronously**, then `onChange?.({ value: ids, question })` — the voter layout's `handleAnswer` reads `opinionInputValid` in the same stack (`routes/(voters)/(located)/questions/+layout.svelte`: `[]` → `deleteAnswer`; non-empty + `!opinionInputValid` → delete only if one exists; else `setAnswer`).
- Drive `RankingInput` from `currentRanking`, not from `answer` (C9: the layout deletes an incomplete answer, so an `answer`-driven input would lose the picks). Same-type Q→Q reuse does not remount (`{#key \`${question.type}-${deleteEpoch}\`}` in the layout); the `question.id`-tracking seed effect handles it.
- Display mode: `RankingInput` locked with `answer`'s value; `answer` is the **voter's** answer on `EntityOpinions` (`answer={voterAnswer} otherAnswer={answer}` in `EntityOpinions.svelte`), so until 215 the entity's ranking is not drawn there (known, accepted by C10).
- `warnUnmetConstraint` must be passed through (see Conflict C1). Use a guard from 211 (`isPreferenceOrderQuestion`, name per 211 D-05 [ASSUMED until 211 ships]).
- Label for the button names: the question's short name (`question.name`, as `QuestionInput.svelte:86` does) rather than `question.text`, so every move/remove name does not repeat a long question [ASSUMED — confirm; D-10 only says "the input's label"].

### Anti-Patterns to Avoid
- **Keyed ranked rows / `animate:flip`:** moves the focused node (spike 041 trail 3).
- **`a?.focus() ?? b.focus()`:** always runs the fallback (spike 041 trail 2).
- **Driving the opinion branch from `answer`:** loses in-progress picks after the voter layout deletes an invalid answer (C9).
- **Bounds in the component's validity:** the caller owns validity (D-04); `RankingInput` computes bounds only to choose controls, the cap and the sentence colour.
- **A ranking branch after `isChoiceQuestion` in `QuestionInput`:** silently renders `select-multiple`-shaped props.
- **Per-handle press state in the sortable:** the 044 freeze (`Cannot read properties of undefined`) came from it; keep the single tracked press.
- **`touch-none` on pool items:** blocks scrolling a swipe that starts on the pool (spike 042 trail 3–4).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Delayed screen-reader announcement | `setTimeout` + local `$state` | `createLiveAnnouncer()` | VoiceOver drops text written before it reads the newly focused control; the helper clears and rewrites so repeats are read |
| Selection/order bookkeeping | Arrays in each component | `OrderedSelection` | INPUT-04 requires one class |
| Icon-only accessible buttons | `<button aria-label>` + `Icon` | `Button variant="icon" text=…` | Name and title from one prop; disabled styling |
| Drag | A library | The spike's `createPointerSortable` | Libraries key rows / own the DOM (spike 042) |
| Answer validity | A frontend count helper | 211's `isAnswered` override | One validity rule (C9) |
| Class merging | `class={…}` | `concatClass(restProps, …)` | Caller classes survive (components skill, convention 3) |

**Key insight:** the domain's hard parts (focus stability, announcements timing, touch vs scroll, stale presses) are already solved and measured in the spike; the build's risk is in re-deriving them by hand while removing the spike scaffolding.

## Common Pitfalls

### Pitfall 1: `Input.focusReturn` test stops typechecking
**What goes wrong:** `const EXAMPLES: Record<InputType, Record<string, unknown>>` (`Input.focusReturn.svelte.test.ts:51-68`) is exhaustive over `InputType`; adding `'ranking'` makes `svelte-check` fail, and `yarn lint:check` runs `yarn typecheck`. Vitest does not typecheck, so the unit run stays green and hides it.
**How to avoid:** add a `ranking` example (`{ value: ['a'], options: OPTIONS }`) and the kind to the ownership-warning list (`:134-140`); add it to `Input.described.svelte.test.ts` `KINDS` (`:48-64`, `satisfies Partial<…>`, so optional but it is the description contract for every kind). These are edits to existing tests other than the three INPUT-04 names, so they do not breach D-14.
**Warning signs:** green `vitest`, red `yarn typecheck`.

### Pitfall 2: The spike probes cannot run unchanged against the lib component
**What goes wrong:** `042/probe.mjs:47` and `042/swipe-probe.mjs:20` call `window.__spikeLog.map(...)` unguarded (TypeError once the log is gone); both loop over `['042a', '042b']` and 042a (native) is dropped; `041/probe.mjs:10` loops over `041b` (grab) and `:48` focuses `[data-testid="ranking-${v}"] h3`, which the lib component will not render; `044/probe-dragfix.mjs:3,14,38,70` writes screenshots into the spike directory (overwriting recorded evidence), `:11-12` checks the spike toggles, `:18` locates the handle by `span.cursor-grab`, `:21` reads numbers as `ol > li > span:first-child`.
**How to avoid:** copy the four probes into `.planning/workstreams/preference-order/phases/213-shared-ranking-input/probes/` with minimal edits (only `041a`/`042b`/`044`; `__spikeLog?.` guarded or the log lines removed; a focus start other than `h3`; output paths to the phase directory), keep the lib markup hooks listed in Pattern 2, keep the class `cursor-grab` on the handle and the `RankNumber` as the first child of each `li`, and make the re-pointed route keep `data-testid="ranking-{variant}"`, `data-testid="ranking-value"`, `data-testid="spike-toggles"` with two checkboxes ("Pool as rows" can become a no-op; "Removable" maps to `min={1}` so rows get Remove). Record outputs as JSON beside the copies, compared field by field with the spike's `probe-output.json` / `probe-dragfix-output.json` / `swipe-output.txt`.
**Warning signs:** a probe throws before its first step, or writes into `.planning/spikes/`.

### Pitfall 3: Effects-order surprise for `valid`
**What goes wrong:** the `$effect` that sets `valid` flushes after the event handler returns, so the voter layout reads a stale `opinionInputValid` and persists an incomplete ranking.
**How to avoid:** set `valid` synchronously in the `onChange` wrapper before bubbling (as the multi-choice branch does, `:185-192`). Test: in a jsdom test, a parent `onChange` handler reads the bound `valid` and records it.

### Pitfall 4: Stale bounds rule
**What goes wrong:** `RankingInput` receives raw `min?`/`max?` (D-04) and re-derives "effective" bounds with a rule that drifts from 211 D-04 (neither set → n..n; one set → `[min ?? 1, max ?? n]`, clamped).
**How to avoid:** callers always pass the class's effective bounds; the component's own default for absent props implements the same formula once, pinned by a parity test against the real class over a matrix (n ∈ {1,2,5}, every min/max combination). See Conflict C3.

### Pitfall 5: Dev server staleness when running the probes
**What goes wrong:** Vite serves a stale `Icon.svelte` import map / SSR module (spike 044 round 3 note; project memory on HMR staleness), so a probe measures old markup.
**How to avoid:** restart the dev server (`yarn dev:clean` first) before the recorded probe run; confirm the served tree is this checkout (the E2E preflight does this for E2E runs, not for probes).

### Pitfall 6: Ghost and window listeners leak between unit tests
**What goes wrong:** a test that leaves a press open keeps `pointermove`/`keydown` listeners on `window` and a ghost on `document.body`, contaminating later tests.
**How to avoid:** every sortable test ends the press (pointerup / Escape) and asserts `document.querySelectorAll('[data-drag-ghost]').length === 0`; `afterEach` removes the fixture DOM.

### Pitfall 7: Translation gate refuses copied English
**What goes wrong:** placeholder text copied from `en` into `lb`/`et`/`da` fails "no string equal to the base locale's" (`translations.test.ts:739-759`).
**How to avoid:** real translations (D-10), keep `{option}`, `{rank}`, `{count}`, `{min}`, `{max}` names identical across locales.

## Code Examples

### 1. Re-pointed `OrderedSelection` use in `Input` (from the verified patch)
```ts
// Source: .planning/spikes/043-ordered-selection-behaviour/input-rebuild.patch (re-pointed import)
import { OrderedSelection } from '#lib/utils/orderedSelection.svelte.ts';
/** The chosen and the remaining options of `select-multiple`. */
const selection = new OrderedSelection<AnyChoice>({
  items: () => (type === 'select-multiple' && options) || [],
  // A spread parent that passes no `value` resets it to `undefined` on any later prop change.
  value: () => (Array.isArray(value) ? (value as Array<Id>) : []),
  onChange: (ids) => {
    value = ids;
    onChange?.(value);
  },
  options: () => ({ ordered })
});
// SelectMultiplePart: selectedOptions={selection.selected} unselectedOptions={selection.pool}
```

### 2. Mounting a component with the mocked component context (repo pattern)
```ts
// Source: apps/frontend/src/lib/components/input/Input.reorder.svelte.test.ts:7-52
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: (key: string, params?: Record<string, unknown>) => (params ? `${key}:${JSON.stringify(params)}` : key),
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));
const RankingInput = (await import('./RankingInput.svelte')).default;
// mount(RankingInput, { target, props }); flushSync(); … await tick();
// announcements: vi.useFakeTimers(); act; vi.advanceTimersByTime(ANNOUNCEMENT_DELAY_MS); flushSync();
```
The `key:{json}` echo lets a test read back both the key and its parameters from button names and the status region, as `Input.reorder` does.

### 3. Sortable unit test with stubbed rects and synthetic PointerEvents (jsdom)
```ts
// Pattern; APIs verified in jsdom 30.1.1 this session (PointerEvent present, setPointerCapture absent, rects zero)
function row(id: string, top: number): HTMLElement {
  const el = document.createElement('div');
  el.dataset.rankedItem = ''; el.dataset.itemId = id; el.dataset.dragSource = '';
  el.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: top, width: 200, height: 32 });
  return el;
}
const zone = document.createElement('div');
zone.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 0, width: 200, height: 120 });
// handle inside a row: const h = document.createElement('span'); h.dataset.itemId = 'b'; rowB.append(h);
const sortable = createPointerSortable(selection, done);   // inside $effect.root, like the OrderedSelection test
const offZone = sortable.zone(zone); const offHandle = sortable.handle(h);
h.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: 10, clientY: 50, bubbles: true }));
window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: 10, clientY: 4 }));
expect(sortable.gap).toBe(0);
window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'mouse', clientX: 10, clientY: 4 }));
// then: h.click() is swallowed once; Escape: window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
// blur: window.dispatchEvent(new Event('blur')); buttonless move: buttons: 0 → cancel
```
Cases D-14 names: below-threshold press is a click; swallowed click after a drag; Escape and blur cancel without `done`; stale press (move beyond threshold with `buttons: 0`); `pointerType: 'touch'` on a pool node does not start a press; `visibleGap` hides the dragged row's own two gaps; release > 24 px outside the zone drops nothing; ghost removed every time.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `use:action` directives | `{@attach}` attachments, spreadable through component props | Svelte 5.29 | Drag handles attach through `Button` rest props (verified) |
| ARIA `aria-grabbed`/`aria-dropeffect` | Explicit move buttons + live region | ARIA 1.1 deprecated them | Spike 041's baseline |
| `$effect` copying `value` into two `$state` arrays (`Input.svelte:255-269`) | `$derived` fields in `OrderedSelection` | This phase | Removes the self-invalidating-effect trap comment |

## Runtime State Inventory

Not a rename/migration phase. The spike route's files move or are re-pointed; no stored data, service config, OS registration, secret or installed artifact carries their names. One build-time cache matters: a running Vite dev server keeps the old import graph (Pitfall 5) — restart, not migrate.

## Conflicts between CONTEXT and the code (for the planner)

- **C1 — `warnUnmetConstraint` has no path into `RankingInput`.** D-08 draws the count sentence in the warning colour "under `warnUnmetConstraint`", but D-04's prop list has no such prop and `RankingInput` is not `QuestionChoices`. Add a prop (e.g. `warnUnmet?: boolean`, default `false`) passed from `OpinionQuestionInput`'s `warnUnmetConstraint`; the `Input` kind passes nothing (the profile page has no warning flag today). The unmet test is display-only: count outside [effective min, effective max].
- **C2 — "locked" means two things.** D-04: locked = "ranked rows without controls and no pool". D-13: display mode = "ranked rows with numbers, then the unranked choices". Reconcile: locked renders the unranked choices as a static, non-interactive list (no buttons, no drag), labelled e.g. "Not ranked", not the pool.
- **C3 — Effective bounds are computed in two places.** D-06 ties controls to "the effective bounds from Phase 211's class", but `RankingInput` is a base component taking raw `min?`/`max?`. Recommendation: callers always pass the class's effective values; the component's fallback for absent props reproduces 211 D-04's formula once; a parity test against the real class guards drift. If Phase 211 exports a pure bounds function from `@openvaa/data` (a base component may import a pure function from it; `Input.type.ts` already imports its types), use that instead.
- **C4 — Roadmap "pool items use the project `Button`"** vs D-05 native `<button>`: already resolved by D-05; nothing to do.
- **C5 — M's two-way definition collapses.** "n for a complete ranking, else the effective max": a complete ranking requires effective min = n, and max ≥ min, so effective max = n then too. M is always the effective max; implement it once.
- **C6 — Phase 211 is unexecuted.** `PreferenceOrderQuestion`, `isPreferenceOrderQuestion`, the effective-bounds getters and the `INPUT_TYPES` `undefined` placeholder do not exist at HEAD `4fb9844d1` (`grep` of `packages/data/src` found no `preferenceOrder`; the only mention is the commented stub `// PreferenceOrder: 'preferenceOrder', // TODO: Implement` in `packages/data/src/objects/questions/base/questionTypes.ts` within `MULTIPLE_CHOICE_QUESTION_TYPE`). Plans must name these by role and the executor must read 211's shipped files; any getter name in a 213 plan is [ASSUMED].
- **C7 — "existing tests pass unedited" is narrower than "no existing test is edited".** Pitfall 1's two test files need edits; D-14 names only the select-multiple, reorder and keyboard files.
- **C8 — Spike route after re-pointing.** D-15 says the route imports from `lib`; 215 deletes it. `RankingCompare.svelte:11` imports `./RankNumber.svelte`, which must re-point to `#lib/components/ranking/index.ts` when `RankNumber` moves. `RankingGrab` (041b) imports the spike `RankingPool`, `OrderedSelection` and `spikeLog`; either keep those spike files compiling on the lib class or drop the 041b/042a variants and their files now (the probe re-run needs only 041a, 042b and 044).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | 211 exports `isPreferenceOrderQuestion` and getters for effective min, effective max and "complete required" under names not yet known | Pattern 7, 8; C6 | Plan text cites wrong identifiers; executor must re-read 211's code |
| A2 | Focus after removing the last ranked row goes to the first pool item; after a filling add with Move up disabled, the chain continues Move down → Start over | Pattern 5 | INPUT-02 reviewer may prefer another target; low |
| A3 | Count-sentence mapping (rankAll / rankTop / rankAtLeast / rankRange) and `count=1` variants | Pattern 6 | Wording choice; low |
| A4 | Opinion branch uses `question.name` as `label` in control names | Pattern 8 | Long, repetitive names if `text` were intended; low |
| A5 | Within 213-03, the closing full run also serves as the plan's post-commit targeted run, because nearly every project drives a route rendering `QuestionInput`/`OpinionQuestionInput` | Validation Architecture | If the planner reads CLAUDE.md as requiring separate targeted runs too, ~20 extra one-project runs |
| A6 | Probes are copied into the phase directory rather than edited in place | Pitfall 2 | If the operator wants the spike probes themselves updated, the evidence files there are overwritten |

## Open Questions (RESOLVED)

1. **Does Phase 211 export a pure effective-bounds function?**
   - Known: 211 D-04 defines the rule and promises getters on the class.
   - Unclear: whether a free function exists for a base component to call without the class.
   - Recommendation: check at 213-02 execution; otherwise implement the formula once in `components/ranking/` with a parity test (C3).
   - **RESOLVED:** 211 exports `getEffectiveRankingBounds` (213-CONTEXT D-18).
2. **Which projects make 213-03's targeted run?**
   - Known: `OpinionQuestionInput` is on the voter question page, the voter/preview entity opinions and both contestant question pages; `QuestionInput` on the contestant profile. Nearly every voter and contestant project passes through one of them (list below).
   - Recommendation: a fast early set (`voter-journey` 2, `contestant-journey` 3, `perm-candidate-editing` 37, `a11y-smoke` 20, `contestant-a11y-scan` 41) right after the dispatch commits, then the phase's full run as the closing and covering run (A5).
   - **RESOLVED:** 213-CONTEXT D-20.
3. **Should 213 trim the spike route's superseded variants?** Recommendation: yes in 213-02 (drop `041b`/`042a`, `RankingGrab`, `RankingButtons`, `RankingPool`, native sortable, `spikeLog`), keeping `RankingCompare`/`RankingDisplay` for 215; fewer files on non-production code to keep compiling.
   - **RESOLVED:** yes, 213-CONTEXT D-19.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | build, vitest, probes | ✓ | v24.21.0 | — |
| Yarn | workspace scripts | ✓ | 4.18.1 | — |
| Docker | local Supabase (E2E, `yarn dev` for probes) | ✓ | 29.7.2 | — |
| Local Supabase API | E2E, dev server | ✓ (HTTP 200 on :54321 at research time) | — | `openvaa-stack-up` / `yarn db:start` |
| Dev server :5173 | probes | ✓ (HTTP 200; checkout it serves not verified) | — | restart from this worktree before the probe run |
| Playwright Chromium | probes, E2E | ✓ | chromium-1255 among installed | `yarn playwright install` |
| axe-core | probe 041 | ✓ | 4.13.0 | — |

**Missing dependencies with no fallback:** none. **Shared-stack scheduling:** Phases 212 and 213 share the stack; 213-03's full run must not overlap 212's (D-15). `yarn test:unit` needs the stack running (dev-seed integration tests read `SUPABASE_URL`).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest 5.1.1, jsdom 30.1.1; Playwright 1.63.0 for E2E and probes |
| Config file | `apps/frontend/vitest.config.ts` (jsdom, `browser` condition, `#lib/paraglide/*` mocked); `tests/playwright.config.ts` |
| Quick run command | `cd apps/frontend && npx vitest run src/lib/utils/orderedSelection src/lib/components/ranking src/lib/components/input src/lib/components/questions` (baseline today for input+questions+spike: 364 tests, ~6 s) |
| i18n checks | `cd apps/frontend && npx vitest run src/lib/i18n/tests/translations.test.ts`; then `yarn workspace @openvaa/frontend paraglide:compile && yarn workspace @openvaa/frontend test:unit src/lib/i18n/tests/compiledMessages.test.ts` |
| Type gate | `yarn workspace @openvaa/frontend typecheck` (inside `yarn lint:check`) |
| Full suite command | `yarn build && yarn test:unit && yarn lint:check && yarn format:check`; E2E full: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/213-full --no-db-reset` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| INPUT-04 | Class: split, order, add-at-index, move clamping, remove refusal, complete; + `max` refusal, `clear()` | unit | `npx vitest run src/lib/utils/orderedSelection` | ❌ moved in 213-01 (spike test exists) |
| INPUT-04 | `select-multiple` unchanged on the class | component (existing, unedited) | `npx vitest run src/lib/components/input/Input.reorder src/lib/components/input/Input.selectMultiple` | ✅ (`Input.reorder` 4, `Input.selectMultiple` 1, `Input.selectMultipleKeyboard` 12 `it` blocks) |
| INPUT-04 | Ordered choices in the browser | E2E targeted | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/213-01-perm-candidate-editing --no-db-reset --project perm-candidate-editing` (37 tests; `ordered-choices.spec.ts` 4); same with `--project contestant-journey` (3) | ✅ |
| INPUT-01 | Tap/Enter on pool adds; move buttons reorder; disabled at ends; locked has no controls | component | `npx vitest run src/lib/components/ranking` | ❌ Wave 0 |
| INPUT-01 | Drag mechanics (threshold, swallowed click, cancel paths, touch rule, `visibleGap`, 24 px tolerance) | unit (jsdom) | `npx vitest run src/lib/components/ranking/sortable` | ❌ Wave 0 |
| INPUT-01 | Real mouse, CDP touch, swipe scroll, freeze regression, axe | probe (recorded) | `node .planning/workstreams/preference-order/phases/213-shared-ranking-input/probes/<probe>.mjs` with `yarn dev` up | ❌ copies made in 213-02 |
| INPUT-01 | Dispatch: `QuestionInput` and `OpinionQuestionInput` render the ranking input, never checkboxes or the unsupported message | component | `npx vitest run src/lib/components/input/Input.ranking src/lib/components/questions/OpinionQuestionInput` | ❌ Wave 0 |
| INPUT-02 | Every announcement text (keys + params), focus target after every action, never `body`, never a heading | component (fake timers) | `npx vitest run src/lib/components/ranking/RankingInput` | ❌ Wave 0 |
| INPUT-03 | Remove only when partial; Start over only when complete-required, ranked, unlocked; Start over → `[]`, focus first pool item | component | same | ❌ Wave 0 |
| INPUT-03 | `valid` synchronous in the opinion branch; display mode locked rendering | component | `npx vitest run src/lib/components/questions/OpinionQuestionInput` | ❌ Wave 0 |
| (all) | Strings in 7 locales, real translations, union regenerated | unit | i18n checks above | ✅ gates exist |
| (all) | No regression anywhere | E2E full | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/213-full --no-db-reset` | ✅ |

### E2E projects and counts (listed at HEAD `4fb9844d1`, `npx playwright test -c tests/playwright.config.ts --list`: 1021 listed, 3 `_probes` excluded by default → 1018, equal to the `206-full` baseline)
Projects whose specs/fixtures drive a route rendering `OpinionQuestionInput` or `QuestionInput` (from fixture usage: `voterQuestionsPage`, `voter-journey.fixture`, `entityDetails.fixture`, `contestantQuestionPage`, `contestantQuestionsOverviewPage`, `contestantProfilePage`):

| Project | Tests | Route(s) touched |
|---|---|---|
| `perm-candidate-editing` | 37 | profile (`QuestionInput`, ordered choices), question page, overview |
| `contestant-journey` | 3 | profile (ordered choice), question pages |
| `perm-organization-editing` | 47 | profile, questions |
| `perm-unnominated-entities` | 76 | profile, questions |
| `contestant-entity-selection` | 48 | profile, questions |
| `contestant-entry-phone` | 67 | profile, questions (phone widths) |
| `contestant-a11y-scan` | 41 | axe on profile/question pages |
| `perm-answers-locked` | 6 | display-mode opinion input |
| `perm-contestant-nominations` | 164 | overview |
| `admin-contestants` | 46 | profile/question fixtures |
| `perm-localisation-positive` | 2 | voter + contestant |
| `perm-disable-allow-open`, `perm-hide-hero`, `perm-question-video` | 3, 1, 4 | overview / voter questions |
| `voter-journey` | 2 | voter questions, entity opinions |
| `voter-journey-mobile` | 1 | voter questions |
| `a11y-smoke` | 20 | axe incl. voter question page |
| `voter-alliance`, `eperm07-term-trigger`, `cold-entry-dataroot`, `voter-results-redraw`, `voter-portrait-cache`, `voter-prefs-tracking` | 1, 1, 3, 5, 1, 26 | voter journey through questions |

No E2E test changes in this phase (the base dataset gains ranking questions only in 216), so the closing full run expects **+0** against `206-full` (1018), plus whatever 211/212 add, summed at the time.

### Sampling Rate
- **Per task commit:** the quick run command (scoped to the touched directory).
- **Per plan close:** `yarn build && yarn test:unit && yarn lint:check && yarn format:check`; 213-01: targeted `perm-candidate-editing` + `contestant-journey`; 213-02: the recorded probe re-run (no E2E project renders the new component yet); 213-03: early targeted set (Open Question 2) and the full run.
- **Phase gate:** full suite green before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `apps/frontend/src/lib/utils/orderedSelection.svelte.test.ts` — moved + `max`/`clear` cases
- [ ] `apps/frontend/src/lib/components/ranking/sortable.svelte.test.ts` — D-14 drag cases
- [ ] `apps/frontend/src/lib/components/ranking/RankingInput.svelte.test.ts` — buttons, keyboard, focus, announcements, Remove/Start over, locked
- [ ] `apps/frontend/src/lib/components/input/Input.ranking.svelte.test.ts` — the kind in the chrome (label, required badge, lock, info/error described-by, `minItems`/`maxItems` → bounds)
- [ ] `apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte.test.ts` — ranking branch, `valid` sync, display mode (real `PreferenceOrderQuestion` built as `unanswered.test.ts:140-148` builds `NumberQuestion`: `new X({ root: new DataRoot(), data: { id, type, name, categoryId, … } })`; needs `yarn build --filter=@openvaa/data` after 211)
- [ ] Edits: `Input.focusReturn.svelte.test.ts` (exhaustive `EXAMPLES`), `Input.described.svelte.test.ts` (`KINDS`)
- [ ] Probe copies under the phase directory (Pitfall 2)
- Negative controls (standing rule): each new guard seen failing once — e.g. the `max` refusal against a class without it, the synchronous `valid` against an effect-only version, the focus-never-heading assertion against the spike's heading fallback.

## Security Domain

Client-side presentational input; no auth, session, storage, network or crypto in this phase.

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | — |
| V3 Session Management | no | — |
| V4 Access Control | no | (answer saving is 214/215 and RLS-guarded) |
| V5 Input Validation | yes | Ids validated by `question.ensureValue` (211: unknown ids dropped, duplicates → missing); `OrderedSelection.selected` drops ids not among `items`; the database validates stored rankings (212) |
| V6 Cryptography | no | — |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| XSS through choice labels | Tampering | Labels rendered as text interpolation, never `{@html}`; the ghost is a `cloneNode` of already-escaped DOM |
| Crafted answer value (duplicates, foreign ids, over-long) reaching matching | Tampering | `ensureValue` + `isAnswered` gate before persistence (voter layout deletes invalid); DB refusal (212) |
| Listener leak / DoS on window | Denial of service (client) | Single tracked press; every end path removes listeners and the ghost (spike 044 fix) |

## Sources

### Primary (HIGH confidence — read or run this session)
- `apps/frontend/src/routes/spike/preference-order/*` — all spike code
- `.planning/spikes/041..044/README.md`, probes, outputs, `input-rebuild.patch` (applied and reverted)
- `apps/frontend/src/lib/components/input/{Input.svelte,Input.type.ts,QuestionInput.svelte,QuestionInput.type.ts,liveAnnouncer.svelte.ts,parts/SelectMultiplePart.svelte,parts/README.md,index.ts}` and the `Input.*.svelte.test.ts` files cited
- `apps/frontend/src/lib/components/questions/{OpinionQuestionInput.svelte,OpinionQuestionInput.type.ts,QuestionChoices.svelte}`
- `apps/frontend/src/lib/components/button/Button.svelte`, `apps/frontend/src/lib/utils/components.ts` (`concatClass`)
- `apps/frontend/src/routes/(voters)/(located)/questions/+layout.svelte`, `lib/dynamic-components/entityDetails/EntityOpinions.svelte`, contestant question/profile pages
- `apps/frontend/messages/README.md`, `messages/en/components.json`, `messages/*/questions.json`, `src/lib/i18n/tests/translations.test.ts`, `compiledMessages.test.ts`
- `packages/data/src/objects/questions/base/{question.ts,answer.type.ts,choice.type.ts,questionTypes.ts}`, `packages/core/src/matching/missingValue.ts`
- `.claude/skills/components/SKILL.md`, `.agents/code-review-checklist.md`, `CLAUDE.md`
- Runs: vitest baseline 364/364; patch applied 364/364; `{@attach}` through `Button` probe; jsdom PointerEvent probe; `playwright --list` counts

### Secondary
- `.planning/workstreams/contestant-production/phases/206-…/evidence/206-13-full-run.md` (baseline 1018/1018, per-project deltas)
- `v2.19-211-213-DISCUSSION-POINTS.md` §0, §C

### Tertiary
- None.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — versions read from `node_modules`, behaviours probed.
- Architecture: HIGH for in-repo shapes; MEDIUM for the 211-provided API (not on the tree).
- Pitfalls: HIGH — each traced to a file and line or a run.

**Research date:** 2026-12-09
**Valid until:** until Phase 211 ships (re-check C6 names), otherwise 30 days.
