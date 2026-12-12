---
phase: 200-accessible-component-patterns-and-scan-coverage
verified: 2026-11-29T16:20:00Z
status: passed
score: 4/4 must-haves verified
overrides_applied: 0
---

# Phase 200: Accessible Component Patterns and Scan Coverage Verification Report

**Phase Goal:** The shared components candidates use follow their WAI-ARIA patterns and contrast rules, and every candidate state is in the axe scan, so the manual walk in Phase 206 starts from conforming parts.
**Verified:** 2026-11-29 at HEAD e8252aa40 (branch feat/v2.18-contestant-production, phases 197-200 merged)
**Status:** passed
**Re-verification:** No, this is the first verification

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Form-control edges on the shaded page measure at least 3:1 against it, in light and dark themes, by a computed-contrast test (A11Y-09) | VERIFIED | `apps/frontend/src/app.css:474` `.vaa-control-edge` (border `--border-width-md` solid `--control-edge-color` = `var(--color-secondary)`, line 78), unlayered in `utilities` so it beats daisyUI's border reset. It is applied to the input row and textarea (`input/shared.ts:13,30`), MultipleTextPart (`:186`) and Select (`:265`). The computed-contrast helper `tests/tests/utils/nonTextContrast.ts` paints colours to a canvas and composites ancestor backgrounds. In the merged full run: sign-in email/password light 4.60 / dark 4.72, register code field 5.74 / 6.25, register radios 8.33 / 6.16 (contestant-entry-scan, shaded frame), profile field on the unshaded page 5.15 / 5.59, terms checkbox 12.63 / 13.08. All are `expected`. |
| 2 | The unsaved-changes logout modal over a dirty profile, a dirty question and the dirty nomination-details editor, and the empty-answer candidate states, are in the axe scan and pass. The native `window.confirm` is a stated limit covered by behaviour tests (A11Y-10, amended) | VERIFIED | Scan entries: `cand-profile-unsaved-logout` and `cand-question-unsaved-logout` (`tests/tests/specs/a11y/contestant-a11y.spec.ts:240,262`), `nomination-details-unsaved-logout` (`perm-contestant-nominations/scans.spec.ts:464`, in `EDIT_CANDIDATE_SCANS`, declared via `declareScans`), and the empty state `nominated-questions-empty` (`perm-unnominated-entities.spec.ts:1003`), next to the existing `contestant-questions-none`. Each reach dirties the page, holds the clock still, fails the sign-out, presses Log out, expects the dialog and `expectModalSaysUnsavedAlone`. All eight scans (light and dark) are `expected` in v218-merged-full. The stated limit is in the docblock at `contestant-a11y.spec.ts:76`, which names the three behaviour tests. |
| 3 | Tabs has tablist/tab/tabpanel roles, a roving tabindex, and arrow, Home and End keys, shown by a keyboard test (A11Y-11) | VERIFIED | `apps/frontend/src/lib/components/tabs/Tabs.svelte` renders `role="tablist"` with `<button role="tab">`, `aria-selected`, `aria-controls`, `tabindex={selected ? 0 : -1}`, and handles ArrowRight/ArrowLeft (wrapping), Home and End with focus and automatic activation. `tabPanel.ts` supplies `role="tabpanel"` with the panel id and `aria-labelledby`, spread by both consumers (`EntityDetails.svelte:168`, results `+layout.svelte:105`). `focusNavigationTarget.ts:56` leaves focus on a tab, and the results goto uses `keepFocus`. Keyboard tests: `Tabs.svelte.test.ts` (ArrowRight, wrap, Home/End, other keys ignored; passes locally), plus browser tests "results entity tabs follow the arrow keys and keep focus" and "entity detail drawer tabs follow the arrow keys" (a11y-smoke, `expected`). |
| 4 | The Expander is a disclosure: a button with `aria-expanded` controlling its region, operable by Enter and Space, shown by a keyboard test (A11Y-12) | VERIFIED | `apps/frontend/src/lib/components/expander/Expander.svelte` renders `<button type="button" aria-expanded aria-controls={expanded ? contentId : undefined}>` with the content `<div id={contentId}>` rendered while expanded. No checkbox is left (the unit test asserts none). Keyboard test "the category expander of the questions list opens and closes with Enter and Space" (`contestant-a11y.spec.ts:531`) presses Enter (closes, focus kept) and then Space (opens). It is `expected` in the merged run and its red control failed against the old component (200-02). The jsdom suite `Expander.svelte.test.ts` passes (10 tests). |

