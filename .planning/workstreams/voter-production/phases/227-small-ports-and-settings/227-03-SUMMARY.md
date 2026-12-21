---
phase: 227-small-ports-and-settings
plan: 03
subsystem: frontend voter context and matching
tags: [matching, distance-metric, nominations, voter-context]
requires: [227-01]
provides:
  - "toDistanceMetric(name) in #lib/utils/matching/index.ts"
  - "MatchStateDeps.algorithm: () => MatchingAlgorithm"
  - "VoterContext.nominationCounts and VoterContext.electionsWithNominations (reactive accessors)"
  - "nominationCountsOf, electionsWithNominationsOf, currentResultsElectionOf (pure, in nominationAndQuestionState.svelte.ts)"
affects: [227-07, 227-08, 227-09]
key-files:
  created:
    - apps/frontend/src/lib/utils/matching/distanceMetric.ts
    - apps/frontend/src/lib/utils/matching/distanceMetric.test.ts
    - apps/frontend/src/lib/contexts/voter/voterContext.nominations.svelte.test.ts
  modified:
    - apps/frontend/src/lib/utils/matching/index.ts
    - apps/frontend/src/lib/contexts/voter/matchState.svelte.ts
    - apps/frontend/src/lib/contexts/voter/matchState.testUtils.ts
    - apps/frontend/src/lib/contexts/voter/matchState.svelte.test.ts
    - apps/frontend/src/lib/contexts/voter/resultsEntityType.svelte.test.ts
    - apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts
    - apps/frontend/src/lib/contexts/voter/voterContext.type.ts
    - apps/frontend/src/lib/contexts/voter/nominationAndQuestionState.svelte.ts
decisions:
  - "The voter context holds the metric name as a primitive $derived and derives the MatchingAlgorithm from it; matchState calls deps.algorithm() inside each cell's $derived"
  - "The two projections and the current-results-election rule are pure functions the context's $deriveds call, because no unit harness constructs VoterContextProvider"
metrics:
  completed: 2026-12-21
  tasks: 2
---

# Phase 227 Plan 03: Distance metric and nomination projections in the voter context Summary

The `matching.distanceMetric` setting now reaches every match cell. The voter context derives the `MatchingAlgorithm` from the metric name, `matchState` reads it through a getter, and changing the metric recomputes the cells that have been read: the results list and the results preview both use those cells. The voter context also gains `nominationCounts` and `electionsWithNominations`, which are read from the nomination tree without computing a match. `currentResultsElection` rule 2 now picks the only election that has nominations.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | The metric through a getter, red tests first | f5850866b |
| 2 | nominationCounts, electionsWithNominations and the current-election rule | 8b9c595e8 |

## Measured unit scores (PORT-01)

Two Likert-5 questions with RelativeMaximum imputation. The voter answers (5,5), candidate A answers (5,1) and candidate B answers (3,3). The scores are the rounded `Match.score` the app displays.

| Metric | A | B |
| ------ | - | - |
| Manhattan | 50 | 50 |
| Euclidean | 29 | 50 |

## TDD record

- **Task 1:** red came first. `distanceMetric.test.ts` failed on its missing import. Four new `matchState distance metric` cases failed with `algorithm.match is not a function`, because the getter was not yet called. After the change, `distanceMetric.test.ts` and `src/lib/contexts/voter/` pass: 10 files, 161 tests. The cases are:
  - Manhattan scores 50/50.
  - Euclidean scores 29/50.
  - Inside `$effect.root`, an effect reads the same cell, which gives 50/50 and then 29/50 after the `$state` metric switches and `flushSync`.
  - Setting the metric to the same name, while an unrelated `$state` field changes, does not call `MatchingAlgorithm.prototype.match` again.
- **Task 2:** red came first, with 10/10 tests failing on the missing exports. After the change, `src/lib/contexts/voter/` plus `layout.tracking.test.ts` pass: 11 files, 173 tests. The cases are:
  - The counts tree from the plan gives `{ e1: { candidate: 3, organization: 1 }, e2: { candidate: 0 } }`, and `match` is called 0 times.
  - `electionsWithNominations` filters the elections and keeps the selection order. An election missing from the availability map is left out.
  - `currentResultsElection` picks `e1` when only `e1` has nominations and there is no tab. It also handles a tab, an unknown tab, several elections with nominations and none.

## Verification

- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- The whole frontend unit suite: 535 files, 14290 tests passed and 33 skipped. That is 17 more than after 227-02 (14273): 3 for `distanceMetric`, 4 for `matchState`, and 10 for the nomination projections.
- ESLint and Prettier are clean on `src/lib/contexts/voter/` and `src/lib/utils/matching/`.
- `grep "DISTANCE_METRIC.Manhattan" voterContext.svelte.ts` finds nothing.
- `grep "algorithm: {" contexts/voter/*.test.ts` finds nothing.
- `git diff --stat` of `(voters)/(located)/+layout.ts` is empty, so no load was touched.

## Notes for later plans

- Read `ctx.nominationCounts[electionId]?.[type]` and `ctx.electionsWithNominations` inside a tracking scope. Never destructure them. Both still need adding to the accessor list in `.claude/skills/components/context-reactivity.md`, which is plan 09's skill edit.
- `nominationCounts` follows the nomination tree. It covers only the selected elections at the voter's most specific constituency and only `results.sections` types. Types with no nominations are absent from the tree, so they are usually absent from the counts too, rather than 0. An election with no nominations is `{}`, or is missing when the voter has no constituency for it. For pickers before a selection exists, use the provider's `getNominationCounts` (227-02).
- `electionsWithNominations` is empty until nominations have settled. The results pages read it only after `(located)/+layout.svelte` sets `ready`.
- `currentResultsElectionOf({ tab, selectedElections, electionsWithNominations })` is exported. Results layouts that need the same fallback (plan 08) can call it, or read `ctx.electionsWithNominations` directly.
- Any test that builds `MatchStateDeps` must pass `algorithm: () => algorithm`.

## Deviations from Plan

- **[Rule 3 - Blocking]** `resultsEntityType.svelte.test.ts` also passed the algorithm as a value. Through `referenceMatchTree` this broke once the dependency became a getter, so it now passes `() => algorithm`. The file was not in `files_modified`. This was part of commit f5850866b.
- The two `matchState.svelte.test.ts` cases that built an inline Manhattan algorithm now use `fixtureAlgorithm()`, which builds the same algorithm, inside the getter. As a result, the `DISTANCE_METRIC` import in that test file is gone.
- No unit harness constructs `VoterContextProvider`, because every test that uses the context mocks it. So, as the plan's interfaces note allows, the projections were extracted as pure functions in `nominationAndQuestionState.svelte.ts`, and the context's `$derived`s call them. The `currentResultsElection` rule was extracted the same way, as `currentResultsElectionOf`, so its behaviour case is tested directly.
- STATE.md and ROADMAP.md were not edited, as the orchestrator instructed, although the plan's verification asked for it.

## E2E

No E2E run, delta 0. The metric still defaults to Manhattan, and no route or component reads the new accessors yet.

## Self-Check: PASSED

- `distanceMetric.ts`, `distanceMetric.test.ts` and `voterContext.nominations.svelte.test.ts` exist. Commits f5850866b and 8b9c595e8 are in `git log`.
