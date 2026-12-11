---
phase: 213-shared-ranking-input
plan: 02
subsystem: frontend
tags: [ranking, input, a11y, drag, i18n, svelte5]
requires:
  - "213-01: OrderedSelection with max, full, clear()"
  - "Phase 211: getEffectiveRankingBounds in @openvaa/data"
provides:
  - "apps/frontend/src/lib/components/ranking/: RankingInput, RankNumber, createPointerSortable, visibleGap"
  - "components.ranking.* in seven locales"
affects:
  - "Plan 213-03: wires RankingInput into Input, QuestionInput, OpinionQuestionInput"
  - "Phase 215: RankNumber for the displays"
tech-stack:
  added: []
  patterns: ["unkeyed ranked rows so the focused button survives a move", "pointer sortable heard on window, one tracked press"]
key-files:
  created:
    - apps/frontend/src/lib/components/ranking/RankingInput.svelte
    - apps/frontend/src/lib/components/ranking/RankingInput.type.ts
    - apps/frontend/src/lib/components/ranking/RankNumber.svelte
    - apps/frontend/src/lib/components/ranking/RankNumber.type.ts
    - apps/frontend/src/lib/components/ranking/sortable.svelte.ts
    - apps/frontend/src/lib/components/ranking/index.ts
    - apps/frontend/src/lib/components/ranking/rankingTestHarness.svelte.ts
    - apps/frontend/src/lib/components/ranking/RankingInput.svelte.test.ts
    - apps/frontend/src/lib/components/ranking/RankingInput.bounds.svelte.test.ts
    - apps/frontend/src/lib/components/ranking/RankingInput.drag.svelte.test.ts
    - apps/frontend/src/lib/components/ranking/sortable.svelte.test.ts
    - .planning/workstreams/preference-order/phases/213-shared-ranking-input/probes/
  modified:
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/components.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - .planning/spikes/044-preference-order-demo/source/+page.svelte
    - .planning/spikes/044-preference-order-demo/source/RankingCompare.svelte
    - .planning/spikes/044-preference-order-demo/README.md
decisions:
  - "213-02: the pool stays inline in RankingInput; no sub-component"
  - "213-02: K = effective max - ranked; M = effective max in every rank name and announcement"
  - "213-02: the drag ghost is inert and stripped of every data hook on all its descendants, not only its root"
  - "213-02: the demo page lives only in the spike stash; probes run against an uncommitted temporary copy of it under apps/frontend/src/routes/spike"
metrics:
  duration: 75min
  completed: 2026-12-10
  tasks: 4
  files: 26
requirements-completed: [INPUT-01, INPUT-02, INPUT-03]
---

# Phase 213 Plan 02: Shared RankingInput Summary

`RankingInput` in `apps/frontend/src/lib/components/ranking/`: pool rows as native buttons, ranked rows by position with Move up/down, Remove or Start over by the effective bounds, the cap and count sentences, locked and disabled states, pointer drag through the promoted `createPointerSortable`, D-10 announcements, and focus on a control after every action. Its strings ship in seven locales. Re-running the spike probes against it shows no regression and no axe violation.

**Plan base:** `a4d3957b835ad79a0791bdc680a97540feba2e38`

## Precondition (Task 1)

`node -e "import('@openvaa/data')…getEffectiveRankingBounds"` and `grep clear( orderedSelection.svelte.ts`: `PRECOND_OK`.

## Tasks

| # | Task | Commit |
|---|---|---|
| 1 | Strings, RankingInput (pool, move), RankNumber, demo page re-pointed | `ec0f42dbd` |
| 2 | Remove, Start over, cap, count sentence, locked, disabled | `99d1574d6` |
| 3 | Promoted sortable and drag in the input | `5f3680028` |
| 4 | Probe re-run, gates, E2E listing | `79d348350` (probes and outputs) |

## Red then green

- **Task 1** (`RankingInput.svelte.test.ts`): against a stub `RankingInput` that renders only an empty group, **10 failed / 10**. Before that, with no component, the file failed to import. GREEN: 10/10.
- **Task 2** (`RankingInput.bounds.svelte.test.ts`): against the Task 1 component, **11 failed | 2 passed (13)**. The two that passed were `disables every button when disabled…` (Task 1 already disabled its buttons; see NC4) and the `getEffectiveRankingBounds` idempotence case, which tests a shipped `@openvaa/data` function and so cannot be red. GREEN: 23/23 across the ranking directory. One expectation of mine was wrong at first: it gave `left` as 2 after removing one of three under `min: 1`. That is the pool size, the spike's error. D-10 gives K = 3 - 2 = 1, and the test was corrected to it.
- **Task 3 drag** (`RankingInput.drag.svelte.test.ts`): before the sortable was wired, **6 failed | 1 passed (7)**. The one that passed was `does not drag a locked input`, a guard that holds with no drag at all; see D2' for the disabled guard's control. GREEN: 7/7, 44/44 across the directory.
- **Task 3 sortable** (`sortable.svelte.test.ts`): written against the promoted code. Each case was proven by a broken copy (below). 14/14 green.

