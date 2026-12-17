---
phase: 201-nomination-editor-integrity
plan: 02
subsystem: frontend
tags: [svelte5, contestant-context, task-state, types]
requires: []
provides: [required TaskStateInput.nominationEntryOffered, contestantCtx.nominationEntryOffered accessor]
affects: [205]
tech-stack:
  added: []
  patterns: [compile-time guard via @ts-expect-error with recorded negative control]
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/201-nomination-editor-integrity/evidence/201-02-types.md
  modified:
    - apps/frontend/src/lib/contestant/tasks/taskState.ts
    - apps/frontend/src/lib/contestant/tasks/taskState.test.ts
    - apps/frontend/src/lib/contexts/contestant/contestantContext.svelte.ts
    - apps/frontend/src/lib/contexts/contestant/contestantContext.type.ts
    - apps/frontend/src/lib/contexts/contestant/contestantContext.testUtils.svelte.ts
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/+page.svelte
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/page.svelte.test.ts
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/+page.svelte
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/page.svelte.test.ts
    - apps/frontend/src/lib/dynamic-components/navigation/contestant/ContestantNav.svelte.test.ts
    - .claude/skills/components/context-reactivity.md
decisions:
  - "D-201-06: pages pass contestantCtx.nominationEntryOffered, never a literal"
  - "D-201-07: the field keeps the name nominationEntryOffered"
metrics:
  completed: 2026-12-01
---

# Phase 201 Plan 02: nominationEntryOffered is required Summary

`TaskStateInput.nominationEntryOffered` is now a required `boolean`. The contestant context computes it once in a `$derived.by` and exposes it as a reactive accessor. All three production callers of `taskStateOf` pass it: the context (`this.#nominationEntryOffered`), the profile page and the question page (both `contestantCtx.nominationEntryOffered`). A `@ts-expect-error` cell guards it, and that guard fails when the field is made optional again.

## Tasks

| Task | Commit | Result |
|---|---|---|
| 1 compile-time guard, red | 19f42443e | svelte-check: `Unused '@ts-expect-error' directive` at taskState.test.ts:1607 |
| 2 required field, accessor, callers, fixtures, skill | 0e099393e | typecheck 0 errors; frontend unit 351 files / 9814 tests passed; negative control red then restored |
| 3 targeted E2E | deferred | see below |

`nominations/page.svelte.test.ts` and the entity home's `page.svelte.test.ts` already stated the field, so neither changed. `LogoutButton.svelte.test.ts` needed no getter: its mock is not typed as the full context, and the button does not read the field.

## Deviations from Plan

None, apart from deferring the E2E run.

## Deferred E2E

- Covered by 201-01's deferred `--project perm-contestant-nominations` run on the merged tree (D-201-20), which pulls in perm-unnominated-entities and contestant-journey. Otherwise: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/201-02-perm-unnominated-entities --no-db-reset --no-watch --project perm-unnominated-entities'`.
- No new specs. Delta 0: perm-unnominated-entities 76, contestant-journey 3.
- Status: **complete** (deferred E2E made on the merged wave B tree: `tests/e2e-runs/waveB-final-full` (872/872, exit 0, no void marker)).

## Self-Check: PASSED
