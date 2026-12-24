---
phase: 226-live-top-results
plan: 04
subsystem: frontend voter context and dynamic components
tags: [svelte5, disclosure, a11y, animate-flip, session-storage, results-preview]
requires: ["226-01", "226-02", "226-03"]
provides:
  - "resultsPreviewChoice(): { current: boolean | null; set; reset } over sessionStorage key voterContext-resultsPreviewOpen"
  - "voterCtx.resultsPreview (resolved setting, undefined when off or its entity type is not a results section)"
  - "voterCtx.resultsPreviewOpen and voterCtx.setResultsPreviewOpen; resetVoterData clears the choice"
  - "ResultsPreview dynamic component: props { questionId, onOpenEntity } plus div attributes"
affects: [226-05, 226-06, 226-07, 226-08]
tech-stack:
  added: []
  patterns: ["stretched-button chip (li draws ring and hover, button ::after covers the row)", "auto-open latch: one $effect.pre on questionId writing a $state read only by `open`", "keyed {#each} with animate:flip gated on prefersReducedMotion"]
key-files:
  created:
    - apps/frontend/src/lib/contexts/voter/resultsPreviewChoice.svelte.ts
    - apps/frontend/src/lib/contexts/voter/resultsPreviewChoice.svelte.test.ts
    - apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.svelte
    - apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.type.ts
    - apps/frontend/src/lib/dynamic-components/resultsPreview/index.ts
    - apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.svelte.test.ts
  modified:
    - apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts
    - apps/frontend/src/lib/contexts/voter/voterContext.type.ts
decisions:
  - "Session key is voterContext-resultsPreviewOpen, the casing of the voter context's other sessionStorage key"
  - "Start over (resetVoterData) clears the stored open/closed choice by writing null"
  - "Open with the threshold met and no Match in the cell shows questions.resultsPreview.empty"
  - "No cell: voterCtx.resultsPreview is undefined when its entityType is not in results.sections, and the component renders nothing when getMatchAnswerCount returns undefined"
  - "Chip is a stretched button: the li holds the aria-hidden rank, Avatar and MatchScore, the button holds only the name span"
metrics:
  duration: ~25 min
  completed: 2026-12-20
  tasks: 2
  files: 8
---

# Phase 226 Plan 04: ResultsPreview component Summary

The `ResultsPreview` strip is built and tested. It has a disclosure toggle, a region that the toggle names, placeholder and empty text, and ranked chips (rank, avatar, name and an optional score) in a keyed `animate:flip` list. It reads one match cell, through `voterCtx.getMatches`, and only while it is open. Three voter context members back it: the resolved setting, the voter's open or closed choice for the session, and its setter. Start over clears the choice.

## Tasks

| Task | Name | Commits | Files |
| ---- | ---- | ------- | ----- |
| 1 | Voter context preview members and start-over reset | c9193095e (feat, test included) | resultsPreviewChoice.svelte.ts, resultsPreviewChoice.svelte.test.ts, voterContext.svelte.ts, voterContext.type.ts |
| 2 | ResultsPreview component | 198c8e828 (test, red), bac606a8d (feat) | ResultsPreview.svelte, ResultsPreview.type.ts, index.ts, ResultsPreview.svelte.test.ts |

## TDD record

- **Task 1, red:** before `resultsPreviewChoice.svelte.ts` existed, `vitest run resultsPreviewChoice.svelte.test.ts` failed to resolve the module ("Test Files 1 failed, no tests"). **Green:** 7/7. The task is not `tdd="true"`, and the plan's verification names a single feat commit, so the test and the implementation were committed together.
- **Task 2, red (198c8e828):** the file failed to resolve `./index` ("Test Files 1 failed, no tests"). **Green (bac606a8d):** 19/19.
- **Mutation checks (not committed):** with the latch removed (`open` reading `reached` directly), "waits for the next question before opening by itself" failed. With the reduced-motion gate removed from the flip duration, "does not animate a re-rank under reduced motion" failed. Both tests therefore catch the behaviour they are meant to pin.

