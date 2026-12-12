---
phase: 206-candidate-flow-sign-off-language-fit-and-accessibility
plan: 03
subsystem: e2e-tests, frontend-input
tags: [e2e, i18n, layout, 320px, I18N-11]
requires:
  - "206-01: pageGeometry.expectNothingClipped, evidence/206-run-check.py, tests/e2e-runs/206-db-check.sh"
  - "206-02: localePath, expectDocumentLocale, the locale on every entry, answer and preview page object"
provides:
  - "contestant-entry-phone 67 tests: every entry screen at 320 px in fi and sv, the answers and preview at 320 px in en, fi and sv, each asserting nothing clipped"
  - "supabaseAdminClient.getPreferredLocale / setPreferredLocale"
  - "contestantLoginPage.expectNoPasswordYetShowsWholeText, contestantEmailSentPage.expectChangeAddressShowsWholeText, contestantSetPasswordGate.expectPasswordErrorShowsWholeText"
  - "pageGeometry.expectNothingClipped skips an element whose only text is visually hidden"
  - "inputLabelClass breaks a word wider than the whole label (wrap-anywhere)"
  - "the covering map's run for a shared-component change: 206-03-perm-closed-project, 1012/1012"
affects: [206-04, 206-05, 206-06, every input row with an in-row label]
tech-stack:
  added: []
  patterns:
    - "per-locale group: for (const locale of ['fi', 'sv']) describe with phoneUse(NARROW_PHONE), titles `phone 320 in ${locale}: <en phrase>`"
    - "a test that visits a protected page in fi/sv writes the accounts' stored language back in the group's afterAll"
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-03-runs.md
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-03-shortened.md
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-03-red.sh
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-03-red-2.sh
  modified:
    - tests/tests/specs/contestant/contestant-entry-phone.spec.ts
    - tests/tests/utils/supabaseAdminClient.ts
    - tests/playwright.config.ts
    - tests/tests/fixtures/contestant/contestantLoginPage.fixture.ts
    - tests/tests/fixtures/contestant/contestantEmailSentPage.fixture.ts
    - tests/tests/fixtures/contestant/contestantSetPasswordGate.fixture.ts
    - tests/tests/fixtures/shared/pageGeometry.fixture.ts
    - apps/frontend/src/lib/components/input/shared.ts
    - apps/frontend/src/lib/components/input/Input.labelWrap.svelte.test.ts
decisions:
  - "206-03: an input row's in-row label carries wrap-anywhere, so a word wider than the whole label breaks instead of running over the control; a word that fits on a line still never breaks (OD-206-03-1)"
  - "206-03: the clip step measures only elements with visible text; an element whose only text is sr-only is skipped"
  - "206-03: no Button, app.css or catalogue change was needed; no string shortened"
metrics:
  duration: "about 2 h 10 min (one covering E2E run of 67 min)"
  completed: 2026-12-05
  tasks: 3
  files: 13
---

# Phase 206 Plan 03: The entry screens at 320 px in Finnish, Swedish and English Summary

`contestant-entry-phone` grew from 28 to 67 tests: every entry screen at 320 px in fi and sv, plus the set-password error, the questions overview, the longest question and the preview, each asserting nothing clipped. The tests were seen red under the clip plant (all 65 new and rewritten tests). The unplanted run found one real layout defect, a Finnish in-row label clipped by an unbreakable word, fixed with `wrap-anywhere` on `inputLabelClass`, and one test defect. The plan closes green: entry-phone 118/118, and the covering `perm-closed-project` run 1012/1012, where `contestant-entry-phone` +39 is the only change against `209-full-2`.

## What was done

- **Task 1** (`f57a329a0`): spec, admin-client language read/write, three whole-text fixture steps, config docblock. Title pin: 28 titles byte-identical, 39 added (17 `in fi`, 17 `in sv`, 5 en).
- **Task 2** (`dd30f6188`, `9a158726e`):
  - Red under the clip plant: `206-03-red`, 57 of the 65 failed at the clip step. `206-03-red-2` added letter-spacing and turned the remaining 8 red.
  - First unplanted run, `206-03-entry-phone-1`, had 8 failures. The image-upload button's `sr-only` text was a test defect, fixed in the step.
  - Second unplanted run, `206-03-entry-phone-2`, had 2 failures, which became the fix list: one row, the fi profile.
