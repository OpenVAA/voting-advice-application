---
spike: 055
idea: voter-compare
name: rotating-match-scores
workstream: voter-compare
type: comparison
validates: "Given a changed answer, when a match score changes, then its digits turn to the new number as on a wheel, in the results list, the quick results and an entity's page, while the cards slide"
verdict: VALIDATED
related: [046, 054]
tags: [svelte5, results, motion, test-bed]
---

# Spike 055: match scores that turn like a wheel

Phase 338, R22:

> When the scores change, rotate the numbers as on a wheel

It works in all three places while the cards slide, and costs little. The operator chose from the test bed on 2026-12-30: on a wheel, each digit straight to the new one, 450 ms with the cards, in all places. The app has these.

## How to run

`./run.sh` serves it on http://localhost:5204. `./build.sh` makes `dist/index.html`; `node checks.cjs` checks and times it; `node shots.cjs wheel step` holds a turn still and takes pictures.

## What to expect

Your answers at the left; the quick results in both layouts, one candidate's header and the results list beside them, all with the app's own cards and matching. Change an answer.

- **Digits**: on a drum that bends away (default), or on a flat strip.
- **A digit goes**: straight to the new one, all wheels the same way, up when the score rises (default); on through its own digits; or through every number between, so the last digit goes round and round.
- **Time**: 450 ms with the cards (default); 700 ms, which lands after them; a second; or once the cards have landed.

## How it works

`rollNumber` in `src/roll.ts`. The score's own text changes at once and stays, unseen for the time of the turn. A layer over it, hidden from assistive technology, shows the wheels, whose digits CSS draws from an attribute. So the page's text is the true score at every frame: a screen reader, find in page and the browser tests never meet a digit that turns past. With no turn there is no layer and nothing is paid.

## Found

- **No state is written.** The turn is started by an effect of `MatchScore` that only touches the page, so the list keeps its one pass and its cards slide (spike 054).
- A second answer in the middle of a turn goes on from where the wheels are.
- A place that is new or gone (9 to 10, 100 to 99) is a blank on its wheel.
- `MatchScore` gets tabular numbers, so that every digit is as wide as its wheel.
- Scores out of view do not turn. With reduced motion none do.
- A card that is new to the list has no earlier score, so it slides in with its score still.
- Speed, 390 px, processor slowed 4x: the frame with the new order takes 5 to 15 percent longer than without turning, and the frames after it stay near 60 a second.

Not tried: a real phone, Safari, Firefox.

## For the build

- `rollNumber` in the utilities, called by `MatchScore.svelte`, no new prop: every place that shows a changing score has it.
- The rings of the category scores move already and stay as they are.
- Unit tests for 9 to 10, 100 to 99, a turn within a turn, and removal in the middle of one.
