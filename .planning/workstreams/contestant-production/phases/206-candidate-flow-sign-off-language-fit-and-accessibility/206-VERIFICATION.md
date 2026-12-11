---
phase: 206-candidate-flow-sign-off-language-fit-and-accessibility
verified: 2026-12-11T20:40:00Z
status: human_needed
score: 4/5 must-haves verified (2 of them by accepted operator waivers)
covered_files: [".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-01-PLAN.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-01-SUMMARY.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-02-PLAN.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-02-SUMMARY.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-03-PLAN.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-03-SUMMARY.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-04-PLAN.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-04-SUMMARY.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-05-PLAN.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-05-SUMMARY.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-06-PLAN.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-06-SUMMARY.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-07-PLAN.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-07-SUMMARY.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-08-PLAN.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-08-SUMMARY.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-09-PLAN.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-09-SUMMARY.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-10-PLAN.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-10-SUMMARY.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-11-PLAN.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-11-SUMMARY.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-12-PLAN.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-12-SUMMARY.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-13-PLAN.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-13-SUMMARY.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-FINDINGS.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-OPERATOR-DECISIONS.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-SITTING.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-WALK.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/deferred-items.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-13-carry.md", ".planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-13-full-run.md", "apps/frontend/src/lib/components/button/Button.svelte", "apps/frontend/src/lib/components/button/Button.svelte.test.ts", "apps/frontend/src/lib/components/input/Input.labelWrap.svelte.test.ts", "apps/frontend/src/lib/components/input/shared.ts", "apps/frontend/src/lib/components/modal/ModalContainer.svelte", "apps/frontend/src/lib/utils/password-validation/passwordSuggestionShapes.ts", "apps/frontend/src/lib/utils/password-validation/passwordSuggestions.test.ts", "tests/tests/fixtures/shared/pageGeometry.fixture.ts", "tests/tests/specs/contestant/contestant-entry-phone.spec.ts", "tests/tests/specs/contestant/contestant-identity-provider.spec.ts"]
covered_digest: "v4:sha256:7bc5ea902234cffacbb531ceaa52a94d9b790e1411f34965fe671dde9d390bcb"
behavior_unverified: 0
overrides_applied: 2
overrides:
  - must_have: "The Contestant App's fi and sv strings are reviewed by native speakers the operator arranges, the corrections are applied, and the review is recorded with its date and scope (I18N-10)"
    reason: "OD-206-10-2: the operator reported that the native review of the fi and sv sheets (export at 18be0dbeb) returned no text changes, so nothing was applied. Recorded as Waived in REQUIREMENTS.md traceability. Not shown: returned sheets, the reviewers' roles, and any review of the strings changed after the export (22 in-scope fi/sv catalogue and mail files by 8ffec9705, 206-SITTING.md § Pack currency)."
    accepted_by: "operator (OD-206-10-2)"
    accepted_at: "2026-12-08"
  - must_have: "Passwords suggested by Chrome, Firefox and Safari (and the operator's password manager) on the set-password view are recorded, and each passes the rule list, or the rule list is changed so that it does, pinned by a test over the recorded shapes (A11Y-13)"
    reason: "OD-206-10-1: the operator skipped the browser-suggested password part (and carried rows C.7-C.9). SITTING is null and RECORDED_SHAPES is empty; only the publicly described shapes are unit-tested. Recorded as Waived in REQUIREMENTS.md traceability."
    accepted_by: "operator (OD-206-10-1)"
    accepted_at: "2026-12-08"
