# Requirements: v2.27 Voter App — Answering and Comparison

**Defined:** 2026-12-28
**Workstream:** `voter-compare` (branch `claude/project-thread-si2b8h`)
**Base:** `akita-ship-wip` at `e92228db0`, which holds v2.20 (weights, live top results), v2.25 and the voter's choice about saving answers (#1028).
**Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.

**Goal:** a voter who has reached the results keeps working with them: changes and adds answers anywhere they are shown, sees the effect at once, saves the parties and candidates that interest them, and compares those question by question.

**Operator's request, 2026-12-28:**

- **R1** A "cart" of parties and candidates, with their nominations, that is easy to copy or perhaps to send to one's email.
- **R2** Answers and weights are editable where opinion questions are displayed, the unanswered ones included.
- **R3** Quick edit of answers and weights in the results, as in Wahl-O-Mat, with the results following in more or less real time. Spiked first.
- **R4** Comparison of the entities in the cart, or otherwise selected, probably on the compact question view of R3. How to sort it, and "sticky" questions shown first there, in an entity's opinions and perhaps on the result cards, are spiked.
- **R5** Backlog items are looked through first.

**Operator's additions for the build, 2026-12-29:**

- **R6** The bookmark button stands to the right of the match score, on the cards and in the header of an entity's details.
- **R7** In the results view the app's header has an icon for the bookmarks, in the place of the results button, and one for editing the answers. The second place is for now; the right one is found later.
- **R8** App settings switch on: bookmarks, comparison, sticky questions, editing answers in the results, the results preview while doing so, editing in an entity's opinions, editing in the comparison.
- **R9** Later, once the rest is built, planned and spiked: two columns where there is room. The results list moves to the left while a drawer is open at the right, and editing the answers then relies on the list instead of the quick results.
- The test bed's defaults (spike 048, rounds 1 to 12) are the design.

**Operator's findings from trying #1041, 2026-12-30** (phase 338; screenshots in `phases/338-review-round-of-pr-1041/shots/`):

General:

- **R10** The "Your earlier answers are in use" dialog has a `check_circle` icon in place of the emoji, shown the way dialogs show icons; "Save answers" has the same icon. Whether dialogs support that is to be checked; if not, it is spiked.
- **R11** Spike: change the icon placement of the common `Button` component, with a test bed that shows the different contexts where it is used now and how the change would affect each.

Results:

- **R12** In the two-column layout the list has the same padding as in the one-column mobile view (shot 1).
- **R13** A press on the candidate that is already open closes the panel instead of reloading it.
- **R14** Asked as a question: can the full-width background run from screen edge to screen edge, behind the second panel and to the left, without much complication (shot 2)? Built only if it stays simple.
- **R15** The "Clear your answers" button is "Edit your answers" where editing is allowed, and the edit panel has a "Clear all" button that asks for confirmation first.
- **R16** The edit panel has one sticky header instead of two, and it keeps the numbers ("28 of 28") (shot 3).
- **R17** "Unanswered" moves below the title as a checkbox, "Unanswered only", with a search field beside it. Existing components are reused.
- **R18** When the results change because answers are edited, the cards slide and move as in the quick results, if possible. Asked as a question: does the list need to be virtualised? Spiked first if it looks like it needs changes.

Comparison:

- **R19** The table grows in width as much as it needs.
- **R20** Where the questions move to the left on wider screens, their text is aligned to the start, without the start padding.
- **R21** Bug: the voter's answers lack the dot in the radio buttons (shot 4). It appears once the answer is edited there and "Done" is pressed.

Added after the spikes, 2026-12-30:

- **R22** When a match score changes, its digits rotate to the new number as on a wheel. Spiked first if needed.

Added after the phase was built, 2026-12-30:

- **R23** The Unanswered filter of the answer editor is disabled when all questions are answered. It stays enabled while it is on, so that it can be turned off.
- **R24** Pinned questions have the tags of their categories in the answer editor, an entity's opinions and the comparison, when `questions.showCategoryTags` is on.
- **R25** Bookmarks and comparison become one view, with the changes listed in spike 056. Spiked first; accepted 2026-12-30 with the options and four changes in the README's "Verdict". Built in phase 339.
- **R26** Bookmarks can be added from the bookmarks page and the comparison, in a dialog built on the results list. The tabs always show, with 0 when empty, and "Clear bookmarks" stands beside "Add".
- **R27** An entity leaves the bookmarks list as soon as its bookmark is taken off.
- **R28** The results have a button to the bookmarks beside "Edit your answers", and a tip that says what bookmarks are for. The header has no icon for editing answers.
- **R29** A voter who has chosen whether their answers are saved is not asked again, in new tabs neither, also when the choice was not to save. The menu changes it.
- **R30** The bookmarks have no share button of their own. The copied and mailed text starts with a link to the app. One shared method (`entityText`) writes an entity card as text: name, party, election symbol and match score. The entities have no links of their own. A list too long for an email link loses its last entities, and the page says so.

