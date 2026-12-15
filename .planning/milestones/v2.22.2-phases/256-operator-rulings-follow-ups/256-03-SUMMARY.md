---
phase: 256-operator-rulings-follow-ups
plan: 03
subsystem: dev-seed (default template)
tags: [dev-seed, seed-data, red-first]
requires:
  - phase: 254
    plan: 06
    provides: "SEED_ELECTION_DATE in packages/dev-seed/src/ctx.ts and the in-memory pipeline comparison used as the determinism check"
provides:
  - "the default template's election name and short name end with the year of SEED_ELECTION_DATE"
  - "defaultElectionName.test.ts: the year pin over the template row and the pipeline output after the locale fan-out"
affects: [256-05]
tech-stack:
  added: []
  patterns:
    - "a hand-authored name that quotes a derived date is built from that date, not written as a literal"
key-files:
  created:
    - packages/dev-seed/tests/templates/defaultElectionName.test.ts
  modified:
    - packages/dev-seed/src/templates/default.ts
    - .planning/todos/pending/2026-12-15-demo-election-name-derives-its-year.md
key-decisions:
  - "The pipeline half of the pin runs `fanOutLocales` after `runPipeline`, as `cli/seed.ts` does, because `runPipeline` alone emits English only"
  - "No E2E run: no gate project seeds `default`, so the change serves no route, spec or fixture of the gate (D-09)"
requirements-completed: [SC-3, SC-5, SC-6]
e2e_test_delta: 0
metrics:
  duration: "about 10 min"
  completed: 2026-12-15
---

# Phase 256 Plan 03: The demo election name takes its year from SEED_ELECTION_DATE Summary

**`default.ts` builds `OpenVAA Demo Parliamentary Election ${ELECTION_YEAR}` and `Demo ${ELECTION_YEAR}` from `ELECTION_YEAR = SEED_ELECTION_DATE.slice(0, 4)` (2027 today, it said 2026). A new dev-seed unit file pins the year, red first. The default pipeline's output changes only in those name strings, and no gate E2E project seeds `default`, so no run was made.**

## Tasks

| Task | Name | Commits |
|------|------|---------|
| 1 | The year pin red, then the names from `SEED_ELECTION_DATE` | `8908e4adb` (red), `19e82ad14` (green) |
| 2 | Reach check, restack note, todo resolution | records commit |

## Task 1

- **Red:** `defaultElectionName.test.ts` has two cases, both red against the literals.
  - The template row case failed on `name.en` not ending with `2027`.
  - The pipeline case listed `name.en/fi/sv = OpenVAA Demo Parliamentary Election 2026` and `short_name.en = Demo 2026`.
- **The fan-out:** the first draft of the pipeline case read `runPipeline` alone, which emits only `en`, so its locale-count assertion was the one that failed. The case now runs `fanOutLocales(rows, defaultTemplate, seed)` after `runPipeline`, as `cli/seed.ts` does. The fan-out mirrors `en` into `fi` and `sv` for `name`. `short_name` stays English-only, because the fan-out's elections fields do not cover it.
- **Green:** `default.ts` gains a module-scope `ELECTION_YEAR` with a one-line TSDoc. The two strings are now template literals, and nothing else in the file changed.
  - The new file is 2/2 green.
  - `yarn workspace @openvaa/dev-seed test:unit` passes 86 files and 1379 tests.
  - `yarn workspace @openvaa/dev-seed typecheck` exits 0.
  - ESLint and Prettier are clean on both files.
  - `yarn assert:comment-hygiene` reports 0 violations. The pin's header comment was joined onto one line for rule 2 before the green commit.
- **Determinism:**
  - Method: `runPipeline(defaultTemplate, defaultOverrides)` followed by `fanOutLocales`, run in memory with `tsx` and dumped to JSON (`/tmp/claude-0/s/265529498115/scratchpad/256-03/dump.mts`).
  - Base: two runs at the base were byte-identical (812,663 B).
  - After: the `diff` with the base is exactly the election row's `name.en`, `name.fi`, `name.sv` (`… 2026` → `… 2027`) and `short_name.en` (`Demo 2026` → `Demo 2027`).

## E2E

No run, with this reason (D-09):

- `git grep -n "Demo Parliamentary\|Demo 20" -- ':!.planning'` lists only `packages/dev-seed/src/templates/default.ts:52`.
- No gate project seeds `default`. The gate's data-setup projects install `e2e/base`, and `tests/playwright.config.ts` names `defaultTemplateResults` as the probe that measures the `default` template, "which no gate project seeds".
- That probe, `tests/tests/specs/_probes/defaultTemplateResults.probe.spec.ts`, is `@probe`-tagged and excluded from the gate by `--grep-invert @probe`. It seeds nothing and quotes no election name: `grep "Election\|Demo"` finds no match in it.
- The docs site (`apps/docs`) quotes no name.

`e2e_test_delta: 0`. The running expectation stays at 1034 tests in 139 projects. There is no run directory, superseded or `x-`.

## Restack note

Measured with `git diff --name-only origin/akita-ship-wip...origin/<branch>` after fetching the four refs:

| Ref | Commit |
|-----|--------|
| `akita-ship-wip` | `d44345391` |
| `feat/voter-production-readiness` | `3d1358831` |
| `feat/admin-content-editing` | `b127ddce2` |
| `feat/multi-tenant-foundations` | `ff33e7c22` |

- **v2.21 (`feat/admin-content-editing`)** shares neither file.
- **v2.20 (`feat/voter-production-readiness`)** changes `default.ts` in 16 lines, none of them near this plan's lines:
  - the header's question and category counts (lines 8-9);
  - the `question_categories` comment and a new `cat_info` row;
  - the `questions` comment and `count: 29`.
- **`feat/multi-tenant-foundations`** also changes `default.ts`, which RESEARCH § 6 did not list at `ceaa24c27`. Its changes are the `external_id` idiom paragraph of the header and the five `con_*` ids, which this branch already renamed in 254-06. It does not touch the name lines either.
- **The lines this plan changed in `default.ts`:**
  - Added after `import type { Overrides } from '../types';` and a blank line:
    `/** The year of the demo election's date, which ends both of its names. */`
    `const ELECTION_YEAR = SEED_ELECTION_DATE.slice(0, 4);`
  - `name: { en: 'OpenVAA Demo Parliamentary Election 2026' },` → ``name: { en: `OpenVAA Demo Parliamentary Election ${ELECTION_YEAR}` },``
  - `short_name: { en: 'Demo 2026' },` → ``short_name: { en: `Demo ${ELECTION_YEAR}` },``
- **What a restack must redo:** nothing beyond a clean merge of non-overlapping hunks. If a branch's `default.ts` is taken whole, re-apply the three hunks above.
- **`defaultElectionName.test.ts`** is on no other branch.

## Deviations from Plan

None. The plan executed as written. The fan-out call in the pipeline case serves the plan's own behaviour item ("any locale the pipeline's 4-locale expansion derives"), and the hygiene join was made before the green commit.

## Known Stubs

None.

## Self-Check: PASSED

- `packages/dev-seed/tests/templates/defaultElectionName.test.ts` and `packages/dev-seed/src/templates/default.ts` exist.
- Commits `8908e4adb` and `19e82ad14` are in `git log`.
- The plan's Task 1 and Task 2 automated verifies pass.
