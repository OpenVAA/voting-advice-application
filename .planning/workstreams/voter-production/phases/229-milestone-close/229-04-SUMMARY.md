---
phase: 229-milestone-close
plan: 04
subsystem: E2E tests of the content pages and question weights
tags: [e2e, dev-seed, content-pages, question-weights, D-02, CLOSE-01, CLOSE-02]
requires: [229-02]
provides:
  - "perm-content-pages and perm-question-weights: datasets, projects and specs"
  - "test ids of the page heroes, the About source link, the Importance control and the entity page's weight"
affects: [229-05, 229-07, 229-11]
key-files:
  created:
    - packages/dev-seed/src/templates/e2e/perm/perm-content-pages.ts
    - packages/dev-seed/src/templates/e2e/perm/perm-question-weights.ts
    - tests/tests/specs/perm/perm-content-pages.spec.ts
    - tests/tests/specs/perm/perm-question-weights.spec.ts
  modified:
    - tests/playwright.config.ts
    - tests/tests/utils/testIds.ts
    - tests/README.md
decisions: []
metrics:
  completed: 2026-12-22
  tasks: 3
---

# Phase 229 Plan 04: Content Pages and Question Weights Summary

The 13 parked browser tests of phases 224 and 225 run in the default suite, each project on a dataset of its own. The chain run is green with 739 tests, and the suite lists 1284. No product code changed.

One parked test had a gap: the Info test stayed green when `info.showElectionDate` was ignored, because it could read the election list before the election had loaded. The adopted test waits for the election and goes red.

## Commits

| Commit | What |
| --- | --- |
| 67e3a7451 | The two templates, their contract tests, setups and teardowns |
| d60057f3b | The two specs, their chain entries, test ids and README rows; both parked files removed |

## Titles

`perm-content-pages` (6): C1 an About image hero takes the Finnish replacement under fi; C2 About trims its sections, and a translation override renders inert; C3 Info shows no hero and no election date when both are off; C4 an intro video hero loads beside the steps, and intro.showSteps hides the steps; C5 the results show an image hero; C6 a results video hero survives tab switches, pauses under the drawer and stops on leaving the results.

`perm-question-weights` (7): W1 with weights off an arrow key selects and saves an answer, and Enter advances; W2 with weights on the intro names the step, Importance sets a weight and answering does not advance; W3 the overall score and the category submatch follow the weight; W4 the entity page shows the non-default weight only; W5 deleting an answer resets its weight, clearing the answers clears every weight; W6 a tampered stored weight is shown as the default and scored as the default; W7 questions.autoAdvance advances on a click even with weights on.

## Red: `229-04-red-perm-content-pages-<n>`

| Run | Product edit | Failed at |
| --- | --- | --- |
| 1 | `pageHeroInFigure` returns false | C1: `voter-about-hero` has `data-hero-type="image"`, element not found. C3: `voter-info-hero` visible, a check before the settings change. C5: `voter-results-hero` has `data-hero-type="image"`, not found |
| 1 | About ignores `showOrganizationMatching` | C2: `voter-about-organization-matching` count 0, received 1 |
| 1 | Results load the video without `retainWithin` | C6: `paused` after the tab switch, expected false, received true |
| 2 | Intro always shows the steps | C4: `voter-intro-steps` count 0, received 1 |
| 3 (C2, C3, C6) | `renderMarkdown` does not sanitize | C2: "a dialog opened: 1" |
| 3 | Opening the drawer keeps the video playing | C6: `paused` under the drawer, expected true, received false |
| 3 | Info ignores `showElectionDate` | **C3 stayed green**; the test was then changed, see below |
| 4 (C2, C3, C6) | About ignores `showSource` | C2: `voter-about-source-link` count 0, received 1 |
| 4 | A `none` hero renders the emoji | C3: `voter-info-hero` count 0, received 1 |
| 4 | The video is kept outside the results routes | C6: `video-container` hidden, received visible |
| 5 | Info ignores `showElectionDate` (changed test) | C3: paragraphs in the election list, expected 1, received 2 |
| 5 | A hero image ignores the locale's replacement | C1: the poster's file under `fi`, `toHaveJSProperty` in `expectPoster` |

