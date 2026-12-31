# Roadmap: OpenVAA

This file is the roadmap of the `voter-compare` workstream (branch `claude/project-thread-si2b8h`). Phase numbers are shared across the workstreams; **330 to 339 are reserved for this workstream's v2.27** (310 to 329 are v2.26's, `security-audit`).

## Milestones

- 📋 **v2.27 Voter App — Answering and Comparison** — Phases 330-338 (started 2026-12-28)

## Phases

- [x] **Phase 330: Spikes** — quick edit with a live list, editing in the details, comparison, sorting and pins
- [x] **Phase 331: Settings, One Question Component and Editing in the Details**
- [x] **Phase 332: Editing Answers in the Results**
- [x] **Phase 333: Bookmarks**
- [x] **Phase 334: Comparison**
- [x] **Phase 335: Selection and Returning Voter** — the three backlog items
- [ ] **Phase 336: Two Columns** — spiked, then built, once the rest works
- [x] **Phase 337: Milestone Close** — tests into the canonical suite, full E2E run, docs, translations, review
- [x] **Phase 338: Review Round of PR 1041** — the operator's findings from trying the build, with two spikes

331 comes first. 332 and 333 need only 331 and could change places; 334 needs both 331 and 333. 335 depends on nothing here.

## Phase Details

### Phase 330: Spikes
**Goal**: The operator chooses from things that run. **Done** 2026-12-29: spikes 046, 047 and 048, twelve rounds of the test bed.

### Phase 331: Settings, One Question Component and Editing in the Details
**Goal**: A voter edits any answer in an entity's opinions, on the component that the later phases reuse.
**Depends on**: 330
**Requirements**: SET-01 to SET-03, EDIT-01 to EDIT-06, COMP-03 (the pins and the opinions)
**Plans**: 6 (`phases/331-question-component-and-details/`)
**Success Criteria**:
  1. The seven settings are in the Admin App in one group, stored, documented, and answered by one resolver.
  2. A tap on an answer in the opinions opens it, unanswered ones too; the score at the top follows, and the drawer keeps its place, scroll and focus.
  3. A pinned question stands first in every entity's opinions, and after a reload if the answers are saved.
  4. With `answerEditing.inEntityDetails` and `questions.allowPinning` off, the opinions only show.

### Phase 332: Editing Answers in the Results
**Goal**: A voter changes many answers from the results and sees what it does to the best matches.
**Depends on**: 331
**Requirements**: QUICK-01 to QUICK-05
**To build**:
  - An `editAnswers` action in the top bar's settings, shown by the results layout, and its icon button.
  - The drawer, through `DrawerHost`: `TopMatches` in one row (type of the tab in view), "Unanswered", the question list in `compact` form with the questions of the election and type in view. Dragged down to one question on a phone.
  - The answer is set after the next frame, `EntityList` keeps its page when only the order changes, `results_ranked_entity` is sent only when a drawer opens (spike 046).
**Success Criteria**:
  1. Edits below the minimum number of answers bring the results as soon as it is reached.
  2. Filters, search, number shown and scroll position are the same after the drawer closes.
  3. QUICK-05 is measured on a production build slowed four times.

### Phase 333: Bookmarks
**Goal**: A voter collects parties and candidates and takes the list along.
**Depends on**: 331 (settings)
**Requirements**: SAVE-01 to SAVE-04
**To build**:
  - A `bookmarkState` in the voter context, kept with the answers by `answerSaving.persisted`: nomination ids in the order added.
  - A `BookmarkButton` right of the score. The card is one link, so the button is its sibling, over room the card leaves for it. Not on the cards inside a party's card, whose own details have it.
  - A `bookmarks` action in the top bar, shown in the results where the question pages have the results button, with the number of bookmarks. The pages of the bookmarks show the results button in its place.
  - The page of bookmarks, `(located)/bookmarks`, and its menu item: by election, removable, copied, shared or mailed. It says how many are of other elections or constituencies than those selected, since their nominations are not loaded.
**Success Criteria**:
  1. The header fits at 320 px with all its icons, in the longest language.
  2. A bookmark survives a reload only if the voter's answers do.

### Phase 334: Comparison
**Goal**: A voter compares what is bookmarked, question by question.
**Depends on**: 331, 333
**Requirements**: COMP-01, COMP-02, COMP-03 (the comparison), COMP-04, COMP-05
**To build**: `(located)/bookmarks/compare` on the question list in `default` form with several entities, in the "Mixed" layout; `RankingCompare` for any number of columns; the row of pictures; basic information; comments; sort orders. "One column each" is built only if the operator asks for it.
**Success Criteria**:
  1. As in the test bed at 320 px and on a desktop, by keyboard, with axe finding nothing.
  2. Entities of several elections or types are compared in groups, each with its own questions.

### Phase 335: Selection and Returning Voter
**Goal**: The choice of categories stays with the answers, and a returning voter knows that both are in use.
**Requirements**: BACK-01 to BACK-03

### Phase 336: Two Columns
**Goal**: On a wide screen the results stay in view while something is open.
**Depends on**: 331-334 built
**Requirements**: WIDE-01 to WIDE-03
**Built** as in spike 052, with the decisions in `phases/336-two-columns/336-CONTEXT.md`: `Layout` takes the two drawer hosts of its app and stands them beside `main`, and `DrawerHost` is a modal drawer or a column as there is room. No setting: room alone decides.
**Success Criteria**:
  1. From 900 px anything that opens in the drawer stands beside the page, which stays usable; below that it is the drawer it was.
  2. The page is not remounted, the pressed card keeps its height on the screen, and the focus goes to the column and back.
  3. Both results-navigation invariants of `CLAUDE.md` hold.

### Phase 337: Milestone Close
**Depends on**: 331-336
**Success Criteria**:
  1. The full E2E suite is green with the new specs in it. Until here, only targeted runs and throwaway specs (operator ruling, 2026-12-18).

### Phase 338: Review Round of PR 1041

**Goal:** The operator's findings from trying pull request #1041 on 2026-12-30 are fixed, and the two spikes give the operator something to choose from.
**Requirements**: R10 to R22 in `REQUIREMENTS.md`
**Depends on:** Phase 337
**Plans:** one, `phases/338-review-round-of-pr-1041/338-PLAN.md`

The screenshots are in `shots/` there. Spikes: 053 (Button, R11) and 054 (the moving list, R18), both approved on 2026-12-30, and 055 (match scores that turn like a wheel, R22), built before the operator's verdict on his ruling that it must not block, and approved on 2026-12-30 with his settings: straight to the new digit, 450 ms.

### Phase 339: Bookmarks and Comparison as One Page

**Goal:** A voter goes between the list of bookmarks and their comparison without losing their place.
**Requirements**: R25 in `REQUIREMENTS.md`
**Depends on:** Phase 338
**Plans:** one, `phases/339-bookmarks-and-comparison-as-one-page/339-PLAN.md`
