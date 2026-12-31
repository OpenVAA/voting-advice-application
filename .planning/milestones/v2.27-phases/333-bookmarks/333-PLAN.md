---
phase: 333-bookmarks
type: execute
depends_on: [331]
autonomous: true
requirements: [SAVE-01, SAVE-02, SAVE-03, SAVE-04]
---

# Phase 333: Bookmarks

One plan for the phase, in three steps.

## Decisions

- **D-01** A bookmark is an entity in one election and constituency: its type and id and theirs. The nomination's own id is not kept, because an implied nomination has none in the database. With the election and constituency the list can tell a bookmark of another selection from one that no longer exists.
- **D-02** They are kept by `answerSaving.persisted`, so they survive a reload only if the answers do.
- **D-03** `BookmarkButton` is a toggle named after the entity (`aria-pressed`). On a card it is the card link's sibling over a column the header leaves empty; in the details it stands in the header itself. The score and the button keep to the top of the header, level with the picture. Not on a subcard, a header-only card or the page of all nominations, which has no selection.
- **D-04** The top bar's `bookmarks` action is shown by the results layout, with the number of bookmarks. The page of bookmarks shows the results button, enabled without answers too, since the voter may come from browsing.
- **D-05** On the page a removed bookmark stays, unfilled, until the voter leaves, so that a slip can be undone. A card opens the entity in a drawer over the page.
- **D-06** The text is plain, one line for each entity and one for its link. The links carry the election and constituency and nothing of the voter's own. An email link that is too short for them leaves the links out first, then says that the list was cut.
- **D-07** Clearing the answers keeps the bookmarks unless the voter ticks "Also clear your bookmarks", unticked at first. Kept bookmarks keep the voter's choice of where they are saved. In the menu, which clears at once, a dialog asks when there are bookmarks.
- **D-08** Events: `entity_bookmark` (type and whether added, sensitive) and `bookmarks_export` (the means).

## Steps

1. `bookmarkState`, `resolveBookmarks`, `bookmarksText`; `AnswerSavingState.clear` can keep one handle; route, events, strings, icons.
2. `BookmarkButton`, the card and details, the top bar and menu, the page, clearing.
3. In the browser: the criteria of ROADMAP.md at 320 px in the longest language, axe, keyboard, `voter-journey`, `voter-journey-mobile`, `voter-alliance`.
