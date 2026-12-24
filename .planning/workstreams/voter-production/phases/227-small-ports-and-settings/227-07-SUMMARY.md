---
phase: 227-small-ports-and-settings
plan: 07
subsystem: frontend voter constituency picker and results
tags: [nominations, few-candidates, results, constituency-picker, accessibility]
requires: [227-02, 227-03, 227-06]
provides:
  - "constituencies/+page.ts returns { nominationCounts } (read only when the warning is shown on the picker)"
  - "the constituency picker's few-candidates status region (voter-constituencies-few-nominations, voter-constituencies-few-nominations-warning)"
  - "the results few-candidates warning (voter-results-few-nominations-warning) in the entity-tab layout"
  - "results single-election fallback and election picker over voterCtx.electionsWithNominations"
affects: [227-08, 227-09, 227-11]
key-files:
  created:
    - apps/frontend/src/routes/(voters)/constituencies/page.load.test.ts
    - apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/layout.svelte.test.ts
  modified:
    - apps/frontend/src/routes/(voters)/constituencies/+page.ts
    - apps/frontend/src/routes/(voters)/constituencies/+page.svelte
    - apps/frontend/src/routes/(voters)/constituencies/page.svelte.test.ts
    - apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/+layout.svelte
    - apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/layout.svelte.test.ts
    - apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/+layout.svelte
    - apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/[[entity=etSg]]/[[id]]/+page.svelte
decisions:
  - "Accordion: the results election picker is shown only when `voterCtx.dataRoot.elections.length > 1 && electionsWithNominations.length > 1`, with `electionsWithNominations` as its options. A voter who picks one of several elections no longer sees a one-option accordion."
  - "The `dynamic.results.multipleElections` ingress line follows the same count (`electionsWithNominations.length > 1`), because it tells the voter to choose an election in the picker"
  - "The constituency load returns `{ nominationCounts }` (undefined when the warning is off or the read fails) instead of returning nothing"
metrics:
  completed: 2026-12-21
  tasks: 2
---

# Phase 227 Plan 07: Few-candidates warnings on the constituency picker and results; results without empty elections Summary

The constituency picker and the results now show the few-candidates warning. On the constituency picker, the load reads `getNominationCounts` only when `fewNominationsWarningOn({ place: 'picker' })`. The page then renders a `role="status"` region that exists before any choice. After a pick, the region holds one `Warning` per (election, entity type) that has few published nominations in the constituency chosen for that election. In the results, the entity-tab layout shows one `Warning` for the tab in view, as a sibling before the list inside the tab panel, when `0 < voterCtx.nominationCounts[election][type] < threshold` and `showIn` includes `'results'`. All three results levels now fall back to the only selected election that has nominations, and the election picker lists only the elections that have nominations.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | Few-candidates warnings on the constituency picker | aa31ee5a3 |
| 2 | Results tabs without empty elections, and the results warning | c07a9dd39 |

## TDD record

- **Task 1:** red came first, with 8 of 15 failing: 3 of 6 in the load and 5 of 9 in the page. The redirect cases and the warning-off case passed while red, because they pin today's behaviour. After the change, 15/15 pass. The new cases are:
  - Load: no read while the warning is off or shown only in the results. With the picker on, the counts are returned. A rejected read returns no counts and logs once. Both redirects are kept.
  - Page: no region while the warning is off. The empty region is there before a choice. Choosing Municipality 1a adds one line (Regional, Region 1) into the same region node, and choosing Municipality 2a empties it. With two elections few, there are two lines in `dataRoot.elections` order. A type with no threshold adds no line. Failed counts give the region with no lines. Axe passes with a line shown.
- **Task 2:** red came first. In the election-tab layout, 3 of 6 new cases failed; in the entity-tab layout, 6 of 12. The negative cases passed while red, because there was no warning yet. After the change, `src/routes/(voters)/(located)/` passes: 5 files, 41 tests, including `layout.tracking.test.ts`, `layout.load.test.ts` and `page.guards.test.ts`. The new cases are:
  - Election-tab layout: with only e1 having nominations and no tab, the children render, with no picker and no multiple-elections line. Several elections with nominations and no tab render the picker instead of the children. Both elections appear as options when both have nominations. There is no picker when the voter selected one of two elections. An election without nominations is left out of the options. There is no picker for a single election.
  - Entity-tab layout: the warning is the panel's first child, and the list follows it. It has no `role` and no `aria-live`. It is not shown with a count of 0, a count equal to the threshold, a missing count, no threshold, `showIn: ['picker']`, or the parties tab without a party threshold. It is shown on the parties tab with a party threshold. It follows the only election with nominations when there is no tab. No `view-transition-name` appears on the warning or any ancestor. The list node is identical across count 8 → 2 → 8. Axe passes with the warning shown.

## Verification

