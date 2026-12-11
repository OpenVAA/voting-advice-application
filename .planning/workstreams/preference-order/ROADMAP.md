# Roadmap: OpenVAA

This file is the roadmap of the `preference-order` workstream (branch `feat/preference-order-question`). It holds one milestone. Phase numbers are shared across the workstreams; the highest so far is 210 (`contestant-production`, v2.18), so this milestone starts at 211.

## v2.19 Preference-Order Question Type

**Phases 211 to 216, planned, in four waves (A to D).**

**Milestone goal:** A question can ask for a ranking of its choices. Candidates answer it in the Contestant App, voters answer it in the question flow, it counts in matching when it is an opinion question, and voters see a candidate's ranking, and its comparison with their own, on the entity's page. The milestone has 25 requirements (DATA 3, MATCH 5, DB 3, INPUT 5, CAND 2, VOTER 4, DEV 3) in 6 phases.

**Sources.** `REQUIREMENTS.md` in this directory is the source of truth. The UI is settled by spikes 041 to 044 (`.planning/spikes/04{1,2,3,4}-*/README.md`): per-row move buttons as the accessible baseline, pointer-events drag (`createPointerSortable`) as an enhancement, one `OrderedSelection` class shared with the ordered multiple-choice input, and `RankingCompare` as a captioned table. The matching is settled by `research/MATCHING.md`: one subdimension per choice pair, which makes the distance the normalised Kendall tau for complete rankings and the penalty-½ distance for partial ones, with no change to distance, space, weights or `SubMatch`. The operator's decisions of 2026-12-09: the type is both opinion and info; a per-question min/max ranked count allows partial rankings, and a ranking is complete when neither is set; "Start over" appears only where a complete ranking is required. Source todo: `.planning/todos/pending/2026-11-28-preference-order-question-type.md` (GitHub issue #98).

**Standing rules, inherited by every phase below.**

