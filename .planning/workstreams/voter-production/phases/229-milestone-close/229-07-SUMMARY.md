---
phase: 229-milestone-close
plan: 07
subsystem: Accessibility and layout tests of the voter app
tags: [e2e, a11y, axe, reflow, keyboard, focus-visible, branding, CLOSE-01, CLOSE-02]
requires: [229-06]
provides:
  - "23 browser tests that fill the accessibility matrix of 229-VALIDATION"
  - "keyboardWalk.ts, pageScreenshot.ts, expectContentsWithinViewport, expectWordsUnbroken, assertModalContrast"
  - "seven product fixes"
affects: [229-08, 229-09, 229-10, 229-11]
key-files:
  created:
    - tests/tests/utils/keyboardWalk.ts
    - tests/tests/utils/pageScreenshot.ts
  modified:
    - apps/frontend/src/routes/(voters)/about/+page.svelte
    - apps/frontend/src/lib/components/tabs/Tabs.svelte
    - apps/frontend/src/lib/components/questions/QuestionWeightInput.svelte
    - apps/frontend/src/lib/components/questions/QuestionChoices.svelte
    - apps/frontend/src/lib/components/ranking/RankingInput.svelte
    - apps/frontend/src/lib/dynamic-components/entityCard/EntityCard.svelte
    - tests/tests/utils/axeScan.ts
    - tests/tests/fixtures/shared/pageGeometry.fixture.ts
    - tests/README.md
decisions: []
metrics:
  completed: 2026-12-22
  tasks: 3
---

# Phase 229 Plan 07: Accessibility Matrix Summary

The 23 tests are in, and every cell of the matrix names one. They and the screenshots found seven product defects, all fixed. The suite lists 1337 tests. CLOSE-02 stays open until the walk.

One gap reaches beyond this plan: **axe does not judge the text contrast inside any dialog that has the modal's backdrop.** See "Open".

## Commits

| Commit | What |
| --- | --- |
| 3c174793d1 | fix: About's heading takes focus after a navigation |
| 195a1bdceb | fix: a tab's focus outline is drawn inside the tab |
| 3530e182c4 | fix: the weight tooltips stay on a 320 px screen |
| 8c0ffcf941 | fix: neighbouring choice labels stay apart at 320 px |
| 8fc2709d26 | fix: a ranked choice's buttons go below its label when there is no room |
| e0021cc40b | fix: the entity card's subtitle row wraps |
| b2f00efe7c | fix: a focused answer choice shows its focus ring |
| 2a8c7fea64 | test: content pages, weights, live results, small options (17 tests) |
| 2d1ae22eda | test: the chips' motion test waits for the real animation |
| ee08490b13 | test: front page, video, nominations, large poster (6 tests) |
| acfbeb0fbb | test: the outline must stand out; the video settings' contrast is judged |
| 6b69a4b0c6 | docs: matrix, tests/README, the 320 px todo closed |

## Findings on the unedited tree

| # | Finding | Measured | Cause and fix | Who uses the component |
| --- | --- | --- | --- | --- |
| 1 | About's heading does not take the focus moved to it after a navigation | `finding-about-focus`: expected true, received false | The `h1` had no `tabindex="-1"` | About only |
| 2 | A tab's focus outline is cut at the outer edges of the tab list | `finding-tab-outline`: cut `left by <div role="tablist">` | The outline is now drawn inwards | Results tabs, entity drawer, Admin App contestants |
| 3 | A weight's tooltip widens the page | `finding-weight-tooltip`: 52 px, right edge at 372 | At most 60 % of the screen wide | Question page, entity opinions |
| 4 | Choice labels run into each other at 320 px | `finding-choice-labels`: "Somewhat disagree" wider than its box | 11 px in normal case below 360 px, and long words break | Voter and contestant questions, entity drawer |
| 5 | A ranked choice's label breaks letter by letter at 320 px | `finding-ranked-words`: "Rank", "option" split | The buttons wrap below the label | Voter and contestant ranking |
| 6 | `/nominations` is 325 px wide at 320 px | `finding-nominations-2`; after the fix 320 | The subtitle row is one line of content-sized columns, 235 px where 220 is free. It now wraps. The three boxes the todo suspected changed nothing | Results, drawer, nominations, entity selector |
| 7 | **The focused answer choice shows no focus ring** (WCAG 2.4.7) | `finding-choice-focus`: contrast to the background 1, at least 3 wanted | The outline has the background's colour to hide the connecting line, and kept it under focus. It now takes the text colour | Voter and contestant questions |

Number 7 was found in a screenshot. No axe rule covers it. The outline helper accepted any opaque colour, and now measures the contrast.

Run names are short for `tests/e2e-runs/229-07-<name>`.

## Red proof

Each edit was in the working tree only and has been undone.

