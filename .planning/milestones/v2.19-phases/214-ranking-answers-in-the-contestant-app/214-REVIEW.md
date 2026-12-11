---
phase: 214-ranking-answers-in-the-contestant-app
reviewed: 2026-12-11T00:00:00Z
depth: standard
files_reviewed: 16
files_reviewed_list:
  - apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.ts
  - apps/frontend/src/lib/contexts/contestant/entityUserDataState.type.ts
  - apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.test.ts
  - apps/frontend/src/lib/contexts/contestant/contestantContext.svelte.test.ts
  - apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.ts
  - apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.test.ts
  - apps/frontend/src/lib/contestant/tasks/unanswered.test.ts
  - apps/frontend/src/lib/server/contestant/previewOpen.test.ts
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/+page.svelte
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/page.svelte.test.ts
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/+page.svelte
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/page.svelte.test.ts
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/+page.svelte
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/page.svelte.test.ts
  - tests/tests/specs/contestant/contestant-journey.spec.ts
  - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/ranking/RankingInput/+page.md
findings:
  critical: 0
  warning: 2
  info: 0
  total: 2
status: issues_found
---

# Phase 214: Code Review Report

**Reviewed:** 2026-12-11
**Depth:** standard
**Files Reviewed:** 16
**Status:** issues_found

## Summary

I reviewed the phase's diff (`06cb43487..605508f22`). It covers four areas:
- the stored deletion in the answer store and the autosave;
- the emptied-ranking branches of the questions overview, the question page and the profile;
- the profile's Save gate for an out-of-bounds info ranking;
- the unit pins and the contestant-journey step 18.8.

The store's part is sound:
- `deletedQuestionIds` counts an answer as deleted only when it was sent as `null` and is absent from the reply. A reply that still holds the key keeps the reply's value.
- `#written` records the deletion as `null`, and `init` removes it from an older read, so a re-read that began before the delete cannot bring the answer back.
- Both write paths, `save()` and `saveAnswers()`, pass what they sent.

The unanswered-question logic is unchanged: `unansweredQuestionsOf` already judged a ranking with `isAnswered`, and the plan's pins prove it by mutation. No new user-facing string is added, so no locale needs changes. The changed comments contain no planning references or historical narrative.

Both findings concern the open answer an emptied ranking leaves behind.

## Warnings

### WR-01: The overview holds the open answer of an emptied ranking even when the question takes no open answer

**File:** `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/+page.svelte:133-134`
**Issue:** When a stored ranking is emptied, the overview copies its stored `info` into `heldInfo` whether or not the question allows an open answer. A stored `info` on such a question is reachable: the answer can have been written while `allowOpen` was on, and the administrator then turned it off (the `perm-disable-allow-open` project's setting). The held text causes two problems:
- `holdsUnstored` becomes true, so leaving the overview asks about unsaved changes. No open-answer field is shown (the field renders only `{#if customData.allowOpen}`), so the user cannot see what would be lost.
- The next valid ranking is staged with `info` set from `heldInfo`, so the page stores an open answer the question no longer takes.

The question page's own branch gates the same hold on `allowOpen`, so the two pages disagree.
**Fix:** Hold the open answer only when `getCustomData(question).allowOpen` is true, as the question page does.

### WR-02: Saving a ranking's deletion on the question page asks whether to leave with unsaved changes

**File:** `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/+page.svelte:325,396-399`
**Issue:** Emptying a stored ranking that has an open answer sets `heldOpenAnswer`, so the open answer stays shown and is stored with the next ranking. When the user saves the deletion instead, `handleSubmit` stores it and calls `goto` to the questions list. `heldOpenAnswer` is still set, so `hasUnsaved` (`heldInfo != null`) is true and `PreventNavigation`'s `active()` is true when the navigation starts. The user who just pressed "Save and Return" is asked whether to leave with unsaved changes. If they confirm, the open answer is dropped anyway, because the deletion removed the row that held it. The existing test checks the guard before the save and that `goto` was called, but not the guard's state at that navigation.
**Fix:** A stored deletion takes the open answer with it. Clear `heldOpenAnswer` once the deletion is stored and before the `goto`, and say in the page docstring that Save of the deletion removes the open answer too.

---

_Reviewer: Claude (gsd-code-reviewer role, run inline)_
_Depth: standard_
