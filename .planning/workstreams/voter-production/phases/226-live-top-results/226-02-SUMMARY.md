---
phase: 226-live-top-results
plan: 02
subsystem: frontend voter context (matching)
tags: [svelte5, derived, matching, performance, voter-context]
requires: []
provides:
  - "MatchState { value, get, entityTypes, answerCount } and exported MatchStateDeps"
  - "voterCtx.getMatches(electionId, entityType) and voterCtx.getMatchAnswerCount(electionId, entityType)"
  - "resolveResultsEntityType({ availableTypes, entityTab })"
  - "matchState.testUtils.ts: referenceMatchTree and a two-election fixture with organizations and alliances"
affects: [226-03, 226-04, 226-05, 226-06, 226-07]
tech-stack:
  added: []
  patterns: ["per-cell $derived built inside a tree-keyed $derived (never on first read)", "answer-independent imputation cells"]
key-files:
  created:
    - apps/frontend/src/lib/contexts/voter/resultsEntityType.ts
    - apps/frontend/src/lib/contexts/voter/resultsEntityType.svelte.test.ts
    - apps/frontend/src/lib/contexts/voter/matchState.testUtils.ts
  modified:
    - apps/frontend/src/lib/contexts/voter/matchState.svelte.ts
    - apps/frontend/src/lib/contexts/voter/matchState.svelte.test.ts
    - apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts
    - apps/frontend/src/lib/contexts/voter/voterContext.type.ts
decisions:
  - "Cells take a closure for their imputed proxies; the closure is only invoked inside the cell's derived, so constructors read nothing reactive"
  - "The alliance cell holds two lazy imputation cells (with and without the organization proxies) and picks one by today's org-first condition, evaluated inside the match cell"
  - "The reference whole-tree builder lives in a shared matchState.testUtils.ts used by both test files"
metrics:
  duration: ~25 min
  completed: 2026-12-20
  tasks: 2
  files: 7
---

# Phase 226 Plan 02: Lazy match cells Summary

`matchState` now builds one `$derived` match cell per election and entity type, plus imputation cells that don't depend on the voter's answers, all inside a `$derived` keyed on the tree. Reading one cell computes only that cell, parent imputation runs once per tree, and `value` is unchanged. The voter context gains `getMatches` and `getMatchAnswerCount`, and `currentResultsEntityType` now reads only the entity-type keys, so the filter context's always-on effect no longer computes matches on the question pages.

## Tasks

| Task | Name | Commits | Files |
| ---- | ---- | ------- | ----- |
| 1 | Lazy match cells and cached imputation | 2b411c882 (test, red), 08803487b (feat) | matchState.svelte.ts, matchState.svelte.test.ts, matchState.testUtils.ts |
| 2 | Voter context single-cell, count and keys-only reads | a2c4e9852 (test, red), 647b01550 (feat) | resultsEntityType.ts, resultsEntityType.svelte.test.ts, voterContext.svelte.ts, voterContext.type.ts |

## TDD record

- **Task 1, red (2b411c882):** 4 tests failed and 82 passed. These failed: the single-cell test (`state.get is not a function`), the keys-only test, the unknown-id test, and the imputation-cache test (`imputeParentAnswers` was called 8 times where 2 were expected). The 74-case equality matrix passed against the old code, as expected, because it pins the contract.
- **Task 1, green (08803487b):** 86/86 passed. One test bug was fixed before the green commit: the keys-only test called `referenceMatchTree(d)`, which uses the same spied algorithm, before it asserted zero `match` calls. The assertion now comes first.
- **Task 2, red (a2c4e9852):** the file failed to load because `./resultsEntityType` did not exist yet.
- **Task 2, green (647b01550):** 4/4 passed, including the zero-`match` keys-only resolution over 3 answer changes.

## Test counts

- `matchState.svelte.test.ts` went from 8 to 86 tests. The matrix has 72 cases (3 methods × 3 submatch sets × below/above `minAnswers` × 2 weight sets × 2 section orders). On top of that are 2 org-first edge cases (organizations below the gate while alliances are above it, and an empty organization section), plus the single-cell, keys-only, unknown-id and imputation-cache tests. No existing expectation changed.
- `resultsEntityType.svelte.test.ts` is new, with 4 tests.
- `vitest run src/lib/contexts src/routes/(voters)`: 51 files and 1005 tests, all green. The results `layout.svelte.test.ts` is among them.
- The whole frontend vitest run: 530 files passed and 1 skipped, with 14202 tests passed and 33 skipped.
- Frontend `yarn check`: 4373 files, 0 errors, 0 warnings.
- E2E: none. The plan prescribes no E2E run and makes no UI change.

## Deviations from Plan

1. **[Rule 3 - Blocking] Test file name.** The plan names `resultsEntityType.test.ts`, but its integration case needs `$state` and `$effect.root`, which only compile in `*.svelte.test.ts`. The file is `resultsEntityType.svelte.test.ts`, so it runs in jsdom rather than node.
2. **Shared test helper.** The reference builder and fixture live in `matchState.testUtils.ts`, which Task 2's own text allows, and both test files use it. `MatchStateDeps` is now exported so the helper can be typed.
3. **Type fix in the Task 2 test.** `svelte-check` rejected an inferred union type in the answer-change array. It is now typed explicitly. This went into the feat commit.

## Threat model

- T-226-03 (integrity of advice) is mitigated. The equality matrix uses `toStrictEqual`, and it also checks key order at the tree and election levels. The org-first and below-threshold alliance cases are pinned.
- T-226-04 (client CPU) is mitigated. The spy tests show that one read costs one `match` call, a keys-only read costs none, and imputation runs once across answer changes.

## Self-Check: PASSED

All created files exist, and the commits 2b411c882, 08803487b, a2c4e9852 and 647b01550 are in `git log`.

## Known Stubs

None.

## Flag list for the localized-images branch

None of the branding or schema files listed in 226-01's output were changed by this plan.