| Test | Run | Edit | Failing assertion |
| --- | --- | --- | --- |
| 8 scans with an image hero | `red-content-1` | Grey on grey text on each page | `assertAxeGates`, one `color-contrast` violation in each |
| Content, 320 px | `red-content-6`, `-7` | About's text, then a card title, at least 340 px wide | "the document must not be wider than its viewport"; "no text may be wider than its box" |
| Content, keyboard | `red-content-1` to `-5` | Tabs without key handler; card, Continue or source link with `tabindex="-1"`; card that drops focus | `aria-selected` "true", received "false"; "Tab must reach …" (three); the card `toBeFocused` |
| Weight scans, 2 | `red-weights-2` | Grey on grey option labels | `color-contrast` in each |
| Weights, 320 px | `red-weights-1`, `finding-weight-tooltip` | Weight line at least 340 px wide | "no text may be wider than its box" |
| Preview, 320 px | `red-preview-1`, `-2` | Chip name, then drawer title, at least 340 px wide | "the document must not be wider"; "no text may be wider than its box" |
| Preview, keyboard | `red-preview-1` to `-4` | Chip `tabindex="-1"`; chip without outline; chip that drops focus; toggle without outline | the chip `toBeFocused` (two); "shows a focus outline" (two) |
| Small ports, dark 320 px | `red-ports-1`, `-2`, `-4`, `-5` | Picker line grey on grey; results warning 340 px; top label, then bottom label `#444` | `color-contrast`; "the results list: nothing inside may reach beyond the viewport"; `color-contrast` (two) |
| Elections, dark 320 px | `red-missing-1`, `-2` | Few-candidates note grey on grey; election info 340 px | `color-contrast`; "the document must not be wider" |
| Front page, 320 px | `red-front-1` | Logo button that cannot shrink | "the document must not be wider" |
| Front page, keyboard | `red-front-2`, `-3` | Top bar reversed; empty status | "control 1 of the top bar" `toBeFocused`; "Link copied", received "" |
| Video, dark scan | `red-video-3` | Legends of the settings `#444` | "text in the dialog with too little contrast", 2.15 |
| Video, captions at 200 % | `red-video-1` | Controls at `z-0` | "Hide subtitles is drawn above the captions" |
| Nominations, 320 px | `finding-nominations-2` | None: the unedited tree | "the document must not be wider" |
| Poster over the cap | `red-branding-1` | `?/saveImage` removed from `UNCAPPED_ACTIONS` | The stored customization stays `{}`. A direct POST of 1.5 MB answers 413 with the edit and 200 without |

Edits that did **not** go red, and why:

- `red-weights-1`, the legend grey on grey: the open tooltip covers the legend, so axe does not judge it.
- `red-ports-3` and `red-video-1`, text with a grey background of its own: axe files it as undecided, because the line box reaches out of the background. Repeated with a text colour only.
- `red-video-2`, text colour only: still green. This is how the backdrop gap was found.

## A test that failed now and then

`a re-rank animates the chips, and not under reduced motion`, adopted in plan 05, failed once in `iso-perm-org-matching`. Svelte starts an empty animation first and creates the real one when that has finished, about a frame later. The test read the recorded durations at once. The half for reduced motion could therefore also pass before a wrong animation began.

- `red-rerank-old`, with the empty animation stretched to 250 ms: the old form fails with the same message.
- `red-rerank-new`, the same stretch: the new form passes.
- `red-rerank-reduced`, motion that ignores the preference: red, two animations of 225 ms.

## Screenshots

Every screenshot of the new tests was opened. The changed components were also looked at in each app that uses them, in light and dark, at 1280 and 320 px, at rest, under the pointer and focused. The weight tooltip was seen on the question page and on the entity page at 320 px.

- **Content pages:** nothing overlaps or is cut.
- **Front page:** the logo twelve times as wide as high is readable at 320 px and stays clear of Share.
- **Nominations:** the constituency has a line of its own instead of a column of four or five lines.
- **Dark:** all text was readable on every page.
- **Video:** the controls lie above captions at 200 %.
- **Large poster:** the editor shows the image and says that it was saved.

## Lines for the walk

1. **A 7-point scale on a 320 px phone** splits words ("Strongl/y", "Disagre/e"). Before the fix the labels and circles overlapped and ran off the screen. A better answer, such as labels at the two ends only, is a design choice.
2. Choice labels are smaller and in normal case below 360 px, while other small labels are capitals.
3. Two captions shown at once at 200 % on a phone run into each other.
4. The weight tooltip covers the word "Importance" while it is open.
5. The intro's steps sit tight under the text above them.
6. The few-candidates warning in the results sits tight under the tabs.
7. "Search by name" loses its last letter at 320 px beside Filter.
8. Ranked rows put their buttons on a second line on phones.
9. A focused page heading's outline has a small bump in its upper edge.
10. The live results stand above the question heading that takes focus, so a keyboard user reaches them with Shift+Tab.