## Negative controls (each mutation reverted; `cmp` with the backup confirmed)

| # | Mutation | Red |
|---|---|---|
| NC1 | `completeRequired = bounds.min !== options.length` | 5 bounds cases: Start over ×2, Remove ×2, top-2 |
| NC2 | `ranksLeft = selection.pool.length` (the spike's K) | `counts ranks of 2, hides the pool at the cap…` |
| NC3 | last-remove focus to a `tabindex="-1"` `<h3>` | `removes a row, focuses … else the first pool row` (focus was on `<h3>`) |
| NC4 | pool rows without `{disabled}` | `disables every button when disabled…` |
| M1 | no `press.ghost?.remove()` in `end` | 13/14: the leaked ghosts fail every `afterEach` |
| M2 | touch rule removed | `starts nothing on a touch press outside a ranked row…` |
| M3 | `visibleGap` returns `gap` | `hides the dragged row's own two gaps…` |
| M4 | no swallowed click | `drags past the threshold … swallows the next click once` |
| M5 | no zone tolerance | `drops nothing on a release more than 24 px outside the zone` |
| M6 | buttonless mouse move kept | `cancels a drag on a mouse move with no button held` |
| D1' | own gaps shown + `done` on a no-op drop | `changes, announces and focuses nothing on a release at the dragged row's own gap` (`done` alone, D1, stayed green because `visibleGap` already hides the gap) |
| D2' | handle and zone attached while disabled | `does not drag a disabled input` (handle alone, D2, stayed green because the zone was still detached) |
| D3 | no focus after a drop | the 3 drop-focus cases |

## Probe re-run (D-14, D-19)

Procedure: the stashed demo page (now rendering the lib input) was copied, uncommitted, into `apps/frontend/src/routes/spike/preference-order/`. `yarn build --filter='@openvaa/frontend^...'` exit 0, then `yarn dev:clean` and `yarn workspace @openvaa/frontend dev` on 5173. `/@fs<checkout>/apps/frontend/src/lib/components/ranking/RankingInput.svelte` returned 200. `/@fs…/package.json`, the plan's check, returns 403 because it is outside Vite's allow list, and the message echoes this checkout's path. Each probe ran with `BASE=http://localhost:5173/spike/preference-order`, and every output went to `probes/`. The server was then stopped by pid (port answers `000`) and the temporary route deleted. `git status` was clean except for `probes/`, and `git status --porcelain .planning/spikes` was empty. No pageview-route exception was needed, because the dev server serves the route without one.

| Field | Spike | Lib | Class |
|---|---|---|---|
| 041 lostFocus | 0 | 0 | unchanged |
| 041 focus after adds | next pool row / Move up rank 5 | same | unchanged |
| 041 focus after moves | same-direction button, then Move down at top | same | unchanged |
| 041 button names | `Move Climate up, rank 4 of 5` | `…, rank 4 of 5, Policy priorities` | decision D-05/D-10 (label appended) |
| 041 announcements | `Education ranked 1 of 5. 4 left to rank.` / `Climate, rank 4 of 5` | `Added … at rank 1 of 5. 4 more to rank.` / `Moved Climate to rank 4 of 5.` | decision D-10 (texts) |
| 041 value | `education,climate,economy,health,security` | same | unchanged |
| 041 tabStopsWhenComplete | 8 | 9 (the 9th is Start over) | decision D-09 |
| 041 axe | `heading-order: 1` | none in light/dark × empty/partial/complete | decision (no heading inside the group) |
| 042b mouse pool→top | cue 1, `[security,climate,economy]` | same; focus Move Security down | unchanged; focus is decision D-11 |
| 042b mouse last→second | cue 1, `[security,economy,climate]` | same; focus Move Economy up | unchanged; D-11 |
| 042b click still adds | `[…,health]` | same | unchanged |
| 042b touch pool→top | cue 0, unchanged | same | unchanged |
| 042b touch last→first | cue 1, `[economy,climate]` | same, announced `Moved Economy to rank 1 of 5.` | unchanged |
| 042b swipe on pool | scrolled 343, unchanged | scrolled 335, unchanged | unchanged |
| swipe probe | heading 202 / pool 202, value `[]` | 202 / 197, value `[]`, no ghost | unchanged |
| 044 cueAtOwnRow | 0 | 0 | unchanged |
| 044 rowsStill / numbersStill | true / true | true / true | unchanged |
| 044 cue height | [4] | [4] | unchanged |
| 044 ghosts left (drop, fling, Escape) | 0, 0, – | 0, 0, 0 | unchanged |
| 044 afterDrag / afterFling / afterEscape | `security,economy,climate,…` ×3 | same | unchanged |
| 044 focus after drop | (none set) | Move Climate up, rank 3 of 5 | decision D-11 |
| 044 remove announcement | `… 1 left to rank.` | `… 1 more to rank.` | decision D-10 (text; K agrees) |
| 044 focus after remove | Remove Security…, rank 1 of 5 | same + label | unchanged / D-05 |
| 044 errors | [] | [] | unchanged |

No regressions.

## Gates

- `yarn workspace @openvaa/frontend test:unit` (whole workspace): 428 files passed, 1 skipped; 12135 tests passed, 33 skipped.
- i18n: `translations.test.ts` + `compiledMessages.test.ts` 3014 passed. Existing-message guard (vs `e92bfc452`): `[]`.
- `typecheck`: 0 errors, 0 warnings. `lint`: exit 0. The one warning is pre-existing and not in a touched file. `assert:comment-hygiene`: 0. `assert:i18n-catalog-namespaces`: 0. `prettier --check` on the ranking directory, catalogues and `translationKey.ts`: clean.

## E2E record

The plan makes no targeted run, because no Playwright project renders the component. The whole-suite listing (`--grep-invert @probe --list`) after the last code commit equals the plan-base listing once the `:line:col` suffixes are stripped. The diff is empty, and both have `Total: 1018 tests in 157 files`. That is +0 for every project, with every title pinned. The listings are `tests/e2e-runs/213-02-base/full.list` and `after.list`.

## Deviations from Plan

**1. [Rule 3 - Blocking] The spike route lives in the stash, not under `apps/`** (orchestrator-directed)
- `RankNumber.svelte` and `sortable.svelte.ts` were `git mv`'d from `.planning/spikes/044-preference-order-demo/source/` into `lib/components/ranking/`. The plan said to promote the sortable via `git show e92bfc452`; the stash copy differs from that commit only by formatting and the import path, so the content is the same.
- "Re-point the spike route" was applied to the stash: `+page.svelte` renders the lib `RankingInput`, and `RankingCompare.svelte` imports `RankNumber` from `#lib/components/ranking/index.ts`. `RankingButtons`, `RankingPool`, `RankingGrab` and `spikeLog` were deleted from the stash. They remain in git at `e92bfc452`, and the spike README now says so.
- Acceptance greps on route paths were applied as follows. `#lib/components/ranking/index.ts` is in the stash `+page.svelte`. The `test ! -e apps/frontend/src/routes/spike/...` checks hold trivially, because no route exists.
- Probe run: a temporary, uncommitted copy of the stash page under `apps/frontend/src/routes/spike/preference-order/` was deleted after the run. No pageview exception was needed.

**2. [Rule 1 - Bug] Probe 042's second touch drag started off screen**
- The lib pool rows sit further below the ranking than the spike's chips, so the touch pool→top swipe scrolled the page by 437 px. The next touch then landed on `<html>`, which gave a false cue 0. The probe copy now records that scroll and calls `scrollTo(0,0)` before the next drag, after which the result matches the spike.

**3. Probe adaptations listed in the plan:** one variant, values and announcements recorded instead of the log, the tab-stop count starting at the Removable toggle, one toggle, outputs in `probes/`. In addition, probe 044 records focus after a drop, ghosts after Escape and the value after the stale press.

**4. [Rule 2] Ghost hardening:** the ghost is `inert` and every descendant loses `id`, `data-item-id`, `data-index`, `data-move` and `data-remove`, so no query and no Tab stop reaches it (T-213-03).

**5. Test harness:** `rankingTestHarness.svelte.ts` holds the shared mount helper (accessor props, as a compiled `bind:value` passes them) for the three component test files.

## Known Stubs

None.

## Self-Check: PASSED
