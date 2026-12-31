# Phase 335: verification (2026-12-29)

**Result: passed.** Not tried here: a real change of constituency in a browser. The default data has the same categories in every constituency, so unit tests cover it.

| Requirement | Shown by |
| --- | --- |
| BACK-01 | A browser walk: a category deselected, the page reloaded, and the same categories and number of questions afterwards. Unit tests of `categorySelectionState`. |
| BACK-02 | Its unit tests: a category that becomes applicable is selected, one that no longer applies does nothing and keeps its choice. In the browser, with every category deselected, a reload starts from all of them. |
| BACK-03 | The same walk: the notice on the front page, its way to the results, and clearing, after which the notice is gone and the focus is on the page's heading. Unit tests of `SavedAnswersNotice` and the front page. Axe finds nothing at 320 and 390 px light, 390 px dark and 1280 px. |

## Gates

Unit tests of the frontend: 23,496 passed and 60 skipped. `svelte-check`, eslint and Prettier pass. The browser tests are those listed in `334-VERIFICATION.md`, run on this tree.
