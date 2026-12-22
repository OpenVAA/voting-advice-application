---
phase: 229-milestone-close
plan: 05
subsystem: E2E tests of the live top results
tags: [e2e, results-preview, a11y, contrast, D-02, CLOSE-01, CLOSE-02]
requires: [229-04]
provides:
  - "perm-results-preview.spec.ts: twelve tests of the live results, in perm-org-matching"
  - "test ids of the results preview"
  - "a hover and pressed fill for ghost buttons that keeps every text colour at 4.5:1"
affects: [229-07, 229-10, 229-11]
key-files:
  created:
    - tests/tests/specs/perm/perm-results-preview.spec.ts
  modified:
    - apps/frontend/src/app.css
    - tests/playwright.config.ts
    - tests/tests/utils/testIds.ts
    - tests/README.md
decisions:
  - "A hovered or pressed ghost button takes base-300, the darkest shade the theme's contrast table holds every text colour to"
metrics:
  completed: 2026-12-22
  tasks: 3
---

# Phase 229 Plan 05: Live Top Results Summary

The 11 parked browser tests of phase 226 run in the default suite as 12, in `perm-org-matching`. The chain run is green with 734 tests, and the suite lists 1296.

The adoption found one product defect and one gap:

- **Contrast of a hovered ghost button.** In light, the label of a hovered Skip or Next button had a contrast of 4.21 to 4.34, below 4.5:1. The axe scan caught it only when the pointer still lay on Next after the preview opened. Fixed in `app.css`; the scan now always puts the pointer there.
- **"Closed by default" was not proven.** The parked test 6 stayed green when `initiallyOpen: false` was ignored, because the threshold was never met before the voter chose. The adopted test adds a walk where it is met.

## Commits

| Commit | What |
| --- | --- |
| cc8716c4f | The fill of a hovered or pressed ghost button |
| 952c6a978 | The spec, its project entry with one worker, test ids and README rows |
| af8c4ad00 | The parked file removed |

## Titles

P1 the preview is off by default; P2 a stored numResults of 0 leaves the preview off; P3 it opens as the next question appears, names each chip, has no live region and re-ranks without a remount; P4 a weight change re-scores and re-ranks the chips without remounting them; P5 empty contents show no score; P6 closed by default it counts the missing answers, keeps the choice of the voter and forgets it with the answers; P7 a candidate chip opens the unrouted drawer without a fetch or a remount; P8 an organization chip opens a drawer with no Members tab; P9 a question change runs a view transition naming the preview, and the drawer runs none; P10 a re-rank animates the chips, and not under reduced motion; P11 light and P11 dark, the axe scan of the chips on a question page.

## Red: `229-05-red-<n>`

Runs 1 to 4 are the plan's and ran the whole project; every failing set equals the plan's table. The other runs are additions, with `--grep` on the tests named.

| Run | Product edit | Failed at |
| --- | --- | --- |
| 1 | `note={undefined}` for the preview | P3, P4, P6, P10: the toggle's `aria-expanded`, element not found. P5, P7, P8, P11 light and dark: 2 chips expected, 0 received. P9: no transition names `results-preview`. P1, P2 and the three old tests green |
| 2 | The `{#each}` key contains the index | P3: the mark on the moved row, expected "ca2", received undefined. P4: the same, "ca1". P10: no animation longer than 0 with motion on |
| 3 | `animate:flip` always takes `DELAY.sm` | P10: durations under reduced motion, expected [], received [225, 225] |
| 4 | No `excludeTabs` | P8: Members tabs, expected 0, received 1 |
| 7 (P6) | `initiallyOpen` ignored | **P6 stayed green**; the test was then changed, see run 14 |
| 8 (P3) | No latch: opens on the answer that meets the threshold | P3: toggle after the answer on Q1, expected "false", received "true" |
| 9 (P4, P5, P7, P9) | Matching takes no weights | P4: first row, expected `[CA2A]`, received `[CA1A]` 50% |
| 9 | The score always shows | P5: `match-score` count, expected 0, received 2 |
| 9 | Opening a chip changes the address | P7: the URL after opening |
| 9 | The strip has no `view-transition-name` | P9: no transition names `results-preview` |
| 10 (P3, P5, P6, P9) | The chip's label always names the score | P5: the accessible name, received "1. [CA1A] Candidate One A, 100% match" |
| 10 | `minAnswers` ignored | P6: the placeholder's text, element not found |
| 10 | Opening a chip starts a view transition | P9: transitions recorded, expected 1, received 2 |
| 11 (P6, P7, P11) | Clearing the answers keeps the choice | P6: the stored choice after clearing, expected null, received false |
| 11 | Opening a chip fetches from `/rest/v1/` | P7: requests, expected [], one received |
| 11 | The chip has no accessible name | P11 light and dark: axe rule `button-name` |
| 12 (P6, P7) | A new question forgets the choice | P6: the stored choice on Q3, expected false, received null |
| 12 | The chip loses focus before the drawer opens | P7: focus on the chip after Escape |
| 13 (P7) | Opening a chip remounts the heading | P7: the mark on the heading, received undefined |
| 14 (P6, changed) | `initiallyOpen` ignored | P6: toggle on Q3 after clearing, expected "false", received "true" |
| 15 (P3) | The panel has `role="status"` | P3: live regions in the strip, expected 0, received 1 |
| 16 (P1, P2) | The resolver ignores `enabled` | P1, P2: strip count on Q1, expected 0, received 1 |
| 17 (P1, P2) | The stored schema accepts `numResults: 0` | P2: strip count on Q1, expected 0, received 1. P1 green |
| hover-1 to hover-3 (P11) | None: the tree before the contrast fix, pointer on Next | P11 light: axe rule `color-contrast`, 4.21:1. P11 dark green |