**Rulings on the spikes, 2026-12-30:** R11 is spike 053: the icon first, or last when it is an arrow pointing forward, with `iconPos` `start` or `end` to change that; no button without a background is full width, with an icon or without. R18 is spike 054: no virtualising, 450 ms, and cards that enter or leave those shown slide over the bottom of the screen.

**Defaults, which stand unless the operator overrules them:**

- **A1** The saved list holds nomination ids, not copies, and lives only on the voter's device. It follows the voter's choice about saving answers and expires with them. The pinned questions do the same.
- **A2** Nothing is mailed by the server: the list is copied or opened in the voter's own mail program. The service never receives the voter's address or picks.
- **A3** Each feature has a setting, so a deployment can leave it out.
- **A4** One database migration, for the settings (331): the database refuses a setting its generated schema lacks, and lists what a connected program may change.
- **A5** All seven settings are on by default, for the existing projects too. The E2E seeds switch them off, so that the present specs keep their pages.
- **A6** "Sticky questions" (R8) are the ones a voter keeps first ("Keep first"), not the names of the choices that stick to the top, which are always there.
- **A7** Comparison needs bookmarks: a voter compares what is bookmarked. With bookmarks off it is off.
- **A8** The results preview while editing shows the type of entity in view, with the scores the list shows. It does not read `questions.resultsPreview`, which is about the question pages, before the results are seen.
- **A9** Until R9 is built, the answers are edited in a drawer at every width, with the results preview as set. After it, the preview is only for screens without room for two columns.
- **A10** The Contestant App's preview of an entity's details has none of this.

## Requirements

### Settings (SET)

- [x] **SET-01**: A project switches each of the seven in the Admin App, in one group, where a setting that depends on another says so.
- [x] **SET-02**: The app asks one resolver what is on, so that no view works out a dependency by itself.
- [x] **SET-03**: With all seven off, the results, an entity's details and the header are as they are today, except for the look of the answers in the opinions.

| Setting | Default | Effect |
|---|---|---|
| `bookmarks.enabled` | `true` | Bookmark buttons, the header's bookmark icon and the page of bookmarks |
| `bookmarks.comparison` | `true` | Comparing the bookmarked. Needs `bookmarks.enabled` |
| `answerEditing.inResults` | `true` | The header's edit icon in the results and the drawer it opens |
| `answerEditing.showResultsPreview` | `true` | The best matches on top of that drawer. Needs `inResults`; once there are two columns (R9), only where they do not fit |
| `answerEditing.inEntityDetails` | `true` | A tap on an answer in the opinions opens it |
| `answerEditing.inComparison` | `true` | The same in the comparison. Needs the comparison |
| `questions.allowPinning` | `true` | "Keep first" at each question in all three views |

### Editing answers (EDIT)

- [x] **EDIT-01**: A voter changes, adds or removes their answer to any opinion question of an entity's details, whichever of the two has answered.
- [x] **EDIT-02**: With weights on, the weight is edited in the same place.
- [x] **EDIT-03**: The entity's score, and the list behind it, follow the change without the drawer closing, moving its scroll position or losing focus.
- [x] **EDIT-04**: In an entity's details the app's normal question inputs are used. One question component serves the quick edit (`compact`), the opinions and the comparison (`default`); when enough questions share a side-by-side scale, its choice names stand once in a sticky row (operator, 2026-12-29; spike 048).
- [x] **EDIT-05**: The questions shown are only those of the election and the entity type in question (operator, 2026-12-29).
- [x] **EDIT-06**: "Read more" opens the question's info over the drawer the voter is in, and closing it returns there.

### Quick edit in the results (QUICK)

