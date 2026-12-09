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