In runs 1, 2 and 5 the tests not named were green. C4 stayed green in run 1, which the plan allowed.

## Red: `229-04-red-perm-question-weights-<n>`

Every failing set equals the plan's table.

| Run | Product edit | Failed at |
| --- | --- | --- |
| 1 | Matching takes no weights | W3: `match-score`, expected 67%, received 75% |
| 2 | `isAllowedWeight` accepts every number but the default | W6: `match-score`, expected 75%, received 88% |
| 3 | The entity page never shows the weight | W4: `entity-opinion-weight` count 1, received 0 |
| 4 | Deleting an answer keeps its weight | W5: the `1×` radio checked after the deletion |
| 5 | Clearing the answers keeps the weights | W5: stored weights `{}` after clearing, one weight of 2 received |
| 6 | No key handler on the answer choices | W1: the second choice checked after the reload. W2: the stored answer after the new arrow step, expected "4", received "3" |
| 7 | The Importance control is not rendered | W2, W6, W7: the Importance group or its `1×` radio, not found. W3, W4, W5: test timeout while picking `2×`; their own claims are proven by runs 1, 3, 4 and 5 |
| 8 | `#autoAdvance` is always false | W1 after Enter, W7 after the click: the second question's radiogroup not found |
| 9 (W2, W7) | `#autoAdvance` is always true | W2: still on the first question's address after a click |
| 10 (W1) | An arrow key also confirms | W1: still on the first question's address after the arrow key |

Runs 9 and 10 are additions to the plan. They prove the "does not advance" claims.

Controls: no adopted test is a control as a whole. Assertions no edit turned red, among them: no Importance control with weights off (W1), the intro's importance step, the control's accessible names and descriptions (W2), the caption track (C4) and the results ingress (C5).

## Green

| Run | Passed |
| --- | --- |
| `229-04-iso-perm-content-pages` | 6 |
| `229-04-iso-perm-question-weights` | 7 |
| `229-04-perm-question-weights`, the run of record on d60057f3b | 739, not void, nothing skipped or flaky; every project at its expected count |

`229-04-debug-*` are first trial runs from before the red proofs, green, and not evidence. Count: +17, 1267 to 1284 listed.

## Parked against adopted

| Spec | Difference | Reason |
| --- | --- | --- |
| content pages, C3 | `expect(list).toBeAttached()` became "the election list has one paragraph" | The gap above. The list is attached before the election loads |
| content pages, others | none | |
| question weights, W2 | Gains the arrow step with weights on: next choice checked and focused, still on the question, answer stored | 225-VERIFICATION, plan |
| question weights, others | none | |

Changed without touching an assertion: test ids are constants; `mode: 'serial'` is gone; C6 leaves the results by a link found by role and name instead of by an id; W1 has no `finally`, because it writes nothing.

## Gates

Run and green: Prettier and ESLint on the changed files, `yarn typecheck:tests`, `yarn assert:comment-hygiene`, dev-seed unit tests (1550), `yarn test:unit:tests` (620), `assert:a11y-scan-wiring`, `assert:e2e-coverage-tags`. ESLint ignores `tests/playwright.config.ts` by its own configuration. Not run: the frontend check, as no frontend file changed, and the complete set, which is plan 10's.

## Deviations from Plan

- The content-pages template has no settings overlay. The minimal settings do not hide `/intro`; a contract test holds that.
- The red proof of content pages took five runs instead of two, because the hero edit hid the Info date edit and several claims had no edit of their own.
- 229-VALIDATION's 13 rows are filled in this summary's commit, because they name the code commit.
- `src/index.ts` exports the two prefixes and the content-pages customization, as for `perm-front-page`. No spec reads them yet.

## Self-Check: PASSED
