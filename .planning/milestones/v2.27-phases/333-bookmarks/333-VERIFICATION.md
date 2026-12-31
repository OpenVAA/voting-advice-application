# Phase 333: verification (2026-12-29)

**Result: passed.** Not tried here: the share sheet, a real phone, a screen reader, the longest language at 320 px and the new field of the Admin App in a browser. That field is covered by its unit tests.

| Requirement | Shown by |
| --- | --- |
| SAVE-01 | A browser walk: the button on the cards and in the details of a candidate and a party. Unit tests of `BookmarkButton`, `EntityCard` and `bookmarkState`. |
| SAVE-02 | The same walk, by the top bar and the menu. A removed bookmark stays until the voter leaves the page, and the focus returns after the drawer closes. `resolveBookmarks`' tests: other selections and nominations that are gone. |
| SAVE-03 | The copied text read back, and an email link of 1,251 characters. Unit tests of the text, its links and a list too long for an email. |
| SAVE-04 | The menu's dialog keeps the bookmarks unless the voter ticks the box. |

A bookmark survives a reload when the answers do. Axe (WCAG 2.1 A and AA) finds nothing in the results and on the page of bookmarks at 320 and 390 px light, 390 px dark and 1280 px, and nothing makes the page too wide.

## Gates

Unit tests of the frontend: 23,399 passed and 60 skipped, and the 9 that failed in three files passed after a fix, in a run of those files. `svelte-check`, eslint, Prettier and the `assert:*` scripts pass.

Browser tests through `tests/scripts/e2e-run.sh`, all green: `voter-journey` 5, `voter-journey-mobile` 3, `voter-results-redraw` 7, `voter-alliance` 3.
