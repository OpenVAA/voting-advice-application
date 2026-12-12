---
phase: 214-ranking-answers-in-the-contestant-app
fixed_at: 2026-12-11T00:00:00Z
review_path: .planning/workstreams/preference-order/phases/214-ranking-answers-in-the-contestant-app/214-REVIEW.md
iteration: 1
findings_in_scope: 2
fixed: 2
skipped: 0
status: all_fixed
---

# Phase 214: Code Review Fix Report

**Fixed at:** 2026-12-11
**Source review:** `.planning/workstreams/preference-order/phases/214-ranking-answers-in-the-contestant-app/214-REVIEW.md`
**Iteration:** 1
**Scope:** all (WR-01, WR-02; the review has no info findings)

**Summary:**
- Findings in scope: 2
- Fixed: 2
- Skipped: 0

The fixes were made in the main checkout, as the phase was. Each has a regression test that was run red before the fix and green after it. After the fixes, the gates were re-run at `5025cf974`: build, unit, lint:check with typecheck, and format:check all exit 0. The phase's closing full run, `tests/e2e-runs/214-full`, was made at that commit; its result is in `214-02-SUMMARY.md` and `214-VERIFICATION.md`.

## Fixed Issues

### WR-01: The overview holds the open answer of an emptied ranking even when the question takes no open answer

**Files modified:** `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/+page.svelte`, `.../questions/page.svelte.test.ts`
**Commit:** `94a4d07c2`
**Applied fix:** The emptied-ranking branch of `handleValueChange` holds the stored open answer only when `getCustomData(question).allowOpen` is true, as the question page's branch does. The page docstring and the handler's TSDoc say so.
**Test:** new "holds no open answer of an emptied ranking that takes none, and stores the next ranking without it". At HEAD it was red: `guard.active()` was `true`, and the next ranking was staged with the stale `info`. It is green after the fix. The test file's real `PreferenceOrderQuestion` is now built by `rankingQuestion(customData)`. The existing cases use `{ allowOpen: true }`, which matches the card stub they render, and they stay green.

### WR-02: Saving a ranking's deletion on the question page asks whether to leave with unsaved changes

**Files modified:** `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/+page.svelte`, `.../[questionId]/page.svelte.test.ts`
**Commit:** `5025cf974`
**Applied fix:** Once a stored deletion succeeds, `handleSubmit` clears `heldOpenAnswer` before it leads to the questions list, because the deleted row held the open answer too. The page docstring now says that Save of the deletion removes the open answer with the answer. Until then the page holds it and stores it with the next ranking.
**Test:** the existing "drafts the deletion of a stored ranking once it is emptied, and Save … leads to the questions list" now records `hasActiveNavigationGuard()` at the moment `goto` is called and expects `[false]`. At HEAD it was red: `expected [ true ] to deeply equal [ false ]`. It is green after the fix.

---

_Fixed: 2026-12-11_
_Fixer: Claude (gsd-code-fixer role, run inline)_
_Iteration: 1_
