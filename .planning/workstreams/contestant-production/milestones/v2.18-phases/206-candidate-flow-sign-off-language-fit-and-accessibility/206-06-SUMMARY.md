---
phase: 206-candidate-flow-sign-off-language-fit-and-accessibility
plan: 06
subsystem: i18n-review
tags: [i18n, translation-review, screenshots, playwright, I18N-10]
requires:
  - "206-05: translation-review:export (CSV + JSON twin, --shortened, --widths)"
  - "206-03: the entry-flow screens of contestant-entry-phone and evidence/206-03-shortened.md (none)"
  - "206-01: evidence/206-run-check.py, tests/e2e-runs/206-db-check.sh"
provides:
  - "translation-review-shots: an opt-in project (PLAYWRIGHT_REVIEW_SHOTS) that captures the entry flow's 18 screens in fi and sv at 390 px and writes label-widths.json measured at 320 px"
  - "captureForReview (tests/tests/utils/reviewShots.ts): a no-op unless PLAYWRIGHT_REVIEW_SHOTS is set; waits for loading indicators and finite animations to end before a full-page screenshot"
  - "206-review/: fi.csv, sv.csv, their JSON twins, label-widths.json, 24 screenshots per locale and the reviewers' README"
affects: [206-10, 206-11]
tech-stack:
  added: []
  patterns:
    - "opt-in artefact capture beside a default spec: an env-gated helper that returns at once when unset, so titles, counts and assertions stay the same"
    - "screenshots written under <outputDir>/<test>/<locale>/<nn>-<screen>.png and copied out right after the run"
key-files:
  created:
    - tests/tests/utils/reviewShots.ts
    - tests/tests/specs/review/translation-review-shots.spec.ts
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-review/README.md
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-review/fi.csv
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-review/sv.csv
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-review/fi.json
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-review/sv.json
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-review/label-widths.json
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-review/shots/
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-06-runs.md
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/deferred-items.md
  modified:
    - tests/playwright.config.ts
    - tests/tests/specs/perm/perm-contestant-nominations/locales.spec.ts
    - tests/tests/utils/invitationConstants.ts
    - tests/tests/specs/admin/admin-nomination-review.spec.ts
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-OPERATOR-DECISIONS.md
decisions:
  - "206-06: review screenshots are full-page PNGs at 390 px for the entry flow and 320 px for the nomination editor, named <nn>-<screen>.png; artefacts, not baselines"
  - "206-06: the shots spec seeds its codes on the entry-scan pair of reserved candidates under its own prefix review-shots- (added to INVITATION_ADDRESS_PREFIXES), so it is run alone"
  - "206-06: label-widths.json takes the narrowest box of each kind over six screens in fi and sv; a button's box is the narrower with-icon one (178 px; 220 px without)"
  - "206-06: the 24 rows no screen shows stay in the sheets; the README lists them as probably unused (OD-206-06-1)"
metrics:
  duration: "about 2 h (three E2E runs of 37-42 min)"
  completed: 2026-12-06
  tasks: 3
  files: 16
---

# Phase 206 Plan 06: The fi and sv review pack Summary

The native reviewers' pack is ready to send. It holds `206-review/fi.csv` (1030 rows) and `sv.csv` (1033), exported at `18be0dbeb` with width limits measured at 320 px. It also holds 24 phone screenshots per locale: the 18 entry-flow screens at 390 px and the nomination editor's six steps at 320 px. An English README tells the reviewers what to fill, what to keep, where to stop and how to return the file. The capture is opt-in. With `PLAYWRIGHT_REVIEW_SHOTS` unset, the default list stays at 1016 and `perm-contestant-nominations` is green at 164/164 with no PNG written.

## What was done

- **Task 1** (`4aaf60950`, fixes `f7ab65a39` and `18be0dbeb`):
  - `reviewShots.ts` holds `REVIEW_SHOTS_ENABLED` and `captureForReview(page, testInfo, name)`.
  - The `translation-review-shots` project is gated like `visual-regression` and depends on `data-setup-base`, `auth-setup` and `data-setup-passwordless-session`.
  - The spec walks 18 screens × fi/sv, reached through the fit spec's page-object steps, with the fit spec's seeding, leftover assertion and stored-language restore. A widths test at 320 px writes `label-widths.json`.
  - `locales.spec.ts` calls `captureForReviewIn` after each of the six steps; it captures only for fi and sv. Titles and assertions are unchanged.
  - `review-shots-` is added to `INVITATION_ADDRESS_PREFIXES`.
