# Phase 332: verification (2026-12-29)

**Result: passed.** Not tried here: a real phone and a screen reader. The two new fields of the Admin App are covered by its unit tests only.

| Requirement | Shown by |
| --- | --- |
| QUICK-01, QUICK-03 | A browser walk at 390 px: the icon in the top bar, answers and weights changed in the drawer, unanswered questions listed and answered, results reached from below the minimum number of answers. Unit tests of `answerEditor/`. |
| QUICK-02 | The same walk; with reduced motion the entities change places at once. |
| QUICK-04 | The same walk, and `EntityList`'s tests: filters, search, the number shown and the scroll position stay. |
| QUICK-05 | Production build slowed four times, 640 candidates, 28 questions: the choice is painted in 48 ms (median; worst 56), the list in 419 ms (worst 478), the one-question view in 255 ms (worst 287). |

Axe (WCAG 2.1 A and AA) finds nothing at 320 and 390 px light, 390 px dark and 1280 px.

## Gates, at 72e899d52

Unit tests: 22,000 passed, 60 skipped. `svelte-check`, eslint, Prettier and the `assert:*` scripts pass.

Browser tests through `tests/scripts/e2e-run.sh`, all green: `voter-journey` 5, `voter-journey-mobile` 3, the results redraw 7, `voter-alliance` 3, `perm-org-matching` 17 after its set-up 1.