- **Task 3** (`299fa12e5`, `f61fae984`, `787ad342d`, `fa37c6a8b`):
  - The in-row label fix. The first attempt, `wrap-break-word`, ran red in `206-03-entry-phone`. The second, `wrap-anywhere`, ran green.
  - Operator decision OD-206-03-1, and `206-03-shortened.md` = `none`.
  - Green and covering evidence.

### Fix map

| Fix-list row | Class | Fix | Commits | Files |
|---|---|---|---|---|
| fi profile, the multiple-choice info question's in-row label (`[qu-info-multipleChoiceCategorical]` wider than the label) | 1 (an input row's label, not a Button's) | `inputLabelClass` gets `wrap-anywhere`; the label test requires it | `299fa12e5` (ineffective), `f61fae984` | `apps/frontend/src/lib/components/input/shared.ts`, `Input.labelWrap.svelte.test.ts` |
| test defect: sr-only text named as clipped | — | clip step skips elements with no visible text node | `dd30f6188` | `tests/tests/fixtures/shared/pageGeometry.fixture.ts` |

No change to `Button.svelte` or `app.css`, so no `buttonWrap.test.ts`. The `hyphens-none` count in `app.css` is still 2, as at `cd333bd66`. No catalogue change.

## Checks

| Check | Result |
|---|---|
| `yarn workspace @openvaa/frontend test:unit` (after `f61fae984`) | exit 0; 403 files passed, 1 skipped; 11538 tests passed, 33 skipped |
| `yarn workspace @openvaa/frontend check` | exit 0; 2626 files, 0 errors, 0 warnings |
| `vitest run src/lib/i18n/tests/translations.test.ts` | 645/645 |
| `yarn assert:comment-hygiene` | 0 violations |
| eslint on `shared.ts`, `Input.labelWrap.svelte.test.ts`, `pageGeometry.fixture.ts` | clean |
| `206-run-check.py 206-03-runs.md green --green --project contestant-entry-phone=67` | PASS |
| `206-run-check.py 206-03-runs.md covering --green --project contestant-entry-phone=67 --project contestant-entry-scan=45` | PASS |
| `git status --porcelain -- apps packages tests` | empty |

## E2E

| Run | Head | Result |
|---|---|---|
| `tests/e2e-runs/206-03-red` (clip plant) | `f57a329a0` | exit 1, non-void; 57/67 failed at the clip step, 0 did not run |
| `tests/e2e-runs/206-03-red-2` (plant + letter-spacing, grep of 12) | `f57a329a0` | exit 1; 12/12 failed at the clip step |
| `tests/e2e-runs/206-03-entry-phone-1` | `f57a329a0` | exit 1; 8 failed (sr-only test defect + fi label) |
| `tests/e2e-runs/206-03-entry-phone-2` (`run-dir unplanted`) | `dd30f6188` | exit 1; 2 failed (the fix list) |
| `tests/e2e-runs/206-03-entry-phone` | `299fa12e5` | exit 1; the same 2 failed. **Red, superseded by `-green`** |
| `tests/e2e-runs/206-03-entry-phone-green` (`run-dir green`) | `f61fae984` | exit 0, non-void; 118/118; `contestant-entry-phone` 67/67 |
| `tests/e2e-runs/206-03-perm-closed-project` (`run-dir covering`) | `f61fae984` | exit 0, non-void, restore ok; 1012/1012 in 137 projects, 0 failed/flaky/skipped/did not run; 66.6 min |

**Deltas against `209-full-2` (973):** `contestant-entry-phone` +39 (28 → 67), every other project +0 (table in `evidence/206-03-runs.md`).
- **Phase total:** 206-01 +0, 206-02 +0, 206-03 +39. No 207 plan has a SUMMARY. The total is +39, and 973 → 1012.
- **Title pins:** 28 titles unchanged, 39 added.
- **`admin-account-flows.spec.ts:161`:** did not recur (25/25).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Test steps] Three whole-text steps added to fixtures not listed in `files_modified`**
- **Found during:** Task 1
- **Change:** the plan asks for whole-text checks on three texts: "I have not set a password yet", "Use another email address" and the set-password field error. Three steps were added for them: `contestantLoginPage.expectNoPasswordYetShowsWholeText`, `contestantEmailSentPage.expectChangeAddressShowsWholeText` and `contestantSetPasswordGate.expectPasswordErrorShowsWholeText`. The plan named none of these fixture files, but this keeps locators out of the spec.
- **Commit:** `f57a329a0`

