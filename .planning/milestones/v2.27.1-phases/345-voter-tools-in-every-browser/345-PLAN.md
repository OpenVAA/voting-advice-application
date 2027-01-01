# Phase 345: Plan

**Requirements**: OPIN-01 to OPIN-03, BROW-01, BROW-02, SR-01, SR-02

## 1. Search and order in an entity's opinions

- `questionOrder.svelte.ts` holds what the comparison does now: which orders are on offer, the order in effect and the questions in it, worked out anew only when the questions, the entities, the order or the metric change, never on an answer. The comparison and the opinions both use it.
- `QuestionOrderMenu` is the comparison's menu as a component of its own, used in both places.
- `EntityOpinions` shows a row with the search field (the answer editor's) and the menu when it has the voter's answers and more than one question. An order across the categories gives each question its category's tag, as in the comparison.
- The voter's order is kept in the voter context, in memory only, so it holds for the next candidate opened. The comparison keeps its own.
- Unit tests of the order, the search, the empty message, the preview without either and a steady order while editing. One case in `perm-voter-tools.spec.ts`.

## 2. WebKit and Firefox

- Measure first: the voter's journey, results and tools specs in both engines, in the pinned Playwright container, on the stack of a normal run.
- Sort each failure: a defect of the app (fixed there), an assumption of a test about Chromium (fixed in the test), or a difference of the engine (named and left out for that engine only, with its reason).
- Keep it: opt-in projects for both engines behind `PLAYWRIGHT_OTHER_BROWSERS`, and a CI job. None joins the default run.

## 3. VoiceOver

- `voter-tools.voiceover.spec.ts` in the `voiceover` project: the names, states and announcements of the tools listed in SR-01, and where the focus lands.
- What reading the markup shows is fixed before the walk. The walk itself needs the operator's Mac; one script runs it and logs each step.

## Checks

Targeted only: the unit tests, `svelte-check`, `lint:check`, `perm-org-matching` in Chromium, and the two engines' projects. The full suite belongs to the milestone's end.
