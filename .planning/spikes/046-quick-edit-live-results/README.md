---
spike: 046
name: quick-edit-live-results
type: standard
validates: "Given the results list, when the voter changes an answer or a weight beside it, then the list moves to its new order at once, keeping scroll, focus, search and shown count, fast enough on a slow phone"
verdict: VALIDATED
related: [031, 032, 034, 047]
tags: [svelte5, flip, results, performance, a11y]
---

# Spike 046: quick edit with live results, and editing in an entity's details

Built in the real app on the default seed (80 candidates in the largest constituency, 28 opinion questions). `prototype.patch` applies to `57cf37d9a` and also holds spike 047. Run: apply it, `yarn dev`, then `node walk.cjs`, `node checks.cjs`, `node speed.cjs`. The scripts read the default seed and expect weights to be on. The patch's texts are English only.

## What works

- **Editing panel.** Not modal, so the list stays readable and usable. Desktop: a side panel with every question; the page makes room for it. Phone: a sheet with one question at a time, leaving two to three cards in view (`stepper`), or a tall sheet with every question and the top three above (`all`, `localStorage.spikeVariant`).
- **Moving list.** One keyed list with an animation as in `ResultsPreview`. One changed answer moved 49 of the 50 shown cards, so movement is the normal case, not the exception.
- **Kept across an edit:** scroll, focus, search, shown count, and in the drawer its scroll and DOM node. Reduced motion: new order, no movement.
- **In an entity's details:** each question has "Change your answer" or "Answer this" (19 of 28 were unanswered), which swaps the display for the compact row with the entity marked on it. The score at the top follows.
- **Below the minimum number of answers** the scores go and come back; panel and list stay.
- **Compact row.** One row of radio buttons for single choices and yes/no with short labels; everything else shows the answer and opens the full input.

## Speed (production build, Event Timing, processor slowed 4x)

| Candidates | Touch to painted choice, median (worst) | Touch to reordered list, median (worst) |
| --- | --- | --- |
| 80 | 72 ms (112) | 368 ms (443) |
| 640 | 80 ms (112) | 514 ms (620) |

Unslowed the list takes 80 to 87 ms. The first version took 731 ms before anything was painted, at 80 candidates (measured by a scripted click, so not strictly comparable). A profile put the cost in style, layout and measuring the cards, not in the matching (about 5 ms of 1.6 s). Three things brought it down:

1. Animate only cards that start or end in view (`flipInView`).
2. `content-visibility: auto` on each card.
3. Set the answer after the next frame, so the choice is painted first.

QUICK-05 as written (effect within 100 ms) is not met on a slow phone: the choice is, the list is not.

## For the build

- The panel must be rendered outside the results container: `content-visibility` on it makes `position: fixed` relative to the container, and the page then jumps when a choice gets focus. Use a host like `DrawerHost`.
- `EntityList` resets its page to 0 whenever `cards` changes; it must do so only when the set changes, not the order.
- `results_ranked_entity` is tracked in an effect that reads `drawerEntity`, so each edit in the drawer would send it again (read from the code, not observed). Track on opening only.
- The card is one link, so the save button is its sibling.
- The unanswered filter fixes its questions when turned on, otherwise a question vanishes as it is answered.
- The drawer's floating close button covers "Remove answer" at 390 px; the weight buttons wrap there.
- Not tried: a real phone, a screen reader, right-to-left, multi-election results.