**2. [Rule 1 - Test defect] The clip step named sr-only text as clipped**
- **Found during:** Task 2, in `206-03-entry-phone-1`
- **Issue:** the image upload button's only text is an `sr-only` span. Its portrait bleeds over the row's edge on purpose (`-mr-8`). The step read `textContent`, so it measured the button as clipped text.
- **Fix:** the step measures only elements holding a non-empty text node outside any visually hidden element. The unplanted run was then made again.
- **Commit:** `dd30f6188` (`tests/tests/fixtures/shared/pageGeometry.fixture.ts`, outside the plan's file list)

**3. [Rule 2 - Shared state] The stored language is restored after each fi/sv signed-in group, not only in the file's `afterAll`**
- **Change:** each Finnish and Swedish group of signed-in screens writes the two accounts' stored `preferred_locale` back in its own `afterAll`. The file's `afterAll` does it again and asserts neither value is fi or sv.
- **Why:** this keeps the time an account sits with fi/sv stored short while other projects share the sessions.
- **Commit:** `f57a329a0`

**4. [Plan addition] A second red run with letter-spacing**
- **Issue:** under the plan's `nowrap` plant, 8 of the 65 tests stayed green: the en login and sign-in screens, and the password-reset screen in all three locales. Their texts are short enough to fit unwrapped.
- **Fix:** `206-03-red-2` adds `letter-spacing: 0.5em` to the plant and selects those screens. All 12 selected tests failed at the clip step, so all 65 are seen red.
- **Evidence:** `evidence/206-03-red-2.sh`

**5. [Plan wording] The fix touches `input/shared.ts`, not `Button.svelte`**
- **Issue:** the only layout defect was an input row's label, not a Button's. The fix is under `lib/components/**`, inside `files_modified`.
- **Fix:** the covering map's shared-component case applied, and its run is `206-03-perm-closed-project`. The first attempt, `wrap-break-word` (`299fa12e5`), did not work inside the flex `.label`, and its run `206-03-entry-phone` is red and superseded.

## Operator decisions

- **OD-206-03-1** (`206-OPERATOR-DECISIONS.md`): in-row labels may break a word wider than the whole label (`wrap-anywhere`). Before, the label test forbade every word-breaking utility.
  - **Alternatives:** accept the overflow, `min-w-min`, or change the seed name.
  - **To reverse:** remove the class and restore the old label test from `9a158726e`.

## Requirements

I18N-11 is **not** marked complete. Plan 04 also carries it (the CI1 views at 320 px in fi and sv), and the phase closes after the gap round. REQUIREMENTS.md stays Pending.

## Notes for later plans

- **Plan 04:** the covering map's runs are reusable. `206-03-perm-closed-project` at `f61fae984` covers the shared-component change, and its counts are the new reference: 1012, `contestant-entry-phone` 67.
- **Clip step change:** the clip step now ignores sr-only-only elements. Any later test relying on the old behaviour would see fewer offenders.
- **Run timing:** a targeted `contestant-entry-phone` run is 118 tests in about 5 min, and a covering `perm-closed-project` run takes about 67 min.
- **Seed name and review sheet (206-05/06):** the seed's `[qu-info-multipleChoiceCategorical]` question name now breaks mid-token in the fi profile at 320 px. That is the intended look for an overlong word. The review sheet may want to know that a long Finnish compound in a real question name breaks the same way.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: tests/tests/specs/contestant/contestant-entry-phone.spec.ts, evidence/206-03-runs.md (`run-dir red`, `red-2`, `unplanted`, `green`, `covering`), evidence/206-03-shortened.md (`none`), evidence/206-03-red.sh, evidence/206-03-red-2.sh
- FOUND commits: f57a329a0, dd30f6188, 9a158726e, 299fa12e5, f61fae984, 787ad342d, fa37c6a8b
- `206-run-check.py` green and covering: PASS
