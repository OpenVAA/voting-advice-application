---
phase: 226-live-top-results
plan: 08
subsystem: phase-close
tags: [live-top-results, e2e, throwaway, targeted-runs, a11y, view-transitions, privacy-allowlist]
requires: [226-01, 226-02, 226-03, 226-04, 226-05, 226-06, 226-07]
provides:
  - parked throwaway browser proof of LIVE-01..04 (phases/226-live-top-results/throwaway/226-live-top-results.throwaway.spec.ts), for Phase 229 to adopt
  - targeted runs of the existing projects that drive the changed surfaces, green at their baseline counts
  - the E2E device-state allowlist knows the voter's question weights and preview choice
affects: [228, 229, feat/localized-branding-images]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/voter-production/phases/226-live-top-results/throwaway/226-live-top-results.throwaway.spec.ts
  modified:
    - tests/tests/utils/privacyAllowlists.ts
    - tests/tests/utils/privacyAllowlists.test.ts
decisions:
  - "The E2E device-state allowlist gains VoterContext-questionWeights (localStorage) and voterContext-resultsPreviewOpen (sessionStorage): both are the voter's own choices written for the app's function, not visit identifiers. The weights key was missing since Phase 225, whose close did not run an analytics project"
  - "No product fix was needed: the throwaway was green on its first green run"
metrics:
  duration: ~3h30min (mostly E2E wall time)
  completed: 2026-12-20
  tasks: 3
  files: 3
---

# Phase 226 Plan 08: Phase close Summary

