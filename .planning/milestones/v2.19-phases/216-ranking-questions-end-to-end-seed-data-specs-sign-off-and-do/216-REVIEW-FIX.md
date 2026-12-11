---
phase: 216-ranking-questions-end-to-end-seed-data-specs-sign-off-and-do
fixed_at: 2026-12-11
review_path: .planning/workstreams/preference-order/phases/216-ranking-questions-end-to-end-seed-data-specs-sign-off-and-do/216-REVIEW.md
iteration: 1
findings_in_scope: 6
fixed: 6
skipped: 0
status: all_fixed
---

# Phase 216: Code Review Fix Report

All six findings of 216-REVIEW.md are fixed: the warning and the five info findings, one commit each. None of them changes application behaviour. Each is in a test, a test helper or the demo generator, so the evidence for the fixes is the gates and the closing full run, `216-full`, made at the last fix commit.

| ID | Commit | Fix | Regression test |
|----|--------|-----|-----------------|
| WR-01 | a06a7b1e1 | The voter-journey test is retitled to what it asserts: "re-ranking the ranking question lowers the scores of the candidates who ranked it otherwise, keeps their order, and restoring it restores the scores". The comment now states four opposite pairs and two one-sided pairs. | Not feasible: the finding is the test's own title and comment. The retitled test runs in `216-full` (a title pin, count unchanged). |
| IN-01 | 13b53e1a1 [package] | Each `preferenceOrder` entry of the demo's `TYPE_PLAN` carries its `ranking: { choices, customData? }`. The plan's type is a union that requires it for a ranking, so the index-keyed `RANKING_PLAN` and its unchecked lookup are gone. | Not feasible as a failing runtime test: the guarantee is now a compile-time one, since a ranking entry without its plan does not typecheck. The emitted rows are unchanged (the faker call order is the same); the dev-seed template tests (323) and the whole unit gate pass. |
| IN-02 | 65f9c2b0e [package] | "carry" → "carries" in the docblock. | Not applicable (prose). |
| IN-03 | cd5403f4a | `skipToQuestion(page, heading)` → `skipToBaseRanking(page)`, with no parameter it could not honour. | Not applicable (a rename). The scan runs in `216-full`. |
| IN-04 | b84370ab0 | `rerank` first asserts that every ranked row offers Remove. The assertion's message names the cause, so a call on a complete ranking fails at once rather than after the action timeout. | Not feasible as a committed test: a test helper's failure path would need a spec that is meant to fail. The green path runs in voter-journey (`ranking matching`) in `216-full`. |
| IN-05 | eaf39b63a | One `createPageGeometry(page)` serves both geometry checks of step 13.6. | Not applicable (a refactor). It runs in contestant-journey in `216-full`. |

## Gates after the fixes

See 216-04-SUMMARY.md § Gates (the post-fix row) and § Closing full run.