- **Task 2** (`c4b68891c`):
  - Shot runs `206-06-shots-3` (43/43) and `206-06-editor-shots` (622/622), both at `18be0dbeb`.
  - The export for fi and sv, the README, `label-widths.json` and 48 PNGs (2.7 MB).
- **Task 3** (`d5178de47`): the green run `206-06-perm-contestant-nominations-2` at `f8a4f3962`, and the evidence file.

## Checks

| Check | Result |
|---|---|
| `yarn typecheck:tests` | exit 0 |
| eslint + prettier on the touched test files | clean (the config file is eslint-ignored) |
| `yarn assert:comment-hygiene` (files staged) | 0 violations |
| `yarn assert:e2e-coverage-tags` | 1016 tests in the default run, 6 of 6 tags |
| `yarn assert:a11y-scan-wiring` | 0 violations |
| `vitest … invitationConstants` | 2 passed (the new prefix begins no other) |
| default `--list` total | 1019 (1016 without @probe), before and after |
| `--list --project perm-contestant-nominations` titles | identical, apart from line numbers |
| `PLAYWRIGHT_REVIEW_SHOTS=1 --list --project translation-review-shots` | 43 tests in 6 files |
| Task 2 verify (sheets, twins, ≥ 20 PNGs per locale, "CSV UTF-8", BOM, both shot runs `--green`) | PASS |
| CSV contents | header `section,id,key,en,current,where shown,width limit,note,corrected,reviewer comment`; `corrected` empty on all rows; 121 "read first" and 113 width limits per sheet; shortened: none |
| Task 3 verify (`206-run-check.py green --green --project perm-contestant-nominations=164`, 0 review PNGs, names `209-full-2`) | PASS |

## E2E

| Run dir | Head | Result |
|---|---|---|
| `206-06-shots` | `4aaf60950` | exit 1: the widths test found no button with an icon. Superseded |
| `206-06-shots-2` | `f7ab65a39` | 43/43, but four screenshots were taken mid-transition. Superseded |
| `206-06-shots-3` (`green-shots`) | `18be0dbeb` | 43/43, non-void |
| `206-06-editor-shots` (`green-editor-shots`) | `18be0dbeb` | 622/622, non-void, 37.0 min |
| `206-06-perm-contestant-nominations` (`red-flake`) | `c4b68891c` | exit 1. `admin-nomination-review.spec.ts:1013` failed; 373 did not run (see Deviations) |
| `206-06-perm-contestant-nominations-2` (`green`) | `f8a4f3962` | 780/780, non-void, 41.9 min. `perm-contestant-nominations` 164/164, `admin-nomination-review` 47/47 |

**Deltas against `209-full-2`:** +0 for every project from this plan. The phase total is unchanged at +43: `contestant-entry-phone` +39, `contestant-identity-provider` +4, reference 1016. The opt-in project is not in the default run. **Title pins:** none added, renamed or removed. `admin-account-flows.spec.ts:161` passed (25/25).

## Deviations from Plan

### Auto-fixed issues

**1. [Rule 1 - Bug] The widths test found no full-width button with an icon**
- **Found during:** Task 2, run `206-06-shots`.
- **Issue:** the login, sign-in and registration screens hold only icon-less buttons.
- **Fix:** the test also measures the questions overview and the nominations view. The button limit is the narrower with-icon box (178 px); the without-icon box (220 px) is kept under `buttons` in the JSON.
- **Commit:** `f7ab65a39`

**2. [Rule 1 - Bug] Screenshots taken mid view-transition or with a loading button**
- **Found during:** Task 2, reviewing the shots of `206-06-shots-2`.
- **Issue:** 05, 06, 16 and 18 showed a cross-fade, or "Ladataan…" on the main button.
- **Fix:** `captureForReview` waits until no `loading-indicator` is rendered and every finite animation has finished, then shoots with `animations: 'disabled'`. This happens only when the variable is set.
- **Commit:** `18be0dbeb`