- `yarn workspace @openvaa/frontend vitest run "src/routes/(voters)/constituencies/"`: 2 files, 15 tests passed.
- `yarn workspace @openvaa/frontend vitest run "src/routes/(voters)/(located)/"`: 5 files, 41 tests passed.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings (4407 files).
- The full frontend unit suite: 542 files passed and 1 skipped, with 14384 tests passed and 33 skipped. That is 30 more than after 227-06 (14354): 6 in the constituency load, 6 in the constituency page, 6 in the election-tab layout and 12 in the entity-tab layout.
- ESLint and Prettier are clean on every touched file.
- `git diff --stat` of `(voters)/(located)/+layout.ts` and `results/[[electionTab]]/+layout.ts` is empty.
- `git diff -U0 -- "apps/frontend/src/routes/(voters)/(located)/results" | grep -c "view-transition-name"` gives 0.
- `{@render children()}` is not wrapped in a new block. The warning is its own `{#if}` before the existing one.

## E2E

No E2E run, delta 0.

The plan asked for an accordion audit, which was done by reading the specs. All three specs that assert `electionAccordion` (`cold-entry-dataroot`, `voter-results-redraw`, `voter-journey`) walk the `e2e/base` dataset. The walk keeps both elections selected (el-reg and el-mun), and every constituency of both elections has candidate nominations (counted in the template). So `electionsWithNominations` has both elections, and each spec still sees the accordion. The comment at `cold-entry-dataroot.spec.ts:213` is still true, because the direct `voterCtx.dataRoot.elections.length > 1` read remains part of the gate, so it was not edited. `voter-results-redraw`'s picker shape (no election tab, two elections with nominations) still renders the picker instead of the list.

**Known-red window, still open:** `perm-missing-nominations` has asserted the old behaviour since commit 140afc002 in 227-06, and it fails against the tree. This plan does not close the window. **Plan 227-08** comes next, rewrites the spec and its template, and closes it. As instructed, this is recorded here and not in STATE.md.

## Notes for plan 08 (the canonical rewrite and the throwaway)

- **perm-missing-nominations:** el-2 has no nominations, so the results show no election accordion and no `dynamic.results.multipleElections` line. The URL decides the rest:
  - After 227-06, the elections load skips the picker with `electionId=el-1` only. The `/results` guard then canonicalizes to `/results/el-1`, because the URL names one election.
  - If a URL names both elections, the guard does not canonicalize, because it reads only the URL. The client fallback still resolves to el-1, so the URL stays at `/results?…` while the list renders for el-1.
- **Results warning (throwaway):** set `elections.fewNominationsWarning: { thresholds: { candidate: N }, showIn: ['results'] }` with N above the shown candidate count of the voter's constituency. The test id is `voter-results-few-nominations-warning`, and the en text is `results.fewNominations.candidate`. The count is `voterCtx.nominationCounts`, which is the nomination tree at the voter's most specific constituency, for the `results.sections` types. A type with no nominations is absent, which counts as 0 and shows no warning. The warning sits inside the tab panel and above the list, so `voter-results-redraw`-style node identity holds.
- **Constituency picker (throwaway):** the same setting with `showIn: ['picker']`. The region `voter-constituencies-few-nominations` (`role="status"`) is rendered while the warning is on, including while it is empty. Each line is `voter-constituencies-few-nominations-warning`, with the text `constituencies.fewNominations.<type>` and the parameters `{ election, constituency }`. The constituency is the one in `selected[election.id]`, which is the election's own constituency even when a constituency group is chosen first (the region, not the municipality). Counts are published nominations at that constituency (the 227-06 helper `fewNominationTypesOf`). The lines appear only after a pick, and the page lists elections in `dataRoot.elections` order, which is sorted, not data order.
- Axe on the results and the constituency picker with the warning is covered in units here. The E2E axe on both is still the throwaway's job, per UI-SPEC.

## Deviations from Plan

- **[Rule 1 - Bug] The `dynamic.results.multipleElections` ingress line follows `electionsWithNominations`.** The plan did not name this line. It tells the voter to "select below first which election's candidates and parties you want to see". With one election left after the empty ones are dropped, there is no picker below, so the line would have been false. It is now shown under the same count as the picker. A unit case covers it. This is part of commit c07a9dd39.
- **Constituency page's election order:** the plan's behaviour says "election order". The page lists `elections`, which on the constituency-first path is `dataRoot.elections`, and the data root sorts elections, so County comes before Regional in the fixture. The test asserts that order explicitly instead of the fixture's declaration order.
- **The constituency page cases use the existing fixture** (a constituency group chosen first, with Regional and County held by region) instead of the plan's abstract e1/c1/c2. In that fixture, "choosing c2 empties it" is choosing Municipality 2a after 1a.
- **The constituency load returns `{ nominationCounts }` in every non-redirect case.** It returns `undefined` counts when the warning is off, where it used to return nothing. No consumer read the old empty return.
- The plan asked for STATE.md and ROADMAP.md to be updated by hand. Neither was edited, as the orchestrator instructed.

## Self-Check: PASSED

- `page.load.test.ts` (constituencies) and the entity-tab `layout.svelte.test.ts` exist. Commits aa31ee5a3 and c07a9dd39 are in `git log`.