**Score:** 4/4 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `apps/frontend/src/lib/components/tabs/Tabs.svelte` | APG tabs | VERIFIED | Substantive and used by EntityDetails and the results layout |
| `apps/frontend/src/lib/components/tabs/tabPanel.ts` | Panel attributes | VERIFIED | Exported from the barrel and spread by both consumers |
| `apps/frontend/src/lib/utils/focusNavigationTarget.ts` | Tablist carve-out | VERIFIED | Line 56, with a unit test |
| `apps/frontend/src/lib/components/expander/Expander.svelte` | Disclosure button | VERIFIED | Its consumers' fixtures moved to `button[aria-expanded]` |
| `apps/frontend/src/app.css` `.vaa-control-edge` + `--control-edge-color` | Control edge | VERIFIED | Applied in 4 control sources |
| `tests/tests/utils/nonTextContrast.ts` | Computed contrast | VERIFIED | Used by 3 specs |
| Scan entries (4 new unsaved/empty scans, ×2 themes) | axe coverage | VERIFIED | All pass in the merged run |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| Tabs `aria-controls="{baseId}-panel"` | consumer panel `id` | shared `id` prop + `tabPanelAttributes(tabsId, …)` | WIRED |
| Expander button `aria-controls` | content `id={contentId}` | `$props.id()` | WIRED (while expanded) |
| `.vaa-control-edge` | Input/Textarea/MultipleText/Select | class strings | WIRED |
| Unsaved scans | `declareScans` → shared `assertAxeScan` gate | entry tables | WIRED |

### Data-Flow Trace (Level 4)

Not applicable: these are presentational components and test coverage. The panel's `aria-labelledby` follows the live `activeTab` and `activeEntityType`.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Tabs/Expander/QuestionExtendedInfo/focus unit tests | `npx vitest run src/lib/components/{expander,tabs} …QuestionExtendedInfo… focusNavigationTarget` | 4 files, 39 tests passed | PASS |
| Whole frontend unit suite | `npx vitest run` (apps/frontend) | 345 files passed (1 skipped), 9716 tests passed | PASS |
| Comment hygiene guard | `yarn assert:comment-hygiene` | 0 violations | PASS |
| Merged full E2E (operator-run, read only) | `tests/e2e-runs/v218-merged-full/{exit,wrapper-exit,head,results.json}` | exit 0, head e8252aa40, 773 expected, 0 unexpected/flaky/skipped, no VOID marker | PASS |

No E2E run, stack command or `yarn db:*` was started by this verification.

### Probe Execution

Not applicable: the phase declares no probes.

### Requirements Coverage

| Requirement | Source Plan | Status | Evidence |
|-------------|------------|--------|----------|
| A11Y-09 | 200-03, 200-04 | SATISFIED | Truth 1 |
| A11Y-10 | 200-04 | SATISFIED | Truth 2 |
| A11Y-11 | 200-01 | SATISFIED | Truth 3 |
| A11Y-12 | 200-02 | SATISFIED | Truth 4 |

No orphaned requirements: REQUIREMENTS.md maps exactly A11Y-09..12 to Phase 200. Their rows still read Pending, and the orchestrator owns that file.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (all 45 files touched by `(200-*)` commits) | — | TBD/FIXME/XXX | — | None found |
| `apps/frontend/src/lib/components/expander/Expander.svelte` | 165 | `aria-controls` is absent while collapsed, and the content is not rendered then | Info | Allowed by the APG disclosure pattern (the controlled element need not exist while hidden). Documented in the component's Accessibility section |

### Process Gap (200-02)

200-02 changed the Expander from a hidden checkbox to a disclosure button. It ran only `vitest run src/lib/components/expander` and moved the E2E fixtures, but it did not run the whole frontend unit suite. `QuestionExtendedInfo.svelte.test.ts` still clicked the Expander's checkbox and failed silently past the plan and the phase's closing full run (200-full, 773/773 at 3954fabd3, which is E2E only). The orchestrator found it after the phase closed and fixed it in dda4edcdd (`test(200-02): open the arguments expander through its disclosure button`). The whole frontend unit suite now passes (re-run here: 9716 passed). Lesson: a plan that changes a shared component's DOM contract must run the full frontend unit suite, not only the component's own directory, and must grep the unit tests for the old selector as it grepped the E2E fixtures.

### Human Verification Required

None for this phase. The ROADMAP records "Operator: none (the manual checks are in Phase 206)". The plans defer no `<human-check>` items. Every success criterion is shown by automated tests that passed in the merged full run.

### Gaps Summary

There are no gaps. All four success criteria are present in the code, wired into their consumers, and proven by unit and browser tests. Those tests pass in the merged-branch full run (v218-merged-full, 773/773, head e8252aa40). The one defect found after the phase closed was the stale unit test from 200-02, and it is already fixed at dda4edcdd.

---

_Verified: 2026-11-29T16:20:00Z_
_Verifier: Claude (gsd-verifier)_