## Test counts

- `resultsPreviewChoice.svelte.test.ts` is new, with 7 tests. Nothing stored reads `null`. Each of three non-boolean stored values reads `null`. A stored boolean is read back. `set(false)` persists `false`. `reset()` writes `null`.
- `ResultsPreview.svelte.test.ts` is new, with 19 tests: off; no cell; closed below the threshold with no `getMatches` call; open at the threshold, with a tie broken as on `/results`; the `numResults` cap that cuts a tie by name; fewer matches than `numResults`; no score with `contents: []`; no `div` or `figure` inside the chip button; chip click; the latch; the voter's stored `false` and the toggle; toggle close; placeholder counts 2 and then 1 before the list replaces it in place; `initiallyOpen: false` across question changes; empty with plain nominations only; empty with no cell; no live region in any state; node identity kept across a re-rank, with the flip called; no animation under reduced motion. Axe runs in the closed, open-before-threshold, open-with-score, open-without-score and both open-empty states.
- `vitest run src/lib/dynamic-components/resultsPreview src/lib/contexts`: 956 tests, all passing: the 937 of `src/lib/contexts`, which include the 7 choice tests, plus the 19 component tests.
- Frontend `yarn check`: 4385 files, 0 errors, 0 warnings. `yarn assert:unit-coverage`: 0 violations. ESLint and Prettier are clean on the touched files.
- E2E: none. The plan prescribes no E2E run, and nothing mounts the component yet (plan 05 places it in the layout).

## Deviations from Plan

### For Kalle to confirm

**1. The auto-open latch at question change deviates from D-04.** D-04 says the preview "opens by itself once the threshold is reached". Here, with `initiallyOpen: true` and no choice stored, the strip opens as the **next question** appears, not on the answer that reaches the threshold. The reason is that opening on the answer would move the answer buttons under the voter's pointer during the auto-advance delay. The latch is a single `$effect.pre` in `apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.svelte` (lines 67-71). It reads `questionId`, evaluates `reached` inside `untrack`, and writes only `reachedAtQuestionStart`. Only `open` (line 73) reads that value. To make the strip open on the answer itself, change `reachedAtQuestionStart` to `reached` in `open` and delete the `$state` and the effect. The test "waits for the next question before opening by itself" pins the latch and would then need to expect an immediate open. Manual opens are not latched.

### Implementation details

2. **Cutoff computed from the scores, not from the cell's order.** The plan says to keep every match scoring at least the `numResults`-th match's score, "the cell is distance-sorted". The component sorts a copy of the scores to find that cutoff, so a different order in the cell cannot change the result. The output is the same for a sorted cell.
3. **Function members read as `voterCtx.X`.** The plan allowed destructuring `getMatches`, `getMatchAnswerCount` and `setResultsPreviewOpen`. Only `t` is destructured, so the key-link patterns (`voterCtx.getMatches(`, `setResultsPreviewOpen(!open)`) read literally.
4. **Flip test method.** jsdom has no layout, so Svelte's animation would never run. The test stubs `getBoundingClientRect` to place each `li` by its index. With that stub, a re-rank calls the stubbed `Element.prototype.animate` under full motion and does not call it at all under reduced motion, because a duration of 0 skips `animate`.

## Threat model

- T-226-07 (XSS) is mitigated. Chip text is interpolated only, and a grep finds no `{@html}`.
- T-226-08 (tampered stored choice) is mitigated. The `current` getter accepts only booleans, and three non-boolean payloads are tested.
- T-226-04 (client CPU) is mitigated. A closed strip calls `getMatches` 0 times, which is asserted in the closed, latched and `initiallyOpen: false` tests.

## Known Stubs

None.

## Flag list for Kalle's branch

None of the branding or schema files listed in 226-01's output were changed by this plan.

## Self-Check: PASSED

- FOUND: all six created files and both modified files
- FOUND: commits c9193095e, 198c8e828 and bac606a8d
