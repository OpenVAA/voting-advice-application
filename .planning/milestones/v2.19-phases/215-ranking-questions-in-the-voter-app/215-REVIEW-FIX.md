---
phase: 215-ranking-questions-in-the-voter-app
fixed_at: 2026-12-11T04:00:00Z
review_path: .planning/workstreams/preference-order/phases/215-ranking-questions-in-the-voter-app/215-REVIEW.md
iteration: 1
findings_in_scope: 2
fixed: 2
skipped: 0
status: all_fixed
---

# Phase 215: Code Review Fix Report

**Fixed at:** 2026-12-11
**Source review:** `215-REVIEW.md`
**Iteration:** 1

**Summary:**
- Findings in scope: 2 (every severity, as the operator asked)
- Fixed: 2
- Skipped: 0

## Fixed Issues

### WR-01: A stored voter ranking that ensures to no answer shows the entity's ranking with no notice

**Files modified:** `apps/frontend/src/lib/dynamic-components/entityDetails/EntityOpinions.svelte`, `apps/frontend/src/lib/dynamic-components/entityDetails/EntityDetails.svelte.test.ts`, the generated `EntityOpinions` docs page
**Commit:** `0db61e468`
**Applied fix:** The voter's answer is now `question.ensureAnswer(answers?.answers?.[id])`, so the notices and the displays agree on what counts as answered. This holds for every question type, as the entity's side already did through `getAnswer`. The docstring says an answer the question does not accept counts as no answer.

**Regression test (red first):** a new `EntityDetails` case, "shows the candidate's ranking under the notice when the voter's stored ranking holds no current choice". The voter's stored ranking is `['gone']`. Before the fix it failed: the first `.small-label` was the display's not-ranked line, because no notice rendered at all. After the fix it passes with the `youHaventAnswered` notice and the candidate's ranking `B, A`. `src/lib/dynamic-components/entityDetails` and `src/lib/components` pass 741/741, and typecheck has 0 errors.

### IN-01: InfoAnswer's docstring misstates the elements it renders

**Files modified:** `apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte`, the generated `InfoAnswer` docs page
**Commit:** `4641c76f2`
**Applied fix:** The docstring now names the `<div>` of tag `<span>`s of the tag format, one `<a>` per link, and the ranking's `RankingDisplay`. The docs page was regenerated, and `validate:links` reports 0 findings.

**Regression test:** not feasible for prose. The generated page carrying the new wording (`grep` of "div>` of tag" = 1) is the check.

## Verification after the fixes

The gates, the six targeted runs and the phase's closing full run were made at the final code commit, after both fixes. They are recorded in `215-02-SUMMARY.md`.

---

_Fixed: 2026-12-11_
_Iteration: 1_