**3. [Rule 3 - Blocking] A focus race in `admin-nomination-review` turned the first green run red**
- **Found during:** Task 3, run `206-06-perm-contestant-nominations`.
- **Issue:** `ModalContainer` focuses the dialog's first field 225 ms after `showModal()`. The trace shows the spec's last-name fill ran 142 ms after the dialog was visible. Focus moved under it, so "Renamed Golf" was inserted into the first-name field.
- **Fix:** `fillNameRequest` waits until the first-name field is focused before typing. This is a test change only.
- **Deferred:** the product side, where the delayed focus also leaves a field already in use, is logged in `deferred-items.md`.
- **Commit:** `f8a4f3962`

**4. Helper name in `locales.spec.ts`**
- The rule `playwright/no-conditional-in-test` forbids the fi/sv condition inside the test body. It therefore lives in a module function, `captureForReviewIn(locale, page, testInfo, name)`, which calls `captureForReview`.
- The plan's `grep -c captureForReview` (≥ 6) counts its six call lines (8 in total).

**5. Plan TDD gates**
- The plan type is `execute`, not `tdd`. The opt-in spec only captures, so it has no red run; the evidence says so.

## Operator decisions

- **OD-206-06-1:** the 24 "not found by the map" rows stay in the sheets. The README lists them as probably unused and lets the reviewers skip them; no key is removed.

## Notes for later plans

- **206-10 (sitting / sending):**
  - The pack is in `206-review/`, ready to send: the two CSVs, `README.md` and `shots/`. The JSON twins stay with us.
  - The README names the export commit `18be0dbeb`. If the catalogues change before sending, re-export with absolute paths (the command is in `evidence/206-06-runs.md`) and update the README's counts and commit.
  - To refresh the screenshots: `PLAYWRIGHT_REVIEW_SHOTS=1 tests/scripts/e2e-run.sh … --project translation-review-shots` (2 min). For the editor's steps, add `--project perm-contestant-nominations --grep "locales:"` (about 37 min, since the closure runs whole). Then copy `tests/playwright-results/*/{fi,sv}/*.png` before the next run empties it.
- **206-11 (apply):** a returned sheet goes through `translation-review:apply --sheet <abs>/fi.csv --twin <abs>/fi.json`. The `section` column is extra and ignored by id.
- **Run alone:** the shots project writes on the `ca-scan-open`/`ca-scan-used` candidates, so do not run it beside `contestant-entry-scan` or `contestant-entry-phone`.
- **Deferred:** the dialog autofocus race (`deferred-items.md`). Other specs that type into a dialog's second field right after opening it may share it.

## State updates

- `roadmap.update-plan-progress 206 06 complete` overwrote the 206 coverage row; it is restored to `| 206 | C | I18N-10, I18N-11, A11Y-08, A11Y-13 | 4 |`.
- `state.update-progress` dropped `completed_phases` to 13 and the percent to 81; both are restored, to 14 and 89 (94 of 106 plans). Status and the activity lines are restored, and the plan counter reads 8 done with 206-09 next.
- I18N-10 stays Pending in REQUIREMENTS.md, since it is met only once the reviewed sheets are applied (206-11). `requirements.mark-complete` was not run.

## Known Stubs

None. The `corrected` and `reviewer comment` columns are empty by design: the reviewers fill them.

## Threat Flags

None. The pack holds catalogue text, test-data screenshots (seeded names and `@test.openvaa.local` addresses only) and widths. It holds no `.env` value, key or link.

## Self-Check: PASSED

- FOUND: tests/tests/utils/reviewShots.ts, tests/tests/specs/review/translation-review-shots.spec.ts, 206-review/{README.md,fi.csv,sv.csv,fi.json,sv.json,label-widths.json}, 206-review/shots/{fi,sv} (24 each), evidence/206-06-runs.md, deferred-items.md
- FOUND commits: 4aaf60950, f7ab65a39, 18be0dbeb, c4b68891c, f8a4f3962, d5178de47
- `206-run-check.py` green-shots, green-editor-shots and green (`perm-contestant-nominations=164`): PASS