- The cardinal E2E rule holds: no failing E2E test, a test that did not run counts as failed, and there is no known-flaky exemption. Within a phase, plans make targeted per-project runs (each new or rewritten test red first, then green, plus one targeted green run after the plan's last code commit); the phase's final plan, or its verification, makes one complete full-suite run judged against the last full run with the summed test-count deltas (CLAUDE.md, operator ruling of 2026-11-09). Phase 216's full run closes the milestone.
- **Baseline.** Each phase's closing full run is judged against the previous one's. The last on record is `tests/e2e-runs/215-full` (1018/1018 at `f798cb43a`), the baseline of Phase 216. (At the milestone's start it was `206-full`; the spike route and the move-icon commit it named were covered by Phase 211's closing run, and the spike route was removed in Phase 211, `f456d2cc4`.)
- Phases of one wave share one local Supabase stack, so their closing full runs are made one after the other, never at the same time.
- **Ranking questions in the base E2E dataset.** The rule was that the base dataset gains ranking questions only in Phase 216, once both apps can answer the type. Phase 213's review fix added one early, base-9 (`test-e2e-base-qu-opin-base-9-ranking`, opinion, partial, matching-neutral), which both journeys answer; Phase 216 adds the info and complete ranking and the demo template's rankings (see `v2.19-216-DISCUSSION-POINTS.md` §0 facts 2–3).
- Every user-facing string this milestone adds ships in all seven locales (`da, en, et, fi, fr, lb, sv`).
- Every new or changed surface passes the WCAG 2.1 AA axe gate.
- A guard, test or check this milestone adds counts once it has been seen failing (a negative control).
- A schema change is an appended, numbered migration, with `yarn db:types` and `yarn db:lint:sql` after it and a pgTAP test for each new refusal.
- Comment hygiene and the Svelte 5 context destructuring rule apply to every touched file. Nothing is deployed, so no backwards compatibility is owed.

**Contact with other workstreams.** v2.18 (`contestant-production`) still has Phases 207 and 210 open on its own branch. This branch was cut after Phase 206 closed and shares no open work with them.

**UI hint.** Phases 213, 214, 215 and 216 carry it.

## Phases

- [x] **Phase 211: Ranking Answers in the Data Model and Matching** - `@openvaa/data` has a preference-order question whose answers validate, format and match as the research specifies, and a party without its own ranking gets one from its candidates (DATA-01, DATA-02, DATA-03, MATCH-01, MATCH-02, MATCH-03, MATCH-04, MATCH-05) (completed 2026-12-10)
- [x] **Phase 212: Ranking Questions in the Database and Bulk Import** - The database stores ranking questions and validates ranking answers, and `app-shared`, the generated types and bulk import know the type (DB-01, DB-02, DB-03) (completed 2026-12-10)
- [x] **Phase 213: Shared Ranking Input** - One accessible ranking input, built on the `OrderedSelection` class it shares with the ordered multiple-choice input, answers a ranking question wherever a question is answered (INPUT-01, INPUT-02, INPUT-03, INPUT-04) (completed 2026-12-10)
- [x] **Phase 214: Ranking Answers in the Contestant App** - A candidate answers, changes and clears opinion and info ranking questions, with an open answer on opinion ones (CAND-01, CAND-02) (completed 2026-12-11)
- [x] **Phase 215: Ranking Questions in the Voter App** - A voter answers ranking questions, the answers move their results, and entity pages show rankings and the side-by-side comparison (VOTER-01, VOTER-02, VOTER-03, VOTER-04) (completed 2026-12-11)
- [x] **Phase 216: Ranking Questions End to End — Seed Data, Specs, Sign-off and Docs** - The demo and base E2E datasets carry ranking questions, E2E specs cover both apps, the input is signed off for axe and seven locales (its VoiceOver and touch walk deferred by operator ruling 2026-12-11), and the docs and skills describe the type (DEV-01, DEV-02, DEV-03, INPUT-05) (completed 2026-12-11)

## Parallel waves

A wave's phases have no dependency on each other and can run at the same time. A phase can start as soon as the phases on its **Depends on** line are complete; the waves are the earliest schedule when every phase takes the same time.

| Wave | Phases | Why they can run together | Overlap watched |
|------|--------|---------------------------|-----------------|
| A | 211 | Everything else needs the question class. | — |
| B | 212, 213 | 212 is the database, `app-shared`, `packages/supabase-types` and the import; 213 the frontend input components and the two question-input dispatchers. | None in files. Their closing full runs share the stack. |
| C | 214, 215 | 214 is the Contestant App's question and profile routes and its answer saving; 215 the voter's question flow, answer state, results and the entity-detail displays. | Both consume `OpinionQuestionInput`, which the contestant's opinion pages and the voter's flow share; Phase 213 owns its ranking branch so that neither phase edits it. The contestant preview renders 215's displays; 214 does not touch them. |
| D | 216 | Needs both apps able to answer and show the type. | — |

## Phase Details

### Phase 211: Ranking Answers in the Data Model and Matching
**Goal**: A ranking answer is a first-class value in the shared packages: it validates, formats and matches as `research/MATCHING.md` specifies, and nothing that matches today breaks on it.
**Wave**: A
**Depends on**: Nothing
**Requirements**: DATA-01, DATA-02, DATA-03, MATCH-01, MATCH-02, MATCH-03, MATCH-04, MATCH-05
**Success Criteria** (what must be TRUE):
  1. A `preferenceOrder` question loads into a `DataRoot` as a matchable `PreferenceOrderQuestion` with its choices and optional `min`/`max`; with neither bound set, only a ranking of every choice is a valid answer; and no existing consumer of the type guards treats it as a multiple-choice categorical question (the voter's opinion input, for one, does not render it as checkboxes) (DATA-01).
  2. A ranking is a valid answer only when its ids are unique choices of the question and their count is within the bounds; ids of choices since removed are dropped first and the rest keep their order; `[]` counts as unanswered; and `formatAnswer` gives the choice labels in rank order (DATA-02, DATA-03).
  3. The data class and the matching package's example question both encode a ranking through one `@openvaa/core` helper (one subdimension per choice pair, a single coordinate for two choices), and unit tests reproduce the research's worked distances: for a voter's A>B>C>D under Manhattan, B>A>C>D is 0.1667, D>C>B>A is 1.0 and a top-2 A>B is 0.0833, with the exhaustive Kendall (n = 4) and penalty-½ (n = 5, every top-k) property tests (MATCH-01, MATCH-02).
  4. A Likert question with a ranking question gives an overall distance of 0.2083 (0.1944 with the ranking weighted 2), a category holding only the ranking question gives one `SubMatch` of 0.1667, and the matching package's distance, space, missing-value and match code is unchanged; a voter whose ranking or multiple-choice answer normalises to all-missing gets results from their other answers instead of an error (MATCH-03, MATCH-04).
  5. A party with no answer of its own to a ranking question is matched on the Borda-count ranking of its candidates' rankings (a partial ranking that ends before the first tie, capped at the question's `max`; operator ruling on review WR-01, 2026-12-10), shown by unit tests of `imputeParentAnswers` (MATCH-05).
**Operator**: none.
**Notes**: `imputeParentAnswers` lives in `apps/frontend/src/lib/utils/matching/`, but it is a pure function that needs only the question class, so MATCH-05 sits here. The closing full run expects no test-count delta; it also covers the two uncovered commits named under § Standing rules.
**Plans**: 4 plans

Plans:
- [x] 211-01-PLAN.md — Core pairwise-encoding helper and its contract tests (MATCH-01)
- [x] 211-02-PLAN.md — `PreferenceOrderQuestion` in `@openvaa/data`: validity, bounds, guards, `formatAnswer`, `QuestionInput` placeholder (DATA-01..03)
- [x] 211-03-PLAN.md — `RankedPreferenceQuestion`, worked distances and properties, reference filter fix (MATCH-01..04)
- [x] 211-04-PLAN.md — Borda imputation for parties, closing full run (MATCH-05)

### Phase 212: Ranking Questions in the Database and Bulk Import
**Goal**: A ranking question and its answers can be stored, and the database refuses every ranking the data model would not accept.
**Wave**: B
**Depends on**: Phase 211
**Requirements**: DB-01, DB-02, DB-03
**Success Criteria** (what must be TRUE):
  1. A question of type `preferenceOrder` can be stored with its choices and optional `min`/`max`, and question settings that no ranking could satisfy (for example a `min` above the `max`) are refused, each refusal with a pgTAP test (DB-01).
  2. Saving an answer to a ranking question accepts a valid ranking and refuses one with a duplicate id, an id that is not a choice of the question, or a count outside the bounds; each refusal has a pgTAP test seen failing first (DB-02).
  3. `app-shared`'s stored-answer schema and the regenerated `packages/supabase-types` know `preferenceOrder`, and a bulk import of ranking questions succeeds on a local database (DB-03).
  4. The change is one appended migration, and `yarn db:types` and `yarn db:lint:sql` pass on the applied database.
**Operator**: none.
**Plans**: 2 plans

Plans:
- [x] 212-01-PLAN.md — Enum label, settings and answer validation, migration 00026, pgTAP, types, dev-seed (DB-01..03)
- [x] 212-02-PLAN.md — Provider bounds lift, app-shared, dev-seed on the shared bounds rule, closing full run (DB-03)

### Phase 213: Shared Ranking Input
**Goal**: A user can rank a question's choices with a pointer, touch, keyboard or screen reader through one input, which both apps reach through their existing question inputs.
**Wave**: B
**Depends on**: Phase 211
**Requirements**: INPUT-01, INPUT-02, INPUT-03, INPUT-04
**Success Criteria** (what must be TRUE):
  1. A user ranks a choice by tapping it or pressing Enter on it in the pool, reorders the ranking with each row's Move up and Move down buttons, and drags rows and pool items with a mouse or pen; on touch a ranked row drags by its handle, a tap on a pool item adds it, and a swipe that starts on the pool scrolls the page. Every drag has a button equivalent (INPUT-01).
  2. Each action is announced as "Added X at rank N of M. K left to rank.", "Moved X to rank N of M." or "Removed X from the ranking.", and after every action, the last add and a removal included, focus is on a control of the input, never on the page body (INPUT-02).
  3. Where the question allows a partial ranking, each ranked row has a remove button; where it requires a complete one, there is no remove button and a "Start over" button clears the ranking (INPUT-03).
  4. The ordered multiple-choice input and the ranking input run on one `OrderedSelection` class; the existing `Input` select-multiple, reorder and keyboard tests pass without edits, and targeted runs of the Contestant App projects that answer ordered multiple-choice questions are green (INPUT-04).
  5. A ranking question renders the ranking input with its choices and bounds in the Contestant App's info input (`QuestionInput`) and in the opinion input both apps share (`OpinionQuestionInput`), never the multiple-choice checkboxes or the unsupported-question message (INPUT-01).
**Operator**: none.
**Notes**: The spike's `orderedSelection.svelte.ts` moves into `apps/frontend/src/lib/` (spike 043), and the input renders rows by position, not keyed, so the focused control never moves (spike 041). The pool items use the project `Button`, not `btn-outline`, which has no border under the themes (spike 044). This phase owns the ranking branch of `OpinionQuestionInput` so that Phases 214 and 215 can run in parallel.
**Plans**: 3 plans

Plans:
- [x] 213-01-PLAN.md — `OrderedSelection` into `lib`, select-multiple rebuilt on it (INPUT-04)
- [x] 213-02-PLAN.md — `RankingInput`: buttons, keyboard, drag, announcements, focus, 7 locales, probes (INPUT-01..03)
- [x] 213-03-PLAN.md — `Input` ranking kind, `QuestionInput` and `OpinionQuestionInput` dispatch, docs, closing full run (INPUT-01..04)
**UI hint**: yes

### Phase 214: Ranking Answers in the Contestant App
**Goal**: A candidate can give, keep and change their ranking on every question that asks for one, as they do for any other question.
**Wave**: C
**Depends on**: Phase 211, Phase 212, Phase 213
**Requirements**: CAND-01, CAND-02
**Success Criteria** (what must be TRUE):
  1. A candidate can rank, re-rank and clear an opinion ranking question on its question page and in the questions overview, and on returning, or after a reload, sees the ranking they saved; a cleared question shows as unanswered (CAND-01).
  2. The same holds for an info ranking question among the candidate's info questions, and the candidate's progress and the preview's every-question-answered check count a ranking question as answered only while it holds a valid ranking (CAND-01).
  3. A candidate can add, change and remove an open answer on a ranking opinion question, saved with the ranking as on any other opinion question (CAND-02).
**Operator**: none.
**Plans**: 2 plans

Plans:
- [x] 214-01-PLAN.md — The store keeps a stored deletion, the autosave stages `null`, and the overview and the question page clear a ranking (CAND-01, CAND-02)
- [x] 214-02-PLAN.md — The profile's info ranking, progress/preview and open-answer tests, `contestant-journey` step 18.8, and the phase's full run (CAND-01, CAND-02)

**UI hint**: yes

### Phase 215: Ranking Questions in the Voter App
**Goal**: A voter's ranking counts in their results, and a voter can read a candidate's ranking, and how it compares with their own, on the entity's page.
**Wave**: C
**Depends on**: Phase 211, Phase 212, Phase 213
**Requirements**: VOTER-01, VOTER-02, VOTER-03, VOTER-04
**Success Criteria** (what must be TRUE):
  1. A voter can rank, change, skip and clear a ranking opinion question in the question flow; clearing deletes the answer rather than storing `[]`, so the question counts as unanswered, including toward the answers needed before results (VOTER-01).
  2. A voter's ranking moves their results: with all else equal, a candidate who ranked as the voter did scores higher than one who ranked in reverse, and a party without its own answer is scored on its candidates' combined ranking (VOTER-02).
  3. On an entity's page, and in the Contestant App's preview, which shows the same page, a ranking info answer reads as an ordered list of the choice labels followed by the choices it leaves unranked (VOTER-03).
  4. On an entity's opinions, a ranking question shows the entity's ranking and the voter's side by side as a captioned table: rank numbers on the left, the entity on the left and the voter on the right under the headings the Likert display uses, and a rank where both chose the same item as one cell spanning both sides whose text names both sides to a screen reader (VOTER-04).
**Operator**: none.
**Notes**: `RankingDisplay` and `RankingCompare` were copied from the spike stash `.planning/spikes/044-preference-order-demo/source/`; the spike route itself had already been removed in Phase 211 (`f456d2cc4`), so this phase removed nothing from `routes/`.
**Plans**: 2 plans

Plans:
- [x] 215-01-PLAN.md — `RankingDisplay` and `RankingCompare` in `lib`, two strings in 7 locales, the jsdom axe helper (VOTER-03, VOTER-04)
- [x] 215-02-PLAN.md — Entity opinions, info answers and preview show rankings, the matching test, `voter-journey` deletion and comparison checks, the phase's full run (VOTER-01..04)
**UI hint**: yes

### Phase 216: Ranking Questions End to End — Seed Data, Specs, Sign-off and Docs
**Goal**: Ranking questions are part of the data every developer and every test run sees, both apps are proven end to end on them, and the input is signed off for accessibility and documented.
**Wave**: D
**Depends on**: Phase 214, Phase 215
**Requirements**: DEV-01, DEV-02, DEV-03, INPUT-05
**Success Criteria** (what must be TRUE):
  1. `yarn db:reset-with-data` and the base E2E dataset each include ranking questions, opinion and info, covering a partial and a complete ranking, with generated answers that are valid rankings; every existing project on the base dataset is green, with its expectations updated, red first, wherever the new questions change their meaning (DEV-01).
  2. E2E specs cover a candidate ranking, reordering and saving a ranking question and finding it on return, and a voter answering one, seeing its effect on the results and seeing the comparison on an entity's page; each new test is seen red first, then green (DEV-02).
  3. The axe scan family reaches the ranking input on the voter's question page and the Contestant App's question page, and the ranking displays on an entity's page, with no violation and no raw translation key; every string of the input and the displays exists in all seven locales (INPUT-05).
  4. **Needs the operator** (end of phase): ranking, reordering, removing or starting over, and the comparison table are walked with VoiceOver on macOS and on iOS; the walk is recorded and every finding is fixed and pinned by a test or a scan (INPUT-05).
  5. The docs site, the `data` and `matching` skills and `packages/matching/README.md` describe the type, its pairwise encoding and partial rankings, and say that a top-k question with a small k has a compressed distance range whose weight an operator may raise (DEV-03).
**Operator**: one sitting at the end of the phase: the VoiceOver walk on macOS and iOS. The agent prepares a walk script and the seeded instance beforehand and fixes the findings after it.
**Notes**: Adding ranking questions to the base dataset changes what its projects see (question counts, match percentages, the scanned pages, and the opt-in visual baselines, which are regenerated in the pinned container). This phase's full run closes the milestone.
**Plans**: 4 plans

Plans:
- [x] 216-01-PLAN.md — Wave 1: base info ranking, demo rankings (default template), voter/contestant journey pins, testIds, targeted runs (DEV-01, DEV-02)
- [x] 216-02-PLAN.md — Wave 2: voter-journey "ranking matching" score proof; contestant profile info ranking and preview rankings (DEV-02)
- [x] 216-03-PLAN.md — Wave 2: docs pages, matching README and data/matching skills for ranking questions (DEV-03)
- [x] 216-04-PLAN.md — Wave 3: four ranking axe scan entries, locale inventory, VoiceOver walk script, requirements, closing full run 216-full (INPUT-05)
**UI hint**: yes

## Operator touchpoints

| Wave | Phase | Touchpoint | Kind | When in the phase |
|------|-------|-----------|------|-------------------|
| D | 216 | VoiceOver walk of the ranking input and the comparison on macOS and iOS (INPUT-05) | Manual session | Deferred by operator ruling 2026-12-11 to a follow-up that automates it (`.planning/todos/pending/2026-12-11-automate-the-ranking-question-voiceover-and-touch-walk.md`) |

Waves A to C need no operator beyond the routine approvals of the GSD workflow.

## Coverage

Every requirement of `REQUIREMENTS.md` is mapped to exactly one phase: 25 of 25.

| Phase | Wave | Requirements | Count |
|-------|------|--------------|-------|
| 211 | A | DATA-01, DATA-02, DATA-03, MATCH-01, MATCH-02, MATCH-03, MATCH-04, MATCH-05 | 8 |
| 212 | B | DB-01, DB-02, DB-03 | 3 |
| 213 | B | INPUT-01, INPUT-02, INPUT-03, INPUT-04 | 4 |
| 214 | C | CAND-01, CAND-02 | 2 |
| 215 | C | VOTER-01, VOTER-02, VOTER-03, VOTER-04 | 4 |
| 216 | D | DEV-01, DEV-02, DEV-03, INPUT-05 | 4 |
| Total | | | 25 |

Placement notes:

- **DEV-01 sits in Phase 216, not with the backend.** The base dataset may gain a ranking question only once both apps can answer it (§ Standing rules), and the demo template follows in the same phase so that `yarn db:reset-with-data` never shows a question an app cannot answer. DEV-02's specs need that dataset, so they sit there too.
- **INPUT-05 sits in Phase 216.** Its route-level axe scan reaches the input only once the base dataset carries ranking questions, and its VoiceOver walk needs both apps' screens. Phase 213 still meets the standing axe and seven-locale rules for what it builds.
- **The dispatch to the ranking input is Phase 213's.** `OpinionQuestionInput` serves both the contestant's opinion pages and the voter's flow; giving its ranking branch to 213, which therefore depends on 211, lets 214 and 215 run in parallel without editing the same file.
- **MATCH-05 sits in Phase 211** although its file is in `apps/frontend`: it is a pure function with unit tests, its effect in the results is observed in Phase 215 (criterion 2).
- **Research open questions are settled by the requirements:** unknown ids are dropped (DATA-02), party imputation is in this milestone (MATCH-05), the top-k weight is documentation (DEV-03), and the "agree on X of Y" summary is a Future Requirement.

## Progress

| Phase | Wave | Plans Complete | Status | Completed |
|-------|------|----------------|--------|-----------|
| 211. Ranking Answers in the Data Model and Matching | A | 4/4 | Complete | 2026-12-10 |
| 212. Ranking Questions in the Database and Bulk Import | B | 2/2 | Complete | 2026-12-10 |
| 213. Shared Ranking Input | B | 3/3 | Complete | 2026-12-10 |
| 214. Ranking Answers in the Contestant App | C | 2/2 | Complete | 2026-12-11 |
| 215. Ranking Questions in the Voter App | C | 2/2 | Complete | 2026-12-11 |
| 216. Ranking Questions End to End — Seed Data, Specs, Sign-off and Docs | D | 4/4 | Complete (INPUT-05's VoiceOver and touch walk deferred by operator ruling 2026-12-11) | 2026-12-11 |
