# Phase 334: verification (2026-12-29)

**Result: passed.** Not tried here: a real phone, a screen reader, bookmarks of two elections in a browser (unit tests of `comparisonGroups` cover the grouping), and the Admin App's two new fields in a browser.

| Requirement | Shown by |
| --- | --- |
| COMP-01 | A browser walk with two, three and six candidates and with parties. The voter answers a question there and every score follows. Unit tests of `EntityComparison`, `OpinionQuestionList`, `RankingCompare` and `comparisonGroups`. |
| COMP-02 | The four orders chosen in the same walk; `orderQuestions`' tests. A change of answer does not move the questions. |
| COMP-03 | The pins of 331 are in every question of the comparison. |
| COMP-04 | Every question type is in the walked data. Axe (WCAG 2.1 A and AA) finds nothing at 320 and 390 px light, 390 px dark and 1280 px, with the comments open and closed, and nothing makes the page too wide: tables of more than three scroll by themselves and can be focused. Focus returns to the entity's button when its drawer closes. |
| COMP-05 | Comments written into the local data: the dots, the button and the list. The default data has none. |

Differences from the test bed: an entity is left out of the comparison by a checkbox, which keeps its bookmark; its details open in the drawer; questions that none of the compared has answered are left out.

## Gates

Unit tests of the frontend: 23,464 passed and 60 skipped; the 2 that failed in one file passed after a fix of the test, in a run of that file. `svelte-check`, eslint, Prettier and the `assert:*` scripts pass.

Browser tests through `tests/scripts/e2e-run.sh`, on the tree with Phase 335: `voter-journey` 5, `voter-journey-mobile` 3, `voter-results-redraw` 7, `voter-alliance` 3.
