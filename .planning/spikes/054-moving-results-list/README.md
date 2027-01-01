---
spike: 054
idea: voter-compare
name: moving-results-list
workstream: voter-compare
type: standard
validates: "Given 80 and 640 candidates, when an answer changes, then the cards slide to their new places as in the quick results, also on a processor slowed 4x, with scroll and the number shown kept"
verdict: VALIDATED
related: [046, 048, 052, 053]
tags: [svelte5, flip, results, performance, test-bed]
---

# Spike 054: the moving results list

Phase 338, R18. The cards can slide, and **the list does not need to be virtualised**. `EntityList` has had `animate:flip` all along; a fault keeps it from ever starting.

After the first look (operator, 2026-12-30): "The results spike is good", then:

> Actually, for results, slide the missing slides on/off screen at the bottom as that's where they logically should be.

## The fault

`EntityList` fills `pages`, a `$state`, in an `$effect`. In the real app each changed answer then took the inner keyed `{#each}` through Svelte's `reconcile` twice within one update, though the effect ran once. The first pass measures the cards and moves them. The second measures them where they now are, before the animations of the first have started. FLIP then finds no distance: 0 animations.

With `pages` as a `$derived` there is one pass and the cards slide. Measured on the real results page (`real-app.cjs`), by swapping the served module in the test browser only: 29 of 50 cards animated, against 0. The unmodified `EntityList` shows the same fault in this test bed.

Why Svelte 5.57.1 goes over the inner list twice was not followed further.

## How to run

`./run.sh` serves it on http://localhost:5203. `./build.sh` makes `dist/index.html`; `node checks.cjs` checks and times it, `node midmove.cjs` answers again in the middle of a move. `real-app.cjs` needs `yarn dev`.

## What to expect

Your answers at the left, the list at the right, with the app's own cards, answer inputs and matching. Change an answer and the cards slide. "List: as today" shows the fault.

## Speed

Production build of the test bed, 390 px, processor slowed 4x, medians of 5 presses. It is a small page, so these compare the lists with each other; they are not the app's own times, for which see spike 046 and phase 332.

| Candidates | List | Change to new order | Longest frame of the move | Animations started |
| --- | --- | --- | --- | --- |
| 80 | today | 61 ms | 18 ms | 0 |
| 80 | fixed, all cards move | 77 ms | 21 ms | 56 |
| 80 | fixed, cards in view | 68 ms | 18 ms | 16 |
| 640 | today | 96 ms | 18 ms | 0 |
| 640 | fixed, all cards move | 115 ms | 20 ms | 70 |
| 640 | fixed, cards in view | 97 ms | 19 ms | 45 |

Animating only the cards in view before or after costs next to nothing. The counts include those of 1 ms for cards out of view. Virtualising would lose the page's own scroll, find in page and links into the list, for no gain here: 50 cards are shown at a time and `content-visibility` skips those out of view.

## Found

- With 80 candidates one answer brought 20 cards from below the first 50 into them. They are new nodes. They rank below those shown, so they come from below the bottom of the screen, and those that drop out go there (operator, 2026-12-30, see below).
- Groups of 50 make a card that crosses from one group to another a new node too, once "Show more" was pressed. One keyed list avoids that.
- A second answer in the middle of a move is smooth: no card steps further between two frames than in an undisturbed move (185 px against 196).
- Scroll and the number shown are kept. With reduced motion nothing moves.

Not tried: a real phone, Safari, Firefox, and the fix in the built app.

- **Only a new order sends cards over the edge.** After a filter, a search or "Show more" the cards that come or go do so at once, though those that stay may slide.
- **Never give `duration: 0` to a card that leaves.** In Svelte 5.57.1 `pause_effects` files the cards whose outro ends at once as still pending when others in the same change take time, and then removes none of them: 73 cards stood in the page instead of 50. 1 ms avoids it. The checks count the cards after each change.

## For the build

- `pass` in `src/List.svelte` is the way in and out: `fly` from and to `innerHeight - rect.top`, in the time of the move.
- `EntityList.svelte`: derive the shown cards, one keyed `{#each}` over them, `currentPage` reset only when the set of candidates changes. "Show more" then scrolls to the first new card instead of the page's element, which its tests may name.
- `DELAY.lg` (450 ms), as `TopMatches` has; today it is `DELAY.md`.
- Animate only what is in view before or after (`move` in `src/List.svelte`).
- A test that fails today: after a changed answer some card has a running animation. The existing tests look at the order alone, which is why this went unseen.
