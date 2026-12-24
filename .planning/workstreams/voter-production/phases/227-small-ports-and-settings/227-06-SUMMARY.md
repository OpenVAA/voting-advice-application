---
phase: 227-small-ports-and-settings
plan: 06
subsystem: frontend voter election picker
tags: [nominations, election-picker, few-candidates, accessibility]
requires: [227-01, 227-02]
provides:
  - "countNominations, nominationScopeOf, electionsOnOfferByNominations, fewNominationTypesOf in #lib/routes/index.ts"
  - "elections/+page.ts returns { unavailableElectionIds, fewTypesByElection } and passes elections: offered to electionsStepOutcome"
  - "ElectionSelector props disabledIds and optionNotes ({ [electionId]: { unavailable?, warnings? } })"
affects: [227-07, 227-08, 227-09, 227-11]
key-files:
  created:
    - apps/frontend/src/lib/routes/electionsOnOffer.ts
    - apps/frontend/src/lib/routes/electionsOnOffer.test.ts
    - apps/frontend/src/routes/(voters)/elections/page.load.test.ts
    - apps/frontend/src/lib/components/electionSelector/ElectionSelector.svelte.test.ts
  modified:
    - apps/frontend/src/lib/routes/index.ts
    - apps/frontend/src/routes/(voters)/elections/+page.ts
    - apps/frontend/src/routes/(voters)/elections/+page.svelte
    - apps/frontend/src/lib/components/electionSelector/ElectionSelector.svelte
    - apps/frontend/src/lib/components/electionSelector/ElectionSelector.type.ts
decisions:
  - "When the offer is narrowed, the Questions redirect (constituency-first `done`) names the implied elections in `electionId`; otherwise the `(located)` load would imply from every election and send the voter back to /elections"
  - "Few-candidates warnings are keyed by index in their ids (`{groupName}-{electionId}-few-{i}`), because the selector receives the notes as translated strings"
  - "The counts read failure is logged with log.error and `{ err }`"
metrics:
  completed: 2026-12-21
  tasks: 3
---

# Phase 227 Plan 06: Election picker aware of nominations Summary

The elections load now reads `getNominationCounts`. An election that is held in scope and has no nominations of the `results.sections` types is left out of the offer. So when exactly one election has nominations, the picker is skipped with a 307 to the constituency step and that `electionId`. When the picker is shown, empty elections are listed disabled with a "No candidates yet" note. Where the election's constituency is known, an election with few nominations gets a few-candidates warning. A failed read, or no nominations anywhere, keeps today's behaviour.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | The offer helper, red tests first | 3acec1b16 |
| 2 | The elections load reads counts, offers, redirects and returns the notes | 140afc002 |
| 3 | Disabled options with notes in ElectionSelector and the page | d23785c94 |

## TDD record

- **Task 1:** red came first: the test file failed on the missing module. After the change, `electionsOnOffer.test.ts` (15) and `selectionOrder.test.ts` pass, 67/67 together.
- **Task 2:** red came first, with 10 of 11 failing. The single-election case passed while red, as intended: it pins today's redirect and that no counts are read. After the change, the elections tests plus `layout.tracking.test.ts` and `layout.load.test.ts` pass, 20/20.
- **Task 3:** red came first, with 4 of 7 failing. The two axe cases and the order case passed while red, because the notes did not exist yet. After the change, the selector (7) and the elections load (11) pass, 18/18.

## Verification

- `yarn workspace @openvaa/frontend check`: 0 errors and 0 warnings.
- The full frontend unit suite: 540 files passed and 1 skipped, with 14354 tests passed and 33 skipped. That is 33 more than after 227-05 (14321): 15 for the offer helper, 11 for the load and 7 for the selector.
- ESLint and Prettier are clean on every touched file.
- `git diff --stat` of `(voters)/(located)/+layout.ts` and of `apps/frontend/src/routes/contestant` is empty.

## E2E

No E2E run, delta 0.

**Known-red window:** from commit 140afc002 (the D-03 load change), the canonical `perm-missing-nominations` spec asserts the old behaviour and fails against the tree. Its template has two elections, and el-2 has no nominations. The load now skips the picker for el-1, so the spec's step of selecting both elections on `/elections` and then seeing the 'some' modal cannot happen. Plans 06 and 07 run no E2E, and execution is sequential. **Plan 227-08** rewrites the spec and its template and closes the window. As instructed, this window is recorded here and not in STATE.md.

## Notes for later plans

- `nominationScopeOf(election, constituencies)` is the most specific chosen constituency, else the election's `singleConstituency`, else `undefined`. `countNominations` without a constituency counts the whole election. Both filter on `electionRound === election.round`.
- `electionsOnOfferByNominations` returns the elections given unchanged when `counts` is `undefined`, or when no held election has a nomination.
- The load reads counts only when `dataRoot.elections.length > 1`, or when `fewNominationsWarningOn({ place: 'picker' })` is true. `fewTypesByElection` is filled only for elections whose constituency is known (constituency-first with `constituencyId`, any URL `constituencyId`, or a single-constituency election).
- On the page, the selection defaults to the elections chosen earlier, less unavailable ones. When none is left, it defaults to every selectable election. The ingress counts the selectable elections. `onDisabledPress` is unchanged.
- ElectionSelector without `disabledIds` or `optionNotes` renders the same elements and attributes as before. A unit test compares the markup with and without empty props. Measured against the previous component, the only difference is Svelte's `<!---->` block anchors, which are comment nodes. The new test ids are `election-selector-option-row`, `election-selector-option-unavailable` and `election-selector-option-few-warning`.
- For plan 08's rewritten spec, the unavailable note text is `elections.noNominations.candidate` ("No candidates yet") with the default `results.sections`.
- Plan 09 still has to regenerate the component docs page for ElectionSelector's new props.

## Deviations from Plan

- **[Rule 1 - Bug] The constituency-first `done` redirect names the implied elections when the offer is narrowed.** Before this change, `_redirect('Questions', nextForward)` carried no `electionId`. With the offer narrowed, `(located)/+layout.ts` would have implied from every election, found two, and redirected back to `/elections`, which is a loop. The load now forwards `electionId: outcome.electionIds` only when the offer left an election out, so today's URLs for un-narrowed flows (for example `disallowSelection`) are unchanged. This is covered by the load test "names the only election with nominations when the constituency comes first". It is part of commit 140afc002.
- **Few-warning ids:** the ids use the warning's index (`-few-{i}`) instead of the entity type that UI-SPEC § 1b names, because the selector receives the warnings as already-translated strings. The ids are still unique per selector and per election.
- **Markup identity:** this is element- and attribute-identical, not byte-identical, because Svelte's block anchors add `<!---->` comments (see the notes above).
- The plan asked for the known-red window and progress to be recorded in STATE.md and ROADMAP.md. Neither was edited, as the orchestrator instructed.

## Self-Check: PASSED

- The four created files exist. Commits 3acec1b16, 140afc002 and d23785c94 are in `git log`.
