---
phase: 229-milestone-close
verified: 2026-12-23T17:15:00Z
status: human_needed
score: 15/15 must-haves verified
overrides_applied: 0
human_verification:
  - test: "P13 again on the iPhone: `seed question`, VoiceOver on, double-tap Fully agree"
    expected: "VoiceOver says it is selected, the answer is saved and the page stays on the question"
    why_human: "Failed in the walk; fixed in 7d8f19d680 with unit tests, but no recheck on the phone is reported (229-WALK.md section 8)"
  - test: "M12 to M15 (branding colours, About hero, question import, look of the questions page) in Safari itself"
    expected: "As the rows of 229-WALK.md section 4 say"
    why_human: "Run by the other session in WebKit, not by hand in Safari (229-WALK.md section 8)"
  - test: "The ranking rows with VoiceOver, since they became one line (4834f7e825)"
    expected: "Each row's label and its Move up, Move down and Remove buttons are reached and named in order"
    why_human: "Changed after the VoiceOver rows were walked (229-WALK.md section 8)"
  - test: "The vertical list of seven answers on the phone (`seed question`, second question)"
    expected: "Seven answers under one another, each with its full text"
    why_human: "The walk's report does not mention it (229-WALK.md section 8); perm-question-weights proves the layout in Chromium"
  - test: "The questions table in Safari after a1b2a352be"
    expected: "'Visible to voters' and the other short labels break between words only"
    why_human: "WebKit on Linux does not hyphenate, so the automated check cannot show Safari's behaviour (229-WALK.md section 8, 229-10-FOLLOWUP.md section 5)"
---

# Phase 229: Milestone Close Verification Report

**Phase Goal:** The milestone is proven green end to end, accessible in the changed voter flows, and documented
**Verified:** 2026-12-23
**Status:** human_needed. No blocker, two warnings, five human items
**Re-verification:** No, initial verification
**Tree:** HEAD `b9ee9b7a1e`, final code commit `a1b2a352be`, full-run head `bf3a0b44a7`, evidence commit `f83a942591`. Outside `.planning/`, `git diff --stat` is empty between the run's head and HEAD, and between the evidence commit and HEAD

CLOSE-02's manual half was closed by the operator's words "Walk is finished". This report does not reopen it; the human items are the checks that 229-WALK.md section 8 says nobody made by hand.

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | SC1 / CLOSE-01 / D-03: one complete full run is green on the final code | VERIFIED | `tests/e2e-runs/229-close-full`: parsed `results.json` holds 1342 tests in 166 projects, all `expected`, each with one `passed` result; 0 skipped, flaky, unexpected or top-level errors. `exit` 0, `wrapper-exit` 0, no void marker, heartbeat at most 101 ms late, `worktree-status.txt` empty, preflight 1 success, restore ok |
| 2 | SC1: judged against the last full run with summed deltas | VERIFIED | `e2e_check.py green` rerun by the verifier: 1342 passed, `not passed: []`; every count in `229-expected-overrides.json` equals the count in `results.json`. The chain 1127 + 1 + 137 + 2 + 17 + 12 + 18 + 23 + 2 + 2 + 1 = 1342 adds up. The 1127 run's own data is not on this machine (info 1) |
| 3 | SC1: CI green on the same tree | VERIFIED | Run 51370768365, push to `ci-evidence/229-milestone-close`, head `f83a942591`, attempt 1: 12 of 12 jobs `success`; the only step not run is the failure-only functions log |
| 4 | SC1 / D-14: baselines only from the visual container, confirmed by CI | VERIFIED | Four images changed (5d3ebdf7a1, de2e6fbe49, 56e45260d8), the results pair and the contestant preview pair; 229-10-FOLLOWUP section 3 records the pinned container; CI `e2e-visual` green on the final tree; comparison limits unchanged in the phase |
| 5 | SC2 / CLOSE-02 / D-04: the automated accessibility matrix exists and passed | VERIFIED, with warning 1 | Every title quoted in the matrix of 229-VALIDATION.md is in the specs and passed in the full run, including light and dark axe scans of the hero pages, weights, live results and front page, and the 320 px and keyboard tests |
| 6 | SC2: no exclusion hides an axe failure | VERIFIED, with warning 1 | `tests/tests/utils/axeScan.ts` is the only place that builds a scan: the four WCAG 2.0/2.1 A and AA tags, no `disableRules`, no `exclude`, a hard zero gate on all violations. The one `withRules` call is an added contrast pass inside covered dialogs. All 398 axe attachments of the full run are empty lists |
| 7 | SC2: the walk | VERIFIED | Closed by the operator. 21 of 22 iPhone rows and all 15 Mac rows are ticked; P13 is left unticked with its fix named |
| 8 | SC3 / CLOSE-03 / D-11: docs and skills describe branding, video, weights, live results and the new settings | VERIFIED | Docs: `app-customization` (Branding, editor, Content pages), `video-content`, both `app-settings` pages, `the-voter-see-when-using`, `about/features`. The developers' settings table has a row for every leaf of `dynamicSettings.ts`. Skills: `components` (Video, PageHero, QuestionWeightInput, ResultsPreview), `admin-kit`, `database` (branding members), `matching` (question weights) |
| 9 | SC3: they agree with the code after the walk's last fixes | VERIFIED | The seven-answer list and the VoiceOver click are in the generated `QuestionChoices` page, and the component text matches its source; the branding save row is in `admin-kit.md:111` and the branding README. No doc or skill mentions the old search text or the two-line ranking row |
| 10 | D-01: base merged, our migrations at 00038 to 00040 | VERIFIED | Merge `005ac56b71`; `origin/akita-ship-wip` is an ancestor of HEAD; the migration freeze guard passes on 40 files |
| 11 | D-02: all 46 parked tests adopted, none left parked | VERIFIED | The seven removed specs held 6 + 7 + 11 + 8 + 2 + 8 + 4 = 46 tests; each adopting spec file made for them has at least as many `expect` uses as its parked source; no `throwaway` spec is tracked. The run directories named in the table exist |
| 12 | No test skipped or weakened | VERIFIED | No new `skip`, `only`, `fixme` or retry since the merge. Removed assertions are replaced by equal or stronger ones: the mail specs moved off `cheerio`, the election-picker absence sits in a helper that also checks name and info, and the admin login expectation follows the product change in eb20d94d17. Raised budgets carry measured reasons (`timeouts.ts:86-98`) |
| 13 | D-06, D-07: single election named; share event | VERIFIED | `results/[[electionTab]]/+layout.svelte:190-194`; `events.schema.ts:338-345` refuses `clipboard` with `cancelled`; `ShareAction.svelte` sends nothing on a failed copy; catalogue row and dated addendum in 228-PRIVACY-REVIEW.md |
| 14 | D-08, D-10, D-12, D-13, D-14 | VERIFIED | 229-D08-SLOW-LOAD.md names the unbundled dev server on a busy host and the waits stay; PROJECT.md says the four languages ship unreviewed; WALK section 7 names what is not covered; the publisher-logo todo is annotated and pending; the CI limit is 125 minutes with its reason |
| 15 | D-05 and the records: ROADMAP, REQUIREMENTS, STATE, PROJECT.md section v2.20 and WALK tell the same story | VERIFIED, with warning 2 | Same run, counts, CI link, final commit and open walk items everywhere; ROADMAP keeps 229 unticked as "Verifying"; the milestone is not called shipped. The phase's evidence branches on the remote are `229-early`, `-early-2`, `-early-3` and `229-milestone-close` |

