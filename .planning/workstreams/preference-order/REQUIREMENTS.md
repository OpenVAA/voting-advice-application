# Requirements: v2.19 Preference-Order Question Type

**Workstream:** `preference-order` · **Defined:** 2026-12-09 · **Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.

**Milestone goal:** a question can ask for a ranking of its choices. Candidates answer it in the Contestant App, voters answer it in the question flow, it counts in matching when it is an opinion question, and voters see a candidate's ranking, and its comparison with their own, on the entity's page.

**Settled inputs:**
- UI: spikes 041–044 (`.planning/spikes/04{1,2,3,4}-*/README.md`): per-row move buttons as the accessible baseline, pointer-events drag as an enhancement (`createPointerSortable`), one `OrderedSelection` class shared with the ordered multiple-choice input, `RankingCompare` as a table with a caption and both-sides text on shared ranks.
- Matching: `research/MATCHING.md`: pairwise subdimensions (±0.5 per choice pair, unranked–unranked pairs neutral, ranked above unranked), equal to normalised Kendall tau for complete rankings and Fagin's penalty-½ distance for partial ones; no change to distance, space, weights or `SubMatch`.
- Operator decisions (2026-12-09): the type is both opinion and info; partial rankings by a per-question min/max ranked count, complete when neither is set; "Start over" only where a complete ranking is required.