human_verification:
  - test: "Walk rows C.16-C.19 on staging with the identity provider's test identities, in fi and en, by keyboard and with a screen reader, light and dark, phone and desktop width (207-session-1-guide.md § Phase 206's staging rows): C.16 the selector's identity-provider panel at phone width; C.17 CI2 in its three classes; C.18 CI1 in its five variants; C.19 CI1 with a pending address, 'Use a different address' pressed by mistake. Record ROW C.1x=<pass|finding>."
    expected: "Each surface laid out without overflow, readable, one anchor per surface, the contact-support text a link (C.17), the party option worded as the catalogue says (C.18), the one-way switch acceptable with Log out or a new address as the way out (C.19). Any finding becomes its own fix. Alternatively the operator accepts the four rows as stated limits of A11Y-08 by an override (see Gaps Summary)."
    why_human: "Readability, contrast and the acceptability of the mis-press are a person's judgement through the real provider on the served build. The local E2E suite pins overflow and axe for these views (206-13-carry.md) but no keyboard or screen-reader pass of CI1/CI2 exists anywhere: not at the 206 sitting (not walked: environment), not at 207-09 (not walked, unattended), not at the 210 sitting (210-session.md: 'none was walked'). Todos 2026-12-09-a11y-08-c16..c19 are still in .planning/todos/pending/."
  - test: "Confirm what was walked for flow rows 5.3, 5.5 and 11.5 of 206-WALK.md (the browser or password manager suggests a password on the gate; the manager offers to save it under the address; the manager fills the sign-in screen)."
    expected: "Either the operator confirms these were walked with a browser's built-in suggestion/autofill and they pass, or the three rows are re-marked 'skipped (OD-206-10-1)' like C.7-C.9, and A11Y-08's '49 flow rows pass' note is corrected to the true count."
    why_human: "The record contradicts itself: the three rows read 'pass' in all four columns, while the Recording table says 'Password manager used: none: password part skipped (OD-206-10-1)' and the password form below (which row 5.3 says to fill) has every row 'not used'. The walk table was filled from the operator's aggregate report ('Walk passed', readers and versions not recorded), so only the operator can say which is right."
---

# Phase 206: Candidate Flow Sign-off (Language, Fit and Accessibility) Verification Report

**Phase Goal:** A Finnish-, Swedish- or English-speaking candidate meets correct text that fits their screen, and the flow meets WCAG 2.1 AA as a person uses it, not only as the axe scan sees it. (One-liner: the entry flow fits 320 px in fi, sv and en; fi and sv strings are native-reviewed; the flow is walked by keyboard and screen reader and browser-suggested passwords are checked; every finding is fixed.)
**Verified:** 2026-12-11T20:40:00Z (retroactive; the phase closed 2026-12-08 through plan 206-13 without a VERIFICATION.md)
**Status:** human_needed
**Re-verification:** No. Initial verification.

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | SC1 / I18N-11: every entry-flow screen and its longest button labels fit 320 px in fi, sv and en, shown by a browser test per locale | VERIFIED | `contestant-entry-phone.spec.ts` measures every signed-out, no-password, signed-in and answer screen at 320 px in en and, under `FIT_LOCALES = ['fi', 'sv']`, in fi and sv; each ends in `createPageGeometry(page).expectNothingClipped()` (`tests/tests/fixtures/shared/pageGeometry.fixture.ts:97`). CI1 views at 320 px in fi/sv are in `contestant-identity-provider.spec.ts`. The `206-full` run directory is not on this machine (run on another box), so I read the latest full run on disk instead: `tests/e2e-runs/210-full-5` (head `c9e7db150`, 1018/1018, wrapper exit 0, void null) has `contestant-entry-phone` 67/67 with 17 "phone 320 in fi", 17 "phone 320 in sv" and 18 en "phone 320:" titles all `expected`, and `contestant-identity-provider` 48/48 with its 4 fi/sv 320 px titles `expected`. `git diff c9e7db150 HEAD -- apps/frontend packages tests` is empty. |
| 2 | SC2 / I18N-10: fi and sv strings native-reviewed, corrections applied, review recorded with date and scope | PASSED (override) | Waived by OD-206-10-2 (operator, 2026-12-08). The pack exists (`206-review/fi.csv`, `sv.csv`, README, shots); FINDINGS records the date (2026-12-08) and scope (export at `18be0dbeb`); no returned sheets, so `206-11-apply.md` applied nothing. Not shown: the reviewers' roles; review of strings changed after the export. This is an accepted waiver, not a pass. |
| 3 | SC3 / A11Y-08: the whole candidate entry flow (registration, sign-in, nomination, profile, answers, preview) is walked by keyboard alone and with a screen reader in fi and en, recorded; every defect found is fixed and pinned | UNCERTAIN (human needed) | Present: `206-WALK.md` records 49 flow rows (sections 1 to 11) as pass in fi kb / fi SR / en kb / en SR and carried rows C.1-C.15 pass or accepted, from the operator's report of 2026-12-08; the one defect found (F-01) is fixed (truth 5). Absent: the identity-provider registration surfaces C.16-C.19 (selector panel at phone width, CI2 in three classes, CI1 in five variants, the CI1 mis-press) were never walked by any person: "not walked: environment" at the 206 sitting, "not walked" at 207-09, and no line at the 210 sitting. No operator decision accepts them as limits of A11Y-08 (207-15-A routed them to phase 210, which did not walk them). Also, rows 5.3, 5.5 and 11.5 read "pass" while the record says no password manager was used and the password part was skipped. Readers, browsers and versions were not recorded. |
| 4 | SC4 / A11Y-13: browser- and manager-suggested passwords on the set-password view recorded, each passing the rule list (or the list changed), pinned by a test over the recorded shapes | PASSED (override) | Waived by OD-206-10-1 (operator, 2026-12-08). Code matches the recorded state: `passwordSuggestionShapes.ts` has `RECORDED_SHAPES = []` (line 58) and `SITTING = null` (line 63); `PUBLIC_DESCRIBED_SHAPES` is tested and `vitest run src/lib/utils/password-validation` passes 274/274 (run here). This is an accepted waiver, not a pass: no recorded browser suggestion exists. |
| 5 | Every defect the sitting found is fixed and pinned by a test (F-01: a `Button` with an `href` is announced as a link, not a button) | VERIFIED | `Button.svelte`: `elementRole = isButtonElement ? 'button' : isDisabled ? 'link' : undefined`, rendered as `role={elementRole}` before the spread of the caller's props, so a caller's own `role` wins (commit `c627eee91`, in HEAD). `Button.svelte.test.ts` § "Button — its role per element" covers no role on `<a href>`, `button` on `<button>`, `link` on a disabled or loading `<a>`, and the caller's role kept; `vitest run Button.svelte.test.ts` passes 23/23 (run here). Moved locators (`3f80765d5`, `perm-organization-editing`) are green in `210-full-5` (47/47). |

