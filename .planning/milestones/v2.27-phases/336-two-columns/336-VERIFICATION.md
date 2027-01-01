# Phase 336: verification (2026-12-29)

**Result: passed.** Not tried: right-to-left text, Safari, Firefox and a screen reader.

| Requirement | Shown by |
| --- | --- |
| WIDE-01 | `perm-voter-tools.spec.ts`: a candidate opens at the right and the answers at the left of the list, which stays in use; at 899 px the column turns into a drawer. A browser walk at 390, 900, 1024, 1280 and 1600 px, light and dark: axe clean, nothing wider than the screen. |
| WIDE-02 | The same spec: a changed answer re-ranks the list beside it, and the best matches are left out. |
| WIDE-03 | `voter-results-redraw.spec.ts`: the list keeps its nodes. The walk: the pressed card stays at its height, the focus goes to the column and back, and resizing across 900 px keeps the content. The slides were followed frame by frame. |

The two view-transition invariants are about a modal, so their tests run at 800 px.

## Targeted browser runs

voter-results-redraw 7, voter-journey 5, voter-alliance 3, a11y-smoke 37, contestant-journey 7, perm-interactive-info 6, `perm-voter-tools.spec.ts` 7.
