# Requirements: v2.27.1 Voter Tools — Opinions, Browsers and Screen Readers

**Defined:** 2026-12-31
**Workstream:** `voter-compare`
**Base:** `akita-ship-wip` at `662729876`, which holds v2.27.

**Goal:** the voter tools of v2.27 are complete where the questions of one candidate or party are read, and are shown to work outside Chromium and with a screen reader.

**Operator's request, 2026-12-31:** "start a new phase with at least these: Searching and sorting the questions inside a candidate's or party's opinions was not built, so that to-do stays open. Safari, Firefox and screen readers are untested."

## Requirements

- [x] **OPIN-01**: A voter searches the questions of an entity's opinions by their text, and is told when nothing matches.
- [x] **OPIN-02**: A voter orders them by category, by disagreement with themselves, or by importance where weights are on. The order holds while an answer is edited, and from one entity to the next.
- [x] **OPIN-03**: Pinned questions come first in every order and stay subject to the search. The Contestant App's preview has neither control.
- [x] **BROW-01**: The browser tests of the voter's journey, results, bookmarks and comparison pass in WebKit, the engine of Safari, and in Firefox, or each difference is explained and accepted.
- [x] **BROW-02**: The voter tools stay covered in both engines, without a longer default run.
- [x] **SR-01**: The voter tools are walked with VoiceOver: editing answers in the results and in the opinions, the order and the search, bookmarking and the comparison.
- [x] **SR-02**: What the walk finds is fixed.

## Out of scope

NVDA and JAWS (no Windows machine in reach), a real phone, right-to-left text, the search on the contestant's own question overview.

## Assumptions, which stand unless the operator overrules them

- **B1** The controls have no setting of their own.
- **B2** The orders and their names are the comparison's, so there are no new texts to translate.
- **B3** WebKit and Firefox on Linux stand for Safari and Firefox on the desktop. Safari itself is only met in the VoiceOver walk's headed WebKit on a Mac.
- **B4** VoiceOver runs only on a Mac with the local stack, so the walk is written here and run on the operator's Mac.

## Traceability

All in phase 345.