- [x] **QUICK-01**: From an icon in the app's header a voter opens their answers in a drawer and edits many answers and weights in a table, below the quick results where the setting has them (operator, 2026-12-28 and 2026-12-29).
- [x] **QUICK-02**: The quick results follow each change, moving entities to their new places; with reduced motion they change places at once. The list behind is in the new order when the drawer closes. Its own movement is WIDE-02.
- [x] **QUICK-03**: Unanswered questions are easy to find and fill in, and a voter below the minimum number of answers can reach results from there.
- [x] **QUICK-04**: Filters, the search, the number of shown entities and the scroll position survive an edit.
- [x] **QUICK-05**: A chosen answer is painted within 100 ms and the reordered list within about half a second on a mid-range phone with 500 candidates and 30 questions (changed after spike 046, which measured 80 ms and 514 ms at 640 candidates; the first wording asked 100 ms for both).

### Saved list (SAVE)

- [x] **SAVE-01**: A voter saves and removes a candidate, party or alliance, as nominated in one election and constituency, from a bookmark button to the right of the match score on its card and in the header of its details.
- [x] **SAVE-02**: The list is reached from an icon in the header of the results, and from the menu, grouped by election, and says when a saved nomination no longer exists.
- [x] **SAVE-03**: The list is copied or mailed by the voter as text with a link to the app, names, parties, candidate numbers, match scores and constituencies.
- [x] **SAVE-04**: Starting over and clearing the answers also offer to clear the list.

### Comparison (COMP)

- [x] **COMP-01**: A voter compares two or more saved or selected entities, and their own answers, question by question. Entities show as portraits or initials, coloured by party or by order saved (spike 048 settles which).
- [x] **COMP-02**: The comparison is sorted by the ways the spike settles, and says which is in use.
- [x] **COMP-03**: A voter pins questions; the pinned ones come first in the comparison and in an entity's opinions, but not on the result cards, for which no setting was asked.
- [x] **COMP-05**: Candidates' comments are marked by a dot and shown on request, where the question allows them (spike 048, twelfth round).
- [x] **COMP-04**: It works at 320 px, by keyboard and with a screen reader, for every opinion question type.

### Two columns (WIDE)

- [x] **WIDE-01**: Where there is room, an open drawer stands at the right and the results list, still usable, at the left. Spiked first.
- [x] **WIDE-02**: The list shows each edit by moving the cards to their new places, and the results preview is left out.
- [x] **WIDE-03**: Nothing is remounted, scrolled or refocused when the drawer opens, changes or closes, or the window crosses the width.

### Backlog taken in (BACK)

- [x] **BACK-01**: The voter's category selection survives a reload (`2026-12-15-persist-voter-category-selection`, ruled yes by the operator).
- [x] **BACK-02**: The category selection follows a change of election or constituency (`2026-11-28-reconcile-category-selection-on-located-change`, a bug: a voter can be left with no questions).
- [x] **BACK-03**: A returning voter is told that their saved answers are in use, with ways to the results, on to the questions, or to clear them (`2026-11-28-returning-voter-saved-answers-notice`).

`2026-11-28-voter-favourites-list` is SAVE, `2026-11-28-voter-pinned-questions` is COMP-03 and `2026-11-28-entity-opinions-question-filtering` is COMP-02 with EDIT-04.

## Future Requirements

Voter App backlog looked through and left out: `voter-results-match-distribution`, `per-election-results-card-contents`, `boolean-question-filter`, `delete-answers-of-deselected-categories`, `track-category-selection-and-skip`, `centralise-voter-question-flow-routing`, `independent-candidates-in-results`, `hide-empty-parent-nominations`, `results-url-refactor-followups` (its item 4, addressing by nomination, would make the saved list's links shorter), and the two research epics, `data-driven-political-map` and `dynamic-question-ordering-uncertainty`.

## Traceability

| Requirement | Phase |
|---|---|
| SET-01 to SET-03, EDIT-01 to EDIT-06, COMP-03 (the pins and the opinions) | 331 |
| QUICK-01 to QUICK-05 | 332 |
| SAVE-01 to SAVE-04 | 333 |
| COMP-01, COMP-02, COMP-03 (the comparison), COMP-04, COMP-05 | 334 |
| BACK-01 to BACK-03 | 335 |
| WIDE-01 to WIDE-03 | 336 |
| R10 to R24 (the operator's findings, 2026-12-30) | 338 |
| R25 (one page for bookmarks and comparison) | 339 |
| R26 to R29 (the operator's findings on the finished page, 2026-12-30), R30 (2026-12-31) | 339 |
