---
spike: 042
name: ranking-pointer-drag
type: comparison
validates: "Given the ranking and the pool, when an item is dragged with a mouse or on touch, then it lands in the gap under the pointer with a visible insertion cue, a click/tap still adds, and a swipe still scrolls the page"
verdict: VALIDATED (winner 042b)
related: [041, 043, 044]
tags: [svelte5, attachments, pointer-events, drag-and-drop, touch, preference-order]
---

# Spike 042: Ranking — pointer drag

## What This Validates
Mouse and touch drag from the pool into a gap of the ranking and within the ranking, without breaking click-to-add, keyboard (041a) or page scrolling.

## Research
| Approach | Pros | Cons |
|---|---|---|
| a. Native HTML5 DnD (`draggable`, `dragover`, `drop`) | Zero code for ghost image; OS-level | **No touch** in Chromium (Android) — confirmed below; no styling of the drag image; `dragover` fires on the zone only |
| b. Pointer events + `setPointerCapture` + a fixed-position ghost, as `{@attach}` | One code path for mouse, pen and touch; full control of cue and threshold | Own ghost/threshold code (~120 lines); must manage `touch-action` |
| Library (`@dnd-kit` is React; `svelte-dnd-action`, SortableJS) | Batteries included | `svelte-dnd-action` is keyed + FLIP (moves focused nodes, see 041 trail 3) and owns the list; SortableJS mutates DOM behind Svelte. Neither fits position-rendered rows + our announcer |

Chosen: build both a and b on `OrderedSelection`; a library is rejected for the reason above.

## How to Run
`?v=042a` / `?v=042b` on the spike route. `node .planning/spikes/042-ranking-pointer-drag/probe.mjs` (mouse + iPhone 13 CDP touch) and `swipe-probe.mjs` (scroll control).

## What to Expect
Drag a pool item or a row's ⠿ handle; a blue line shows the gap; the dragged row dims. Clicking a pool item still appends it.

## Investigation Trail
1. Mouse: both variants drop into the right gap (pool → top, row 3 → 2), show the cue, and a following click still adds (042b swallows only the click that ends a drag).
2. Touch (CDP `Input.dispatchTouchEvent`, iPhone 13 emulation): **042a does nothing** — no dragstart, no cue. 042b drags pool → top and last → first.
3. Swipe from a pool item scrolled 0 px in both. `Input.synthesizeScrollGesture` with touch scrolls nothing even on the heading, so it was a bad control; raw touch in 10 px steps scrolls 200 px from the heading. With that control the block was real, and came from `touch-none` on the pool buttons (applied in both variants) — a swipe on the pool started a drag in 042b and nothing in 042a.
4. Policy change: on touch only the ranked rows' ⠿ handle drags (small, `touch-none`); pool items are tap-to-add. After it: swipe from pool scrolls 202 px (= control), tap adds, handle drag works.

## Results
| | 042a native | 042b pointer `{@attach}` |
|---|---|---|
| Mouse pool → gap | ✓ | ✓ |
| Mouse reorder | ✓ | ✓ |
| Click still adds after drags | ✓ | ✓ |
| Touch pool → gap | ✗ | by design tap-only |
| Touch reorder (handle) | ✗ | ✓ |
| Swipe on pool scrolls | ✓ (after fix) | ✓ (after fix) |

**Verdict: 042b**, as an attachment factory `createPointerSortable(selection, onDone)` returning `{ handle, zone, gap, draggingId }`. Drag is an enhancement on top of 041a, never the only path: a drop is announced through the same live region.

Open for the build: auto-scroll while dragging near the viewport edge (not implemented; matters only for long lists), and a long-press (dnd-kit `TouchSensor` delay) if touch drag from the pool is wanted later.