Source todo: `.planning/todos/pending/2026-11-28-preference-order-question-type.md` (GitHub issue #98).

## v1 Requirements

### Data model (DATA)

- [x] **DATA-01**: `@openvaa/data` has a `PreferenceOrderQuestion` (`QUESTION_TYPE.PreferenceOrder`, answer `Array<Id>`) with choices and optional `min`/`max` ranked counts; with neither set, a valid answer ranks every choice
- [x] **DATA-02**: An answer is valid only if its ids are unique choices of the question and their count is within the question's bounds; ids of choices since removed are dropped and the rest keep their order; `[]` is unanswered
- [x] **DATA-03**: A ranking answer formats as text (ordered list of choice labels) wherever answers are formatted

### Matching (MATCH)

- [x] **MATCH-01**: An opinion ranking question maps to one subdimension per choice pair as `research/MATCHING.md` specifies, through one encoding helper in `@openvaa/core` that `data` and `matching` both use
- [x] **MATCH-02**: The voter–entity distance on a ranking question equals the normalised Kendall tau distance for complete rankings and the penalty-½ distance for partial ones, proven by unit tests with the research's worked numbers
- [x] **MATCH-03**: A ranking question counts as one question in the overall match and appears as one `SubMatch`, with no change to distance, space or weighting code
- [x] **MATCH-04**: A voter answer that normalises to all-missing drops the question from matching instead of throwing (also fixes the same crash for multiple-choice answers)
- [x] **MATCH-05**: A party without its own answer to a ranking question gets one imputed from its candidates' rankings (Borda count), not full disagreement

### Backend (DB)

- [x] **DB-01**: The database accepts `preferenceOrder` as a question type, with its choices and min/max validated in the question's settings
- [x] **DB-02**: The answer validation accepts a valid ranking and refuses duplicates, unknown ids and counts outside the bounds; each refusal has a pgTAP test
- [x] **DB-03**: The stored-answer schema in `app-shared` and the generated database types know the type; bulk import accepts ranking questions

### Ranking input (INPUT)

- [x] **INPUT-01**: A shared ranking input lets a user rank choices by tapping or pressing Enter on a pool item, reorder with per-row Move up / Move down buttons, and drag rows and pool items with mouse, pen or touch; drag is never the only way
- [x] **INPUT-02**: Every action is announced ("Added X at rank N of M. K left to rank.", "Moved X to rank N of M.", "Removed X from the ranking.") and focus never falls to the page body
- [x] **INPUT-03**: Where the question allows a partial ranking, each ranked row has a remove button; where it requires a complete one, a "Start over" button clears the ranking
- [x] **INPUT-04**: The ordered multiple-choice input and the ranking input share one `OrderedSelection` class; the existing ordered multiple-choice behaviour and its tests are unchanged
- [ ] **INPUT-05**: The ranking input passes the axe WCAG 2.1 AA scan and works with VoiceOver on desktop and touch; all its strings are localized
  - Open: the axe half (route-level scans of both apps' ranking input, the comparison table and the preview's ranking, in both themes) and the seven-locale half are met in Phase 216; the VoiceOver and touch walk awaits the operator (`phases/216-…/216-VOICEOVER-WALK.md`).

### Contestant App (CAND)

- [x] **CAND-01**: A candidate can answer, change and clear a ranking question (opinion or info) in the Contestant App, and the answer is saved and shown again on return
- [x] **CAND-02**: A ranking opinion question takes an open answer like other opinion questions

### Voter App (VOTER)

- [x] **VOTER-01**: A voter can answer, change, skip and clear a ranking opinion question in the question flow; clearing deletes the answer rather than storing `[]`
- [x] **VOTER-02**: A voter's ranking answers affect their results through matching
- [x] **VOTER-03**: On an entity's page, a ranking info answer shows as an ordered list with the choices it does not rank
- [x] **VOTER-04**: On an entity's opinions, a ranking question shows the entity's and the voter's rankings side by side (entity left, voter right, rank numbers on the left, shared ranks spanning both), as a captioned table whose shared cells name both sides to screen readers

### Data, tests and docs (DEV)

- [x] **DEV-01**: `@openvaa/dev-seed` generates ranking questions and answers in the default template and the E2E base dataset
- [x] **DEV-02**: E2E specs cover a candidate answering a ranking question and a voter answering one and seeing the comparison
- [x] **DEV-03**: The docs site, the `data` and `matching` skills and the matching README describe the type, its encoding, partial rankings, and that a top-k question with small k has a compressed distance range whose weight an operator may raise

## Future Requirements

- Per-subdimension weights in `MatchingSpace`, to weight the top of a ranking more than the bottom
- Long-press drag from the pool on touch, and auto-scroll while dragging near the viewport edge
- An "agree on X of Y pairs" summary in the comparison
- A voter filter on a ranking question

## Out of Scope

- An Admin App question editor: questions arrive by import and seeding; there is no question editor to extend
- Grab-mode keyboard reordering (spike 041b): the move buttons are the accessible baseline; Alt+↑/↓ may come later
- Native HTML5 drag and drop (spike 042a): no touch support

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| DATA-01 | Phase 211 | Complete |
| DATA-02 | Phase 211 | Complete |
| DATA-03 | Phase 211 | Complete |
| MATCH-01 | Phase 211 | Complete |
| MATCH-02 | Phase 211 | Complete |
| MATCH-03 | Phase 211 | Complete |
| MATCH-04 | Phase 211 | Complete |
| MATCH-05 | Phase 211 | Complete |
| DB-01 | Phase 212 | Complete |
| DB-02 | Phase 212 | Complete |
| DB-03 | Phase 212 | Complete |
| INPUT-01 | Phase 213 | Complete |
| INPUT-02 | Phase 213 | Complete |
| INPUT-03 | Phase 213 | Complete |
| INPUT-04 | Phase 213 | Complete |
| INPUT-05 | Phase 216 | Partial — axe and locales met (216); VoiceOver walk deferred by operator ruling 2026-12-11 to a follow-up that automates it (216-VOICEOVER-WALK.md) |
| CAND-01 | Phase 214 | Complete |
| CAND-02 | Phase 214 | Complete |
| VOTER-01 | Phase 215 | Complete |
| VOTER-02 | Phase 215 | Complete |
| VOTER-03 | Phase 215 | Complete |
| VOTER-04 | Phase 215 | Complete |
| DEV-01 | Phase 216 | Complete |
| DEV-02 | Phase 216 | Complete |
| DEV-03 | Phase 216 | Complete |