D-09 (phase 223's assumptions) is a confirmation by the operator and has nothing to check in the code.

**Score:** 15/15 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `tests/tests/specs/perm/perm-content-pages.spec.ts`, `perm-question-weights.spec.ts`, `perm-results-preview.spec.ts`, `perm-small-ports.spec.ts` | adopted and new tests | VERIFIED | collected by `perm-content-pages` (16), `perm-question-weights` (12), `perm-org-matching` (17) and `perm-small-ports` (9) |
| `tests/tests/specs/voter/voter-research-hooks.spec.ts` | adopted tests | VERIFIED | project `voter-research-hooks`, 8 passed |
| `tests/tests/specs/voter/voter-research-hooks-free.spec.ts` | adopted tests, consent-free mode | VERIFIED | opt-in project; last run `229-06-analytics-consent-free`, 11 of 11 (info 2) |
| `tests/tests/utils/axeScan.ts` | strict scan core | VERIFIED | `assert-a11y-scan-wiring` reports 0 violations |
| `apps/frontend/src/lib/admin/questions/components/QuestionCategorySection.svelte` | labels break between words | VERIFIED | lines 150 and 264; test at `admin-questions.spec.ts:550` passed in the full run |
| `229-WALK.md`, `229-VALIDATION.md`, `229-expected-overrides.json` | closing records | VERIFIED | consistent with the run |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| full-run head `bf3a0b44a7` | HEAD | empty diff outside `.planning/` | WIRED |
| evidence commit `f83a942591` | HEAD | empty diff outside `.planning/`; no `.planning/` in its tree | WIRED |
| `ShareAction.svelte` | event schema | `track('share', result)` | WIRED |
| results layout | voter context | `electionsWithNominations`, `activeElection` | WIRED |
| adopted specs | `tests/playwright.config.ts` | `PERM_CHAIN` entries, `specMatch`, `voter-research-hooks` | WIRED |

### Checks Run by the Verifier

| Check | Result | Status |
|-------|--------|--------|
| Parse `results.json` of the full run | 1342 expected, nothing else | PASS |
| `e2e_check.py green` with the overrides | total 1342, none not passed | PASS |
| Decode every axe attachment | 398, all empty | PASS |
| `gh api` jobs of run 51370768365 | 12 of 12 success | PASS |
| `assert-a11y-scan-wiring`, `assert-comment-hygiene`, `assert-migrations-frozen` | 0 violations; manifest matches | PASS |

No E2E run, build or dev server was started. The phase declares no `probe-*.sh`.

### Requirements Coverage

| Requirement | Source Plans | Status | Evidence |
|-------------|--------------|--------|----------|
| CLOSE-01 | 01 to 08, 10, 11 | SATISFIED | truths 1 to 4, 10 to 12 |
| CLOSE-02 | 04, 05, 07, 09, 11 | SATISFIED | truths 5 to 7 |
| CLOSE-03 | 02, 08, 11 | SATISFIED | truths 8 and 9 |

No other requirement is mapped to Phase 229.

### Findings

| # | Severity | Where | Finding |
|---|----------|-------|---------|
| 1 | Warning | `tests/tests/utils/axeScan.ts:100-124` (`assertAxeGates`) | The scans assert `violations` and never read axe's `incomplete`. axe leaves the contrast of button and native select labels undecided, because daisyUI gives both a background image, so a label with too little contrast passes every scan. A chosen weight option once stood at 1.24:1 this way (fixed in 357198e415). Theme colours at rest are held to 4.5:1 by the unit-tested pair table; what a component combines on one element is not. A pending todo describes the fix (`2026-12-23-axe-leaves-button-and-select-contrast-undecided.md`) |
| 2 | Warning | `.planning/PROJECT.md`, section v2.20, "Owed" | That limit is not in the Owed list, which names only two of the todos found at the close, nor in 229-WALK.md sections 7 and 8. The question-import todo of the same day is missing too. Someone reading the sign-off does not learn of the limit |
| 3 | Info | 229-VALIDATION.md, "Expected test counts" | The data of the last full run (1127) is not on this machine. The comparison rests on the listed counts, on `229-01-admin-access-4` (1101) and on the overrides. The document says so |
| 4 | Info | project `analytics-consent-free` | Neither the full run nor CI collects it. Its last green run is on f4ae2fd6d7. `apps/frontend/src/lib/analytics`, the tracking context and its two specs have not changed since; the question pages it walks have |
| 5 | Info | `.github/workflows/main.yaml:562` | The comment gives the suite 1337 tests; it has 1342. The limit is still ample: the job took 65 of 125 minutes |
| 6 | Info | `STATE.md:5`, `STATE.md:73` | "current_plan: 13" and "Phases Complete: 2 of 13" are stale beside `completed_phases: 12` |
| 7 | Info | `.claude/skills/components/SKILL.md` | The drift audit reports 2 commits since its last sync. The skill holds no statement those commits make wrong |
| 8 | Info | phases 227 and 228, `throwaway/` | Two empty, untracked directories remain on this machine |

Findings 5 to 8 need no new full run unless a file outside `.planning/` is changed: findings 5 and 7 are such files.

### Human Verification Required

From 229-WALK.md section 8, not checked by hand:

### 1. P13 on the phone after its fix

**Test:** `seed question`, VoiceOver on, double-tap Fully agree
**Expected:** It is spoken as selected, saved, and the page stays
**Why human:** The fix 7d8f19d680 has unit tests only for VoiceOver's click

### 2. M12 to M15 in Safari itself

**Test:** The four Admin App rows of the walk
**Expected:** As written there
**Why human:** They were run in WebKit by the other session

### 3. The ranking rows with VoiceOver

**Test:** Rank, move and remove options with VoiceOver on
**Expected:** Label and buttons are read and named in order
**Why human:** The row became one line after the VoiceOver rows were walked

### 4. The vertical list of seven answers on the phone

**Test:** The second question of `seed question`
**Expected:** Seven answers under one another with their full text
**Why human:** The walk's report does not mention it

### 5. The questions table in Safari

**Test:** `/en/admin/questions` at a normal window width
**Expected:** "Visible to voters" does not break inside a word
**Why human:** Safari hyphenates and WebKit on Linux does not

Not covered at all, by decision: Android with TalkBack, screen readers on Windows, native review of the translations. After deployment: the iPhone's share menu, hosted videos and captions, link previews.

### Gaps Summary

No gap blocks the goal. The final code is proven by one green full run and one green CI run on the same tree, the accessibility matrix is real and passed, and docs and skills match the code. The two warnings share one cause: the contrast of button and select labels is not judged by the scans, and the closing records do not say so.

---

_Verified: 2026-12-23_
_Verifier: Claude (gsd-verifier)_

---

## Orchestrator's corrections, 2026-12-23

- `analytics-consent-free` **is** in CI: the `e2e-tests` job has a step of its own for it (`.github/workflows/main.yaml:638`). In run 51370768365 it passed 11 of 11. It was also run here on the final code, `229-close-consent-free`: 11 of 11.
- The records this report calls stale or incomplete are fixed: PROJECT.md "Owed", 229-WALK.md section 8 and STATE.md.
- The test count in the comment at `main.yaml:562` stays for the next code change; it has no effect on a run.
- Warning 1 is closed: every scan judges the contrast of button and select labels since c6b67618fd, and none failed (`229-12-CONTRAST.md`). That changed the tests, so the final run and the CI run were repeated: 1346 of 1346 and 12 of 12 jobs on 80037323d8 (`229-close-full-3`, CI run 51489075786), after one CI failure fixed in a test. `229-VALIDATION.md` has the detail.
