---
phase: 216-ranking-questions-end-to-end-seed-data-specs-sign-off-and-do
reviewed: 2026-12-11T08:20:00Z
depth: standard
files_reviewed: 24
files_reviewed_list:
  - packages/dev-seed/src/templates/e2e/base.ts
  - packages/dev-seed/src/templates/default.ts
  - packages/dev-seed/src/templates/defaults/questions-override.ts
  - packages/dev-seed/src/cli/help.ts
  - packages/dev-seed/README.md
  - packages/dev-seed/tests/templates/base.test.ts
  - packages/dev-seed/tests/templates/default.test.ts
  - packages/dev-seed/tests/integration/default-template.integration.test.ts
  - packages/matching/README.md
  - apps/docs/src/routes/(content)/about/features/+page.md
  - apps/docs/src/routes/(content)/publishers-guide/preparing/the-statements-or-questions-posed/+page.md
  - apps/docs/src/routes/(content)/publishers-guide/preparing/matching/+page.md
  - apps/docs/src/routes/(content)/developers-guide/backend/data-import-and-deletion/+page.md
  - .claude/skills/data/SKILL.md
  - .claude/skills/matching/SKILL.md
  - .claude/skills/matching/algorithm-reference.md
  - tests/playwright.config.ts
  - tests/tests/utils/ranking.ts
  - tests/tests/utils/testIds.ts
  - tests/tests/fixtures/contestant/contestantPreviewPage.fixture.ts
  - tests/tests/specs/voter/voter-journey.spec.ts
  - tests/tests/specs/contestant/contestant-journey.spec.ts
  - tests/tests/specs/a11y/a11y-smoke.spec.ts
  - tests/tests/specs/a11y/contestant-a11y.spec.ts
findings:
  critical: 0
  warning: 1
  info: 5
  total: 6
status: issues_found
---

# Phase 216: Code Review Report

**Reviewed:** 2026-12-11T08:20:00Z
**Depth:** standard
**Files Reviewed:** 24
**Status:** issues_found

## Summary

The diff from `f798cb43a` (215-full) to `3db228de8` covers the seed data, the journeys, the scans, the docs and the skills. It has no defect in application code, since the phase changes none. Every finding is in the tests or the seed generator. One is a test whose title and comment claim more than it checks. The other five are robustness or readability issues. The docs' worked examples and range table were checked by hand against the pairwise encoding: 1/6, 1 and 0.5/6, and the k = 1 bound of 2/n, are all correct.

## Narrative Findings (AI reviewer)

### WR-01: The voter's ranking-matching test claims a property it does not assert, and its pair count is wrong

**File:** `tests/tests/specs/voter/voter-journey.spec.ts` (describe `ranking matching`)

**Issue:** The title says that re-ranking "moves every candidate who ranked it by the same distance". The test asserts that both scores drop, that their order holds and that the restore gives the first scores back. It never compares the two drops. The comment then says "['d', 'c'] disagrees with ['a', 'b'] on 5 of the 6 choice pairs." Under the encoding, the two rankings order four pairs oppositely (a–c, a–d, b–c, b–d). The other two pairs (a–b, c–d) are ordered on one side only, at ½ each, so the change is 5 of 6 units, not 5 pairs. A reader who trusts the title would believe an equal-shift property is pinned when it is not. An equality of the displayed, rounded percentages could not pin it reliably anyway.

**Fix:** Retitle the test to what it asserts: the scores of the candidates who ranked differently drop, their order holds, and restoring the ranking restores them. Correct the comment to the four opposite pairs and two half pairs.

### IN-01: The questions override indexes `RANKING_PLAN` without a check

**File:** `packages/dev-seed/src/templates/defaults/questions-override.ts`

**Issue:** `RANKING_PLAN[i]` is read for every `preferenceOrder` entry of `TYPE_PLAN`. If an entry were added at an index with no plan, it would crash with `Cannot read properties of undefined (reading 'choices')`. That error does not name the template or the index.

**Fix:** Carry a ranking's choice count and bounds on its `TYPE_PLAN` entry, so the type requires them where the type is `preferenceOrder`, and drop the separate index-keyed table.

### IN-02: Grammar in the questions override's docblock

**File:** `packages/dev-seed/src/templates/defaults/questions-override.ts`

**Issue:** "Every 5th question (indices …) additionally carry" should read "carries".

**Fix:** "carries".

### IN-03: The a11y walker takes a heading it cannot honour

**File:** `tests/tests/specs/a11y/a11y-smoke.spec.ts` (`skipToQuestion`)

**Issue:** `skipToQuestion(page, heading)` always passes the fixed headings of base-1 to base-8, so it can only ever reach base-9. Any other `heading` fails after the eighth step. The parameter suggests a generality the function does not have.

**Fix:** Name it for what it does, `skipToBaseRanking(page)`, and drop the parameter.

### IN-04: `rerank` fails slowly and obscurely on a complete ranking

**File:** `tests/tests/utils/ranking.ts` (`rerank`)

**Issue:** The docstring says that a complete ranking offers Start over rather than Remove. If the helper is called on one anyway, `removeButtons.first().press` waits out the action timeout and reports a missing locator, not the cause.

**Fix:** Before removing, assert that every ranked row offers Remove, with a message naming the cause.

### IN-05: Two page-geometry fixtures where one serves

**File:** `tests/tests/specs/contestant/contestant-journey.spec.ts` (step 13.6)

**Issue:** `createPageGeometry(page)` is constructed twice on consecutive lines.

**Fix:** Construct it once and call both assertions on it.