## Open

- **Contrast in dialogs is not judged.** The modal's backdrop is an invisible button over the whole dialog, and axe then reports every text in it as undecided, which the suite does not read. In the video settings that was 25 of 25 texts. The new `assertModalContrast` covers the video settings only. By name, 19 other scanned surfaces are dialogs or drawers (admin questions, nomination review and contestants, the logout dialogs, the entity and filter drawers); how many use this backdrop was not checked one by one. They need the same check, and it may find real defects.
- **Two more headings cannot take focus:** `questions/category/[categoryId]` in the voter app and the Admin App's contestant page. Same cause as finding 1, not fixed.

Both are closed by the follow-up below.

## Follow-up after the plan (3e7bb610dd, 9735bf5ae8)

- **Dialog contrast.** `assertAxeScan` now judges the contrast inside every open dialog that `.modal-backdrop` covers, so each scan of such a dialog has the check, and `assertModalContrast` is gone. A dialog of which no text could be judged fails. Measured over 411 scans in seven projects: 94 had a dialog open and 10 a covered one (filter drawer, contestant menu, video settings). No contrast violation. The Admin App's dialogs and `DrawerHost` have no covering layer, so their earlier scans were valid. The consent prompt is covered too.
- **Headings.** `focusNavigationTarget` gives a target that cannot take focus `tabindex="-1"`, which covers the category intro, the Admin App's contestant page and any later page. Unit test red first; the Q→Q focus test of `a11y-smoke` now also checks the category intro.
- **Red** (`229-07b-<name>`): `red-a11y-smoke`, without the heading fix, only the focus test failed; `red2-analytics-default-standalone`, the consent text `#999`, only the light consent scan failed, 2.84.
- **Green:** `final-a11y-smoke` 28, `final2-analytics-default-standalone` 36, `iso-perm-question-video` 39. The seven `measure-*` runs, made with the same check plus temporary logging, were green: a11y-smoke 28, admin-questions 103, admin-nomination-review 50, admin-contestants 50, admin-a11y-scan 24, admin-account-flows 27, contestant-entry-scan 47.
- **Not evidence:** `measure-voter-prefs-tracking`, cut off by a container restart, and two runs that ended with exit 6 because `PLAYWRIGHT_ANALYTICS_STANDALONE` was not set.
- axe still leaves some text undecided outside dialogs, mostly button labels, because daisyUI's buttons have a background image, and native selects. The suite does not read those.
- No test was added: 1337.

## Deviations from Plan

- **Seven fixes, six of them outside `EntityCard.svelte`.** Each is contained, with a red test first.
- **The preview's toggle is reached with Shift+Tab.** It stands above the focused heading.
- **The elections test opens its results by a deep link** with one election.
- **Assertions added to existing tests:** the focus ring in `perm-question-weights`, and the contrast of the video settings in the light scan.
- **The motion test of plan 05 was corrected,** as above.
- **Finding 6's todo was moved to `done`.**
- **`contestant-a11y-scan`, `contestant-journey`, `voter-journey` and `admin-contestants` have no run of their own.** The chain run holds them.

## Green

Runs of record, all on 6b69a4b0c6, the last commit that touches code or tests, each judged green by `e2e_check.py`:

| Run | Passed |
| --- | --- |
| `229-07-perm-small-ports` (the chain) | 783, the number the plan states |
| `229-07-voter-nominations` | 4, of which 2 its own |
| `229-07-voter-results-redraw` | 7, of which 5 its own |
| `229-07-a11y-smoke` | 28, of which 26 its own |

The chain passed the changed projects at their planned counts: content pages 16, weights 10, org matching 17, small ports 9, missing nominations 5, front page 14, video 39, branding editor 16.

Isolated runs, `229-07-iso-<project>`: the same nine projects green, `perm-org-matching` in its second run after the motion test was corrected. The isolated video and weights runs came before acfbeb0fbb and b2f00efe7c; the chain run came after.

`playwright --list --grep-invert @probe`: 1337.

## Gates

- Prettier and eslint on the changed files, `typecheck:tests`, `assert:comment-hygiene`, `assert:a11y-scan-wiring`, `assert:video-webkit-wiring`, `assert:e2e-coverage-tags`: exit 0.
- Frontend `check`: 0 errors, 0 warnings. Vitest on the components, dynamic components, contestant library, `server/http` and voter routes: 186 files, 3124 tests passed.
- Not run: the dev-seed tests (no template changed), the full suite (plan 11), pgTAP.
- **Not verified:** the two new video tests in WebKit, which runs in CI only.

## Self-Check: PASSED