Not evidence:

- Runs 5 and 6 made the edits of 16 and 17, but Vite served its cached copy of `@openvaa/app-shared`, so the browser never saw them. Runs 16 and 17 cleared that cache.
- P3 in run 10 timed out on the home page behind Vite's error overlay, before its own claim. The likely cause is that my script wrote one file in several steps; I did not see the overlay's text. Run 15 repeats that edit alone, written in one step.

Controls: P1 and P2 are the plan's controls, green in run 1. They also have a red of their own, in 16 and 17. Assertions no edit turned red: the exact scores and ranks in P3, the first organization in P8, and P9's last check that no transition with names ran while a dialog was open, which its count check precedes.

Runs 1 to 13 used the spec before P6 gained its last walk. The green runs below used the final one.

## Green

| Run | Passed |
| --- | --- |
| `229-05-iso-perm-org-matching-4`, isolated, the final spec | 15 |
| `229-05-perm-org-matching`, the run of record on af8c4ad00 | 734, not void, nothing skipped or flaky; every project at its expected count |
| `229-05-a11y-smoke`, on af8c4ad00 | 28 (26 and 2 of the seed) |
| `229-05-voter-results-redraw`, on af8c4ad00 | 7 (5 and 2 of the seed) |

`229-05-iso-perm-org-matching` was red in P11 light with the contrast defect, 14 of 15 passed; `-2` and `-3` are green on earlier states. `229-05-debug-*` are the diagnosis: `debug-axe-1` to `-3` failed, passed and failed on one tree; `debug-hover-green-1` to `-3` are red, because the first form of the fix sat in a CSS layer that DaisyUI overrides; `-4` to `-6` are green.

Count: +12, 1284 to 1296 listed. The project has 15 tests, 3 old and 12 new. The plan's "all but the two controls" are 9 parked tests, which are 10 adopted ones, because parked test 11 became two. The validation table keeps its 11 rows.

## Parked against adopted

| Test | Difference | Reason |
| --- | --- | --- |
| P6 | Gains: answers cleared, Q1 and Q2 answered again, the toggle is closed on Q3 and no choice is stored | The gap above |
| P11 | One test became two; `assertAxeScan` also checks for raw translation keys | Plan |
| P11 | The pointer rests on Next during the scan | The scan read the button's hover state or not, by chance |
| others | none | |

Changed without touching an assertion: test ids are constants; `mode: 'serial'` is gone; P1 has no `finally`, because it writes nothing; the timings of P3 were never asserted and are gone. P10 still attaches the animation durations.

## Gates

Run and green: Prettier and ESLint on the changed files, `yarn typecheck:tests`, `yarn workspace @openvaa/frontend check` (0 errors, 0 warnings), `yarn assert:comment-hygiene`, `assert:a11y-scan-wiring`, `assert:e2e-coverage-tags`, and 110 frontend unit tests of the button classes, theme colours and font utilities. ESLint ignores `tests/playwright.config.ts` by its own configuration.

Not run: the complete set and the visual baselines, which are plan 10's.

## Deviations from Plan

**1. [Rule 1 - Bug] A hovered ghost button's label was below 4.5:1 in light**
- **Issue:** DaisyUI mixes black into `base-200` for the hover and pressed fill. That shade is in no pair of the theme's contrast table, and a secondary label on it had 4.21 to 4.34 across the runs. By calculation an accent label is below 4.5:1 too.
- **Fix:** both states take `base-300`, on which the table requires 4.5:1 for every text colour, in a project's own colours too. The hover rule holds only for devices that can hover, as in DaisyUI.
- **Effect:** the hover fill of every ghost button in the three apps changes slightly.
- **Commit:** cc8716c4f

**2.** `voter-results-redraw` and `a11y-smoke` ran as well, because product CSS changed. The gate table in 229-VALIDATION says so now.

**3.** The 11 rows of 229-VALIDATION are filled in this summary's commit, because they name the run of record.

## Self-Check: PASSED

## Follow-up after the plan: the chosen question weight (357198e415)

Found when the hover fix cc8716c4f6 was checked. `QuestionWeightInput` put `btn-ghost` and, for the chosen weight, `btn-primary` on one element.

- **From cc8716c4f6:** under the pointer the chosen weight had its white label on `base-300`, 1.24:1 (9.42:1 before).
- **Since phase 225:** at rest the ghost style made the chosen weight transparent, so the text colour alone marked it, against 225-UI-SPEC. The outline was missing too, because the theme sets `--border: 0px`.
- **Fix:** `btn-ghost` applies to the unchosen weights alone, and the control has a border. Chosen, in light: 8.33:1 at rest, 9.42:1 hovered; in dark 6.16:1 and 5.15:1.
- **Test:** weights test 2 (row 225-2) asserts the fill and scans the control with the pointer on the chosen weight. No test is added, so the counts stay.
- **Runs (isolated):** `229-05-red-weight-fill` fails at the fill, `229-05-red-weight-hover` at axe's `color-contrast` (1.24), with the fill assertions taken out for that run alone; `229-05-iso-weight-fix` 7 of 7. The run of record is plan 06's chain, which holds `perm-question-weights`.