Live top results are proven in a browser by an eleven-test throwaway on `perm-org-matching` (red with the strip's wiring disabled, then green 595/595, then parked), and nine targeted projects are green at their baseline counts after one test-harness fix: the E2E device-state allowlist did not know the voter's question weights (Phase 225) or the preview's open choice (this phase).

## Tasks

| Task | Name | Commit | Result |
| ---- | ---- | ------ | ------ |
| 1 | Throwaway browser proof, red, green, parked | a9ac1db09 | red in `226-throwaway-red-2` as designed, green in `226-throwaway` 595/595 |
| 2 | Targeted runs of existing projects | 24829dd64 (allowlist fix) | nine projects green, counts equal baselines |
| 3 | Verification inputs, notices, commit, push | (this SUMMARY) | pushed to `origin/feat/voter-production-readiness` |

## Task 1: the throwaway

`tests/tests/specs/perm/226-live-top-results.throwaway.spec.ts`: serial, Desktop Chrome, hard assertions, no skip; `beforeAll` reads the settings row, each test writes its settings with `updateAppSettings` and restores the whole row with `replaceAppSettings` in `finally`; a fresh context per test (and a second fresh context in tests 10 and 11). Run through the uncommitted chain entry `{ name: 'perm-org-matching', specMatch: /[\\/](perm-org-matching\.spec|226-live-top-results\.throwaway\.spec)\.ts$/, workers: 1 }`; then `git checkout tests/playwright.config.ts`, the file moved to `phases/226-live-top-results/throwaway/` and only the parked copy committed (a9ac1db09). `tests/` equals HEAD apart from the later allowlist fix.

What it proves (all green in `226-throwaway`):
1. Off by default: no `voter-questions-preview` on Q1 or Q2 (LIVE-01).
2. A stored `{ enabled: true, numResults: 0 }` leaves the strip off: the strict stored member rejects it and parses as absent (T-226-01).
3. `{ autoAdvance: false, resultsPreview: { enabled: true, initiallyOpen: true } }`: on Q1 the toggle is `aria-expanded=false`; after Q1 = 5, still on Q1, it stays closed and shows no chips (the latch); Next: on Q2 it is open with two chips, `[CA1A]` 100 % then `[CA2A]` 50 % (visible `match-score`), accessible names `1. … , 100% match` and `2. … , 50% match`; no `[aria-live]`, `[role=status]` or `[role=alert]` in the strip. With `[CA2A]`'s `li` tagged: Q2 = 5, Next, Q3 = 1: `[CA2A]` leads 50 % against 33 %, still first on Q4, and its `li` still carries the tag (no remount) (LIVE-01, LIVE-02, LIVE-03).
4. `half-normal-double` weights: Q1 = 5, Q2 = 5 with the strip open (both 50 %, both `li`s tagged), then `2×` on Q2 through the Importance control: without leaving Q2, `[CA2A]` leads with 50 % and `[CA1A]` shows **33 %**; both tags kept (LIVE-02, LIVE-03).
5. `contents: []`: no `match-score` in the strip, chip names `1. [CA1A] …` with no comma (LIVE-01).
6. `{ initiallyOpen: false, minAnswers: 2 }`: closed on Q1 and Q2; opened on Q2 the placeholder reads "Answer 1 more question to preview your results"; answering Q2 replaces it with the list with no further click; closed again, Next: closed on Q3 and `sessionStorage['voterContext-resultsPreviewOpen']` is `false`; "Clear your answers" from the menu: the key reads `null` (D-04, start over clears the choice).
7. Candidate chip: `voter-questions-preview-drawer` opens with `[CA1A]`'s name, the URL is unchanged; Escape closes it and focus is on chip 1; no `/rest/v1/` request during open and close; `voter-questions-heading` is the same node (LIVE-03, LIVE-04, D-03, T-226-10).
8. `entityType: 'organization'`: the first chip is `[OR1]`; its drawer has `Basic Info` and `Opinions` tabs and no `Members` tab (LIVE-03).
9. With `createViewTransitionLog`: Q1 → Q2 by Next records a transition whose names include `results-preview` (hard positive control; the API is asserted supported); opening and closing the drawer adds no transition; no record has `dialogOpen` with names (LIVE-04, T-226-10).
10. A recording wrapper on `Element.prototype.animate` (elements inside the list only): the re-rank on Q3 records durations `[0, 0, 225, 225]` with motion (positive control, `DELAY.sm`); in a fresh context with `reducedMotion: 'reduce'` (asserted through `matchMedia` in the page) the same re-rank records `[]`, no animation at all (LIVE-03).
11. axe (`WCAG_TAGS`, `assertAxeGates`) on Q2 with the chips shown, after `awaitAnimationsSettled`: 0 violations in light, and 0 in a context created dark with `assertDarkThemeApplied` passing (WCAG 2.1 AA).

**Red proof.** `226-throwaway-red-2`, with the layout's `note` wiring replaced by `note={undefined}` (uncommitted, reverted with `git checkout` before the green run): tests 1 and 2 passed, test 3 failed at its first strip read (`voter-questions-preview-toggle` not found), serial mode left tests 4-11 not run (8); every other test of the run passed (586 passed = 584 + 2).

**The first red attempt was not evidence.** `226-throwaway-red` (exit 1): 58 admin tests failed (`admin-nomination-review` 34, `admin-contestants` 23, `admin-account-flows` 1) and 187 did not run, the throwaway among them. Root cause: the local database had migrations up to `00028` while the branch carries `00035` (the admin RPC returned `22023` where the spec expects `P0001`, the pending-tasks table was missing). `yarn db:reset` brought it to `00035`; no tree change. Every later run was on the reset database.

## Task 2 and the run table

Baselines: `224-10`'s `224-close-perm-org-matching` 584/584 (perm-org-matching 3) and `225-10`'s table (a11y-smoke 26, voter-journey-mobile 1, voter-results-redraw 5, cold-entry-dataroot 5, voter-alliance 1). For `performance`, `voter-nominations`, `analytics-default-standalone` and `analytics-consent-free`, recorded in no earlier run: `git diff --stat cbeba926d..a9ac1db09 -- tests` is empty, so the counts listed at the phase's last code state are the baselines, taken with `npx playwright test -c tests/playwright.config.ts --list --project <p>` counting only that project's lines (`PLAYWRIGHT_ANALYTICS_STANDALONE=1` for the two analytics ones). The allowlist fix changes no test count.

| Run dir | Project | Exit | Void | Passed (project) | Baseline | Delta |
| ------- | ------- | ---- | ---- | ---------------- | -------- | ----- |
| 226-throwaway-red | perm-org-matching chain + throwaway | 1 | no | 350 / 595 (58 failed, 187 did not run) | not evidence: stale database, see above | |
| 226-throwaway-red-2 | perm-org-matching chain + throwaway, wiring disabled | 1 | no | 586 / 595 (1 failed, 8 did not run) | the designed red | |
| 226-throwaway | perm-org-matching chain + throwaway | 0 | no | 595 / 595 (perm-org-matching 14) | 584 + 11; perm-org-matching 3 + 11 | +11 (the throwaway) |
| 226-close-voter-results-redraw | voter-results-redraw | 0 | no | 7 / 7 (5) | 5 | 0 |
| 226-close-cold-entry-dataroot | cold-entry-dataroot | 0 | no | 7 / 7 (5) | 5 | 0 |
| 226-close-a11y-smoke | a11y-smoke | 0 | no | 28 / 28 (26) | 26 | 0 |
| 226-close-voter-journey-mobile | voter-journey-mobile | 0 | no | 3 / 3 (1) | 1 | 0 |
| 226-close-voter-alliance | voter-alliance | 0 | no | 3 / 3 (1) | 1 | 0 |
| 226-close-performance | performance | 0 | no | 3 / 3 (1) | 1 (listed) | 0 |
| 226-close-voter-nominations | voter-nominations | 0 | no | 3 / 3 (1) | 1 (listed) | 0 |
| 226-close-analytics-default-standalone | analytics-default-standalone | 1 | no | 25 / 28 (2 failed, 1 did not run) | red, superseded | |
| 226-close-analytics-default-standalone-2 | analytics-default-standalone | 0 | no | 28 / 28 (26) | 26 (listed) | 0 |
| 226-close-analytics-consent-free | analytics-consent-free (`ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free`) | 0 | no | 7 / 7 (5) | 5 (listed) | 0 |

The `226-throwaway` run is also the targeted run of every project in the `perm-org-matching` chain (admin, contestant, perm and journey projects), each at its 224-close count. The other runs ran after a9ac1db09 on a tree whose `apps`, `packages` and `tests` were clean; `226-close-analytics-default-standalone-2` and `226-close-analytics-consent-free` ran on 24829dd64. Every wrapper restore was `ok`. No full suite and no CI evidence push (Phase 229). E2E_SLOW_HOST support is on this branch (3 workers); no run timed out.

**The analytics failure and its fix (24829dd64).** `analytics-gpc` "no prompt and no send under the signal" and `analytics-privacy` "the device holds only allow-listed state after the journey" failed with `localStorage: VoterContext-questionWeights, sessionStorage: voterContext-resultsPreviewOpen` outside the allowlist (the third test did not run behind the serial failure). Both keys are written on every voter journey: the persisted-state helper writes its default on construction, so the preview's choice key is present (as `null`) even when the preview is off. Neither identifies a visit; both are the voter's own choices, like the answer store beside them. The fix adds them to `ALLOWED_DEVICE_STATE` with a comment each, red first in `privacyAllowlists.test.ts` (3 failed, then 24 passed). The weights key has been missing since Phase 225, so the canonical `voter-prefs-tracking` project (the same four spec files at the tail of the perm chain) would have failed in Phase 229's full run as well; it is not run here because it pulls the whole chain, and `analytics-default-standalone` runs the same files. `analytics-consent-free`, the other consumer of the allowlist, was run as well. The fix touches no product file, nothing the throwaway or the other targeted projects read, so they were not repeated.

## Verification inputs for 226-VERIFICATION

**LIVE-02 (from 226-07).** After the split, on `e2e/base` (upper bound) one preview cell costs 1.45 ms (p90 1.98) per answer without submatches and 2.12 ms (p90 3.23) with them; the page without the preview computes no matches (0 `match` calls, 0.01-0.02 ms), where before every answer recomputed the whole tree (5.0 ms on `e2e/base`, 79 ms at 2000 candidates, 95-123 ms at 5000). The org cell is 0.06-0.21 ms with the imputation cached (0 `imputeParentAnswers` calls per answer). Verdict: no read deferral in this phase; deferring the cell read is the named follow-up above about 1000 candidates. Full tables in 226-07-SUMMARY.

**Browser numbers (logged, not asserted; `226-throwaway`, test 3, Desktop Chrome headless on a 4-CPU slow host under the suite's load).**
- Q3 choice click to `[CA2A]` leading the chips: 308 ms measured from the test runner, which includes Playwright's assertion polling; the in-page cost is in the Event Timing entries below.
- Next on Q3 to Q4's radiogroup visible: 111 ms.
- Event Timing (`PerformanceObserver`, `type: 'event'`, `durationThreshold: 16`, installed before load): 193 entries, max duration 56 ms; the six `click`s of the walk 24-32 ms each (event duration is rounded to 8 ms and spans to the next paint) with handler processing 1.4-4.8 ms; `pointerdown` processing 0.6-1.4 ms.
- Re-rank animation: `[0, 0, 225, 225]` ms with motion, none under reduced motion.
- Scores confirmed: Q1 = 5 → 100 / 50; + Q2 = 5 → 50 / 50; + Q3 = 1 → 50 / 33 (`[CA2A]` leads); Q1 = Q2 = 5 with Q2 at 2× → 50 / 33 (`[CA2A]` leads).

**Planning-time decisions recorded as decisions, not operator decisions.** Start over ("Clear your answers") clears the voter's open choice; the UI spec's empty message ("There are no matches to preview.") is used as written; the session key is `voterContext-resultsPreviewOpen`; the results page stays on `voterCtx.matches` with its output unchanged, and the keys-only `currentResultsEntityType` triggers no matching.

**For Kalle to confirm or check by hand.**
- **The auto-open latch at question change (a deviation from the letter of D-04).** D-04 says "keep collapsed but then auto-open when min answers is reached". The strip opens as the next question appears, not on the answer that meets the threshold (research A3, § 6), so the answer buttons never move under the pointer and the opening rides the question's view transition. Throwaway test 3 proves it: closed on the question whose answer met the threshold, open on the next. If Kalle wants the immediate open, drop the latch in `ResultsPreview.svelte` (`reachedAtQuestionStart`); the cost is a layout shift under the pointer.
- **Native review of the fr, lb, et and da copy** of the six `questions.resultsPreview.*` messages (f8d56e492): written by the agent, never reviewed by a native speaker.
- **A screen-reader pass** (VoiceOver or NVDA) of the disclosure and the chips: answer past the threshold; the strip is not announced on a re-rank, and each chip reads its rank, name and score (226-VALIDATION manual row).
- **The re-rank look with and without reduced motion**: toggle the OS setting and answer two questions (226-VALIDATION manual row). The throwaway proves only that the animation runs (225 ms) or does not.

## Flags for Kalle's localized-images branch (whole phase)

- **Changed:** `packages/app-shared/src/data/schemas/storedSettings.schema.ts`, 7c17894d2 (226-01): new member `questions.resultsPreview` (a strict object, `.optional().catch(undefined)`), the import of `RESULTS_PREVIEW_ENTITY_TYPES`, one sentence of the doc comment (the partial-preserve exceptions now name `questions.resultsPreview`). Same commit: `dynamicSettings.ts` (shipped default `resultsPreview: { enabled: false, … }`), `dynamicSettings.type.ts`, the schema test.
- **Catalogues:** `questions.json` in all seven locales gained the `resultsPreview` block (f8d56e492, 226-03).
- **Unchanged across the phase** (`git diff --name-only cbeba926d..HEAD`): storedImage, storedCustomization and staticSettings schemas, `ImageSlot.svelte`, `brandingActions.ts`, `brandingUpload.ts`, the provider's customization resolution, account mail settings.

## Notes for later phases

- **Phase 228 (analytics):** no preview events were added. A drawer opened from the preview reuses `EntityDetails`, so it can send `entityDetails_changeTab`, from the question route rather than from results; the privacy review may want a preview-origin parameter or none. The device keys `VoterContext-questionWeights` and `voterContext-resultsPreviewOpen` are now on the E2E allowlist (24829dd64).
- **Phase 229 (canonical suite, full run):** adopt or discard `phases/226-live-top-results/throwaway/226-live-top-results.throwaway.spec.ts` (it needs `workers: 1` on its project, or its own dataset, because it writes the settings row); when adopting, register the preview test ids (`voter-questions-preview`, `-toggle`, `-panel`, `-placeholder`, `-empty`, `-list`, `-item`, `-chip`, `-drawer`) in `testIds.ts`. The full run will include `voter-prefs-tracking` with the allowlist fix. The manual screen-reader pass stays open. Before any run on a host whose database predates the branch's migrations, `yarn db:reset` (the `--no-db-reset` runs assume the schema is current).

## Requirements evidence

| Req | Evidence |
| --- | -------- |
| LIVE-01 | 226-01 setting/resolver/strict member, 226-04 component; throwaway 1, 2, 3, 5, 6 |
| LIVE-02 | 226-02 lazy cells, 226-07 measurement; throwaway 3 and 4 (re-rank on answer and weight, no remount), timings above |
| LIVE-03 | 226-04 component, 226-05 placement; throwaway 3, 4, 7, 8, 10, 11 |
| LIVE-04 | 226-05 unrouted drawer closed in `beforeNavigate`; throwaway 7 and 9; `voter-results-redraw` and `cold-entry-dataroot` green |

## Deviations from Plan

**1. [Rule 3 - Blocking] Local database behind the branch's migrations**
- **Found during:** Task 1, run `226-throwaway-red`
- **Issue:** applied migrations ended at `00028`, the branch has `00035`; 58 admin tests failed and the throwaway did not run
- **Fix:** `yarn db:reset`; red rerun as `226-throwaway-red-2`
- **Commit:** none (environment)

**2. [Rule 1 - Bug] E2E device-state allowlist missing two voter keys**
- **Found during:** Task 2, run `226-close-analytics-default-standalone`
- **Issue:** `VoterContext-questionWeights` (Phase 225) and `voterContext-resultsPreviewOpen` (this phase) are written on every voter journey and were not on the allowlist
- **Fix:** added both with comments, red-first unit test; reran `analytics-default-standalone` (`-2`) and also ran `analytics-consent-free`, the allowlist's other consumer
- **Files modified:** `tests/tests/utils/privacyAllowlists.ts`, `tests/tests/utils/privacyAllowlists.test.ts`
- **Commit:** 24829dd64

**3. Test 11's dark scan in a context created dark.** The plan named `page.emulateMedia({ colorScheme: 'dark' })` with `assertDarkThemeApplied`; that guard is documented to fail on a flipped page (persistent chrome stays light), so the dark scan uses a fresh context created with `colorScheme: 'dark'`, as the suite's other dark scans do.

**4. ROADMAP's Phase 226 line left unticked.** The plan's Task 3 ticks it; the operator's instruction for this run is to tick the plans only and leave the phase to verification.

## Self-Check: PASSED

- The parked spec exists; commits a9ac1db09 and 24829dd64 are in `git log`
- `226-throwaway` and every last `226-close-*` run have `wrapper-exit` 0 and no void marker; `226-throwaway-red-2` exists
- `tests/playwright.config.ts` and `apps/frontend/src/routes/(voters)/(located)/questions/+layout.svelte` equal HEAD; `tests/tests/specs/perm/226-live-top-results.throwaway.spec.ts` does not exist