**Score:** 4/5 truths verified (truths 1 and 5 verified on code and run evidence; truths 2 and 4 by accepted operator waivers; truth 3 needs a human). 0 present-but-behavior-unverified.

### Findings vs fixes (206-FINDINGS.md)

| Finding | Kind | Disposition recorded | Checked against code/records | Result |
|---------|------|----------------------|------------------------------|--------|
| F-01 `Button` with `href` announced as a button (C.11, Ruling 2) | defect | fixed by 206-12 | Fix in `Button.svelte` at HEAD, unit tests pass, locators moved, full run green | FIXED |
| F-02 C.16-C.19 not walked | unwalked rows, not a defect | carried to 207-09 | 207-09: not walked (todos `2026-12-09-a11y-08-c16..c19`); 207-15-A routed them to 210; `210-session.md` § Phase 207's items routed here: "none was walked or read, so each stays pending". All four todos still in `pending/` | OPEN (human item 1) |
| F-03 C.20 served `default_locale` column walk not made | unwalked optional row (Phase 202's) | carried to 207-09 step 10 | 207 VERIFICATION truth 15: override, name half unshown, sv served once, routed to 210 by todo `2026-12-09-c20-...`; not walked at 210 | OPEN, but outside 206's requirements (a Phase 202 row; I18N-08/09 are not this phase's). Info only |
| Ruling 1 (`role="status"`) | ruling | keep as is | no change needed | CLOSED |
| C.4, C.5, PreventNavigation confirm | stated limits | accepted at the sitting | recorded in FINDINGS § Gap round decisions | CLOSED (accepted) |
| C.7-C.9 password managers in two browsers | skipped | OD-206-10-1 | todo `2026-10-16-178-entry-screens-with-two-browsers-and-one-password-manager.md` still pending | Under the A11Y-13 waiver |

So "every finding is fixed" holds for the one defect the sitting found. It does not hold as "the whole flow walked": F-02 was carried, never walked, and has no accepting decision for phase 206.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `tests/tests/fixtures/shared/pageGeometry.fixture.ts` | shared clipped-text step | VERIFIED | `expectNothingClipped()` at line 97; used by 4 spec files and the nomination-editor fixture |
| `tests/tests/specs/contestant/contestant-entry-phone.spec.ts` | fi/sv/en 320 px tests (+39) | VERIFIED | 67 tests in `210-full-5`, all passed |
| `tests/tests/specs/contestant/contestant-identity-provider.spec.ts` | CI1 at 320 px in fi/sv (+4) | VERIFIED | 48 tests in `210-full-5`, all passed |
| `apps/frontend/src/lib/components/input/shared.ts` (OD-206-03-1) | label breaks an overlong word | VERIFIED | `inputLabelClass` carries `wrap-anywhere` (line 18); `Input.labelWrap.svelte.test.ts` 14/14 pass |
| `apps/frontend/src/lib/components/button/Button.svelte` | role per element (F-01) | VERIFIED | see truth 5 |
| `apps/frontend/src/lib/utils/password-validation/passwordSuggestionShapes.ts` | shape harness with sitting guard | VERIFIED (empty by waiver) | `SITTING` null, `RECORDED_SHAPES` empty, harness tests green |
| `206-review/` | fi/sv sheets and reviewers' pack | VERIFIED (exists) | `fi.csv`, `sv.csv`, JSON twins, README, `label-widths.json`, shots |
| `206-WALK.md` | walk script, filled | PRESENT, contradictory in 3 rows | see human item 2 |
| `tests/scripts/manual-walk-setup.ts` | walk setup and teardown | not re-checked (not run: touches the shared stack) | |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `contestant-entry-phone.spec.ts` | `pageGeometry.fixture.ts` | `createPageGeometry(page).expectNothingClipped()` per screen and locale | WIRED | |
| `Button.svelte` `elementRole` | rendered element | `role={elementRole}` on `<svelte:element>`, before the `concatClass` spread | WIRED | caller's role overrides, tested |
| 206-FINDINGS F-02 | 207-09 session guide / todos | `206-13-carry.md`, `207-session-1-guide.md` § Phase 206's staging rows, todos c16..c19 | WIRED as a carry, never executed | |

### Data-Flow Trace (Level 4)

Not applicable: the phase's code changes are a role attribute, a CSS utility and tests; no rendered data source was added.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| F-01 role per Button branch | `npx vitest run src/lib/components/button/Button.svelte.test.ts` (apps/frontend) | 23 passed | PASS |
| Input label breaks only an overlong word | `npx vitest run src/lib/components/input/Input.labelWrap.svelte.test.ts` | 14 passed | PASS |
| Password rule list against public shapes; harness guard green with `SITTING` null | `npx vitest run src/lib/utils/password-validation` | 274 passed | PASS |
| 320 px fit in fi/sv/en | read `tests/e2e-runs/210-full-5/summary.json` and `results.json` (not re-run; E2E forbidden here) | 67/67 and 48/48, every locale title `expected` | PASS (read) |

### Probe Execution

No `scripts/*/tests/probe-*.sh` is declared by the phase. Step 7c: not applicable.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| I18N-11 | 206-01 to 206-04, 206-13 | Entry flow strings and long button labels fit 320 px in fi, sv and en | SATISFIED | Truth 1; `210-full-5` green with the fi/sv/en 320 px titles; no served or test change since |
| I18N-10 | 206-05, 206-06, 206-10, 206-11, 206-13 | fi and sv strings reviewed by native speakers and corrected | WAIVED (OD-206-10-2), accepted override, not a pass | Checkbox unticked, traceability "Waived (OD-206-10-2)". Review date and scope recorded; roles and post-export strings not covered |
| A11Y-08 | 206-08, 206-09, 206-10, 206-12, 206-13 | Whole candidate entry flow walked by keyboard and screen reader in fi and en, every defect fixed | NEEDS HUMAN (partial) | 49 flow rows and C.1-C.15 recorded; F-01 fixed. C.16-C.19 (identity-provider registration surfaces) never walked and not accepted as limits; rows 5.3/5.5/11.5 contradict the record. REQUIREMENTS.md marks it "[x] Complete" with a note; the evidence supports only partial completion |
| A11Y-13 | 206-07, 206-08, 206-10, 206-13 | A password a major browser suggests on the set-password view passes the rule list | WAIVED (OD-206-10-1), accepted override, not a pass | Checkbox unticked, traceability "Waived (OD-206-10-1)"; harness empty, as the waiver says |

No orphaned requirements: REQUIREMENTS.md maps exactly these four IDs to Phase 206.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (74 apps/packages/tests files touched by `(206-` commits) | - | TBD / FIXME / XXX | none found | - |
| `apps/frontend/src/lib/components/modal/ModalContainer.svelte` | ~150 | `setTimeout` focus after `showModal()` without checking `document.activeElement` | WARNING | Known a11y defect found in 206-06 (not by the walk): a fast keyboard or AT user who moves into a later dialog field within 225 ms has focus pulled back. Filed as `.planning/todos/pending/2026-12-08-206-dialog-delayed-autofocus-takes-focus-from-a-field-in-use.md`; no later phase in the milestone takes it |
| `206-WALK.md` | rows 5.3, 5.5, 11.5 | "pass" recorded for password-manager rows while the password part was skipped | WARNING | Evidence quality; human item 2 |
| `206-WALK.md` | Recording table | readers, browsers, OS and versions "not recorded" | INFO | D-76 recording fields empty; the walk rests on the operator's aggregate report |
| `206-SITTING.md` | Pack currency | 22 fi/sv files changed after the review export, not re-exported | INFO | Under the I18N-10 waiver |

### Human Verification Required

#### 1. A11Y-08 rows C.16-C.19 on staging

**Test:** With the identity provider's staging test identities, in fi and en, by keyboard and with a screen reader, light and dark, phone and desktop width, walk C.16 (selector's identity-provider panel at phone width), C.17 (CI2 cancelled/retry/noRetry), C.18 (CI1 five variants), C.19 (CI1 pending address, "Use a different address" pressed by mistake). Record `ROW C.1x=<pass|finding>` per the todos.
**Expected:** No overflow, readable contrast, one anchor per surface, the contact-support text a link, the party option worded from the catalogue, and the one-way switch acceptable. A finding becomes its own fix.
**Why human:** Only a person can judge readability and the mis-press through the real provider on the served build. Local E2E already pins overflow and axe (`206-13-carry.md`), but no keyboard or screen-reader pass of these surfaces exists anywhere on record.

#### 2. Rows 5.3, 5.5 and 11.5 of the walk

**Test:** The operator says whether these rows were walked (with a browser's own suggestion and autofill) or not.
**Expected:** Either they stand as pass, or they are re-marked "skipped (OD-206-10-1)" and A11Y-08's note in REQUIREMENTS.md is corrected from "49 flow rows pass".
**Why human:** The record contradicts itself (pass in four columns against "password manager: none, password part skipped"), and only the operator knows what happened at the sitting.

### Gaps Summary

No truth failed on code evidence: the 320 px fit is pinned in all three locales and green in the latest full run, and the one defect the sitting found (F-01) is fixed and unit-tested at HEAD. I18N-10 and A11Y-13 are not met as written. They stand as operator waivers OD-206-10-2 and OD-206-10-1, counted as accepted overrides, not passes.

What stops a `passed` verdict is A11Y-08. The identity-provider registration surfaces (C.16-C.19) are part of "the whole candidate entry flow (registration, ...)", and no person has walked them. They were carried from 206 to 207-09, routed from 207 to 210 by 207-15-A, and not walked at either session. No operator decision accepts them as limits of A11Y-08 for phase 206, and no later phase in the milestone remains to take them. REQUIREMENTS.md's "[x] Complete" for A11Y-08 overstates the record. The milestone audit already says the same: A11Y-08 is partial, C.16-C.19 never walked.

**If the operator chooses to accept the rows as stated limits instead of walking them**, add to this file's frontmatter:

```yaml
overrides:
  - must_have: "the whole candidate entry flow (registration, sign-in, nomination, profile, answers, preview) is walked by keyboard alone and with a screen reader in fi and en"
    reason: "C.16-C.19 (identity-provider panel, CI1, CI2, CI1 mis-press) accepted as stated limits: overflow and axe pinned locally per 206-13-carry.md; staging walk not done"
    accepted_by: "{operator}"
    accepted_at: "{ISO timestamp}"
```

Advisory, outside the success criteria: the dialog delayed-autofocus defect (`ModalContainer.svelte`) is a real keyboard/AT focus problem, filed as a pending todo, with no phase scheduled to fix it.

---

_Verified: 2026-12-11T20:40:00Z_
_Verifier: Claude (gsd-verifier)_
