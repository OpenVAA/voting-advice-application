---
phase: 254-milestone-code-debt
plan: 04
subsystem: frontend, tests
tags: [contestant, supabase-adapter, column-map, a11y-reach, selection-order]
requires: [254-03]
provides:
  - "closedReason.ts types its keys through ServedEntityType; ClosedReasonKey and ClosedReasonEntityType removed"
  - "getEntityUserData names firstName, lastName and order through COLUMN_MAP, pinned by a test against mapRow's output"
  - "The contestant reach predicates are anchored to the pathname's start after at most one locale segment; /api/contestant/... is outside"
  - "A listedElections case filters by both constituencies and given elections and expects a non-empty result"
affects: [254-13]
tech-stack:
  added: []
  patterns: ["literal-typed computed keys from the shared COLUMN_MAP where a row is read at its declared type rather than through mapRow"]
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/contestant/tasks/closedReason.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts
    - apps/frontend/src/lib/routes/selectionOrder.test.ts
    - tests/tests/utils/contestantReachUrl.ts
    - tests/tests/utils/contestantReachUrl.test.ts
    - .planning/todos/pending/2026-12-14-253-review-info-items.md
decisions:
  - "IN-01: ClosedReasonKey dropped rather than derived: nothing reads it"
  - "IN-02: both the review's options taken: the names come from COLUMN_MAP in code, and the pin test stays"
  - "IN-03: the locale part admits a region form (/[a-z]{2}(?:-[A-Za-z]+)?) though en, fi and sv are two-letter today"
  - "Task 3: one --project perm-closed-project run, whose chain lists all 1034 tests of 253-final, covers every mapped project"
requirements-completed: [SC-1, SC-6]
metrics:
  duration: "~95 min (of which the E2E run ~62 min)"
  completed: 2026-12-14
---

# Phase 254 Plan 04: the 253 review info items Summary

**The four info items of the phase 253 review are fixed: closedReason uses ServedEntityType, getEntityUserData names its hand-read columns through COLUMN_MAP, the contestant reach predicates are anchored, and listedElections has a non-empty both-filters case. Each change that could be tested was red first, and the full suite chain is green with zero deltas.**

## Tasks

| Task | Item | Commit | Proof |
|------|------|--------|-------|
| 1 | IN-01 | `5269442df` refactor: closedReason types its keys through ServedEntityType | Type-only, so no red test is possible. A grep of `apps/`, `packages/` and `tests/` finds no reader of `ClosedReasonKey` or `ClosedReasonEntityType`. `yarn workspace @openvaa/frontend check` reports 0 errors and 0 warnings across 2725 files. `closedReason.test.ts` passes unchanged. The callers (`ContestantNav.svelte` and the entity home `+page.svelte`) compile unchanged. |
| 1 | IN-02 | `dce28299a` fix: getEntityUserData names its hand-read columns through COLUMN_MAP | A new case pins the entity's names to `mapRow`'s output for `first_name`, `last_name`, `sort_order` and `subtype`. It passed on the old code. A temporary expected map renaming `firstName` to `givenName` made it red (`expected { … } to match object { givenName: 'Test', … }`); that edit was reverted and not committed. With the code change it is green (346/346 in the file). |
| 1 | IN-04 | `d483da192` test: listedElections, both filters, non-empty | The new case gives `regional` and `municipal` under `REGIONS_FIRST` with `region-1` chosen, and expects `[regional]`. A temporary `listedElections` returned `[]` whenever `elections` was given under a group-first setting. Against it only the new case failed (1 of 49), and the old `[]` case passed, which is the gap the review named. Reverted; green on the real code (49/49). |
| 2 | IN-03 | `26dc49800` fix: anchor the contestant reach predicates | Three negative cases (`/api/contestant/identity-provider/x`, `/api/contestant/login`, `/fi/api/contestant/login`) were red (3 failed of 599) and are now green. Positive cases were added (`/contestant/`, `/en/contestant/x`, `/fi/contestant/login`) and keep their verdicts. `yarn typecheck:tests` passes. |
| 3 | todo + E2E | `bd97afd3d` docs: the resolution note on the todo | `tests/e2e-runs/254-04-perm-closed-project`: wrapper exit 0, no void marker, 1034 passed / 0 failed / 0 flaky / 0 skipped / 0 did-not-run, 58.5 min of Playwright time, restore ok. |

## Project mapping (Task 3)

- IN-02 affects every signed-in contestant page.
- IN-03 affects `contestantAxeScan` and the specs that import the reach helpers: `contestant-a11y-scan`, `contestant-identity-provider`, `voter-prefs-tracking` (it hosts `contestant-terms-tracking.spec.ts`), `perm-contestant-nominations`, `perm-candidate-editing`, `perm-unnominated-entities` and `perm-organization-editing`.
- IN-04 is test-only, so it adds no project.

`npx playwright test --list --project perm-closed-project` lists 1034 tests. That is the whole suite as in `253-final`; the 1037 listed with no `--project` include the @probe specs. One run therefore covers every mapped project.

## Test-count deltas (D-16)

The running expectation is `253-final`'s `byProject` plus the zero deltas of 254-01, 254-02 and 254-03.

| Measure | Result |
|---------|--------|
| Projects | 139 in both runs |
| Per-project `total` | equal in every project: **delta 0** |
| Test identities (project, file, suite path and title) from `results.json` | 1034 in each run; 0 only in `253-final`, 0 only in this run: **no title pins changed** |

The running expectation stays 1034.

## Deviations from Plan

**1. [Plan detail] The IN-04 temporary defect was narrowed**
- **What the plan said:** return `[]` whenever `elections` is given.
- **What happened:** that version also failed the existing no-group-first case, so the new case was not the only one to fail.
- **What was done:** a second version returned `[]` only under a group-first setting, which is the combination the review named. Against it the new case failed alone and the old `[]` case passed. Both results are recorded above.

**2. [Design] IN-02 also pins `subtype`**
- The pin case includes `subtype`. Its name is the same in the row and the entity, but it is one of the four columns the code reads by hand.

No other deviations. No Rule 4 decision was needed, and there were no auth gates.

## Known Stubs

None.

## Self-Check: PASSED

- All seven files in key-files exist.
- Commits `5269442df`, `dce28299a`, `d483da192`, `26dc49800` and `bd97afd3d` are in `git log`.
- The D-16a loop over `tests/e2e-runs/254-04-*` printed VERIFY-OK. The run directory is git-ignored and kept on disk.
